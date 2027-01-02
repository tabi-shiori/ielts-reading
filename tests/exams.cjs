// Run with node tests/exams.cjs. All devices, backups and cloud writes are synthetic.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
const {root,catalog,device,server,config,fixed}=require('./harness.cjs');
const {fakeSpreadsheet}=require('./sheets.cjs');
function init(opts) {
  const d=device(opts);
  for (const name of ['davies','model','practice']) {
    const f=path.join(root,'exams',name+'.js');
    vm.runInNewContext(fs.readFileSync(f,'utf8'),d.env,{filename:f});
  }
  d.book=d.env.ExamBook;
  d.list=scope=>d.book.list(d.book.build(),scope);
  d.word=w=>d.list().find(r=>r.key===d.wb.examKey(w));
  d.add=(word,source='剑雅 22 · T1 · P2')=>d.wb.updateExam({note:{word,source,zh:'积聚',context:'We [amassed] a collection.'}});
  d.miss=(word,roundId)=>d.wb.record('exam',word,'no','meaning',{syncChapter:true,roundId});
  return d;
}

async function checks() {
  const d=init(), entries=d.list(), active=entries.filter(x=>x.active);
  assert.equal(entries.length,76);
  assert.equal(active.length,76);
  assert.ok(entries.every(w=> !('extra' in w) && !('optional' in w) && w.syn));
  assert.equal(new Set(entries.map(r=>r.key)).size,76);
  assert.equal(d.wb.KNOWN_CHAPTERS.length,catalog.totalChapters);
  assert.equal(d.wb.resolveChapter('exam').key,d.wb.EXAM.key);
  for(const r of entries) {
    const m=d.book.toReview(r);
    assert.equal(m.id,'exam::'+r.key);
    assert.equal(new Set(r.opts).size,4);
    assert.equal(new Set(r.options.map(d.wb.examKey)).size,4);
    assert.equal(m.cloze.s.replace('___',m.cloze.form),m.cloze.full);
    assert.ok(r.zh && r.ipa && r.note && r.translation && r.exampleZh && r.records.every(x=>x.context));
    for(const link of [m.audio,m.exAudio])assert.ok(fs.statSync(path.resolve(root,'review',link)).size>1000);
    if(r.syn) {
      assert.equal(new Set([r.word,...r.syn.others]).size,4);
      assert.ok(r.syn.others.every(w=>active.some(v=>v.word===w)));
    }
  }
  assert.equal(d.word('amass').count,3);
  assert.equal(d.book.lookupKey('AMASSED'),'amass');
  assert.equal(d.book.lookupKey('shipped'),'ship');
  assert.equal(d.book.lookupKey('shipping'),'shipping');
  assert.equal(d.book.lookupKey('if not'),'if not');
  assert.equal(d.book.lookupKey('art galleries'),'art gallery');
  assert.ok(!d.book.match('amassed',d.word('amass')));
  assert.equal(d.word('ship').count,1);
  assert.notEqual(d.word('ship').key,d.word('shipping').key);
  assert.ok(d.book.match("beyond one's means",d.word('beyond one’s means')));
  assert.ok(d.book.match("if not ... then ...",d.word('if not … then …')));
  assert.ok(d.book.match('ART GALLERIES',d.word('art gallery'),true));
  assert.ok(!d.book.match('art gallery',d.word('art gallery'),true));
  assert.ok(!d.book.match('assume',d.word('amass')));
  console.log('✓ 76 in one list, correct contexts, clozes, variants, recorded audio and synonym choices');
  d.wb.updateExam({include:['mining']});
  d.miss('MINING','round1');
  d.miss('mining','round1');
  assert.equal(d.items()['exam::mining'].lapses,1);
  d.miss('mining','round2');
  assert.equal(d.wb.getStats().leech,1);
  assert.equal(d.word('mining').count,1);
  d.wb.updateExam({exclude:['mining']});
  assert.equal(d.wb.getStats().leech,1);
  assert.ok(d.word('mining').active);
  d.wb.updateExam({include:['mining']});
  assert.equal(d.wb.getStats().leech,1);
  assert.equal(d.items()['exam::mining'].lapses,2);
  console.log('✓ old switches ignored, preserved history and per-round scoring independent of source count');
  const both=init();
  const mixed=both.env.ExamPractice, deck=mixed.createDecks();
  const opts={scope:'all',view:'learn',type:'meaning',range:'pending',amount:'10'};
  const statuses=()=>both.get(both.wb.EXAM.key)?.states||{};
  const makePlan=(overrides={})=>deck.plan(both.list(),statuses(),{...opts,...overrides});
  const firstPlan=makePlan(), firstDraw=deck.draw(firstPlan,statuses());
  assert.equal(firstDraw.length,10);
  // A user may leave after the first answer. The other nine were never submitted.
  deck.commit(firstPlan,[firstDraw[0]]);
  assert.equal(makePlan().unseen,75);
  const results=entries.slice(3).map(w=>({word:w.word,result:'ok',modality:'meaning'}));
  both.wb.recordBatch('exam',results,{syncChapter:true,roundId:'initial'});
  for(const type of ['meaning','reverse','listen','syn','spell','cloze','typed']){
    const p=makePlan({type,view:'test'});
    assert.equal(p.count,3);
    assert.equal(p.remaining,3);
    assert.deepEqual([...deck.draw(p,statuses())].map(w=>w.key).sort(),[...entries.slice(0,3)].map(w=>w.key).sort());
  }
  both.setTime(fixed+31*86400000);
  assert.equal(makePlan({type:'listen'}).count,3);
  both.wb.recordBatch('exam',entries.slice(0,3).map(w=>({word:w.key,result:'ok',modality:'listen'})),{syncChapter:true,roundId:'rest'});
  assert.equal(makePlan().count,0);
  assert.equal(makePlan({view:'test'}).count,0);
  assert.equal(makePlan({range:'all',amount:'all'}).count,76);
  // Even an old "switched off" item should be available on another device.
  both.wb.updateExam({exclude:['mining','precise','if not … then …','Old Master']});
  both.miss('mining','lapse-a');
  both.miss('mining','lapse-b');
  assert.equal(makePlan({range:'missed'}).count,1);
  assert.equal(both.wb.getStats().leech,1);
  const oldSnap=both.wb.exportFullSnapshot();
  const passed=both.wb.record('exam','mining','ok','meaning',{roundId:'first-success',syncChapter:true});
  assert.equal(passed.justGraduated,true);
  assert.equal(both.wb.getStats().activeTotal,0);
  assert.equal(both.wb.isItemDue(passed.item,'2099-01-01'),false);
  assert.equal(passed.item.activePass,0);
  const fresh=init();
  fresh.setTime(fixed+32*86400000);
  fresh.wb.mergeFullSnapshot(both.wb.exportFullSnapshot());
  fresh.wb.mergeFullSnapshot(oldSnap);
  const saved=fresh.get(fresh.wb.EXAM.key).states;
  assert.equal(fresh.list().filter(w=>w.active).length,76);
  assert.equal(fresh.list().filter(w=>mixed.mastered(saved[w.key])).length,76);
  assert.equal(fresh.items()['exam::mining'].lapses,2);
  assert.equal(fresh.wb.getStats().activeTotal,0);
  // Disk data from the previous release may still have graduated=false.
  const stale=fresh.wb.loadStore();
  stale.items['exam::mining'].graduated=false;
  fresh.set(fresh.wb.WB_KEY,stale);
  assert.equal(fresh.wb.getStats().activeTotal,0);
  fresh.wb.record('exam','mining','pin','card');
  assert.equal(fresh.wb.getStats().activeTotal,1);
  fresh.wb.record('exam','mining','ok','card',{syncChapter:true,roundId:'pinned-check'});
  assert.equal(fresh.wb.getStats().activeTotal,0);
  for(const modality of ['meaning','listen','spell','syn','cloze','card']){
    fresh.miss('fortune','bad-'+modality);
    const result=fresh.wb.record('exam','fortune','ok',modality,{syncChapter:true,roundId:'good-'+modality});
    assert.equal(result.justGraduated,true);
    assert.equal(fresh.wb.getStats().activeTotal,0);
  }
  assert.equal(fresh.wb.requiredActive({ch:'ch15a'}),1);
  assert.equal(fresh.wb.requiredStreak({ch:'ch15a',lapses:2}),3);
  console.log('✓ 73 passed → exactly 3 targets across modes, zero after completion, one correct retry, sync and opt-in review');
  // The same-clock case is not an offline tie: this device already saw the lapse.
  const source=init(), dest=init();
  source.miss('fortune','first-device');
  dest.wb.mergeFullSnapshot(source.wb.exportFullSnapshot());
  dest.wb.record('exam','fortune','ok','listen',{syncChapter:true,roundId:'second-device'});
  source.wb.mergeFullSnapshot(dest.wb.exportFullSnapshot());
  assert.equal(source.items()['exam::fortune'].graduated,true);
  assert.equal(source.get(source.wb.EXAM.key).states.fortune.last,'ok');
  const first=init(), second=init();
  const original=first.add('Amass');
  second.add('AMASS','剑雅23 Test 2');
  first.add('conference center');
  first.add('BE   GEARED TOWARDS');
  second.add('  AMASS  '.trim());
  first.wb.updateExam({include:['routinely']});
  second.wb.updateExam({include:['acquire']});
  first.miss('impressionist','turn1');
  second.miss('Impressionist','turn1');
  const a=first.wb.exportFullSnapshot(), b=second.wb.exportFullSnapshot();
  first.wb.mergeFullSnapshot(b);
  first.wb.mergeFullSnapshot(b);
  second.wb.mergeFullSnapshot(a);
  second.wb.mergeFullSnapshot(a);
  for (const side of [first,second]) {
    assert.equal(side.word('amass').count,6);
    assert.equal(side.word('amass').sources.length,3);
    assert.equal(side.word('conference centre').count,2);
    assert.equal(side.word('be geared toward').count,2);
    assert.equal(side.list().length,76);
    assert.equal(side.list().filter(x=>x.active).length,76);
    assert.equal(side.items()['exam::impressionist'].lapses,2);
  }
  first.wb.updateExam({forget:original,exclude:['routinely']});
  first.wb.mergeFullSnapshot(a);
  assert.ok(first.word('routinely').active);
  assert.equal(first.word('amass').count,5);
  const restored=init();
  await restored.wb.applySyncCode(await first.wb.generateSyncCode());
  assert.equal(restored.word('amass').count,5);
  assert.equal(restored.items()['exam::impressionist'].lapses,2);
  const before=JSON.stringify(restored.wb.exportFullSnapshot());
  for(const v of [{notes:{aa:{}},choices:{}},{notes:{},choices:{active:{t:fixed,on:'yes'}}},
     {notes:{unsafe:{t:fixed,word:'bad',zh:'<img>',source:'test'}},choices:{}}]) {
    assert.throws(()=>restored.wb.mergeFullSnapshot({...a,weakbook:{...a.weakbook,exam:v}}));
    assert.equal(JSON.stringify(restored.wb.exportFullSnapshot()),before);
  }
  console.log('✓ two offline writers, repeated snapshots, deletions, compressed import and invalid input rollback');
  const cloud=server(), laptop=init({net:cloud.net}), phone=init({net:cloud.net});
  laptop.wb.record('ch15a','authority','no','meaning',{syncChapter:true});
  laptop.add('authority');
  laptop.miss('authority','test-round');
  laptop.wb.updateExam({include:['mining']});
  await laptop.wb.connectCloud(config);
  phone.add('authority','第二张卷子');
  await phone.wb.connectCloud(config);
  await laptop.wb.cloudSyncNow();
  await phone.wb.cloudSyncNow('pull');
  for(const side of [laptop,phone]){
    assert.equal(side.word('authority').count,2);
    assert.equal(side.word('authority').sources.length,2);
    assert.ok(side.word('mining').active);
    assert.equal(side.items()['exam::authority'].lapses,1);
    assert.equal(side.items()['ch15a::authority'].lapses,1);
    assert.equal(side.get('ielts-exam-v1').states.authority.last,'no');
    assert.equal(side.wb.syncStatus().dirty,false);
  }
  console.log('✓ two-device Gist, legacy data and manual words sync separately from textbook namesakes');
  const sheet=fakeSpreadsheet();
  const one=init({net:sheet.net}), two=init({net:sheet.net});
  for (const side of [one,two]) {
    side.wb.saveCloudConfig(sheet.cfg);
    side.add('amass',side===one?'模拟试卷 A':'模拟试卷 B');
    side.miss('amass','independent-round');
  }
  one.wb.updateExam({include:['mining']});
  two.wb.updateExam({include:['precise']});
  await Promise.all([one.wb.cloudSyncNow(),two.wb.cloudSyncNow()]);
  await Promise.all([one.wb.cloudSyncNow('pull'),two.wb.cloudSyncNow('pull')]);
  assert.equal(sheet.state.conflicts,1);
  for (const side of [one,two]) {
    assert.equal(side.word('amass').count,5);
    assert.equal(side.items()['exam::amass'].lapses,2);
    assert.equal(side.list().filter(x=>x.active).length,76);
  }
  console.log('✓ concurrent Sheets revision conflict, merged sources and selection, correct number of lapses');
}
checks().catch(e=>{console.error(e);process.exitCode=1});
