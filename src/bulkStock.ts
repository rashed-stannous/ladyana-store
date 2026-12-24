import {stockFields} from './inventory.ts'

export type Product = {
 id:number; name:string; sku:string|null; cat:string; image_url:string; active:boolean
 stock:number; stock_revision:number; variant_stock:Record<string,Record<string,number>>|null
 colours:string[]; sizes:string[]
}
export type Draft = {
 revision:number; stock:number|null; counts:Record<string,Record<string,number|null>>|null
}
export type Edits = Record<number,Draft>
export function current(p:Product):Draft {
 return {revision:p.stock_revision,stock:p.stock,counts:p.variant_stock}
}
export function allocate(p:Product,d:Draft,fill=false):Draft {
 return {...d,stock:p.stock,counts:Object.fromEntries(p.colours.map(c=>[c,
   Object.fromEntries(p.sizes.map(s=>[s,d.counts?.[c]?.[s]??(fill?0:null)]))
 ]))}
}
export function diff(p:Product,d:Draft) {
 if(d.revision!==p.stock_revision) throw Error('Stock changed. Reload the latest counts.')
 const details:string[]=[]
 let result
 if(d.counts) {
   result=stockFields({id:p.id,tracked:true,variant_stock:p.variant_stock,counts:d.counts,initialStock:p.stock},p.colours,p.sizes)
   for(const c of p.colours) for(const s of p.sizes){
     const prev=p.variant_stock?.[c]?.[s],next=d.counts[c][s]
     if(prev!==next) details.push(c+' / '+s+'   '+(prev==null?'':prev+' → ')+next)
   }
 } else {
   if(p.variant_stock) throw Error('Cannot clear existing option counts.')
   if(d.stock===null || !Number.isSafeInteger(d.stock)||d.stock<0||d.stock>2147483647) throw Error('Enter a whole stock count of zero or more.')
   result={stock:d.stock,variant_stock:null}
   if(d.stock!==p.stock) details.push('Shared stock   '+p.stock+' → '+d.stock)
 }
 return {details,change:{id:p.id,revision:d.revision,...result}}
}
export function summarize(products:Product[],drafts:Edits) {
 return Object.entries(drafts).map(([id,d])=>{
   const p=products.find(x=>x.id===Number(id))
   try{
     if(!p) throw Error('Product no longer available.')
     return {p,...diff(p,d),error:''}
   }catch(e:any){return {p,details:[] as string[],change:null,error:e.message}}
 }).filter(row=>row.error || row.details.length)
}
const headings=['Product ID','Revision','SKU','Product','Colour','Shared qty']
const sizesOf=(items:Product[])=>[...new Set(items.flatMap(p=>p.sizes))].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
const blank=(v:unknown)=>v==null||v===''
export function exportRows(products:Product[]){
 const sizes=sizesOf(products)
 const header=[...headings,...sizes.map(s=>'Size '+s)]
 const data:any[][]=[header.map(value=>({value,fontWeight:'bold',backgroundColor:'#754839',textColor:'#FFFFFF',height:26}))]
 for(const [i,p] of products.entries()){
   p.colours.forEach((c,j)=>{
     const label=(value:any)=>({value,backgroundColor:i%2?'#FAF6F2':'#FFFFFF',height:21})
     const input=(value:any)=>({value:value??null,backgroundColor:'#FFF1C6',align:'center'})
     const locked={backgroundColor:'#E1E4E8',value:null}
     data.push([label(p.id),label(p.stock_revision),label(p.sku||''),label(p.name),label(c),
       !p.variant_stock&&j===0?input(p.stock):locked,
       ...sizes.map(s=>p.sizes.includes(s)?input(p.variant_stock?.[c]?.[s]):locked)])
   })
 }
 return {data,sheet:'Inventory',stickyRowsCount:1,stickyColumnsCount:3,columns:[14,12,24,42,35,16,...sizes.map(s=>Math.max(12,s.length+8))].map(width=>({width}))}
}
export function readInventory(rows:any[][],products:Product[]):Edits {
 const [header,...body]=rows
 const invalid='Use the Inventory sheet from a fresh Excel download. Keep all headings unchanged.'
 if(!header||!body.length||headings.some((h,i)=>header[i]!==h)) throw Error(invalid)
 const sizes=header.slice(headings.length).map(v=>typeof v==='string'&&v.startsWith('Size ')?v.slice(5):'')
 if(!sizes.length||sizes.includes('')||new Set(sizes).size!==sizes.length||body.length>20000) throw Error(invalid)
 const draft:Edits={},seen=new Set<string>(),inputs=new Set<number>()
 for(const [index,row] of body.entries()){
   if(row.every(blank)) continue
   const issue=(s:string)=>new Error('Excel row '+(index+2)+': '+s)
   const p=products.find(x=>x.id===row[0])
   if(!p||p.name!==row[3]||(p.sku||'')!==(row[2]??'')) throw issue('Product details changed. Download the latest sheet.')
   const c=row[4],key=JSON.stringify([p.id,c])
   if(!p.colours.includes(c)||seen.has(key)) throw issue('Invalid or duplicate colour.')
   seen.add(key)
   if(row.length>header.length&&row.slice(header.length).some(v=>!blank(v))) throw issue('Unexpected columns.')
   const d=draft[p.id]??=current(p)
   d.revision=row[1]
   const qty=(v:any)=>{
     if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0||v>2147483647)throw issue('Use whole numbers, including 0 for sold out.')
     return v
   }
   if(!p.variant_stock&&c===p.colours[0]) d.stock=qty(row[5])
   else if(!blank(row[5])) throw issue('Do not enter a shared count here.')
   if(p.sizes.some(s=>!sizes.includes(s))) throw issue('Missing size column.')
   for(const [i,s] of sizes.entries()){
     const v=row[headings.length+i]
     if(!p.sizes.includes(s)){
       if(!blank(v))throw issue('Size '+s+' is not listed for this product.')
       continue
     }
     if(!p.variant_stock&&blank(v))continue
     if(!inputs.has(p.id)){
       d.counts=allocate(p,d).counts
       inputs.add(p.id)
     }
     d.counts![c][s]=qty(v)
   }
   if(row[1]!==p.stock_revision)throw issue('Stale stock for '+p.name+'. Export a new file.')
 }
 const changes:Edits={}
 for(const [key,d] of Object.entries(draft)){
   const p=products.find(x=>x.id===Number(key))!
   if(p.colours.some(c=>!seen.has(JSON.stringify([p.id,c])))) throw Error('Include every colour row for '+p.name+'.')
   if(d.counts&&!p.variant_stock&&d.stock!==p.stock)throw Error('Keep the shared quantity unchanged when splitting '+p.name+'.')
   try {if(diff(p,d).details.length)changes[p.id]=d}
   catch(e:any){throw Error(p.name+' (#'+p.id+'): '+e.message)}
 }
 return changes
}
export async function downloadStock(products:Product[]){
 const {default:write}=await import('write-excel-file/browser')
 const notes=['Ladyana stock update','Edit yellow cells on the Inventory sheet. Keep IDs, revision numbers, colours and headings unchanged.',
 'Shared product: change Shared qty only, leaving all sizes empty to keep a single total.',
 'First split: keep Shared qty. Enter every listed size for every colour, including zero. The total must match.',
 'Tracked product: change only the size quantities. Grey cells are unavailable for this listing.',
 'Count each physical pair once. For duplicate listings, verify the stock allocation before editing.',
 'Save as XLSX. Import in Admin > Inventory, review the proposed counts, then save all.',
 'If stock changed after download, download a new sheet. Do not import purchase plans or sales logs here.']
 await write([exportRows(products),{sheet:'Instructions',columns:[{width:130}],data:notes.map((value,i)=>[{value,height:25,...(i===0?{backgroundColor:'#754839',textColor:'#FFFFFF'}:{})}])}]).toFile('Ladyana_Stock_'+new Date().toISOString().slice(0,10)+'.xlsx')
}
export async function importStock(f:File,products:Product[]){
 if(!/\.xlsx$/i.test(f.name)||f.size>5*1024*1024) throw Error('Choose a Ladyana stock .xlsx file under 5 MB.')
 const {readSheet}=await import('read-excel-file/browser')
 const rows=await readSheet(f,'Inventory')
 return readInventory(rows,products)
}
