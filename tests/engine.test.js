import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,initialState,viewState,points,bucket} from '../server/engine.js';

test('extras add runs but not legal balls; cricket over notation and rate stay correct',()=>{
  let s=initialState();
  for(const outcome of [{extraType:'wide',extraRuns:1},{batRuns:4},{extraType:'no-ball',extraRuns:1,batRuns:2},{batRuns:1},{wicket:true},{batRuns:0},{batRuns:2},{batRuns:0}])s=advance(s,outcome).state;
  const view=viewState(s);assert.equal(view.overs,'1.0');assert.equal(view.runs,11);assert.equal(view.wickets,1);assert.equal(view.runRate,11);assert.equal(view.lastSeq,8);
});
test('bucket boundaries and neighbor scoring',()=>{
  assert.deepEqual([0,5,6,10,11,30].map(bucket),['0-5','0-5','6-10','6-10','11+','11+']);
  assert.equal(points('0-5','0-5'),10);assert.equal(points('6-10','11+'),3);assert.equal(points('11+','0-5'),0);
});
test('innings end, chase, next cycle, and seq never resets',()=>{
  let s=initialState();
  for(let i=0;i<120;i++)s=advance(s,{batRuns:0}).state;
  assert.equal(s.ended,true);s=advance(s,{batRuns:1}).state;
  assert.equal(s.innings,2);assert.equal(s.ended,true);assert.equal(viewState(s).target,1);assert.equal(s.lastSeq,121);
  s=advance(s,{batRuns:2}).state;assert.equal(s.cycle,2);assert.equal(s.innings,1);assert.equal(s.lastSeq,122);
});
test('invalid wide with bat runs and invalid wicket are rejected',()=>{
  assert.throws(()=>advance(initialState(),{extraType:'wide',extraRuns:1,batRuns:4}));
  assert.throws(()=>advance(initialState(),{wicket:true,batRuns:6}));
});
