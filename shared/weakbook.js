/*!
 * IELTS Weakbook v2. Static, same-origin chapter storage with bounded per-word
 * event histories. See SYNC.md for the wire format and migration rules.
 */
(function (global) {
  'use strict';

  const WB_KEY = 'ielts-weakbook-v2';
  const OLD_KEY = 'ielts-weakbook-v1';
  const BACKUP_KEY = 'ielts-weakbook-before-v2';
  const WB_DYNMETA_KEY = 'ielts-weakbook-dynmeta-v1';
  const WB_CLOUD_KEY = 'ielts-weakbook-cloud-v1';

  var KNOWN_CHAPTERS = [
    { id: 'ch3',   key: 'ielts-ch3-p40-43-mine-v1',    tag: 'Ch.3',   title: '动物保护（后半）', pages: 'p.040–043', extUrl: 'https://tabi-shiori.github.io/ielts-ch3/' },
    { id: 'ch4',   key: 'ielts-ch4-p46-51-mine-v1',    tag: 'Ch.4',   title: '太空探索',         pages: 'p.046–051', extUrl: 'https://tabi-shiori.github.io/ielts-ch4/' },
    { id: 'ch5a',  key: 'ielts-ch5-p54-59-mine-v1',    tag: 'Ch.5A',  title: '学校教育（上）',   pages: 'p.054–059', extUrl: 'https://tabi-shiori.github.io/ielts-ch5/' },
    { id: 'ch5b',  key: 'ielts-ch5-p60-65-mine-v1',    tag: 'Ch.5B',  title: '学校教育（下）',   pages: 'p.060–065', extUrl: 'https://tabi-shiori.github.io/ielts-ch5b/' },
    { id: 'ch5c',  key: 'ielts-ch5-p66-71-mine-v1',    tag: 'Ch.5C',  title: '学校教育（续）',   pages: 'p.066–071', extUrl: 'https://tabi-shiori.github.io/ielts-ch5c/' },
    { id: 'ch5d',  key: 'ielts-ch5-p72-77-mine-v1',    tag: 'Ch.5D',  title: '学校教育（完结）', pages: 'p.072–077', extUrl: 'https://tabi-shiori.github.io/ielts-ch5d/' },
    { id: 'ch5e',  key: 'ielts-ch5-p78-84-mine-v1',    tag: 'Ch.5E',  title: '学校教育（终章）', pages: 'p.078–084', extUrl: 'https://tabi-shiori.github.io/ielts-ch5e/' },
    { id: 'ch6',   key: 'ielts-ch6-p86-94-mine-v1',    tag: 'Ch.6',   title: '科技发明',         pages: 'p.086–094', extUrl: 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch6/' },
    { id: 'ch7',   key: 'ielts-ch7-p96-101-mine-v1',   tag: 'Ch.7',   title: '文化历史',         pages: 'p.096–101', extUrl: 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch7/' },
    { id: 'ch8',   key: 'ielts-ch8-p104-108-mine-v1',  tag: 'Ch.8',   title: '语言演化',         pages: 'p.104–108', extUrl: 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch8/' },
    { id: 'ch9a',  key: 'ielts-ch9-p110-115-mine-v1',  tag: 'Ch.9A',  title: '娱乐运动（上）',   pages: 'p.110–115', extUrl: 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch9/' },
    { id: 'ch9b',  key: 'ielts-ch9b-p116-122-mine-v1', tag: 'Ch.9B',  title: '娱乐运动（下）',   pages: 'p.116–122', extUrl: 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch9b/' },
    { id: 'ch10a', key: 'ielts-ch10-p124-129-mine-v1', tag: 'Ch.10A', title: '物品材料（上）',   pages: 'p.124–129', extUrl: 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch10/' },
    { id: 'ch10b', key: 'ielts-ch10b-p130-133-mine-v1',tag: 'Ch.10B', title: '物品材料（下）',   pages: 'p.130–133', extUrl: 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch10b/' },
    { id: 'ch11',  key: 'ielts-ch11-p136-143-mine-v1', tag: 'Ch.11',  title: '时尚潮流',         pages: 'p.136–143', extUrl: 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch11/' },
    { id: 'ch12a', key: 'ielts-ch12a-p146-151-v1',     tag: 'Ch.12A', title: '饮食健康（上）',   pages: 'p.146–151', localSlug: 'ch12a' },
    { id: 'ch12b', key: 'ielts-ch12b-p152-158-v1',     tag: 'Ch.12B', title: '饮食健康（下）',   pages: 'p.152–158', localSlug: 'ch12b' },
    { id: 'ch13a', key: 'ielts-ch13a-p160-164-v1',     tag: 'Ch.13A', title: '建筑场所（上）',   pages: 'p.160–164', localSlug: 'ch13a' },
    { id: 'ch13b', key: 'ielts-ch13b-p165-169-v1',     tag: 'Ch.13B', title: '建筑场所（下）',   pages: 'p.165–169', localSlug: 'ch13b' },
    { id: 'ch14a', key: 'ielts-ch14a-p172-176-v1',     tag: 'Ch.14A', title: '交通旅行（上）',   pages: 'p.172–176', localSlug: 'ch14a' },
    { id: 'ch14b', key: 'ielts-ch14b-p177-181-v1',     tag: 'Ch.14B', title: '交通旅行（下）',   pages: 'p.177–181', localSlug: 'ch14b' },
    { id: 'ch15a', key: 'ielts-ch15a-p184-195-v1',     tag: 'Ch.15A', title: '国家政府（上）',   pages: '第 15 章 · 词序 1–69', localSlug: 'ch15a' }
  ];

  var BY_ID = Object.create(null);
  var BY_KEY = Object.create(null);
  KNOWN_CHAPTERS.forEach(function (c, idx) {
    c.order = idx + 1;
    BY_ID[c.id] = c;
    BY_KEY[c.key] = c;
  });

  // Exam vocabulary has its own keys. Keep it out of the textbook catalog and totals.
  const EXAM = {id:'exam', key:'ielts-exam-v1', tag:'真题', title:'生词本', pages:'按试卷归档', localSlug:'exams'};
  BY_ID[EXAM.id] = BY_KEY[EXAM.key] = EXAM;

  function examKey(value) {
    // Normalise typography and explicit variants only. Never guess a stem (ship ≠ shipping).
    const k = String(value || '').normalize('NFKC').toLowerCase()
      .replace(/[‘’ʼ]/g,"'").replace(/[‐‑–]/g,'-').replace(/\s+/g,' ').trim()
      .replace(/\s*\.{3}\s*/g,' … ').trim();
    if (k === 'be geared towards') return 'be geared toward';
    if (k === 'conference center') return 'conference centre';
    if (k === 'if not then') return 'if not … then …';
    return k;
  }
  function validExamWord(s) {
    return safeName(s) && safeName(examKey(s)) && /[a-z]/i.test(s) &&
      /^[a-zA-Z0-9À-ž'‘’ʼ .…‐‑–-]+$/u.test(s);
  }

  // Each manual encounter has an immutable ID. Replaying a backup never adds a visit.
  // A deletion is a tombstone. Each inclusion switch is an independent last-write register.
  function checkedExam(x) {
    requireValue(dict(x) && dict(x.notes) && dict(x.choices), '真题词本格式有误，已停止合并。');
    const notes = {}, choices = {};
    requireValue(Object.keys(x.notes).length <= 30000 && Object.keys(x.choices).length <= 15000);
    for (const [id,n] of Object.entries(x.notes)) {
      requireValue(validWriter(id) && dict(n) && validTime(n.t));
      if (n.deleted === true) { notes[id] = {t:n.t, deleted:true}; continue; }
      requireValue(validExamWord(n.word) && n.word.trim() === n.word, '请输入英文单词或短语。');
      const row = {t:n.t, word:n.word};
      for (const [field,max] of Object.entries({zh:160, source:120, page:12, context:320, syn:80})) {
        const val = n[field] ?? '';
        requireValue(typeof val === 'string' && val.length <= max && !/[\x00-\x1f<>]/.test(val),
          '请检查释义、来源和语境的长度，内容请用纯文字。');
        row[field] = val.trim();
      }
      requireValue(row.zh && row.source, '请填写词义和试卷来源。');
      notes[id] = row;
    }
    for (const [key,v] of Object.entries(x.choices)) {
      requireValue(validExamWord(key) && key === examKey(key) && dict(v) &&
        validTime(v.t) && typeof v.on === 'boolean');
      choices[key] = {t:v.t, on:v.on};
    }
    return {notes, choices};
  }

  function mergeExam(store, incoming) {
    const local = store.exam ||= {notes:{}, choices:{}};
    for (const [id,row] of Object.entries(incoming.notes)) {
      const prev = local.notes[id];
      // An encounter cannot be undeleted by a stale device.
      local.notes[id] = !prev ? row : !!row.deleted !== !!prev.deleted
        ? (row.deleted ? row : prev) : later(prev,row,e=>e.t);
    }
    for (const [key,c] of Object.entries(incoming.choices)) {
      local.choices[key] = later(local.choices[key],c,e=>e.t);
    }
  }

  function updateExam({note, forget, include=[], exclude=[]}) {
    const store = loadStore();
    const delta = {notes:{}, choices:{}};
    const t = Date.now();
    let id;
    if (note) {
      id = newId();
      delta.notes[id] = {...note, t};
      include = [...include, note.word];
    }
    if (forget) {
      requireValue(validWriter(forget) && store.exam?.notes[forget]);
      delta.notes[forget] = {t, deleted:true};
    }
    for (const [words,on] of [[include,true],[exclude,false]]) {
      for (const w of words) {
        const key = examKey(w);
        requireValue(validExamWord(key), '请输入有效词头。');
        delta.choices[key] = {t:Math.max(t,(store.exam?.choices[key]?.t || 0)+1), on};
      }
    }
    mergeExam(store, checkedExam(delta));
    persist(store,{},true);
    return id;
  }
  // Only the first release let readers switch these 17 built-ins off. Ignore
  // those old switches, even on the hub and chapters that don't load the paper.
  // Keep tombstones for deleted personal entries and leave backups intact.
  const retiredExamSwitches = new Set([
    'mining', 'come into', 'purpose', 'purchase',
    'art dealer', 'old master', 'in relative terms', 'if not … then …',
    'precise', 'occupied', 'acquire', 'on display',
    'unlikely', 'rely on', 'venue', 'routinely',
    'institution'
  ]);
  function examPaused(store,word) {
    const key=examKey(word);
    return !retiredExamSwitches.has(key) && store.exam?.choices[key]?.on === false;
  }


  function dstr(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function today() { return dstr(new Date()); }
  function addDays(n) {
    var d = new Date();
    d.setDate(d.getDate() + n);
    return dstr(d);
  }

  function resolveChapter(idOrKey) {
    if (!idOrKey) return null;
    if (BY_ID[idOrKey]) return BY_ID[idOrKey];
    if (BY_KEY[idOrKey]) return BY_KEY[idOrKey];
    var m = String(idOrKey).match(/^ielts-(ch\d+[a-z]?)-p(\d+)-(\d+).*?-v\d+$/i);
    if (m) {
      var cid = m[1].toLowerCase();
      if (BY_ID[cid] && BY_ID[cid].key !== idOrKey) {
        cid = cid + '_p' + m[2];
      }
      var p1 = m[2].padStart(3, '0'), p2 = m[3].padStart(3, '0');
      var dyn = {
        id: cid,
        key: idOrKey,
        tag: 'Ch.' + cid.slice(2).toUpperCase(),
        title: 'Ch.' + cid.slice(2).toUpperCase(),
        pages: 'p.' + p1 + '–' + p2,
        localSlug: cid,
        order: 100 + parseInt(cid.replace(/\D/g, ''), 10) * 10 + (cid.slice(-1).charCodeAt(0) || 0)
      };
      BY_ID[cid] = dyn;
      BY_KEY[idOrKey] = dyn;
      return dyn;
    }
    var m2 = String(idOrKey).match(/^(ch\d+[a-z]?)$/i);
    if (m2) {
      var cid2 = m2[1].toLowerCase();
      return BY_ID[cid2] || {
        id: cid2,
        key: 'ielts-' + cid2 + '-v1',
        tag: 'Ch.' + cid2.slice(2).toUpperCase(),
        title: 'Ch.' + cid2.slice(2).toUpperCase(),
        pages: '',
        localSlug: cid2,
        order: 200
      };
    }
    return null;
  }

  function chapterHref(ch, fromContext) {
    if (!ch) return '../';
    if (ch.extUrl) return ch.extUrl;
    var slug = ch.localSlug || ch.id;
    if (fromContext === 'hub') return './' + slug + '/';
    return '../' + slug + '/';
  }

  function makeId(chId, word) {
    return String(chId).toLowerCase() + '::' + (chId === EXAM.id ? examKey(word) : String(word).trim());
  }

  function defaultErrorTypes() {
    return { meaning: 0, spell: 0, syn: 0, cloze: 0, listen: 0, card: 0 };
  }


  function isLeechEntry(it) {
    if (!it || it.removed) return false;
    return it.lapses >= 2;
  }

  function requiredStreak(it) {
    if (it?.ch===EXAM.id) return 1;
    return isLeechEntry(it) ? 3 : 2;
  }

  function requiredActive(it) {
    return it?.ch===EXAM.id ? 0 : 1;
  }

  function getTier(it) {
    if (!it || it.removed) return 'none';
    if (it.graduated) return 'graduated';
    if (isLeechEntry(it)) return 'leech';
    if ((it.lapses || 0) >= 1 || (it.hesitations || 0) >= 1 || it.pinned) return 'fragile';
    return 'graduated';
  }

  function isItemDue(it, todayStr) {
    // Voluntary review dates in the exam notebook never create compulsory tasks.
    if (!it || it.removed || (it.ch===EXAM.id && it.graduated)) return false;
    var td = todayStr || today();
    if (!it.graduated) return !it.due || it.due <= td;
    return !!it.due && it.due <= td;
  }

  function computeWeakScore(it, todayStr) {
    if (!it || it.removed) return -9999;
    var td = todayStr || today();
    var score = (it.lapses || 0) * 22 + (it.hesitations || 0) * 9;
    if (it.last === 'no') score += 18;
    else if (it.last === 'mid') score += 8;
    if (it.pinned) score += 10;
    if (!it.graduated) score += 25;
    if (!it.due || it.due <= td) score += 12;
    score -= (it.streak || 0) * 7;
    if ((it.activePass || 0) >= 1) score -= 5;
    return score;
  }

  function dominantErrorType(it) {
    var et = (it && it.errorTypes) || {};
    var order = ['spell', 'cloze', 'syn', 'listen', 'meaning', 'card'];
    var best = '', bestN = 0;
    order.forEach(function (k) {
      var v = +et[k] || 0;
      if (v > bestN) { bestN = v; best = k; }
    });
    return best || '';
  }


  // A word has one v1 baseline, a bounded ordered tail, and per-writer
  // watermarks for folded events. IDs are scoped by word, writer and round.
  const MODS = ['meaning', 'spell', 'syn', 'cloze', 'listen', 'card'];
  const ACTIONS = ['ok', 'pin', 'mid', 'no', 'remove'];
  const MAX_TAIL = 24;
  const DEVICE_KEY = 'ielts-weakbook-device-v2';
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const dict = o => o && typeof o === 'object' && !Array.isArray(o);
  const clone = x => JSON.parse(JSON.stringify(x));
  const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  const validTime = n => Number.isSafeInteger(n) && n >= 0 && n < 4102444800000;
  const safeName = s => typeof s === 'string' && s.length > 0 && s.length <= 120 &&
    !/[\x00-\x1f<>]/.test(s) && !own(Object.prototype, s);
  const validDay = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
  function requireValue(test, note) {
    if (!test) throw new Error(note || '进度数据格式有误，已停止合并。请使用完整的全站备份。');
  }
  function newId() {
    // Not a credential. Web Crypto is used separately for pairing secrets.
    if (global.crypto && global.crypto.getRandomValues) {
      return bytesToBase64Url(global.crypto.getRandomValues(new Uint8Array(12)));
    }
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
  }
  function deviceId() {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!validWriter(id)) {
      id = newId();
      put(DEVICE_KEY, id);
    }
    return id;
  }
  function validWriter(s) {
    return safeName(s) && /^[a-zA-Z0-9_-]{4,64}$/.test(s);
  }
  function blankItem(ch, w, time) {
    return {
      id: makeId(ch.id, w), ch: ch.id, chKey: ch.key, w,
      lapses: 0, hesitations: 0, corrects: 0, streak: 0, activePass: 0,
      ease: 2.30, interval: 0, due: '', last: 'mid', graduated: false,
      pinned: false, removed: false, errorTypes: defaultErrorTypes(),
      chapterSeenT: time, createdAt: time, updatedAt: time, rev: 0
    };
  }
  function checkGate(it) {
    // A pin after a pass is an explicit request to practise this word again.
    if (it.ch===EXAM.id) {
      it.graduated=!it.removed && !it.pinned && it.last==='ok';
      return it;
    }
    if (it.removed || it.last !== 'ok' || it.streak < requiredStreak(it) || !it.activePass) {
      it.graduated = false;
    }
    return it;
  }
  function normalizeOld(raw, ch) {
    const at = raw.updatedAt || raw.createdAt || 0;
    requireValue(validTime(at));
    const it = blankItem(ch, raw.w, at);
    for (const k of ['updatedAt','createdAt','chapterSeenT','lastOkAt','removedAt']) {
      if (raw[k] != null) {
        requireValue(validTime(raw[k]));
        it[k] = raw[k];
      }
    }
    for (const k of ['lapses','hesitations','corrects','streak','activePass','interval','rev']) {
      if (raw[k] != null) {
        requireValue(Number.isSafeInteger(raw[k]) && raw[k] >= 0 && raw[k] <= 1e9);
        it[k] = raw[k];
      }
    }
    for (const k of ['graduated','removed','pinned']) {
      if (raw[k] != null) {
        requireValue(typeof raw[k] === 'boolean');
        it[k] = raw[k];
      }
    }
    if (raw.last != null) {
      requireValue(['ok','no','mid'].includes(raw.last));
      it.last = raw.last;
    }
    if (raw.due) { requireValue(validDay(raw.due)); it.due = raw.due; }
    if (raw.ease != null) {
      requireValue(Number.isFinite(raw.ease) && raw.ease >= 1.3 && raw.ease <= 2.5);
      it.ease = raw.ease;
    }
    if (raw.lastOkRound && safeName(raw.lastOkRound)) it.lastOkRound = raw.lastOkRound;
    for (const m of MODS) {
      const n = raw.errorTypes && raw.errorTypes[m];
      if (n != null) {
        requireValue(Number.isSafeInteger(n) && n >= 0 && n <= 1e9);
        it.errorTypes[m] = n;
      }
    }
    return checkGate(it);
  }
  // The v1 counters have no event IDs. Merge that common baseline just once.
  function joinOld(a, b) {
    if (!a || !b) return a || b;
    const rank = x => x.removed ? 5 : ACTIONS.indexOf(x.last);
    const order = cmp(a.updatedAt,b.updatedAt) || cmp(rank(a),rank(b)) ||
      cmp(a.rev,b.rev) || cmp(JSON.stringify(a),JSON.stringify(b));
    const it = clone(order > 0 ? a : b);
    for (const k of ['lapses','hesitations','corrects','rev','chapterSeenT']) it[k] = Math.max(a[k], b[k]);
    for (const k of MODS) it.errorTypes[k] = Math.max(a.errorTypes[k], b.errorTypes[k]);
    it.createdAt = Math.min(a.createdAt,b.createdAt);
    return checkGate(it);
  }

  // Dates are anchored to the original local day even when another device
  // replays the answer later or in a different time zone.
  function eventDay(row, days) {
    return new Date(row[0] - row[5]*60000 + days*86400000).toISOString().slice(0,10);
  }
  function advance(it, row) {
    const [t, , action, mod, round] = row;
    it.rev++;
    it.updatedAt = Math.max(t, it.updatedAt);
    it.chapterSeenT = Math.max(t, it.chapterSeenT);
    const easeBy = delta => { it.ease = Math.min(2.50, Math.max(1.30, +(it.ease + delta).toFixed(2))); };
    if (action === 'remove') {
      it.removed = true;
      it.removedAt = t;
      it.pinned = it.graduated = false;
      it.streak = it.activePass = 0;
      return;
    }
    if (action === 'ok') it.corrects++;
    if (it.removed && action === 'ok') return;
    it.removed = false;
    if (action === 'pin') {
      it.pinned = true;
      it.graduated = false;
      it.due = eventDay(row, 0);
      return;
    }
    it.last = action;
    if (action === 'no' || action === 'mid') {
      if (action === 'no') it.lapses++;
      else it.hesitations++;
      it.streak = it.activePass = 0;
      it.graduated = false;
      it.interval = action === 'no' ? 0 : 1;
      easeBy(action === 'no' ? -0.25 : -0.12);
      it.errorTypes[mod]++;
      it.lastOkRound = null;
      it.lastOkAt = 0;
    } else {
      it.streak++;
      it.lastOkRound = round;
      it.lastOkAt = t;
      // Four-choice cloze is recognition. Only a typed response certifies recall.
      if (mod === 'spell' || (mod === 'cloze' && row[6] === 1)) it.activePass++;
      if (it.graduated) {
        easeBy(0.06);
        it.interval = Math.min(60, Math.max(4, Math.round((it.interval || 3) * it.ease)));
      } else if (it.streak >= requiredStreak(it) && it.activePass >= requiredActive(it)) {
        it.graduated = true;
        it.pinned = false;
        easeBy(0.08);
        it.interval = Math.max(3, Math.round((isLeechEntry(it) ? 3 : 4) * it.ease / 2));
      } else {
        it.interval = it.streak >= 2 ? 2 : 1;
      }
    }
    it.due = eventDay(row, it.interval);
  }

  // On a tie a mistake must break a streak, independently of merge direction.
  function compareEvents(a,b) {
    return cmp(a[0],b[0]) || cmp(ACTIONS.indexOf(a[2]),ACTIONS.indexOf(b[2])) ||
      cmp(a[1],b[1]) || cmp(a[4],b[4]);
  }
  function validateEvent(row) {
    requireValue(Array.isArray(row) && (row.length === 6 || row.length === 7) &&
      validTime(row[0]) && row[0] > 0 && row[0] < 4102444800000 && validWriter(row[1]) &&
      ACTIONS.includes(row[2]) && MODS.includes(row[3]) && safeName(row[4]) &&
      Number.isInteger(row[5]) && Math.abs(row[5]) <= 900 && (row.length === 6 || row[6] === 1));
  }
  function logOf(it) {
    return it && it.log ? it.log : { seed: it || null, rows: [] };
  }
  function checkpoint(ch, word, log) {
    const at = log.rows.length ? log.rows[0][0] : 0;
    const it = log.seed ? clone(log.seed) : blankItem(ch, word, at);
    if (!log.fold) return it;
    for (const arr of Object.values(log.fold)) {
      // [last millisecond in this stream, rev, no, mid, ok, ...errors]
      it.rev += arr[1]; it.lapses += arr[2]; it.hesitations += arr[3]; it.corrects += arr[4];
      MODS.forEach((m, i) => { it.errorTypes[m] += arr[5+i]; });
    }
    Object.assign(it, log.state);
    return checkGate(it);
  }
  const STATE_FIELDS = ['streak','activePass','ease','interval','due','last','graduated','pinned','removed',
    'chapterSeenT','updatedAt','createdAt','lastOkAt','lastOkRound','removedAt'];
  function scheduleState(it) {
    const state = {};
    for (const k of STATE_FIELDS) if (it[k] != null) state[k] = it[k];
    return state;
  }
  function foldRow(log, it, row) {
    if (!log.fold) log.fold = {};
    const id = row[1];
    const arr = log.fold[id] || (log.fold[id] = new Array(5 + MODS.length).fill(0));
    arr[0] = row[0]; arr[1]++;
    if (row[2] === 'no' || row[2] === 'mid') {
      arr[row[2] === 'no' ? 2 : 3]++;
      arr[5+MODS.indexOf(row[3])]++;
    } else if (row[2] === 'ok') arr[4]++;
    if (log.state && row[0] < log.state.updatedAt) {
      // A late answer can predate another device's compacted history.
      // Count it, but never use old successes to certify a more recent streak.
      it.rev++;
      it.createdAt = Math.min(it.createdAt,row[0]);
      if (row[2] === 'ok') it.corrects++;
      if (row[2] === 'no' || row[2] === 'mid') {
        if (row[2] === 'no') it.lapses++;
        else it.hesitations++;
        it.errorTypes[row[3]]++;
        it.graduated=false;
        it.streak=it.activePass=it.lastOkAt=0;
        it.lastOkRound=null;
      }
    } else advance(it,row);
    log.state = scheduleState(it);
  }
  function project(ch, word, log, limit = MAX_TAIL) {
    const it = checkpoint(ch, word, log);
    while (log.rows.length > limit || (log.state && log.rows.length && log.rows[0][0] < log.state.updatedAt)) {
      foldRow(log,it,log.rows.shift());
    }
    for (const row of log.rows) advance(it,row);
    it.log = log;
    return ch.id===EXAM.id ? checkGate(it) : it;
  }
  function validateLog(raw, ch, word) {
    requireValue(dict(raw) && Array.isArray(raw.rows) && raw.rows.length <= MAX_TAIL);
    const log = {rows: [], seed: null};
    if (raw.seed) log.seed = normalizeOld({...raw.seed,w:word},ch);
    if (raw.fold) {
      requireValue(dict(raw.fold) && Object.keys(raw.fold).length > 0 && dict(raw.state));
      log.fold = {};
      for (const [id,arr] of Object.entries(raw.fold)) {
        requireValue(validWriter(id) && Array.isArray(arr) && arr.length === 5+MODS.length &&
          validTime(arr[0]) && arr.slice(1).every(n=>Number.isSafeInteger(n) && n>=0 && n<=1e9));
        log.fold[id] = arr.slice();
      }
      log.state = scheduleState(normalizeOld({...raw.state,w:word},ch));
    }
    const seen = new Set();
    for (const row of raw.rows) {
      validateEvent(row);
      const key = row[1] + '/' + row[4];
      requireValue(!seen.has(key) && (!log.fold || !log.fold[row[1]] || row[0] > log.fold[row[1]][0]));
      seen.add(key);
      log.rows.push(row.slice());
    }
    log.rows.sort(compareEvents);
    requireValue(log.rows.length || log.seed || log.state);
    return log;
  }

  function joinItems(a,b) {
    if (!a || !b) return a || b;
    if (!a.log && !b.log) return joinOld(a,b);
    const x = logOf(a), y = logOf(b);
    const ch = resolveChapter(a.chKey) || resolveChapter(a.ch);
    const log = {seed:joinOld(x.seed,y.seed),rows:[]};
    if (x.fold || y.fold) {
      const xf = x.fold || {}, yf = y.fold || {};
      const covers = (p,q) => Object.keys(q).every(k => p[k] && p[k][0] >= q[k][0]);
      log.fold = {};
      for (const k of [...new Set([...Object.keys(xf),...Object.keys(yf)])].sort()) {
        const newest = !yf[k] || (xf[k] && xf[k][0] > yf[k][0]) ? xf[k] : yf[k];
        log.fold[k] = newest.slice();
      }
      const left = covers(xf,yf), right = covers(yf,xf);
      const chooseLeft = left !== right ? left :
        (cmp(x.state.updatedAt,y.state.updatedAt) || cmp(JSON.stringify(x.state),JSON.stringify(y.state))) >= 0;
      log.state = {...(chooseLeft ? x : y).state};
      // Two offline writers can compact different prefixes. Their totals
      // remain exact. Do not infer a successful streak across a missing gap.
      if (!left && !right) {
        Object.assign(log.state,{streak:0,activePass:0,graduated:false,lastOkAt:0,lastOkRound:null,interval:0});
      }
    }
    const seen = new Set();
    for (const row of x.rows.concat(y.rows).sort(compareEvents)) {
      const key = row[1] + '/' + row[4];
      // A chapter's last state may have been harvested on a new device
      // before it receives the v1 baseline that already counted that state.
      if (row[1]==='legacy' && log.seed && row[0]<=log.seed.chapterSeenT) continue;
      if (seen.has(key) || (log.fold && log.fold[row[1]] && row[0] <= log.fold[row[1]][0])) continue;
      seen.add(key);
      log.rows.push(row);
    }
    return project(ch, a.w, log);
  }

  function appendAnswer(store, ch, word, result, mod, options = {}) {
    const id = makeId(ch.id,word);
    const prev = store.items[id];
    if (result === 'ok' && (!prev || prev.removed)) return null;
    if (result === 'remove' && !prev) return null;
    const writer = options.legacy ? 'legacy' : deviceId();
    const log = logOf(prev);
    const round = options.roundId || newId();
    const t = options.timestamp || Date.now();
    const repeated = log.rows.some(e=>e[1]===writer && e[4]===round);
    if (repeated || (!options.roundId && mod === 'card' && result === 'ok' &&
        prev && prev.lastOkAt && t >= prev.lastOkAt && t - prev.lastOkAt < 45000)) {
      return {item:prev, justGraduated:false, tier:getTier(prev), duplicate:true};
    }
    let last = log.fold && log.fold[writer] ? log.fold[writer][0] : 0;
    for (const row of log.rows) if (row[1]===writer) last = Math.max(last,row[0]);
    const stamp = Math.max(t,last+1);
    const event = [stamp,writer,result,mod,round,new Date(t).getTimezoneOffset()];
    if (options.typed && mod === 'cloze') event.push(1);
    validateEvent(event);
    log.rows.push(event);
    log.rows.sort(compareEvents);
    const it = project(ch,word,log);
    store.items[id] = it;
    return {item:it, justGraduated:it.graduated && !(prev && prev.graduated), tier:getTier(it)};
  }


  // Local commits. A dirty generation belongs to the data, never to a timer.
  const SCHEMA = 'ielts-zhenjing-cloud-v2';
  const OLD_SCHEMA = 'ielts-zhenjing-cloud-v1';
  const KEY_RE = /^ielts-(?:ch\d+[a-z]?-p\d+-\d+(?:-mine)?-v\d+|exam-v1)$/i;
  const MAX_BYTES = 8 * 1024 * 1024;
  function emit(name, detail) {
    if (typeof global.dispatchEvent === 'function' && typeof CustomEvent !== 'undefined') {
      global.dispatchEvent(new CustomEvent(name, {detail}));
    }
  }
  function localError(error) {
    const message = '本机未能保存或读取进度。请保留原始数据，检查可用空间并备份后重试。';
    if (global.document && document.body && document.createElement) {
      let warning = document.getElementById('wbLocalError');
      if (!warning) {
        warning = document.createElement('div');
        warning.id = 'wbLocalError';
        warning.setAttribute('role','alert');
        warning.style.cssText='position:sticky;top:0;z-index:5000;padding:12px 18px;color:#fff;background:#963a26';
        warning.appendChild(document.createTextNode(message + ' '));
        const download = document.createElement('button');
        download.textContent = '下载本机原始记录';
        download.onclick = downloadRawStudyData;
        warning.appendChild(download);
        document.body.prepend(warning);
      }
    }
    return new Error(message, {cause:error});
  }
  // This export still works if a malformed value or a full storage area
  // prevents normal migration. Include only study keys, never cloud settings.
  function downloadRawStudyData() {
    const entries = {};
    const keys = [OLD_KEY,WB_KEY,BACKUP_KEY,'ielts-ch5-v1'];
    for (const k of chapterKeys()) keys.push(k,k+'-reading');
    for (const k of keys) {
      const raw = localStorage.getItem(k);
      if (raw !== null) entries[k] = raw;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(entries)],{type:'application/json'}));
    a.download='ielts-raw-recovery-'+today()+'.json';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1500);
  }
  function put(key, text) {
    try { localStorage.setItem(key,text); }
    catch (e) { throw localError(e); }
  }
  function localJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) { throw localError(e); }
  }
  function emptyStore() {
    return {version:2,updatedAt:0,lastCloudSyncAt:0,dirty:'',resets:{},items:{}};
  }
  function chapterKeys() {
    const keys = new Set([EXAM.key,...KNOWN_CHAPTERS.map(ch=>ch.key)]);
    for (let i=0;i<localStorage.length;i++) {
      const k=localStorage.key(i);
      if (KEY_RE.test(k)) keys.add(k);
    }
    return keys;
  }
  function readChapterData() {
    const chapters = {}, readings = {};
    for (const key of chapterKeys()) {
      const progress = localJSON(key,null);
      const reading = localJSON(key+'-reading',null);
      if (progress) chapters[key] = progress;
      if (reading) readings[key+'-reading'] = reading;
    }
    return {chapters,readings};
  }
  function backupBeforeMigration() {
    if (localStorage.getItem(BACKUP_KEY)) return;
    const old = localJSON(OLD_KEY,null);
    const data = readChapterData();
    const shadow = localJSON('ielts-ch5-v1',null);
    if (shadow) data.chapters['ielts-ch5-v1'] = shadow;
    if (!old && !Object.keys(data.chapters).length && !Object.keys(data.readings).length) return;
    const backup = {schema:OLD_SCHEMA,exportedAt:Date.now(),weakbook:old || {items:{}},...data};
    put(BACKUP_KEY, JSON.stringify(backup));
  }
  function getMigrationBackup() { return localStorage.getItem(BACKUP_KEY); }

  function loadStore() {
    const store = localJSON(WB_KEY,null);
    if (store) {
      if (!dict(store.items) || store.version !== 2) throw localError('未知的本机进度版本');
      // v2 stored the old textbook graduation flag on this device. Reinterpret
      // completed exam retries without rewriting the original answer history.
      for (const it of Object.values(store.items)) {
        if (it?.ch!==EXAM.id || it.removed || it.graduated || it.last!=='ok') continue;
        if (it.pinned && it.log?.rows?.at(-1)?.[2]==='ok') it.pinned=false;
        checkGate(it);
      }
      return store;
    }
    backupBeforeMigration();
    const original = localJSON(OLD_KEY,null);
    const next = emptyStore();
    if (original) {
      try { next.items = normalizeItems(original.items,false); }
      catch (e) { throw localError(e); }
    }
    // Leave the original v1 record and legacy chapters untouched.
    if (original || getMigrationBackup()) persist(next,{},true);
    return next;
  }

  function shrink(store, count) {
    for (const [id,it] of Object.entries(store.items)) {
      if (!it.log || it.log.rows.length <= count) continue;
      const ch = resolveChapter(it.chKey) || resolveChapter(it.ch);
      store.items[id] = project(ch,it.w,it.log,count);
    }
  }
  function commitLocal(changes) {
    const original = [];
    try {
      for (const [key, val] of Object.entries(changes)) {
        const before = localStorage.getItem(key);
        if (before === val) continue;
        if (val === null) localStorage.removeItem(key);
        else localStorage.setItem(key,val);
        original.push([key,before]);
      }
    } catch (e) {
      for (const [key, val] of original.reverse()) {
        if (val === null) localStorage.removeItem(key);
        else localStorage.setItem(key,val);
      }
      throw e;
    }
  }
  function persist(store, changes, dirty) {
    if (dirty) {
      store.dirty = newId();
      store.updatedAt = Date.now();
    }
    const writes = {};
    for (const [k,v] of Object.entries(changes)) {
      writes[k] = v === null ? null : JSON.stringify(v);
      if (v && dict(v.states) && BY_KEY[k]?.extUrl) observeChapter(store,k,v.states);
    }
    let data = JSON.stringify(store);
    if (data.length > 3300000) {
      shrink(store,8);
      data = JSON.stringify(store);
    }
    // Keep the authoritative record until all chapter changes have fit.
    try { commitLocal({...writes,[WB_KEY]:data}); }
    catch (e) {
      try {
        localStorage.removeItem(WB_DYNMETA_KEY);
        shrink(store,4);
        data = JSON.stringify(store);
        commitLocal({...writes,[WB_KEY]:data});
      } catch (err) { throw localError(err); }
    }
    updateBadges(store);
    if (dirty) armSync();
  }
  function saveStore(store, skipAutoCloud) {
    persist(store,{},!skipAutoCloud);
  }
  function canonicalChapter(it) {
    if (own(BY_KEY,it.chKey)) return BY_KEY[it.chKey];
    if (own(BY_ID,it.ch)) return BY_ID[it.ch];
    if (KEY_RE.test(it.chKey)) return resolveChapter(it.chKey);
    const candidates = KNOWN_CHAPTERS.filter(c => c.id.startsWith(it.ch));
    for (const ch of candidates) {
      const saved = localJSON(ch.key,null);
      if (saved && saved.states && own(saved.states,it.w)) return ch;
    }
    const cat = global.WB_CATALOG;
    const matches = cat && cat.words && cat.words.filter(m => m.w === it.w && m.ch.startsWith(it.ch));
    if (matches && matches.length === 1) return resolveChapter(matches[0].ch);
    return resolveChapter(it.ch);
  }
  function normalizeItems(items, modern) {
    requireValue(dict(items) && Object.keys(items).length <= 15000);
    const clean = {};
    for (const [id,raw] of Object.entries(items)) {
      requireValue(dict(raw) && safeName(raw.w) && raw.w.trim()===raw.w &&
        typeof raw.ch==='string' && (raw.ch===EXAM.id
          ? raw.chKey===EXAM.key && validExamWord(raw.w) && raw.w===examKey(raw.w)
          : raw.chKey!==EXAM.key && /^ch\d{1,3}[a-z]?(?:_p\d+)?$/i.test(raw.ch)) &&
        id===makeId(raw.ch,raw.w));
      const ch=canonicalChapter(raw);
      requireValue(ch);
      let it;
      if (modern && raw.log) it = project(ch,raw.w,validateLog(raw.log,ch,raw.w));
      else it = normalizeOld(raw,ch);
      clean[it.id] = joinItems(clean[it.id],it);
    }
    return clean;
  }
  function healAliases(store) {
    let changed = false;
    for (const [id,it] of Object.entries(store.items)) {
      if (own(BY_ID,it.ch) && BY_ID[it.ch].key===it.chKey && id===makeId(it.ch,it.w)) continue;
      const ch = canonicalChapter(it);
      if (!ch || (ch.id===it.ch && ch.key===it.chKey)) continue;
      const nextId = makeId(ch.id,it.w);
      const mapped = {...it,id:nextId,ch:ch.id,chKey:ch.key};
      if (mapped.log && mapped.log.seed) {
        Object.assign(mapped.log.seed,{id:nextId,ch:ch.id,chKey:ch.key});
      }
      delete store.items[id];
      store.items[nextId] = joinItems(store.items[nextId],mapped);
      changed = true;
    }
    return changed;
  }

  function harvest(store,ch,states) {
    let changed = false;
    for (const [w,s] of Object.entries(states)) {
      if (!safeName(w) || !s || !['no','mid'].includes(s.last)) continue;
      const it = store.items[makeId(ch.id,w)];
      const t = validTime(s.t) ? s.t : 0;
      if (own(store.resets,ch.key) && t <= store.resets[ch.key]) continue;
      if (it && (t <= it.chapterSeenT || t <= it.updatedAt)) continue;
      const time = t || 1;
      // Multiple devices can observe the same legacy last-state record.
      const res = appendAnswer(store,ch,w,s.last,'meaning',{
        legacy:true,timestamp:time,roundId:'legacy-'+time
      });
      if (res && !res.duplicate) changed = true;
    }
    return changed;
  }
  // Old, separately hosted chapters write only the last state of each word.
  // Also notice progress when only correct answers were saved since the pull.
  function observeChapter(store,key,states) {
    const observed = store.observed ||= {};
    const values = Object.values(states);
    let latest=0;
    for (const s of values) if (s && validTime(s.t)) latest=Math.max(latest,s.t);
    const version = values.length + '/' + latest;
    if (observed[key]===version) return false;
    observed[key]=version;
    return true;
  }
  function scanOriginChapters(existingStore) {
    const store = existingStore || loadStore();
    let changed = healAliases(store);
    for (const key of chapterKeys()) {
      const data = localJSON(key,null);
      if (data && dict(data.states)) {
        const ch=resolveChapter(key);
        changed = harvest(store,ch,data.states) || changed;
        if (ch.extUrl) changed=observeChapter(store,key,data.states) || changed;
      }
    }
    const old = localJSON('ielts-ch5-v1',null);
    if (old && dict(old.states)) {
      for (const [w,s] of Object.entries(old.states)) {
        if (!safeName(w)) continue;
        const ch = canonicalChapter({ch:'ch5',w});
        if (ch) changed = harvest(store,ch,{[w]:s}) || changed;
      }
    }
    if (changed) persist(store,{},true);
    return store;
  }


  function chapterState(prev, result, item, time, schedule) {
    const level = prev && prev.level || 0;
    if (result !== 'ok') return {level:0,last:result,t:time,due:item.due};
    if (item) {
      const next = item.graduated ? Math.max(2,level+1) : Math.max(1,level);
      return {level:Math.min(5,next),last:result,t:time,due:item.due};
    }
    const steps = schedule || [1,2,4,7];
    return {level:Math.min(steps.length+1,level+1),last:result,t:time,due:addDays(steps[level] || 15)};
  }

  // A chapter never flushes a stale in-memory copy of its entire vocabulary.
  // Quizzes use the same transaction for all answers on a submitted sheet.
  function recordBatch(chOrKey, answers, options={}) {
    const ch=resolveChapter(chOrKey);
    requireValue(ch && Array.isArray(answers));
    const store=loadStore();
    const chapter=localJSON(ch.key,{states:{}});
    requireValue(dict(chapter) && dict(chapter.states));
    let dirty=false, touched=false;
    const results=[];
    for (const answer of answers) {
      const {result} = answer;
      const word = ch === EXAM ? examKey(answer.word) : answer.word;
      if (ch === EXAM) requireValue(validExamWord(word));
      const mod=answer.modality || 'card';
      requireValue(safeName(word) && MODS.includes(mod) && ACTIONS.includes(result));
      const opts={...options,...answer.options};
      const prev=chapter.states[word];
      const minTime = (store.resets[ch.key] || 0) + 1;
      // A retry after receiving another device's answer is causally later
      // even if the clocks agree to the millisecond. Independent offline ties
      // still use the normal mistake-first conflict rule.
      const seenTime=ch===EXAM && !opts.timestamp
        ? Math.max(prev?.t || 0,store.items[makeId(ch.id,word)]?.updatedAt || 0)+1 : 0;
      opts.timestamp=Math.max(opts.timestamp || Date.now(),minTime,seenTime);
      const res=appendAnswer(store,ch,word,result,mod,opts);
      results.push(res);
      if (res && res.duplicate) continue;
      if (res) {
        dirty = true;
        captureDynamicWordMeta(ch,word);
      }
      if ((!res && opts.onlyTracked) || !opts.syncChapter || result==='remove' || result==='pin') continue;
      const time=res ? res.item.updatedAt : opts.timestamp;
      chapter.states[word]=chapterState(prev,res ? res.item.last : result,res && res.item,time,opts.schedule);
      touched=dirty=true;
    }
    if (dirty) persist(store,touched ? {[ch.key]:chapter} : {},true);
    return results;
  }
  function record(chOrKey, word, result, modality, opts) {
    return recordBatch(chOrKey,[{word,result,modality}],opts)[0];
  }
  function saveReading(key, rec) {
    requireValue(KEY_RE.test(key));
    const store=loadStore();
    const rk=key+'-reading';
    const t=Math.max(Date.now(),(store.resets[key]||0)+1,readTime(localJSON(rk,{}))+1);
    persist(store,{[rk]:cleanReading({...rec,t})},true);
  }
  function resetChapter(key, replacement) {
    requireValue(KEY_RE.test(key));
    const store=loadStore();
    const old=localJSON(key,{states:{}});
    const at=Math.max(Date.now(),store.resets[key]||0,readTime(localJSON(key+'-reading',{})),
      ...Object.values(old.states).map(s=>s.t||0))+1;
    const changes={};
    const states=cleanStates(replacement || {});
    store.resets[key]=at;
    if (replacement) {
      for (const s of Object.values(states)) s.t=at+1;
      const prior=localJSON(key+'-reading',null);
      if (prior) changes[key+'-reading']={...prior,t:at+1};
      harvest(store,resolveChapter(key),states);
    } else {
      changes[key+'-reading']=null;
    }
    changes[key]={states};
    persist(store,changes,true);
  }


  function getStats(existingStore) {
    var store = existingStore || scanOriginChapters();
    var td = today();
    var leech = 0, fragile = 0, dueNow = 0, graduated = 0, activeTotal = 0;
    var byChapter = Object.create(null);

    Object.keys(store.items).forEach(function (id) {
      var it = store.items[id];
      if (!it || it.removed || (it.ch === EXAM.id && examPaused(store,it.w))) return;
      var tier = getTier(it);
      if (!byChapter[it.ch]) byChapter[it.ch] = { leech: 0, fragile: 0, graduated: 0, active: 0 };
      if (tier === 'leech') {
        leech++;
        activeTotal++;
        byChapter[it.ch].leech++;
        byChapter[it.ch].active++;
        if (isItemDue(it, td)) dueNow++;
      } else if (tier === 'fragile') {
        fragile++;
        activeTotal++;
        byChapter[it.ch].fragile++;
        byChapter[it.ch].active++;
        if (isItemDue(it, td)) dueNow++;
      } else if (tier === 'graduated') {
        graduated++;
        byChapter[it.ch].graduated++;
        if (isItemDue(it, td)) dueNow++;
      }
    });

    return {
      leech: leech,
      fragile: fragile,
      activeTotal: activeTotal,
      dueNow: dueNow,
      graduated: graduated,
      totalTracked: activeTotal + graduated,
      byChapter: byChapter,
      lastCloudSyncAt: store.lastCloudSyncAt || 0
    };
  }

  function updateBadges(existingStore) {
    if (typeof document === 'undefined') return;
    var st = getStats(existingStore || loadStore());
    var els = document.querySelectorAll('[data-wb-badge]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var kind = el.getAttribute('data-wb-badge');
      if (kind === 'active') {
        el.textContent = st.activeTotal;
        el.style.display = st.activeTotal > 0 ? '' : 'none';
      } else if (kind === 'leech') {
        el.textContent = st.leech;
      } else if (kind === 'fragile') {
        el.textContent = st.fragile;
      } else if (kind === 'due') {
        el.textContent = st.dueNow;
      } else if (kind === 'graduated') {
        el.textContent = st.graduated;
      }
    }
  }


  let chapterData;
  function registerChapter(data) { chapterData = data; }
  function captureDynamicWordMeta(ch, word) {
    if (!chapterData || !Array.isArray(chapterData.words)) return;
    var wObj = null;
    for (var i = 0; i < chapterData.words.length; i++) {
      if (chapterData.words[i].w === word) { wObj = chapterData.words[i]; break; }
    }
    if (!wObj) return;
    try {
      var cache = JSON.parse(localStorage.getItem(WB_DYNMETA_KEY) || '{}');
      var id = makeId(ch.id, word);
      var aud = (chapterData.audio && chapterData.audio[word]) || '';
      if (aud && !/^https?:|^data:|^\.\.\//.test(aud)) {
        aud = '../' + (ch.localSlug || ch.id) + '/' + aud.replace(/^\.\//, '');
      }
      var clozeItem = null;
      if (Array.isArray(chapterData.cloze)) {
        for (var j = 0; j < chapterData.cloze.length; j++) {
          if (chapterData.cloze[j].w === word) {
            var c = chapterData.cloze[j];
            var fullAud = (c.full && chapterData.audio && chapterData.audio[c.full]) || '';
            if (fullAud && !/^https?:|^data:|^\.\.\//.test(fullAud)) {
              fullAud = '../' + (ch.localSlug || ch.id) + '/' + fullAud.replace(/^\.\//, '');
            }
            clozeItem = {
              w: c.w,
              s: c.s,
              zh: c.zh || '',
              full: c.full || '',
              form: c.form || c.w,
              opts: Array.isArray(c.opts) ? c.opts.filter(function (o) { return o !== c.w; }).slice(0, 3) : [],
              audio: fullAud
            };
            break;
          }
        }
      }
      var exAud = (wObj.ex_en && chapterData.audio && chapterData.audio[wObj.ex_en]) || '';
      if (exAud && !/^https?:|^data:|^\.\.\//.test(exAud)) {
        exAud = '../' + (ch.localSlug || ch.id) + '/' + exAud.replace(/^\.\//, '');
      }
      cache[id] = {
        id: id,
        ch: ch.id,
        chKey: ch.key,
        chTag: ch.tag,
        chTitle: ch.title,
        w: wObj.w,
        ipa: wObj.ipa || '',
        pos: wObj.pos || '',
        zh: wObj.zh || '',
        book_zh: wObj.book_zh || '',
        senses: wObj.senses || [[wObj.pos || '', wObj.zh || '']],
        poly: !!wObj.poly,
        page: wObj.page || 0,
        hint: (chapterData.hints && chapterData.hints[word]) || '',
        synonyms: ((chapterData.synonyms && chapterData.synonyms[word]) || []).filter(function (s) {
          return s && s.trim().split(/\s+/).length <= 4;
        }),
        confuse: wObj.confuse || '',
        colloc: wObj.colloc || '',
        deriv: wObj.deriv || '',
        note: wObj.note || '',
        ex_en: wObj.ex_en || '',
        ex_zh: wObj.ex_zh || '',
        alts: wObj.alts || [],
        audio: aud,
        exAudio: exAud,
        cloze: clozeItem
      };
      // Never let the optional cache crowd out actual study data.
      const ids = Object.keys(cache);
      while (ids.length > 80) delete cache[ids.shift()];
      localStorage.setItem(WB_DYNMETA_KEY, JSON.stringify(cache));
    } catch (e) {}
  }


  function bytesToBase64Url(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function base64UrlToBytes(b64) {
    var s = b64.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }


  // Wire snapshots contain portable study data only. Device identity, queued
  // revisions, local sync timestamps and credentials never travel with them.
  function cleanStates(states) {
    requireValue(dict(states) && Object.keys(states).length <= 15000);
    const clean = {};
    for (const [w,s] of Object.entries(states)) {
      requireValue(safeName(w) && dict(s) && Number.isInteger(s.level) && s.level>=0 && s.level<=20 &&
        ['no','mid','ok'].includes(s.last) && validDay(s.due) && validTime(s.t ?? 0));
      clean[w]={level:s.level,due:s.due,last:s.last,t:s.t || 0};
    }
    return clean;
  }
  function cleanReading(r) {
    requireValue(dict(r) && Number.isInteger(r.score) && Number.isInteger(r.total) &&
      r.total>0 && r.total<=1000 && r.score>=0 && r.score<=r.total && validDay(r.at) &&
      validTime(r.t ?? 0) && (r.detail == null || (typeof r.detail === 'string' && r.detail.length<2048)));
    return {score:r.score,total:r.total,detail:r.detail || '',at:r.at,t:readTime(r)};
  }
  function readTime(r) {
    return r && (r.t || Date.parse(r.at) || 0);
  }
  function normalizeSnapshot(snap) {
    requireValue(dict(snap));
    const modern=snap.schema===SCHEMA;
    requireValue(modern || snap.schema===OLD_SCHEMA || (!snap.schema && dict(snap.items)));
    const wb=snap.weakbook || snap;
    const out={items:normalizeItems(wb.items,modern || wb.version===2), resets:{}, chapters:{}, readings:{}};
    requireValue(dict(snap.chapters ?? {}) && dict(snap.readings ?? {}) && dict(wb.resets ?? {}));
    if (wb.exam !== undefined) out.exam = checkedExam(wb.exam);
    for (const [key,t] of Object.entries(wb.resets || {})) {
      requireValue(KEY_RE.test(key) && validTime(t));
      out.resets[key]=t;
    }
    for (const [key,c] of Object.entries(snap.chapters || {})) {
      requireValue(dict(c) && (KEY_RE.test(key) || key==='ielts-ch5-v1'));
      const states=cleanStates(c.states);
      if (key === EXAM.key) {
        requireValue(Object.keys(states).every(w => validExamWord(w) && w === examKey(w)));
      }
      if (key==='ielts-ch5-v1') {
        for (const [w,s] of Object.entries(states)) {
          const ch=canonicalChapter({ch:'ch5',w});
          if (ch && KEY_RE.test(ch.key)) {
            const group=out.chapters[ch.key] ||= {states:{}};
            group.states[w]=s;
          } else {
            harvest({items:out.items,resets:{}},ch,{[w]:s});
          }
        }
      } else {
        const prev=out.chapters[key];
        out.chapters[key]={states:{...prev?.states,...states}};
      }
    }
    for (const [rk,r] of Object.entries(snap.readings || {})) {
      requireValue(rk.endsWith('-reading') && KEY_RE.test(rk.slice(0,-8)));
      out.readings[rk]=cleanReading(r);
    }
    return out;
  }

  function exportFullSnapshot() {
    const store=scanOriginChapters();
    const stamp=Date.now();
    return {
      schema:SCHEMA,exportedAt:stamp,exportedDate:new Date(stamp).toISOString(),
      weakbook:{version:2,items:store.items,resets:store.resets,
        ...(store.exam ? {exam:store.exam} : {})},...readChapterData()
    };
  }
  function later(a,b,clock) {
    if (!a || !b) return a || b;
    const order=cmp(clock(a),clock(b)) || cmp(ACTIONS.indexOf(a.last),ACTIONS.indexOf(b.last)) ||
      cmp(JSON.stringify(a),JSON.stringify(b));
    return order>=0 ? a : b;
  }
  function mergeSnapshots(snapshots,fromCloud) {
    const remotes=snapshots.map(normalizeSnapshot); // validate the entire batch first
    const store=scanOriginChapters();
    const {chapters,readings}=readChapterData();
    const keys=new Set(Object.keys(store.resets));
    const merged=new Set(), chapterIds=new Set();
    for (const remote of remotes) {
      if (remote.exam) mergeExam(store,remote.exam);
      for (const [id,it] of Object.entries(remote.items)) {
        store.items[id]=joinItems(store.items[id],it);
        merged.add(id);
      }
      for (const [key,t] of Object.entries(remote.resets)) {
        store.resets[key]=Math.max(store.resets[key] || 0,t);
        keys.add(key);
      }
      for (const [key,obj] of Object.entries(remote.chapters)) {
        keys.add(key);
        chapterIds.add(key);
        const local = chapters[key] ||= {states:{}};
        for (const [w,s] of Object.entries(obj.states)) {
          local.states[w]=later(local.states[w],s,x=>x.t || 0);
        }
      }
      for (const [rk,r] of Object.entries(remote.readings)) {
        keys.add(rk.slice(0,-8));
        readings[rk]=later(readings[rk],r,readTime);
      }
    }
    let dirty=!fromCloud;
    const changes={};
    for (const key of keys) {
      const cutoff=store.resets[key] ?? -1;
      const ch=resolveChapter(key);
      const progress=chapters[key];
      if (progress) {
        for (const [word,s] of Object.entries(progress.states)) {
          if ((s.t || 0)<=cutoff) delete progress.states[word];
        }
        dirty=harvest(store,ch,progress.states) || dirty;
        // Align dates when a cross-device event invalidates a graduation.
        for (const [w,s] of Object.entries(progress.states)) {
          const it=store.items[makeId(ch.id,w)];
          if (it && !it.removed && it.updatedAt===s.t && it.last===s.last && it.due) {
            s.due=it.due;
            if (s.last==='ok' && !it.graduated) s.level=1;
          }
        }
        changes[key]=progress;
      }
      const rk=key+'-reading';
      if (readings[rk]) changes[rk]=readTime(readings[rk])<=cutoff ? null : readings[rk];
    }
    persist(store,changes,dirty);
    return {mergedWords:merged.size,mergedChapters:chapterIds.size,stats:getStats(store)};
  }
  function mergeFullSnapshot(snap,fromCloud=false) {
    return mergeSnapshots([snap],fromCloud);
  }
  async function transformBytes(data,format,unpack) {
    const transform=unpack ? new DecompressionStream(format) : new CompressionStream(format);
    const input=new Response(data).body;
    const reader=input.pipeThrough(transform).getReader();
    const chunks=[];
    let size=0;
    for (;;) {
      const {value,done}=await reader.read();
      if (done) break;
      size+=value.byteLength;
      if (size>MAX_BYTES) { await reader.cancel(); throw new Error('解压后数据超过 8 MiB，已停止导入。'); }
      chunks.push(value);
    }
    const bytes=new Uint8Array(size);
    let pos=0;
    for (const c of chunks) { bytes.set(c,pos); pos+=c.byteLength; }
    return bytes;
  }
  async function generateSyncCode() {
    const raw=new TextEncoder().encode(JSON.stringify(exportFullSnapshot()));
    requireValue(raw.length<=MAX_BYTES,'备份过大，请使用 JSON。');
    if (typeof CompressionStream!=='undefined') {
      try { return 'WBZ1:'+bytesToBase64Url(await transformBytes(raw,'deflate-raw',false)); }
      catch (e) { /* Older Safari only implements deflate. */ }
    }
    return 'WBU1:'+bytesToBase64Url(raw);
  }
  async function applySyncCode(code) {
    const text=String(code || '').trim();
    requireValue(text.length<=MAX_BYTES*1.4,'同步码过大。');
    if (text.startsWith('{')) return mergeFullSnapshot(JSON.parse(text));
    requireValue(/^WB[ZU]1:[A-Za-z0-9_-]+$/.test(text),'请粘贴完整的 WBZ1 或 WBU1 同步码。');
    let bytes=base64UrlToBytes(text.slice(5));
    if (text.startsWith('WBZ1:')) {
      requireValue(typeof DecompressionStream!=='undefined','浏览器不支持此压缩格式，请导入 JSON。');
      bytes=await transformBytes(bytes,'deflate-raw',true);
    }
    requireValue(bytes.byteLength<=MAX_BYTES);
    return mergeFullSnapshot(JSON.parse(new TextDecoder().decode(bytes)));
  }

  // Credentials are scoped to one browser session. localStorage carries
  // connection settings and the last confirmed binding, never a bearer token.
  const SESSION_KEY='ielts-weakbook-session-v2';
  const GIST_FILENAME='ielts-zhenjing-cloud-sync.json';
  const FILE_PREFIX='ielts-weakbook-v2-';
  const GIST_FILE=/^ielts-weakbook-v2-[A-Za-z0-9_-]{4,64}\.json$/;
  const URL_RE=/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;
  const ID_RE=/^[a-zA-Z0-9_-]{1,128}$/;
  let sessionOnly={}, autoTimer, retryTimer, flight, controller;
  let retryDelay=2000, lastPull=0, lastFailure='', busy=false, runAgain=false;
  let setupEnvelope='', unsafeLink=false, configEpoch=0;
  function sessionGet() {
    try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || '{}'); }
    catch (_) { return sessionOnly; }
  }
  function sessionPut(value) {
    sessionOnly = value;
    try {
      if (value.binding) sessionStorage.setItem(SESSION_KEY,JSON.stringify(value));
      else sessionStorage.removeItem(SESSION_KEY);
    } catch (_) { /* Memory only when session storage is blocked. */ }
  }
  function loadCloudConfig() {
    let cfg=localJSON(WB_CLOUD_KEY,{});
    if (!dict(cfg)) cfg={};
    const provider=['gist','webhook'].includes(cfg.provider) ? cfg.provider : 'none';
    if (own(cfg,'gistToken') || own(cfg,'webhookSecret')) {
      // Retire pre-v2 persistent credentials. Preserve settings for explicit
      // re-authorization, never start a transfer based on an old link.
      const binding=newId();
      sessionPut({});
      cfg={provider,binding,autoSync:cfg.autoSync!==false,gistId:cfg.gistId || '',
        webhookUrl:cfg.webhookUrl || '',syncKey:cfg.syncKey || 'default',verify:true};
      put(WB_CLOUD_KEY,JSON.stringify(cfg));
    }
    const session=sessionGet() || {};
    const key=cfg.binding && session.binding===cfg.binding ? session.token || '' : '';
    return {
      provider,binding:cfg.binding || '',autoSync:cfg.autoSync!==false,verify:!!cfg.verify,
      gistId:provider==='gist' ? cfg.gistId || '' : '', gistToken:provider==='gist' ? key : '',
      webhookUrl:provider==='webhook' ? cfg.webhookUrl || '' : '', syncKey:cfg.syncKey || 'default',
      webhookSecret:provider==='webhook' ? key : ''
    };
  }
  function isCloudReady(cfg=loadCloudConfig()) {
    if (cfg.verify) return false;
    if (cfg.provider==='gist') return Boolean(cfg.gistToken && ID_RE.test(cfg.gistId));
    if (cfg.provider==='webhook') return URL_RE.test(cfg.webhookUrl) &&
      /^[A-Za-z0-9_-]{1,48}$/.test(cfg.syncKey) && (cfg.webhookSecret || '').length >= 24;
    return false;
  }
  function cancelPending() {
    clearTimeout(autoTimer);
    clearTimeout(retryTimer);
    runAgain=false;
    if (controller) controller.abort();
  }
  function saveCloudConfig(cfg) {
    const prior=loadCloudConfig();
    const provider=cfg.provider || 'none';
    const next={
      provider,autoSync:cfg.autoSync!==false,
      gistId:provider==='gist' ? String(cfg.gistId || '').trim() : '',
      webhookUrl:provider==='webhook' ? String(cfg.webhookUrl || '').trim() : '',
      syncKey:provider==='webhook' ? String(cfg.syncKey || 'default').trim() : 'default'
    };
    const token=String(provider==='gist' ? cfg.gistToken || '' : cfg.webhookSecret || '').trim();
    const same=provider===prior.provider && next.gistId===prior.gistId &&
      next.webhookUrl===prior.webhookUrl && next.syncKey===prior.syncKey;
    next.binding=same && prior.binding ? prior.binding : newId();
    next.verify=!!cfg.verify;
    cancelPending();
    configEpoch++;
    unsafeLink=false;
    setupEnvelope='';
    put(WB_CLOUD_KEY,JSON.stringify(next));
    sessionPut(provider==='none' ? {} : {binding:next.binding,token});
    lastPull=0;
    lastFailure='';
    statusChanged();
    if (next.autoSync && isCloudReady() && loadStore().dirty) armSync();
  }
  function status() {
    const cfg=loadCloudConfig(), store=loadStore();
    const ready=isCloudReady(cfg);
    const dirty=!!store.dirty;
    const last=cfg.binding && cfg.binding===store.confirmedBinding ? store.lastCloudSyncAt : 0;
    let label='仅本机保存';
    if (cfg.provider!=='none') {
      if (!ready) label='待重新授权';
      else if (!online()) label=dirty ? '离线 · 待上传' : '离线';
      else if (lastFailure) label=dirty ? '上传未完成' : '同步失败';
      else if (busy) label='同步中';
      else if (!cfg.autoSync) label=dirty ? '已暂停 · 待上传' : '自动同步已暂停';
      else if (dirty) label='待上传';
      else label=last ? '已同步' : lastPull ? '已拉取' : '待连接';
    }
    return {provider:cfg.provider,ready,autoSync:cfg.autoSync,dirty,busy,label,lastPull,lastPush:last || 0,error:lastFailure};
  }
  function statusChanged() {
    if (typeof global.dispatchEvent==='function') emit('wb:status',status());
  }
  function notifyPageSynced() {
    updateBadges();
    if (typeof global.load==='function' && typeof global.refreshStats==='function') {
      global.load(); global.refreshStats();
    }
    emit('wb:synced',getStats(loadStore()));
  }

  // A short-lived AES-GCM envelope shares the destination, never credentials.
  // The randomly generated key is displayed separately, not appended to the URL.
  async function generatePairingLink() {
    const cfg=loadCloudConfig();
    requireValue(isCloudReady(cfg),'请先在本机连接云端。');
    requireValue(global.crypto && crypto.subtle,'请在 HTTPS 页面生成配对链接。');
    const details=cfg.provider==='gist' ? {provider:'gist',gistId:cfg.gistId} :
      {provider:'webhook',webhookUrl:cfg.webhookUrl,syncKey:cfg.syncKey};
    details.expires=Date.now()+10*60000;
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const bytes=crypto.getRandomValues(new Uint8Array(16));
    const aes=await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt']);
    const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},aes,new TextEncoder().encode(JSON.stringify(details)));
    const root=new URL('./',global.location.href);
    if (!root.pathname.endsWith('/review/')) root.pathname=root.pathname.replace(/(?:ch\d+[a-z]?\/)?$/,'review/');
    const envelope=bytesToBase64Url(iv)+'.'+bytesToBase64Url(new Uint8Array(encrypted));
    return {url:root.href+'#wbsetup='+envelope,code:bytesToBase64Url(bytes),expires:details.expires};
  }
  function readPairingLink() {
    const loc=global.location;
    if (!loc || !loc.hash) return;
    const m=loc.hash.match(/(?:#|&)(wbpair|wbsetup)=([^&]*)/);
    if (!m) return;
    if (global.history) global.history.replaceState(null,'',loc.pathname+loc.search);
    unsafeLink=m[1]==='wbpair';
    if (!unsafeLink && m[2].length<=4096 && /^[\w-]+\.[\w-]+$/.test(m[2])) setupEnvelope=m[2];
    emit('wb:setup',{legacy:unsafeLink,available:!!setupEnvelope});
  }
  async function openPairing(code) {
    try {
      const [iv,cipher]=setupEnvelope.split('.').map(base64UrlToBytes);
      const key=await crypto.subtle.importKey('raw',base64UrlToBytes(code.trim()),'AES-GCM',false,['decrypt']);
      const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv},key,cipher);
      const p=JSON.parse(new TextDecoder().decode(plain));
      requireValue(Number.isFinite(p.expires) && p.expires>Date.now() && p.expires<=Date.now()+660000);
      requireValue((p.provider==='gist' && ID_RE.test(p.gistId)) ||
        (p.provider==='webhook' && URL_RE.test(p.webhookUrl) && /^[A-Za-z0-9_-]{1,48}$/.test(p.syncKey)));
      setupEnvelope='';
      return p;
    } catch (_) { throw new Error('配对码不匹配或链接已过期。请从原设备重新生成。'); }
  }

  async function request(url, options, label) {
    const abort=typeof AbortController==='function' ? new AbortController() : null;
    controller=abort;
    const timer=setTimeout(()=>{ if (abort) abort.abort(); },30000);
    try {
      const res=await fetch(url,{cache:'no-store',referrerPolicy:'no-referrer',credentials:'omit',
        ...options,...(abort ? {signal:abort.signal} : {})});
      if (!res.ok) throw new Error(label+'失败（HTTP '+res.status+'）。请检查授权与网络。');
      return await res.json();
    } catch (e) {
      if (String(e.message).startsWith(label)) throw e;
      throw new Error(label+'失败，连接超时、离线或服务没有返回有效 JSON。');
    } finally {
      clearTimeout(timer);
      if (controller===abort) controller=null;
    }
  }
  const gistHeaders = token => ({Accept:'application/vnd.github+json',Authorization:'Bearer '+token});
  const gistBase='https://api.github.com/gists';
  function gistURL(cfg) {
    requireValue(ID_RE.test(cfg.gistId),'云库 ID 格式不正确。');
    return gistBase+'/'+encodeURIComponent(cfg.gistId);
  }
  function current(cfg) {
    const active=loadCloudConfig();
    requireValue(active.binding===cfg.binding && active.autoSync===cfg.autoSync &&
      active.gistToken===cfg.gistToken && active.webhookSecret===cfg.webhookSecret,'同步设置已变更，本次操作已停止。');
  }

  // Gist PATCH updates the named files. A browser writes its own slot and
  // never deletes another device's slot or the original v1 file.
  const PART_SIZE=680000;
  async function gistFiles(snap, writer, writeId) {
    const name=FILE_PREFIX+writer+'.json';
    const json=JSON.stringify({...snap,writeId});
    const raw=new TextEncoder().encode(json);
    requireValue(raw.byteLength<=MAX_BYTES,'进度超过 8 MiB，请先导出备份。');
    if (raw.byteLength<=PART_SIZE) return {[name]:{content:json}};
    let payload=raw, encoding='plain';
    if (typeof CompressionStream!=='undefined' && typeof DecompressionStream!=='undefined') {
      try {
        payload=await transformBytes(raw,'gzip',false);
        encoding='gzip';
      } catch (_) { /* Uncompressed parts remain valid. */ }
    }
    const encoded=bytesToBase64Url(payload);
    const parts=Math.ceil(encoded.length/PART_SIZE);
    const files={[name]:{content:JSON.stringify({schema:'ielts-parts-v2',writeId,encoding,parts})}};
    for (let i=0;i<parts;i++) {
      files[name+'.part'+i]={content:writeId+'.'+encoded.slice(i*PART_SIZE,(i+1)*PART_SIZE)};
    }
    return files;
  }
  async function fileContent(file) {
    requireValue(file,'云端分片缺失，已停止写入。');
    if (!file.truncated) {
      requireValue(typeof file.content==='string' && file.content.length<=MAX_BYTES,'无法读取完整云端文件。');
      return file.content;
    }
    // GitHub may truncate a legacy pretty-printed file. Never forward a PAT.
    const url=new URL(file.raw_url);
    requireValue(url.origin==='https://gist.githubusercontent.com' && !url.username && !url.password &&
      (!file.size || file.size<=MAX_BYTES),'云端大文件地址或大小异常。');
    const raw=await fetch(url.href,{method:'GET',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
      redirect:'error',...(typeof AbortSignal!=='undefined' && AbortSignal.timeout ? {signal:AbortSignal.timeout(30000)} : {})});
    requireValue(raw.ok,'云端文件不完整，请从原设备导出 JSON。');
    const content=await raw.text();
    requireValue(content.length<=MAX_BYTES);
    return content;
  }
  function parseCloud(text) {
    try { return JSON.parse(text); }
    catch (_) { throw new Error('远端内容不完整或无法解析，已保留原库并停止上传。'); }
  }
  async function decodeGist(files, name) {
    const data=parseCloud(await fileContent(files[name]));
    if (data.schema!=='ielts-parts-v2') return data;
    requireValue(Number.isInteger(data.parts) && data.parts>0 && data.parts<=18 && validWriter(data.writeId));
    let payload='';
    for (let i=0;i<data.parts;i++) {
      const content=await fileContent(files[name+'.part'+i]);
      requireValue(content.startsWith(data.writeId+'.'),'云端分片版本不一致，请稍后重试。');
      payload+=content.slice(data.writeId.length+1);
    }
    let bytes=base64UrlToBytes(payload);
    if (data.encoding==='gzip') {
      requireValue(typeof DecompressionStream!=='undefined','此云库使用了压缩，请升级浏览器后重试。');
      bytes=await transformBytes(bytes,'gzip',true);
    } else requireValue(data.encoding==='plain');
    requireValue(bytes.byteLength<=MAX_BYTES);
    const snap=parseCloud(new TextDecoder().decode(bytes));
    requireValue(snap.writeId===data.writeId,'云端分片版本不一致。');
    return snap;
  }
  function requirePrivate(g) {
    requireValue(g && g.public===false && dict(g.files) && !g.truncated,'请使用完整的非公开学习 Gist。');
    const names=Object.keys(g.files).filter(k=>k===GIST_FILENAME || GIST_FILE.test(k));
    requireValue(names.length>0 && names.length<=80,'没有找到可识别的学习进度文件，已停止写入。');
    return names;
  }
  async function readGist(cfg) {
    const g=await request(gistURL(cfg),{method:'GET',headers:gistHeaders(cfg.gistToken)},'读取 Gist');
    const names=requirePrivate(g).sort();
    const snapshots=[];
    for (const name of names) snapshots.push(await decodeGist(g.files,name));
    return {snapshots};
  }
  function verifyWrite(g,files) {
    requirePrivate(g);
    for (const [name,file] of Object.entries(files)) {
      requireValue(g.files[name] && g.files[name].content===file.content,'云库尚未确认完整写入，将保留待上传记录。');
    }
  }
  async function writeGist(cfg,snap) {
    const files=await gistFiles(snap,deviceId(),newId());
    current(cfg);
    const g=await request(gistURL(cfg),{
      method:'PATCH', headers:{...gistHeaders(cfg.gistToken),'Content-Type':'application/json'},
      body:JSON.stringify({files})
    },'写入 Gist');
    verifyWrite(g,files);
  }
  async function discoverGist(token) {
    requireValue(token && token.trim(),'请先输入本设备的 GitHub 令牌。');
    const hits=[];
    for (let page=1;page<=20;page++) {
      const list=await request(gistBase+'?per_page=100&page='+page,{method:'GET',headers:gistHeaders(token)},'查找已有云库');
      requireValue(Array.isArray(list));
      for (const g of list) {
        if (g.files && Object.keys(g.files).some(name=>name===GIST_FILENAME || GIST_FILE.test(name))) {
          requirePrivate(g);
          hits.push(g.id);
        }
      }
      requireValue(hits.length<=1,'找到多个学习云库，请手动指定要连接的 Gist ID。');
      if (list.length<100) return hits[0] || '';
    }
    throw new Error('云库过多，请手动指定 Gist ID。');
  }

  // Apps Script uses a locked revision check. An HTTP 200 by itself is
  // insufficient. Only a matching receipt commits the local generation.
  async function sheets(cfg,body) {
    requireValue(URL_RE.test(cfg.webhookUrl),'请使用 Google Apps Script 正式部署地址。');
    const result=await request(cfg.webhookUrl,{
      method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify({...body,protocol:2,key:cfg.syncKey,access:cfg.webhookSecret})
    },'访问 Google 表格');
    requireValue(result && result.protocol===2,'请先更新表格脚本并部署新版本。');
    if (result.conflict) return result;
    requireValue(result.ok===true && Number.isSafeInteger(result.revision) && result.revision>=0,
      '表格未确认操作，请核对授权、脚本版本和表格容量。');
    return result;
  }
  async function pullRemote(cfg) {
    if (cfg.provider==='gist') return readGist(cfg);
    // A v1 doPost accepts any body as a write. Probe read-only first.
    const probe=await request(cfg.webhookUrl+'?action=capabilities&key=__wb2_probe__',{method:'GET'},'检查表格脚本');
    requireValue(probe && probe.protocol===2 && probe.capabilities===true,'请先安装并重新部署 v2 表格脚本。旧表格没有被改动。');
    const data=await sheets(cfg,{action:'pull'});
    requireValue(!data.conflict && own(data,'snapshot') && (data.snapshot!==null || data.revision===0),
      '云端未返回完整表格快照，已停止上传。');
    return {snapshots:data.snapshot ? [data.snapshot] : [], revision:data.revision};
  }

  function acknowledge(cfg,generation) {
    current(cfg);
    const store=loadStore();
    store.lastCloudSyncAt=Date.now();
    store.confirmedBinding=cfg.binding;
    if (store.dirty===generation) store.dirty='';
    persist(store,{},false);
    lastFailure='';
    retryDelay=2000;
    clearTimeout(retryTimer);
  }
  async function syncOnce(cfg,write,initial) {
    for (let attempt=0;attempt<4;attempt++) {
      current(cfg);
      const remote=initial || await pullRemote(cfg);
      initial=null;
      current(cfg);
      const merged=mergeSnapshots(remote.snapshots,true);
      lastPull=Date.now();
      notifyPageSynced();
      if (!write) return {ok:true,merged,uploaded:false};
      const generation=scanOriginChapters().dirty;
      const snap=exportFullSnapshot();
      if (cfg.provider==='gist') {
        await writeGist(cfg,snap);
      } else {
        const writeId=newId();
        const ack=await sheets(cfg,{action:'push',revision:remote.revision,writeId,snapshot:snap});
        if (ack.conflict) continue;
        requireValue(ack.revision===remote.revision+1 && ack.writeId===writeId,'云表格写入版本未确认。');
      }
      acknowledge(cfg,generation);
      return {ok:true,merged,uploaded:true};
    }
    throw new Error('其他设备正在写入，已保留本次更改，稍后重试。');
  }

  function online() {
    return !global.navigator || navigator.onLine!==false;
  }
  function visible() {
    return !global.document || document.visibilityState!=='hidden';
  }
  function armSync() {
    statusChanged();
    clearTimeout(autoTimer);
    const cfg=loadCloudConfig();
    if (!isCloudReady(cfg) || !cfg.autoSync || !online() || !visible()) return;
    autoTimer=setTimeout(()=>autoSync(false),1200);
  }
  function scheduleAutoCloudSync() {
    persist(loadStore(),{},true);
  }
  function autoSync(force) {
    const cfg=loadCloudConfig();
    if (!isCloudReady(cfg) || !cfg.autoSync || !online() || !visible() || flight || setupEnvelope || unsafeLink) return;
    const dirty=loadStore().dirty;
    if (!dirty && !force && Date.now()-lastPull<15000) return;
    cloudSyncNow(dirty ? 'both' : 'pull').catch(()=>{});
  }
  function retryLater() {
    const cfg=loadCloudConfig();
    if (!isCloudReady(cfg) || !cfg.autoSync || !online() || !visible()) return;
    clearTimeout(retryTimer);
    retryTimer=setTimeout(()=>autoSync(true),retryDelay);
    retryDelay=Math.min(retryDelay*2,120000);
  }
  // Serialize same-origin writers while network requests are pending. Every
  // write, including a manual one, first reads and merges the remote ledger.
  function exclusive(job) {
    if (flight) return Promise.reject(new Error('正在同步，请在完成后再更换云库。'));
    const epoch=configEpoch;
    clearTimeout(autoTimer);
    clearTimeout(retryTimer);
    busy=true;
    lastFailure='';
    runAgain=false;
    const run=()=>{
      requireValue(configEpoch===epoch,'同步设置已更改。');
      return job();
    };
    flight=Promise.resolve().then(()=>global.navigator && navigator.locks ?
      navigator.locks.request('ielts-weakbook-cloud',run) : run()
    ).then(result=>{
      lastFailure='';
      retryDelay=2000;
      return result;
    }).catch(e=>{
      if (epoch===configEpoch || e.bound===configEpoch) lastFailure=e.message || '同步失败';
      throw e;
    }).finally(()=>{
      flight=null;
      busy=false;
      runAgain=false;
      if (lastFailure) retryLater();
      else if (loadStore().dirty) armSync();
      statusChanged();
    });
    statusChanged();
    return flight;
  }
  async function syncLoop(cfg,write,initial) {
    let result;
    for (let pass=0;pass<3;pass++) {
      write=write || runAgain;
      runAgain=false;
      result=await syncOnce(cfg,write,initial);
      initial=null;
      if (!runAgain && !(write && cfg.autoSync && loadStore().dirty)) break;
      write=true;
    }
    return result;
  }
  async function cloudSyncNow(mode='both') {
    const cfg=loadCloudConfig();
    requireValue(isCloudReady(cfg),'请先连接云端并授权。');
    if (flight) {
      if (mode!=='pull') runAgain=true;
      return flight;
    }
    return exclusive(()=>syncLoop(cfg,mode!=='pull'));
  }
  async function authorize(candidate) {
    requireValue(isCloudReady(candidate),'请检查连接地址、库名和本机凭据。');
    const epoch=configEpoch;
    const initial=await pullRemote(candidate);
    initial.snapshots.forEach(normalizeSnapshot);
    requireValue(epoch===configEpoch,'连接设置已变更。');
    saveCloudConfig(candidate);
    const cfg=loadCloudConfig();
    const authorizedEpoch=configEpoch;
    try { return await syncLoop(cfg,true,initial); }
    catch (e) { e.bound=authorizedEpoch; throw e; }
  }
  async function connectCloud(candidate) {
    return exclusive(()=>authorize(candidate));
  }
  async function gistCreate(token,confirmCreate,autoSync=true) {
    return exclusive(async ()=>{
      const epoch=configEpoch;
      const id=await discoverGist(token);
      const cfg={provider:'gist',gistToken:token,gistId:id,autoSync};
      if (id) return authorize(cfg);
      requireValue(typeof confirmCreate==='function' && await confirmCreate(),
        '未新建云库，原有进度未改动。');
      requireValue(epoch===configEpoch,'同步设置已更改。');
      const generation=scanOriginChapters().dirty;
      const snap=exportFullSnapshot();
      const files=await gistFiles(snap,deviceId(),newId());
      requireValue(epoch===configEpoch,'同步设置已更改。');
      const created=await request(gistBase,{
        method:'POST',headers:{...gistHeaders(token),'Content-Type':'application/json'},
        body:JSON.stringify({public:false,description:'IELTS vocabulary progress',files})
      },'创建 Gist');
      verifyWrite(created,files);
      requireValue(epoch===configEpoch && created.id && ID_RE.test(created.id),'无法确认新云库 ID，请重新查找。');
      saveCloudConfig({...cfg,gistId:created.id});
      acknowledge(loadCloudConfig(),generation);
      return {ok:true,uploaded:true,created:true};
    });
  }


  function getDynamicMetaCache() {
    try { return JSON.parse(localStorage.getItem(WB_DYNMETA_KEY) || '{}'); } catch (e) { return {}; }
  }

  // Deep-link word jump helper on chapter pages (#word=suspension)
  function checkChapterDeepLink() {
    if (typeof window === 'undefined' || !window.location || !window.location.hash) return;
    var m = window.location.hash.match(/[#&]word=([^&]+)/);
    if (!m) return;
    var targetWord;
    try { targetWord = decodeURIComponent(m[1]); } catch (e) { return; }
    setTimeout(function () {
      if (typeof global.jumpToWord === 'function') {
        global.jumpToWord(targetWord);
      } else if (typeof global.openCard === 'function') {
        global.openCard(targetWord);
      }
    }, 180);
  }


  function bootLifecycle() {
    readPairingLink();
    // Also retire credentials on pages that only render a chapter badge.
    loadCloudConfig();
    scanOriginChapters();
    updateBadges();
    checkChapterDeepLink();
    statusChanged();
    if (!setupEnvelope && !unsafeLink) autoSync(true);
    function suspend() {
      // A hidden tab cannot safely complete a read/merge/write transaction.
      // Its local generation will be retried on the next visible page.
      clearTimeout(autoTimer);
      clearTimeout(retryTimer);
    }
    document.addEventListener('visibilitychange',()=>visible() ? autoSync(false) : suspend());
    global.addEventListener('pagehide',suspend);
    global.addEventListener('pageshow',()=>autoSync(false));
    global.addEventListener('online',()=>autoSync(true));
    global.addEventListener('offline',()=>{suspend();statusChanged();});
    global.addEventListener('focus',()=>autoSync(false));
    global.addEventListener('storage',event=>{
      const key=event.key;
      if (key===WB_CLOUD_KEY) {
        configEpoch++;
        cancelPending();
        lastFailure='';
        lastPull=0;
        statusChanged();
      }
      if (key===WB_KEY || KEY_RE.test(key) || (key && key.endsWith('-reading'))) {
        if (key!==WB_KEY) scanOriginChapters();
        notifyPageSynced();
        if (loadStore().dirty) armSync();
        else statusChanged();
      }
    });
  }

  global.IELTSWeakbook = {
    EXAM, examKey, validExamWord, examPaused, updateExam,
    WB_KEY, KNOWN_CHAPTERS, resolveChapter, chapterHref, makeId, newId,
    loadStore, saveStore, scanOriginChapters, record, recordBatch, saveReading, resetChapter,
    registerChapter, getStats, getTier, isLeechEntry, isItemDue, requiredStreak,
    requiredActive, computeWeakScore, dominantErrorType, updateBadges, getDynamicMetaCache,
    exportFullSnapshot, mergeFullSnapshot, getMigrationBackup, generateSyncCode, applySyncCode,
    loadCloudConfig, saveCloudConfig, isCloudReady, syncStatus:status,
    generatePairingLink, openPairing, scheduleAutoCloudSync, gistCreate, connectCloud, cloudSyncNow
  };
  if (typeof document!=='undefined') {
    if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',bootLifecycle);
    else bootLifecycle();
  }
})(typeof window!=='undefined' ? window : globalThis);
