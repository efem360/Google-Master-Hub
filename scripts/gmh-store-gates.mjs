import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
export const PROJECT='efem360/Google-Master-Hub';
export const FIREFOX_ID=3193636;
export const FIREFOX_GUID='google-master-hub@efem360';
export const EDGE_ID='d609af73-824d-4089-a5d3-d1b5741ab1ff';
export const OPERA_ID='311832';
const sha=/^[a-f0-9]{40}$/;
const ver=/^(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})$/;
const need=(ok,m)=>{if(!ok)throw Error(m)};
export const stable=v=>typeof v==='string'&&ver.test(v);
export function greater(a,b){if(!stable(a)||!stable(b))return false;let x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]>y[i];return false}
function json(s){try{return JSON.parse(s)}catch{throw Error('Required exact approval JSON missing or invalid')}}
function recent(value,now){return typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)&&Number.isFinite(Date.parse(value))&&now>=Date.parse(value)&&now-Date.parse(value)<=30*60*1000}
export function releaseGate({env,event,head,main,receipt,target,now=Date.now()}){
  need(['firefox','edge','opera'].includes(target),'Unknown store target');
  need(env.GITHUB_ACTIONS==='true'&&env.GITHUB_REPOSITORY===PROJECT&&env.GITHUB_EVENT_NAME==='release'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_REF_PROTECTED==='true','Only first protected GitHub release attempt allowed');
  need(sha.test(head)&&head===main&&head===env.GITHUB_SHA&&head===env.GMH_APPROVED_SHA,'Exact reviewed main SHA mismatch');
  need(event.action==='published'&&event.release?.draft===false&&event.release?.prerelease===false,'Not a published stable release');
  need(stable(receipt.version)&&greater(receipt.version,'0.1.0')&&receipt.repository===PROJECT&&receipt.sourceSha===head&&receipt.firefoxGuid===FIREFOX_GUID,'Receipt/project identity mismatch');
  let tag='v'+receipt.version;
  need(event.release.tag_name===tag&&env.GITHUB_REF==='refs/tags/'+tag&&env.GMH_APPROVED_TAG===tag,'Numeric stable tag mismatch');
  need(env.GMH_RELEASE_CONFIRMATION==='tested-native-security-privacy-license-owner-reviewed','Exact release must be separately reviewed');
  const proof=json(env.GMH_TEST_EVIDENCE);
  need(proof.releaseSha===head&&proof.releaseTag===tag&&proof.chromium==='passed'&&proof.firefox==='passed'&&proof.security==='passed'&&proof.privacy==='passed'&&proof.license==='passed'&&proof.performance==='passed'&&typeof proof.evidenceReference==='string'&&proof.evidenceReference.startsWith('https://github.com/efem360/Google-Master-Hub/'),'Exact reviewed test evidence missing');
  if(target==='edge'||target==='opera')need(proof[target]==='passed','Native target acceptance missing');
  const state=json(env.GMH_STORE_STATE);
  need(state.releaseSha===head&&state.releaseTag===tag&&state.listingStatus==='approved-public'&&state.draftStatus==='none'&&greater(receipt.version,state.currentVersion)&&recent(state.verifiedAt,now),'Fresh public-listing/no-pending-draft/increasing-version attestation required');
  if(target==='firefox')need(state.productId===FIREFOX_GUID&&state.addonId===FIREFOX_ID,'Firefox add-on identity mismatch');
  if(target==='edge')need(state.productId===EDGE_ID,'Edge product identity mismatch');
  if(target==='opera')need(state.productId===OPERA_ID,'Opera must be reviewed GMH package, never YTMH');
  return{head,tag,version:receipt.version,state,target};
}
export function probeGate({env,head,main,target}){
  need(['firefox','edge'].includes(target)&&env.GITHUB_ACTIONS==='true'&&env.GITHUB_REPOSITORY===PROJECT&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_REF_PROTECTED==='true','Protected read-only main probe only');
  need(sha.test(head)&&head===main&&head===env.GITHUB_SHA&&head===env.GMH_PROBE_APPROVED_SHA&&env.GMH_PROBE_REQUESTED===target,'Probe exact approval mismatch');
}
export async function verifyNativeCI({head,runId,token,fetcher=fetch}){
  need(sha.test(head)&&/^[1-9]\d*$/.test(String(runId))&&typeof token==='string'&&token.length>0,'GitHub CI identity missing');
  const api='https://api.github.com/repos/'+PROJECT+'/actions/workflows/';
  const req=async(name,event)=>{let url=api+name+'/runs?event='+event+'&head_sha='+head+'&per_page=100';const r=await fetcher(url,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(20000)});need(r.status===200,'GitHub CI read failed');let j=await r.json();need(Array.isArray(j.workflow_runs)&&Number.isSafeInteger(j.total_count)&&j.total_count<=100,'Unverifiable GitHub run list');return j.workflow_runs};
  const ci=await req('ci.yml','push');
  const exact=ci.find(r=>r.head_sha===head&&r.head_branch==='main'&&r.event==='push'&&r.status==='completed'&&r.conclusion==='success'&&Number.isSafeInteger(r.id)&&r.id>0);
  need(exact,'Exact hosted main CI not successful');
  const jobsUrl='https://api.github.com/repos/'+PROJECT+'/actions/runs/'+exact.id+'/jobs?filter=latest&per_page=100';
  const jobsResponse=await fetcher(jobsUrl,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(20000)});
  need(jobsResponse.status===200,'GitHub native job evidence read failed');
  const jobData=await jobsResponse.json();
  need(Array.isArray(jobData.jobs)&&Number.isSafeInteger(jobData.total_count)&&jobData.total_count<=100,'Unverifiable native job list');
  for(const name of ['validate','firefox-native','edge-native']){
    need(jobData.jobs.filter(j=>j.name===name&&j.run_id===exact.id&&j.status==='completed'&&j.conclusion==='success').length===1,'Missing successful exact native CI job: '+name);
  }
  const releases=await req('store-delivery.yml','release');
  need(releases.some(r=>String(r.id)===String(runId)&&r.head_sha===head),'Current release run identity missing');
  need(!releases.some(r=>String(r.id)!==String(runId)&&r.head_sha===head),'Another release workflow already exists for exact SHA; manual reconciliation needed');
}
export const git=(...args)=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
export function currentContext(env=process.env){return{env,event:json(readFileSync(env.GITHUB_EVENT_PATH,'utf8')),head:git('rev-parse','HEAD'),main:git('rev-parse','origin/main'),receipt:json(readFileSync('store-artifacts/receipt.json','utf8'))}}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{
 const target=process.argv[3];const c=currentContext();
 if(process.argv[2]==='gate'){const g=releaseGate({...c,target});await verifyNativeCI({head:g.head,runId:c.env.GITHUB_RUN_ID,token:c.env.GH_TOKEN});console.log('Exact stable release, native main CI, owner review, no duplicate release verified.');}
 else if(process.argv[2]==='probe'){probeGate({...c,target});console.log('Exact protected read-only probe context verified.');}
 else throw Error('Unknown gate operation');
}catch(e){console.error(e.message);process.exitCode=1}}
