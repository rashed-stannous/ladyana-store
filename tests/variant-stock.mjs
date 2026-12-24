// Use Node 22.18+ or newer. This file does not contact Supabase.
import assert from 'node:assert/strict'
import {available,options,remaining,refreshBag,alertText,stockFields} from '../src/inventory.ts'
const p={id:1,stock:9,sizes:['36','37'],colours:['Black','Nude'],variant_stock:{Black:{36:0,37:1},Nude:{36:5,37:3}}}
const shared={...p,variant_stock:null,stock:2}
const bag=[{id:1,size:'37',colour:'Black',qty:1}]
assert.equal(available(p,'Black','36'),0)
assert.equal(available(p,'Brown','37'),0)
assert.equal(available(p,'Black','37'),1)
assert.equal(remaining(p,bag,'Black','37'),0)
assert.equal(remaining(p,bag,'Nude','37'),3)
assert.equal(remaining(shared,bag,'Nude','37'),1)
assert.deepEqual(options(p),{colour:'Black',size:'37'})
assert.deepEqual(options(p,'Black','36'),{colour:'Black',size:'37'})
assert.match(alertText(p),/Black \/ 37 \(1 left\)/)
assert.match(alertText(p),/Black \/ 36 \(sold out\)/)
assert.equal(alertText(shared),'2 left')
const lines=[...bag,{...bag[0],colour:'Nude',qty:6},{...bag[0],size:'36'}]
assert.deepEqual(refreshBag(lines,[p]).map(i=>i.qty),[1,3])
assert.deepEqual(refreshBag(lines,[shared]).map(i=>i.qty),[1,1])
assert.deepEqual(refreshBag(lines,[]),[])
const save=counts=>stockFields({id:1,tracked:true,counts,initialStock:9},p.colours,p.sizes)
assert.deepEqual(save(p.variant_stock),{variant_stock:p.variant_stock,stock:9})
assert.throws(()=>save({}),/whole count/)
for(const bad of [-1,null,0.5,10])assert.throws(()=>save({...p.variant_stock,Black:{36:bad,37:1}}))
console.log('Passed: option selection, per-option and shared cart limits, refresh, alerts and allocation checks')
