import { createHmac,randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { FIREFOX_GUID,FIREFOX_ID,EDGE_ID,stable,releaseGate,probeGate,currentContext } from './gmh-store-gates.mjs';
const AMO='https://addons.mozilla.org/api/v5/';const EDGE='https://api.addons.microsoftedge.microsoft.com/v1/products/'+EDGE_ID+'/submissions';
const need=(ok,m)=>{if(!ok)throw Error(m)};
const uuid=/^(?:[a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i;
const id=/^[A-Za-z0-9_-]{1,128}$/;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export function jwt(issuer,secret,now=Math.floor(Date.now()/1000),nonce=randomUUID()){
  need(typeof issuer==='string'&&issuer.length>0&&typeof secret==='string'&&secret.length>0,'AMO secrets not configured');
  const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  const s=b64({alg:'HS256',typ:'JWT'})+'.'+b64({iss:issuer,jti:nonce,iat:now,exp:now+60});return s+'.'+createHmac('sha256',secret).update(s).digest('base64url')
}
async function request(fetcher,url,method,headers,body,expected){
  let res;try{res=await fetcher(url,{method,headers,...(body===undefined?{}:{body}),redirect:'error',signal:AbortSignal.timeout(30000)})}catch{throw Error('Vendor request failed; reconcile dashboard; do not retry a mutation')}
  need(expected.includes(res.status),'Vendor '+method+' HTTP '+res.status+'; reconcile dashboard; no mutation retry');
  return res
}
export async function amoProbe({issuer,secret,fetcher=fetch}){
 const r=await request(fetcher,AMO+'addons/addon/'+encodeURIComponent(FIREFOX_GUID)+'/authors/','GET',{Authorization:'JWT '+jwt(issuer,secret),Accept:'application/json'},undefined,[200]);await r.body?.cancel();return true
}
export async function amoVersionStatus({version,issuer,secret,fetcher=fetch}){
 need(stable(version),'AMO exact submitted numeric version required');
 const path=AMO+'addons/addon/'+encodeURIComponent(FIREFOX_GUID)+'/versions/'+version+'/';
 const r=await request(fetcher,path,'GET',{Authorization:'JWT '+jwt(issuer,secret),Accept:'application/json'},undefined,[200]);const x=await r.json();
 need(x.version===version,'AMO version status identity mismatch');
 const status=['public','unreviewed','disabled'].includes(x.file?.status)?x.file.status:'unknown';
 // The authenticated response may expose non-public details: do not print any of them.
 let publicVerified=false;
 if(status==='public'){
   const p=await(await request(fetcher,AMO+'addons/addon/'+encodeURIComponent(FIREFOX_GUID)+'/','GET',{Accept:'application/json'},undefined,[200])).json();
   publicVerified=p.guid===FIREFOX_GUID&&p.id===FIREFOX_ID&&p.current_version?.version===version;
 }
 return {version,status,publicVerified};
}
export async function publishAMO({gate,issuer,secret,zip,source,fetcher=fetch,delay=sleep,attempts=24}){
  need(gate.target==='firefox'&&gate.state.productId===FIREFOX_GUID&&gate.state.addonId===FIREFOX_ID&&zip?.length&&source?.length,'AMO publish target/package rejected');
  const getPublic=await request(fetcher,AMO+'addons/addon/'+encodeURIComponent(FIREFOX_GUID)+'/','GET',{Accept:'application/json'},undefined,[200]);
  const listing=await getPublic.json();
  need(listing.guid===FIREFOX_GUID&&listing.id===gate.state.addonId&&listing.current_version?.version===gate.state.currentVersion&&listing.current_version?.license?.slug==='GPL-3.0-only','AMO public listing/GUID/current version/license mismatch');
  await amoProbe({issuer,secret,fetcher});
  const auth=()=>({Authorization:'JWT '+jwt(issuer,secret),Accept:'application/json'});
  const form=new FormData();form.append('upload',new Blob([zip],{type:'application/zip'}),'google-master-hub-firefox.zip');form.append('channel','listed');
  const up=await (await request(fetcher,AMO+'addons/upload/','POST',auth(),form,[201])).json();
  need(uuid.test(up.uuid||'')&&up.channel==='listed','AMO upload identity/channel invalid; inspect dashboard');
  let valid=false;
  for(let i=0;i<attempts;i++){
    const v=await (await request(fetcher,AMO+'addons/upload/'+up.uuid+'/?full_check=true&addon='+gate.state.addonId,'GET',auth(),undefined,[200])).json();
    need(v.uuid===up.uuid&&v.channel==='listed'&&v.submitted===false,'AMO upload state mismatch');
    if(v.processed===true){need(v.valid===true&&v.version===gate.version,'AMO validation failed or version differs; no submission');valid=true;break}
    if(i+1<attempts)await delay(10000)
  }
  need(valid,'AMO validation pending; inspect dashboard, do not rerun');
  const versionForm=new FormData();versionForm.append('upload',up.uuid);versionForm.append('source',new Blob([source],{type:'application/zip'}),'google-master-hub-source.zip');versionForm.append('license','GPL-3.0-only');
  const result=await (await request(fetcher,AMO+'addons/addon/'+gate.state.addonId+'/versions/','POST',auth(),versionForm,[201])).json();
  need(result.version===gate.version&&Number.isSafeInteger(result.id)&&result.id>0,'AMO submission response uncertain; inspect dashboard, no retry');
  console.log('AMO update accepted for review; public availability NOT verified. Version:',gate.version,'ID:',result.id)
  let status={version:gate.version,status:'unknown',publicVerified:false};
  try{status=await amoVersionStatus({version:gate.version,issuer,secret,fetcher});console.log('AMO review status:',status.status,'current public listing verified:',status.publicVerified)}
  catch{console.log('AMO submission accepted, post-submission status not verified. Reconcile dashboard or run read-only status check; no repeat submission.')}
  return{version:result.version,id:result.id,submitted:true,status}
}
function edgeHeaders(client,key){need(typeof client==='string'&&client.length>0&&typeof key==='string'&&key.length>0,'Edge secrets not configured');return{Authorization:'ApiKey '+key,'X-ClientID':client}}
function operation(r){const loc=r.headers.get('location')||'';const x=loc.split('/').filter(Boolean).at(-1);need(id.test(x||''),'Edge operation identity missing; inspect dashboard');return x}
export async function edgeProbe({client,key,priorOperation,kind='publication',fetcher=fetch}){
 need(id.test(priorOperation||'')&&['upload','publication'].includes(kind),'Prior real GMH operation ID required');
 const path=kind==='upload'?'/draft/package/operations/':'/operations/';
 const r=await request(fetcher,EDGE+path+priorOperation,'GET',edgeHeaders(client,key),undefined,[200]);const x=await r.json();need(x.id===priorOperation&&['Succeeded','InProgress','Failed'].includes(x.status),'Edge status identity mismatch');return true
}
export async function publishEdge({gate,client,key,zip,fetcher=fetch,delay=sleep,attempts=24}){
 need(gate.target==='edge'&&gate.state.productId===EDGE_ID&&zip?.length,'Edge publish target/package rejected');
 const h=edgeHeaders(client,key);
 const upload=operation(await request(fetcher,EDGE+'/draft/package','POST',{...h,'Content-Type':'application/zip'},zip,[202]));
 const poll=async(path,op)=>{for(let i=0;i<attempts;i++){let x=await(await request(fetcher,EDGE+path+op,'GET',h,undefined,[200])).json();need(x.id===op,'Edge operation identity mismatch');if(x.status==='Succeeded')return;need(x.status==='InProgress','Edge operation failed; inspect dashboard');if(i+1<attempts)await delay(10000)}throw Error('Edge operation pending; inspect dashboard, do not rerun')};
 console.log('Edge package upload operation:',upload);await poll('/draft/package/operations/',upload);
 const publication=operation(await request(fetcher,EDGE,'POST',{...h,'Content-Type':'application/json'},JSON.stringify({notes:'Google Master Hub stable '+gate.tag+'; source '+gate.head}),[202]));
 console.log('Edge publication operation:',publication);await poll('/operations/',publication);
 console.log('Edge submission accepted for certification; public availability NOT verified');return{upload,publication,submitted:true}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{
 const c=currentContext(),target=process.argv[3],env=c.env;
 if(process.argv[2]==='verify'){probeGate({...c,target});if(target==='firefox'){if(env.AMO_STATUS_VERSION){const s=await amoVersionStatus({version:env.AMO_STATUS_VERSION,issuer:env.AMO_JWT_ISSUER,secret:env.AMO_JWT_SECRET});console.log('AMO review status:',s.status,'current public version verified:',s.publicVerified)}else await amoProbe({issuer:env.AMO_JWT_ISSUER,secret:env.AMO_JWT_SECRET})}else await edgeProbe({client:env.EDGE_CLIENT_ID,key:env.EDGE_API_KEY,priorOperation:env.EDGE_PROBE_OPERATION_ID,kind:env.EDGE_PROBE_OPERATION_KIND});console.log('Read-only author/operation access verified. No store mutation.')}
 else if(process.argv[2]==='publish'){need(env.GMH_GATE_PASSED==='true','Protected gate missing');const gate=releaseGate({...c,target});if(target==='firefox')await publishAMO({gate,issuer:env.AMO_JWT_ISSUER,secret:env.AMO_JWT_SECRET,zip:readFileSync('store-artifacts/firefox.zip'),source:readFileSync('store-artifacts/source.zip')});else if(target==='edge')await publishEdge({gate,client:env.EDGE_CLIENT_ID,key:env.EDGE_API_KEY,zip:readFileSync('store-artifacts/chrome.zip')});else throw Error('No Opera API integration')}
 else throw Error('Unknown provider operation')
}catch(e){console.error('Store action stopped; inspect official dashboard; no automated retry. '+(e instanceof Error&&/^(Vendor|AMO|Edge|Protected|Only|Exact|Fresh|Unknown|Required|Receipt|Numeric|Not|Firefox|Native|Probe|No Opera)/.test(e.message)?e.message:'Unclassified failure'));process.exitCode=1}}
