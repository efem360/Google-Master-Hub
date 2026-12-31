// SPDX-License-Identifier: GPL-3.0-only
'use strict';
const api=globalThis.browser||globalThis.chrome;
const PREF='gmh.preferences';
const PREFIX='gmh.tab.';
const MAX_STATE=1_000_000;
const PREF_KEY=/^goai_ui_(?:language|pack_[A-Za-z0-9-]{2,16})$/;
function allowedSender(sender){
  try{
    const u=new URL(sender.url);
    return sender.id===api.runtime.id && Number.isInteger(sender.tab?.id) && sender.frameId===0 &&
      u.protocol==='https:' && ['www.google.com','www.google.com.tr'].includes(u.hostname) &&
      !u.port && !/^\/(recaptcha|sorry)(?:\/|$)/.test(u.pathname);
  }catch{return false;}
}
function allowedRemote(raw){
  try{
    const u=new URL(raw);
    if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash)return false;
    if(u.hostname==='www.piyasadoviz.com'&&u.pathname==='/eklenti/veri.json'&&!u.search)return true;
    if(u.hostname==='ipwho.is'&&u.pathname==='/'&&!u.search)return true;
    if(['api.ipify.org','api64.ipify.org'].includes(u.hostname)&&u.pathname==='/'&&u.search==='?format=json')return true;
    if(u.hostname!=='translate.googleapis.com'||u.pathname!=='/translate_a/single')return false;
    const p=u.searchParams;
    if([...p.keys()].length!==5||['client','sl','tl','dt','q'].some(k=>p.getAll(k).length!==1))return false;
    return p.get('client')==='gtx'&&p.get('dt')==='t'&&/^[A-Za-z0-9-]{2,16}$/.test(p.get('sl'))&&/^[A-Za-z0-9-]{2,16}$/.test(p.get('tl'))&&p.get('q').length<=16000;
  }catch{return false;}
}
let prefQueue=Promise.resolve();
async function handle(message,sender){
  if(!allowedSender(sender))return {ok:false,error:'sender-denied'};
  const key=PREFIX+sender.tab.id;
  switch(message?.type){
    case 'GMH_INIT': {
      const prefs=(await api.storage.local.get(PREF))[PREF]||{};
      const state=(await api.storage.session.get(key))[key]||{};
      return {ok:true,preferences:prefs,state};
    }
    case 'GMH_PREF':
      if(!PREF_KEY.test(message.key)||typeof message.value!=='string'||message.value.length>MAX_STATE)return {ok:false,error:'invalid-preference'};
      await (prefQueue=prefQueue.catch(()=>{}).then(async()=>{
        const prefs=(await api.storage.local.get(PREF))[PREF]||{};
        prefs[message.key]=message.value;
        await api.storage.local.set({[PREF]:prefs});
      }));
      return {ok:true};
    case 'GMH_STATE':
      if(!message.state||typeof message.state!=='object'||Array.isArray(message.state)||JSON.stringify(message.state).length>MAX_STATE)return {ok:false,error:'invalid-state'};
      await api.storage.session.set({[key]:message.state});
      return {ok:true};
    case 'GMH_REMOTE':{
      if(!allowedRemote(message.url))return {ok:false,error:'endpoint-denied'};
      // Firefox 140+ built-in optional consent gate, in addition to the panel's
      // per-action confirmation. Chrome has no Firefox data collection API.
      if(globalThis.browser && api.runtime.getBrowserInfo){
        const host=new URL(message.url).hostname;
        const data=host==='translate.googleapis.com'?'websiteContent':
          ['api.ipify.org','api64.ipify.org','ipwho.is'].includes(host)?'locationInfo':null;
        if(data && !(await api.permissions.contains({data_collection:[data]}))){
          return {ok:false,error:'Enable optional permission in Google Master Hub extension settings'};
        }
      }
      const controller=new AbortController();
      const t=setTimeout(()=>controller.abort(),Math.min(30000,Math.max(1000,Number(message.timeout)||15000)));
      try{
        const res=await fetch(message.url,{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal,headers:{Accept:'application/json'}});
        const responseText=await res.text();
        if(responseText.length>2_000_000)return {ok:false,error:'response-size'};
        return {ok:true,response:{status:res.status,responseText}};
      }catch(e){return {ok:false,error:controller.signal.aborted?'timeout':'network-error'};}
      finally{clearTimeout(t);}
    }
    default:return {ok:false,error:'unknown-message'};
  }
}
api.runtime.onMessage.addListener((message,sender,reply)=>{
  handle(message,sender).then(reply).catch(()=>reply({ok:false,error:'internal-error'}));
  return true;
});
api.tabs.onRemoved.addListener(tabId=>{api.storage.session.remove(PREFIX+tabId).catch(()=>{});});
api.action.onClicked.addListener(tab=>{
  if(Number.isInteger(tab.id))api.tabs.sendMessage(tab.id,{type:'GMH_TOGGLE'}).catch(()=>{});
});
