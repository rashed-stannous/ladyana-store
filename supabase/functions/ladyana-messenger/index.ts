import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {createClient} from 'npm:@supabase/supabase-js@2.118.0';
import {ImageMagick,initializeImageMagick,MagickGeometry} from 'npm:@imagemagick/magick-wasm@0.0.47';
import {normalize,findProducts,stockReply,matchPhoto,choiceReply,generalReply,STORE} from './core.mjs';
import {digest,fingerprint,downloadImage} from './image.mjs';
const env=(k:string)=>Deno.env.get(k)||'';
const base=env('SUPABASE_URL');
const db=createClient(base,env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
const headers={'Content-Type':'application/json','Cache-Control':'no-store'};
const json=(x:unknown,status=200)=>new Response(JSON.stringify(x),{status,headers});
const enc=new TextEncoder();
let magick:Promise<void>|undefined;
function init(){return magick??=Deno.readFile(new URL('magick.wasm',import.meta.resolve('npm:@imagemagick/magick-wasm@0.0.47'))).then(b=>initializeImageMagick(b));}
async function hmac(secret:string,value:Uint8Array){const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);const result=await crypto.subtle.sign('HMAC',key,value);return [...new Uint8Array(result)].map(b=>b.toString(16).padStart(2,'0')).join('')}
function safeEqual(a:string,b:string){if(a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;}
function check<T>(result:{data:T,error:unknown}):T{if(result.error)throw Error('database failure');return result.data;}
const productFields='id,name,sku,cat,price,compare_price,stock,sizes,colours,variant_stock,image_url,images';
async function products(){return check(await db.from('products').select(productFields).eq('active',true).gt('price',0).order('id').limit(1000));}
async function authorizedAdmin(req:Request){const token=req.headers.get('authorization')?.replace(/^Bearer /i,'');if(!token)return false;const {data,error}=await db.auth.getUser(token);if(error||!data.user)return false;const m=await db.from('admin_members').select('user_id').eq('user_id',data.user.id).maybeSingle();return !m.error&&!!m.data;}
async function indexPhoto(req:Request){if(!await authorizedAdmin(req))return json({error:'forbidden'},403);const b=await req.json();const id=Number(b.product_id),index=Number(b.photo_index);if(!Number.isSafeInteger(id)||!Number.isSafeInteger(index)||index<0||index>10)return json({error:'invalid input'},400);
 const p=check(await db.from('products').select('id,image_url,images').eq('id',id).eq('active',true).single());
 const sources=[...new Set([p.image_url,...(p.images??[])].filter(Boolean))];if(!sources[index])return json({error:'no photo at index'},404);
 const source=sources[index],source_hash=await digest(enc.encode(source));await init();const fp=await fingerprint(await downloadImage(source,'catalogue',base),ImageMagick,MagickGeometry);
 check(await db.from('ladyana_messenger_photos').upsert({product_id:id,source_hash,...fp},{onConflict:'product_id,source_hash'}));return json({indexed:true,product_id:id,photo_index:index});
}
async function matchImage(url:string,ps:any[]){await init();const f=await fingerprint(await downloadImage(url,'messenger',base),ImageMagick,MagickGeometry);
 const refs=check(await db.from('ladyana_messenger_photos').select('product_id,source_hash,content_hash,pixels').limit(4000));
 // An index entry may be used only if that URL is still in the live product gallery.
 const current=new Map<number,Set<string>>();await Promise.all(ps.map(async p=>{const keys=await Promise.all([...new Set([p.image_url,...(p.images??[])].filter(Boolean))].map(s=>digest(enc.encode(String(s)))));current.set(p.id,new Set(keys));}));
 const live=refs.filter(x=>current.get(x.product_id)?.has(x.source_hash));const coverage=new Set(live.map(x=>x.product_id));
 const match=matchPhoto(f,live,new Set(ps.map(p=>p.id)));
 // Incomplete index: even a close match cannot prove uniqueness.
 const expectedCount=[...current.values()].reduce((n,s)=>n+s.size,0);
 if((coverage.size<ps.length||live.length<expectedCount)&&match.kind==='match')return {kind:'confirm',ids:match.ids};
 return match;
}
async function send(recipient:string,reply:string){const version=env('META_GRAPH_VERSION');if(!/^v\d+\.\d+$/.test(version))throw Error('graph version');const page=env('META_PAGE_ID');
 const r=await fetch('https://graph.facebook.com/'+version+'/'+page+'/messages',{method:'POST',headers:{Authorization:'Bearer '+env('META_PAGE_ACCESS_TOKEN'),'Content-Type':'application/json'},body:JSON.stringify({recipient:{id:recipient},messaging_type:'RESPONSE',message:{text:reply.slice(0,1900)}}),signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('send failed '+r.status);
}
async function processEvent(ev:any,page:string){const message=ev.message;const sender=ev.sender?.id;const mid=message?.mid;
 if(!sender||!/^[0-9]+$/.test(sender)||!mid||typeof mid!=='string'||message.is_echo||ev.recipient?.id!==page||sender===page||!Number.isFinite(ev.timestamp)||Date.now()-ev.timestamp>24*3600*1000||ev.timestamp>Date.now()+60000)return;
 const secret=env('META_APP_SECRET');const event_hash=await hmac(secret,enc.encode(mid)),sender_hash=await hmac(secret,enc.encode(sender));
 const claim=await db.from('ladyana_messenger_events').insert({event_hash}).select('event_hash').single();if(claim.error?.code==='23505')return;if(claim.error)throw Error('event claim failed');
 // Keep operational metadata only; do not record customer messages, images or raw IDs.
 const prev=check(await db.from('ladyana_messenger_context').select('product_id,size,colour,paused,updated_at').eq('sender_hash',sender_hash).maybeSingle());
 const context=prev&&Date.now()-Date.parse(prev.updated_at)<24*3600*1000?prev:null;if(context?.paused)return;
 const text=typeof message.text==='string'?message.text.slice(0,1000):'';
 const ps=await products();
 let outcome:any;let matched:any[]=[];
 const attachments=Array.isArray(message.attachments)?message.attachments.filter((x:any)=>x.type==='image'&&typeof x.payload?.url==='string'):[];
 if(/\b(human|agent|complaint|refund|return|exchange|cancel)\b|মানুষ|অভিযোগ|রিটার্ন|এক্সচেঞ্জ|ক্যানসেল/i.test(text)){outcome=generalReply(text,null);}
 else if(attachments.length){
   if(attachments.length!==1){outcome={reply:'একবারে একটি প্রোডাক্টের ছবি পাঠাবেন, তাহলে সঠিকভাবে মিলিয়ে দেখতে পারবো।'};}
   else{try{const m=await matchImage(attachments[0].payload.url,ps);matched=m.ids.map(id=>ps.find(p=>p.id===id)).filter(Boolean);if(m.kind==='match'&&matched.length===1)outcome=stockReply(matched[0],text);else if(matched.length)outcome={reply:choiceReply(matched)};}catch{console.warn('photo matching unavailable');}
     if(!outcome)outcome={reply:'ছবিটি দিয়ে সঠিক প্রোডাক্টটি নিশ্চিত করতে পারলাম না। অনুগ্রহ করে Ladyana-এর প্রোডাক্ট কোড বা নাম পাঠান। আমাদের টিম প্রয়োজনে যাচাই করবে। '+STORE};}
 }else{
   matched=findProducts(text,ps);
   if(matched.length===1)outcome=stockReply(matched[0],text);
   else if(matched.length>1)outcome={reply:choiceReply(matched.slice(0,5))};
   else if(context?.product_id&&/price|stock|available|size|colour|color|দাম|মূল্য|প্রাইস|স্টক|সাইজ|কালার|এভেইলেবল|^[০-৯0-9]{2}$|\b(?:black|white|nude|beige|brown|pink|burgundy)\b|কালো|সাদা|নুড|বেইজ/i.test(text)){
     const p=ps.find(x=>x.id===context.product_id);if(p)outcome=stockReply(p,text,context);
   }
   if(!outcome){const settings=check(await db.from('store_settings').select('delivery_fee,outside_delivery_fee').eq('id',1).maybeSingle());outcome=generalReply(text,settings);}
 }
 // Persist the last verified product and opt-out. Paused chats stay in the Page Inbox for a human.
 const next={sender_hash,product_id:outcome.context?.product_id??null,size:outcome.context?.size??null,colour:outcome.context?.colour??null,paused:!!outcome.handoff&&!outcome.context,updated_at:new Date().toISOString()};
 check(await db.from('ladyana_messenger_context').upsert(next,{onConflict:'sender_hash'}));
 await send(sender,outcome.reply);
}
Deno.serve(async(req)=>{
 const u=new URL(req.url);
 try{
 if(req.method==='POST'&&u.pathname.endsWith('/index-photo'))return await indexPhoto(req);
 if(req.method==='GET'){
   const token=env('META_VERIFY_TOKEN');
   if(u.searchParams.has('hub.mode'))return token&&u.searchParams.get('hub.mode')==='subscribe'&&safeEqual(u.searchParams.get('hub.verify_token')??'',token)?new Response(u.searchParams.get('hub.challenge')??'',{headers:{'Content-Type':'text/plain'}}):json({error:'forbidden'},403);
   return json({status:'ready',active:env('MESSENGER_ENABLED')==='true'&&!!(env('META_APP_SECRET')&&env('META_PAGE_ACCESS_TOKEN')&&env('META_PAGE_ID')&&env('META_GRAPH_VERSION'))});
 }
 if(req.method!=='POST')return json({error:'method'},405);
 if(!env('META_APP_SECRET'))return json({error:'not configured'},503);
 if(Number(req.headers.get('content-length'))>512000)return json({error:'body too large'},413);
 const raw=new Uint8Array(await req.arrayBuffer());if(raw.length>512000)return json({error:'body too large'},413);
 const expected='sha256='+await hmac(env('META_APP_SECRET'),raw);if(!safeEqual(req.headers.get('x-hub-signature-256')??'',expected))return json({error:'forbidden'},403);
 if(env('MESSENGER_ENABLED')!=='true')return json({status:'disabled'});
 const page=env('META_PAGE_ID');if(!page||!env('META_PAGE_ACCESS_TOKEN')||!env('META_GRAPH_VERSION'))return json({error:'not configured'},503);
 const body=JSON.parse(new TextDecoder().decode(raw));if(body.object!=='page')return json({status:'ignored'});
 const events=(body.entry??[]).filter((e:any)=>e.id===page).flatMap((e:any)=>e.messaging??[]).slice(0,50);
 // Return promptly to Meta; the signed delivery is handled in an Edge background task.
 EdgeRuntime.waitUntil((async()=>{for(const ev of events){try{await processEvent(ev,page)}catch{console.error('Messenger event processing failed');}}
   const old=new Date(Date.now()-7*86400000).toISOString();await db.from('ladyana_messenger_events').delete().lt('created_at',old);await db.from('ladyana_messenger_context').delete().lt('updated_at',old);
 })());
 return new Response('EVENT_RECEIVED');
 }catch{console.error('Messenger request failed');return json({error:'request failed'},500);}
});
