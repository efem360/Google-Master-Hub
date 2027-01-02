// SPDX-License-Identifier: GPL-3.0-only
const GMH=(()=>{
  'use strict';
  const api=globalThis.browser||globalThis.chrome;
  const prefs={};
  // Match the background message limit. Discard oldest history before a
  // valid translation history can prevent all later tab state saves.
  const MAX_STATE=1_000_000;
  let chain=Promise.resolve();
  const send=(type,payload={})=>api.runtime.sendMessage({type,...payload});
  function allowedPage(raw){
    try {const u=new URL(raw);return u.protocol==='https:'&&['www.google.com','www.google.com.tr'].includes(u.hostname)&&!/^\/(recaptcha|sorry)(?:\/|$)/.test(u.pathname);}
    catch{return false;}
  }
  async function initialize(){
    try {const data=await send('GMH_INIT'); if(!data?.ok)return null; Object.assign(prefs,data.preferences);return data;}
    catch{return null;}
  }
  function enqueue(type,payload){
    chain=chain.catch(()=>{}).then(()=>send(type,payload)).catch(()=>{});
    return chain;
  }
  function getPreference(key,fallback){return Object.hasOwn(prefs,key)?prefs[key]:fallback;}
  function setPreference(key,value){
    // The UI language must reflect acknowledged storage, not an optimistic cache.
    const operation=chain.catch(()=>{}).then(async()=>{
      const reply=await send('GMH_PREF',{key,value});
      if(!reply?.ok)throw new Error(reply?.error||'Preference save failed');
      prefs[key]=value;
      return reply;
    });
    chain=operation.catch(()=>{}); // A failed write must not poison later saves.
    return operation;
  }
  function saveState(state){
    const snapshot=JSON.parse(JSON.stringify(state));
    if(Array.isArray(snapshot.history)&&JSON.stringify(snapshot).length>MAX_STATE){
      const history=snapshot.history;
      snapshot.history=[];
      let size=JSON.stringify(snapshot).length;
      if(size<=MAX_STATE){
        for(const entry of history){
          const entrySize=JSON.stringify(entry).length+(snapshot.history.length?1:0);
          if(size+entrySize>MAX_STATE)break;
          snapshot.history.push(entry);
          size+=entrySize;
        }
        // Keep the visible history and the reloadable history consistent.
        state.history=state.history.slice(0,snapshot.history.length);
      }else{
        snapshot.history=history;
      }
    }
    return enqueue('GMH_STATE',{state:snapshot});
  }
  async function remote(url,timeout){
    const reply=await send('GMH_REMOTE',{url,timeout});
    if(!reply?.ok)throw new Error(reply?.error||'Network unavailable');
    return reply.response;
  }
  function request(options){
    if(options.method!=='GET'||options.anonymous!==true){
      options.onerror?.(new Error('Unsupported request'));return;
    }
    remote(options.url,options.timeout).then(options.onload).catch(err=>{
      if(err.message==='timeout')options.ontimeout?.();
      else options.onerror?.(err);
    });
  }
  function onToggle(fn){
    api.runtime.onMessage.addListener((message,sender)=>{
      if(message?.type==='GMH_TOGGLE'&&sender.id===api.runtime.id)fn();
    });
  }
  return Object.freeze({allowedPage,initialize,getPreference,setPreference,saveState,remote,request,onToggle});
})();
