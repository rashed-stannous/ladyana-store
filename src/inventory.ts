export type Counts = Record<string,Record<string,number>>
export type Item = {id:number; stock:number; sizes:string[]; colours:string[]; variant_stock?:Counts|null}
type Line = {id:number; size:string; colour:string; qty:number}

export function available(p:Item|undefined, colour:string, size:string) {
  if (!p || !p.sizes.includes(size) || !p.colours.includes(colour)) return 0
  const count = p.variant_stock == null ? p.stock : p.variant_stock?.[colour]?.[size]
  return Number.isSafeInteger(count) && count>0 ? count : 0
}
export function options(p:Item, colour?:string, size?:string) {
  const valid=(c:string)=>p.sizes.some(s=>available(p,c,s)>0)
  const c = colour ?? p.colours.find(valid) ?? p.colours[0]
  const s = size && available(p,c,size) ? size : p.sizes.find(x=>available(p,c,x)>0) ?? p.sizes[0]
  return {colour:c,size:s}
}
export function remaining(p:Item|undefined, bag:Line[], colour:string, size:string) {
  if(!p) return 0
  const taken=bag.filter(x=>x.id===p.id && (!p.variant_stock || (x.colour===colour && x.size===size)))
  return available(p,colour,size)-taken.reduce((n,x)=>n+x.qty,0)
}
export function refreshBag(bag:any[], products:any[]) {
  const result:any[]=[]
  for(const line of bag) {
    const product=products.find(x=>x.id===line.id)
    const qty=Math.min(line.qty,remaining(product,result,line.colour,line.size))
    if(qty>0) result.push({...line,...product,qty})
  }
  return result
}
export function alertText(p:Item) {
  if(!p.variant_stock) return p.stock<=5 ? p.stock+' left' : ''
  return p.colours.flatMap(c=>p.sizes.map(s=>{
    const n=available(p,c,s)
    return n<=1 ? c+' / '+s+' ('+(n?'1 left':'sold out')+')' : ''
  })).filter(Boolean).join(', ')
}
export function grid(edit:any, colours:string[], sizes:string[]):Counts {
  return Object.fromEntries(colours.map(c=>[c,Object.fromEntries(sizes.map(s=>{
    const n=edit.counts?.[c]?.[s]
    return [s,typeof n==='number'?n:NaN]
  }))]))
}
export const sumStock=(stock:Counts)=>Object.values(stock).flatMap(row=>Object.values(row)).reduce((a,n)=>a+n,0)
export function stockFields(edit:any, colours:string[], sizes:string[]) {
  if(!edit.tracked) return {stock:Number(edit.stock)}
  const variant_stock=grid(edit,colours,sizes)
  if(!colours.length||!sizes.length||Object.values(variant_stock).some(row=>Object.values(row).some(n=>!Number.isSafeInteger(n)||n<0))) {
    throw Error('Enter a whole count for every size and colour, including zero for sold-out options.')
  }
  const stock=sumStock(variant_stock)
  if(!Number.isSafeInteger(stock)||stock>2147483647) throw Error('Check your stock quantities.')
  if(edit.id && !edit.variant_stock && stock!==edit.initialStock) throw Error('Allocate exactly '+edit.initialStock+' units before saving.')
  return {stock,variant_stock}
}
