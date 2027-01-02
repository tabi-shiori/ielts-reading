(function () {
  'use strict';
  const WB = window.IELTSWeakbook;
  const book = window.ExamBook;
  const $ = s => document.querySelector(s);
  const panel = $('#panel');
  const esc = v => String(v ?? '').replace(/[<>&"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icon = id => '<svg class="ico" aria-hidden="true"><use href="#'+id+'"/></svg>';
  const audio = (w,kind='word',label='朗读') => '<button type="button" class="audio" data-say="'+esc(w.key)+'" data-kind="'+kind+'" aria-label="'+label+'">'+icon('sound')+'</button>';
  const marked = v => esc(v).replace(/\[([^\]]+)\]/g,'<mark>$1</mark>');
  const asOption = (v,text,current) => '<option value="'+esc(v)+'"'+(v===current?' selected':'')+'>'+esc(text)+'</option>';
  const chip = (name,value,label,on) => '<button class="chip" data-'+name+'="'+esc(value)+'" aria-pressed="'+on+'">'+esc(label)+'</button>';
  const {mastered,missed,shuffle,createDecks}=window.ExamPractice;
  const decks=createDecks();
  const day = () => {
    const dt=new Date();
    return new Date(+dt-dt.getTimezoneOffset()*60000).toISOString().slice(0,10);
  };
  const player = new Audio();
  player.preload = 'none';
  let soundId=0;
  function stop() {
    player.pause(); soundId++;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }
  function say(w,kind,slow=false) {
    if (!w) return;
    stop();
    const seq=soundId;
    const rate=slow ? .76 : 1;
    const text=kind==='example' ? book.strip(w.example) : w.word;
    const src=kind==='example' ? w.exAudio : w.audio;
    const fallback=()=>{
      if (seq!==soundId) return;
      if (!('speechSynthesis' in window)) return toast('本机没有可用的英语朗读。');
      const u=new SpeechSynthesisUtterance(text);
      u.lang='en-GB'; u.rate=rate*.93;
      speechSynthesis.speak(u);
    };
    if (!src) return fallback();
    player.src=src; player.playbackRate=rate;
    player.play().catch(fallback);
  }
  let timer;
  function toast(message) {
    const el=$('#toast');
    el.textContent=message; el.classList.add('show');
    clearTimeout(timer);
    timer=setTimeout(()=>el.classList.remove('show'),3000);
  }
  function notice(err) {
    const box=$('dialog[open] .saveNotice');
    if (box) box.textContent=err.message;
    else toast('未能保存，请重试。'+err.message);
  }
  const modes={
    reverse:['看中文选英文','根据中文辨认词头','choice','meaning'],
    meaning:['看英文选中文','结合原文辨义','book','meaning'],
    listen:['听发音选词','听英音辨认单词','listen','listen'],
    spell:['看中文拼英文','默写词头或短语','pen','spell'],
    syn:['同义替换','从英文释义找词','swap','syn'],
    cloze:['真实语境填空','根据例句选择词形','gap','cloze'],
    typed:['语境手填','写出句中词形','pen','cloze'],
    card:['翻卡复习','回想后再看释义','book','card']
  };
  const defaults=window.ExamPapers[0];
  let store, index, states, rows, pool, allRows, today;
  let scope=defaults.id, view='learn', mode='reverse', filter='active', query='', hide=false;
  let range='pending', amounts={learn:'20',test:'all'};
  let round=null, focusedWord='', pendingReload=false;
  const status=w=>states[w.key];
  const passed=w=>mastered(status(w));
  const weak=w=>missed(status(w));
  const weakIt=w=>store.items[WB.makeId(WB.EXAM.id,w.key)];
  const due=w=>!!status(w) && status(w).due<=today;
  const getRow=k=>rows.find(r=>r.key===k) || allRows.find(r=>r.key===k);
  function refreshData() {
    store=WB.scanOriginChapters();
    states=JSON.parse(localStorage.getItem(WB.EXAM.key)||'{}').states || {};
    index=book.build(store);
    if (scope!=='all' && !index.sources.has(scope)) scope='all';
    allRows=book.list(index);
    rows=scope==='all' ? allRows : book.list(index,scope);
    pool=rows.filter(r=>r.active);
    today=day();
  }
  function cloud(s=WB.syncStatus()) {
    $('#cloud').textContent=s.label+' ↗';
    $('#cloud').dataset.state=s.dirty?'dirty':s.ready?'ready':'';
  }
  function metrics() {
    const source=index.sources.get(scope);
    $('#scope').innerHTML=[...index.sources.values()].map(s=>asOption(s.id,s.label,scope)).join('')+
      asOption('all','全部真题 · 混合考核',scope);
    $('#paperTitle').textContent=source ? source.title || source.label : '全部真题';
    $('#paperTitle').lang=source?.title?'en':'zh';
    $('#paperInfo').textContent=(source?.pages ? '第 '+source.pages+' 页 · ' : source?'':index.sources.size+' 份来源 · ')+
      pool.length+' 个词和搭配'+(scope==='all'?' · 同词只计一次':'');
    $('.hero img').hidden=!!source?.manual;
    const done=pool.filter(passed).length;
    $('#included').textContent=pool.length;
    $('#trained').textContent=done;
    $('#remaining').textContent=pool.length-done;
    $('#weakCount').textContent=pool.filter(weak).length;
    $('#mastery').max=pool.length || 1;
    $('#mastery').value=done;
    cloud();
  }
  function focusTop() {
    panel.focus({preventScroll:true});
    panel.scrollIntoView({block:'start',behavior:'instant'});
  }
  function draw() {
    refreshData();
    metrics();
    if (round) return;
    document.body.classList.remove('running');
    $('#add').disabled=false; pendingReload=false;
    $('#summary').hidden=$('#nav').hidden=false;
    for (const b of document.querySelectorAll('#nav button')) {
      if (b.dataset.view===view) b.setAttribute('aria-current','page');
      else b.removeAttribute('aria-current');
    }
    if (view==='learn') learn();
    else if (view==='test') testHome();
    else if (view==='review') review();
    else vocabulary();
  }
  function switchView(next) {
    stop(); round=null;
    // A full re-test is opt-in each time the learner changes tabs.
    if (next!==view) range='pending';
    if (['passed','pending','weak','list','repeat'].includes(next)) {
      view='list'; filter=next==='list'?'active':next; query='';
    } else view=next;
    draw();
  }
  function currentPlan() {
    const type=view==='test'?'meaning':mode;
    return decks.plan(pool,states,{scope,view,type,range,amount:amounts[view]});
  }
  function rangeControls() {
    return '<div class="options"><span class="label">范围</span><div class="chips">'+
      [['pending','未掌握'],['missed','不会 / 模糊'],['all','全部词']].map(([k,l])=>chip('range',k,l,range===k)).join('')+
      '</div></div>';
  }
  function launchControls(p) {
    const full=view==='test';
    const size=amounts[view];
    const notes=[];
    if (p.candidates<pool.length) {
      notes.push((p.type==='syn'?'有同义替换的词':'有填空例句的词')+'共 '+p.candidates+' 个。');
    }
    if (!p.candidates) notes.push('请切换题型或试卷。');
    else if (!p.remaining) {
      notes.push(range==='missed'?'当前没有不会或模糊的词。':
        (p.candidates===pool.length?'全部 '+pool.length+' 个词都已掌握。':'这个题型的词都已掌握。'));
      if (range==='pending' && pool.some(w=>!passed(w))) notes.push('还有未掌握的词，可以切换题型继续。');
    } else if (range==='pending') {
      notes.push('还剩 '+p.remaining+' 个未掌握。答对一次，各题型都跳过。');
    } else if (range==='missed') {
      notes.push('只练上次答错或标为模糊的 '+p.remaining+' 个词。');
    } else {
      notes.push(size==='all'?'主动重测本范围全部词，包含已掌握的词。':
        '含已掌握的词。'+(p.restart?'已全部测过，可开启新一轮。':'本轮还有 '+p.unseen+' 个词未测。'));
    }
    const title=full?'开始测验':'开始练习';
    const action=p.count?'<button class="btn" data-start="'+view+'">'+title+' · '+p.count+' 题 '+icon('arrow')+'</button>':
      p.candidates && range!=='all' ? '<button class="ghost" data-range="all">切换到全部词</button>':'';
    return '<div class="options"><span class="label">题量</span><div class="chips">'+
      ['10','20','40','all'].map(v=>chip('amount',v,v==='all'?'全部':v+' 题',size===v)).join('')+'</div></div>'+
      '<div class="actions"><span class="quiet" id="planInfo" aria-live="polite">'+notes.join('')+'</span>'+action+'</div>';
  }
  function learn() {
    const m=mode==='typed'?'cloze':mode;
    panel.innerHTML='<div class="box study">'+rangeControls()+
      '<div class="modegrid">'+['reverse','meaning','listen','spell','syn','cloze'].map(k=>{
        const [title,help,symbol]=modes[k];
        return '<button class="tile" data-mode="'+k+'" aria-pressed="'+(m===k)+'">'+icon(symbol)+
          '<span><strong>'+title+'</strong><small>'+help+'</small></span>'+
          (m===k?'<span class="tick">'+icon('check')+'</span>':'')+'</button>';
      }).join('')+'</div>'+
      (m==='cloze'?'<div class="options"><span class="label">作答</span><div class="chips">'+
        chip('mode','cloze','四选一',mode==='cloze')+chip('mode','typed','手填词形',mode==='typed')+'</div></div>':'')+
      launchControls(currentPlan())+'</div>'+
      '<div class="row spread tally"><span>答错或标为模糊的词自动记入薄弱词本。</span><a href="../review/#exam">真题薄弱词 ↗</a></div>';
  }
  function testHome() {
    panel.innerHTML='<div class="box study"><h3>词义大测验</h3>'+
      '<p class="quiet">看英文选中文，交卷后统一评分。可以一次考完，也可以按题量继续。</p>'+
      rangeControls()+launchControls(currentPlan())+'</div>';
  }
  function review() {
    const groups=[
      ['due','今日到期',pool.filter(due),'按上一次作答时间和掌握程度安排。'],
      ['weak','不会 / 模糊',pool.filter(weak),'只练上次答错或标为模糊的词。'],
      ['passed','已掌握',pool.filter(passed),'主动抽查已通过的词。答错或标为模糊后，这个词会重新进入「未掌握」。'],
      ['repeat','多次遇到',pool.filter(w=>w.count>1),'出现次数来自试卷记录，与答题次数分开。'],
      ['all','全部词',pool,'重新抽查当前试卷中的词，包含已掌握的词。']
    ];
    panel.innerHTML='<p class="tally">间隔复习由你主动选择。已掌握的词即使到期，也不会自动回到「未掌握」。</p>'+
      groups.map(([key,title,items,help])=>
      '<div class="box deck"><h3>'+title+' · '+items.length+'</h3><p class="quiet">'+help+'</p>'+
      (items.length?'<div class="row">'+['card','spell','meaning'].map((k,i)=>'<button class="'+(i?'ghost':'btn')+' small" data-review="'+key+'" data-type="'+k+'">'+modes[k][0]+'</button>').join('')+'</div>':'')+'</div>'
    ).join('')+'<p class="tally">真题错词答对一次就从待练队列移入已攻克档案。<a href="../review/#exam">进入攻坚中心 ↗</a></p>';
  }
  function listMatches(w) {
    if (!w.active) return false;
    if (filter==='weak') return weak(w);
    if (filter==='passed') return passed(w);
    if (filter==='pending') return !passed(w);
    if (filter==='repeat') return w.count>1;
    if (filter==='new') return !status(w);
    if (filter==='due') return due(w);
    return true;
  }
  function vocabulary() {
    panel.innerHTML='<section class="tools"><div class="chips">'+
      [['active','全部词'],['pending','未掌握'],['passed','已掌握'],['new','未练'],['weak','不会 / 模糊'],['due','今日到期'],['repeat','多次遇到']].map(([k,l])=>chip('filter',k,l,k===filter)).join('')+
      '</div><input type="search" id="search" placeholder="搜索词头、中文、试卷或搭配" aria-label="搜索生词" value="'+esc(query)+'"></section>'+
      '<div class="row spread" id="listTools"></div><div class="collection" id="wordList"></div>';
    $('#search').oninput=e=>{query=e.target.value;listItems();};
    listItems();
  }
  function listItems() {
    const q=WB.examKey(query);
    const list=rows.filter(w=>listMatches(w) && (!q || w.key===book.lookupKey(q) ||
      [w.key,w.zh,w.syn?.prompt,...w.records.flatMap(r=>[r.label,r.title,r.zh,book.strip(r.context)])]
        .some(s=>WB.examKey(s).includes(q))));
    $('#listTools').innerHTML='<span class="tally">共 <b>'+list.length+'</b> 词</span><div class="row">'+
      '<button class="link" data-hide>'+ (hide?'显示释义':'隐藏释义')+'</button></div>';
    $('#wordList').innerHTML=list.map(w=>{
      const s=status(w);
      const state=s ? '<span class="tag '+s.last+'">'+({ok:'会',mid:'模糊',no:'不会'}[s.last] || '')+'</span>':'';
      return '<div class="item">'+audio(w)+
        '<button class="entry" data-word="'+esc(w.key)+'"><span class="en" lang="en">'+esc(w.word)+'</span>'+state+
        (hide?'':'<span class="def">'+esc((w.pos?w.pos+' ':'')+w.zh)+'</span>')+
        '<span class="quiet">'+esc(w.sourceLabel)+(w.page?' · p.'+esc(w.page):'')+' · 出现 '+w.count+' 次'+(w.sources.length>1?' · '+w.sources.length+' 处来源':'')+'</span></button>'+
        '<button class="link" data-word="'+esc(w.key)+'">词卡 ›</button></div>';
    }).join('') || '<p class="empty">当前范围没有符合条件的词。</p>';
  }

  function soundRow(w) {
    return '<div class="row soundrow">'+(w.ipa?'<span class="ipa">/'+esc(w.ipa)+'/</span>':'')+
      audio(w)+'<button class="link" data-say="'+esc(w.key)+'" data-kind="slow">慢读</button>'+
      '<small>'+(w.audio?'英音':'设备朗读')+'</small></div>';
  }
  function cardBody(w,editable) {
    const it=weakIt(w), s=status(w);
    const records=w.records.slice().sort((a,b)=>Number(b.sourceId===scope)-Number(a.sourceId===scope));
    return soundRow(w)+
      '<p class="defline"><small>'+esc(w.pos)+'</small>'+esc(w.zh)+'</p>'+
      (w.syn?'<p class="paraphrase">语境同替　<span class="en" lang="en">'+esc(w.syn.prompt)+'</span></p>':'')+
      (w.note?'<p class="tip">'+esc(w.note)+'</p>':'')+
      (w.example && !w.manual?'<div class="examples"><b class="quiet">学习例句</b><p class="en" lang="en">'+marked(w.example)+' '+audio(w,'example','听例句')+'</p>'+
        '<p class="quiet">'+esc(w.exampleZh)+'</p></div>':'')+
      '<section class="sources"><div class="row spread"><h3>出现 '+w.count+' 次 · '+w.sources.length+' 份来源</h3>'+
      (editable?'<button class="link" data-again="'+esc(w.key)+'">＋ 又遇到了</button>':'')+'</div>'+
      records.map(r=>'<div class="quote"><div class="quiet">'+esc(r.label)+(r.page?' · p.'+esc(r.page):'')+(r.id?' · 手记':'')+'</div>'+
        (r.title?'<div class="quiet">'+esc(r.title)+'</div>':'')+
        (r.context?'<p class="en" lang="en">'+marked(r.context)+'</p>':'')+
        '<p>'+esc(r.translation || r.zh)+'</p>'+
        (r.zh!==w.zh && r.translation?'<p class="quiet">当时的词义　'+esc(r.zh)+'</p>':'')+
        (editable && r.id?'<button class="link danger" data-forget="'+esc(r.id)+'">撤销这次手记</button>':'')+'</div>').join('')+
      '</section><p class="quiet">'+(it?'答错 '+it.lapses+' 次 · 模糊 '+it.hesitations+' 次　':'')+(s?(passed(w)?'已掌握 · 可选复习 ':'下次复习 ')+esc(s.due):'还未练习')+'</p>';
  }
  function marks(attr) {
    return '<div class="marks">'+[['ok','会','green'],['mid','模糊','amber'],['no','不会','red']].map(([k,label,c])=>
      '<button class="btn '+c+'" data-'+attr+'="'+k+'">'+label+'</button>').join('')+'</div>';
  }
  function showCard(key,readOnly=false) {
    const w=getRow(key);
    if (!w) return toast('没有找到这个词，请检查试卷范围。');
    focusedWord=key;
    $('#card').innerHTML='<div class="cardTop"><h2 class="headword" lang="en">'+esc(w.word)+'</h2><button class="close" data-close aria-label="关闭">×</button></div>'+
      cardBody(w,!readOnly)+'<p class="saveNotice danger" role="alert"></p>'+
      (!readOnly && w.active?marks('mark'):'');
    if (!$('#detail').open) $('#detail').showModal();
    $('#detail').scrollTop=0;
  }
  function editor(w) {
    if ($('#detail').open) $('#detail').close();
    const form=$('#entryForm');
    form.reset();
    $('#editError').textContent='';
    $('#origin').innerHTML=[...index.sources.values()].map(s=>asOption(s.id,s.label,scope)).join('')+
      asOption('+','＋ 新增试卷来源',scope==='all'?'+':'');
    $('#word').value=w?.word || '';
    $('#gloss').value=w?.zh || '';
    $('#gloss').dataset.auto=w?.zh || '';
    setSourceField(); identify();
    $('#editor').showModal();
    $('#editor').scrollTop=0;
    (w?$('#origin'):$('#word')).focus();
  }
  function setSourceField() {
    const add=$('#origin').value==='+';
    $('#newSrc').hidden=!add; $('#srcText').required=add;
  }
  function identify(){
    const key=book.lookupKey($('#word').value);
    const w=allRows.find(r=>r.key===key);
    const field=$('#gloss');
    if (!field.value || field.value===field.dataset.auto) {
      field.value=field.dataset.auto=w?.zh || '';
    }
    $('#known').textContent=w?'已收录 '+w.word+'，出现 '+w.count+' 次。本次只追加来源和语境。':'';
    $('#save').textContent=w?'记录这次出现':'保存并加入考核';
  }
  $('#word').oninput=identify;
  $('#origin').onchange=setSourceField;
  $('#entryForm').onsubmit=e=>{
    e.preventDefault();
    if ($('#save').disabled) return;
    const id=$('#origin').value;
    const source=id==='+'?$('#srcText').value.trim():index.sources.get(id)?.label;
    const form=$('#word').value.trim().replace(/\s+/g,' ');
    const existing=allRows.find(r=>r.key===book.lookupKey(form));
    const word=existing?.word || form;
    const zh=$('#gloss').value.trim();
    let context=$('#context').value.trim().replace(/\s+/g,' ');
    if (WB.examKey(form)!==WB.examKey(word)) {
      context=context ? book.annotate(context,form) : '['+form+']';
    }
    const syn=$('#synonym').value.trim();
    const page=$('#page').value.trim();
    const fail=message=>{$('#editError').textContent=message;};
    if (!WB.validExamWord(word)) return fail('请输入英文单词或短语，最长 120 个字符。');
    if (!zh || !book.sourceKey(source)) return fail('请填写中文释义和试卷来源。');
    if (page && !/^\d{1,5}([–-]\d{1,5})?$/.test(page)) return fail('页码可填 5 或 5–6。');
    if (/[\[\]]/.test(context) && (!/^[^\[\]]*\[[^\[\]]+\][^\[\]]*$/.test(context) || !book.first(context).trim())) return fail('请只用一对 [ ] 标明填空位置。');
    if (syn && (WB.examKey(syn)===WB.examKey(word) || !/[a-z]/i.test(syn))) return fail('请填另一个英文同义词或短语。');
    try {
      $('#save').disabled=true;
      const saved=WB.updateExam({note:{word,zh,source,page,context,syn}});
      $('#editor').close();
      refreshData();
      const key=WB.examKey(word);
      const w=allRows.find(v=>v.key===key);
      scope=w.records.find(r=>r.id===saved).sourceId;
      view='list'; query=key; filter='active';
      draw();
      toast(w.count>1?'已合并到 '+w.word+' · 共出现 '+w.count+' 次':'已加入考核 · '+w.word);
      focusTop();
    } catch(err) {fail(err.message);}
    finally {$('#save').disabled=false;}
  };
  function forget(id) {
    const w=getRow(focusedWord);
    if (!w || !w.records.some(r=>r.id===id)) return;
    if (!confirm('撤销这次手记？其他来源和答题历史会保留。')) return;
    const last=!w.builtIn && w.count===1;
    WB.updateExam({forget:id,exclude:last?[w.key]:[]});
    draw();
    if (last) $('#detail').close();
    else showCard(w.key);
  }

  // Freeze the question set when a round starts. Sync never erases a typed answer.
  const unique = (a,target) => {
    const used=new Set([WB.examKey(target)]);
    const out=[];
    for (const text of a) {
      const k=WB.examKey(text);
      if (!text || used.has(k)) continue;
      out.push(text); used.add(k);
      if(out.length===3) break;
    }
    return out;
  };
  function question(w,type) {
    let correct, others;
    // A custom source can contain just one entry. Draw foils from other active papers.
    const foils=()=>shuffle(allRows.filter(x=>x.active && x.key!==w.key && x.zh!==w.zh &&
      !x.senses.some(z=>w.senses.includes(z)) && (!w.syn || x.syn?.prompt!==w.syn.prompt)));
    if (type==='meaning') {
      correct=w.opts?.[0] || w.zh;
      others=w.opts?.slice(1) || unique(foils().map(x=>x.zh),correct);
    } else if (type==='listen' || type==='reverse') {
      correct=w.word;
      others=unique(foils().map(x=>x.word),correct);
    } else if (type==='syn') {
      correct=w.word;
      others=w.syn.others || unique(foils().map(x=>x.word),correct);
    } else if (type==='cloze') {
      correct=w.options[0];
      others=w.options.length===4 ? w.options.slice(1) : unique(foils().map(x=>x.word),correct);
    } else correct=type==='typed'?w.options[0]:w.word;
    return {w, correct, choices:others ? shuffle([correct,...others]) : []};
  }
  function begin() {
    refreshData(); metrics();
    const plan=currentPlan();
    if (!plan.count) {round=null;return draw();}
    const words=decks.draw(plan,states);
    if (view==='test') return startTest(words,plan);
    start(mode,words,view,plan);
  }
  function start(type,words,origin='learn',plan=null) {
    if (!words.length) return toast('当前范围没有可练习的词。');
    stop();
    round={id:WB.newId(),origin,type,plan,questions:words.map(w=>question(w,type)),i:0,results:[],busy:false};
    launch();
    ask();
  }
  function launch(){
    $('#summary').hidden=$('#nav').hidden=true;
    document.body.classList.add('running');
    $('#add').disabled=true;
  }
  function roundHead(title,n,total) {
    const score=round.test?'':'<span id="rightCount">已答对 '+round.results.filter(r=>r.ok).length+'</span>';
    return '<div class="runhead"><div class="row spread"><span class="sub">'+esc(title)+'　<b>'+n+' / '+total+'</b></span>'+score+
      '<button class="link" data-exit>退出本轮</button></div><progress max="'+total+'" value="'+n+'"></progress></div>';
  }
  function choiceButtons(q,type) {
    return '<div class="picks">'+q.choices.map((a,i)=>
      '<button class="pick" data-pick="'+i+'"><span class="code">'+String.fromCharCode(i+65)+'</span>'+
      '<span class="'+(type!=='meaning'?'en':'')+'">'+esc(a)+'</span></button>').join('')+'</div>';
  }
  function spellHint(word) {
    const parts=word.split(/\s+/).filter(p=>/[a-z]/i.test(p));
    const counts=parts.map(p=>p.replace(/[^A-Za-zÀ-ž]/g,'').length);
    return '首字母 '+word[0]+' · '+(counts.length>1?counts.length+' 个词（'+counts.join('+')+' 个字母）':counts[0]+' 个字母');
  }
  function ask() {
    const {i,questions,type}=round;
    const q=questions[i], w=q.w;
    const gap=['cloze','typed'].includes(type);
    const input=['typed','spell'].includes(type);
    const help={reverse:'看中文释义，选出对应的英文单词或短语。',listen:'听英音，选出你听到的词或短语。',meaning:'根据试卷中的用法，选出最合适的中文释义。',spell:'根据中文释义，写出词表中的英文词头或短语。',
      syn:'哪一个词或短语与下方的英文表达意思最接近？',cloze:'选择适合这个句子的词形。',typed:'写出横线处需要的实际词形。',card:'先回想词义和搭配，再翻卡核对。'};
    let body='<p class="quiet">'+help[type]+'</p>';
    if (gap) {
      body+='<div class="sentence" lang="en">'+esc(w.example).replace(/\[[^\]]+\]/,'<span class="blank">?</span>')+'</div>';
      if(type==='typed' && w.exampleZh) body+='<p class="quiet">'+esc(w.exampleZh)+'</p>';
    } else if (type==='spell' || type==='reverse') {
      body+='<h2 class="prompt">'+esc(w.zh)+'</h2><p class="quiet">'+esc([w.pos,type==='spell'?spellHint(w.word):''].filter(Boolean).join(' · '))+'</p>';
    } else if (type==='listen') {
      body+='<div class="listen"><button class="btn" data-listen>'+icon('sound')+'再听一遍</button><button class="ghost" data-listen="slow">慢读</button></div>';
    } else if (type==='syn') {
      body+='<h2 class="prompt en" lang="en">'+esc(w.syn.prompt)+'</h2>';
    } else {
      body+='<div class="row"><h2 class="prompt en" lang="en">'+esc(w.word)+'</h2>'+audio(w)+'</div>';
      if (w.source) body+='<div class="quote en" lang="en">'+marked(w.source)+'</div>';
    }
    if (input) {
      body+='<form class="spell" id="spellForm"><input id="spell" aria-label="英文答案" lang="en" placeholder="输入英文答案" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" maxlength="320"><button class="btn" id="verify">核对</button></form>';
    } else if (type==='card') body+='<button class="btn block" data-flip>翻卡看释义</button>';
    else body+=choiceButtons(q,type);
    if(type!=='card') body+='<div class="row spread" id="skipline"><span class="quiet">'+esc(w.sourceLabel)+'</span><button class="link" data-skip>不会，查看答案</button></div>';
    panel.innerHTML=roundHead(modes[type][0],i+1,questions.length)+'<div class="box">'+body+'<div id="result" aria-live="polite"></div></div>';
    focusTop();
    if (type==='listen') say(w);
    if (input) {
      $('#spellForm').onsubmit=e=>{
        e.preventDefault();
        const field=$('#spell');
        if (!field.value.trim()) {field.focus();return;}
        answer(field.value.trim());
      };
      if (window.innerWidth>=700) $('#spell').focus({preventScroll:true});
    }
  }

  function answer(value,mark) {
    if (!round || round.busy || round.done || round.test || round.results.length>round.i) return;
    const {questions,i,type}=round, q=questions[i], w=q.w;
    const typed=type==='typed';
    const ok=mark ? mark==='ok' : value!==null && (typed || type==='spell' ? book.match(value,w,typed) : q.correct===value);
    const result=mark || (ok?'ok':'no');
    round.busy=true;
    try {
      WB.record(WB.EXAM.id,w.key,result,modes[type][3],{roundId:round.id,typed,syncChapter:true});
    } catch(e) {round.busy=false;notice(e);return;}
    decks.commit(round.plan,[w]);
    round.results.push({w,ok});
    $('#rightCount').textContent='已答对 '+round.results.filter(r=>r.ok).length;
    refreshData();
    if (type==='card') {round.busy=false; return next();}
    if ($('#spell')) {
      $('#spell').disabled=$('#verify').disabled=true;
      $('#spell').className=ok?'right':'wrong';
    }
    for (const btn of panel.querySelectorAll('[data-pick]')) {
      btn.disabled=true;
      const v=q.choices[+btn.dataset.pick];
      if (v===q.correct) btn.classList.add('right');
      else if (v===value) btn.classList.add('wrong');
    }
    $('#skipline').hidden=true;
    if ($('.blank')) $('.blank').textContent=q.correct;
    $('#result').innerHTML='<div class="feedback"><div class="row spread"><span class="judge '+(ok?'ok':'danger')+'">'+
      (ok?'✓ 回答正确':'需要复习 · '+esc(q.correct))+'</span><button class="btn" data-next>'+(i+1===questions.length?'查看结果':'下一题')+icon('arrow')+'</button></div>'+
      '<div class="row"><button class="link en" data-word="'+esc(w.key)+'">'+esc(w.word)+' ↗</button>'+audio(w)+
      (w.ipa?'<span class="ipa">/'+esc(w.ipa)+'/</span>':'')+
      '<span>'+esc([w.pos,w.zh].filter(Boolean).join(' '))+'</span></div>'+
      (w.example && ['cloze','typed'].includes(type)?'<div class="quote"><p class="en">'+marked(w.example)+' '+audio(w,'example','听例句')+'</p><p class="sub">'+esc(w.exampleZh)+'</p></div>':
      w.source?'<div class="quote"><p class="en">'+marked(w.source)+'</p><p class="sub">'+esc(w.translation)+'</p></div>':'')+
      (w.note?'<p class="quiet">'+esc(w.note)+'</p>':'')+'</div>';
    const go=$('[data-next]');
    go.focus({preventScroll:true});
    if (go.getBoundingClientRect().bottom>innerHeight-35) go.scrollIntoView({block:'center'});
    round.busy=false;
    say(w,['cloze','typed'].includes(type)?'example':'word');
  }
  function next() {
    if (!round || round.busy || round.done || round.results.length!==round.i+1) return;
    stop();
    // A sync never touches the question on screen. At the next boundary
    // drop future targets already passed on another device or tab.
    if (pendingReload && round.plan && round.plan.range!=='all') {
      refreshData();
      const upcoming=round.questions.slice(round.i+1).filter(q=>!passed(q.w));
      round.questions.splice(round.i+1,round.questions.length,...upcoming);
      pendingReload=false;
    }
    if (++round.i===round.questions.length) finish();
    else ask();
  }
  function finish() {
    round.done=true;
    refreshData();
    const errors=round.results.filter(x=>!x.ok).map(x=>x.w);
    const total=round.questions.length, right=total-errors.length;
    const label=round.test?'词义大测验':modes[round.type][0];
    const nextPlan=round.plan && currentPlan();
    const left=pool.filter(w=>!passed(w)).length;
    const retry=errors.filter(w=>!passed(w)).length;
    let follow='';
    if (nextPlan?.unseen) {
      follow='<button class="btn" data-continue>继续测剩余 '+nextPlan.unseen+' 个词 '+icon('arrow')+'</button>';
    } else if (nextPlan?.remaining && range!=='all' && nextPlan.remaining>retry) {
      follow='<button class="btn" data-continue>再练剩余 '+nextPlan.remaining+' 个词 '+icon('arrow')+'</button>';
    }
    const feedback=errors.length?'本轮有 '+errors.length+' 个词需要再练，已记入薄弱词本。':'本轮全部通过。';
    panel.innerHTML='<div class="runhead"></div><div class="box"><p class="kicker">'+esc(label)+' · 正确率 '+Math.round(right*100/total)+'%</p>'+
      '<div class="score">'+right+' / '+total+'</div>'+
      '<p>'+feedback+'</p><p class="tally" id="progressNote">'+(left?'当前范围已掌握 '+(pool.length-left)+' / '+pool.length+' 个词，还剩 '+left+' 个未掌握。':'当前范围的 '+pool.length+' 个词都已掌握。')+'</p>'+
      '<div class="actions">'+follow+(retry?'<button class="'+(follow?'ghost':'btn')+'" data-retry>只练本轮错词 · '+retry+'</button>':'')+
      '<button class="ghost" data-exit>返回'+(round.origin==='test'?'测验':round.origin==='learn'?'自测':'复习')+'</button></div></div>'+
      (errors.length?'<div class="collection">'+errors.map(w=>'<div class="item">'+audio(w)+'<button class="entry" data-word="'+esc(w.key)+'"><b class="en">'+esc(w.word)+'</b><span class="def">'+esc(w.zh)+'</span></button><button class="link" data-word="'+esc(w.key)+'">词卡 ›</button></div>').join('')+'</div>':'');
    focusTop();
  }
  function startTest(words,plan) {
    stop();
    round={test:true,plan,origin:'test',id:WB.newId(),questions:words.map(w=>question(w,'meaning')),
      results:[],answers:new Map(),type:'meaning',busy:false};
    launch();
    const n=words.length;
    panel.innerHTML=roundHead('词义大测验',0,n)+
      '<div id="sheets">'+round.questions.map(({w,choices},i)=>
        '<section class="sheet" id="sheet'+i+'" tabindex="-1"><div class="row"><span class="tag">'+(i+1)+'</span><b class="qword" lang="en">'+esc(w.word)+'</b>'+audio(w)+'</div>'+
        (w.source?'<p class="quiet">'+esc(book.strip(w.source))+'</p>':'')+
        '<div class="picks">'+choices.map((v,k)=>'<label class="qopt"><input type="radio" name="question'+i+'" data-q="'+i+'" value="'+k+'">'+esc(v)+'</label>').join('')+
        '</div><label class="dont"><input type="radio" name="question'+i+'" data-q="'+i+'" value="-1">不会</label><div class="finding"></div></section>'
      ).join('')+'</div><div class="sheet-bar"><span id="meter">已答 0 / '+n+'</span><button class="btn" data-submit>交卷评分</button></div>';
    focusTop();
  }
  function submitTest() {
    if (!round?.test || round.busy || round.graded) return;
    const {questions,answers,id}=round;
    const skip=questions.findIndex((_,i)=>!answers.has(i));
    if(skip>=0) {
      $('#sheet'+skip).focus();
      $('#sheet'+skip).scrollIntoView({block:'center'});
      return toast('第 '+(skip+1)+' 题还没作答。不确定时可以选「不会」。');
    }
    const results=questions.map(({w,correct,choices},i)=>({w,ok:correct===choices[answers.get(i)]}));
    round.busy=true; $('[data-submit]').disabled=true;
    try {
      WB.recordBatch(WB.EXAM.id,results.map(({w,ok})=>({word:w.key,result:ok?'ok':'no',modality:'meaning'})),{roundId:id,syncChapter:true});
    } catch(e) {round.busy=false;$('[data-submit]').disabled=false;notice(e);return;}
    round.graded=true;
    round.results=results;
    const right=results.filter(r=>r.ok).length;
    decks.commit(round.plan,results.map(r=>r.w));
    refreshData();
    results.forEach(({w,ok},i)=>{
      const sheet=$('#sheet'+i);
      sheet.querySelectorAll('input').forEach(inp=>{
        inp.disabled=true;
        if(questions[i].choices[Number(inp.value)]===questions[i].correct) inp.parentElement.classList.add('right');
        else if(inp.checked) inp.parentElement.classList.add('wrong');
      });
      sheet.querySelector('.finding').innerHTML='<div class="row spread"><span class="'+(ok?'ok':'danger')+'">'+(ok?'✓ ':'✗ ')+esc(w.zh)+'</span><button class="link" data-word="'+esc(w.key)+'">查看词卡 ›</button></div>';
    });
    $('.runhead').innerHTML='<div class="row spread"><h2>得分 '+right+' / '+questions.length+'</h2><button class="ghost" data-finish>复盘本卷</button></div>';
    $('.sheet-bar').innerHTML='<span>需复习 '+(questions.length-right)+' 词</span><button class="btn" data-finish>查看结果 →</button>';
    round.busy=false;
    focusTop();
  }
  panel.addEventListener('change',e=>{
    const el=e.target;
    if (!round?.test || round.graded || !el.hasAttribute('data-q')) return;
    round.answers.set(+el.dataset.q,+el.value);
    const n=round.answers.size;
    $('#meter').textContent='已答 '+n+' / '+round.questions.length;
    $('.runhead b').textContent=n+' / '+round.questions.length;
    $('.runhead progress').value=n;
  });

  function exitRound() {
    if (!round) return;
    if (round.test && !round.graded && round.answers.size && !confirm('本卷还未交卷，退出后不会保存这份答卷。确定退出吗？')) return;
    stop();
    const tab=round.origin;
    range='pending'; round=null;
    switchView(tab);
    window.scrollTo(0,0);
  }
  function onButton(b) {
    const d=b.dataset;
    if (d.close!==undefined) return b.closest('dialog').close();
    if (d.listen!==undefined) return say(round.questions[round.i].w,'word',d.listen==='slow');
    if (d.say) {
      const w=round?.questions.find(q=>q.w.key===d.say)?.w || getRow(d.say);
      return say(w,d.kind,d.kind==='slow');
    }
    if (d.word) return showCard(d.word,!!round);
    if (d.view) return switchView(d.view);
    if (d.filter) {filter=d.filter;query='';return vocabulary();}
    if (d.hide!==undefined) {hide=!hide;return listItems();}
    if (d.mark) {
      if (!getRow(focusedWord)?.active) return;
      WB.record(WB.EXAM.id,focusedWord,d.mark,'card',{syncChapter:true});
      $('#detail').close();draw();toast('已记录 · '+({ok:'会',mid:'模糊',no:'不会'}[d.mark]));
      return;
    }
    if (d.again) return editor(getRow(d.again));
    if (d.forget) return forget(d.forget);
    if (d.mode || d.amount || d.range) {
      if (d.mode) mode=d.mode;
      if (d.amount) amounts[view]=d.amount;
      if (d.range) range=d.range;
      return view==='test'?testHome():learn();
    }
    if (d.start || d.continue!==undefined) return begin();
    if (d.review) {
      const f={due,weak,passed,repeat:w=>w.count>1,all:()=>true}[d.review];
      return start(d.type,shuffle(pool.filter(f)),'review');
    }
    if (d.exit!==undefined) return exitRound();
    if (d.finish!==undefined) return finish();
    if (d.retry!==undefined) {
      refreshData();
      const retry=round.results.filter(x=>!x.ok && !passed(x.w)).map(x=>x.w);
      if (!retry.length) return exitRound();
      return start(round.type,shuffle(retry),round.origin);
    }
    if (d.submit!==undefined) return submitTest();
    if (d.skip!==undefined) return answer(null);
    if (d.flip!==undefined) {
      const w=round.questions[round.i].w;
      b.remove();
      say(w);
      $('#result').innerHTML=cardBody(w,false)+marks('rate');
      return;
    }
    if(d.rate) return answer(null,d.rate);
    if(d.next!==undefined) return next();
    if(d.pick!==undefined) return answer(round.questions[round.i].choices[+d.pick]);
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if (!b || b.disabled || !b.isConnected) return;
    try {onButton(b);} catch(err){notice(err); console.error(err);}
  });
  document.addEventListener('keydown',e=>{
    if (e.isComposing || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.target.matches('input,textarea,select')) return;
    if ($('dialog[open]')) {
      if ($('#detail').open && '123'.includes(e.key)) $('#detail [data-mark="'+['ok','mid','no'][Number(e.key)-1]+'"]')?.click();
      return;
    }
    if (!round || round.test || round.done) return;
    if (e.key===' ' && $('[data-flip]')) {
      e.preventDefault();
      return $('[data-flip]').click();
    }
    const i=['1','2','3','4'].indexOf(e.key);
    if (i!==-1) {
      const want=$('[data-pick="'+i+'"]') || $('[data-rate="'+['ok','mid','no'][i]+'"]');
      if (want) {e.preventDefault(); want.click();}
    }
  });
  $('#add').onclick=()=>{if (!round) editor();};
  $('#scope').onchange=e=>{
    scope=e.target.value; query=''; filter='active'; range='pending';
    draw();
  };
  function showLinkedWord(word) {
    const k=WB.examKey(word);
    if (!index.groups.has(k)) {toast('暂时找不到这条手记，请先同步生词本。');return;}
    scope='all';
    view='list';filter='active';query=k;draw();
    showCard(k);
  }
  function afterSync() {
    if (round || $('dialog[open]')) {pendingReload=true;cloud();return;}
    const scrolling=$('#search')===document.activeElement;
    const start=scrolling?$('#search').selectionStart:0;
    draw();
    if (scrolling && $('#search')) {$('#search').focus({preventScroll:true});$('#search').setSelectionRange(start,start);}
    pendingReload=false;
  }
  window.addEventListener('wb:status',e=>cloud(e.detail));
  window.addEventListener('wb:synced',afterSync);
  window.addEventListener('pageshow',e=>{if(e.persisted) afterSync();});
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close',()=>{
    stop();
    if (pendingReload) afterSync();
  });
  try {
    draw();
    window.jumpToWord=showLinkedWord;
  } catch(e) {
    panel.innerHTML='<div class="box"><h3>暂时无法读取词表</h3><p class="quiet">请保留学习记录，刷新页面后重试。</p><p class="danger">'+esc(e.message)+'</p></div>';
    console.error(e);
  }
})();
