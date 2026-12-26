// All over numbers in the public API are one-based; overs is cricket notation, not a decimal.
export const TEAM = {
  IND: ['A. Sharma','R. Kapoor','V. Mehra','S. Rao','K. Singh','H. Patel','D. Verma','M. Iyer','A. Khan','J. Roy','N. Das'],
  AUS: ['J. Harris','M. Clarke','T. Wilson','A. Brooks','L. Martin','C. Walker','B. Scott','R. Young','P. Hall','N. Lewis','S. King'],
};
export function initialState(cycle=1) {
  return {cycle, innings:1, team:'IND', runs:0, wickets:0, legalBalls:0,
    striker:0, nonStriker:1, nextBatter:2, innings1:null, ended:false, lastSeq:0};
}
export function overs(n) { return Math.floor(n/6)+'.'+(n%6); }
export function bucket(n) { return n<=5?'0-5':n<=10?'6-10':'11+'; }
export function points(prediction, actual) {
  const order=['0-5','6-10','11+'];
  if(!order.includes(prediction)||!order.includes(actual)) throw new Error('Invalid bucket');
  const distance=Math.abs(order.indexOf(prediction)-order.indexOf(actual));
  return distance===0?10:distance===1?3:0;
}
export function viewState(s) {
  return {...s, overs:overs(s.legalBalls), runRate:s.legalBalls ? +(s.runs*6/s.legalBalls).toFixed(2) : 0,
    target:s.innings===2?s.innings1.runs+1:null, nextOver:Math.floor(s.legalBalls/6)+1};
}
export function advance(current, outcome) {
  let s={...current};
  if(s.ended) {
    if(s.innings===1) {
      s={...initialState(s.cycle), innings:2,team:'AUS',innings1:{runs:s.runs,wickets:s.wickets,legalBalls:s.legalBalls},lastSeq:s.lastSeq};
    } else s={...initialState(s.cycle+1),lastSeq:s.lastSeq};
  }
  const {batRuns=0, extraRuns=0, extraType=null, wicket=false}=outcome;
  const legal=extraType!=='wide'&&extraType!=='no-ball';
  if(typeof wicket!=='boolean'||![0,1,2,3,4,6].includes(batRuns)||!Number.isInteger(extraRuns)||extraRuns<0||extraRuns>5||
    (!legal&&(extraRuns<1||wicket))||(extraType==='wide'&&batRuns!==0)||
    (wicket&&(batRuns!==0||extraRuns!==0))||(!extraType&&extraRuns!==0)||
    ![null,'wide','no-ball'].includes(extraType)) throw new Error('Invalid outcome');
  const over=Math.floor(s.legalBalls/6)+1, ballInOver=(s.legalBalls%6)+1;
  const batter=TEAM[s.team][s.striker];
  const delivery={cycle:s.cycle,innings:s.innings,team:s.team,over,ballInOver,batter,batRuns,extraRuns,
    extraType,legal,wicket,runs:batRuns+extraRuns,seq:s.lastSeq+1};
  const legalBalls=s.legalBalls+(legal?1:0);
  s={...s,runs:s.runs+delivery.runs,wickets:s.wickets+(wicket?1:0),legalBalls,lastSeq:delivery.seq};
  if(wicket && s.nextBatter<11) {s.striker=s.nextBatter; s.nextBatter++;}
  else if(batRuns%2) [s.striker,s.nonStriker]=[s.nonStriker,s.striker];
  if(legal&&legalBalls%6===0) [s.striker,s.nonStriker]=[s.nonStriker,s.striker];
  s.ended=legalBalls===120||s.wickets===10||(s.innings===2&&s.runs>s.innings1.runs);
  return {state:s,ball:{...delivery,score:viewState(s),createdAt:Date.now()},overComplete:legal&&legalBalls%6===0};
}
export function randomOutcome(random=Math.random) {
  const r=random();
  if(r<.025)return {extraType:'wide',extraRuns:1};
  if(r<.035)return {extraType:'no-ball',extraRuns:1,batRuns:0};
  if(r<.065)return {wicket:true};
  const possible=[0,0,0,1,1,1,1,2,2,4,4,6];
  return {batRuns:possible[Math.floor(random()*possible.length)]};
}
