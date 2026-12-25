export const STORE='https://ladyanabd.com';
export const normalize=s=>String(s??'').normalize('NFKC').replace(/[০-৯]/g,n=>String('০১২৩৪৫৬৭৮৯'.indexOf(n))).toLowerCase().trim();
export const compact=s=>normalize(s).replace(/[^a-z0-9\p{L}\p{M}]/gu,'');
const skuPattern=/\b(?:ls|lb)\s*[- ]?\s*(?:\d{1,3}|leopard)\b/gi;
const aliases={black:['কালো','kalo'],white:['সাদা','shada','sada'],brown:['বাদামি','বাদামী'],beige:['বেইজ','বেজ'],nude:['নুড','নিউড'],pink:['পিংক','পিঙ্ক','গোলাপি','গোলাপী'],burgundy:['বার্গান্ডি'],silver:['সিলভার','রুপালি'],apricot:['এপ্রিকট'],green:['সবুজ'],maroon:['মেরুন'],khaki:['খাকি']};
export function detectColour(text, options=[]){const t=normalize(text);const sorted=[...options].sort((a,b)=>b.length-a.length);return sorted.find(c=>normalize(c).length>2&&(t.includes(normalize(c))||(aliases[normalize(c)]??[]).some(x=>t.includes(x))))??null}
export function findProducts(text, products){
  const t=normalize(text),c=compact(t);const id=t.match(/^id\s*(\d+)$/);if(id)return products.filter(p=>p.id===Number(id[1]));const codes=[...t.matchAll(skuPattern)].map(x=>compact(x[0]));
  if(codes.length){let list=products.filter(p=>codes.some(code=>compact(p.sku).startsWith(code)&&(!/\d$/.test(code)||!/^\d/.test(compact(p.sku).slice(code.length)))));
    const color=detectColour(t,list.flatMap(p=>p.colours??[]));
    if(color){const byCode=list.filter(p=>compact(p.sku).endsWith(compact(color)));if(byCode.length)list=byCode;}
    return list;
  }
  const exact=products.filter(p=>compact(p.name).length>=5&&c.includes(compact(p.name)));
  if(exact.length)return exact;
  return products.filter(p=>{const short=compact(p.name.split(':')[0]);return short.length>=6&&c.includes(short)});
}
export function sizeFrom(text){return normalize(text).replace(skuPattern,'').match(/(?:^|[^\d])([3-4][0-9])(?:[^\d]|$)/)?.[1]??null}
export function stockReply(p, text='', old={}){
 const t=normalize(text), size=sizeFrom(t)??old.size??null, colour=detectColour(t,p.colours)??old.colour??(p.colours.length===1?p.colours[0]:null);
 const prices='মূল্য: ৳'+p.price.toLocaleString('en-US')+(p.compare_price>p.price?' (রেগুলার ৳'+p.compare_price.toLocaleString('en-US')+')':'')+'।';
 const header='জি! '+p.name+(p.sku?' ('+p.sku+')':'')+' — '+prices+'\n';
 const end='\nঅর্ডার করতে: '+STORE;
 const context={product_id:p.id,size,colour};
 if(!p.stock)return {reply:header+'দুঃখিত, এই প্রোডাক্টটি বর্তমানে স্টকে নেই।'+end,context};
 if(size&&!p.sizes.includes(size))return {reply:header+'এই সাইজটি তালিকাভুক্ত নেই। অন্য সাইজ জানতে চাইলে বলুন।'+end,context};
 if(p.variant_stock==null){
   if(p.sizes.length===1&&p.colours.length===1)return {reply:header+'বর্তমানে স্টকে আছে।'+end,context};
   return {reply:header+'প্রোডাক্টটি স্টকে আছে, তবে নির্দিষ্ট সাইজ/কালারের স্টক এখনও আলাদাভাবে যাচাই করা হয়নি। আমাদের টিম নিশ্চিত করে জানাবে। আপনার পছন্দের '+(p.cat==='Footwear'?'সাইজ ও কালার':'কালার')+' বলবেন?'+end,context,handoff:true};
 }
 if(colour&&size){const n=p.variant_stock?.[colour]?.[size];return {reply:header+colour+' / '+size+' সাইজ '+(Number.isInteger(n)&&n>0?'বর্তমানে স্টকে আছে।':'বর্তমানে স্টকে নেই।')+end,context};}
 const available=p.colours.flatMap(c=>{const ss=p.sizes.filter(s=>(!size||s===size)&&Number.isInteger(p.variant_stock?.[c]?.[s])&&p.variant_stock[c][s]>0);return (!colour||colour===c)&&ss.length?[c+': '+ss.join(', ')]:[]});
 return {reply:header+(available.length?'বর্তমানে পাওয়া যাচ্ছে:\n'+available.join('\n'):'এই অপশনটি এখন স্টকে নেই।')+end,context};
}
export function fingerprintDistance(a,b){if(a.length!==b.length||!a.length)return 1;let d=0;for(let i=0;i<a.length;i++)d+=Math.abs(a[i]-b[i]);return d/(a.length*255);}
export function matchPhoto(query, refs, activeIds, limit=3){
 const best=new Map();
 for(const x of refs){if(!activeIds.has(x.product_id))continue;const d=x.content_hash===query.content_hash?0:fingerprintDistance(query.pixels,x.pixels);if(!best.has(x.product_id)||best.get(x.product_id)>d)best.set(x.product_id,d);}
 const ordered=[...best.entries()].sort((a,b)=>a[1]-b[1]);
 if(!ordered.length||ordered[0][1]>.13)return {kind:'none',ids:[]};
 const [first,next]=ordered;
 if(first[1]<=.035&&(!next||next[1]-first[1]>=.035))return {kind:'match',ids:[first[0]]};
 return {kind:'confirm',ids:ordered.filter(x=>x[1]<=Math.min(.13,first[1]+.06)).slice(0,limit).map(x=>x[0])};
}
export function choiceReply(list){return 'সঠিক প্রোডাক্ট নিশ্চিত করতে নিচের কোডটি লিখবেন?\n'+list.map(p=>p.name+' — '+(p.sku||'ID '+p.id)).join('\n')+'\n'+STORE;}
export function generalReply(text,settings){let t=normalize(text);
 if(/human|agent|মানুষ|সহায়তা|সহায়তা|অভিযোগ|complaint|refund|return|রিটার্ন|exchange|এক্সচেঞ্জ|cancel|ক্যানসেল/.test(t))return {reply:'আপনার মেসেজটি আমাদের টিমের জন্য রেখে দিচ্ছি। একজন প্রতিনিধি যাচাই করে উত্তর দেবেন।',handoff:true};
 if(/delivery|shipping|ডেলিভারি|কুরিয়ার|কুরিয়ার|courier/.test(t)&&settings&&Number.isInteger(settings.delivery_fee)&&Number.isInteger(settings.outside_delivery_fee))return {reply:'ডেলিভারি চার্জ: ঢাকার মধ্যে ৳'+settings.delivery_fee+' এবং ঢাকার বাইরে ৳'+settings.outside_delivery_fee+'। অর্ডার: '+STORE};
 if(/^(hi|hello|hey|assalamu|salam|হাই|হ্যালো|আসসালাম|সালাম)/.test(t))return {reply:'স্বাগতম Ladyana-তে! ❤️ আমি Ladyana-এর স্বয়ংক্রিয় সহকারী। জুতা বা ব্যাগের ছবি, নাম অথবা প্রোডাক্ট কোড পাঠান।'};
 return {reply:'আপু, কোন প্রোডাক্টটি সম্পর্কে জানতে চান? ছবি, নাম অথবা প্রোডাক্ট কোড পাঠালে ওয়েবসাইট থেকে মূল্য ও স্টক যাচাই করে জানাবো। আমাদের সংগ্রহ: '+STORE};
}
