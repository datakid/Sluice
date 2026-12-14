import { nanoid } from '../core/id.js';
import * as persist from '../core/persist.js';

const DEBOUNCE_MS = 90;

let debounceTimer = null;
let activeJob = null;

export function invalidate(store, engine) {
  clearTimeout(debounceTimer);
  if (activeJob) engine.cancel(activeJob.id);
  activeJob = null;
  store.set({ busy: false, outputPending: true });
}

export function triggerPreview(store, engine) {
  invalidate(store, engine);
  debounceTimer = setTimeout(() => runPreview(store, engine), DEBOUNCE_MS);
}

async function runPreview(store, engine) {
  const state = store.get();
  if (!state.docSetKey) return;
  const { workflow } = state;
  const start = performance.now();
  const job = engine.preview(state.docSetKey, workflow.steps, workflow.params);
  activeJob = job;
  store.set({ busy: true });

  try {
    const result = await job.promise;
    if (activeJob !== job) return;
    activeJob = null;
    store.set({
      outputPending: false,
      activeDocIndex: Math.max(0, Math.min(store.get().activeDocIndex || 0, result.docsMeta.length - 1)),
      previewDocSetKey: result.docSetKey,
      docsMeta: result.docsMeta,
      stats: result.stats,
      inputStats: result.inputStats,
      previewExact: Boolean(result.exact),
      errors: result.errors || [],
      lastRunMs: Math.round(performance.now() - start),
      previewMode: true,
      busy: false
    });
  } catch (e) {
    if (activeJob !== job) return;
    activeJob = null;
    store.set({ errors: [{ message: e.message }], busy: false });
  }
}

export async function triggerRun(store, engine, overrides = {}) {
  const state = store.get();
  if (!state.docSetKey) return;

  const { workflow } = state;
  const start = performance.now();
  invalidate(store, engine);
  const job = engine.run(state.docSetKey, workflow.steps, workflow.params, overrides);
  activeJob = job;
  store.set({ busy: true });

  try {
    const result = await job.promise;
    if (activeJob !== job) return;
    activeJob = null;
    store.set({
      outputPending: false,
      activeDocIndex: Math.max(0, Math.min(store.get().activeDocIndex || 0, result.docsMeta.length - 1)),
      runDocSetKey: result.docSetKey,
      docsMeta: result.docsMeta,
      stats: result.stats,
      inputStats: result.inputStats,
      errors: result.errors || [],
      lastRunMs: Math.round(performance.now() - start),
      previewMode: false,
      busy: false
    });
    if (!result.errors || result.errors.length === 0) {
      persist
        .saveRun({
          id: `run_${nanoid()}`,
          workflowId: workflow.meta.id,
          timestamp: Date.now(),
          workflow: JSON.parse(JSON.stringify(workflow)),
          overrides,
          stats: result.stats
        })
        .catch(() => {});
    }
  } catch (e) {
    if (activeJob !== job) return;
    activeJob = null;
    store.set({ errors: [{ message: e.message }], busy: false });
  }
}
