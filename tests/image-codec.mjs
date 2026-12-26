// Offline test of the exact WASM codec and encoder settings used in the worker.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import encode,{init as initEncode} from '@jsquash/webp/encode.js';
import decode,{init as initDecode} from '@jsquash/webp/decode.js';
globalThis.ImageData=class ImageData {
  constructor(data,width,height){this.data=data;this.width=width;this.height=height}
};
const base=new URL('../node_modules/@jsquash/webp/codec/',import.meta.url);
await initEncode(await WebAssembly.compile(fs.readFileSync(new URL('enc/webp_enc_simd.wasm',base))));
await initDecode(await WebAssembly.compile(fs.readFileSync(new URL('dec/webp_dec.wasm',base))));
const width=160,height=120,data=new Uint8ClampedArray(width*height*4);
for(let y=0;y<height;y++)for(let x=0;x<width;x++){
 const i=(y*width+x)*4;
 data.set([x%256,(y*2)%256,(x+y)%256,(x+y)%5===0?0:(x*y)%256],i);
}
const original=new ImageData(data,width,height);
const bytes=await encode(original,{lossless:1,near_lossless:100,exact:1,quality:35,method:2});
const decoded=await decode(bytes);
assert.equal(decoded.width,width);assert.equal(decoded.height,height);
assert.deepEqual(decoded.data,data);
console.log('Passed: actual WebP codec preserves resolution and all RGBA channels exactly');
