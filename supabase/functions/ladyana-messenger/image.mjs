export async function digest(bytes){const h=await crypto.subtle.digest('SHA-256',bytes);return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('')}
export function supported(b){return b.length>12&&((b[0]===255&&b[1]===216&&b[2]===255)||(b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71)||(String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP'))}
export async function fingerprint(bytes,ImageMagick,MagickGeometry){
 if(bytes.length>5_000_000||!supported(bytes))throw Error('unsupported-image');
 const content_hash=await digest(bytes);
 const pixels=ImageMagick.read(bytes,img=>{
  if(img.width*img.height>16_000_000||img.width<20||img.height<20)throw Error('image dimensions');
  img.autoOrient();const g=new MagickGeometry(16,16);g.ignoreAspectRatio=true;img.resize(g);
  const rgba=img.getPixels(p=>p.toByteArray(0,0,16,16,'RGBA'));if(!rgba||rgba.length!==1024)throw Error('pixel read');
  const rgb=[];for(let i=0;i<rgba.length;i+=4){const a=rgba[i+3]/255;for(let j=0;j<3;j++)rgb.push(Math.round(rgba[i+j]*a+250*(1-a)))}
  return rgb;
 });
 return {content_hash,pixels};
}
export function catalogueURL(raw,supabaseURL){
 if(/^data:image\/(?:jpeg|png|webp);base64,/.test(raw))return raw;
 const u=new URL(raw,'https://ladyanabd.com');if(u.protocol!=='https:'||u.username||u.password)throw Error('url');
 if(u.origin===new URL(supabaseURL).origin&&u.pathname.startsWith('/storage/v1/object/public/product-images/'))return u.href;
 if(u.origin==='https://ladyanabd.com'&&u.pathname.startsWith('/photos/'))return u.href;
 throw Error('unapproved catalogue url');
}
export async function downloadImage(raw,kind,supabaseURL){
 const url=kind==='catalogue'?catalogueURL(raw,supabaseURL):raw;
 if(url.startsWith('data:')){const b=Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));if(b.length>5_000_000)throw Error('image size');return b;}
 const u=new URL(url);if(kind==='messenger'&&(u.protocol!=='https:'||u.username||u.password||!/(^|\.)(fbcdn\.net|fbsbx\.com|facebook\.com)$/.test(u.hostname)))throw Error('unapproved attachment host');
 const r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(10000)});if(!r.ok||!r.body||Number(r.headers.get('content-length'))>5_000_000)throw Error('download failed');
 const reader=r.body.getReader();let length=0;const parts=[];for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>5_000_000){await reader.cancel();throw Error('image size')}parts.push(value)}
 const out=new Uint8Array(length);let offset=0;for(const p of parts){out.set(p,offset);offset+=p.length}return out;
}
