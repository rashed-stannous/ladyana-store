// Image optimization is entirely client side. Never resize or use a lossy
// encoder implicitly; preserving the source is always the safe fallback.
export const MAX_INPUT_BYTES = 20 * 1024 * 1024;
export const MAX_STORAGE_BYTES = 5 * 1024 * 1024;
const MAX_CANVAS_PIXELS = 12_000_000;
type Mime = 'image/jpeg' | 'image/png' | 'image/webp';
const extensions: Record<Mime, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
type Prepared = { blob: Blob; mime: Mime; extension: string; width: number; height: number };
type ImageInfo = { mime: Mime; animated: boolean; mayOptimize: boolean };
export type PreparedUpload = { image: Prepared; backup?: Prepared; savedBytes: number };

const str = (data: Uint8Array, offset: number, count: number) =>
  String.fromCharCode(...data.subarray(offset, offset + count));

export function inspectImage(data: Uint8Array): ImageInfo {
  if (data.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => data[i] === v)) {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    let animated = false, exoticColour = false, srgb = false, gamma = false, bitDepth = 0;
    for (let p = 8; p + 12 <= data.length;) {
      const size = view.getUint32(p);
      if (p + 12 + size > data.length) throw Error('Invalid PNG image.');
      const chunk = str(data, p + 4, 4);
      if (chunk === 'IHDR' && size === 13) bitDepth = data[p + 16];
      if (chunk === 'acTL') animated = true;
      if (chunk === 'iCCP' || chunk === 'cICP' || chunk === 'mDCV' || chunk === 'cLLI') exoticColour = true;
      if (chunk === 'sRGB') srgb = true;
      if (chunk === 'gAMA' || chunk === 'cHRM') gamma = true;
      p += 12 + size;
      if (chunk === 'IEND') break;
    }
    // Preserve original high-bit-depth, animated or color-profiled PNGs. Canvas
    // conversion could otherwise change gamut, animation or sample precision.
    return { mime: 'image/png', animated, mayOptimize: !animated && bitDepth > 0 && bitDepth <= 8 && !exoticColour && (!gamma || srgb) };
  }
  if (data.length >= 12 && str(data, 0, 4) === 'RIFF' && str(data, 8, 4) === 'WEBP') {
    const animated = str(data, 12, 4) === 'VP8X' && data.length > 20 && !!(data[20] & 2);
    return { mime: 'image/webp', animated, mayOptimize: false };
  }
  if (data.length >= 3 && data[0] === 255 && data[1] === 216 && data[2] === 255) {
    return { mime: 'image/jpeg', animated: false, mayOptimize: false };
  }
  throw Error('Choose a valid JPG, PNG or WebP image. For HEIC, export as JPG first.');
}

function prepared(blob: Blob, mime: Mime, width: number, height: number): Prepared {
  return { blob: blob.type === mime ? blob : new Blob([blob], { type: mime }), mime, extension: extensions[mime], width, height };
}

function ensureFits(image: Prepared) {
  if (image.blob.size > MAX_STORAGE_BYTES) {
    throw Error('This image exceeds the 5 MB storage limit even without quality loss. Choose a smaller image; no automatic quality reduction is applied.');
  }
  return image;
}

function openImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  const image = new Image();
  image.src = url;
  return image.decode().then(() => image).finally(() => URL.revokeObjectURL(url));
}

function imageCanvas(image: HTMLImageElement) {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw Error('Image processing unavailable.');
  ctx.drawImage(image, 0, 0);
  return { canvas, ctx, pixels: ctx.getImageData(0, 0, canvas.width, canvas.height) };
}

export function samePixels(a: ImageData, b: ImageData) {
  return a.width === b.width && a.height === b.height && a.data.length === b.data.length &&
    a.data.every((value, index) => value === b.data[index]);
}

async function pixelsMatch(blob: Blob, expected: ImageData) {
  let canvas: HTMLCanvasElement | undefined;
  try {
    const image = await openImage(blob);
    if (image.naturalWidth !== expected.width || image.naturalHeight !== expected.height) return false;
    const decoded = imageCanvas(image);
    canvas = decoded.canvas;
    return samePixels(expected, decoded.pixels);
  } catch { return false; }
  finally { if (canvas) { canvas.width = 1; canvas.height = 1; } }
}

function losslessWebP(pixels: ImageData): Promise<Blob | null> {
  // Browser fallback (including older iOS) is the original or a PNG for an
  // explicitly edited background, not canvas.toBlob('image/webp', quality).
  return new Promise(resolve => {
    let worker: Worker;
    try { worker = new Worker(new URL('./imageCompression.worker.ts', import.meta.url), { type: 'module' }); }
    catch { resolve(null); return; }
    let done = false;
    let timer: ReturnType<typeof setTimeout>;
    const finish = (blob: Blob | null) => {
      if (done) return;
      done = true; clearTimeout(timer); worker.terminate(); resolve(blob);
    };
    timer = setTimeout(() => finish(null), 45_000);
    worker.onerror = () => finish(null);
    worker.onmessage = e => {
      try {
        const bytes = e.data?.bytes;
        if (e.data?.verified !== true || !(bytes instanceof ArrayBuffer)) return finish(null);
        if (inspectImage(new Uint8Array(bytes)).mime !== 'image/webp') return finish(null);
        finish(new Blob([bytes], { type: 'image/webp' }));
      } catch { finish(null); }
    };
    try { worker.postMessage(pixels); } catch { finish(null); }
  });
}

