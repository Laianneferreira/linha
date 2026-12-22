/* Linha · conexão com o Supabase, login e o "window.claude" que os apps usam para salvar */
(function(){
const CFG={url:'https://rnezsrsujdvgfgcccija.supabase.co',key:'sb_publishable_y7im4N2nJvU9xUWsuw7q8w_WYSThGfW'};
const SB=window.supabase.createClient(CFG.url,CFG.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'linha-auth'}});
window.SB=SB;
window.ME=null;

/* ---------- banco: o mesmo formato que os apps já usavam (doc/collection/get/set/onSnapshot) ---------- */
function snap(row){const d=row?row.data:null;return{exists:!!row,data:()=>d,metadata:{fromCache:false},id:null}}
function Doc(path){
  return{
    path,
    collection(name){return{doc:id=>Doc(path+'/'+name+'/'+id)}},
    async get(){const{data,error}=await SB.from('docs').select('data').eq('path',path).maybeSingle();if(error)throw error;return snap(data)},
    async set(obj){const{error}=await SB.from('docs').upsert({path,owner:ME.id,data:obj,updated_at:new Date().toISOString()},{onConflict:'path'});if(error)throw error;if(/\/linha$/.test(path))mirrorPend(obj)},
    onSnapshot(cb,err){let alive=true,last='';
      const pull=async()=>{try{const s=await this.get();const k=JSON.stringify(s.data());if(!alive||k===last)return;last=k;cb(s)}catch(e){err&&err(e)}};
      pull();
      const ch=SB.channel('doc:'+path+':'+Math.random().toString(36).slice(2)).on('postgres_changes',{event:'*',schema:'public',table:'docs',filter:'path=eq.'+path},()=>pull()).subscribe();
      const iv=setInterval(()=>{if(document.visibilityState==='visible')pull()},60000);
      return()=>{alive=false;clearInterval(iv);try{SB.removeChannel(ch)}catch(e){}}}
  }}
/* ---------- pendências da Laianne que o Romeu vê (só leitura) ---------- */
let lastPend='';let pendT=0;
function mirrorPend(obj){if(!ME||!ME.isOwner)return;clearTimeout(pendT);pendT=setTimeout(async()=>{try{
  const S=typeof obj.json==='string'?JSON.parse(obj.json):(obj.json||obj);
  const tasks=(Array.isArray(S.tasks)?S.tasks:[]).filter(t=>t&&!t.done).map(t=>({id:t.id,t:t.t,due:t.due||'',time:t.time||'',pri:t.pri||'',cat:t.cat||'',sub:(t.sub||[]).filter(x=>x&&!x.done).map(x=>x.t||x.n||'').filter(Boolean).slice(0,8)}));
  const mae=(Array.isArray(S.mae)?S.mae:[]).filter(x=>x&&!x.done).map(x=>({id:x.id,t:x.t,n:x.n||'',tp:x.tp||''}));
  const data={tasks,mae};const k=JSON.stringify(data);if(k===lastPend)return;lastPend=k;
  await SB.from('shared_lists').upsert({id:'pendencias',data,updated_at:new Date().toISOString()},{onConflict:'id'})}catch(e){}},1500)}
window.mirrorNow=async()=>{try{const s=await Doc('data/users/'+ME.id+'/linha').get();if(s.exists)mirrorPend(s.data())}catch(e){}};

/* ---------- notificações no celular ---------- */
const b64u=s=>{const p='='.repeat((4-s.length%4)%4);const r=atob((s+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from([...r].map(c=>c.charCodeAt(0)))};
window.pushInfo=function(){const ok='serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
  const iOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const inst=window.navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
  return{ok,iOS,inst,needInstall:iOS&&!inst,perm:ok?Notification.permission:'unsupported'}};
async function subscribe(ask){const info=pushInfo();if(!info.ok||info.needInstall)return{ok:false,why:info.needInstall?'install':'unsupported'};
  let perm=Notification.permission;if(perm==='default'&&ask)perm=await Notification.requestPermission();
  if(perm!=='granted')return{ok:false,why:perm};
  const reg=await navigator.serviceWorker.ready;let sub=await reg.pushManager.getSubscription();
  if(!sub){const{data,error}=await SB.functions.invoke('notify',{body:{action:'key'}});if(error||!data||!data.key)return{ok:false,why:'server'};
    sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(data.key)})}
  const j=sub.toJSON();const{error}=await SB.from('push_subs').upsert({endpoint:j.endpoint,user_id:ME.id,p256dh:j.keys.p256dh,auth:j.keys.auth,ua:navigator.userAgent.slice(0,200)},{onConflict:'endpoint'});
  return error?{ok:false,why:'save'}:{ok:true}}
