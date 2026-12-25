import { fnv1a64 } from '../core/hash.js';
import { diffLines } from '../core/diff.js';
import { createStep } from '../core/workflow.js';

const frame = document.querySelector('iframe');
const report = document.querySelector('#report');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let passed = 0;
async function until(condition) {
  for (let i = 0; i < 400; i++) {
    if (condition()) return;
    await pause(25);
  }
  throw new Error(`Timeout: ${condition}`);
}
function check(condition, label) {
  if (!condition) throw new Error(label);
  report.textContent += `PASS: ${label}\n`;
  passed++;
}
try {
  await until(() => frame.contentWindow.__sluice);
  const { store, engine } = frame.contentWindow.__sluice;
  const el = id => frame.contentDocument.getElementById(id);
  for (const text of ['', 'crème\r\n🪐', '漢字'.repeat(5000)]) {
    let legacy = 0xcbf29ce484222325n;
    for (let i = 0; i < text.length; i++) legacy = BigInt.asUintN(64, (legacy ^ BigInt(text.charCodeAt(i))) * 0x100000001b3n);
    check(fnv1a64(text) === legacy.toString(16).padStart(16, '0'), `Hash compatibility (${text.length} units)`);
  }
  const a = Array.from({length: 700}, (_,i) => String(i));
  const b = a.map((line,i) => i % 3 ? `new ${line}` : line);
  const diff = diffLines(a, b);
  check(diff.filter(row => row.type === 'equal').length === 234 && diff.filter(row => row.type !== 'remove').map(row => row.line).join() === b.join() && diff.filter(row => row.type !== 'add').map(row => row.line).join() === a.join(), 'Large edit distance, minimal diff and reconstruction');
  const files = [{name:'../例', text:'123456789'}, {name:'../例', text:'🪐\r\ny\r'}];
  const {docSetKey:key} = await engine.ingest(files);
  const {blob} = await engine.exportDocs(key,'zip');
  const zip = new DataView(await blob.arrayBuffer());
  const end = zip.byteLength - 22;
  const word = i => zip.getUint16(i,true), dword = i => zip.getUint32(i,true);
  check(dword(end) === 0x06054b50 && word(end+10) === 2 && dword(14) === 0xcbf43926, 'ZIP directory and CRC32');
  let directory = dword(end+16);
  for (const [i,file] of files.entries()) {
    const offset = dword(directory+42), length = word(directory+28);
    const decode = (start,n) => new TextDecoder().decode(new Uint8Array(zip.buffer,start,n));
    check(dword(directory) === 0x02014b50 && dword(offset) === 0x04034b50 && decode(offset+30,length) === `000${i+1}-.._例.txt` && decode(offset+30+length,dword(offset+18)) === file.text, `ZIP entry ${i+1}: safe unique name, exact content`);
    directory += 46+length;
  }
  check((await engine.window(key,1,1,3)).lines.join('|') === 'y|', 'CRLF and trailing CR window');
  const uuid = async seed => (await engine.run(key,[createStep('gen.uuid',{seed})],[],{}).promise).docSetKey;
  check(await uuid(0) !== await uuid(0) && await uuid(5) === await uuid(5), 'Fresh random and reproducible seeded UUID runs');
  check(await engine.exportDocs('expired','clip').then(()=>false,()=>true), 'Expired data does not silently export empty text');
  const probe = createStep('flow.script', { code: "function transform(docs) { delete self.fetch; const names = ['fetch', 'indexedDB', 'caches', 'WebSocket', 'BroadcastChannel']; return [{ ...docs[0], text: names.map((n) => typeof self[n]).join() }]; }" });
  const probed = await engine.run(key, [probe], [], {}).promise;
  check((await engine.exportDocs(probed.docSetKey, 'clip')).text === Array(5).fill('undefined').join(), 'Script sandbox cannot recover network or storage APIs');
  el('input-text').value = 'word\nword\n' + 'x'.repeat(270000);
  el('input-text').dispatchEvent(new Event('input',{bubbles:true}));
  el('btn-run').click();
  await until(() => store.get().previewMode === false && !store.get().busy);
  await pause(350);
  check(!store.get().previewMode && store.get().stats.chars === 270010, 'A pending preview cannot supersede a full run');
  frame.contentDocument.querySelector('[data-view="matches"]').click();
  el('match-input').value = 'word';
  el('match-input').dispatchEvent(new Event('input'));
  await until(() => el('match-count').textContent.includes('1 / 2'));
  el('next-hit').click();
  check(el('match-count').textContent.includes('2 / 2'), 'Find advances to second occurrence');
  el('next-hit').click();
  check(el('match-count').textContent.includes('1 / 2'), 'Find wraps');
  console.log(`Sluice regression: ${passed} passed`);
} catch (error) {
  report.textContent += error.stack;
  console.error(error.stack);
} finally {
  document.documentElement.dataset.done = 'true';
}
