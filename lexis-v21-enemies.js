/* Lexis Spire 2.1: original enemy planner and resolution adapter.
 * AGPL-3.0. Inspired by the intent model in Slay the Web src/game/monster.js.
 * No upstream enemy data or artwork used. This source is embedded in lexis-v2.html.
 */
const EnemyEngine = (()=>{
  const bossIds=new Set([7,8,9,12,16,20,24]);
  const profiles={
    0:[['攻',6],['盾',5],['攻',9]],1:[['连',4,2],['攻',12],['攻',8]],2:[['盾',8],['攻',12],['连',4,2]],3:[['攻',7],['盾',10],['诅',1]],4:[['攻',12],['强',2],['诅',2]],5:[['盾',12],['攻',16],['连',7,2]],6:[['攻',15],['盾',15],['强',3],['连',7,2]],7:[['攻',16],['盾',18],['强',3],['连',8,2]],8:[['攻',13],['盾',12],['攻',22]],9:[['攻',14],['镜',0],['攻',20]],10:[['盾',9],['攻',13],['强',1]],11:[['攻',10],['盾',14],['连',7,2]],12:[['盾',14],['强',2],['攻',20]],13:[['攻',12],['诅',2],['连',7,2]],14:[['连',7,2],['强',2],['攻',18]],15:[['盾',17],['攻',22],['强',2]],16:[['盾',22],['攻',20],['强',3],['连',10,2]],17:[['诅',2],['攻',18],['吸',12]],18:[['连',7,2],['诅',2],['攻',22]],19:[['盾',20],['强',3],['连',11,2]],20:[['诅',2],['攻',25],['吸',18],['强',3]],21:[['攻',21],['盾',18],['诅',2]],22:[['攻',23],['镜',0],['强',2]],23:[['盾',25],['攻',27],['连',12,2]],24:[['攻',25],['诅',2],['盾',25],['吸',30]]
  };
  Object.assign(profiles,{"25":[["盾",9],["连",4,2],["攻",9]],"26":[["连",5,2],["攻",13],["强",1]],"27":[["诅",1],["攻",10],["盾",7]],"28":[["攻",15],["盾",11],["连",6,2]],"29":[["连",6,3],["诅",1],["攻",17]],"30":[["吸",11],["诅",2],["攻",15]],"31":[["盾",15],["攻",18],["连",7,2]],"32":[["强",2],["连",9,2],["攻",22]],"33":[["连",8,2],["诅",2],["攻",22]],"34":[["盾",15],["连",6,3],["攻",18]],"35":[["镜",0],["攻",21],["强",2]],"36":[["盾",24],["连",10,2],["攻",25]],"37":[["连",9,2],["攻",24],["诅",2]],"38":[["吸",18],["盾",16],["攻",25]],"39":[["诅",2],["连",8,3],["攻",27]],"40":[["盾",27],["连",11,2],["强",3],["攻",30]]});
  const phaseMoves={7:[['连',10,3],['攻',28],['强',3]],8:[['连',8,2],['攻',25],['盾',10]],9:[['镜',0],['连',8,2],['攻',24]],12:[['连',8,2],['强',2],['攻',23]],16:[['连',12,2],['盾',18],['攻',29]],20:[['连',10,2],['吸',22],['攻',30]],24:[['连',12,3],['诅',2],['吸',32]]};
  const summonIds={8:0,12:10,16:13,20:17,24:22};
  const isAttack=k=>['攻','吸','连'].includes(k);
  function roll(e){let x=(e.aiSeed>>>0)||0x9e3779b9;x^=x<<13;x^=x>>>17;x^=x<<5;e.aiSeed=x>>>0;return e.aiSeed/4294967296;}
  function plan(e,run,scale,foeCount){
    if(e.aiPlan&&e.aiPlan.turn===run.turn)return e.aiPlan;
    if(!e.aiSeed)e.aiSeed=(Math.random()*4294967295)>>>0||1;
    const id=e.enemy, boss=bossIds.has(id), enraged=boss&&e.ehp<=e.emax*.5;
    let a=profiles[id]||[['攻',10]], move;
    if(enraged&&!e.aiPhase){e.aiPhase=1;move=['变',id===8?0:2];}
    else if(boss&&id in summonIds&&!e.aiSummoned&&foeCount<2&&run.turn>=3&&e.ehp<=e.emax*.75){move=['召',summonIds[id]];}
    else if(run.turn>=10){move=['攻',Math.max(14,...a.filter(x=>isAttack(x[0])).map(x=>x[1]))+2*(run.turn-9)];}
    else{
      if(e.aiPhase)a=phaseMoves[id]||a;
      // At the start of the fight keep a predictable opening; later choose
      // seeded intents with no repeated defensive move or consecutive heavy combo.
      let options=a.filter(x=>!(x[0]===e.aiLast&&['盾','强','镜','诅','连'].includes(x[0])));
      if(!options.length)options=a;
      move=run.turn===1?a[0]:options[Math.floor(roll(e)*options.length)];
    }
    let [kind,n,hits=1]=move;if(isAttack(kind))n=Math.max(1,Math.round(n*scale));
    return e.aiPlan={turn:run.turn,kind,n,hits};
  }
  function attackValue(e,p){return Math.max(0,Math.floor((p.n+(e.ePower||0))*(e.weak>0?.75:1)))}
  function label(e,p){if(isAttack(p.kind))return (p.kind==='吸'?'汲血 ':p.kind==='连'?'连击 ':'⚔ 攻击 ')+attackValue(e,p)+(p.hits>1?'×'+p.hits:'');return ({盾:'⛨ 格挡 '+p.n,强:'力量 +'+p.n,诅:'施加虚弱 '+p.n,镜:'镜面反制',变:'第二阶段',召:'召唤援军',分裂:'分裂准备'})[p.kind]||'特殊行动';}
  // Per-hit block/minion absorption; shared player defense is consumed once.
  function absorb(run,raw){let b=Math.min(Math.max(0,run.block),raw);run.block-=b;let d=raw-b;let m=Math.min(Math.max(0,run.minions||0),d);run.minions=(run.minions||0)-m;return d-m;}
  return {plan,label,attackValue,absorb,isAttack};
})();
