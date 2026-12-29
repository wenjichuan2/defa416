/* Defa416 cloud sync model. Pure functions, independent of DOM or auth. */
(function(root){
'use strict';
const clone = x=>JSON.parse(JSON.stringify(x));
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{};
const list=x=>Array.isArray(x)?x:[];
const int=x=>Number.isSafeInteger(x)&&x>=0?x:0;
const validString=(x,n=200)=>typeof x==='string'?x.slice(0,n):'';
const qid=x=>typeof x==='string'&&/^(绪论|第一章|第二章|第三章|第四章|第五章|第六章)-(single|multi)-[0-9]+$/.test(x);
const keys=x=>list(x).filter(qid);
const unique=a=>[...new Set(a)];
const stamp=x=>Number.isSafeInteger(x)&&x>=0?x:0;
function resume(raw){
 if(!raw||!Array.isArray(raw.ids)||!raw.ids.length||!raw.ids.every(qid))return null;
 const ids=raw.ids.slice(0,416);
 const selected={},checked={};
 for(const id of ids){
  if(Array.isArray(raw.selected?.[id]))selected[id]=unique(raw.selected[id].filter(x=>typeof x==='string'&&/^[A-Z]$/.test(x))).slice(0,12);
  if(raw.checked?.[id])checked[id]=true;
 }
 return {mode:validString(raw.mode,30),exam:!!raw.exam,title:validString(raw.title,100),ids,index:Math.min(ids.length-1,int(raw.index)),selected,checked,done:!!raw.done,filter:validString(raw.filter,40)||'all',v2RunId:validString(raw.v2RunId,100)};
}
function history(raw){
 return list(raw).filter(r=>r&&qid(r.id)&&Number.isSafeInteger(r.ts)&&typeof r.selected==='string').map(r=>({id:r.id,ts:stamp(r.ts),selected:validString(r.selected,30),answer:validString(r.answer,30),correct:!!r.correct,mode:validString(r.mode,30),title:validString(r.title,100),run:validString(r.run,100)}));
}
function exams(raw){
 return list(raw).filter(r=>r&&Number.isSafeInteger(r.date)).map(r=>({date:stamp(r.date),score:int(r.score),total:int(r.total)}));
}
const histKey=r=>JSON.stringify([r.run,r.id,r.ts,r.selected,r.correct]);
const examKey=r=>JSON.stringify([r.date,r.score,r.total]);
function union(a,b,key){
 const map=new Map(a.map(x=>[key(x),x]));
 for(const x of b)if(!map.has(key(x)))map.set(key(x),x);
 return Array.from(map.values());
}
function clean(raw){
 raw=obj(raw);
 const attempts={};
 for(const [id,a] of Object.entries(obj(raw.attempts)))if(qid(id)&&a&&typeof a==='object'){
  const correct=int(a.correct),wrong=int(a.wrong);if(correct+wrong)attempts[id]={correct,wrong,last:stamp(a.last)};
 }
 return {attempts,wrong:unique(keys(raw.wrong)),star:unique(keys(raw.star)),examHistory:exams(raw.examHistory).sort((a,b)=>b.date-a.date).slice(0,30),resume:resume(raw.resume),history:history(raw.history).sort((a,b)=>a.ts-b.ts).slice(-10000),historyDropped:int(raw.historyDropped)};
}
function eq(a,b){return JSON.stringify(a)===JSON.stringify(b)}
function newState(raw){
 const source=obj(raw),progress=clean(source.progress);
 const flags={wrong:{},star:{}};
 for(const field of ['wrong','star'])for(const [id,v] of Object.entries(obj(source.flags?.[field])))if(qid(id)&&v&&typeof v.on==='boolean')flags[field][id]={on:v.on,at:stamp(v.at),tie:validString(v.tie,100)};
 const applied={};
 for(const [id,v] of Object.entries(obj(source.applied)))if(/^[a-f0-9-]{36}$/.test(id))applied[id]=int(v);
 return {progress,flags,resumeClock:{at:stamp(source.resumeClock?.at),tie:validString(source.resumeClock?.tie,100)},applied};
}
// Build operation relative to the app's previous projected state, not the cloud aggregate.
function patch(before,after,importing=false){
 const a=clean(before),b=clean(after),attempts={},flags={wrong:{},star:{}};
 for(const [id,v] of Object.entries(b.attempts)){
  const old=a.attempts[id]||{correct:0,wrong:0};
  const correct=Math.max(0,v.correct-old.correct),wrong=Math.max(0,v.wrong-old.wrong);
  if(correct+wrong)attempts[id]={correct,wrong,last:v.last};
 }
 for(const field of ['wrong','star']){
  for(const id of b[field])if(!a[field].includes(id))flags[field][id]=true;
  for(const id of a[field])if(!b[field].includes(id))flags[field][id]=false;
 }
 const hh=new Set(a.history.map(histKey)),ee=new Set(a.examHistory.map(examKey));
 const op={attempts,flags,history:b.history.filter(x=>!hh.has(histKey(x))),exams:b.examHistory.filter(x=>!ee.has(examKey(x))),dropped:importing?b.historyDropped:0};
 if(!eq(a.resume,b.resume))op.resume=b.resume;
 return Object.keys(attempts).length||Object.keys(flags.wrong).length||Object.keys(flags.star).length||op.history.length||op.exams.length||op.dropped||Object.hasOwn(op,'resume')?op:null;
}
const newer=(a,b)=>!b||a.at>b.at||(a.at===b.at&&a.tie>b.tie);
function apply(raw,events){
 const s=newState(raw);
 // Group by actor sequence to preserve ordered local mutations. Clock timestamps decide cross-device flags.
 const ordered=[...events].sort((a,b)=>a.actor.localeCompare(b.actor)||a.seq-b.seq);
 for(const event of ordered){
  const {actor,seq,at,op}=event;
  if(!/^[a-f0-9-]{36}$/.test(actor)||!Number.isSafeInteger(seq)||seq<1||!op||seq<=(s.applied[actor]||0))continue;
  if(seq!==(s.applied[actor]||0)+1)throw Error('同步队列缺少前序记录');
  for(const [id,r] of Object.entries(obj(op.attempts)))if(qid(id)){
   const prev=s.progress.attempts[id]||{correct:0,wrong:0,last:0};
   s.progress.attempts[id]={correct:prev.correct+int(r.correct),wrong:prev.wrong+int(r.wrong),last:Math.max(prev.last,stamp(r.last))};
  }
  const t={at:stamp(at),tie:actor+':'+String(seq).padStart(12,'0')};
  for(const field of ['star','wrong'])for(const [id,on] of Object.entries(obj(op.flags?.[field])))if(qid(id)&&typeof on==='boolean'&&newer(t,s.flags[field][id])){
   s.flags[field][id]={...t,on};
  }
  if(Object.hasOwn(op,'resume')&&newer(t,s.resumeClock)){s.resumeClock=t;s.progress.resume=resume(op.resume)}
  const all=union(s.progress.history,history(op.history),histKey).sort((a,b)=>a.ts-b.ts);
  s.progress.historyDropped+=int(op.dropped)+Math.max(0,all.length-10000);
  s.progress.history=all.slice(-10000);
  s.progress.examHistory=union(s.progress.examHistory,exams(op.exams),examKey).sort((a,b)=>b.date-a.date).slice(0,30);
  s.applied[actor]=seq;
 }
 for(const field of ['wrong','star']){
  const members=new Set(s.progress[field]);
  for(const [id,v] of Object.entries(s.flags[field]))v.on?members.add(id):members.delete(id);
  s.progress[field]=[...members];
 }
 return s;
}
const api={clean,newState,patch,apply,clone};
if(typeof module==='object'&&module.exports)module.exports=api;else root.DefaCloudModel=api;
})(typeof globalThis!=='undefined'?globalThis:this);
