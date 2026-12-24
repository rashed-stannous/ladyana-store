// Include in the disposable PostgreSQL suite after the admin and RLS fixtures.
import assert from 'node:assert/strict'
import fs from 'node:fs'
export async function checkIncoming(db,staff,guest){
 const rows=async(q,p)=>(await db.query(q,p)).rows
 const catalogue=await rows('select * from products order by id')
 await db.query(fs.readFileSync('db/incoming-footwear.sql','utf8'))
 await db.query(`insert into incoming_styles(batch,order_date,prefix,model,colour) values ('Test',current_date,'X','Sample','Black');
 insert into incoming_pairs(style_id,eu,ordered) values(1,36,2),(1,37,4);`)
 async function asUser(user,changes){
  const c=await db.connect()
  try{
   await c.query('begin')
   await c.query("select set_config('test.user_id',$1,true)",[user])
   await c.query('set local role authenticated')
   const result=changes?await c.query('select record_incoming_pairs($1) n',[JSON.stringify(changes)]):
    await c.query('select p.received from incoming_pairs p join incoming_styles s on s.id=p.style_id order by eu')
   await c.query('commit')
   return result.rows
  }catch(e){await c.query('rollback');throw e}finally{c.release()}
 }
 assert.deepEqual(await asUser(guest),[])
 const a={id:1,previous:0,received:1},b={id:2,previous:0,received:4}
 await assert.rejects(asUser(guest,[a]),/Admin access/)
 await assert.rejects(asUser(staff,[a,a]),/exactly once/)
 await assert.rejects(asUser(staff,[a,{...b,received:5}]),/Nothing saved/)
 assert.deepEqual(await asUser(staff),[{received:0},{received:0}])
 assert.deepEqual(await asUser(staff,[a,b]),[{n:2}])
 await assert.rejects(asUser(staff,[a]),/Nothing saved/)
 await asUser(staff,[{id:1,previous:1,received:2}])
 assert.deepEqual(await asUser(staff),[{received:2},{received:4}])
 assert.deepEqual(await rows('select * from products order by id'),catalogue)
 assert.equal((await rows("select has_table_privilege('anon','public.incoming_pairs','select') flag"))[0].flag,false)
 console.log('Incoming admin access, partial, full, stale, rollback and store isolation passed.')
}