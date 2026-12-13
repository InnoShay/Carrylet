// Throwaway. Each check reports one line back to Swift.
const post = (message) => window.webkit.messageHandlers.probe.postMessage(message);
const report = (name, ok, detail = '') => post({ type: 'result', name, ok, detail });

async function check(name, run) {
  try {
    report(name, true, await run());
  } catch (error) {
    report(name, false, String(error));
  }
}

const fromWorker = (message) =>
  new Promise((resolve, reject) => {
    const worker = new Worker('worker.js');
    worker.onmessage = ({ data }) => (data.error ? reject(data.error) : resolve(data));
    worker.onerror = (event) => reject(event.message || 'worker did not load');
    worker.postMessage(message);
  });

async function main() {
  await check('web worker', async () => (await fromWorker('ping')).value);
  await check('WebAssembly in worker', async () => (await fromWorker('wasm')).value);
  await check('100 MB file into the page', async () => {
    const started = performance.now();
    const bytes = await (await fetch('big.bin')).arrayBuffer();
    if (bytes.byteLength !== 100 * 1024 * 1024) throw new Error(`${bytes.byteLength}`);
    return `${Math.round(performance.now() - started)} ms`;
  });
  await check('100 MB result back to Swift', async () => {
    const started = performance.now();
    const response = await fetch('result', {
      method: 'POST',
      body: new Uint8Array(100 * 1024 * 1024),
    });
    const received = Number(await response.text());
    if (received !== 100 * 1024 * 1024) throw new Error(`Swift received ${received}`);
    return `${Math.round(performance.now() - started)} ms`;
  });
  await check('clipboard through Swift', async () => {
    const text = await post({ type: 'clipboard', text: 'carried' });
    if (text !== 'carried') throw new Error(String(text));
    return 'written and read back';
  });
  await check('no internet', async () => {
    try {
      await fetch('https://example.com/');
    } catch {
      return 'blocked by the content security policy';
    }
    throw new Error('a request left the app');
  });
  post({ type: 'done' });
}

main();
