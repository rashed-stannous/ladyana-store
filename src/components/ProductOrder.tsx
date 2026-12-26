import {ResponsiveImage} from './ResponsiveImage';
import React,{useEffect,useState} from 'react';
import {supabase} from '../supabase';
import {orderProducts} from '../productOrder';
export function ProductOrder({settings,products,onSaved}:{settings:any,products:any[],onSaved:()=>Promise<void>}){
 const [ids,setIds]=useState<number[]>([]),[category,setCategory]=useState('All'),[busy,setBusy]=useState(false),[dirty,setDirty]=useState(false),[message,setMessage]=useState('');
 const active=products.filter(p=>p.active);
 const initial=()=>orderProducts(active,settings?.homepage?.productOrder).map(p=>Number(p.id));
 useEffect(()=>{setIds(initial());setDirty(false)},[products,settings?.homepage]);
 const ordered=orderProducts(active,ids);
 const visible=ordered.filter(p=>category==='All'||p.cat===category);
 function move(id:number,to:number){
  const subset=visible.map(p=>Number(p.id)),from=subset.indexOf(id);
  if(from<0||to<0||to>=subset.length||from===to)return;
  subset.splice(from,1);subset.splice(to,0,id);
  const selected=new Set(subset);let n=0;
  setIds(ordered.map(p=>selected.has(Number(p.id))?subset[n++]:Number(p.id)));
  setDirty(true);setMessage('');
 }
 async function save(){
  setBusy(true);setMessage('');
  try{
   const latest=await supabase.from('store_settings').select('homepage').eq('id',1).single();
   if(latest.error)throw latest.error;
   const current=latest.data.homepage||{};
   if(JSON.stringify(current.productOrder??[])!==JSON.stringify(settings?.homepage?.productOrder??[]))throw Error('The product order changed in another session. Refresh data before trying again.');
   const {error}=await supabase.from('store_settings').update({homepage:{...current,productOrder:ordered.map(p=>Number(p.id))}}).eq('id',1).eq('homepage',JSON.stringify(latest.data.homepage)).select('id').single();
   if(error)throw error;
   await onSaved();setDirty(false);setMessage('Product order saved. Refresh the shop to see the new order.');
  }catch(e:any){setMessage(e.message||'Unable to save product order. Please try again.')}finally{setBusy(false)}
 }
 return <section className="order-card product-order"><style>{`
 .product-order .po-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid #e9e1db}.product-order .po-row img{width:48px;height:60px;object-fit:contain;background:#F0EEE9}.product-order .po-name{flex:1;min-width:100px;overflow-wrap:anywhere}.product-order .po-name small{display:block}.product-order .po-buttons{display:flex;gap:5px;margin-left:auto}.product-order .po-buttons button,.product-order .po-action{border:1px solid #d5c4bb!important;padding:8px!important;min-width:42px;min-height:44px}.product-order button:disabled{opacity:.35;cursor:not-allowed}.product-order .po-toolbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:14px 0}.product-order select{font-size:16px;min-height:44px;padding:8px;border:1px solid #d5c4bb;background:white}
 `}</style><h2>Arrange published products</h2><p>Move items earlier or later in the shop's Featured order. Choose a category to rearrange only that category. Your changes also apply to automatic homepage selections; manually featured homepage products keep their own order.</p><div className="po-toolbar"><label>Category <select value={category} onChange={e=>setCategory(e.target.value)} disabled={busy}>{['All','Bags','Footwear','Dresses','Accessories'].map(c=><option key={c}>{c}</option>)}</select></label><button className="primary" type="button" disabled={!dirty||busy||!settings} onClick={save}>{busy?'Saving…':'Save product order'}</button><button className="po-action" type="button" disabled={!dirty||busy} onClick={()=>{setIds(initial());setDirty(false);setMessage('Unsaved changes discarded.')}}>Discard changes</button></div><p role="status">{message|| (dirty?'Unsaved changes':'')}</p>{!visible.length&&<p>No published products in this category.</p>}{visible.map((p,i)=><div className="po-row" key={p.id}><span>{i+1}.</span>{p.image_url&&<ResponsiveImage src={p.image_url} alt="" sizes="80px"/>}<div className="po-name"><b>{p.name}</b><small>{p.sku||'No SKU'} · {p.cat}</small></div><div className="po-buttons">{[[0,'⇈','Move to front'],[i-1,'↑','Move forward'],[i+1,'↓','Move backward'],[visible.length-1,'⇊','Move to back']].map(([to,symbol,label])=><button key={String(label)} type="button" title={String(label)} aria-label={label+' '+p.name} disabled={busy||Number(to)===i||Number(to)<0||Number(to)>=visible.length} onClick={()=>move(Number(p.id),Number(to))}>{symbol}</button>)}</div></div>)}<div className="po-toolbar"><button type="button" className="primary" disabled={!dirty||busy||!settings} onClick={save}>Save product order</button></div></section>
}
