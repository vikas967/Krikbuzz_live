import {createApp} from '../server/app.js';
import {once} from 'node:events';
import {WebSocket} from 'ws';
export async function fixture(options={}){
  const svc=createApp({secret:'test-only-secret-not-for-real-deployment-123456789',simulate:false,adminEmail:'admin@example.test',adminPassword:'test-admin-pass',...options});
  svc.server.listen(0,'127.0.0.1');await once(svc.server,'listening');
  const base='http://127.0.0.1:'+svc.server.address().port;
  async function request(path,body,token){
    const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(body!==undefined?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
    return {status:r.status,data:await r.json()};
  }
  async function signup(email='fan@example.test'){return (await request('/api/auth/signup',{email,name:'Test Fan',password:'test-fan-password',role:'admin'})).data;}
  function socket(since=0){const ws=new WebSocket(base.replace('http','ws')+'/ws?matchId=demo&since='+since);const messages=[];ws.on('message',d=>messages.push(JSON.parse(d.toString())));return {ws,messages,ready:once(ws,'open')};}
  return {...svc,request,signup,socket,base};
}
export async function until(fn,timeout=3000){const begin=Date.now();while(!fn()){if(Date.now()-begin>timeout)throw new Error('Timed out');await new Promise(r=>setTimeout(r,5));}}