async function smallestVerified(pixels: ImageData, fallback: Prepared) {
  const webp = await losslessWebP(pixels);
  if (!webp || webp.size >= fallback.blob.size || !await pixelsMatch(webp, pixels)) return fallback;
  return prepared(webp, 'image/webp', pixels.width, pixels.height);
}

// Same connected-edge neutral background detection as the original admin
// workflow. Returns the removal mask; does not change pixels before approval.
function backgroundMask(pixels: ImageData) {
  const { data: d, width: w, height: h } = pixels;
  const seen = new Uint8Array(w*h), queue = new Int32Array(w*h);
  let head = 0, tail = 0;
  const visit = (i: number) => {
    if (seen[i]) return;
    seen[i] = 1;
    const j = i*4, lo = Math.min(d[j], d[j+1], d[j+2]), hi = Math.max(d[j], d[j+1], d[j+2]);
    if (d[j+3] === 0 || (lo >= 205 && hi-lo <= 8)) queue[tail++] = i;
  };
  for (let x=0;x<w;x++) { visit(x); visit((h-1)*w+x); }
  for (let y=0;y<h;y++) { visit(y*w); visit(y*w+w-1); }
  while (head<tail) {
    const i=queue[head++];
    if (i%w>0) visit(i-1);
    if (i%w<w-1) visit(i+1);
    if (i>=w) visit(i-w);
    if (i<w*(h-1)) visit(i+w);
  }
  return queue.subarray(0, tail);
}
function canvasPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob?.type === 'image/png' ? resolve(blob) : reject(Error('Could not retain the edited photo losslessly.')), 'image/png'));
}

export async function prepareImageUpload(file: File, confirmRemoval?: () => boolean): Promise<PreparedUpload> {
  if (!file.size || file.size > MAX_INPUT_BYTES) throw Error('Choose JPG, PNG or WebP files up to 20 MB.');
  const info = inspectImage(new Uint8Array(await file.arrayBuffer()));
  const originalBlob = file.type === info.mime ? file : new Blob([file], { type: info.mime });
  const originalImage = await openImage(originalBlob);
  const w = originalImage.naturalWidth, h = originalImage.naturalHeight;
  const original = prepared(originalBlob, info.mime, w, h);
  // Large, animated and profile-sensitive sources must not be flattened or
  // downsampled. Keep them unchanged unless a user explicitly edits a still.
  const canvasAllowed = w * h <= MAX_CANVAS_PIXELS && w <= 16383 && h <= 16383 && !info.animated;
  if (!canvasAllowed || (!confirmRemoval && !info.mayOptimize)) return { image: ensureFits(original), savedBytes: 0 };
  let decoded: ReturnType<typeof imageCanvas> | undefined;
  try { decoded = imageCanvas(originalImage); }
  catch { return { image: ensureFits(original), savedBytes: 0 }; }
  const { canvas, ctx, pixels } = decoded;
  try {
    if (confirmRemoval) {
      const mask = backgroundMask(pixels);
      if (mask.length > 0 && mask.length < w*h*.85 && confirmRemoval()) {
        if (original.blob.size > MAX_STORAGE_BYTES) throw Error('The original exceeds 5 MB and cannot be backed up. Upload without background removal or choose a smaller source.');
        for (const index of mask) pixels.data[index*4+3] = 0;
        ctx.putImageData(pixels, 0, 0);
        // Read the final intended canvas pixels, including premultiplied alpha.
        const edited = ctx.getImageData(0, 0, w, h);
        const png = prepared(await canvasPng(canvas), 'image/png', w, h);
        const image = ensureFits(await smallestVerified(edited, png));
        return { image, backup: original, savedBytes: 0 };
      }
    }
    const image = ensureFits(info.mayOptimize ? await smallestVerified(pixels, original) : original);
    return { image, savedBytes: original.blob.size - image.blob.size };
  } finally { canvas.width = 1; canvas.height = 1; }
}

export function storageImageName(image: Prepared, prefix = '', suffix = '') {
  return prefix + crypto.randomUUID() + suffix + '.' + image.extension;
}

// Derived previews are opt-in for the storefront; the full-size prepared
// image remains unchanged, and lossless encoding is verified at each size.
export async function prepareResponsiveVariants(image:Prepared,widths:number[]):Promise<{width:number;blob:Blob}[]>{
  if(image.width*image.height>MAX_CANVAS_PIXELS)return [];
  const info=inspectImage(new Uint8Array(await image.blob.arrayBuffer()));
  if(info.animated|| (info.mime==='image/png'&&!info.mayOptimize))return [];
  const canvas=document.createElement('canvas');
  try{
    const source=await openImage(image.blob);
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)return [];
    const outputs:{width:number;blob:Blob}[]=[];
    for(const width of widths){
      if(width>=image.width)continue;
      canvas.width=width;canvas.height=Math.max(1,Math.round(image.height*width/image.width));
      ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
      ctx.drawImage(source,0,0,canvas.width,canvas.height);
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
      const blob=await losslessWebP(pixels);
      if(blob&&blob.size<image.blob.size&&await pixelsMatch(blob,pixels))outputs.push({width,blob});
    }
    return outputs;
  }catch{return []}finally{canvas.width=1;canvas.height=1}
}
