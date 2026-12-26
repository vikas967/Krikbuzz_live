import React, {useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';

type Score={cycle:number;innings:number;team:string;runs:number;wickets:number;legalBalls:number;overs:string;runRate:number;target:number|null;ended:boolean;lastSeq:number;nextOver:number;innings1:{runs:number;wickets:number;legalBalls:number}|null};
type Ball={seq:number;cycle:number;innings:number;team:string;over:number;ballInOver:number;batter:string;runs:number;batRuns:number;extraRuns:number;extraType:string|null;wicket:boolean;legal:boolean;commentary:string;score:Score};
type User={id:number;name:string;email:string;role:string};
type Session={token:string;user:User};
type Chat={id:number;name:string;text:string;createdAt:number};
type Rank={rank:number;id:number;name:string;points:number;scored:number};
const base=import.meta.env.VITE_API_URL||'';
const wsBase=import.meta.env.VITE_WS_URL||location.origin.replace(/^http/,'ws');
async function api<T>(path:string,body?:unknown,token?:string):Promise<T>{
  const result=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(body!==undefined?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
  const data=await result.json();if(!result.ok)throw new Error(data.error||'Request failed');return data;
}
function loadSession():Session|null{try{return JSON.parse(localStorage.getItem('krikbuzz-session')||'null')}catch{return null}}
const match='/api/matches/demo';
const fmt=(n:number)=>Math.floor(n/6)+'.'+n%6;
const ballLabel=(b:Ball)=>b.wicket?'W':b.extraType?(b.extraType==='wide'?'Wd':'Nb'):String(b.batRuns);

function App(){
  const [score,setScore]=useState<Score|null>(null),[balls,setBalls]=useState<Ball[]>([]),[chat,setChat]=useState<Chat[]>([]),[leader,setLeader]=useState<Rank[]>([]);
  const [session,setSession]=useState<Session|null>(loadSession),[authOpen,setAuthOpen]=useState(false),[signup,setSignup]=useState(false);
  const [email,setEmail]=useState(''),[name,setName]=useState(''),[password,setPassword]=useState(''),[authError,setAuthError]=useState('');
  const [connection,setConnection]=useState('Connecting'),[error,setError]=useState(''),[tab,setTab]=useState('Live');
  const [selection,setSelection]=useState(''),[pickNotice,setPickNotice]=useState(''),[chatText,setChatText]=useState(''),[chatNotice,setChatNotice]=useState('');
  const [question,setQuestion]=useState(''),[answer,setAnswer]=useState(''),[pending,setPending]=useState(false);
  const lastSeq=useRef(0);
  useEffect(()=>{
    let active=true, socket:WebSocket|null=null, timer:ReturnType<typeof setTimeout>;
    function accept(ball:Ball){if(ball.seq<=lastSeq.current)return;lastSeq.current=ball.seq;setScore(ball.score);setBalls(prev=>[ball,...prev].slice(0,160));}
    function connect(){
      if(!active)return;
      setConnection('Connecting');
      socket=new WebSocket(wsBase+'/ws?matchId=demo&since='+lastSeq.current);
      socket.onopen=()=>{if(active){setConnection('Live');setError('')}};
      socket.onmessage=e=>{
        if(!active)return;
        try{const m=JSON.parse(e.data);if(m.type==='ball')accept(m);if(m.type==='leaderboard')setLeader(m.leaderboard);if(m.type==='chat')setChat(prev=>prev.some(x=>x.id===m.message.id)?prev:[...prev,m.message].slice(-50));}
        catch{setError('Some live data could not be read.')}
      };
      socket.onclose=()=>{if(active){setConnection('Reconnecting');timer=setTimeout(connect,1200)}};
      socket.onerror=()=>{if(active)setConnection('Reconnecting')};
      // Refresh ancillary data whenever a socket is opened; live balls use replay.
      api<{leaderboard:Rank[]}>(match+'/leaderboard').then(r=>active&&setLeader(r.leaderboard)).catch(()=>{});
      api<{messages:Chat[]}>(match+'/chat').then(r=>active&&setChat(prev=>Array.from(new Map([...r.messages,...prev].map(m=>[m.id,m])).values()).sort((a,b)=>a.id-b.id).slice(-50))).catch(()=>{});
    }
    async function init(){
      try {
        const list=await api<{matches:{score:Score}[]}>('/api/matches');
        const result=await api<{balls:Ball[]}>(match+'/balls?since='+Math.max(0,(list.matches[0]?.score.lastSeq||0)-160));
        if(!active)return;
        if(result.balls.length){const latest=result.balls.at(-1)!;lastSeq.current=latest.seq;setScore(latest.score);setBalls(result.balls.slice(-160).reverse())}
        else setScore(list.matches[0]?.score||null);
      }catch{if(active)setError('Could not load initial score. Reconnecting…')}
      connect();
    }
    init();return()=>{active=false;clearTimeout(timer);socket?.close()};
  },[]);
  async function login(e:React.FormEvent){e.preventDefault();setAuthError('');setPending(true);
    try{const result=await api<Session>('/api/auth/'+(signup?'signup':'login'),signup?{email,password,name}:{email,password});setSession(result);localStorage.setItem('krikbuzz-session',JSON.stringify(result));setAuthOpen(false);setPassword('')}
    catch(e){setAuthError((e as Error).message)}finally{setPending(false)}}
  const recent=balls.filter(b=>b.cycle===score?.cycle&&b.innings===score?.innings);
  const latest=recent[0];
  let nextInnings=score?.innings||1, nextOver=score?.nextOver||1;
  if(score?.ended){nextInnings=score.innings===1?2:1;nextOver=1}
  else if(latest?.over===nextOver)nextOver++;
  const thisOver=recent.filter(b=>b.over===(latest?.over||1)).slice().reverse();
  async function predict(){if(!session){setAuthOpen(true);return;}if(!selection)return;setPickNotice('');
    try{await api(match+'/predictions',{innings:nextInnings,over:nextOver,bucket:selection},session.token);setPickNotice('Prediction submitted for over '+nextOver+'.');setSelection('')}
    catch(e){setPickNotice((e as Error).message)}}
  async function sendChat(e:React.FormEvent){e.preventDefault();if(!session){setAuthOpen(true);return;}setChatNotice('');
    try{await api(match+'/chat',{text:chatText},session.token);setChatText('')}
    catch(e){setChatNotice((e as Error).message)}}
  async function ask(q:string){if(!q.trim())return;setQuestion(q);setPending(true);setAnswer('');
    try{const r=await api<{answer:string}>(match+'/ask',{question:q});setAnswer(r.answer)}catch(e){setAnswer((e as Error).message)}finally{setPending(false)}}

  return <div className="shell">
    <header className="topbar"><div className="brand"><span className="brandmark">K</span><span>krikbuzz<span className="accent">live</span><small>THE MATCH CENTRE</small></span></div><div className="account">{session?<><span className="identity">{session.user.name}</span><button className="ghost" onClick={()=>{setSession(null);localStorage.removeItem('krikbuzz-session')}}>Log out</button></>:<button className="ghost" onClick={()=>{setAuthOpen(true);setSignup(false)}}>Sign in</button>}</div></header>
    <main>
      <div className="eyebrow"><span className="status"><i className={connection==='Live'?'online':''}/>{connection}</span><span>SIMULATED T20 · DEMO MATCH</span></div>
      <section className="scoreboard" aria-label="Current score">
        <div className="scoreheader"><div><p className="muted">LIVE NOW · INNINGS {score?.innings||'—'}</p><h1>India <span>vs</span> Australia</h1></div><span className="cycle">MATCH {score?.cycle||1}</span></div>
        {score?<><div className="teamrow"><div className="team"><span className="flag">🇮🇳</span><div><strong>IND</strong><small>India</small></div></div><div className="score">{score.team==='IND'?<>{score.runs}<span>/{score.wickets}</span><small>{score.overs} overs</small></>:score.innings1?<>{score.innings1.runs}<span>/{score.innings1.wickets}</span><small>{fmt(score.innings1.legalBalls)} overs</small></>:'—'}</div></div>
        <div className="teamrow"><div className="team"><span className="flag">🇦🇺</span><div><strong>AUS</strong><small>Australia</small></div></div><div className="score">{score.team==='AUS'?<>{score.runs}<span>/{score.wickets}</span><small>{score.overs} overs</small></>:<small>Yet to bat</small>}</div></div>
        <div className="metrics"><div><small>RUN RATE</small><strong>{score.runRate.toFixed(2)}</strong></div><div><small>{score.target?'TARGET':'LEGAL BALLS'}</small><strong>{score.target||score.legalBalls}</strong></div><div><small>DELIVERIES</small><strong>{score.lastSeq}</strong></div></div></>:<p className="loading">Loading match…</p>}
        <div className="strip"><span>{score?.ended?'Innings complete. Next innings / match coming up.':score?.target?Math.max(0,score.target-score.runs)+' runs needed to win':score?.team+' batting'}</span><span className="muted">Updates every 2s</span></div>
      </section>
      {error&&<p role="alert" className="notice">{error}</p>}
      <nav className="tabs" aria-label="Match centre sections">{['Live','Predict','Leaderboard','Fan chat','Ask the match'].map(t=><button className={tab===t?'active':''} aria-current={tab===t?'page':undefined} key={t} onClick={()=>setTab(t)}>{t}</button>)}</nav>
      <div className="columns">
        <section className="mainpanel">
          {tab==='Live'&&<><div className="sectionheading"><h2>Ball-by-ball</h2><span className="muted">Latest first</span></div><div className="over"><div><strong>This over</strong><span>{thisOver.reduce((s,b)=>s+b.runs,0)} runs</span></div><div className="balls">{thisOver.length?thisOver.map(b=><span key={b.seq} className={'ball '+(b.wicket?'wicket':b.batRuns>=4?'boundary':'')}>{ballLabel(b)}</span>):<small>Waiting for delivery…</small>}</div></div><div className="feed">{balls.length?balls.map(b=><article key={b.seq} className="delivery"><span className="balltime">{b.over-1}.{b.ballInOver}<small>INN {b.innings}</small></span><span className={'ball '+(b.wicket?'wicket':b.batRuns>=4?'boundary':'')}>{ballLabel(b)}</span><div><strong>{b.wicket?'Wicket':b.batRuns===6?'Maximum':b.batRuns===4?'Boundary':'Delivery'}</strong><p>{b.commentary}</p></div></article>):<p className="empty">The first ball is coming soon.</p>}</div></>}
          {tab==='Predict'&&<><div className="sectionheading"><h2>Predict the next over</h2></div><div className="panelbody"><p>Innings {nextInnings} · Over {nextOver>20?'—':nextOver}</p><p className="muted">Pick a runs bucket before the over starts. Exact = 10 points, adjacent = 3.</p><div className="choices">{['0-5','6-10','11+'].map(x=><button key={x} className={selection===x?'chosen':''} onClick={()=>setSelection(x)}>{x}<small>runs</small></button>)}</div><button className="primary" onClick={predict} disabled={!selection||nextOver>20}>{session?'Submit prediction':'Sign in to predict'}</button>{pickNotice&&<p role="status" className="notice">{pickNotice}</p>}</div></>}
          {tab==='Leaderboard'&&<><div className="sectionheading"><h2>Fan leaderboard</h2></div><RankList rows={leader}/></>}
          {tab==='Fan chat'&&<><div className="sectionheading"><h2>Fan chat</h2><span className="muted">Live room</span></div><div className="messages">{chat.length?chat.map(m=><div key={m.id} className="message"><strong>{m.name}</strong><p>{m.text}</p></div>):<p className="empty">Start the conversation.</p>}</div><form className="chat-form" onSubmit={sendChat}><input aria-label="Chat message" placeholder={session?'Share your thoughts':'Sign in to chat'} value={chatText} maxLength={500} onChange={e=>setChatText(e.target.value)}/><button className="primary">{session?'Send':'Sign in'}</button></form>{chatNotice&&<p role="status" className="notice">{chatNotice}</p>}</>}
          {tab==='Ask the match'&&<><div className="sectionheading"><h2>Ask the match</h2></div><div className="panelbody"><p>Answers from this simulated match’s stored statistics.</p><div className="suggestions">{['Who is the top scorer?','What is the current run rate?','What is the target?'].map(q=><button key={q} className="ghost" onClick={()=>ask(q)}>{q}</button>)}</div><form className="chat-form" onSubmit={e=>{e.preventDefault();ask(question)}}><input aria-label="Question about the match" value={question} onChange={e=>setQuestion(e.target.value)} maxLength={500} placeholder="Ask about the match…"/><button className="primary" disabled={pending}>Ask</button></form><div className="answer" role="status">{pending?'Checking stats…':answer||'Select a question to get started.'}</div><small className="muted">AI-assisted intent detection · Answers grounded in stored match statistics.</small></div></>}
        </section>
        <aside className="side"><section className="sidecard"><div className="sectionheading"><h2>Match pulse</h2></div><div className="panelbody"><div className="pulse-line"><span>Current batter</span><strong>{latest?.batter||'—'}</strong></div><div className="pulse-line"><span>Last ball</span><strong>{latest?ballLabel(latest):'—'}</strong></div><div className="pulse-line"><span>Next over prediction</span><strong>{nextOver>20?'Closed':'Over '+nextOver}</strong></div><button className="primary full" onClick={()=>setTab('Predict')}>Make a prediction</button></div></section><section className="sidecard"><div className="sectionheading"><h2>Leaderboard</h2></div><RankList rows={leader.slice(0,5)}/><button className="textbutton" onClick={()=>setTab('Leaderboard')}>View all rankings →</button></section></aside>
      </div>
      <footer>Always-live practice match · fictional player names · learning starter</footer>
    </main>
    {authOpen&&<div className="overlay" onClick={()=>setAuthOpen(false)}><section className="modal" role="dialog" aria-modal="true" aria-label={signup?'Sign up':'Sign in'} onClick={e=>e.stopPropagation()}><button className="close" aria-label="Close sign in" onClick={()=>setAuthOpen(false)}>×</button><h2>{signup?'Create your fan account':'Welcome back'}</h2><form onSubmit={login}>{signup&&<label>Name<input autoFocus value={name} onChange={e=>setName(e.target.value)} required maxLength={70}/></label>}<label>Email<input autoFocus={!signup} type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={8} required autoComplete={signup?'new-password':'current-password'}/></label>{authError&&<p role="alert" className="notice">{authError}</p>}<button className="primary full" disabled={pending}>{pending?'Please wait…':signup?'Create account':'Sign in'}</button></form><button className="textbutton" onClick={()=>{setSignup(!signup);setAuthError('')}}>{signup?'Already a fan? Sign in':'New here? Create an account'}</button></section></div>}
  </div>;
}
function RankList({rows}:{rows:Rank[]}){return <div className="ranklist">{rows.length?rows.map(r=><div key={r.id} className="rank"><span className="ranknum">{r.rank}</span><span>{r.name}<small>{r.scored} scored</small></span><strong>{r.points} pts</strong></div>):<p className="empty">No predictions yet. Be the first to play.</p>}</div>}
createRoot(document.getElementById('root')!).render(<App/>);
