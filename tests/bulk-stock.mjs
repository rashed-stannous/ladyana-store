import assert from 'node:assert/strict'
import write from 'write-excel-file/node'
import {readSheet} from 'read-excel-file/node'
import {allocate,current,diff,exportRows,readInventory,summarize} from '../src/bulkStock.ts'
const p={id:23,sku:'LS 17 Black',name:'Satin Grace',colours:['Black','Nude'],sizes:['36','37'],stock:10,stock_revision:0,variant_stock:null}
const q={...p,id:24,sku:null,name:'Bag',sizes:['One size'],stock:4,variant_stock:{Black:{'One size':1},Nude:{'One size':3}}}
const products=[p,q]
const data=exportRows(products)
const bytes=await write([data,{sheet:'Instructions',data:[['Test']]}]).toBuffer()
const rows=await readSheet(bytes,'Inventory')
assert.deepEqual(readInventory(rows,products),{})
const change=(r,c,v)=>{const copy=structuredClone(rows);copy[r][c]=v;return readInventory(copy,products)}
assert.equal(change(1,5,9)[23].stock,9)
assert.equal(change(3,8,2)[24].counts.Black['One size'],2)
assert.throws(()=>change(1,6,1),/every size/)
assert.throws(()=>change(1,5,-1),/whole/)
assert.throws(()=>change(1,1,99),/Stale/)
assert.throws(()=>change(2,4,'Black'),/duplicate/)
assert.throws(()=>change(1,8,1),/not listed/)
assert.throws(()=>change(3,8,null),/whole/)
const complete=structuredClone(rows)
complete[1].splice(6,2,0,5)
complete[2].splice(6,2,2,3)
complete[4][8]=0
const again=await readSheet(await write(complete,{sheet:'Inventory'}).toBuffer(),'Inventory')
const edits=readInventory(again,products)
assert.equal(edits[23].counts.Nude['37'],3)
assert.deepEqual(summarize(products,edits).map(x=>x.change.stock),[10,1])
assert.throws(()=>diff({...p,stock_revision:1},edits[23]),/Stock changed/)
const d=allocate(p,current(p))
d.counts.Black['36']=10
assert.equal(diff(p,allocate(p,d,true)).change.stock,10)
complete[2][7]=4
assert.throws(()=>readInventory(complete,products),/exactly/)
console.log('XLSX roundtrip, split, shared, tracked, stale, partial, invalid and duplicate rows passed')
