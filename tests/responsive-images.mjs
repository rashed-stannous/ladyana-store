import assert from 'node:assert/strict';
import fs from 'node:fs';
// Test the actual resolver after compiling with Vite's esbuild.
import {transform} from 'esbuild';
const src=fs.readFileSync(new URL('../src/imageVariants.ts',import.meta.url),'utf8');
const catalog=JSON.parse(fs.readFileSync(new URL('../src/imageVariants.generated.json',import.meta.url),'utf8'));
const {code}=await transform(src.replace("import catalog from './imageVariants.generated.json';",'const catalog = '+JSON.stringify(catalog)+';'),{loader:'ts',format:'esm'});
const {responsiveVariants,responsiveSrcSet,IMAGE_CACHE_SECONDS}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
assert.equal(IMAGE_CACHE_SECONDS,'2592000');
for(const [url,variants] of Object.entries(catalog)){
 assert.deepEqual(responsiveVariants(url),variants);
 assert.equal(variants.at(-1).src,url);
 assert(variants.every((v,i)=>!i||v.width>variants[i-1].width));
 assert(variants.slice(0,-1).every(v=>v.src.includes('/responsive/')));
 assert.equal(responsiveSrcSet(url),variants.map(v=>v.src+' '+v.width+'w').join(', '));
}
const base='https://hzvysxorvicovdtnmiak.supabase.co/storage/v1/object/public/product-images/';
const id='243d9d3d-6dc2-4eae-b25d-138b9ef774ac';
const url=base+'r240_480-o1000-'+id+'.png';
assert.deepEqual(responsiveVariants(url),[{width:240,src:base+'responsive/'+id+'-w240.webp'},{width:480,src:base+'responsive/'+id+'-w480.webp'},{width:1000,src:url}]);
assert.equal(responsiveVariants(base+'homepage-r480_960-o1800-'+id+'.webp').length,3);
assert.equal(responsiveSrcSet(base+id+'.png'),'');
assert.equal(responsiveSrcSet('https://example.com/r240-o1000-'+id+'.png'),'');
console.log('Passed all '+Object.keys(catalog).length+' existing responsive mappings, future upload naming and safe original fallback');
