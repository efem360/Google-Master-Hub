// SPDX-License-Identifier: GPL-3.0-only
'use strict';
const api=globalThis.browser||globalThis.chrome;
async function change(type,enable){
  const out=document.getElementById('result');
  try{
    const p={data_collection:[type]};
    const result=await (enable?api.permissions.request(p):api.permissions.remove(p));
    out.textContent=result?'Done / Tamamlandı':'Not changed / Değişiklik yok';
  }catch{out.textContent='Not available on this browser / Bu tarayıcıda kullanılamıyor';}
}
for(const [id,type] of [['translate','websiteContent'],['ip','locationInfo']]){
  document.getElementById(id).onclick=()=>change(type,true);
  document.getElementById(id+'-off').onclick=()=>change(type,false);
}
