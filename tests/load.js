// Local integration run: 50 real WebSocket connections to an ephemeral server.
// This is not proof of latency for a public deployment.
import assert from 'node:assert/strict';
import {fixture,until} from './helpers.js';
import {performance} from 'node:perf_hooks';
const f=await fixture();
try{
  const N=50, rounds=10, clients=Array.from({length:N},()=>f.socket());
  await Promise.all(clients.map(c=>c.ready));
  let samples=[];
  for(let j=0;j<rounds;j++){
    const begin=performance.now(), ball=f.deliver({batRuns:j%2?1:4});
    await until(()=>clients.every(c=>c.messages.some(m=>m.type==='ball'&&m.seq===ball.seq)),1000);
    samples.push(performance.now()-begin);
  }
  for(const c of clients)assert.deepEqual(c.messages.filter(m=>m.type==='ball').map(m=>m.seq),Array.from({length:rounds},(_,i)=>i+1));
  const reconnects=clients.slice(0,10);
  for(const c of reconnects)c.ws.close();
  for(let i=0;i<3;i++)f.deliver({batRuns:0});
  const restored=Array.from({length:10},()=>f.socket(rounds));
  await Promise.all(restored.map(c=>c.ready));await until(()=>restored.every(c=>c.messages.filter(b=>b.type==='ball').length===3));
  f.deliver({batRuns:4});await until(()=>restored.every(c=>c.messages.filter(b=>b.type==='ball').length===4));
  for(const c of restored)assert.deepEqual(c.messages.filter(b=>b.type==='ball').map(b=>b.seq),[11,12,13,14]);
  console.log(JSON.stringify({clients:N,ballsPerClient:rounds,deliveriesChecked:N*rounds,maxLocalBatchMs:+Math.max(...samples).toFixed(2),meanLocalBatchMs:+(samples.reduce((a,b)=>a+b,0)/samples.length).toFixed(2),reconnectedClients:10,missedBallsReplayedPerReconnect:3,orderedReplay:true,passed:true},null,2));
}finally{await f.close()}