window.enablePush=async()=>{try{const r=await subscribe(true);if(r.ok)SB.functions.invoke('notify',{body:{action:'test'}});return r}catch(e){return{ok:false,why:'error'}}};
window.notifyOthers=(action,id)=>{try{SB.functions.invoke('notify',{body:{action,id}})}catch(e){}};
window.pushTest=()=>SB.functions.invoke('notify',{body:{action:'test'}});

const DB={doc:Doc,collection:p=>({doc:id=>Doc(p+'/'+id)})};

const DL={async save({filename,data}){const u=URL.createObjectURL(data instanceof Blob?data:new Blob([data]));const a=document.createElement('a');a.href=u;a.download=filename||'arquivo';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}};

window.claude={async use(cap){
  if(!ME)return null;
  if(cap==='user')return{id:async()=>ME.id,name:async()=>ME.name};
  if(cap==='db')return ME.isOwner?DB:null;
  if(cap==='downloads')return DL;
  return null; /* IA, ditado e voz: ainda não ligados fora do Claude */
}};

/* ---------- login ---------- */
const $=id=>document.getElementById(id);
function gate(show,msg){$('gate').hidden=!show;if(msg!==undefined)$('gmsg').textContent=msg}
let mode='in';
function setMode(m){mode=m;$('gtitle').textContent=m==='in'?'Entrar':'Criar conta';$('gbtn').textContent=m==='in'?'Entrar':'Criar conta';$('gswap').textContent=m==='in'?'Ainda não tenho conta':'Já tenho conta';$('gpass').autocomplete=m==='in'?'current-password':'new-password';$('gmsg').textContent=''}
$('gswap').onclick=()=>setMode(mode==='in'?'up':'in');
$('gform').onsubmit=async e=>{e.preventDefault();const email=$('gemail').value.trim(),password=$('gpass').value;if(!email||password.length<6){$('gmsg').textContent='Coloque o e-mail e uma senha de 6 letras ou mais.';return}
  $('gbtn').disabled=true;$('gmsg').textContent='Um instante…';
  try{
    if(mode==='up'){const{data,error}=await SB.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}});if(error)throw error;
      if(!data.session){$('gmsg').textContent='Pronto! Abra o e-mail que o Supabase mandou e toque no link para confirmar. Depois volte aqui e entre.';setMode('in');return}}
    else{const{error}=await SB.auth.signInWithPassword({email,password});if(error)throw error}
  }catch(err){const m=String(err&&err.message||err);$('gmsg').textContent=/Invalid login/i.test(m)?'E-mail ou senha não conferem.':/confirm/i.test(m)?'Falta confirmar o e-mail: toque no link que chegou na sua caixa de entrada.':/registered/i.test(m)?'Esse e-mail já tem conta. Toque em "Já tenho conta".':'Não deu: '+m}
  finally{$('gbtn').disabled=false}};

async function whoAmI(user){
  const email=(user.email||'').toLowerCase();
  let isOwner=false;
  try{const{data}=await SB.rpc('claim_owner');isOwner=!!data}catch(e){}
  let name=isOwner?'Laianne':'';
  if(!isOwner){const{data}=await SB.from('chat_members').select('name,email,user_id').ilike('email',email).maybeSingle();
    if(!data)return{id:user.id,email,name:'',isOwner:false,isMember:false};
    name=data.name;if(!data.user_id){try{await SB.from('chat_members').update({user_id:user.id}).ilike('email',email)}catch(e){}}}
  return{id:user.id,email,name,isOwner,isMember:true}}

let started=false;
async function onSession(session){
  if(!session){ME=null;gate(true);return}
  const me=await whoAmI(session.user);ME=me;
  if(!me.isMember){gate(true,'Esta conta ('+me.email+') ainda não foi convidada para o app. Peça para a Laianne te convidar e entre de novo.');await SB.auth.signOut();return}
  gate(false);if(!started){started=true;window.startApps(me);setTimeout(()=>{try{if(pushInfo().perm==='granted')subscribe(false)}catch(e){}if(me.isOwner)window.mirrorNow()},3000)}}
SB.auth.onAuthStateChange((ev,session)=>{if(ev==='SIGNED_OUT'){location.reload();return}if(ev==='SIGNED_IN'||ev==='INITIAL_SESSION')onSession(session)});
window.signOut=()=>SB.auth.signOut();
})();
