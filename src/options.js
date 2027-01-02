// SPDX-License-Identifier: GPL-3.0-only
'use strict';
const api=globalThis.browser||globalThis.chrome;
const services=[['translate','websiteContent'],['ip','locationInfo']].map(([id,type])=>({
  type,on:document.getElementById(id),off:document.getElementById(id+'-off'),
  status:document.getElementById(id+'-status'),generation:0,busy:false
}));
async function refresh(service){
  const run=++service.generation;
  try{
    const granted=await api.permissions.contains({data_collection:[service.type]});
    if(run!==service.generation)return;
    service.status.textContent=granted?'Granted / İzin verildi':'Not granted / İzin verilmedi';
    service.on.disabled=service.busy||granted;
    service.off.disabled=service.busy||!granted;
  }catch{
    if(run!==service.generation)return;
    service.status.textContent='Unavailable / İzin durumu alınamadı';
    service.on.disabled=service.off.disabled=true;
  }
}
function refreshAll(){return Promise.all(services.map(refresh));}
async function change(service,enable){
  if(service.busy)return;
  const out=document.getElementById('result');
  service.busy=true;
  service.on.disabled=service.off.disabled=true;
  try{
    const p={data_collection:[service.type]};
    const result=await (enable?api.permissions.request(p):api.permissions.remove(p));
    out.textContent=result?'Done / Tamamlandı':'Not changed / Değişiklik yok';
  }catch{out.textContent='Not available on this browser / Bu tarayıcıda kullanılamıyor';}
  finally{
    service.busy=false;
    await refresh(service);
  }
}
for(const service of services){
  service.on.onclick=()=>change(service,true);
  service.off.onclick=()=>change(service,false);
}
// Read-only refreshes do not request permission or initiate a remote operation.
api.permissions?.onAdded?.addListener(refreshAll);
api.permissions?.onRemoved?.addListener(refreshAll);
globalThis.addEventListener?.('focus',refreshAll);
refreshAll();
