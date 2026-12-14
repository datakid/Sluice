import * as docstore from './docstore.js';
import { runChain, cacheStats } from './executor.js';
import { fnv1a64 } from '../core/hash.js';
import { diffLines } from '../core/diff.js';

const DIFF_LINE_BUDGET = 20000;

const cancelledJobs = new Set();
const active = new Set();
const metadata = new WeakMap();
let indexedDoc, indexedLines;

function requireDocs(key) {
  const docs = docstore.get(key);
  if (!docs) throw new Error('Document expired. Run again to refresh.');
  return docs;
}

function linesOf(doc) {
  if (doc !== indexedDoc) {
    indexedLines = doc.text.split(/\r\n|\r|\n/);
    indexedDoc = doc;
  }
  return indexedLines;
}

function measure(d) {
  if (metadata.has(d)) return metadata.get(d);
  let lines = d.text ? 1 : 0;
  const newline = /\r\n|\r|\n/g;
  while (newline.test(d.text)) lines++;
  const result = { id: d.id, name: d.name, chars: d.text.length, lines, bytes: new TextEncoder().encode(d.text).length };
  metadata.set(d, result);
  return result;
}

function isCancelled(jobId) {
  return cancelledJobs.has(jobId);
}

function statsFor(docs) {
  let lines = 0;
  let chars = 0;
  let bytes = 0;
  for (const d of docs) {
    const info = measure(d);
    chars += info.chars;
    bytes += info.bytes;
    lines += info.lines;
  }
  return { docs: docs.length, lines, chars, bytes };
}

function docSetKeyFor(docs) {
  return `ds_${fnv1a64(docs.map(d => `${d.id}:${fnv1a64(d.text)}`).join(','))}`;
}

self.onmessage = async (e) => {
  const { type, id, payload } = e.data;
  try {
    if (type === 'cancel') {
      if (active.has(payload.jobId)) cancelledJobs.add(payload.jobId);
      return;
    }

    if (type === 'ingest') {
      const docs = payload.chunks.map((c, i) => ({
        id: `doc_${i}_${fnv1a64(c.name + i)}`,
        name: c.name,
        text: c.text,
        meta: { source: c.name }
      }));
      const docSetKey = docSetKeyFor(docs);
      docstore.put(docSetKey, docs);
      self.postMessage({ id, ok: true, result: { docSetKey, stats: statsFor(docs) } });
      return;
    }

    if (type === 'preview' || type === 'run') {
      const jobId = id;
      active.add(jobId);
      const inputDocs = requireDocs(payload.docSetKey);
      const budget = payload.sampleBytes || 262144;
      const fitsWhole = inputDocs.every((d) => d.text.length <= budget);
      const sample = type === 'preview' && !fitsWhole ? budget : undefined;
      const exact = sample === undefined;
      const { docs, key, errors } = await runChain(inputDocs, payload.steps, payload.params || [], {
        sample,
        overrides: payload.overrides || {},
        onProgress: (fraction) => self.postMessage({ type: 'progress', id: jobId, fraction }),
        onLog: (log) => self.postMessage({ type: 'log', id: jobId, log }),
        isCancelled: () => isCancelled(jobId)
      });
      const outKey = `ds_${key}`;
      docstore.put(outKey, docs);
      self.postMessage({
        id,
        ok: true,
        result: {
          docSetKey: outKey,
          docsMeta: docs.map(measure),
          stats: statsFor(docs),
          inputStats: statsFor(inputDocs),
          exact,
          errors,
          cache: cacheStats()
        }
      });
      return;
    }

    if (type === 'window') {
      const docs = requireDocs(payload.docSetKey);
      const doc = docs[payload.docIndex];
      if (!doc) {
        self.postMessage({ id, ok: false, error: 'No such document' });
        return;
      }
      const lines = linesOf(doc);
      self.postMessage({
        id,
        ok: true,
        result: { lines: lines.slice(payload.from, payload.to), totalLines: lines.length }
      });
      return;
    }

    if (type === 'matches') {
      const docs = requireDocs(payload.docSetKey);
      const rawFlags = payload.flags || '';
      const flags = rawFlags.includes('g') ? rawFlags : `${rawFlags}g`;
      let re;
      try {
        re = new RegExp(payload.pattern, flags);
      } catch (err) {
        self.postMessage({ id, ok: false, error: 'Invalid pattern' });
        return;
      }
      const hits = [];
      const limit = payload.limit || 5000;
      outer:
      for (let di = 0; di < docs.length; di++) {
        const lines = linesOf(docs[di]);
        for (let li = 0; li < lines.length; li++) {
          re.lastIndex = 0;
          let m;
          while ((m = re.exec(lines[li]))) {
            hits.push({ doc: di, line: li, col: m.index, len: m[0].length, text: m[0] });
            if (hits.length >= limit) break outer;
            if (!m[0].length) re.lastIndex += re.unicode && lines[li].codePointAt(re.lastIndex) > 65535 ? 2 : 1;
          }
        }
      }
      self.postMessage({ id, ok: true, result: { hits } });
      return;
    }

    if (type === 'diff') {
      const docs = requireDocs(payload.docSetKey);
      const otherDocs = payload.otherDocSetKey ? requireDocs(payload.otherDocSetKey) : docs;
      const a = docs[payload.docIndex];
      const b = otherDocs[payload.otherDocIndex ?? payload.docIndex];
      if (!a || !b) {
        self.postMessage({ id, ok: false, error: 'No such document' });
        return;
      }
      const linesA = a.text.split(/\r\n|\r|\n/);
      const linesB = b.text.split(/\r\n|\r|\n/);
      if (linesA.length + linesB.length > DIFF_LINE_BUDGET) {
        self.postMessage({ id, ok: false, error: 'Diff is disabled for documents this large in this phase' });
        return;
      }
      const ops = diffLines(linesA, linesB);
      self.postMessage({ id, ok: true, result: { ops } });
      return;
    }

    if (type === 'export') {
      const docs = requireDocs(payload.docSetKey);
      if (payload.mode === 'zip') {
        const { archive } = await import('./zip.js');
        self.postMessage({ id, ok: true, result: { blob: archive(docs) } });
        return;
      }
      if (payload.mode === 'clip') {
        self.postMessage({ id, ok: true, result: { text: docs.map(d => d.text).join('\n\n') } });
        return;
      }
      if (payload.mode === 'docs') {
        self.postMessage({ id, ok: true, result: { docs: docs.map(d => ({ name: d.name, text: d.text })) } });
        return;
      }
      self.postMessage({ id, ok: false, error: `Export mode "${payload.mode}" ships in a later phase` });
      return;
    }

    self.postMessage({ id, ok: false, error: `Unknown message type: ${type}` });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err.message });
  } finally {
    active.delete(id);
    cancelledJobs.delete(id);
  }
};
