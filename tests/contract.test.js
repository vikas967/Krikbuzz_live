import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fixture,until} from './helpers.js';
const match='/api/matches/demo';
test('health, list, signup, login and server-only roles',async t=>{
  const f=await fixture();t.after(()=>f.close());
  assert.deepEqual((await f.request('/api/health')).data,{status:'ok'});
  assert.equal((await f.request('/api/matches')).data.matches[0].id,'demo');
  const fan=await f.signup();assert.equal(fan.user.role,'fan');assert.ok(fan.token);assert.equal(fan.user.password_hash,undefined);
  assert.equal((await f.request('/api/auth/signup',{email:'fan@example.test',name:'Other',password:'long-password'})).status,409);
  assert.equal((await f.request('/api/auth/login',{email:'fan@example.test',password:'wrong'})).status,401);
  assert.equal((await f.request('/api/auth/login',{email:'fan@example.test',password:'test-fan-password'})).status,200);
  assert.equal((await f.request(match+'/simulate',{})).status,401);
  assert.equal((await f.request(match+'/simulate',{},fan.token)).status,403);
  const admin=(await f.request('/api/auth/login',{email:'admin@example.test',password:'test-admin-pass'})).data;
  assert.equal(admin.user.role,'admin');assert.equal((await f.request(match+'/simulate',{outcome:{batRuns:4}},admin.token)).status,200);
  assert.equal((await f.request(match+'/balls?since=0')).data.balls[0].runs,4);
  assert.equal((await f.request(match+'/balls?since=-1')).status,400);
});
test('ordered replay, live events, persistent seq after restart',async t=>{
  const directory=mkdtempSync(join(tmpdir(),'krik-test-'));t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const dbPath=join(directory,'db.sqlite');let f=await fixture({dbPath});
  try{f.deliver({batRuns:1});f.deliver({batRuns:4});const client=f.socket(1);await client.ready;await until(()=>client.messages.some(m=>m.seq===2));f.deliver({batRuns:0});
    await until(()=>client.messages.some(m=>m.seq===3));assert.deepEqual(client.messages.filter(m=>m.type==='ball').map(m=>m.seq),[2,3]);
  }finally{await f.close()}
  f=await fixture({dbPath});try{const ball=f.deliver({batRuns:2});assert.equal(ball.seq,4);assert.deepEqual((await f.request(match+'/balls?since=2')).data.balls.map(x=>x.seq),[3,4]);}finally{await f.close()}
});
test('prediction locks on first delivery (even wide), unique, correct scoring and leaderboard',async t=>{
  const f=await fixture();t.after(()=>f.close());const fan=await f.signup(),other=await f.signup('other@example.test');
  const prediction={innings:1,over:1,bucket:'6-10'};
  assert.equal((await f.request(match+'/predictions',prediction,fan.token)).status,201);
  assert.equal((await f.request(match+'/predictions',prediction,fan.token)).status,409);
  f.deliver({extraType:'wide',extraRuns:1});assert.equal((await f.request(match+'/predictions',prediction,other.token)).status,409);
  assert.equal((await f.request(match+'/predictions',{innings:1,over:2,bucket:'0-5'},other.token)).status,201);
  for(const runs of [4,1,1,0,0,0])f.deliver({batRuns:runs});
  const l=(await f.request(match+'/leaderboard')).data.leaderboard;assert.equal(l.find(x=>x.id===fan.user.id).points,10);
  assert.equal(l.find(x=>x.id===other.user.id).scored,0);
  for(let i=0;i<6;i++)f.deliver({batRuns:2});
  const end=(await f.request(match+'/leaderboard')).data.leaderboard;assert.equal(end.find(x=>x.id===other.user.id).points,0);
});
test('chat broadcast, stored messages, moderation fallback and 5/10-second rate limit',async t=>{
  const f=await fixture();t.after(()=>f.close());const fan=await f.signup();const client=f.socket();await client.ready;
  assert.equal((await f.request(match+'/chat',{text:'You are an idiot'},fan.token)).status,422);
  for(let i=0;i<5;i++)assert.equal((await f.request(match+'/chat',{text:'Great game '+i},fan.token)).status,201);
  assert.equal((await f.request(match+'/chat',{text:'One too many'},fan.token)).status,429);
  await until(()=>client.messages.filter(m=>m.type==='chat').length===5);
  assert.equal((await f.request(match+'/chat')).data.messages.length,5);
});
test('grounded local questions compute stats and refuse unsupported facts',async t=>{
  const f=await fixture();t.after(()=>f.close());f.deliver({batRuns:4});f.deliver({batRuns:6});
  assert.match((await f.request(match+'/ask',{question:'Who is the top scorer?'})).data.answer,/A\. Sharma — 10/);
  assert.match((await f.request(match+'/ask',{question:'What is the current run rate?'})).data.answer,/30/);
  assert.match((await f.request(match+'/ask',{question:'What was the attendance at the stadium?'})).data.answer,/cannot answer/);
});
test('automatic simulator publishes successive balls',async t=>{
  const f=await fixture({simulate:true,interval:100});t.after(()=>f.close());const c=f.socket();await c.ready;
  await until(()=>c.messages.filter(m=>m.type==='ball').length>=3,2000);
  const seqs=c.messages.filter(m=>m.type==='ball').map(m=>m.seq);assert.ok(seqs.every((n,i)=>i===0||n===seqs[i-1]+1));
});
test('built UI is served by the backend with JavaScript asset references',async t=>{
  const f=await fixture();t.after(()=>f.close());
  const r=await fetch(f.base+'/');assert.equal(r.status,200);
  const html=await r.text();assert.match(html,/Krikbuzz Live/);
  const asset=html.match(/src="([^"]+\.js)"/)?.[1];assert.ok(asset);
  const js=await fetch(f.base+asset);assert.equal(js.status,200);assert.match(js.headers.get('content-type'),/javascript/);
});
