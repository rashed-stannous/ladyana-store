import {ResponsiveImage} from './ResponsiveImage';
import React,{useEffect,useRef,useState} from 'react'
import {alertText} from '../inventory'
import {allocate,current,downloadStock,importStock,summarize} from '../bulkStock'
import type {Product, Draft, Edits} from '../bulkStock'
import './Inventory.css'

type Props={products:Product[]; save:(changes:any[])=>Promise<void>; refresh:()=>Promise<void>}
function Counter({label,value,onChange}:{label:string;value:number|null;onChange:(n:number|null)=>void}){
 return <div className={'inv-counter '+(value===0?'none':value===1?'last':'')}>
  <button type="button" aria-label={'Decrease '+label} disabled={!value} onClick={()=>onChange(value!-1)}>−</button>
  <input aria-label={label} type="number" min={0} step={1} inputMode="numeric" value={value??''}
    placeholder="–" onFocus={e=>e.target.select()} onChange={e=>onChange(e.target.value===''?null:Number(e.target.value))}/>
  <button type="button" aria-label={'Increase '+label} onClick={()=>onChange((value??0)+1)}>+</button>
 </div>
}
function StockCard({p,d,update,undo,changed}:{p:Product;d:Draft;update:(next:Draft)=>void;undo:()=>void;changed:boolean}){
 if(d.revision!==p.stock_revision) return <article className="inv-card dirty">
  <strong>{p.name} · #{p.id}</strong>
  <p role="alert">Stock changed since you started. Discard this edit to see the latest counts.</p>
  <button onClick={undo}>Discard this edit</button>
 </article>
 const cells=d.counts?Object.values(d.counts).flatMap(r=>Object.values(r)):[d.stock]
 const sum=cells.reduce<number>((total,n)=>total+(n??0),0)
 const splitting=d.counts&&!p.variant_stock
 const alert=alertText(p)
 const label=(p.sku||p.name)+' #'+p.id
 return <article className={'inv-card'+(changed?' dirty':'')}>
  <div className="inv-flex">
   {p.image_url&&<ResponsiveImage src={p.image_url} alt="" sizes="80px"/>}
   <div className="inv-info"><strong>{p.name}</strong><small>{label} · {p.active?'Published':'Draft'}</small>
    <small>{p.cat} · {p.variant_stock?'By colour and size':'Shared stock'}</small>
   </div>
   <div className="inv-indicator">{changed&&<button onClick={undo}>Undo</button>}<strong>{p.stock}{changed&&' → '+sum}</strong></div>
  </div>
  {d.counts?<><div className="inv-scroll"><table><thead><tr><th>Colour</th>{p.sizes.map(s=><th key={s}>{s}</th>)}</tr></thead>
   <tbody>{p.colours.map(c=><tr key={c}><th>{c}</th>{p.sizes.map(s=><td key={s}><Counter label={label+' '+c+' / '+s} value={d.counts![c][s]}
    onChange={v=>update({...d,counts:{...d.counts,[c]:{...d.counts![c],[s]:v}}})}/></td>)}</tr>)}</tbody></table></div>
   {splitting&&<div className="inv-flex inv-allocation"><span>{sum} of {p.stock} allocated · {cells.filter(v=>v===null).length} blank</span>
    {cells.includes(null)&&<button onClick={()=>update(allocate(p,d,true))}>Fill blanks with 0</button>}</div>}
  </>:<div className="inv-flex inv-shared">
   <span>Shared qty</span><Counter label={label+' shared'} value={d.stock} onChange={stock=>update({...d,stock})}/>
   <button disabled={d.stock!==p.stock} onClick={()=>update(allocate(p,d))}>Split by colour &amp; size</button>
   <small>{p.colours.join(', ')} · {p.sizes.join(', ')}</small>
  </div>}
  {alert&&!changed&&<div className="inv-alert">{alert}</div>}
  {splitting&&<p>Count each unit under one listing only. Use 0 for an unavailable option. After saving, keep all tracked options for cancellations.</p>}
 </article>
}
export function Inventory({products,save,refresh}:Props){
 const [drafts,setDrafts]=useState<Edits>({})
 const [query,search]=useState(''),[cat,category]=useState('All'),[filter,choose]=useState('All')
 const [review,preview]=useState(false),[busy,setBusy]=useState(false),[message,tell]=useState('')
 const file=useRef<HTMLInputElement>(null)
 const changes=summarize(products,drafts),count=changes.length,invalid=changes.some(x=>x.error)
 const dirty=!!count
 const changed=new Set(changes.map(x=>x.p?.id))
 const visible=products.filter(p=>(cat==='All'||p.cat===cat)&&[p.name,p.sku,'#'+p.id,...p.colours].join(' ').toLowerCase().includes(query.trim().toLowerCase())&&
  (filter==='All'||(filter==='Published'&&p.active)||(filter==='Drafts'&&!p.active)||(filter==='Low stock'&&!!alertText(p))||
   (filter==='Shared'&&!p.variant_stock)||(filter==='Tracked'&&!!p.variant_stock)||(filter==='Changed'&&changed.has(p.id))))
 useEffect(()=>{
   if(!dirty)return
   function warn(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=true}
   window.addEventListener('beforeunload',warn)
   return ()=>window.removeEventListener('beforeunload',warn)
 },[dirty])
 function update(p:Product,d?:Draft){
   setDrafts(prev=>{
     const next={...prev}
     if(d&&summarize([p],{[p.id]:d}).length)next[p.id]=d
     else delete next[p.id]
     return next
   })
   tell('');preview(false)
 }
 function clear(){setDrafts({});tell('');preview(false);if(filter==='Changed')choose('All')}
 function goReview(){preview(true);tell('');window.scrollTo({top:0,behavior:'smooth'})}
 async function run(operation:()=>Promise<void>){
   if(busy)return
   tell('');setBusy(true)
   try{await operation()}catch(e:any){tell(e.message||'Please reload and check current stock.')}
   finally{setBusy(false)}
 }
 function load(f:File){void run(async()=>{
   const proposed=await importStock(f,products)
   if(!Object.keys(proposed).length){tell('No changed counts found.');return}
   setDrafts(proposed);goReview()
 })}
 function commit(){void run(async()=>{
   if(!count||invalid||!review)return
   await save(changes.map(x=>x.change))
   clear()
   tell('Saved '+count+' product'+(count>1?'s':'')+'.')
   await refresh()
 })}
 return <section className="inv">
  <fieldset disabled={busy}>
  <div className="inv-bar"><div>
   <b>{products.length} products</b><span> · {products.filter(p=>p.variant_stock).length} tracked by option</span>
  </div>
  <div className="inv-buttons">
   <button disabled={dirty||!products.length} onClick={()=>void run(async()=>{await downloadStock(products);tell('Excel export prepared for all products.')})}>Download Excel</button>
   <button disabled={dirty||!products.length} onClick={()=>file.current?.click()}>Import Excel</button>
   <input hidden style={{display:'none'}} type="file" accept=".xlsx" ref={file} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)load(f)}}/>
  </div></div>
  <details><summary>How to count stock · বাংলা নির্দেশনা</summary>
   <p lang="bn">শুধু মোট স্টক বদলাতে + বা − চাপুন। আলাদা হিসাব শুরু করতে Split by colour &amp; size চাপুন। প্রতিটি রং ও সাইজে বিক্রিযোগ্য সংখ্যা দিন। বাকি সব শূন্য হলে Fill blanks with 0 চাপুন। মোট সংখ্যা আগের সঙ্গে মিলতে হবে। প্রথমে Review changes, তারপর Save all চাপুন। একই জোড়া দুই লিস্টিংয়ে গুনবেন না।</p>
   <p lang="bn">একসঙ্গে অনেক পণ্য বদলাতে Download Excel থেকে নতুন ফাইল নিন। হলুদ ঘরগুলো সম্পাদনা করে Import Excel চাপুন। পরিবর্তন মিলিয়ে Save all চাপুন। ওয়েবসাইটের অর্ডারের জন্য আবার ম্যানুয়ালি স্টক কমাবেন না।</p>
   <p>Download all products, edit yellow cells in Inventory, then import the same XLSX. Use only available units. Shared totals can be corrected and saved before splitting. Red means sold out, amber means one left.</p>
  </details>
  <div className="inv-actions">
   <div role="status">{busy?'Working…':message|| (dirty?count+' changed · not saved':'Changes are reviewed before saving.')}</div>
   {dirty&&<div className="inv-buttons">
    <button onClick={()=>{if(window.confirm('Discard all unsaved counts?'))clear()}}>Discard all</button>
    {review?<><button onClick={()=>preview(false)}>Back to edit</button><button className="primary" disabled={invalid} onClick={commit}>Save all ({count})</button></>:
     <button className="primary" onClick={goReview}>Review changes ({count})</button>}
   </div>}
  </div>
  {review?<div className="inv-review">
   <h2>Review changes</h2>
   <p>Check every listing before saving. Splitting turns on permanent option tracking for that listing. One physical pair belongs to one listing.</p>
   {changes.map(({p,error,details,change},i)=><article className="inv-card" key={p?.id||i}>
    <strong>{p?.name} · {p?.sku} #{p?.id}</strong>
    {error?<p className="variant-error">{error}</p>:<>
     <p>{!p?.variant_stock&&change?.variant_stock?'Enable tracking · ':''}Total {p?.stock} → {change?.stock}</p>
     <div className="inv-deltas">{details.map(t=><span key={t}>{t}</span>)}</div></>}
    {p&&<button onClick={()=>update(p)}>Undo this product</button>}
   </article>)}
  </div>:<>
   <div className="inv-search">
    <input aria-label="Find stock" type="search" placeholder="Name, SKU, #ID or colour" value={query} onChange={e=>search(e.target.value)}/>
    <select aria-label="Category" value={cat} onChange={e=>category(e.target.value)}>{['All',...new Set(products.map(p=>p.cat))].map(c=><option value={c} key={c}>{c==='All'?'All categories':c}</option>)}</select>
    <select aria-label="Inventory filter" value={filter} onChange={e=>choose(e.target.value)}>{['All','Published','Drafts','Low stock','Shared','Tracked','Changed'].map(x=><option value={x} key={x}>{x==='All'?'All products':x}</option>)}</select>
   </div>
   {visible.map(p=><StockCard key={p.id} p={p} d={drafts[p.id]||current(p)} update={d=>update(p,d)} undo={()=>update(p)} changed={changed.has(p.id)}/>)}
   {!visible.length&&<p>No matching products.</p>}
  </>}
  </fieldset>
 </section>
}
