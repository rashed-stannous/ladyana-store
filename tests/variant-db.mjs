// Run with the pg package and a disposable, empty localhost PostgreSQL cluster ONLY.
// No connection URL, service role or customer data is used. Supply the private socket directory.
import pg from 'pg'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {randomUUID} from 'node:crypto'
const host=process.argv[2]
assert.ok(host==='127.0.0.1'||host?.startsWith('/tmp/'),'Supply a temporary socket path')
const db=new pg.Pool({host,user:process.env.USER||'agent',database:'postgres',port:54918})
const sql=async(q,p)=>(await db.query(q,p)).rows
const one=async(q,p)=>(await sql(q,p))[0]
try {
assert.equal((await one('select to_regclass(\'public.products\') as existing')).existing,null)
await db.query(`
create schema private;
create schema auth;
create role authenticated;
create role anon;
create function auth.uid() returns uuid language sql as $$select current_setting('test.user_id')::uuid$$;
create table admin_members(user_id uuid primary key);
create table products(id int primary key, name text, active boolean default true,price int default 100,sku text,stock int check(stock>=0), sizes text[] default '{36,37}', colours text[] default '{Black,Nude}');
create table orders(id uuid primary key default gen_random_uuid(),created_at timestamptz default now(),status text default 'pending',user_id uuid, request_id uuid unique,customer_name text,phone text,address text,items_note text,total int,items jsonb,delivery_fee int,delivery_zone text,payment_method text,payment_reference text);
create table store_settings(id int, delivery_fee int, outside_delivery_fee int);
insert into store_settings values(1,80,150);
insert into products(id,name,stock) values(1,'Satin Bow',4),(2,'Existing bag',5),(3,'Legacy shoe',1);
insert into orders(items) values('[{"id":3,"colour":"Black","size":"36","qty":1}]');
create function private.place_order(payload jsonb) returns jsonb language sql as $$select null::jsonb$$;
create function public.place_order(payload jsonb) returns jsonb language sql as $$select private.place_order(payload)$$;
create function private.restore_cancelled_stock() returns trigger language plpgsql as $$begin return new; end$$;
create trigger restore_cancelled_stock before update of status on public.orders for each row execute function private.restore_cancelled_stock();`)
const legacy=await sql('select * from orders')
const products=await sql('select * from products order by id')
await db.query(fs.readFileSync(new URL('../db/variant-stock.sql',import.meta.url),'utf8'))
await db.query(fs.readFileSync(new URL('../db/bulk-inventory.sql',import.meta.url),'utf8'))
assert.deepEqual(await sql('select * from orders'),legacy)
assert.deepEqual((await sql('select * from products order by id')).map(({stock_revision,variant_stock,...p})=>p),products)
console.log('Existing products and orders unchanged on migration')
const counts={Black:{36:0,37:1},Nude:{36:2,37:1}}
const get=async id=>one('select stock,variant_stock,stock_revision from products where id=$1',[id])
for(const a of [{Black:{37:4},Nude:{36:0,37:0}},{...counts,Black:{36:-1,37:2}},{...counts,Nude:{36:0,37:0}}]){
 await assert.rejects(sql('update products set variant_stock=$1 where id=1',[a]))
}
await assert.rejects(sql('update products set variant_stock=$1,stock=5 where id=1',[{...counts,Black:{36:1,37:1}}]))
await sql('update products set variant_stock=$1 where id=1',[counts])
await assert.rejects(sql('update products set stock=99 where id=1'))
const before=await get(1)
const line={id:1,qty:1,size:'37',colour:'Black',price:100}
const payload=(items)=>({items,request_id:randomUUID(),delivery_zone:'dhaka',payment_method:'cod',customer_name:'Sample',phone:'01700000000',address:'Test address in Dhaka'})
async function place(data,uid=randomUUID()) {
 const c=await db.connect()
 try{
  await c.query("select set_config('test.user_id',$1,false)",[uid])
  return (await c.query('select public.place_order($1) as response',[data])).rows[0].response
 }finally{c.release()}
}
await assert.rejects(place(payload([line,line])),/Not enough stock/)
await assert.rejects(place(payload([{...line,size:'36'}])),/Not enough stock/)
await assert.rejects(place(payload([{...line,price:10}])),/price/)
await assert.rejects(place(payload([{...line,size:'99'}])),/reselect/)
assert.deepEqual(await get(1),before)
const orders=[payload([line]),payload([line])]
const users=[randomUUID(),randomUUID()]
// Hold the product lock until both independent sessions are queued.
const locker=await db.connect()
await locker.query('begin')
await locker.query('select * from products where id=1 for update')
const both=Promise.allSettled(orders.map((d,i)=>place(d,users[i])))
let waiting=0
for(let n=0;n<100&&waiting<2;n++){
 waiting=Number((await one("select count(*) n from pg_stat_activity where query like 'select public.place_order%' and wait_event_type='Lock'")).n)
 if(waiting<2) await new Promise(r=>setTimeout(r,10))
}
await locker.query('commit');locker.release()
assert.equal(waiting,2)
const results=await both
const win=results.findIndex(r=>r.status==='fulfilled')
assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
assert.match(results[1-win].reason.message,/Not enough stock/)
const placed=results[win].value
assert.equal(placed.total,180)
assert.equal((await get(1)).variant_stock.Black[37],0)
assert.equal((await get(1)).variant_stock.Nude[37],1)
assert.equal((await place(orders[win],users[win])).id,placed.id)
assert.equal((await get(1)).stock,3)
assert.equal((await sql("update products set stock=4,variant_stock=$1 where id=1 and stock_revision=$2 returning id",[counts,before.stock_revision])).length,0)
console.log('Two queued buyers, one accepted, one rejected. Retries and stale edits safe.')
const cancel=id=>sql("update orders set status='cancelled' where id=$1",[id])
await cancel(placed.id);await cancel(placed.id)
assert.deepEqual((await get(1)).variant_stock,counts)
await assert.rejects(sql("update orders set status='pending' where id=$1",[placed.id]),/reopened/)
const mixed=await place({...payload([{...line,id:2,qty:2},{...line,colour:'Nude',size:'36',qty:2}]),delivery_zone:'outside',payment_reference:'TEST00'})
assert.equal(mixed.total,550)
assert.equal((await get(2)).stock,3)
assert.equal((await get(1)).stock,2)
await cancel(mixed.id)
assert.equal((await get(2)).stock,5)
assert.deepEqual((await get(1)).variant_stock,counts)
await sql('update products set variant_stock=$1 where id=3',[{Black:{36:0,37:1},Nude:{36:0,37:0}}])
await cancel(legacy[0].id)
assert.equal((await get(3)).variant_stock.Black[36],1)
console.log('Passed: mixed carts, price and delivery, exact cancellation, old orders, invalid counts, rollback')
const staff=randomUUID(),guest=randomUUID()
await db.query(`
 grant usage on schema auth to authenticated;
 grant select on admin_members,orders,products to authenticated;
 grant update on products to authenticated;
 alter table products enable row level security;
 create policy admins on products for all to authenticated
 using (exists(select 1 from admin_members where user_id=auth.uid()));
`)
await sql('insert into admin_members values($1)',[staff])
async function batch(uid,rows){
 const c=await db.connect()
 try{
  await c.query('begin')
  await c.query("select set_config('test.user_id',$1,true)",[uid])
  await c.query('set local role authenticated')
  const {rows:result}=await c.query('select public.save_inventory($1) n',[JSON.stringify(rows)])
  await c.query('commit')
  return result[0].n
 }catch(e){await c.query('rollback');throw e}finally{c.release()}
}
const a=await get(1), b=await get(2)
const changes=[{id:1,stock:5,variant_stock:{...counts,Black:{36:1,37:1}},revision:Number(a.stock_revision)},
 {id:2,stock:4,variant_stock:null,revision:Number(b.stock_revision)}]
await assert.rejects(batch(guest,changes),/Admin access/)
await assert.rejects(batch(staff,[changes[0],changes[0]]),/exactly once/)
await assert.rejects(batch(staff,[changes[0],{...changes[1],revision:9999}]),/No changes saved/)
assert.deepEqual(await get(1),a)
assert.deepEqual(await get(2),b)
assert.equal(await batch(staff,changes),2)
assert.equal((await get(1)).stock,5)
assert.equal((await get(2)).stock,4)
await assert.rejects(batch(staff,changes),/No changes saved/)
assert.equal((await one("select has_function_privilege('anon','public.save_inventory(jsonb)','execute') flag")).flag,false)
console.log('Batch tests passed: staff access, RLS, rollback, revisions, shared and tracked updates')
await (await import("./incoming.mjs")).checkIncoming(db,staff,guest)
} finally {await db.end()}
