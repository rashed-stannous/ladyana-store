export const orderStages = [
  {value:'pending',label:'Order received',description:'Your order is awaiting confirmation.'},
  {value:'confirmed',label:'Confirmed / Processing',description:'Ladyana has confirmed your order.'},
  {value:'packed',label:'Packed',description:'Your order is packed and ready for dispatch.'},
  {value:'shipped',label:'Dispatched',description:'Your parcel has been handed to the courier.'},
  {value:'delivered',label:'Delivered / Completed',description:'Your order has been marked delivered.'}
] as const;
export const statuses=[...orderStages.map(s=>s.value),'cancelled'];
export const orderQueues=[
  {value:'pending',label:'New orders'},
  {value:'processing',label:'Processing'},
  {value:'shipped',label:'Dispatched'},
  {value:'delivered',label:'Completed'},
  {value:'cancelled',label:'Cancelled'},
  {value:'all',label:'All orders'}
] as const;
export function statusLabel(status:string){return status==='cancelled'?'Cancelled':orderStages.find(s=>s.value===status)?.label||status;}
export function matchesQueue(status:string,queue:string){return queue==='all'||(queue==='processing'?(status==='confirmed'||status==='packed'):status===queue);}
export function stageIndex(status:string){return orderStages.findIndex(s=>s.value===status);}
