import assert from 'node:assert/strict';
import {orderStages,orderQueues,matchesQueue,stageIndex,statusLabel} from '../src/orderStatus.ts';
assert.deepEqual(orderStages.map(s=>s.value),['pending','confirmed','packed','shipped','delivered']);
for(const s of [...orderStages.map(s=>s.value),'cancelled']){
 const queues=orderQueues.filter(q=>q.value!=='all'&&matchesQueue(s,q.value));
 assert.equal(queues.length,1,s+' should have exactly one queue');
 assert.equal(matchesQueue(s,'all'),true);
}
assert.equal(matchesQueue('delivered','pending'),false);
assert.equal(matchesQueue('confirmed','processing'),true);
assert.equal(matchesQueue('packed','processing'),true);
assert.equal(statusLabel('shipped'),'Dispatched');
assert.equal(stageIndex('cancelled'),-1);
assert.equal(stageIndex('delivered'),4);
console.log('Order queue and progress checks passed.');
