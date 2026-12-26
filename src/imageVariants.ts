import catalog from './imageVariants.generated.json';
type Variant = {width:number;src:string};
const mapped:Record<string,Variant[]> = catalog;
export const RESPONSIVE_BUCKET = 'product-images';
export const IMAGE_CACHE_SECONDS = '2592000';
const base = 'https://hzvysxorvicovdtnmiak.supabase.co/storage/v1/object/public/product-images/';
export const CARD_SIZES = '(max-width: 600px) 46vw, (max-width: 900px) 45vw, 23vw';
export const DETAIL_SIZES = '(max-width: 600px) 90vw, (max-width: 1000px) 44vw, 480px';
export const CATEGORY_SIZES = '(max-width: 600px) 92vw, 31vw';
export function responsiveVariants(src:string):Variant[]{
  if(mapped[src])return mapped[src];
  if(!src.startsWith(base))return [];
  const match=/^(?:homepage-)?r([0-9_]+)-o([1-9][0-9]*)-([a-f0-9-]{36})\.(?:webp|png|jpg)$/.exec(src.slice(base.length));
  if(!match)return [];
  const original=Number(match[2]);
  const widths=[...new Set(match[1].split('_').map(Number))].filter(w=>[240,480,960,1440,1920].includes(w)&&w<original).sort((a,b)=>a-b);
  if(!widths.length)return [];
  return [...widths.map(width=>({width,src:base+'responsive/'+match[3]+'-w'+width+'.webp'})),{width:original,src}];
}
export function responsiveSrcSet(src:string){return responsiveVariants(src).map(v=>v.src+' '+v.width+'w').join(', ')}
