(()=> {
'use strict';
const M=window.DefaCloudModel,CFG=window.DefaCloudConfig||{};
const apiBase=String(CFG.url||'').replace(/\/$/,'');
const publicKey=String(CFG.publishableKey||'');
const enabled=/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(apiBase)&&!!publicKey;
if(!M||!enabled)return; // Existing local site remains untouched until its cloud project is configured.
const P='defa416_cloud_v1:', authKey=P+'auth', cacheKey=id=>P+'cache:'+id, prefix=id=>P+'queue:'+id+':';
const uuid=()=>crypto.randomUUID();
let actor=uuid();
let seq=0,auth=null,serverState=M.newState({}),baseline=M.clean(db),guest=M.clean(db),isRemember=false,busy=false,ready=false;
let stateText='未登录',dialog=null,statusEl=null,button=null,clock=0,timer=null,syncing=null,authEpoch=0;
let memoryQueues={};
const read=(key,storage=localStorage)=>{try{return JSON.parse(storage.getItem(key)||'null')}catch(e){return null}};
function write(key,value,storage=localStorage){
 try{storage.setItem(key,JSON.stringify(value));return true}
 catch(e){return false}
}
function remove(key,storage=localStorage){try{storage.removeItem(key)}catch(e){}}
function setStatus(text){stateText=text;if(statusEl)statusEl.textContent=text;if(button){button.classList.toggle('configured',!!auth);button.title=text;button.setAttribute('aria-label','学习同步，'+text)}}
function persistAuth(){
 const keep={access_token:auth.access_token,refresh_token:auth.refresh_token,expires_at:auth.expires_at,user:{id:auth.user.id,email:auth.user.email}};
 write(authKey,keep,sessionStorage);
 if(isRemember)write(authKey,keep);else remove(authKey)
}
function forgetAuth(){remove(authKey,sessionStorage);remove(authKey)}
function getQueues(id){
 const all={};
 try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith(prefix(id))){const a=read(k);if(Array.isArray(a))all[k]=a}}}catch(e){}
 for(const [k,v] of Object.entries(memoryQueues))if(k.startsWith(prefix(id)))all[k]=v;
 return all
}
function allEvents(id){return Object.values(getQueues(id)).flat()}
function queue(id,op,migrationActor=null){
 const a=migrationActor||actor;
 const k=prefix(id)+a;
 const arr=memoryQueues[k]||read(k)||[];
 // A migration gets a single deterministic actor, so retry is idempotent.
 if(migrationActor&&arr.length)return true;
 const at=Math.max(Date.now(),clock+1);clock=at;
 arr.push({actor:a,seq:migrationActor?1:++seq,at,op});
 memoryQueues[k]=arr;
 return write(k,arr)
}
function prune(id,s){
 for(const [k,arr] of Object.entries(getQueues(id))){
  const left=arr.filter(e=>e.seq>(s.applied[e.actor]||0));
  if(left.length){memoryQueues[k]=left;write(k,left)}
  else{delete memoryQueues[k];remove(k)}
 }
}
function updateProjection(refresh=true){
 if(!auth)return;
 db=M.apply(serverState,allEvents(auth.user.id)).progress;
 baseline=M.clean(db);
 if(refresh&&view==='home')renderHome();
}
const prevSave=save;
save=function(){
 if(!auth){prevSave();guest=M.clean(db);return}
 const now=M.clean(db),op=M.patch(baseline,now);
 if(!op)return;
 baseline=now;
 if(!queue(auth.user.id,op))setStatus('本机储存不足：请保持页面打开并立即同步');
 else setStatus('本机已保存 · 待同步');
 schedule(900);
};
async function request(path,options={}){
 const ac=new AbortController(),timeout=setTimeout(()=>ac.abort(),16000);
 try{
  const headers={apikey:publicKey,Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{}),...(options.token?{Authorization:'Bearer '+options.token}:{}),...options.headers};
  const r=await fetch(apiBase+path,{method:options.method||'GET',headers,body:options.body?JSON.stringify(options.body):undefined,signal:ac.signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
  const data=await r.json().catch(()=>null);
  if(!r.ok){const e=Error(data?.msg||data?.message||data?.error_description||'请求失败');e.status=r.status;e.code=data?.code;throw e}
  return data;
 }finally{clearTimeout(timeout)}
}
function normalizeAuth(data){
 if(!data?.access_token||!data?.refresh_token||!data?.user?.id)throw Error('没有收到有效登录信息');
 return {...data,expires_at:Number(data.expires_at)||Math.floor(Date.now()/1000)+Number(data.expires_in||3600)};
}
async function accessToken(){
 if(!auth)throw Error('请先登录');
 if(auth.expires_at>Math.floor(Date.now()/1000)+60)return auth.access_token;
 const old=auth;
 const x=normalizeAuth(await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:old.refresh_token}}));
 if(auth!==old)throw Error('账户已切换');
 auth=x;persistAuth();return x.access_token
}
const table='/rest/v1/defa416_progress';
const rowpath=id=>table+'?user_id=eq.'+encodeURIComponent(id);
let retryTimer=null;
function schedule(ms){
 if(!auth||!ready)return;
 clearTimeout(timer);
 timer=setTimeout(()=>sync(),ms)
}
async function sync(){
 if(!auth||!ready)return;
 if(syncing)return syncing;
 const epoch=authEpoch,id=auth.user.id;
 syncing=(async()=>{
  setStatus('正在同步…');
  try{
   const token=await accessToken();
   for(let n=0;n<6;n++){
    const rows=await request(rowpath(id)+'&select=revision,state',{token});
    if(authEpoch!==epoch)return;
    const remote=rows?.[0],old=M.newState(remote?.state);
    const pending=allEvents(id).filter(e=>e.seq>(old.applied[e.actor]||0));
    if(!pending.length){
     serverState=old;write(cacheKey(id),old);prune(id,old);updateProjection();setStatus('已同步');
     return
    }
    const next=M.apply(old,pending);
    let returned;
    try{
     const body={state:next,updated_at:new Date().toISOString(),revision:(remote?Number(remote.revision):0)+1};
     returned=remote?await request(rowpath(id)+'&revision=eq.'+encodeURIComponent(remote.revision),{token,method:'PATCH',headers:{Prefer:'return=representation'},body}):
      await request(table,{token,method:'POST',headers:{Prefer:'return=representation'},body:{...body,user_id:id}});
    }catch(e){if(e.status===409)continue;throw e}
    if(authEpoch!==epoch)return;
    if(!Array.isArray(returned)||!returned.length)continue;
    serverState=M.newState(returned[0].state);
    // Save the acknowledged snapshot before clearing outbox records.
    const cached=write(cacheKey(id),serverState);
    if(cached)prune(id,serverState);
    updateProjection();
    if(allEvents(id).some(e=>e.seq>(serverState.applied[e.actor]||0)))schedule(80);
    else setStatus('已同步 · '+new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}));
    return
   }
   throw Error('其他设备正在更新，请稍后重试')
  }catch(e){
   if(authEpoch!==epoch)return;
   if(e.status===401||e.status===403){setStatus('登录可能已过期 · 请重新登录，待同步记录仍在本机');}
   else{setStatus('同步未完成 · 本机记录保留，将自动重试');clearTimeout(retryTimer);retryTimer=setTimeout(()=>sync(),30000)}
  }
 })().finally(()=>{syncing=null;updateDialog()});
 return syncing
}
function hasGuest(){return Object.keys(guest.attempts).length||guest.history.length||guest.star.length||guest.wrong.length||guest.resume||guest.examHistory.length}
function importGuest(){
 if(!auth||!hasGuest())return false;
 const key=P+'import:'+auth.user.id;
 let mark=read(key);
 if(mark?.done)return false;
 if(!mark?.actor){mark={actor:uuid(),done:false};if(!write(key,mark)){setStatus('浏览器存储不可用，暂不导入旧记录');return false}}
 // The actor stays stable across retries; the full legacy data remains in the guest store.
 const op=M.patch({},guest,true);
 if(op){if(!queue(auth.user.id,op,mark.actor))return false;write(key,{actor:mark.actor,done:true});updateProjection();schedule(0)}
 return !!op
}
async function enter(data,remember,merge,restoring=false){
 const a=normalizeAuth(data);
 if(auth&&auth.user.id!==a.user.id)throw Error('请先退出当前账户');
 authEpoch++;
 if(!auth)guest=M.clean(db);
 auth=a;actor=uuid();seq=0;isRemember=remember;persistAuth();
 serverState=M.newState(read(cacheKey(auth.user.id)));ready=true;
 updateProjection(false);goHome();
 if(merge)importGuest();
 setStatus(restoring?'正在恢复学习记录…':'已登录 · 正在合并学习记录');
 updateDialog();
 await sync()
}
async function logout(){
 if(!auth)return;
 if(syncing)await syncing;
 const pending=allEvents(auth.user.id).some(e=>e.seq>(serverState.applied[e.actor]||0));
 if(pending&&!confirm('还有未同步记录，会保留在当前设备，之后登录同一账号再同步。现在退出吗？'))return;
 const old=auth;
 authEpoch++;auth=null;ready=false;clearTimeout(timer);clearTimeout(retryTimer);forgetAuth();
 db=M.clean(guest);baseline=M.clean(db);goHome();setStatus('未登录 · 本机练习');updateDialog();
 try{await request('/auth/v1/logout?scope=local',{method:'POST',token:old.access_token})}catch(e){}
}
function updateDialog(){
 if(!dialog)return;
 const logged=!!auth;
 dialog.querySelector('[data-cloud-login]').hidden=logged;
 dialog.querySelector('[data-cloud-account]').hidden=!logged;
 dialog.querySelector('[data-cloud-email-display]').textContent=logged?(auth.user.email||'已登录账户'):'';
 const merge=dialog.querySelector('[data-cloud-import]');
 merge.hidden=!logged||!hasGuest()||!!read(P+'import:'+(auth?.user.id||''))?.done;
}
function showMessage(message,bad=false){
 if(!dialog)return;
 const el=dialog.querySelector('[data-cloud-message]');el.textContent=message;el.className='v2-status'+(bad?' error':'')
}
async function submit(type){
 if(busy)return;
 const email=dialog.querySelector('#cloud-email').value.trim(),password=dialog.querySelector('#cloud-password').value;
 if(!email||password.length<8){showMessage('请输入有效邮箱和至少 8 位密码。',true);return}
 busy=true;dialog.querySelectorAll('[data-auth-action]').forEach(x=>x.disabled=true);
 showMessage(type==='signup'?'正在注册…':'正在登录…');
 try{
  const data=await request(type==='signup'?'/auth/v1/signup':'/auth/v1/token?grant_type=password',{
   method:'POST',body:{email,password}
  });
  if(!data?.access_token){showMessage('请打开邮箱完成确认，再返回这里登录。');return}
  const remember=dialog.querySelector('#cloud-remember').checked,merge=dialog.querySelector('#cloud-import-check').checked;
  await enter(data,remember,merge);
  showMessage('');
 }catch(e){
  showMessage(e.status===400?'邮箱、密码或验证状态不正确。请确认邮件后重试。':e.status===429?'操作过于频繁，请稍后重试。':'暂时无法连接账号服务，请检查网络后重试。',true)
 }finally{busy=false;dialog.querySelector('#cloud-password').value='';dialog.querySelectorAll('[data-auth-action]').forEach(x=>x.disabled=false)}
}
function open(){
 if(!dialog){
  dialog=document.createElement('dialog');dialog.className='v2-dialog';dialog.setAttribute('aria-labelledby','cloud-title');
  dialog.innerHTML='<div class="v2-dhead"><strong id="cloud-title">学习记录同步</strong><button class="btn sm" type="button" data-cloud-close>关闭 ×</button></div><div class="v2-dbody"><div class="v4-config-state" data-cloud-status role="status"></div><section data-cloud-login><p>手机和 iPad 登录同一邮箱账号，即可合并并同步学习记录。无需使用 GitHub 或 ChatGPT 账号。</p><form data-cloud-form><div class="v2-field"><label for="cloud-email">邮箱</label><input class="v2-input" id="cloud-email" type="email" autocomplete="email" required></div><div class="v2-field"><label for="cloud-password">密码（至少 8 位）</label><input class="v2-input" id="cloud-password" type="password" autocomplete="current-password" minlength="8" required></div><label class="v4-remember"><input id="cloud-remember" type="checkbox"><span>在这台私人设备保持登录</span></label><label class="v4-remember"><input id="cloud-import-check" type="checkbox"><span>将本机已有学习记录合并至此账号</span></label><div class="v4-settings-actions"><button class="btn primary" type="submit" data-auth-action>登录</button><button class="btn" type="button" data-cloud-signup data-auth-action>注册账号</button></div></form></section><section data-cloud-account hidden><p><b>当前账号：</b><span data-cloud-email-display></span></p><p>作答、收藏、错题和继续练习进度会自动同步。另一设备打开网页或返回前台时会拉取最新数据。</p><div class="v4-settings-actions"><button class="btn primary" type="button" data-cloud-manual>立即同步</button><button class="btn" type="button" data-cloud-logout>退出登录</button></div><button class="btn" type="button" data-cloud-import hidden>合并本机旧记录</button></section><div class="v2-status" data-cloud-message role="status"></div><p class="mini">只有学习数据会进入云端，DeepSeek API Key 和 AI 对话不参与同步。未登录的记录仍留在当前浏览器。账号由邮箱验证。</p></div>';
  document.body.appendChild(dialog);
  dialog.querySelector('[data-cloud-close]').onclick=()=>dialog.close();
  dialog.querySelector('[data-cloud-form]').onsubmit=e=>{e.preventDefault();submit('login')};
  dialog.querySelector('[data-cloud-signup]').onclick=()=>submit('signup');
  dialog.querySelector('[data-cloud-manual]').onclick=()=>sync();
  dialog.querySelector('[data-cloud-logout]').onclick=()=>logout();
  dialog.querySelector('[data-cloud-import]').onclick=()=>{if(confirm('确认将这台设备原有的访客记录合并至当前账户？')){importGuest();updateDialog()}};
  statusEl=dialog.querySelector('[data-cloud-status]');
 }
 dialog.querySelector('#cloud-import-check').checked=!!hasGuest()&&!auth;
 dialog.querySelector('#cloud-remember').checked=isRemember;
 setStatus(stateText);updateDialog();showMessage('');
 if(!dialog.open)dialog.showModal()
}
const renderBase=renderHome;
renderHome=function(){
 renderBase();
 const note=app.querySelector('.source-note');
 if(note)note.textContent=note.textContent.replace('成绩只保存在当前浏览器设备中；换设备或清除网站数据可能丢失。','未登录的成绩保存在本机；登录学习同步账号后可跨设备同步。');
};
button=document.createElement('button');button.type='button';button.className='topbtn v4-global-button';button.textContent='同步';button.onclick=open;
document.querySelector('.v4-head-actions').prepend(button);
setStatus(stateText);renderHome();
window.addEventListener('online',()=>{if(auth)schedule(100)});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&auth)schedule(100)});
setInterval(()=>{if(auth&&!document.hidden&&navigator.onLine)schedule(0)},30000);
const saved=read(authKey,sessionStorage)||read(authKey);
if(saved){
 isRemember=!!read(authKey);
 enter(saved,isRemember,false,true).catch(()=>{setStatus('登录已过期，请重新登录');forgetAuth()})
}
})();
