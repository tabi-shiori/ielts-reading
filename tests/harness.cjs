// Local, synthetic tests. No network or real credentials.
'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(process.argv[2] || path.join(__dirname,'..'));
const code = fs.readFileSync(path.join(root, 'shared/weakbook.js'), 'utf8');
const catalog = JSON.parse(fs.readFileSync(path.join(root,'review/catalog.js'),'utf8')
  .split('window.WB_CATALOG = ')[1].trim().replace(/;$/, ''));
const fn = 'ielts-zhenjing-cloud-sync.json';
const fixed = Date.parse('2027-01-02T02:30:00Z');
const config = { provider:'gist', gistId:'local-test', gistToken:'dummy-only', autoSync:true };
const reply = (data,status=200) => new Response(JSON.stringify(data),{status});
const gist = snap => reply({public:false, files:{[fn]:{content:JSON.stringify(snap)}}});
const settle = () => new Promise(resolve => setImmediate(resolve));
function deferred(){
  let resolve;
  const promise = new Promise(r=>{resolve=r});
  return {resolve,promise};
}
function device({data=new Map(), session=new Map(), net, compressed=true, failWrites=false}={}){
  let now = fixed, next=0;
  const calls=[],timers=new Map(), handlers=new Map();
  const makeStorage=data=>({
    get length(){return data.size},
    key(i){return [...data.keys()][i]??null},
    getItem(k){return data.get(k)??null},
    setItem(k,v){if(failWrites)throw new Error('QuotaExceededError');data.set(k,String(v))},
    removeItem(k){data.delete(k)}
  });
  const storage=makeStorage(data);
  const on=(name,cb)=>{if(!handlers.has(name))handlers.set(name,[]); handlers.get(name).push(cb)};
  const emit=(name,event={})=>{for(const cb of handlers.get(name)||[])cb(event)};
  const doc={readyState:'loading',visibilityState:'visible',querySelectorAll:()=>[],addEventListener:on};
  class TestDate extends Date {
    constructor(...args){super(...(args.length?args:[now]))}
    static now(){return now}
  }
  const env={
    localStorage:storage,sessionStorage:makeStorage(session),navigator:{onLine:true},document:doc,addEventListener:on,Date:TestDate,
    crypto:require('node:crypto').webcrypto,URL,AbortSignal,AbortController,
    history:{replaceState(a,b,path){env.location.hash='';env.location.href=env.location.origin+path}},
    location:{href:'https://example.invalid/ielts-reading/review/',origin:'https://example.invalid',pathname:'/ielts-reading/review/',hash:'',search:''},
    TextEncoder, TextDecoder, Response, btoa, atob,
    setTimeout(cb,ms){const id=++next;timers.set(id,{cb,at:now+ms});return id},
    clearTimeout(id){timers.delete(id)},
    async fetch(url,opts={}){
      calls.push(opts.method||'GET');
      if(!net) throw new Error('No network in test');
      return net(url,opts);
    }
  };
  if(compressed)Object.assign(env,{CompressionStream,DecompressionStream});
  env.window=env;
  vm.runInNewContext(code,env,{filename:'shared/weakbook.js'});
  const wb=env.IELTSWeakbook;
  return {wb,data,session,calls,storage,doc,emit,env,boot:()=>emit('DOMContentLoaded'),
    async tick(ms){now+=ms; for(const [id,t] of timers)if(t.at<=now){timers.delete(id);t.cb()}await settle()},
    setTime(x){now=x},items:()=>wb.loadStore().items,
    get:(k)=>JSON.parse(storage.getItem(k)),set:(k,v)=>storage.setItem(k,JSON.stringify(v))};
}
// Model the Gist API's named-file PATCH semantics. The old file is read-only.
function server(initial=device().wb.exportFullSnapshot()){
  const files={[fn]:{content:JSON.stringify(initial)}};
  const response=()=>reply({public:false,files});
  return {files,read(){
    const d=device();
    for(const [name,f] of Object.entries(files)) {
      if(name.endsWith('.json'))d.wb.mergeFullSnapshot(JSON.parse(f.content),true);
    }
    return d.wb.exportFullSnapshot();
  },net:async (url,opt)=>{
    if(opt.method==='GET')return response();
    if(opt.method!=='PATCH')throw Error('unexpected operation');
    const patch=JSON.parse(opt.body).files;
    if(fn in patch)throw Error('legacy file overwritten');
    Object.assign(files,patch);
    return response();
  }};
}
module.exports={root,catalog,code,fn,fixed,config,reply,gist,settle,deferred,device,server};
