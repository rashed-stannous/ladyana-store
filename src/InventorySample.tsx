import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import './reset.css'
import './components/generated/Ladyana.css'
import './components/Admin.css'
import {VariantEditor,VariantPicker} from './components/VariantStock'
import {available,stockFields,alertText} from './inventory'
import './sample.css'

const demo={
  id:101,name:'Slingback heels',sizes:['35','36','37','38','39'],colours:['Black','Nude'],
  stock:10,variant_stock:{Black:{35:0,36:2,37:1,38:1,39:0},Nude:{35:1,36:1,37:2,38:1,39:1}}
}
const start={colour:'Black',size:'37'}
function review(p:any){return {...p,initialStock:p.stock,tracked:true,counts:p.variant_stock}}
function Sample(){
 const [p,setProduct]=useState<any>(demo)
 const [draft,edit]=useState<any>(()=>review(demo))
 const [choice,change]=useState(start)
 const [order,reserve]=useState<typeof start|null>(null)
 const [message,show]=useState('Try ordering the last Black pair in size 37. Nude 37 will still be available.')
 const dirty=draft.counts!==p.variant_stock
 function update(next:any){
   setProduct(next)
   edit(review(next))
 }
 function move(line:typeof start,delta:number){
   const {colour:c,size:s}=line
   const left=available(p,c,s)+delta
   if(left<0)return
   update({...p,stock:p.stock+delta,variant_stock:{...p.variant_stock,[c]:{...p.variant_stock[c],[s]:left}}})
 }
 function save(){
   try{
     const values=stockFields(draft,p.colours,p.sizes)
     update({...p,...values})
     show('Sample counts saved. Try the new stock in the shop panel.')
   }catch(e:any){show(e.message)}
 }
 return <div className="ladyana review-page"><main>
 <div className="review-head"><img src="/ladyana-brand-short-dashes.webp" alt="Ladyana"/><span>PRIVATE SAMPLE</span><button onClick={()=>{update(demo);change(start);reserve(null);show('Sample reset. Black 37 has one pair left.')}}>Reset sample</button></div>
 <h1>Stock by colour and size</h1>
 <p className="intro">Try the new shop and admin controls. These 10 sample pairs and test orders stay in this tab.</p>
 <div className="review-columns">
 <section className="review-card"><div className="eyebrow">SHOP PREVIEW</div>
 <div className="review-product"><img src={choice.colour==='Black'?'/photos/7857.jpeg':'/photos/7858.jpeg'} alt={choice.colour+' slingback heels'}/><div>
 <h2>{p.name}</h2>
 <VariantPicker product={p} {...choice} change={change} bag={[]}/>
 </div></div>
 <button className="primary full" disabled={dirty||!available(p,choice.colour,choice.size)||!!order} onClick={()=>{
  move(choice,-1);reserve(choice);show('Stock reserved for the pending order. Select another colour to compare availability.')
 }}>{dirty?'Save counts first':order?'One sample order pending':!available(p,choice.colour,choice.size)?'Sold out':'Place sample order'}</button>
 {order&&<div className="pending"><b>Pending order · {order.colour} / {order.size}</b>
 <div><button disabled={dirty} onClick={()=>{move(order,1);change(order);reserve(null);show('Cancelled. One pair returned to '+order.colour+' / '+order.size+'.')}}>Cancel order</button>
 <button disabled={dirty} onClick={()=>{reserve(null);show('Confirmed. Stock was already deducted when the order was placed.')}}>Confirm order</button></div></div>}
 </section>
 <section className="review-card"><div className="eyebrow">ADMIN PREVIEW</div>
 <h2>Available stock</h2>
 <VariantEditor edit={draft} setEdit={edit} colours={p.colours} sizes={p.sizes}/>
 <div className="review-save"><button disabled={!dirty} onClick={()=>edit(review(p))}>Discard</button>
 <button disabled={!dirty} className="primary" onClick={save}>Save sample counts</button></div>
 {!!alertText(p)&&<p className="alerts"><b>Stock alerts</b><br/>{alertText(p)}</p>}
 </section></div>
 <div className="review-note" role="status">{message}</div>
 <p className="intro" lang="bn">কালো ৩৭ সাইজে শেষ জোড়াটি অর্ডার করে দেখুন। অন্য রঙে একই সাইজ পাওয়া যাবে। অর্ডার বাতিল করলে কালো ৩৭ আবার স্টকে ফিরবে।</p>
 </main></div>
}
createRoot(document.getElementById('root')!).render(<Sample/>)
