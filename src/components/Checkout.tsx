import React,{useRef,useState} from 'react';
import {supabase} from '../supabase';
import {CustomerAccount} from './generated/CustomerAccount';
import {orderStages,stageIndex,statusLabel} from '../orderStatus';
import './OrderTracking.css';
import {ContactLink} from './ContactLink';
export const BKASH='01872634340';
export const WHATSAPP='https://wa.me/8801850414261';
const money=(n:number)=>'৳ '+n.toLocaleString();
export function Checkout({stockConflict=false,cart,total,settings,user,onSuccess,onRefresh}:{stockConflict?:boolean;cart:any[];total:number;settings:any;user:any;onSuccess:(o:any)=>void;onRefresh:()=>void}){
 const [zone,setZone]=useState('dhaka'),[method,setMethod]=useState('cod'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const request=useRef<string>('');if(!request.current){try{request.current=sessionStorage.getItem('ladyana-checkout-request')||crypto.randomUUID();sessionStorage.setItem('ladyana-checkout-request',request.current)}catch{request.current=crypto.randomUUID()}}const submitting=useRef(false);
 const fee=Number(zone==='dhaka'?settings.delivery_fee:settings.outside_delivery_fee??150);
 const advance=method==='bkash'?total+fee:zone==='outside'?fee:0;
 async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(submitting.current||stockConflict)return;submitting.current=true;setBusy(true);setError('');const f=new FormData(e.currentTarget);try{
 const {data,error}=await supabase.rpc('place_order',{payload:{request_id:request.current,customer_name:f.get('name'),phone:f.get('phone'),address:f.get('address'),delivery_zone:zone,payment_method:method,payment_reference:f.get('reference')||'',items:cart.map(p=>({id:p.id,qty:p.qty,size:p.size,colour:p.colour,price:p.price}))}});
 if(error){throw error}try{sessionStorage.removeItem('ladyana-checkout-request')}catch{}onSuccess({...data,items:cart,payment_method:method,advance});
 }catch(e:any){setError(e.message||'Could not place your order. Please retry.')}finally{submitting.current=false;setBusy(false)}}
 return <main className="collection"><div className="eyebrow">BAG → DELIVERY → ORDER RECEIVED</div><h1 className="page-title">Almost yours.</h1>{!user&&<><p>Sign in or create an account to securely place and track your order. Your bag will stay here.</p><CustomerAccount user={user}/></>}<form className="two-col" onSubmit={submit}><section className="checkout-form"><h2>Contact & delivery</h2><div className="form-grid"><label>Full name<input name="name" autoComplete="name" minLength={2} maxLength={120} required/></label><label>Mobile number<input name="phone" type="tel" autoComplete="tel" placeholder="01XXXXXXXXX" required pattern="(01[3-9][0-9]{8}|[+]?8801[3-9][0-9]{8})"/></label><label className="wide">Complete delivery address<textarea name="address" autoComplete="street-address" required minLength={10} maxLength={1000} placeholder="House, road, area, thana and district"/></label><label className="wide">Delivery area<select value={zone} onChange={e=>setZone(e.target.value)}><option value="dhaka">Inside Dhaka city — {money(settings.delivery_fee)}</option><option value="outside">Outside Dhaka city — {money(settings.outside_delivery_fee??150)}</option></select></label></div><h2>Payment</h2>{[['cod','Cash on delivery'],['bkash','Full payment by bKash']].map(([v,label])=><label className="payment" key={v}><input type="radio" name="payment" checked={method===v} onChange={()=>setMethod(v)}/><span>{label}</span></label>)}<div className="payment-instructions"><h3>bKash: <a href={'tel:'+BKASH}>{BKASH}</a></h3><button type="button" className="text-link" onClick={()=>navigator.clipboard.writeText(BKASH).then(()=>setError('bKash number copied.')).catch(()=>setError('Please copy the bKash number shown above.'))}>Copy number</button>{advance>0?<><p>Pay <strong>{money(advance)}</strong> to this number, then enter the transaction ID below. {method==='cod'?'This covers delivery; pay the product balance on delivery.':'This covers your products and delivery.'}</p><label>bKash transaction ID<input name="reference" required minLength={5} maxLength={80} autoComplete="off"/></label><p>Ladyana will verify receipt before confirming your payment. Never share your PIN or OTP.</p></>:<p>Pay {money(total+fee)} when your order arrives. No advance is required inside Dhaka city.</p>}<ContactLink href={WHATSAPP+'?text='+encodeURIComponent('Hello Ladyana, I need help with checkout and bKash payment.')}>Ask Ladyana on WhatsApp</ContactLink></div></section><aside className="summary"><h2>Your selection</h2>{cart.map(p=><p key={p.key}><span>{p.name} × {p.qty}<small>{p.colour} · {p.size}</small></span>{money(p.price*p.qty)}</p>)}<hr/><p><span>Products</span>{money(total)}</p><p><span>Delivery</span>{money(fee)}</p><p><strong>Total</strong><strong>{money(total+fee)}</strong></p><p><span>Pay in advance</span>{money(advance)}</p><p><span>Balance on delivery</span>{money(total+fee-advance)}</p><button className="primary full" disabled={busy||!user||!cart.length||stockConflict}>{busy?'Placing order…':'Place order'}</button><p role="status">{error||(stockConflict?'Stock changed. Refresh your bag before ordering.':'')}</p>{(error||stockConflict)&&<button type="button" className="text-link" onClick={onRefresh}>Refresh bag prices & availability</button>}<small>Orders are subject to Ladyana’s confirmation. Payments are verified manually.</small></aside></form></main>
}
function OrderProgress({status}:{status:string}){
 const current=stageIndex(status);
 if(status==='cancelled')return <p className="tracking-cancelled" role="status">Order cancelled. Contact Ladyana if you need help with a refund.</p>;
 if(current<0)return <p>Current status: {statusLabel(status)}</p>;
 return <><ol className="order-progress" aria-label="Order progress">{orderStages.map((stage,i)=><li key={stage.value} className={i<current?'complete':i===current?'current':'upcoming'} aria-current={i===current?'step':undefined}><span className="progress-dot" aria-hidden="true">{i<current?'✓':i+1}</span><div><strong>{stage.label}</strong>{i===current&&<small>{stage.description}</small>}</div></li>)}</ol></>;
}
export function MyOrders({user}:{user:any}){
 const [snapshot,setSnapshot]=useState<{userId:string;orders:any[]}>({userId:'',orders:[]}),[message,setMessage]=useState('');
 const refreshRef=useRef<()=>void>(()=>{});
 const uid=user?.id;
 const orders=snapshot.userId===uid?snapshot.orders:[];
 React.useEffect(()=>{
  let alive=true,loading=false;
  setSnapshot({userId:uid||'',orders:[]});setMessage(uid?'Loading orders…':'');
  if(!uid){refreshRef.current=()=>{};return;}
  const refresh=async(manual=false)=>{
   if(!alive||loading)return;loading=true;
   if(manual)setMessage('Refreshing orders…');
   try{
    const {data,error}=await supabase.rpc('my_orders');
    if(!alive)return;
    if(error)throw error;
    setSnapshot({userId:uid,orders:Array.isArray(data)?data:[]});setMessage('');
   }catch{if(alive)setMessage('Unable to refresh orders. Please try again.');}finally{loading=false;}
  };
  refreshRef.current=()=>{void refresh(true)};
  void refresh();
  const onVisible=()=>{if(document.visibilityState==='visible')void refresh()};
  window.addEventListener('focus',onVisible);document.addEventListener('visibilitychange',onVisible);
  const timer=window.setInterval(onVisible,30000);
  return()=>{alive=false;refreshRef.current=()=>{};window.clearInterval(timer);window.removeEventListener('focus',onVisible);document.removeEventListener('visibilitychange',onVisible)};
 },[uid]);
 return <><div className="section-head"><h2>My orders</h2>{user&&<button className="text-link" onClick={()=>refreshRef.current()}>Refresh</button>}</div><p role="status">{message}</p>{!user?<p>Sign in with the account you used at checkout to track your orders.</p>:orders.length?orders.map(o=><article className="order-card tracking-card" key={o.id}><div className="tracking-head"><strong>#{o.id.slice(0,8).toUpperCase()}</strong><span className="status">{statusLabel(o.status)}</span></div><p>{new Date(o.created_at).toLocaleDateString()} · {money(o.total)}</p>{(o.items||[]).map((p:any,i:number)=><p key={i}>{p.name} × {p.qty} · {p.size} · {p.colour}</p>)}<OrderProgress status={o.status}/><p>Payment: {o.payment_status} · Verified received: {money(o.amount_received||0)}</p>{o.tracking_number?<div className="tracking-reference"><strong>Courier & tracking reference</strong><p>{o.tracking_number}</p></div>:o.status==='shipped'&&<p>Courier reference will appear here when Ladyana adds it.</p>}<ContactLink href={WHATSAPP+'?text='+encodeURIComponent('Hello Ladyana, please update me on order '+o.id)}>Ask about this order</ContactLink></article>):!message&&<p>No orders yet.</p>}</>
}
