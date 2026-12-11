// Shared catalogue ordering: known IDs first; new products follow in ID order.
export function orderProducts<T extends {id:number}>(products:T[],saved:unknown):T[]{
 const ids=Array.isArray(saved)?saved.map(Number).filter(Number.isSafeInteger):[];
 const ranks=new Map<number,number>();
 ids.forEach((id,index)=>{if(!ranks.has(id))ranks.set(id,index)});
 return [...products].sort((a,b)=>(ranks.get(Number(a.id))??Infinity)-(ranks.get(Number(b.id))??Infinity)||Number(a.id)-Number(b.id));
}
