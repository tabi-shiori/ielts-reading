// Cross-device merge, pairing, receipt, quota and retry invariants.
'use strict';
const assert=require('node:assert/strict');
const {device,reply,server,config,fn,fixed,deferred,settle,catalog}=require('./harness.cjs');
const {large}=require('./sheets.cjs');
const id='ch14a::navigate',ck='ielts-ch14a-p172-176-v1';
const old='ielts-weakbook-v1',cloud='ielts-weakbook-cloud-v1';
const add=(d,action='no',t=fixed,roundId,modality='meaning')=>
  d.wb.record('ch14a','navigate',action,modality,{timestamp:t,syncChapter:true,roundId});
const at=d=>d.items()[id];
const group=(d,cfg=config)=>d.wb.saveCloudConfig({...cfg,autoSync:false});
const notes=[];
async function test(note,fn){
  await fn();
  notes.push(note);
  console.log('✓',note);
}
async function main(){
  await test('v1 原件、备份、别名合并和重复迁移',()=>{
    const d=device();
    d.env.WB_CATALOG=catalog;
    const prev={version:1,items:{'ch5::issue':{w:'issue',id:'ch5::issue',ch:'ch5',
      chKey:'ielts-ch5-p54-59-mine-v1',lapses:3,hesitations:1,updatedAt:fixed,last:'no',ease:1.8}}};
    d.set(old,prev);
    d.set('ielts-ch5-v1',{states:{issue:{last:'no',level:0,t:fixed,due:'2027-01-02'}}});
    d.set(cloud,{...config,gistToken:'synthetic-old-secret'});
    d.boot();
    const migration=JSON.parse(d.wb.getMigrationBackup());
    assert.deepEqual(migration.weakbook,prev);
    assert.deepEqual(d.get(old),prev);
    assert.deepEqual(migration.chapters['ielts-ch5-v1'],d.get('ielts-ch5-v1'));
    assert.ok(![...d.data.values(),...d.session.values()].some(v=>v.includes('synthetic-old-secret')));
    assert.ok(!d.wb.syncStatus().ready && d.wb.syncStatus().dirty);
    for(let i=0;i<3;i++)d.wb.mergeFullSnapshot(migration);
    assert.deepEqual(Object.keys(d.items()),['ch5a::issue']);
    assert.equal(d.items()['ch5a::issue'].lapses,3);
    // The legacy last state was scanned locally before the old cloud arrived.
    const fresh=device();
    fresh.env.WB_CATALOG=catalog;
    fresh.set('ielts-ch5-p54-59-mine-v1',migration.chapters['ielts-ch5-v1']);
    fresh.boot();
    assert.equal(fresh.items()['ch5a::issue'].lapses,1);
    fresh.wb.mergeFullSnapshot(migration);
    assert.equal(fresh.items()['ch5a::issue'].lapses,3);
    assert.equal(fresh.items()['ch5a::issue'].hesitations,1);
  });
  await test('同卷重试只记一次，移出后过期快照不会复活，新的错误可重新收录',()=>{
    const a=device(),b=device();
    for(let i=0;i<3;i++)add(a,'no',fixed+i,'quiz-round');
    const initial=a.wb.exportFullSnapshot();
    assert.equal(at(a).lapses,1);
    b.wb.mergeFullSnapshot(initial);
    add(a,'remove',fixed+100);
    b.wb.mergeFullSnapshot(a.wb.exportFullSnapshot());
    b.wb.mergeFullSnapshot(initial);
    assert.equal(at(b).removed,true);
    add(b,'no',fixed+200,'quiz-2');
    assert.equal(at(b).removed,false);
    assert.equal(at(b).lapses,2);
  });
  await test('三个离线设备多种合并顺序和重复导入保持相同结果',()=>{
    const base=device();
    add(base);add(base,'no',fixed+10);
    const shots=[['ok','spell'],['no','meaning'],['ok','card']].map(([ans,mod],i)=>{
      const d=device();d.wb.mergeFullSnapshot(base.wb.exportFullSnapshot());
      add(d,ans,fixed+100+i,'same-round-name',mod);
      return d.wb.exportFullSnapshot();
    });
    const result=new Set();
    for(const order of [[0,1,2],[1,2,0],[2,0,1],[2,1,0],[1,0,2],[0,2,1]]){
      const d=device();
      for(const k of [...order,...order])d.wb.mergeFullSnapshot(shots[k]);
      const it=at(d);
      assert.deepEqual([it.lapses,it.corrects,it.streak,it.activePass,it.graduated],[3,2,1,0,false]);
      result.add(JSON.stringify(it));
    }
    assert.equal(result.size,1);
  });
  await test('长日志按设备折叠，旧副本重放不会增加错次',()=>{
    const a=device(),b=device(),files=[];
    for(let n=0;n<120;n++){
      add(a,'no',fixed+n*4,'a-'+n,'spell');
      add(b,'no',fixed+n*4+1,'b-'+n);
      if(n%20===0)files.push(a.wb.exportFullSnapshot(),b.wb.exportFullSnapshot());
    }
    const left=a.wb.exportFullSnapshot(),right=b.wb.exportFullSnapshot();
    a.wb.mergeFullSnapshot(right);
    b.wb.mergeFullSnapshot(left);
    for(const snap of files.reverse())b.wb.mergeFullSnapshot(snap);
    for(const d of [a,b]){
      const it=at(d);
      assert.deepEqual([it.lapses,it.errorTypes.meaning,it.errorTypes.spell,it.log.rows.length],[240,120,120,24]);
    }
    assert.equal(at(a).graduated,at(b).graduated);
    assert.equal(at(a).updatedAt,at(b).updatedAt);
  });
  await test('同日阅读成绩按毫秒合并，清空不复活，重新练习可继续',()=>{
    const a=device(),b=device();
    add(a);a.wb.saveReading(ck,{score:5,total:13,at:'2027-01-02'});
    b.setTime(fixed+2);
    b.wb.saveReading(ck,{score:11,total:13,at:'2027-01-02'});
    const snap=a.wb.exportFullSnapshot();
    b.wb.mergeFullSnapshot(snap);
    assert.equal(b.get(ck+'-reading').score,11);
    b.wb.resetChapter(ck);
    a.wb.mergeFullSnapshot(b.wb.exportFullSnapshot());
    a.wb.mergeFullSnapshot(snap);
    assert.equal(a.get(ck+'-reading'),null);
    assert.deepEqual(a.get(ck).states,{});
    assert.equal(at(a).lapses,1);
    add(a,'no',fixed+6);
    b.wb.mergeFullSnapshot(a.wb.exportFullSnapshot());
    assert.equal(at(b).lapses,2);
    assert.equal(b.get(ck).states.navigate.last,'no');
  });
  await test('无效或超范围的导入在写入前整体拒绝',()=>{
    const a=device(),b=device();add(a);add(b,'mid');
    const before=JSON.stringify([...b.data]);
    const bad=[
      x=>x.schema='unknown',
      x=>x.chapters[ck].states.navigate.due='2026-02-31',
      x=>x.chapters[ck].states.navigate.level=-1,
      x=>x.chapters.wrong={states:{}},
      x=>x.readings[ck+'-reading']={at:'2027-01-02',score:14,total:10},
      x=>x.weakbook.items[id].log.rows[0][2]='unknown',
      x=>x.weakbook.items[id].log.rows[0][1]='__proto__',
      x=>x.weakbook.items[id].log.rows[0][0]=Number.MAX_SAFE_INTEGER,
      x=>x.weakbook.items[id].log.rows.push(x.weakbook.items[id].log.rows[0]),
      x=>x.weakbook.items[id].ch='ch3'
    ];
    for(const edit of bad){
      const snap=a.wb.exportFullSnapshot();
      edit(snap);
      assert.throws(()=>b.wb.mergeFullSnapshot(snap));
      assert.equal(JSON.stringify([...b.data]),before);
    }
  });
  await test('超额写入回滚本地章节，保留旧记录和待上传状态',()=>{
    const d=device();
    add(d);
    const chapter=d.get(ck),store=d.get(d.wb.WB_KEY);
    const put=d.storage.setItem;
    d.storage.setItem=(key,val)=>{if(key===d.wb.WB_KEY)throw Error('quota');put(key,val)};
    assert.throws(()=>add(d,'ok',fixed+1,'word-ok','spell'));
    assert.deepEqual(d.get(ck),chapter);
    assert.deepEqual(d.get(d.wb.WB_KEY),store);
  });
  await test('加密配对无令牌，错码与过期链接拒绝，解密后不自动绑定',async ()=>{
    for(const cfg of [config,{provider:'webhook',webhookUrl:'https://script.google.com/macros/s/local/exec',
      webhookSecret:'dummy-web-app-authorization-key',syncKey:'sample'}]){
      const a=device(),b=device(),expired=device();
      group(a,cfg);
      const {url,code}=await a.wb.generatePairingLink();
      assert.ok(!url.includes(code));
      assert.ok(!url.includes(cfg.gistToken||cfg.webhookSecret));
      for(const other of [b,expired]){
        other.env.location.hash=new URL(url).hash;
        other.boot();assert.equal(other.env.location.hash,'');
      }
      await assert.rejects(b.wb.openPairing('incorrect'));
      const data=await b.wb.openPairing(code);
      assert.equal(data.provider,cfg.provider);
      assert.equal(data.gistId||data.webhookUrl,cfg.gistId||cfg.webhookUrl);
      assert.deepEqual(Object.keys(data).sort(),cfg.provider==='gist'?['expires','gistId','provider']:
        ['expires','provider','syncKey','webhookUrl']);
      assert.equal(b.wb.syncStatus().ready,false);
      assert.equal(b.calls.length,0);
      expired.setTime(fixed+600001);
      await assert.rejects(expired.wb.openPairing(code));
    }
  });
  await test('新标签页需授权，本机待上传进度跨会话保留',async ()=>{
    const s=server(),a=device({net:s.net});
    a.wb.saveCloudConfig(config);
    add(a);
    const b=device({data:a.data,net:s.net});
    b.boot();await settle();
    assert.equal(b.wb.syncStatus().ready,false);
    assert.equal(b.wb.syncStatus().dirty,true);
    assert.deepEqual(b.calls,[]);
    await b.wb.connectCloud(config);
    assert.equal(b.wb.syncStatus().dirty,false);
    assert.equal(s.read().weakbook.items[id].lapses,1);
  });

  await test('无网络时留存，恢复联网后自动补传，旧 push 入口也先拉取',async ()=>{
    const s=server(),d=device({net:s.net});
    d.env.navigator.onLine=false;
    d.wb.saveCloudConfig(config);d.boot();
    add(d);await d.tick(6000);
    assert.deepEqual(d.calls,[]);
    assert.equal(d.wb.syncStatus().dirty,true);
    d.env.navigator.onLine=true;
    d.emit('online');await settle();
    assert.deepEqual(d.calls,['GET','PATCH']);
    assert.equal(d.wb.syncStatus().dirty,false);
    await d.wb.cloudSyncNow('push');
    assert.deepEqual(d.calls.slice(-2),['GET','PATCH']);
  });
  await test('授权撤销时丢弃在途响应，不向旧云库继续上传',async ()=>{
    const s=server(),hold=deferred();
    const d=device({net:async(url,opts)=>{await hold.promise;return s.net(url,opts)}});
    group(d);add(d);
    const op=d.wb.cloudSyncNow();
    await settle();
    d.wb.saveCloudConfig({provider:'none'});
    hold.resolve();
    await assert.rejects(op);
    assert.deepEqual(d.calls,['GET']);
    assert.equal(d.wb.syncStatus().dirty,true);
    assert.equal(d.session.size,0);
  });
  await test('并发同步调用等待写入回执，未确认的 HTTP 200 仍然保留队列',async ()=>{
    const s=server(),hold=deferred();let complete=false;
    const d=device({net:async (url,opt)=>{
      if(opt.method==='GET')return s.net(url,opt);
      await hold.promise;
      return reply({public:false,files:s.files});
    }});
    group(d);add(d);
    const pull=d.wb.cloudSyncNow('pull');
    const both=d.wb.cloudSyncNow().finally(()=>{complete=true});
    await settle();
    assert.equal(complete,false);
    assert.deepEqual(d.calls,['GET','PATCH']);
    hold.resolve();
    const results=await Promise.allSettled([pull,both]);
    assert.ok(results.every(r=>r.status==='rejected'));
    assert.equal(d.wb.syncStatus().dirty,true);
    assert.equal(d.wb.syncStatus().lastPush,0);
  });
  await test('非学习库、公开库、缺分片或远端损坏均停止上传且保留原绑定',async ()=>{
    for(const g of [
      {public:false,files:{'unrelated.json':{content:'{}'}}},
      {public:true,files:{[fn]:{content:'{}'}}},
      {public:false,files:{[fn]:{content:'{not-complete'}}},
      {public:false,files:{[fn]:{content:'{"schema":"ielts-parts-v2","writeId":"sample","parts":2}'}}},
      {public:false,files:{[fn]:{truncated:true,raw_url:'https://example.invalid/file'}}}
    ]){
      const d=device({net:async()=>reply(g)});
      group(d);add(d);
      const before=d.get(cloud);
      await assert.rejects(d.wb.connectCloud({...config,gistId:'another'}));
      assert.deepEqual(d.get(cloud),before);
      assert.deepEqual(d.calls,['GET']);
      assert.equal(d.wb.syncStatus().dirty,true);
    }
  });
  await test('查找翻页、重复云库、创建操作需明确确认',async ()=>{
    const s=server();
    const fill=Array.from({length:100},(_,i)=>({id:String(i),public:false,files:{}}));
    const d=device({net:async (url,opts)=>{
      if(url.includes('?per_page=100&page=1'))return reply(fill);
      if(url.includes('?per_page=100&page=2'))return reply([{id:'found',public:false,files:s.files}]);
      return s.net(url,opts);
    }});
    await d.wb.gistCreate(config.gistToken,()=>false);
    assert.equal(d.wb.loadCloudConfig().gistId,'found');
    assert.ok(!d.calls.includes('POST'));
    const ambiguous=device({net:async()=>reply(['first','second'].map(id=>({id,public:false,files:s.files})))});
    await assert.rejects(ambiguous.wb.gistCreate(config.gistToken,()=>true));
    assert.deepEqual(ambiguous.calls,['GET']);
    const fresh=device({net:async (url,o)=>{
      if(o.method==='GET')return reply([]);
      assert.equal(o.method,'POST');
      assert.equal(JSON.parse(o.body).public,false);
      return reply({public:false,id:'new',files:JSON.parse(o.body).files});
    }});
    add(fresh);
    await assert.rejects(fresh.wb.gistCreate(config.gistToken,()=>false));
    assert.deepEqual(fresh.calls,['GET']);
    await fresh.wb.gistCreate(config.gistToken,()=>true);
    assert.equal(fresh.wb.syncStatus().dirty,false);
    assert.equal(fresh.wb.loadCloudConfig().gistId,'new');
  });
  await test('Gist 分片与完整回读，压缩和未压缩浏览器均覆盖全词库',async ()=>{
    for(const compressed of [true,false]){
      const s=server();
      const a=device({net:s.net,compressed}),b=device({net:s.net,compressed});
      group(a);group(b);
      large(a);
      const before=s.files[fn].content;
      await a.wb.cloudSyncNow();
      const name=Object.keys(s.files).find(n=>n!==fn && n.endsWith('.json'));
      const manifest=JSON.parse(s.files[name].content);
      assert.equal(manifest.schema,'ielts-parts-v2');
      assert.equal(manifest.encoding,compressed?'gzip':'plain');
      assert.ok(manifest.parts>0);
      assert.equal(s.files[fn].content,before);
      assert.ok(Object.values(s.files).every(f=>Buffer.byteLength(f.content)<700000));
      await b.wb.cloudSyncNow('pull');
      assert.equal(b.wb.getStats().activeTotal,catalog.totalWords);
      assert.equal(b.items()['ch6::prototype'].lapses,1);
      assert.equal(b.wb.syncStatus().lastPush,0);
      s.files[name+'.part0'].content='mismatched.part';
      await assert.rejects(b.wb.cloudSyncNow());
      assert.ok(!b.calls.includes('PATCH'));
    }
  });
  await test('早于压缩区间的拼写成功不得用于最近连对的毕业认证',()=>{
    const a=device(),b=device();
    add(a);b.wb.mergeFullSnapshot(a.wb.exportFullSnapshot());
    add(b,'ok',fixed+1,'old-active','spell');
    for(let i=0;i<36;i++)add(a,i===10?'no':'ok',fixed+10+i,'later-'+i);
    assert.equal(at(a).graduated,false);
    const old=b.wb.exportFullSnapshot();
    a.wb.mergeFullSnapshot(old);
    a.wb.mergeFullSnapshot(old);
    assert.deepEqual([at(a).lapses,at(a).corrects,at(a).activePass,at(a).graduated],[2,36,0,false]);
  });
  await test('旧章节仅练对新词，重新打开时也能识别待上传变化',async()=>{
    const key='ielts-ch11-p136-143-mine-v1';
    const s=server(),d=device({net:s.net});
    d.wb.saveCloudConfig(config);
    add(d);await d.wb.cloudSyncNow();
    d.set(key,{states:{fashion:{level:1,last:'ok',t:fixed+500,due:'2027-01-03'}}});
    const r=device({data:d.data,session:d.session,net:s.net});
    r.boot();await settle();
    assert.equal(s.read().chapters[key].states.fashion.last,'ok');
    assert.equal(r.wb.syncStatus().dirty,false);
    await r.tick(5000);
    assert.equal(r.calls.filter(x=>x==='PATCH').length,1);
  });
  console.log('可靠性检查完成',notes.length);
}
main().catch(e=>{console.error(e.message.slice(0,500),e.stack.slice(-650));process.exitCode=1});
