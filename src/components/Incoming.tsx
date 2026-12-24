import React,{useState,useEffect} from 'react'
import {supabase} from '../supabase'
import './Incoming.css'

type Pair={id:number;eu:number;ordered:number;received:number}
type Style={id:number;batch:string;order_date:string;model:string;prefix:string;colour:string;photo:string;incoming_pairs:Pair[]}

export function Incoming({active}:{active:boolean}){
 const [styles,setStyles]=useState<Style[]>([])
 const [open,expand]=useState(new URLSearchParams(location.search).get('tab')==='incoming')
 const [draft,setDraft]=useState<Record<number,number|null>>({})
 const [review,setReview]=useState(false),[busy,setBusy]=useState(false),[message,tell]=useState('')
 const [reload,refresh]=useState(0)
 const lines=styles.flatMap(s=>s.incoming_pairs.map(p=>({...p,sku:s.prefix+'-'+p.eu,model:s.model,colour:s.colour})))
 const ordered=lines.reduce((n,l)=>n+l.ordered,0),received=lines.reduce((n,l)=>n+l.received,0)
 const changes=lines.filter(l=>l.id in draft&&draft[l.id]!==l.received)
 const dirty=changes.length>0
 const invalid=changes.some(l=>{const v=draft[l.id];return v==null||!Number.isInteger(v)||v<0||v>l.ordered})
 useEffect(()=>{
   if(!active||dirty)return
   let done=false
   async function load(){
     try{
       const {data,error}=await supabase.from('incoming_styles')
         .select('id,batch,order_date,model,prefix,colour,photo,incoming_pairs(id,eu,ordered,received)').order('id')
       if(error)throw error
       if(!done)setStyles((data||[]).map(s=>({...s,incoming_pairs:[...s.incoming_pairs].sort((a,b)=>a.eu-b.eu)})))
     }catch{if(!done)tell('Could not refresh incoming stock. Reload the page.')}
   }
   void load()
   return ()=>{done=true}
 },[active,reload,dirty])
 useEffect(()=>{
   if(!dirty)return
   function warn(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=true}
   window.addEventListener('beforeunload',warn)
   return ()=>window.removeEventListener('beforeunload',warn)
 },[dirty])
 function discard(){setDraft({});setReview(false);tell('')}
 async function save(){
   if(busy||!review||invalid||!dirty)return
   setBusy(true)
   try{
     const {data,error}=await supabase.rpc('record_incoming_pairs',{changes:changes.map(l=>({id:l.id,previous:l.received,received:draft[l.id]}))})
     if(error)throw error
     if(data!==changes.length)throw Error('Reload and check the saved counts.')
     setStyles(prev=>prev.map(s=>({...s,incoming_pairs:s.incoming_pairs.map(l=>({...l,received:draft[l.id]??l.received}))})))
     discard();tell('Receipt saved. Store stock unchanged.')
   }catch(e:any){tell(e.message||'Please reload and check received quantities.')}
   finally{setBusy(false)}
 }
 if(!styles.length&&!message)return null
 return <section className="inv incoming">
  <fieldset disabled={busy}>
   <div className="inv-bar">
    <div><strong>Incoming footwear</strong><div>{ordered-received} in transit · {received} received · {ordered} ordered</div></div>
    <button type="button" aria-expanded={open} disabled={dirty} onClick={()=>expand(!open)}>{open?'Hide shipment':'View shipment'}</button>
   </div>
   {message&&<p role="status">{message}</p>}
   {open&&<>
    <p lang="bn">পণ্য হাতে পেলে প্রতিটি সাইজে এখন পর্যন্ত মোট কত জোড়া পেয়েছেন লিখুন। সবগুলো পেলে Fill all received চাপুন। সেভ করলেও বিক্রির স্টক বদলাবে না। সঠিক লিস্টিং যাচাই করে আলাদাভাবে স্টক যোগ করুন।</p>
    <p>Received totals are for this shipment only. These SKUs are purchase references. No store listings are linked.</p>
    <div className="inv-actions">
     <span>{invalid?'Use whole counts from 0 to the quantity ordered.':dirty?changes.length+' unsaved counts':'Receipt log · separate from store stock'}</span>
     <div className="inv-buttons">
      {!dirty&&<><button onClick={()=>{tell('');refresh(n=>n+1)}}>Reload shipment</button>
       {received<ordered&&<button onClick={()=>{tell('');setDraft(Object.fromEntries(lines.map(l=>[l.id,l.ordered])))}}>Fill all received</button>}</>}
      {dirty&&<button onClick={discard}>Discard receipt edits</button>}
      {dirty&&(review?<><button onClick={()=>setReview(false)}>Back to counts</button><button className="primary" disabled={invalid} onClick={save}>Save receipt</button></>:
       <button className="primary" disabled={invalid} onClick={()=>setReview(true)}>Review receipt</button>)}
     </div>
    </div>
    {review?<div>
     <h3>Review received pairs</h3>
     <p>New total received · {received+changes.reduce((n,l)=>n+Number(draft[l.id])-l.received,0)} of {ordered}. Only save quantities physically received.</p>
     {changes.map(l=><div className="shipment-delta" key={l.id}><span>{l.model} · {l.colour} · {l.sku}</span><b>{l.received} → {draft[l.id]}</b></div>)}
    </div>:styles.map((s,i)=>{
     const total=s.incoming_pairs.reduce((n,l)=>n+l.ordered,0)
     const arrived=s.incoming_pairs.reduce((n,l)=>n+l.received,0)
     return <React.Fragment key={s.id}>
      {styles[i-1]?.batch!==s.batch&&<h3>{s.order_date} · {s.batch}</h3>}
      <article className="inv-card">
       <div className="inv-flex">
        {s.photo&&<img src={s.photo} alt={s.model+' '+s.colour}/>}
        <div className="inv-info"><strong>{s.model}</strong><small>{s.colour} · {s.prefix}</small></div>
        <b>{total-arrived} in transit · {arrived}/{total} received</b>
       </div>
       <div className="shipment-grid">
        {s.incoming_pairs.map(l=><label key={l.id}>EU {l.eu}<small>{l.ordered} ordered</small>
         <input type="number" inputMode="numeric" aria-label={s.prefix+'-'+l.eu+' received'} min={0} max={l.ordered} step={1}
          value={l.id in draft?draft[l.id]??'':l.received} onFocus={e=>e.target.select()}
          onChange={e=>{tell('');setDraft({...draft,[l.id]:e.target.value===''?null:Number(e.target.value)})}}/>
         <small>received</small></label>)}
       </div>
      </article>
     </React.Fragment>
    })}
   </>}
  </fieldset>
 </section>
}