import {supabase} from './supabase';
import {prepareResponsiveVariants,storageImageName, type PreparedUpload} from './imageUpload';
import {IMAGE_CACHE_SECONDS,RESPONSIVE_BUCKET} from './imageVariants';
type Image=PreparedUpload['image'];
export async function uploadResponsiveImage(image:Image,homepage=false){
  const bucket=supabase.storage.from(RESPONSIVE_BUCKET);
  const prefix=homepage?'homepage-':'';
  const uuid=crypto.randomUUID();
  const uploaded:string[]=[];
  let path=storageImageName(image,prefix);
  // An optional derivative failure must never prevent a valid original upload.
  try{
    const variants=await prepareResponsiveVariants(image,homepage?[240,480,960,1440,1920]:[240,480,960]);
    for(const variant of variants){
      const key='responsive/'+uuid+'-w'+variant.width+'.webp';
      const {error}=await bucket.upload(key,variant.blob,{contentType:'image/webp',cacheControl:IMAGE_CACHE_SECONDS,upsert:false});
      if(error)throw error;
      uploaded.push(key);
    }
    if(uploaded.length)path=prefix+'r'+variants.map(v=>v.width).join('_')+'-o'+image.width+'-'+uuid+'.'+image.extension;
  }catch(err){
    if(uploaded.length)await bucket.remove(uploaded).catch(()=>undefined);
    uploaded.length=0;
    console.warn('Responsive previews skipped; retaining full-size photo.',err);
  }
  const {error}=await bucket.upload(path,image.blob,{contentType:image.mime,cacheControl:IMAGE_CACHE_SECONDS,upsert:false});
  if(error){if(uploaded.length)await bucket.remove(uploaded).catch(()=>undefined);throw error}
  return {path,url:bucket.getPublicUrl(path).data.publicUrl};
}
