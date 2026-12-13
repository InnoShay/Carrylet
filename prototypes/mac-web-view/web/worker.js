onmessage = async ({ data }) => {
  try {
    if (data === 'ping') return postMessage({ value: 'answered' });
    const { instance } = await WebAssembly.instantiateStreaming(fetch('add.wasm'));
    postMessage({ value: `2 + 3 = ${instance.exports.add(2, 3)}` });
  } catch (error) {
    postMessage({ error: String(error) });
  }
};
