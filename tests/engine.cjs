// Usage: node tests/engine.cjs
// Each check compares the observed result with a proposed release criterion. Results are JSON.
'use strict';
const {device,fn,fixed,config,reply,gist,server,deferred,settle,catalog}=require('./harness.cjs');
const {isDeepStrictEqual}=require('node:util');
const log=[];
const norm=v=>JSON.parse(JSON.stringify(v));
function check(id,rule,actual,expected){
  const pass=isDeepStrictEqual(norm(actual),norm(expected));
  log.push({id,pass,rule,actual,expected});
}
const chapter='ch14a',one='navigate',two='voyage',key='ch14a::navigate';
const ck='ielts-ch14a-p172-176-v1';
const miss=(d,w=one,t=fixed,mod='meaning')=>d.wb.record(chapter,w,'no',mod,{timestamp:t,syncChapter:true});
const hit=(d,roundId,mod,t=fixed)=>d.wb.record(chapter,one,'ok',mod,{roundId,timestamp:t,syncChapter:true});
const words=s=>Object.keys(s.weakbook.items).sort();
const both=['ch14a::navigate','ch14a::voyage'];
async function main(){
  {
    const d=device(),wb=d.wb;
    hit(d,'0','meaning');
    check('E01','初次答对不进入薄弱本',Object.keys(d.items()).length,0);
    miss(d);miss(d,one,fixed+1000);
    hit(d,'a','meaning',fixed+2000);hit(d,'a','meaning',fixed+3000);
    check('E02','同轮重复答对不会推进两次连对',d.items()[key].streak,1);
    hit(d,'b','meaning',fixed+4000);hit(d,'c','meaning',fixed+5000);
    check('E03','只做词义题连对三轮仍不毕业',d.items()[key].graduated,false);
    hit(d,'d','spell',fixed+6000);
    check('E04','连对且完成拼写可毕业并回写章节',
      [d.items()[key].graduated,d.get(ck).states[one].last],[true,'ok']);
    miss(d,one,fixed+7000,'spell');
    const i=d.items()[key];
    check('E05','毕业后再次答错重置连对、主动认证和毕业状态',
      [i.streak,i.activePass,i.graduated,i.lapses],[0,0,false,3]);
    const snap=wb.exportFullSnapshot();
    for(let i=0;i<5;i++)wb.mergeFullSnapshot(snap,true);
    check('E06','相同快照重复导入不会重复计错',d.items()[key].lapses,3);
    wb.record(chapter,one,'remove','card',{timestamp:fixed+8000});
    wb.mergeFullSnapshot(snap,true);
    check('E07','旧快照不会复活更新的移出记录',wb.getStats().activeTotal,0);
  }
  {
    const a=device(),b=device();
    miss(a);miss(b,one,fixed+4000,'spell');
    const bs=b.wb.exportFullSnapshot();
    a.wb.mergeFullSnapshot(bs,true);
    const i=a.items()[key];
    check('E08','离线的两端各错一次应合为两错并列入顽固词',
      [i.lapses,a.wb.getTier(i),i.errorTypes.meaning+i.errorTypes.spell],[2,'leech',2]);
  }
  {
    const a=device(),b=device(); miss(a);b.wb.mergeFullSnapshot(a.wb.exportFullSnapshot(),true);
    miss(b,one,fixed+1000);hit(a,'a','spell',fixed+1000);
    const as=a.wb.exportFullSnapshot(),bs=b.wb.exportFullSnapshot();
    a.wb.mergeFullSnapshot(bs,true);b.wb.mergeFullSnapshot(as,true);
    check('E09','相同时间的冲突在两个合并方向上应收敛',a.items()[key].last===b.items()[key].last,true);
    log.at(-1).orders=[a.items()[key].last,b.items()[key].last];
  }
  {
    const s=server(),a=device({net:s.net}),b=device({net:s.net});
    a.wb.saveCloudConfig(config); b.wb.saveCloudConfig(config);
    miss(a);miss(b,two);await a.wb.cloudSyncNow('both');await b.wb.cloudSyncNow('both');
    check('E10','串行双向同步保留两个不同的词',words(s.read()),both);
  }
  {
    const s=server(),a=device({net:s.net}),b=device({net:s.net});
    a.wb.saveCloudConfig(config); b.wb.saveCloudConfig(config);
    miss(a); miss(b,two);
    await Promise.all([a.wb.cloudSyncNow('both'),b.wb.cloudSyncNow('both')]);
    check('E11','两端先读同一版本、再并发保存，云端应保留两个词',words(s.read()),both);
  }
  {
    const s=server(),a=device({net:s.net}),b=device({net:s.net});
    for(const d of [a,b]){d.wb.saveCloudConfig(config);d.boot()}
    await settle();
    miss(a);await a.tick(1300);
    const prior=words(s.read());
    miss(b,two);
    b.doc.visibilityState='hidden';b.emit('visibilitychange');await settle();
    check('E12','两端启动后 A 已上传，B 在防抖期内隐藏，不应覆盖 A 的记录',
      {before:prior,after:words(s.read()),dirty:b.wb.syncStatus().dirty},{before:[key],after:[key],dirty:true});
    b.doc.visibilityState='visible';b.emit('visibilitychange');await settle();
    check('E12b','返回前台时补传且保留两端进度',words(s.read()),both);
    log.at(-1).bRequests=b.calls;
  }
  {
    const s=server(),entered=deferred(),release=deferred();
    const d=device({net:async (url,o)=>{
      if(o.method==='PATCH'){entered.resolve();await release.promise}
      return s.net(url,o);
    }});
    d.wb.saveCloudConfig(config);d.boot();await settle();
    miss(d);await d.tick(1250);await entered.promise;
    miss(d,two,fixed+1300); await d.tick(1260);
    release.resolve();await settle();await d.tick(60000);
    d.doc.visibilityState='hidden';d.emit('visibilitychange');await settle();
    check('E13','慢请求进行中再答错，队列清空前必须把两条记录都上传',
      {local:Object.keys(d.items()).sort(),remote:words(s.read())},{local:both,remote:both});
  }
  {
    const d=device({net:async()=>{throw Error('network unavailable')}});
    d.wb.saveCloudConfig(config);d.boot();await settle();miss(d);await d.tick(1201);
    d.emit('pagehide');await settle();
    const s=server(),r=device({data:d.data,session:d.session,net:s.net});r.boot();await settle();await r.tick(60000);
    check('E14','离线答错后刷新同一已授权标签页，恢复联网应自动补传',
      {local:Object.keys(r.items()),remote:words(s.read())},{local:[key],remote:[key]});
  }
  {
    const d=device();miss(d);d.wb.saveCloudConfig({...config,autoSync:false});
    const snap=d.wb.exportFullSnapshot();
    check('E15','数据备份不携带 Gist 凭据',JSON.stringify(snap).includes(config.gistToken),false);
    for(const compressed of [true,false]){
      const send=device({data:d.data,compressed}),recv=device({compressed});
      const code=await send.wb.generateSyncCode();
      await recv.wb.applySyncCode(code);
      check(compressed?'E16':'E17','同步码在空设备恢复弱词和章节状态',
        [code.slice(0,5),recv.items()[key]?.lapses,recv.get(ck)?.states[one].last],
        [compressed?'WBZ1:':'WBU1:',1,'no']);
    }
  }
  {
    const a=device(),b=device();
    a.set(ck+'-reading',{score:3,total:13,at:'2026-12-30'});
    b.set(ck+'-reading',{score:12,total:13,at:'2027-01-02'});
    a.wb.mergeFullSnapshot(b.wb.exportFullSnapshot(),true);
    check('E18','旧设备合并新阅读成绩，应保留新成绩',a.get(ck+'-reading').score,12);
  }
  {
    const d=device();
    let rejected=false;
    try{d.wb.mergeFullSnapshot({app:'unrelated',version:1,states:{}})}catch{rejected=true}
    check('E19','不相关的备份应拒绝导入且不更新时间',[rejected,d.wb.loadStore().lastCloudSyncAt],[true,0]);
  }
  {
    const old='ielts-ch11-p136-143-mine-v1',legacy={states:{fashion:{level:0,last:'no',due:'2027-01-02',t:fixed}}};
    const s=server(),d=device({net:s.net});
    d.set(old,legacy);d.wb.saveCloudConfig(config);d.boot();await settle();await d.tick(60000);
    check('E20','可从旧版章节的最后一个状态收录错词',d.items()['ch11::fashion']?.lapses,1);
    check('E21','新收录的旧版章节错词仅打开首页也应上云',words(s.read()),['ch11::fashion']);
  }
  {
    const src=device();miss(src);
    const d=device({net:async (url,opt)=>opt.method==='GET'?gist(src.wb.exportFullSnapshot()):reply({},503)});
    d.wb.saveCloudConfig(config);
    let failed=false;try{await d.wb.cloudSyncNow('both')}catch{failed=true}
    check('E22','拉取成功而上传失败不能更新双向同步成功时间',
      [failed,d.wb.loadStore().lastCloudSyncAt>0],[true,false]);
  }
  {
    const d=device({net:async(url,o)=>{
      if(url.includes('?per_page='))return reply([{id:'old',public:false,files:{[fn]:{}}}]);
      if(o.method==='GET')return reply({},503);
      if(o.method==='POST')return reply({id:'extra'});
      throw Error('unexpected request');
    }});
    let result;
    try{result=await d.wb.gistCreate(config.gistToken,()=>true)}catch{result=null}
    check('E23','已发现原 Gist 但拉取失败，不能另建库并悄悄重新绑定',
      {created:d.calls.includes('POST'),reportedSuccess:!!result},{created:false,reportedSuccess:false});
  }
  {
    const d=device({net:async(url,o)=>reply(o.method==='GET'?{protocol:2,capabilities:true}:{protocol:2,ok:false,error:'storage unavailable'})});
    d.wb.saveCloudConfig({provider:'webhook',webhookUrl:'https://script.google.com/macros/s/test/exec',webhookSecret:'dummy-for-testing-only-12345',autoSync:true});
    let ok=false;try{ok=!!(await d.wb.cloudSyncNow('both')).ok}catch{}
    check('E24','Webhook 显式返回业务失败时不得宣告成功',ok,false);
  }
  {
    const s=server(),d=device({net:s.net});d.wb.saveCloudConfig(config);miss(d);
    d.wb.saveCloudConfig({...config,autoSync:false});await d.tick(2000);
    check('E25','关闭自动同步后应取消尚未启动的定时上传',d.calls.includes('PATCH'),false);
  }
  {
    const d=device({failWrites:true});let success;
    try{success=!!miss(d)}catch{success=false}
    check('E26','本地容量不足时必须显式报告保存失败',
      {reportedSuccess:success,saved:!!d.items()[key]},{reportedSuccess:false,saved:false});
  }
  {
    const d=device();miss(d);
    d.wb.record(chapter,one,'mid','card',{timestamp:fixed+1});
    d.wb.record(chapter,one,'mid','card',{timestamp:fixed+2});
    check('E27','按首页和表格的分级规则，一错两次模糊还未达两次错误',
      d.wb.getTier(d.items()[key]),'fragile');
  }
  {
    const d=device();
    const map=catalog.chapters.map(c=>[c.id,c.key]);
    check('E28','编译目录的章节 ID 和存储键与引擎一致',
      JSON.stringify(map)===JSON.stringify(d.wb.KNOWN_CHAPTERS.map(c=>[c.id,c.key])),true);
  }
  {
    const d=device();miss(d);hit(d,'first','spell',fixed+10);hit(d,'second','meaning',fixed+20);
    const iv=d.items()[key].interval;
    hit(d,'second','meaning',fixed+30);
    check('E29','同轮重复反馈不应把已毕业词的复习间隔再次放大',d.items()[key].interval,iv);
  }
  {
    const s=server(),d=device({net:s.net});d.wb.saveCloudConfig(config);d.boot();await settle();
    miss(d);await d.tick(1199);
    const before=words(s.read());await d.tick(1);
    check('E30','正常防抖完成后主动上传一次，含新答错的词',
      [before,words(s.read()),d.calls.filter(m=>m==='PATCH').length],[[],[key],1]);
  }
  {
    const a=device(),b=device();
    miss(a);miss(a,one,fixed+500);
    hit(a,'1','spell',fixed+1500);
    hit(a,'2','meaning',fixed+2500);
    b.wb.mergeFullSnapshot(a.wb.exportFullSnapshot(),true);
    miss(b,one,fixed+4000);
    hit(a,'3','meaning',fixed+5000);
    a.wb.mergeFullSnapshot(b.wb.exportFullSnapshot(),true);
    const it=a.items()[key];
    check('E31','两端共享两连对后，B 答错再由 A 答对一次，合并后不得沿用错误之前的连对毕业',
      [it.lapses,it.streak,it.activePass,it.graduated],[3,1,0,false]);
  }
  {
    const d=device();
    d.env.WB_CATALOG=catalog;
    const legacyKey='ielts-ch5-p54-59-mine-v1';
    const item=device().wb.record('ch5a','issue','no','meaning',{timestamp:fixed}).item;
    delete item.log;
    const old={...item,id:'ch5::issue',ch:'ch5',chKey:legacyKey,lapses:3};
    d.set('ielts-weakbook-v1',{items:{[old.id]:old},version:1});
    const result=d.wb.scanOriginChapters();
    check('E32','带有原章节键的 ch5::issue 应迁入 5A 并保留错次',
      [Object.keys(result.items),result.items['ch5a::issue']?.lapses],[['ch5a::issue'],3]);
    const other=device();other.env.WB_CATALOG=catalog;
    other.set('ielts-weakbook-v1',{items:{[old.id]:{...old,chKey:'ielts-ch5-v1'}},version:1});
    check('E33','缺少正式存储键的旧 issue 记录，攻坚页可通过词表恢复',
      Object.keys(other.wb.scanOriginChapters().items),['ch5a::issue']);
  }
  {
    const d=device();d.env.WB_CATALOG=catalog;
    const shadow='ielts-ch5-v1';
    d.set(shadow,{states:{issue:{last:'no',level:0,t:fixed,due:'2027-01-02'}}});
    d.wb.scanOriginChapters();
    const saved=!!d.get(shadow)?.states?.issue || !!d.get('ielts-ch5-p54-59-mine-v1')?.states?.issue || !!d.items()['ch5a::issue'];
    check('E34','如果旧缓存是唯一副本，迁移应保留或归档其中的状态',saved,true);
  }
  {
    const a=device(),b=device();miss(a);
    const snap=a.wb.exportFullSnapshot();snap.weakbook.items[key].graduated=true;
    b.wb.mergeFullSnapshot(snap,true);
    check('E35','干净设备首次导入也应重验毕业条件，拒绝零连对的毕业记录',
      b.items()[key]?.graduated===true,false);
  }
  {
    const a=device(),b=device();miss(a);
    const snap=a.wb.exportFullSnapshot();snap.weakbook.items[key].ease='2.05';
    let allowed=true;
    try{b.wb.mergeFullSnapshot(snap,true)}catch{allowed=false}
    check('E36','备份内的易度若为字符串，应拒绝或规范化后再保存',
      allowed && typeof b.items()[key]?.ease==='string',false);
  }
  {
    const d=device(),k='ielts-ch11-p136-143-mine-v1';
    d.boot();
    d.set(k,{states:{fashion:{level:0,last:'no',t:fixed,due:'2027-01-02'}}});
    d.emit('storage',{key:k});
    d.set(k,{states:{fashion:{level:1,last:'ok',t:fixed+5000,due:'2027-01-03'}}});
    d.wb.scanOriginChapters();
    check('E37','本站标签页开启时，能从旧章节存储事件收录纠正前的错误',
       d.items()['ch11::fashion']?.lapses||0,1);
  }
  console.log('学习与同步回归通过',log.filter(x=>x.pass).length,'/',log.length);
  if (log.some(r=>!r.pass)) console.error(log.filter(r=>!r.pass));
  if(log.some(r=>!r.pass))process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=2});
