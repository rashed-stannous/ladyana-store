// Browser-only libwebp, isolated so compressing a large photo does not block the UI.
import encode from '@jsquash/webp/encode.js';
import decode from '@jsquash/webp/decode.js';

self.onmessage = async (event: MessageEvent<ImageData>) => {
  const original = event.data;
  try {
    const result = await encode(original, { lossless: 1, near_lossless: 100, exact: 1, quality: 35, method: 2 });
    const decoded = await decode(result);
    if (decoded.width !== original.width || decoded.height !== original.height ||
        decoded.data.length !== original.data.length ||
        !decoded.data.every((value, index) => value === original.data[index])) {
      throw new Error('Lossless verification failed');
    }
    self.postMessage({ bytes: result, verified: true }, [result]);
  } catch {
    self.postMessage({ verified: false });
  }
};
