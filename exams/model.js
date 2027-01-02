/* One shared, derived vocabulary for the exam notebook and the weak-word centre.
 * A paper owns the occurrence, pronunciation and sense. Learning belongs to a headword. */
(function (window) {
  'use strict';
  const WB = window.IELTSWeakbook;
  const clean = v => String(v || '').trim().replace(/\s+/g, ' ');
  const sourceKey = v => clean(v).normalize('NFKC').toLowerCase().replace(/[\s·•/|]+/g, '');
  const strip = s => String(s || '').replace(/[[\]]/g, '');
  const first = s => (String(s || '').match(/\[([^\]]+)\]/) || [])[1] || '';
  const vocab = window.ExamPapers || [];

  // Only forms actually tagged by a paper can be linked to a headword.
  // Keep the key used to mark spelling independent from this lookup.
  function recordedForms() {
    const exact = new Set(vocab.flatMap(p=>p.items.map(r=>WB.examKey(r.word))));
    const forms = new Map();
    for (const p of vocab) for (const r of p.items) {
      if (r.pos==='结构') continue;
      const word = WB.examKey(r.word);
      const formsHere = [first(r.source),first(r.example),...(r.more || []).map(x=>first(x[1]))];
      for (const f of formsHere) {
        const form = WB.examKey(f);
        if (!form || exact.has(form)) continue;
        forms.set(form,forms.has(form) && forms.get(form)!==word ? null : word);
      }
    }
    return forms;
  }
  const forms = recordedForms();
  const lookupKey = value => forms.get(WB.examKey(value)) || WB.examKey(value);
  function annotate(context,word) {
    if (first(context)) return context;
    const rx = new RegExp('(^|[^a-zA-Z])(' + word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&') + ')(?=$|[^a-zA-Z])', 'i');
    return context.replace(rx,'$1[$2]');
  }
  function customRow(n) {
    const word = clean(n.word);
    const context = n.context || '';
    const marked = annotate(context,word);
    const gap = first(marked).trim();
    const use = gap && /^\s*[^\[\]]*\[[^\[\]]+\][^\[\]]*\s*$/.test(marked) &&
      strip(marked).trim().length > gap.length && !context.includes('___');
    return {
      word, pos:'', ipa:'', zh:n.zh, source:marked, translation:'', page:n.page,
      example:use ? marked : '', exampleZh:'', options:use ? [gap] : [],
      syn:n.syn && WB.examKey(n.syn)!==WB.examKey(word) ? {prompt:n.syn} : null,
      note:'', extra:false, variants:[], manual:true
    };
  }

  function build(store = WB.loadStore()) {
    const sources = new Map(), groups = new Map(), aliases = new Map();
    function addSource(s) {
      sources.set(s.id, s);
      for (const name of [s.id, s.label, s.title, s.label+' '+s.title]) {
        if (name) aliases.set(sourceKey(name),s.id);
      }
    }
    function add(src, r, noteId) {
      const key = WB.examKey(r.word);
      let group = groups.get(key);
      if (!group) {
        group = {key, variantsBySource:[], records:[], optional:!!r.extra, active:true};
        groups.set(key,group);
      }
      if (!r.extra && !r.manual) group.optional = false;
      const audio = src.audio ? src.audio + '/' : '';
      const file = String(r.id || 0).padStart(2,'0')+'.mp3';
      const variant = {...r, sourceId:src.id, sourceLabel:src.label, key,
        audio:audio && !noteId ? audio+'w'+file : '',
        exAudio:audio && !noteId ? audio+'s'+file : ''};
      group.variantsBySource.push(variant);
      const record = (page,context,translation) => group.records.push({
        id:noteId || '', sourceId:src.id, label:src.label, title:src.title,
        page:page || '', context, translation, zh:r.zh
      });
      record(r.page,r.source,r.translation);
      for (const row of r.more || []) record(...row);
    }
    for (const paper of vocab) {
      addSource({id:paper.id, label:paper.label, title:paper.title, pages:paper.pages, audio:paper.audio});
      for (const r of paper.items) add(sources.get(paper.id),r);
    }
    const notes = Object.entries(store.exam?.notes || {}).filter(([,r]) => !r.deleted)
      .sort(([a,x],[b,y])=> x.t-y.t || a.localeCompare(b));
    for (const [id,n] of notes) {
      const tag = sourceKey(n.source);
      const src = aliases.get(tag) || 'manual-' + tag;
      if (!sources.has(src)) addSource({id:src,label:n.source,title:'',manual:true});
      add(sources.get(src),customRow(n),id);
    }
    for (const g of groups.values()) {
      g.sources = [...new Set(g.records.map(r=>r.sourceId))];
      g.active = g.optional ? store.exam?.choices[g.key]?.on === true : !WB.examPaused(store,g.key);
    }
    return {sources,groups};
  }

  function list(index, scope='all') {
    const rows = [];
    for (const g of index.groups.values()) {
      const r = g.variantsBySource.find(v => scope==='all' || scope===v.sourceId);
      if (!r) continue;
      const firstRow = g.variantsBySource[0];
      // Preserve every gloss in its source. Only reuse a curated example for the same sense.
      const same = r.manual && !firstRow.manual && r.zh===firstRow.zh;
      const row = same ? {...firstRow,sourceLabel:r.sourceLabel,sourceId:r.sourceId,
        page:r.page,source:r.source || firstRow.source,translation:r.source ? '' : firstRow.translation,
        ...(r.example ? {example:r.example,exampleZh:'',options:r.options,exAudio:'',manual:true} : {}),
        syn:r.syn || firstRow.syn} : r;
      rows.push({...row, key:g.key, word:firstRow.word, audio:firstRow.audio || row.audio,
        variants:[...new Set([...(firstRow.variants||[]),...(r.variants||[])])],
        records:g.records, count:g.records.length, sources:g.sources,
        active:g.active, optional:g.optional, builtIn:!firstRow.manual,
        senses:[...new Set(g.variantsBySource.map(v=>v.zh))]});
    }
    return rows;
  }

  function match(value, row, form=false) {
    const target = form ? row.options[0] : row.word;
    const k=WB.examKey(value);
    return !!k && (k===WB.examKey(target) || (WB.examKey(target)===row.key &&
      row.variants.some(alt=>k===WB.examKey(alt))));
  }
  function toReview(row) {
    const c=WB.EXAM;
    const file = path => path ? '../exams/'+path : '';
    const parts = [...new Set(row.records.map(r=>r.label + (r.page ? ' p.'+r.page : '')))];
    const cloze = row.options.length ? {
      w:row.word, form:row.options[0], s:row.example.replace(/\[[^\]]+\]/,'___'),
      full:strip(row.example), zh:row.exampleZh, audio:file(row.exAudio),
      opts:row.options.slice(1)
    } : null;
    return {id:WB.makeId(c.id,row.word), ch:c.id, chKey:c.key, chTag:c.tag, chTitle:c.title,
      w:row.word, ipa:row.ipa ? '/'+row.ipa+'/' : '', pos:row.pos, zh:row.zh,
      senses:[row.zh,...row.senses.filter(z=>z!==row.zh)].map((z,i)=>[i ? '':row.pos,z]),
      page:0, sourceLabel:row.sourceLabel, times:row.count,
      note:'记录 '+row.count+' 次 · '+parts.join(' ／ '), hint:row.translation,
      ctxSent:row.source?.replace(/\[([^\]]+)\]/,'[[$1]]') || '', ctxSec:'',
      synonyms:row.syn ? [row.syn.prompt] : [], synOptions:row.syn?.others || [],
      confuse:row.note, ex_en:row.manual ? '' : strip(row.example), ex_zh:row.exampleZh,
      alts:row.variants, audio:file(row.audio), exAudio:file(row.exAudio), cloze,
      examActive:row.active};
  }
  window.ExamBook = {build, list, match, toReview, strip, first, sourceKey, lookupKey, annotate};
})(window);
