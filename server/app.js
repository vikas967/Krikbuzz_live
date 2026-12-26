import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {createServer} from 'node:http';
import {WebSocketServer, WebSocket} from 'ws';
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';
import {openDb,transaction} from './db.js';
import {advance,randomOutcome,viewState,bucket,points} from './engine.js';
import {
  commentary,
  askWithAI,
  moderateChatWithAI
} from "./ai.js";
import { cachedCommentary } from "./commentary-bank.js";


export function createApp({dbPath=':memory:',secret,interval=2000,simulate=true,adminEmail,adminPassword,staticDir='dist'}={}) {
  if(!secret||secret.length<32)throw new Error('JWT_SECRET must be at least 32 characters');
  const db=openDb(dbPath), app=express(), server=createServer(app), hub=new WebSocketServer({noServer:true});
  app.disable('x-powered-by');
  app.use(express.json({limit:'16kb'}));
  app.use('/api',(_req,res,next)=>{res.set('Cache-Control','no-store');next();});
  const clients=new Set();
  const getState=()=>JSON.parse(db.prepare('SELECT state_json FROM match_state WHERE id=?').get('demo').state_json);
  const getBalls=(since=0)=>db.prepare('SELECT payload FROM balls WHERE match_id=? AND seq>? ORDER BY seq').all('demo',since).map(r=>JSON.parse(r.payload));
  const publicUser=u=>({id:u.id,email:u.email,name:u.name,role:u.role});
  const issue=u=>({token:jwt.sign({sub:String(u.id)},secret,{algorithm:'HS256',expiresIn:'24h'}),user:publicUser(u)});
  const getUser=req=>{
    const raw=req.headers.authorization||'';
    if(!raw.startsWith('Bearer '))return null;
    try {const claim=jwt.verify(raw.slice(7),secret,{algorithms:['HS256']});return db.prepare('SELECT * FROM users WHERE id=?').get(Number(claim.sub))||null;} catch{return null;}
  };
  function auth(req,res,next){req.user=getUser(req); if(!req.user)return res.status(401).json({error:'Authentication required'}); next();}
  function admin(req,res,next){if(req.user.role!=='admin')return res.status(403).json({error:'Admin only'}); next();}
  function send(ws,message){if(ws.readyState!==WebSocket.OPEN)return; if(ws.bufferedAmount>2_000_000)return ws.terminate(); ws.send(JSON.stringify(message));}
  function broadcast(message){for(const ws of clients)send(ws,message);}
  if(adminEmail&&adminPassword) {
    if(adminPassword.length<8)throw new Error('ADMIN_PASSWORD must be at least 8 characters');
    db.prepare('INSERT OR IGNORE INTO users(email,name,password_hash,role) VALUES (?,?,?,?)').run(adminEmail.toLowerCase(),'Demo Admin',bcrypt.hashSync(adminPassword,10),'admin');
  }
  const leaderboard=()=>db.prepare(`SELECT u.id,u.name,COALESCE(SUM(p.points),0) AS points,COUNT(p.points) AS scored,COUNT(*) AS predictions
   FROM predictions p JOIN users u ON u.id=p.user_id WHERE p.match_id=? AND p.cycle=? GROUP BY u.id ORDER BY points DESC,scored DESC,u.id`).all('demo',getState().cycle).map((row,i)=>({...row,rank:i+1}));
  function deliver(outcome=randomOutcome()) {
    const {ball,overComplete,cycleChanged}=transaction(db,()=>{
      const before=getState();
      const result=advance(before,outcome);
      const aiLine = cachedCommentary(result.ball);

      result.ball.commentary =
      aiLine ?? commentary(result.ball);

      result.ball.commentarySource =
      aiLine ? "ai-template" : "rules-fallback";

      db.prepare('INSERT INTO balls VALUES(?,?,?,?,?,?)').run('demo',result.ball.seq,result.ball.cycle,result.ball.innings,result.ball.over,JSON.stringify(result.ball));
      db.prepare('UPDATE match_state SET state_json=? WHERE id=?').run(JSON.stringify(result.state),'demo');
      if(result.overComplete) {
        const total=db.prepare('SELECT payload FROM balls WHERE match_id=? AND cycle=? AND innings=? AND over_no=?')
          .all('demo',result.ball.cycle,result.ball.innings,result.ball.over).reduce((sum,row)=>sum+JSON.parse(row.payload).runs,0);
        const actual=bucket(total);
        const predictions=db.prepare('SELECT id,bucket FROM predictions WHERE match_id=? AND cycle=? AND innings=? AND over_no=? AND points IS NULL')
          .all('demo',result.ball.cycle,result.ball.innings,result.ball.over);
        for(const p of predictions)db.prepare('UPDATE predictions SET points=? WHERE id=? AND points IS NULL').run(points(p.bucket,actual),p.id);
      }
      return {...result,cycleChanged:before.cycle!==result.state.cycle};
    });
    // Persist first; only then broadcast. No network/AI call in this critical path.
    broadcast({type:'ball',...ball});
    if(overComplete||ball.score.ended||cycleChanged)broadcast({type:'leaderboard',leaderboard:leaderboard()});
    return ball;
  }
  function match(req,res,next){if(req.params.id!=='demo')return res.status(404).json({error:'Match not found'});next();}
  app.get('/api/health',(_req,res)=>res.json({status:'ok'}));
  app.post('/api/auth/signup',async(req,res)=>{
    const {email,password,name}=req.body||{};
    if(typeof email!=='string'||!/^\S+@\S+\.\S+$/.test(email)||email.length>254||typeof name!=='string'||!name.trim()||name.length>70||typeof password!=='string'||password.length<8||Buffer.byteLength(password)>72)
      return res.status(400).json({error:'Provide valid name, email and password of 8+ characters (max 72 bytes)'});
    const normalized=email.trim().toLowerCase();
    if(db.prepare('SELECT id FROM users WHERE email=?').get(normalized))return res.status(409).json({error:'Email already registered'});
    const hash=await bcrypt.hash(password,10);
    try {const result=db.prepare('INSERT INTO users(email,name,password_hash,role) VALUES(?,?,?,?)').run(normalized,name.trim(),hash,'fan');
    res.status(201).json(issue(db.prepare('SELECT * FROM users WHERE id=?').get(result.lastInsertRowid)));}
    catch(e){if(String(e).includes('UNIQUE'))return res.status(409).json({error:'Email already registered'});throw e;}
  });
  app.post('/api/auth/login',async(req,res)=>{
    const {email,password}=req.body||{};
    if(typeof email!=='string'||typeof password!=='string'||Buffer.byteLength(password)>72)return res.status(400).json({error:'Invalid credentials'});
    const user=db.prepare('SELECT * FROM users WHERE email=?').get(email.trim().toLowerCase());
    if(!user||!(await bcrypt.compare(password,user.password_hash)))return res.status(401).json({error:'Invalid credentials'});
    res.json(issue(user));
  });
  app.get('/api/matches',(_req,res)=>res.json({matches:[{id:'demo',name:'India v Australia',format:'T20',status:'live',score:viewState(getState()),simulated:true}]}));
  app.get('/api/matches/:id/balls',match,(req,res)=>{
    const since=Number(req.query.since??0);
    if(!Number.isSafeInteger(since)||since<0)return res.status(400).json({error:'Invalid sequence'});
    res.json({balls:getBalls(since)});
  });
  app.post('/api/matches/:id/simulate',match,auth,admin,(req,res)=>{
    try {res.json({ball:deliver(req.body?.outcome??randomOutcome())});} catch(e){res.status(400).json({error:e.message});}
  });
  app.get('/api/matches/:id/leaderboard',match,(_req,res)=>res.json({leaderboard:leaderboard()}));
  app.post('/api/matches/:id/predictions',match,auth,(req,res)=>{
    const {innings,over,bucket:selection}=req.body||{};
    if(![1,2].includes(innings)||!Number.isInteger(over)||over<1||over>20||!['0-5','6-10','11+'].includes(selection))
      return res.status(400).json({error:'Invalid prediction; over is one-based'});
    const s=getState();
    let cycle=s.cycle, nextInnings=s.innings, nextOver=Math.floor(s.legalBalls/6)+1;
    if(s.ended) {nextInnings=s.innings===1?2:1; if(s.innings===2)cycle++; nextOver=1;}
    else if(db.prepare('SELECT 1 FROM balls WHERE match_id=? AND cycle=? AND innings=? AND over_no=? LIMIT 1').get('demo',cycle,nextInnings,nextOver))nextOver++;
    if(innings!==nextInnings||over!==nextOver||nextOver>20)return res.status(409).json({error:'Prediction closed; choose the next unopened over',nextInnings,nextOver});
    try {
      db.prepare('INSERT INTO predictions(match_id,cycle,user_id,innings,over_no,bucket) VALUES(?,?,?,?,?,?)').run('demo',cycle,req.user.id,innings,over,selection);
      res.status(201).json({prediction:{innings,over,bucket:selection,cycle,points:null}});
    }catch(e){if(String(e).includes('UNIQUE'))return res.status(409).json({error:'One prediction per fan per over'});throw e;}
  });
  app.get('/api/matches/:id/chat',match,(_req,res)=>{
    const messages=db.prepare('SELECT c.id,c.text,c.created_at AS createdAt,u.name FROM chat c JOIN users u ON u.id=c.user_id WHERE c.match_id=? ORDER BY c.id DESC LIMIT 50').all('demo').reverse();
    res.json({messages});
  });
  app.post('/api/matches/:id/chat',match,auth,async(req,res)=>{
    const text=typeof req.body?.text==='string'?req.body.text.trim():'';
    if(!text||text.length>500)return res.status(400).json({error:'Message must contain 1–500 characters'});
    const now=Date.now();
    if(db.prepare('SELECT COUNT(*) AS n FROM chat WHERE user_id=? AND created_at>?').get(req.user.id,now-10000).n>=5)
      return res.status(429).json({error:'Slow down: 5 messages per 10 seconds'});
    try {
  const decision = await moderateChatWithAI(text);

  if (decision === "BLOCK") {
    return res.status(422).json({
      error: "Please keep chat respectful"
    });
  }
} catch {
  return res.status(503).json({
    error: "Moderation temporarily unavailable"
  });
}

if (db.prepare(
  'SELECT COUNT(*) AS n FROM chat WHERE user_id=? AND created_at>?'
).get(req.user.id, Date.now() - 10000).n >= 5) {
  return res.status(429).json({
    error: "Slow down: 5 messages per 10 seconds"
  });
}
    const result=db.prepare('INSERT INTO chat(match_id,user_id,text,created_at) VALUES(?,?,?,?)').run('demo',req.user.id,text,now);
    const message={id:Number(result.lastInsertRowid),name:req.user.name,text,createdAt:now};
    broadcast({type:'chat',message}); res.status(201).json({message});
  });
  app.post('/api/matches/:id/ask',match,async(req,res)=>{
    const question=req.body?.question;
    if(typeof question!=='string'||!question.trim()||question.length>500)return res.status(400).json({error:'Question must contain 1–500 characters'});
    const state=viewState(getState());
    const balls=db.prepare('SELECT payload FROM balls WHERE match_id=? AND cycle=? ORDER BY seq').all('demo',state.cycle).map(row=>JSON.parse(row.payload));
    res.json({
    answer: await askWithAI(question, state, balls)
     });
  });
  app.use('/api',(_req,res)=>res.status(404).json({error:'Not found'}));
  if(existsSync(resolve(staticDir,'index.html'))) {app.use(express.static(resolve(staticDir))); app.get(/.*/,(_req,res)=>res.sendFile(resolve(staticDir,'index.html')));}
  app.use((err,_req,res,_next)=>{console.error(err.message);res.status(err.status||500).json({error:err.status===400?'Invalid JSON':'Request failed'});});
  server.on('upgrade',(req,socket,head)=>{
    const u=new URL(req.url,'http://localhost'), since=Number(u.searchParams.get('since')??0);
    if(u.pathname!=='/ws'||u.searchParams.get('matchId')!=='demo'||!Number.isSafeInteger(since)||since<0){socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');socket.destroy();return;}
    hub.handleUpgrade(req,socket,head,ws=>{
      // A synchronous replay + registration on the same event loop prevents a gap.
      ws.on('error',()=>clients.delete(ws));
      ws.on('close',()=>clients.delete(ws));
      ws.alive=true; ws.on('pong',()=>ws.alive=true);
      for(const ball of getBalls(since))send(ws,{type:'ball',...ball});
      clients.add(ws);
    });
  });
  const heartbeat=setInterval(()=>{for(const ws of clients){if(!ws.alive){ws.terminate();continue;}ws.alive=false;ws.ping();}},30000);heartbeat.unref();
  const timer=simulate?setInterval(()=>{try{deliver();}catch(e){console.error('Simulator:',e.message);}},interval):null;
  return {app,server,db,deliver,close:async()=>{if(timer)clearInterval(timer);clearInterval(heartbeat);for(const ws of clients)ws.terminate();hub.close();if(server.listening)await new Promise(r=>server.close(r));db.close();}};
}
