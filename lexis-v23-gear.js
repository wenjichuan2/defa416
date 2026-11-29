/* Lexis Spire V2.3 — original relic and potion definitions, hooks and shop.
 * AGPL-3.0; embedded in lexis-v2.html, no external runtime dependency. */
const GEAR23={
  // id: [name, description, rarity, job or null, trigger, callback]
  fogbell:['雾铃','开战：对全体敌人施加1虚弱','common',null,'start',()=>eachEnemy(()=>s.weak+=1)],
  crackseal:['裂纹印','开战：对全体敌人施加1易伤','uncommon',null,'start',()=>eachEnemy(()=>s.vuln+=1)],
  sundial:['日晷','第2回合开始：获得1能量','common',null,'turn',()=>{if(s.turn===2)s.energy++}],
  hourglass:['流沙沙漏','第3回合开始：额外抽2张牌','common',null,'turn',()=>{if(s.turn===3)draw(2)}],
  bastionring:['堡垒指环','每第4回合开始：获得6护甲','uncommon',null,'turn',()=>{if(s.turn%4===0)block(6)}],
  silksash:['丝纹腰带','每场战斗首次成功打出技能牌：获得4护甲','common',null,'card',({c})=>{if(c.type==='skill'&&gearOnce('silksash'))block(4)}],
  sparksignet:['火花印戒','每场战斗首次成功打出能力牌：获得1能量','uncommon',null,'card',({c})=>{if(c.type==='power'&&gearOnce('sparksignet'))s.energy++}],
  trinity:['三相徽','每成功打出3张牌：获得5护甲','rare',null,'card',()=>{if(gearCount('cards')%3===0)block(5)}],
  folio:['折页残卷','每成功打出5张牌：抽1张牌','uncommon',null,'card',()=>{if(gearCount('cards')%5===0)draw(1)}],
  softlanding:['护学符','每场战斗第一次答错：额外获得5护甲','common',null,'wrong',()=>{if(gearOnce('softlanding'))block(5)}],
  copperleaf:['铜叶','战斗胜利：额外获得7金币','common',null,'win',()=>{s.gold+=7}],
  huntermark:['猎手印','精英战斗胜利：恢复8生命','uncommon',null,'win',()=>{if(s.elite)heal(8)}],
  oakheart:['古橡之核','获得时：最大生命+6，并恢复6生命','rare',null,'pickup',()=>{s.max+=6;heal(6)}],
  whetstone:['锋牙','每场战斗首次成功打出攻击牌：额外造成6点直接伤害','common',null,'card',({c})=>{if(c.type==='attack'&&gearOnce('whetstone'))direct(6)}],
  w_laststand:['残旗','首回合开始：若生命不超过一半，力量+3','uncommon','warrior','turn',()=>{if(s.turn===1&&s.hp<=s.max/2)s.str+=3}],
  w_cinderchain:['炭火锁链','每成功打出3张攻击牌：全体敌人燃烧+4','rare','warrior','card',({c})=>{if(c.type==='attack'&&gearCount('attacks')%3===0)eachEnemy(()=>s.burn+=4)}],
  w_ashtray:['铁灰盏','每场战斗首次消耗卡牌：获得6护甲','common','warrior','exhaust',()=>{if(gearOnce('w_ashtray'))block(6)}],
  r_spores:['孢子瓶','每回合开始：全体敌人毒素+1','uncommon','rogue','turn',()=>eachEnemy(()=>s.venom+=1)],
  r_windloop:['风环','每成功打出3张攻击牌：抽1张牌','rare','rogue','card',({c})=>{if(c.type==='attack'&&gearCount('attacks')%3===0)draw(1)}],
  r_coatedtip:['淬毒针尖','每场战斗首次成功打出攻击牌：目标毒素+3','common','rogue','card',({c})=>{if(c.type==='attack'&&gearOnce('r_coatedtip'))s.venom+=3}],
  m_resonator:['谐振石','第2回合开始：获得5蓄能','common','mage','turn',()=>{if(s.turn===2)chargeGear(5)}],
  m_blueink:['蓝墨瓶','每成功打出技能牌：获得1蓄能','rare','mage','card',({c})=>{if(c.type==='skill')chargeGear(1)}],
  m_prism:['棱镜','每场战斗首次成功打出能力牌：获得4蓄能','uncommon','mage','card',({c})=>{if(c.type==='power'&&gearOnce('m_prism'))chargeGear(4)}],
  d_ivory:['象牙哨','首回合开始：召唤4骨兵','common','necro','turn',()=>{if(s.turn===1)summon(4)}],
  d_requiem:['安魂铃','每成功打出3张牌：获得2灵魂','rare','necro','card',()=>{if(gearCount('cards')%3===0)soulGear(2)}],
  d_souljar:['聚魂瓮','每场战斗首次消耗卡牌：获得3灵魂','uncommon','necro','exhaust',()=>{if(gearOnce('d_souljar'))soulGear(3)}],
  t_spare:['备用电容','第2回合开始：专注+1，并装入装甲模块','uncommon','tech','turn',()=>{if(s.turn===2){s.focus=Math.min(8,s.focus+1);channel('plate',1)}}],
  t_switch:['三路开关','每成功打出3张技能牌：排放最早装入的模块','rare','tech','card',({c})=>{if(c.type==='skill'&&gearCount('skills')%3===0)evoke()}],
  t_copperwire:['铜线卷','每场战斗首次成功打出攻击牌：装入电弧模块','common','tech','card',({c})=>{if(c.type==='attack'&&gearOnce('t_copperwire'))channel('coil',1)}]
};
const GEAR_RARITY={common:'普通',uncommon:'罕见',rare:'稀有'};
for(const [id,[name,desc,rarity,job]] of Object.entries(GEAR23)){relics[id]=name+'：'+desc;if(job)RELIC_JOB[id]=job;}
function gearState(){return s.gear23||(s.gear23={counts:{},once:{}})}
function gearCount(k){return gearState().counts[k]||0}
function gearOnce(k){let a=gearState().once;if(a[k])return false;a[k]=true;return true}
function chargeGear(n){s.charge=Math.min(30,(s.charge||0)+n)}
function soulGear(n){s.souls=Math.min(30,(s.souls||0)+n)}
function gearHook(trigger,context={}){if(!s)return;for(const id of (s.relic||[])){const g=GEAR23[id];if(g&&g[4]===trigger)g[5](context)}}
function gearCard(c){let a=gearState().counts;a.cards=(a.cards||0)+1;let k={attack:'attacks',skill:'skills',power:'powers'}[c.type];if(k)a[k]=(a[k]||0)+1;gearHook('card',{c})}
function gearAcquire(id){if(!id||!Object.hasOwn(relics,id)||s.relic.includes(id))return false;s.relic.push(id);if(GEAR23[id]?.[4]==='pickup')GEAR23[id][5]();return true}
function availableRelics(){return Object.keys(relics).filter(k=>!s.relic.includes(k)&&!Object.values(START_RELIC).includes(k)&&(!RELIC_JOB[k]||RELIC_JOB[k]===chosenClass()))}
function gearRarity(k){return GEAR23[k]?.[2]||'uncommon'}
function gearPick(pool){return weightedPick(pool.map(k=>({k,weight:({common:6,uncommon:3,rare:1}[gearRarity(k)])*(RELIC_JOB[k]?2:1)})))?.k}
function giveRelic(){let k=gearPick(availableRelics());if(k)gearAcquire(k);return k}
Object.assign(POTIONS,{
  blast:{name:'爆裂瓶',desc:'对全体敌人造成9点直接伤害',rarity:'uncommon',apply:()=>eachEnemy(()=>direct(9))},
  mist:{name:'迷雾药剂',desc:'全体敌人虚弱2',rarity:'common',apply:()=>eachEnemy(()=>s.weak+=2)},
  fracture:{name:'裂甲药剂',desc:'全体敌人易伤2',rarity:'uncommon',apply:()=>eachEnemy(()=>s.vuln+=2)},
  clarity:{name:'清醒药剂',desc:'清除自身全部虚弱，获得4护甲',rarity:'common',apply:()=>{s.playerWeak=0;block(4)}},
  bulwark:{name:'堡垒药剂',desc:'获得18护甲',rarity:'rare',apply:()=>block(18)},
  insight:{name:'洞察药剂',desc:'获得1能量并抽1张牌',rarity:'uncommon',apply:()=>{s.energy++;draw(1)}},
  fury:{name:'狂热药剂',desc:'本回合临时力量+4',rarity:'common',apply:()=>{s.tempstr+=4}},
  embers:{name:'余烬药剂',desc:'目标燃烧+7',rarity:'common',apply:()=>{s.burn+=7}},
  toxin:{name:'浓缩毒液',desc:'目标毒素+8',rarity:'uncommon',job:'rogue',apply:()=>{s.venom+=8}},
  mana:{name:'法力药剂',desc:'获得6蓄能',rarity:'uncommon',job:'mage',apply:()=>chargeGear(6)},
  bone:{name:'骨粉药剂',desc:'召唤10骨兵',rarity:'uncommon',job:'necro',apply:()=>summon(10)},
  soul:{name:'幽魂药剂',desc:'获得7灵魂',rarity:'rare',job:'necro',apply:()=>soulGear(7)},
  focus:{name:'校准药剂',desc:'专注+2（上限8）',rarity:'rare',job:'tech',apply:()=>{s.focus=Math.min(8,s.focus+2)}},
  circuit:{name:'双路电池',desc:'依次装入电弧与装甲模块',rarity:'uncommon',job:'tech',apply:()=>{channel('coil',1);channel('plate',1)}}
});
function potionPool(){return Object.keys(POTIONS).filter(k=>!POTIONS[k].job||POTIONS[k].job===chosenClass())}
function potionPick(pool){return weightedPick(pool.map(k=>({k,weight:{common:6,uncommon:3,rare:1}[POTIONS[k].rarity||'common']})))?.k}
function gearStock(pool,n,pick){let a=[];while(pool.length&&a.length<n){let k=pick(pool);if(!k)break;a.push(k);pool=pool.filter(x=>x!==k)}return a}
function gearShopInit(){s.relicStock23=gearStock(availableRelics(),2,gearPick);s.potionStock23=gearStock(potionPool(),3,potionPick);s.relicBought23=false}
function ensureGearShop(){if(!Array.isArray(s.relicStock23)||!Array.isArray(s.potionStock23)){gearShopInit();save()}}
function dropPotion(){let p=potionsOf();s.potionDrop=null;if(p.length<3&&(s.elite||s.floor===11||Math.random()<.40)){let k=potionPick(potionPool());if(k){p.push(k);s.potionDrop=k}}}
function potionPrice23(k){return {common:25,uncommon:35,rare:45}[POTIONS[k]?.rarity||'common']}
function relicPrice23(k){return {common:70,uncommon:100,rare:130}[gearRarity(k)]}
function buyPotion(){if(s?.phase!=='shop'||s.potionBought||potionsOf().length>=3)return;ensureGearShop();cbModal('商店 · 药水三选一',s.potionStock23.map((k,i)=>{let p=POTIONS[k];if(!p||!potionPool().includes(k))return '';let price=potionPrice23(k);return `<p><b>${esc(p.name)}</b> · ${GEAR_RARITY[p.rarity||'common']}<br>${esc(p.desc)}</p>${button('购买 · '+price+'金币',`buyPotion23(${i})`,s.gold<price)}`}).join('')||'<p>已售罄。</p>')}
function buyPotion23(i){if(s?.phase!=='shop'||s.potionBought||potionsOf().length>=3)return;ensureGearShop();let k=s.potionStock23[i],p=POTIONS[k];if(!p||!potionPool().includes(k)||s.gold<potionPrice23(k))return;s.gold-=potionPrice23(k);s.potionBought=true;potionsOf().push(k);save();render();cbModal('购买成功',`<p>${esc(p.name)} · ${esc(p.desc)}</p>`)}
function relicShop23(){if(s?.phase!=='shop'||s.relicBought23)return;ensureGearShop();let a=s.relicStock23.map((k,i)=>availableRelics().includes(k)?`<p><b>${esc(relics[k])}</b><br>${GEAR_RARITY[gearRarity(k)]}</p>${button('购买 · '+relicPrice23(k)+'金币',`buyRelic23(${i})`,s.gold<relicPrice23(k))}`:'').join('');cbModal('商店 · 遗物二选一',a||'<p>已售罄。</p>')}
function buyRelic23(i){if(s?.phase!=='shop'||s.relicBought23)return;ensureGearShop();let k=s.relicStock23[i];if(!availableRelics().includes(k)||s.gold<relicPrice23(k))return;s.gold-=relicPrice23(k);s.relicBought23=true;gearAcquire(k);save();render();cbModal('获得遗物',`<p>${esc(relics[k])}</p>`)}
function gearCatalog23(){cbModal('遗物与药水图鉴',`<p class="small">遗物 ${Object.keys(relics).length} 种 · 药水 ${Object.keys(POTIONS).length} 种 · 专属道具仅对应职业掉落</p><label>类型 <select id="gearKind23" onchange="gearFilter23()"><option value="relic">遗物</option><option value="potion">药水</option></select></label> <label>职业 <select id="gearJob23" onchange="gearFilter23()"><option value="all">全部</option><option value="neutral">通用</option>${Object.entries(CLASSES).map(([k,c])=>`<option value="${k}">${esc(c.name)}</option>`).join('')}</select></label><input id="gearSearch23" placeholder="搜索名称、效果" oninput="gearFilter23()" style="width:100%;margin:8px 0"><div id="gearResults23"></div>`);gearFilter23()}
function gearFilter23(){let kind=$('gearKind23').value,job=$('gearJob23').value,q=$('gearSearch23').value.trim().toLowerCase();let a=kind==='relic'?Object.keys(relics).map(k=>({k,text:relics[k],job:RELIC_JOB[k]||Object.keys(START_RELIC).find(j=>START_RELIC[j]===k),rarity:Object.values(START_RELIC).includes(k)?'初始':GEAR_RARITY[gearRarity(k)]})):Object.entries(POTIONS).map(([k,p])=>({k,text:p.name+'：'+p.desc,job:p.job,rarity:GEAR_RARITY[p.rarity||'common']}));a=a.filter(o=>(job==='all'||(o.job||'neutral')===job)&&o.text.toLowerCase().includes(q));$('gearResults23').innerHTML=`<p class="small">${a.length} 项</p>`+a.map(o=>`<p><b>${esc(o.text.split('：')[0])}</b> <small>${esc(CLASSES[o.job]?.name||'通用')} · ${o.rarity}</small><br>${esc(o.text.slice(o.text.indexOf('：')+1))}</p>`).join('')}
