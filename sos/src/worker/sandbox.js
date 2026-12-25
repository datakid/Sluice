import { runUserScript } from '../core/scriptRunner.js';

const BLOCKED = [
  'fetch', 'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'WebTransport', 'EventSource', 'importScripts',
  'Worker', 'SharedWorker', 'RTCPeerConnection', 'BroadcastChannel', 'indexedDB', 'caches', 'cookieStore'
];

function block(root, name) {
  for (let target = root; target; target = Object.getPrototypeOf(target)) {
    if (target !== root && !Object.prototype.hasOwnProperty.call(target, name)) continue;
    try {
      Object.defineProperty(target, name, { value: undefined, writable: false, configurable: false });
    } catch (e) {}
  }
}

for (const name of BLOCKED) block(self, name);
if (self.navigator) for (const name of ['sendBeacon', 'storage', 'serviceWorker']) block(self.navigator, name);

self.onmessage = (e) => {
  const { code, docs, params } = e.data;
  try {
    const result = runUserScript(code, docs, params);
    self.postMessage({ ok: true, docs: result });
  } catch (err) {
    self.postMessage({ ok: false, error: err.message });
  }
};
