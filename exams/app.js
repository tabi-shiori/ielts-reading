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
  const shuffle = list => {
    const a=list.slice();
    for (let i=a.length-1;i>0;i--) {
      const j=Math.floor(Math.random()*(i+1));
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  };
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
    meaning:['看英文选中文','结合原文辨义','choice','meaning'],
    spell:['看中文拼英文','默写词头或短语','pen','spell'],
    syn:['同义替换','从英文释义找词','swap','syn'],
    cloze:['真实语境填空','根据新句选词形','gap','cloze'],
    typed:['语境手填','写出句中词形','pen','cloze'],
    card:['翻卡复习','回想后再看释义','book','card']
  };
  const defaults=window.ExamPapers[0];
  let store, index, states, rows, pool, allRows, today;
  let scope=defaults.id, view='learn', mode='meaning', amount='10', filter='active', query='', hide=false;
  let round=null, series=null, focusedWord='', pendingReload=false;
  const status=w=>states[w.key];
  const weakIt=w=>store.items[WB.makeId(WB.EXAM.id,w.key)];
  const weak=w=>{const i=weakIt(w);return !!i && !i.removed && !i.graduated;};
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
    const optional=rows.filter(w=>w.optional);
    const core=rows.length-optional.length;
    const extra=optional.filter(w=>w.active).length;
    $('#scope').innerHTML=[...index.sources.values()].map(s=>asOption(s.id,s.label,scope)).join('')+
      asOption('all','全部真题 · 混合考核',scope);
    $('#paperTitle').textContent=source ? source.title || source.label : '全部真题';
    $('#paperTitle').lang=source?.title?'en':'zh';
    $('#paperInfo').textContent=(source?.pages ? '第 '+source.pages+' 页 · ' : source?'':index.sources.size+' 份来源 · ')+
      core+' 个主考点'+(optional.length?' · 备选已选 '+extra+' / '+optional.length:'')+
      (scope==='all'?' · 同词只考一次':'');
    $('.hero img').hidden=!!source?.manual;
    $('#included').textContent=pool.length;
    $('#optional').textContent=optional.length;
    $('#trained').textContent=pool.filter(status).length;
    $('#weakCount').textContent=pool.filter(weak).length;
    $('#dueCount').textContent=pool.filter(due).length || '';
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
    if (['extra','practised','weak','list','repeat'].includes(next)) {
      view='list'; filter=next==='list'?'active':next; query='';
    } else view=next;
    draw();
  }
  const eligible=(w,type)=>type==='syn' ? !!w.syn :
      ['cloze','typed'].includes(type) ? !!w.options.length : true;
  function learn() {
    const n=pool.filter(w=>eligible(w,mode)).length;
    const count=Math.min(n,Number(amount)||n);
    const m=mode==='typed'?'cloze':mode;
    panel.innerHTML='<div class="box">'+
      '<div class="row spread"><h3>选择练习方式</h3><button class="link" data-view="extra">管理备选词 ›</button></div>'+
      '<div class="modegrid">'+['meaning','spell','syn','cloze'].map(k=>{
        const [title,help,symbol]=modes[k];
        return '<button class="tile" data-mode="'+k+'" aria-pressed="'+(m===k)+'">'+icon(symbol)+
          '<span><strong>'+title+'</strong><small>'+help+'</small></span>'+
          (m===k?'<span class="tick">'+icon('check')+'</span>':'')+'</button>';
      }).join('')+'</div>'+
      (m==='cloze'?'<div class="options"><span class="label">作答</span><div class="chips">'+
        chip('mode','cloze','四选一',mode==='cloze')+chip('mode','typed','手填词形',mode==='typed')+'</div></div>':'')+
      '<div class="options"><span class="label">题量</span><div class="chips">'+
        ['10','20','all'].map(v=>chip('amount',v,v==='all'?'全部':v+' 题',amount===v)).join('')+'</div></div>'+
      '<div class="actions"><span class="quiet">'+
      (mode==='syn'?'只考有可靠同义替换的 '+n+' 个词。':m==='cloze'?'有可用例句的词共 '+n+' 个。':'优先练习未测和到期词，每轮不重复。')+'</span>'+
      '<button class="btn" data-start="learn" '+(!n?'disabled':'')+'>开始练习 · '+count+' 题 '+icon('arrow')+'</button></div></div>'+
      '<div class="row spread tally"><span>答错或标为模糊的词自动进入薄弱词本。</span><a href="../review/#exam">真题薄弱词 ↗</a></div>';
  }

  function review() {
    const groups=[
      ['due','今日到期',pool.filter(due),'按上一次作答时间和掌握程度安排。'],
      ['weak','薄弱词',pool.filter(weak),'答错、模糊或主动加入的词。'],
      ['repeat','多次遇到',pool.filter(w=>w.count>1),'出现次数来自试卷记录，与答题次数分开。'],
      ['all','全部考核词',pool,'先回想意思，再翻看原文语境。']
    ];
    panel.innerHTML=groups.map(([key,title,items,help])=>
      '<div class="box deck"><h3>'+title+' · '+items.length+'</h3><p class="quiet">'+help+'</p>'+
      (items.length?'<div class="row">'+['card','spell','meaning'].map((k,i)=>'<button class="'+(i?'ghost':'btn')+' small" data-review="'+key+'" data-type="'+k+'">'+modes[k][0]+'</button>').join('')+'</div>':'')+'</div>'
    ).join('')+'<p class="tally">新词首次答对后次日复习。普通薄弱词需跨轮连对 2 次，顽固词需 3 次，均需至少一次手动拼写或手填正确。<a href="../review/#exam">进入攻坚中心 ↗</a></p>';
  }
  function listMatches(w) {
    if (filter==='extra') return w.optional;
    if (!w.active) return false;
    if (filter==='weak') return weak(w);
    if (filter==='practised') return !!status(w);
    if (filter==='repeat') return w.count>1;
    if (filter==='new') return !status(w);
    return true;
  }
  function vocabulary() {
    panel.innerHTML='<section class="tools"><div class="chips">'+
      [['active','考核词'],['extra','备选'],['repeat','多次遇到'],['new','未练'],['practised','已练'],['weak','薄弱']].map(([k,l])=>chip('filter',k,l,k===filter)).join('')+
      '</div><input type="search" id="search" placeholder="搜索词头、中文、试卷或搭配" aria-label="搜索生词" value="'+esc(query)+'"></section>'+
      '<div class="row spread" id="listTools"></div><div class="collection" id="wordList"></div>';
    $('#search').oninput=e=>{query=e.target.value;listItems();};
    listItems();
  }
  function toggleButton(w) {
    return '<button class="'+(w.active?'ghost':'btn')+' small" data-toggle="'+esc(w.key)+'" aria-pressed="'+w.active+'">'+
      (w.active?'已加入 ✓':'加入考核')+'</button>';
  }
  function listItems() {
    const q=WB.examKey(query);
    const list=rows.filter(w=>listMatches(w) && (!q || w.key===book.lookupKey(q) ||
      [w.key,w.zh,w.syn?.prompt,...w.records.flatMap(r=>[r.label,r.title,r.zh,book.strip(r.context)])]
        .some(s=>WB.examKey(s).includes(q))));
    const extra=filter==='extra';
    const ops=extra && list.length ? '<div class="row"><button class="link" data-bulk="on">全部加入</button><button class="link" data-bulk="off">全部移出</button></div>' : '';
    $('#listTools').innerHTML='<span class="tally">共 <b>'+list.length+'</b> 词'+(extra?' · 已加入 '+list.filter(w=>w.active).length:'')+'</span><div class="row">'+ops+
      '<button class="link" data-hide>'+ (hide?'显示释义':'隐藏释义')+'</button></div>';
    $('#wordList').innerHTML=list.map(w=>{
      const s=status(w);
      const state=s ? '<span class="tag '+s.last+'">'+({ok:'会',mid:'模糊',no:'不会'}[s.last] || '')+'</span>':'';
      return '<div class="item">'+audio(w)+
        '<button class="entry" data-word="'+esc(w.key)+'"><span class="en" lang="en">'+esc(w.word)+'</span>'+state+
        (hide?'':'<span class="def">'+esc((w.pos?w.pos+' ':'')+w.zh)+'</span>')+
        '<span class="quiet">'+esc(w.sourceLabel)+(w.page?' · p.'+esc(w.page):'')+' · 出现 '+w.count+' 次'+(w.sources.length>1?' · '+w.sources.length+' 处来源':'')+'</span></button>'+
        (extra?toggleButton(w):'<button class="link" data-word="'+esc(w.key)+'">词卡 ›</button>')+'</div>';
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
      '</section><p class="quiet">'+(it?'答错 '+it.lapses+' 次 · 模糊 '+it.hesitations+' 次　':'')+(s?'下次复习 '+esc(s.due):'还未练习')+'</p>';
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
      (!readOnly && w.optional?'<div class="row"><span class="tag">备选</span>'+toggleButton(w)+'</div>':'')+
      cardBody(w,!readOnly)+'<p class="saveNotice danger" role="alert"></p>'+
      (!readOnly && w.active?marks('mark'):'');
    if (!$('#detail').open) $('#detail').showModal();
    $('#detail').scrollTop=0;
  }
  function writeChoices(keys,on) {
    if (!keys.length) return;
    WB.updateExam(on?{include:keys}:{exclude:keys});
    const y=$('#detail').scrollTop;
    draw();
    if ($('#detail').open) {
      showCard(focusedWord);
      $('#detail').scrollTop=y;
    }
    if (view==='list' && filter==='extra' && !$('#detail').open) {
      toast(on?'已加入考核。':'已移出考核，历史进度保留。');
    }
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

  // Freeze the question set when a round starts. A background sync never rewrites typed input.
  function selectWords(list,n) {
    const rank=w=>!status(w)?1:due(w)?0:2;
    return shuffle(shuffle(list).sort((a,b)=>rank(a)-rank(b)).slice(0,n));
  }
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
    } else if (type==='syn') {
      correct=w.word;
      others=w.syn.others || unique(foils().map(x=>x.word),correct);
    } else if (type==='cloze') {
      correct=w.options[0];
      others=w.options.length===4 ? w.options.slice(1) : unique(foils().map(x=>x.word),correct);
    } else correct=type==='typed'?w.options[0]:w.word;
    return {w, correct, choices:others ? shuffle([correct,...others]) : []};
  }
  function start(type,list,limit,origin='learn') {
    stop();
    const eligibleWords=list.filter(w=>eligible(w,type));
    const words=selectWords(eligibleWords,limit || eligibleWords.length);
    if (!words.length) return toast('当前范围没有可练习的词。');
    round={id:WB.newId(),origin,type,questions:words.map(w=>question(w,type)),i:0,results:[],busy:false};
    launch();
    ask();
  }
  function launch(){
    $('#summary').hidden=$('#nav').hidden=true;
    document.body.classList.add('running');
    $('#add').disabled=true;
  }
  function roundHead(title,n,total) {
    return '<div class="runhead"><div class="row spread"><span class="sub">'+esc(title)+'　<b>'+n+' / '+total+'</b></span>'+
      '<button class="link" data-exit>退出本轮</button></div><progress max="'+total+'" value="'+n+'"></progress></div>';
  }
  function choiceButtons(q,type) {
    return '<div class="picks">'+q.choices.map((a,i)=>
      '<button class="pick" data-pick="'+i+'"><span class="code">'+String.fromCharCode(i+65)+'</span>'+
      '<span class="'+(type!=='meaning'?'en':'')+'">'+esc(a)+'</span></button>').join('')+'</div>';
  }
  function ask() {
    const {i,questions,type}=round;
    const q=questions[i], w=q.w;
    const gap=['cloze','typed'].includes(type);
    const input=['typed','spell'].includes(type);
    const help={meaning:'根据试卷中的用法，选出最合适的中文释义。',spell:'根据中文释义，写出词表中的英文词头或短语。',
      syn:'哪一个词或短语与下方的英文表达意思最接近？',cloze:'选择适合这个句子的词形。',typed:'写出横线处需要的实际词形。',card:'先回想词义和搭配，再翻卡核对。'};
    let body='<p class="quiet">'+help[type]+'</p>';
    if (gap) {
      body+='<div class="sentence" lang="en">'+esc(w.example).replace(/\[[^\]]+\]/,'<span class="blank">?</span>')+'</div>';
      if(type==='typed' && w.exampleZh) body+='<p class="quiet">'+esc(w.exampleZh)+'</p>';
    } else if (type==='spell') {
      body+='<h2 class="prompt">'+esc(w.zh)+'</h2><p class="quiet">'+esc(w.pos)+' · '+w.word.split(/\s+/).length+' 个单词</p>';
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
    round.results.push({w,ok});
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
      '<span>'+esc(w.zh)+'</span></div>'+
      (w.example && ['cloze','typed'].includes(type)?'<div class="quote"><p class="en">'+marked(w.example)+' '+audio(w,'example','听例句')+'</p><p class="sub">'+esc(w.exampleZh)+'</p></div>':
      w.source?'<div class="quote"><p class="en">'+marked(w.source)+'</p><p class="sub">'+esc(w.translation)+'</p></div>':'')+
      (w.note?'<p class="quiet">'+esc(w.note)+'</p>':'')+'</div>';
    const go=$('[data-next]');
    go.focus({preventScroll:true});
    if (go.getBoundingClientRect().bottom>innerHeight-35) go.scrollIntoView({block:'center'});
    round.busy=false;
    if (!ok) say(w,['cloze','typed'].includes(type)?'example':'word');
  }
  function next() {
    if (!round || round.busy || round.done || round.results.length!==round.i+1) return;
    stop();
    if (++round.i===round.questions.length) finish();
    else ask();
  }
  function finish() {
    round.done=true;
    const missed=round.results.filter(x=>!x.ok).map(x=>x.w);
    const total=round.questions.length, right=total-missed.length;
    const label=round.type==='card'?'记住':round.type==='meaning'?'词义':'本轮';
    const more=round.test && round.set>=0 && series && series.sets.some((_,i)=>!series.scores.has(i));
    panel.innerHTML='<div class="runhead"></div><div class="box"><p class="kicker">'+label+' · '+esc(round.test?'词义大测验':modes[round.type][0])+'</p>'+
      '<div class="score">'+right+' / '+total+'</div>'+
      (missed.length?'<p>本轮有 '+missed.length+' 个词需要复习，已记入薄弱词本。</p>':'<p>本轮全部通过。下次试试不看选项，直接拼写。</p>')+
      '<div class="actions">'+(missed.length?'<button class="btn" data-retry>只练这 '+missed.length+' 个词</button>':'')+
      (more?'<button class="btn" data-nextset>下一套 '+icon('arrow')+'</button>':'')+
      '<button class="ghost" data-exit>返回'+(round.origin==='test'?'测验':round.origin==='learn'?'自测':'复习')+'</button></div></div>'+
      (missed.length?'<div class="collection">'+missed.map(w=>'<div class="item">'+audio(w)+'<button class="entry" data-word="'+esc(w.key)+'"><b class="en">'+esc(w.word)+'</b><span class="def">'+esc(w.zh)+'</span></button><button class="link" data-word="'+esc(w.key)+'">词卡 ›</button></div>').join('')+'</div>':'');
    focusTop();
  }
  function testHome(reshuffle=false) {
    const sig=JSON.stringify([scope,...pool.map(w=>w.key)]);
    if (reshuffle || !series || series.sig!==sig) {
      const random=shuffle(pool), sets=[];
      for (let i=0;i<random.length;i+=20) sets.push(random.slice(i,i+20));
      series={sig,sets,scores:new Map()};
    }
    panel.innerHTML='<div class="box deck"><div class="row spread"><h3>词义大测验</h3><button class="link" data-shuffle>重新分套</button></div>'+
      '<p class="quiet">试卷共 '+pool.length+' 个词，分 '+series.sets.length+' 套。每个词只出现一次，交卷后统一评分。</p>'+
      '<div class="sets">'+series.sets.map((set,i)=>'<button class="tile" data-set="'+i+'"><strong>第 '+(i+1)+' 套</strong><small>'+
        (series.scores.has(i)?'得分 '+series.scores.get(i)+' / '+set.length:set.length+' 题')+'</small></button>').join('')+'</div>'+
      (pool.length?'<div class="actions"><span class="quiet">也可以一次考完所有词。</span><button class="btn" data-set="-1">整卷 · '+pool.length+' 题 '+icon('arrow')+'</button></div>':'<p>当前没有可考的词。</p>')+'</div>';
  }
  function startTest(set) {
    const words=set===-1?shuffle(pool):series.sets[set];
    if(!words?.length) return;
    round={test:true,set,origin:'test',id:WB.newId(),questions:words.map(w=>question(w,'meaning')),
      results:[],answers:new Map(),type:'meaning',busy:false};
    launch();
    const n=words.length;
    panel.innerHTML=roundHead('词义大测验 · '+(set===-1?'整卷':'第 '+(set+1)+' 套'),0,n)+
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
    const {questions,answers,set,id}=round;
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
    if (set>=0) series.scores.set(set,right);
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
    $('progress').value=n;
  });

  function exitRound() {
    if (!round) return;
    if (round.test && !round.graded && round.answers.size && !confirm('本卷还未交卷，退出后不会保存这份答卷。确定退出吗？')) return;
    stop();
    const tab=round.origin;
    round=null;
    switchView(tab);
    window.scrollTo(0,0);
  }
  function onButton(b) {
    const d=b.dataset;
    if (d.close!==undefined) return b.closest('dialog').close();
    if (d.say) {
      const w=round?.questions.find(q=>q.w.key===d.say)?.w || getRow(d.say);
      return say(w,d.kind,d.kind==='slow');
    }
    if (d.word) return showCard(d.word,!!round);
    if (d.view) return switchView(d.view);
    if (d.filter) {filter=d.filter;query='';return vocabulary();}
    if (d.hide!==undefined) {hide=!hide;return listItems();}
    if (d.toggle) return writeChoices([d.toggle],!getRow(d.toggle).active);
    if (d.bulk) {
      const keys=Array.from(panel.querySelectorAll('[data-toggle]'),x=>x.dataset.toggle);
      return writeChoices(keys,d.bulk==='on');
    }
    if (d.mark) {
      if (!getRow(focusedWord)?.active) return;
      WB.record(WB.EXAM.id,focusedWord,d.mark,'card',{syncChapter:true});
      $('#detail').close();draw();toast('已记录 · '+({ok:'会',mid:'模糊',no:'不会'}[d.mark]));
      return;
    }
    if (d.again) return editor(getRow(d.again));
    if (d.forget) return forget(d.forget);
    if (d.mode || d.amount) {if(d.mode) mode=d.mode; else amount=d.amount;return learn();}
    if (d.start) return start(mode,pool,Number(amount));
    if (d.review) {
      const f={due,weak,repeat:w=>w.count>1,all:()=>true}[d.review];
      return start(d.type,pool.filter(f),0,'review');
    }
    if (d.shuffle!==undefined) return testHome(true);
    if (d.set!==undefined) return startTest(+d.set);
    if (d.exit!==undefined) return exitRound();
    if (d.finish!==undefined) return finish();
    if (d.retry!==undefined) {
      const missed=round.results.filter(x=>!x.ok).map(x=>x.w);
      return start(round.type,missed,0,round.origin);
    }
    if (d.nextset!==undefined) return startTest(series.sets.findIndex((_,i)=>!series.scores.has(i)));
    if (d.submit!==undefined) return submitTest();
    if (d.skip!==undefined) return answer(null);
    if (d.flip!==undefined) {
      const w=round.questions[round.i].w;
      b.remove();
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
    const i=['1','2','3','4'].indexOf(e.key);
    if (i!==-1) {
      const want=$('[data-pick="'+i+'"]') || $('[data-rate="'+['ok','mid','no'][i]+'"]');
      if (want) {e.preventDefault(); want.click();}
    }
  });
  $('#add').onclick=()=>{if (!round) editor();};
  $('#scope').onchange=e=>{
    scope=e.target.value; query=''; filter='active';
    draw();
  };
  function showLinkedWord(word) {
    const k=WB.examKey(word);
    if (!index.groups.has(k)) {toast('暂时找不到这条手记，请先同步生词本。');return;}
    scope='all';
    view='list';filter=index.groups.get(k).active?'active':'extra';query=k;draw();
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
