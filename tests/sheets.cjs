// Exercise the shipped Apps Script and browser client against a simulated
// spreadsheet. No Google credentials, account, deployment or network needed.
'use strict';
const {device,reply,root,catalog,fixed}=require('./harness.cjs');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const source=fs.readFileSync(path.join(root,'review/Weakbook.gs'),'utf8');
const endpoint='https://script.google.com/macros/s/test-only/exec';
const large=(d,roundId='initial')=>{
  for (const ch of catalog.chapters) {
    const answers=catalog.words.filter(x=>x.ch===ch.id).map(x=>({word:x.w,result:'no',modality:'meaning'}));
    d.wb.recordBatch(ch.id,answers,{syncChapter:true,roundId});
  }
  return d.wb.exportFullSnapshot();
};
function fakeSpreadsheet(){
  const props=new Map(),sheets=[],state={maxCell:0,failReport:false,failHead:false,conflicts:0};
  let held=false,setup=true;
  const properties={
    setProperty(k,v){
      if(Buffer.byteLength(v)>9*1024)throw Error('9 KiB property size exceeded');
      if(state.failHead && k.startsWith('WB2_HEAD_'))throw Error('interrupted commit');
      props.set(k,v);
    },
    getProperty:k=>props.get(k)??null
  };
  const spreadsheet={
    getId:()=>'spreadsheet-test',
    getSheets:()=>sheets,
    insertSheet(name){
      if(sheets.some(s=>s.name===name))throw Error('duplicate sheet');
      const id=sheets.length+1;
      const sheet={name,values:[],max:1000,hidden:false,
        getSheetId:()=>id,
        hideSheet(){this.hidden=true},
        setFrozenRows(n){this.frozen=n},
        getLastRow(){return this.values.length},
        getMaxRows(){return this.max},
        insertRowsAfter(index,n){assert.equal(index,this.max);this.max+=n},
        getRange(row,col,rows,cols){
          const self=this;
          assert.ok(row>0 && col>0 && rows+row-1<=this.max,'sheet bounds');
          return {
            setValues(values){
              assert.ok(held);
              if(state.failReport && !self.hidden)throw Error('report failed');
              assert.equal(values.length,rows);
              for(const [i,r] of values.entries()){
                assert.equal(r.length,cols);
                const cells=self.values[row+i-1] ||= [];
                for(const [j,v] of r.entries()){
                  state.maxCell=Math.max(state.maxCell,String(v).length);
                  assert.ok(String(v).length<=50000);
                  assert.ok(!String(v).startsWith('='));
                  cells[col+j-1]=v;
                }
              }
            },
            getValues(){
              return Array.from({length:rows},(_,i)=>Array.from({length:cols},(_,j)=>self.values[row+i-1]?.[col+j-1]??''));
            }
          };
        }
      };
      sheets.push(sheet);
      return sheet;
    }
  };
  const env={
    ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({setMimeType:()=>JSON.parse(s)})},
    PropertiesService:{getScriptProperties:()=>properties},
    SpreadsheetApp:{
      getActiveSpreadsheet:()=>setup?spreadsheet:null,
      openById(id){assert.equal(id,spreadsheet.getId());return spreadsheet},
      flush(){}
    },
    LockService:{getScriptLock:()=>({
      waitLock(){assert.equal(held,false);held=true},
      hasLock:()=>held,releaseLock(){held=false}
    })},
    Utilities:{
      getUuid:randomUUID,
      newBlob:data=>({getBytes:()=>Buffer.from(data),getDataAsString:()=>Buffer.from(data).toString('utf8')}),
      base64EncodeWebSafe:data=>Buffer.from(data).toString('base64url'),
      base64DecodeWebSafe:data=>Buffer.from(data,'base64url')
    }
  };
  vm.runInNewContext(source,env,{filename:'Weakbook.gs'});
  env.setup();
  const secret=props.get('WB2_ACCESS_KEY');
  env.setup();
  assert.equal(secret,props.get('WB2_ACCESS_KEY'));
  setup=false;
  const cfg={provider:'webhook',webhookUrl:endpoint,syncKey:'default',webhookSecret:secret,autoSync:false};
  const post=body=>{
    const res=env.doPost({postData:{contents:JSON.stringify({key:'default',access:secret,protocol:2,...body})}});
    assert.equal(held,false);
    return res;
  };
  const net=async(url,opts)=>{
    assert.ok(!url.includes(secret));
    if(opts.method==='GET')return reply(env.doGet());
    assert.equal(url,endpoint);
    const result=post(JSON.parse(opts.body));
    if(result.conflict)state.conflicts++;
    return reply(result);
  };
  return {cfg,net,props,sheets,state,post,get:env.doGet};
}

