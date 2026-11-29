const library = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';
let recognizer;

self.onmessage = async ({ data: samples }) => {
  try {
    if (!recognizer) {
      self.postMessage({ loadingModel: true });
      const { env, pipeline } = await import(library);
      env.allowLocalModels = false;
      env.backends.onnx.wasm.numThreads = 1;
      recognizer = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en', { dtype: 'q8', device: 'wasm' });
      self.postMessage({ loadingModel: false });
    }
    const result = await recognizer(samples, { chunk_length_s: 25, stride_length_s: 4 });
    self.postMessage({ text: result.text });
  } catch (error) {
    console.warn('Radio transcription failed:', error.message);
    self.postMessage({ error: true });
  }
};