async function main(){
  const s=fakeSpreadsheet();
  const pull=(key='default')=>s.post({action:'pull',key});
  assert.deepEqual(s.get(),{protocol:2,capabilities:true});
  assert.equal(pull().snapshot,null);
  assert.equal(s.post({action:'pull',access:'bad'}).ok,false);
  assert.equal(s.post({action:'pull',key:'unsafe/key'}).ok,false);
  assert.equal(s.post({action:'push',protocol:1}).ok,false);
  assert.equal(s.sheets.length,0);
  const old={schema:'ielts-zhenjing-cloud-v1',weakbook:{version:1,items:{
    'ch5::issue':{id:'ch5::issue',ch:'ch5',chKey:'ielts-ch5-p54-59-mine-v1',w:'issue',
      last:'no',lapses:2,ease:1.9,updatedAt:fixed-3000}
  }}};
  s.props.set('WB_default',JSON.stringify(old));
  const big=device({net:s.net});
  const sample=large(big);
  const bytes=Buffer.byteLength(JSON.stringify(sample));
  assert.ok(bytes>680000);
  assert.ok(sample.weakbook.items['ch6::prototype']);
  const result=await big.wb.connectCloud(s.cfg);
  assert.ok(result.uploaded);
  const snapshot=pull().snapshot;
  const head=JSON.parse(s.props.get('WB2_HEAD_default'));
  assert.ok(head.count>1);
  assert.equal(head.revision,1);
  assert.deepEqual(snapshot,structuredClone(big.wb.exportFullSnapshot()));
  assert.equal(Object.keys(snapshot.weakbook.items).length,catalog.totalWords);
  assert.equal(snapshot.weakbook.items['ch5a::issue'].lapses,3);
  assert.ok(s.sheets.find(t=>t.hidden && t.name.startsWith('_sync_raw_')));
  assert.equal(s.sheets.find(t=>!t.hidden).values.length,catalog.totalWords+1);
  assert.equal(s.props.get('WB_default'),JSON.stringify(old));
  assert.equal(s.post({action:'push',writeId:'stale',revision:0,snapshot}).conflict,true);
  assert.equal(s.post({action:'push',writeId:'noAccess',access:'',revision:1,snapshot}).ok,false);
  assert.equal(pull('another').snapshot,null);
  big.wb.record('ch14a','navigate','no','spell');
  const changed=structuredClone(big.wb.exportFullSnapshot());
  for(const failure of ['failReport','failHead']){
    s.state[failure]=true;
    const res=s.post({action:'push',snapshot:changed,revision:1,writeId:randomUUID()});
    assert.equal(res.ok,false);
    assert.equal(pull().revision,1);
    assert.deepEqual(pull().snapshot,snapshot);
    s.state[failure]=false;
  }
  assert.equal((await big.wb.cloudSyncNow()).uploaded,true);
  assert.deepEqual(pull().snapshot,changed);
  assert.equal(pull().revision,2);
  // Two independent clients read the same version before either can write.
  const cfg={...s.cfg,syncKey:'parallel'};
  const a=device({net:s.net}),b=device({net:s.net});
  for(const d of [a,b]){
    d.wb.saveCloudConfig(cfg);
    d.wb.record('ch14a','navigate','no','meaning');
  }
  await Promise.all([a.wb.cloudSyncNow(),b.wb.cloudSyncNow()]);
  assert.equal(s.state.conflicts,1);
  assert.equal(pull('parallel').snapshot.weakbook.items['ch14a::navigate'].lapses,2);
  assert.equal(pull('parallel').revision,2);
  assert.deepEqual(pull().snapshot,changed);
  const guard=device({net:async()=>reply({ok:true,snapshot:old})});
  await assert.rejects(guard.wb.connectCloud(cfg));
  assert.deepEqual(guard.calls,['GET']);
  const literal=device({net:s.net});
  literal.wb.record('ch6','=example','no','meaning');
  await literal.wb.connectCloud({...s.cfg,syncKey:'literal'});
  assert.equal(s.sheets.find(t=>t.name.startsWith('薄弱词总表 · literal')).values[1][0],"'=example");
  console.log('Sheets 通过 · 原始字节',bytes,'· 分块',head.count,'· 单元格最大长度',s.state.maxCell,
    '· 失败回滚、并发冲突重读、密钥验证、旧表迁移及分组隔离均正常');
}
if(require.main===module)main().catch(e=>{console.error(e.message.slice(0,500),e.stack.slice(-650));process.exitCode=1});
module.exports={large,fakeSpreadsheet};
