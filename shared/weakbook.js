/*!
 * IELTS Zhenjing · Global Weak-Word & Leech Memory Engine + Cloud Sync (weakbook.js)
 * Shared across Master Hub (/), Chapter Pages (/chXX/), and Review Center (/review/).
 *
 * Memory Principles Implemented:
 * 1. Full Failure & Hesitation Telemetry (lapses, hesitations, modality-specific errorTypes).
 * 2. Strict Leech Graduation Gate (lapses >= 2 => Leech; requires 3 consecutive spaced/round
 *    retrievals AND >= 1 active production pass via Spelling or Academic Cloze to graduate).
 * 3. FSRS/SM-2 Dynamic Ease Damping (each lapse lowers ease down to 1.30 so chronic weak words
 *    resurface on tighter intervals; successful active graduation restores ease gradually).
 * 4. Same-Origin Zero-Config Auto-Harvest across all Ch.5C-Ch.22 localStorage keys +
 *    CRDT-style Monotonic Cloud Sync (Private GitHub Gist / Google Sheets Apps Script Webhook /
 *    Compressed Cross-Device Sync Code).
 */
(function (global) {
  'use strict';

  var WB_KEY = 'ielts-weakbook-v1';
  var WB_CLOUD_KEY = 'ielts-weakbook-cloud-v1';
  var WB_DYNMETA_KEY = 'ielts-weakbook-dynmeta-v1';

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
    { id: 'ch14a', key: 'ielts-ch14a-p172-176-v1',     tag: 'Ch.14A', title: '交通旅行（上）',   pages: 'p.172–176', localSlug: 'ch14a' }
  ];

  var BY_ID = {};
  var BY_KEY = {};
  KNOWN_CHAPTERS.forEach(function (c, idx) {
    c.order = idx + 1;
    BY_ID[c.id] = c;
    BY_KEY[c.key] = c;
  });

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
    return String(chId).toLowerCase() + '::' + String(word).trim();
  }

  function defaultErrorTypes() {
    return { meaning: 0, spell: 0, syn: 0, cloze: 0, listen: 0, card: 0 };
  }

  function emptyStore() {
    return {
      version: 1,
      updatedAt: 0,
      lastCloudSyncAt: 0,
      items: {}
    };
  }

  function loadStore() {
    try {
      var raw = localStorage.getItem(WB_KEY);
      if (!raw) return emptyStore();
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object' || typeof o.items !== 'object' || !o.items) return emptyStore();
      return o;
    } catch (e) {
      return emptyStore();
    }
  }

  function saveStore(store, skipAutoCloud) {
    store.updatedAt = Date.now();
    try {
      localStorage.setItem(WB_KEY, JSON.stringify(store));
    } catch (e) {}
    updateBadges(store);
    if (!skipAutoCloud) scheduleAutoCloudSync();
  }

  function isLeechEntry(it) {
    if (!it || it.removed) return false;
    return (it.lapses >= 2) || (it.lapses >= 1 && (it.hesitations || 0) >= 2);
  }

  function requiredStreak(it) {
    return isLeechEntry(it) ? 3 : 2;
  }

  function requiredActive(it) {
    return 1;
  }

  function getTier(it) {
    if (!it || it.removed) return 'none';
    if (it.graduated) return 'graduated';
    if (isLeechEntry(it)) return 'leech';
    if ((it.lapses || 0) >= 1 || (it.hesitations || 0) >= 1 || it.pinned) return 'fragile';
    return 'graduated';
  }

  function isItemDue(it, todayStr) {
    if (!it || it.removed) return false;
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

  // Cache dynamic word metadata when running inside a chapter page (future-proofs Ch.14-22!)
  function captureDynamicWordMeta(ch, word) {
    if (!global.DATA || !Array.isArray(global.DATA.words)) return;
    var wObj = null;
    for (var i = 0; i < global.DATA.words.length; i++) {
      if (global.DATA.words[i].w === word) { wObj = global.DATA.words[i]; break; }
    }
    if (!wObj) return;
    try {
      var cache = JSON.parse(localStorage.getItem(WB_DYNMETA_KEY) || '{}');
      var id = makeId(ch.id, word);
      var aud = (global.DATA.audio && global.DATA.audio[word]) || '';
      if (aud && !/^https?:|^data:|^\.\.\//.test(aud)) {
        aud = '../' + (ch.localSlug || ch.id) + '/' + aud.replace(/^\.\//, '');
      }
      var clozeItem = null;
      if (Array.isArray(global.DATA.cloze)) {
        for (var j = 0; j < global.DATA.cloze.length; j++) {
          if (global.DATA.cloze[j].w === word) {
            var c = global.DATA.cloze[j];
            var fullAud = (c.full && global.DATA.audio && global.DATA.audio[c.full]) || '';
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
      var exAud = (wObj.ex_en && global.DATA.audio && global.DATA.audio[wObj.ex_en]) || '';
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
        hint: (global.DATA.hints && global.DATA.hints[word]) || '',
        synonyms: ((global.DATA.synonyms && global.DATA.synonyms[word]) || []).filter(function (s) {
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
      localStorage.setItem(WB_DYNMETA_KEY, JSON.stringify(cache));
    } catch (e) {}
  }

  // Auto-heal any legacy unmapped chapter slugs (e.g. ch5::issue -> ch5a::issue) preserving full lapse history
  function healLegacyItems(store) {
    if (!store || !store.items) return false;
    var changed = false;
    try {
      if (typeof localStorage !== 'undefined' && localStorage.getItem('ielts-ch5-v1')) {
        localStorage.removeItem('ielts-ch5-v1');
      }
    } catch (e) {}

    Object.keys(store.items).forEach(function (id) {
      var it = store.items[id];
      if (!it || !it.w) {
        delete store.items[id];
        changed = true;
        return;
      }
      var mappedByKey = it.chKey && BY_KEY[it.chKey] ? BY_KEY[it.chKey] : null;
      if (BY_ID[it.ch] && (!mappedByKey || mappedByKey.id === it.ch) && makeId(it.ch, it.w) === id) {
        return;
      }
      var targetCh = mappedByKey;
      if (!targetCh && typeof localStorage !== 'undefined') {
        for (var i = 0; i < KNOWN_CHAPTERS.length; i++) {
          var kc = KNOWN_CHAPTERS[i];
          if (it.ch && kc.id.indexOf(it.ch) !== 0) continue;
          try {
            var raw = localStorage.getItem(kc.key);
            if (!raw) continue;
            var obj = JSON.parse(raw);
            if (obj && obj.states && Object.prototype.hasOwnProperty.call(obj.states, it.w)) {
              targetCh = kc;
              break;
            }
          } catch (e) {}
        }
      }
      if (!targetCh && global.WB_CATALOG && Array.isArray(global.WB_CATALOG.words)) {
        var wl = String(it.w).toLowerCase();
        var prefMatch = null, anyMatch = null;
        for (var j = 0; j < global.WB_CATALOG.words.length; j++) {
          var cw = global.WB_CATALOG.words[j];
          if (String(cw.w).toLowerCase() === wl) {
            if (!anyMatch) anyMatch = cw;
            if (it.ch && cw.ch.indexOf(it.ch) === 0) { prefMatch = cw; break; }
          }
        }
        var hit = prefMatch || anyMatch;
        if (hit) targetCh = BY_ID[hit.ch] || resolveChapter(hit.ch);
      }
      if (targetCh) {
        var newId = makeId(targetCh.id, it.w);
        var migrated = JSON.parse(JSON.stringify(it));
        migrated.id = newId;
        migrated.ch = targetCh.id;
        migrated.chKey = targetCh.key;
        if (newId !== id) {
          store.items[newId] = store.items[newId] ? mergeWordItem(store.items[newId], migrated) : migrated;
          delete store.items[id];
          changed = true;
        } else if (it.chKey !== targetCh.key || it.ch !== targetCh.id) {
          it.ch = targetCh.id;
          it.chKey = targetCh.key;
          changed = true;
        }
      }
    });
    return changed;
  }

  // Zero-config auto-harvest across all same-origin chapter localStorage keys
  function scanOriginChapters(existingStore) {
    var store = existingStore || loadStore();
    var healed = healLegacyItems(store);
    var changed = healed;
    var keysToScan = KNOWN_CHAPTERS.map(function (c) { return c.key; });

    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && /^ielts-ch\d+[a-z]?-p\d+-\d+.*-v\d+$/i.test(k) && keysToScan.indexOf(k) === -1) {
          keysToScan.push(k);
        }
      }
    } catch (e) {}

    keysToScan.forEach(function (lsKey) {
      var ch = resolveChapter(lsKey);
      if (!ch) return;
      var parsed = null;
      try {
        var raw = localStorage.getItem(lsKey);
        if (!raw) return;
        parsed = JSON.parse(raw);
      } catch (e) { return; }
      var states = (parsed && parsed.states) || null;
      if (!states || typeof states !== 'object') return;

      Object.keys(states).forEach(function (w) {
        var s = states[w];
        if (!s || typeof s !== 'object') return;
        var id = makeId(ch.id, w);
        var cur = store.items[id];
        var stTime = +s.t || 0;

        if (s.last === 'no' || s.last === 'mid') {
          if (!cur) {
            store.items[id] = {
              id: id,
              ch: ch.id,
              chKey: ch.key,
              w: w,
              lapses: s.last === 'no' ? 1 : 0,
              hesitations: s.last === 'mid' ? 1 : 0,
              corrects: 0,
              streak: 0,
              activePass: 0,
              ease: s.last === 'no' ? 2.05 : 2.18,
              interval: s.last === 'no' ? 0 : 1,
              due: s.due || (s.last === 'no' ? today() : addDays(1)),
              last: s.last,
              graduated: false,
              pinned: false,
              removed: false,
              errorTypes: defaultErrorTypes(),
              chapterSeenT: stTime,
              createdAt: stTime || Date.now(),
              updatedAt: stTime || Date.now(),
              rev: 1
            };
            store.items[id].errorTypes.meaning = 1;
            changed = true;
          } else if (!cur.removed && stTime > (cur.chapterSeenT || 0) && stTime > (cur.updatedAt || 0) + 1500) {
            // New unhooked mistake occurred directly inside a legacy chapter (e.g. Ch.3-Ch.11)
            if (s.last === 'no') {
              cur.lapses = (cur.lapses || 0) + 1;
              cur.ease = Math.max(1.30, +((cur.ease || 2.20) - 0.25).toFixed(2));
              cur.due = today();
            } else {
              cur.hesitations = (cur.hesitations || 0) + 1;
              cur.ease = Math.max(1.30, +((cur.ease || 2.20) - 0.12).toFixed(2));
              cur.due = s.due || addDays(1);
            }
            cur.streak = 0;
            cur.activePass = 0;
            cur.last = s.last;
            cur.graduated = false;
            cur.chapterSeenT = stTime;
            cur.updatedAt = stTime;
            cur.rev = (cur.rev || 1) + 1;
            changed = true;
          }
        }
      });
    });

    if (changed) {
      saveStore(store, !healed);
    }
    return store;
  }

  function writeBackToChapter(ch, word, item) {
    if (!ch || !ch.key) return;
    try {
      var raw = localStorage.getItem(ch.key);
      var obj = raw ? JSON.parse(raw) : { states: {} };
      if (!obj || typeof obj !== 'object') obj = { states: {} };
      if (!obj.states || typeof obj.states !== 'object') obj.states = {};
      var prev = obj.states[word] || { level: 0 };
      if (item.last === 'no') {
        obj.states[word] = { level: 0, due: today(), last: 'no', t: item.updatedAt };
      } else if (item.last === 'mid') {
        obj.states[word] = { level: 0, due: addDays(1), last: 'mid', t: item.updatedAt };
      } else if (item.last === 'ok') {
        var nextLvl = item.graduated ? Math.max(2, (prev.level || 0) + 1) : Math.max(1, prev.level || 1);
        obj.states[word] = {
          level: Math.min(5, nextLvl),
          due: item.due || addDays(1),
          last: 'ok',
          t: item.updatedAt
        };
      }
      localStorage.setItem(ch.key, JSON.stringify(obj));
    } catch (e) {}
  }

  /**
   * Record a study interaction into the global memory ledger.
   * @param {string} chOrKey Chapter ID ('ch13b') or localStorage KEY ('ielts-ch13b-p165-169-v1')
   * @param {string} word Target word lemma
   * @param {'no'|'mid'|'ok'|'pin'|'remove'} result User performance outcome
   * @param {'meaning'|'spell'|'syn'|'cloze'|'listen'|'card'} modality Exercise modality
   * @param {object} [opts] { roundId, syncChapter, timestamp }
   */
  function record(chOrKey, word, result, modality, opts) {
    opts = opts || {};
    var ch = resolveChapter(chOrKey);
    if (!ch || !word) return null;
    var mod = modality || 'card';
    var isActive = (mod === 'spell' || mod === 'cloze');
    var now = opts.timestamp || Date.now();

    var store = loadStore();
    var id = makeId(ch.id, word);
    var it = store.items[id];

    if (result === 'remove') {
      if (it) {
        it.removed = true;
        it.pinned = false;
        it.updatedAt = now;
        it.removedAt = now;
        it.rev = (it.rev || 1) + 1;
        saveStore(store);
      }
      return it;
    }

    // Do not record easy words answered 'ok' that have never been missed/pinned
    if (result === 'ok' && (!it || it.removed)) {
      return null;
    }

    if (!it) {
      it = {
        id: id,
        ch: ch.id,
        chKey: ch.key,
        w: word,
        lapses: 0,
        hesitations: 0,
        corrects: 0,
        streak: 0,
        activePass: 0,
        ease: 2.30,
        interval: 0,
        due: today(),
        last: result === 'pin' ? 'mid' : result,
        graduated: false,
        pinned: false,
        removed: false,
        errorTypes: defaultErrorTypes(),
        chapterSeenT: now,
        createdAt: now,
        updatedAt: now,
        rev: 0
      };
      store.items[id] = it;
    }

    it.removed = false;
    it.chKey = ch.key;
    var justGraduated = false;

    if (result === 'pin') {
      it.pinned = true;
      it.graduated = false;
      if ((it.lapses || 0) === 0 && (it.hesitations || 0) === 0) {
        it.hesitations = 1;
      }
      it.due = today();
    } else if (result === 'no') {
      it.lapses = (it.lapses || 0) + 1;
      it.streak = 0;
      it.activePass = 0;
      it.last = 'no';
      it.graduated = false;
      it.interval = 0;
      it.due = today();
      it.ease = Math.max(1.30, +((it.ease || 2.30) - 0.25).toFixed(2));
      if (!it.errorTypes) it.errorTypes = defaultErrorTypes();
      it.errorTypes[mod] = (it.errorTypes[mod] || 0) + 1;
      it.lastOkRound = null;
    } else if (result === 'mid') {
      it.hesitations = (it.hesitations || 0) + 1;
      it.streak = 0;
      it.activePass = 0;
      it.last = 'mid';
      it.graduated = false;
      it.interval = 1;
      it.due = addDays(1);
      it.ease = Math.max(1.30, +((it.ease || 2.30) - 0.12).toFixed(2));
      if (!it.errorTypes) it.errorTypes = defaultErrorTypes();
      it.errorTypes[mod] = (it.errorTypes[mod] || 0) + 1;
      it.lastOkRound = null;
    } else if (result === 'ok') {
      it.corrects = (it.corrects || 0) + 1;
      it.last = 'ok';
      var sameRound = opts.roundId && it.lastOkRound === opts.roundId;
      var rapidCardRepeat = !opts.roundId && mod === 'card' && it.lastOkAt && (now - it.lastOkAt < 45000);

      if (!sameRound && !rapidCardRepeat) {
        it.streak = (it.streak || 0) + 1;
        if (opts.roundId) it.lastOkRound = opts.roundId;
        it.lastOkAt = now;
      }
      if (isActive) {
        it.activePass = (it.activePass || 0) + 1;
      }

      var reqS = requiredStreak(it);
      var reqA = requiredActive(it);
      var wasGrad = !!it.graduated;

      if (!wasGrad) {
        if ((it.streak || 0) >= reqS && (it.activePass || 0) >= reqA) {
          it.graduated = true;
          it.pinned = false;
          justGraduated = true;
          it.ease = Math.min(2.50, +((it.ease || 2.10) + 0.08).toFixed(2));
          var baseIv = isLeechEntry(it) ? 3 : 4;
          it.interval = Math.max(3, Math.round(baseIv * (it.ease / 2.0)));
          it.due = addDays(it.interval);
        } else {
          // Consolidation step before graduation
          it.interval = (it.streak || 0) >= 2 ? 2 : 1;
          it.due = addDays(it.interval);
        }
      } else {
        // Post-graduation periodic reinforcement
        it.ease = Math.min(2.50, +((it.ease || 2.15) + 0.06).toFixed(2));
        it.interval = Math.min(60, Math.max(4, Math.round((it.interval || 3) * it.ease)));
        it.due = addDays(it.interval);
      }
    }

    it.updatedAt = now;
    it.chapterSeenT = now;
    it.rev = (it.rev || 0) + 1;

    captureDynamicWordMeta(ch, word);
    saveStore(store);

    if (opts.syncChapter) {
      writeBackToChapter(ch, word, it);
    }

    return { item: it, justGraduated: justGraduated, tier: getTier(it) };
  }

  function getStats(existingStore) {
    var store = existingStore || scanOriginChapters();
    var td = today();
    var leech = 0, fragile = 0, dueNow = 0, graduated = 0, activeTotal = 0;
    var byChapter = {};

    Object.keys(store.items).forEach(function (id) {
      var it = store.items[id];
      if (!it || it.removed) return;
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

  // ---------- CRDT-Style Monotonic Merge & Full-Site Snapshot ----------
  function exportFullSnapshot() {
    var store = scanOriginChapters();
    var chapters = {};
    var readings = {};
    var keys = KNOWN_CHAPTERS.map(function (c) { return c.key; });
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k) continue;
        if (/^ielts-ch\d+[a-z]?-p\d+-\d+.*-v\d+$/i.test(k) && keys.indexOf(k) === -1) keys.push(k);
      }
      keys.forEach(function (k) {
        var v = localStorage.getItem(k);
        if (v) {
          try { chapters[k] = JSON.parse(v); } catch (e) {}
        }
        var rv = localStorage.getItem(k + '-reading');
        if (rv) {
          try { readings[k + '-reading'] = JSON.parse(rv); } catch (e) {}
        }
      });
    } catch (e) {}

    return {
      schema: 'ielts-zhenjing-cloud-v1',
      exportedAt: Date.now(),
      exportedDate: new Date().toISOString(),
      weakbook: store,
      chapters: chapters,
      readings: readings
    };
  }

  function mergeWordItem(a, b) {
    if (!a) return JSON.parse(JSON.stringify(b));
    if (!b) return JSON.parse(JSON.stringify(a));
    var aT = +a.updatedAt || 0, bT = +b.updatedAt || 0;
    var newer = bT >= aT ? b : a;
    var out = JSON.parse(JSON.stringify(newer));

    // Handle explicit manual removal if newer
    var remA = a.removed ? (+a.removedAt || aT) : 0;
    var remB = b.removed ? (+b.removedAt || bT) : 0;
    var maxRem = Math.max(remA, remB);
    if (maxRem > 0 && maxRem >= Math.max(aT, bT)) {
      out.removed = true;
      out.removedAt = maxRem;
      return out;
    }

    // Preserve monotonic lifetime failure history across devices
    out.lapses = Math.max(+a.lapses || 0, +b.lapses || 0);
    out.hesitations = Math.max(+a.hesitations || 0, +b.hesitations || 0);
    out.corrects = Math.max(+a.corrects || 0, +b.corrects || 0);
    out.rev = Math.max(+a.rev || 1, +b.rev || 1);
    out.createdAt = Math.min(+a.createdAt || Date.now(), +b.createdAt || Date.now());
    out.chapterSeenT = Math.max(+a.chapterSeenT || 0, +b.chapterSeenT || 0);

    var et = defaultErrorTypes();
    Object.keys(et).forEach(function (k) {
      var va = (a.errorTypes && +a.errorTypes[k]) || 0;
      var vb = (b.errorTypes && +b.errorTypes[k]) || 0;
      et[k] = Math.max(va, vb);
    });
    out.errorTypes = et;

    // Re-verify graduation gate if merged lapses promoted word to Leech
    if (out.graduated) {
      if ((out.streak || 0) < requiredStreak(out) || (out.activePass || 0) < requiredActive(out)) {
        out.graduated = false;
      }
    }
    return out;
  }

  function mergeFullSnapshot(remoteSnap, skipSaveCloud) {
    if (!remoteSnap || typeof remoteSnap !== 'object') {
      throw new Error('无效的云端同步数据结构');
    }
    var localStore = scanOriginChapters();
    var remoteWB = remoteSnap.weakbook || (remoteSnap.items ? remoteSnap : null);
    var mergedCount = 0;

    if (remoteWB && remoteWB.items && typeof remoteWB.items === 'object') {
      Object.keys(remoteWB.items).forEach(function (id) {
        var rIt = remoteWB.items[id];
        if (!rIt || !rIt.w || !rIt.ch) return;
        localStore.items[id] = mergeWordItem(localStore.items[id], rIt);
        mergedCount++;
      });
    }

    // Merge chapter states by per-word timestamp `t`
    var chapMerged = 0;
    if (remoteSnap.chapters && typeof remoteSnap.chapters === 'object') {
      Object.keys(remoteSnap.chapters).forEach(function (lsKey) {
        if (!/^ielts-ch/i.test(lsKey) || /^ielts-ch5-v1$/i.test(lsKey)) return;
        var rObj = remoteSnap.chapters[lsKey];
        if (!rObj || typeof rObj.states !== 'object') return;
        var lObj = { states: {} };
        try {
          var raw = localStorage.getItem(lsKey);
          if (raw) lObj = JSON.parse(raw) || { states: {} };
        } catch (e) {}
        if (!lObj.states) lObj.states = {};
        Object.keys(rObj.states).forEach(function (w) {
          var rs = rObj.states[w];
          var ls = lObj.states[w];
          if (!rs) return;
          if (!ls || (+rs.t || 0) > (+ls.t || 0)) {
            lObj.states[w] = rs;
          }
        });
        try {
          localStorage.setItem(lsKey, JSON.stringify(lObj));
          chapMerged++;
        } catch (e) {}
      });
    }

    if (remoteSnap.readings && typeof remoteSnap.readings === 'object') {
      Object.keys(remoteSnap.readings).forEach(function (rk) {
        if (!/^ielts-ch.*-reading$/i.test(rk) || /^ielts-ch5-v1-reading$/i.test(rk)) return;
        try {
          if (!localStorage.getItem(rk)) {
            localStorage.setItem(rk, JSON.stringify(remoteSnap.readings[rk]));
          }
        } catch (e) {}
      });
    }

    var healedRemote = healLegacyItems(localStore);
    localStore.lastCloudSyncAt = Date.now();
    saveStore(localStore, healedRemote ? false : !!skipSaveCloud);
    scanOriginChapters(localStore);
    return { mergedWords: mergedCount, mergedChapters: chapMerged, stats: getStats(localStore) };
  }

  // ---------- Compressed Cross-Device Sync Code (WBZ1:...) ----------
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

  async function generateSyncCode() {
    var snap = exportFullSnapshot();
    var json = JSON.stringify(snap);
    var rawBytes = new TextEncoder().encode(json);
    if (typeof CompressionStream !== 'undefined') {
      try {
        var cs = new CompressionStream('deflate-raw');
        var writer = cs.writable.getWriter();
        writer.write(rawBytes);
        writer.close();
        var buf = await new Response(cs.readable).arrayBuffer();
        return 'WBZ1:' + bytesToBase64Url(new Uint8Array(buf));
      } catch (e) {}
    }
    return 'WBU1:' + bytesToBase64Url(rawBytes);
  }

  async function applySyncCode(codeStr) {
    var s = String(codeStr || '').trim();
    if (!s) throw new Error('请输入同步码');
    var json = '';
    if (s.indexOf('WBZ1:') === 0) {
      if (typeof DecompressionStream === 'undefined') throw new Error('当前浏览器不支持压缩同步码，请改用 JSON 文件导入');
      var bytes = base64UrlToBytes(s.slice(5));
      var ds = new DecompressionStream('deflate-raw');
      var writer = ds.writable.getWriter();
      writer.write(bytes);
      writer.close();
      var buf = await new Response(ds.readable).arrayBuffer();
      json = new TextDecoder().decode(buf);
    } else if (s.indexOf('WBU1:') === 0) {
      json = new TextDecoder().decode(base64UrlToBytes(s.slice(5)));
    } else if (s[0] === '{') {
      json = s;
    } else {
      throw new Error('同步码格式不正确（应以 WBZ1: 开头）');
    }
    var snap = JSON.parse(json);
    return mergeFullSnapshot(snap, false);
  }

  // ---------- Cloud Sync Providers (GitHub Gist & Google Sheets Webhook) ----------
  function loadCloudConfig() {
    try {
      var o = JSON.parse(localStorage.getItem(WB_CLOUD_KEY) || '{}');
      return {
        provider: o.provider || 'none', // 'none' | 'gist' | 'webhook'
        autoSync: o.autoSync !== false,
        gistToken: o.gistToken || '',
        gistId: o.gistId || '',
        webhookUrl: o.webhookUrl || '',
        syncKey: o.syncKey || 'default'
      };
    } catch (e) {
      return { provider: 'none', autoSync: true, gistToken: '', gistId: '', webhookUrl: '', syncKey: 'default' };
    }
  }

  function saveCloudConfig(cfg) {
    try {
      localStorage.setItem(WB_CLOUD_KEY, JSON.stringify(cfg));
    } catch (e) {}
  }

  var GIST_FILENAME = 'ielts-zhenjing-cloud-sync.json';
  var syncInFlight = false;
  var autoSyncTimer = null;
  var pendingCloudPush = false;
  var lastAutoPullAt = 0;

  function notifyPageSynced() {
    updateBadges();
    if (typeof global.load === 'function' && typeof global.refreshStats === 'function') {
      try { global.load(); global.refreshStats(); } catch (e) {}
    }
    if (typeof global.dispatchEvent === 'function' && typeof CustomEvent !== 'undefined') {
      try { global.dispatchEvent(new CustomEvent('wb:synced', { detail: getStats() })); } catch (e) {}
    }
  }

  function isCloudReady(cfg) {
    cfg = cfg || loadCloudConfig();
    if (!cfg || cfg.provider === 'none') return false;
    if (cfg.provider === 'gist') return !!(cfg.gistToken && cfg.gistId);
    if (cfg.provider === 'webhook') return !!cfg.webhookUrl;
    return false;
  }

  function generatePairingLink() {
    var cfg = loadCloudConfig();
    if (!isCloudReady(cfg)) throw new Error('请先在本机完成首次云端连接，再生成另一台设备的一键配对链接');
    var payload = {
      p: cfg.provider,
      gt: cfg.gistToken || '',
      gi: cfg.gistId || '',
      wu: cfg.webhookUrl || '',
      sk: cfg.syncKey || 'default'
    };
    var b64 = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
    var base = 'https://tabi-shiori.github.io/ielts-reading/review/';
    if (typeof window !== 'undefined' && window.location && /^https?:/i.test(window.location.origin)) {
      var path = window.location.pathname;
      var rootIdx = path.indexOf('/ielts-reading/');
      if (rootIdx >= 0) base = window.location.origin + path.slice(0, rootIdx + 15) + 'review/';
    }
    return base + '#wbpair=' + b64;
  }

  function checkCloudPairingHash() {
    if (typeof window === 'undefined' || !window.location || !window.location.hash) return false;
    var m = window.location.hash.match(/[#&]wbpair=([A-Za-z0-9_-]+)/);
    if (!m) return false;
    try {
      var json = new TextDecoder().decode(base64UrlToBytes(m[1]));
      var p = JSON.parse(json);
      if (!p || !p.p) return false;
      var cfg = {
        provider: p.p,
        autoSync: true,
        gistToken: p.gt || '',
        gistId: p.gi || '',
        webhookUrl: p.wu || '',
        syncKey: p.sk || 'default'
      };
      saveCloudConfig(cfg);
      if (window.history && window.history.replaceState) {
        var cleanHash = window.location.hash.replace(/([#&])wbpair=[A-Za-z0-9_-]+&?/, '$1').replace(/^[#&]+$/, '');
        window.history.replaceState(null, '', window.location.pathname + window.location.search + cleanHash);
      }
      cloudSyncNow('both').then(function () {
        notifyPageSynced();
        if (typeof global.dispatchEvent === 'function' && typeof CustomEvent !== 'undefined') {
          global.dispatchEvent(new CustomEvent('wb:paired', { detail: cfg }));
        }
      }).catch(function () {});
      return true;
    } catch (e) {
      return false;
    }
  }

  async function gistCreate(token) {
    if (!token) throw new Error('请先粘贴 GitHub 云同步密钥（仅勾选 gist 权限即可）');
    // Check if an existing IELTS Zhenjing sync gist already exists on this account so devices auto-discover!
    var trimmed = token.trim();
    var headers = {
      'Accept': 'application/vnd.github+json',
      'Authorization': 'Bearer ' + trimmed
    };
    try {
      var listRes = await fetch('https://api.github.com/gists?per_page=30', { method: 'GET', headers: headers, cache: 'no-store' });
      if (listRes.ok) {
        var listData = await listRes.json();
        if (Array.isArray(listData)) {
          for (var i = 0; i < listData.length; i++) {
            var g = listData[i];
            if (g && g.files && g.files[GIST_FILENAME]) {
              // Found existing cloud weakbook! Connect & bidirectional merge automatically!
              var cfgFound = loadCloudConfig();
              cfgFound.provider = 'gist';
              cfgFound.autoSync = true;
              cfgFound.gistToken = trimmed;
              cfgFound.gistId = g.id;
              saveCloudConfig(cfgFound);
              await cloudSyncNow('both');
              notifyPageSynced();
              return { gistId: g.id, htmlUrl: g.html_url, reusedExisting: true };
            }
          }
        }
      }
    } catch (e) {}

    var snap = exportFullSnapshot();
    var files = {};
    files[GIST_FILENAME] = { content: JSON.stringify(snap, null, 2) };
    var res = await fetch('https://api.github.com/gists', {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, headers),
      body: JSON.stringify({
        description: '《雅思词汇真经》薄弱词与全站学习进度私有云同步库 (IELTS Zhenjing Cloud Weakbook)',
        public: false,
        files: files
      })
    });
    if (!res.ok) {
      var errTxt = await res.text();
      throw new Error('开启云同步失败（HTTP ' + res.status + '）：请确认密钥有效且已勾选 Gist 权限。' + (errTxt ? ' ' + errTxt.slice(0, 100) : ''));
    }
    var data = await res.json();
    var cfg = loadCloudConfig();
    cfg.provider = 'gist';
    cfg.autoSync = true;
    cfg.gistToken = trimmed;
    cfg.gistId = data.id;
    saveCloudConfig(cfg);

    var store = loadStore();
    store.lastCloudSyncAt = Date.now();
    saveStore(store, true);
    notifyPageSynced();
    return { gistId: data.id, htmlUrl: data.html_url, reusedExisting: false };
  }

  async function cloudSyncNow(mode, opts) {
    // mode: 'both' (pull -> merge -> push), 'pull', 'push'
    mode = mode || 'both';
    opts = opts || {};
    var cfg = loadCloudConfig();
    if (!isCloudReady(cfg)) throw new Error('尚未配置云端同步通道');
    if (syncInFlight) return { busy: true };
    syncInFlight = true;

    try {
      var mergeRes = null;
      if (cfg.provider === 'gist') {
        var headers = {
          'Accept': 'application/vnd.github+json',
          'Authorization': 'Bearer ' + cfg.gistToken.trim()
        };
        if (mode === 'both' || mode === 'pull') {
          var getRes = await fetch('https://api.github.com/gists/' + encodeURIComponent(cfg.gistId.trim()), {
            method: 'GET',
            headers: headers,
            cache: 'no-store'
          });
          if (!getRes.ok) throw new Error('拉取云端 Gist 失败（HTTP ' + getRes.status + '）');
          var gData = await getRes.json();
          var fObj = gData.files && (gData.files[GIST_FILENAME] || gData.files[Object.keys(gData.files)[0]]);
          if (fObj && fObj.content) {
            var remoteSnap = JSON.parse(fObj.content);
            mergeRes = mergeFullSnapshot(remoteSnap, true);
          }
          lastAutoPullAt = Date.now();
        }
        if (mode === 'both' || mode === 'push') {
          var snapToPush = exportFullSnapshot();
          var files = {};
          files[GIST_FILENAME] = { content: JSON.stringify(snapToPush) };
          var bodyStr = JSON.stringify({ files: files });
          var useKeepalive = !!opts.keepalive && bodyStr.length < 55000;
          var patchRes = await fetch('https://api.github.com/gists/' + encodeURIComponent(cfg.gistId.trim()), {
            method: 'PATCH',
            headers: Object.assign({ 'Content-Type': 'application/json' }, headers),
            body: bodyStr,
            keepalive: useKeepalive
          });
          if (!patchRes.ok) throw new Error('推送至云端 Gist 失败（HTTP ' + patchRes.status + '）');
          pendingCloudPush = false;
          var st = loadStore();
          st.lastCloudSyncAt = Date.now();
          saveStore(st, true);
        }
      } else if (cfg.provider === 'webhook') {
        var url = cfg.webhookUrl.trim();
        var sk = encodeURIComponent(cfg.syncKey || 'default');
        if (mode === 'both' || mode === 'pull') {
          var r1 = await fetch(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'action=pull&key=' + sk, { method: 'GET', cache: 'no-store' });
          if (!r1.ok) throw new Error('拉取云表格数据失败（HTTP ' + r1.status + '）');
          var d1 = await r1.json();
          if (d1 && d1.snapshot) {
            mergeRes = mergeFullSnapshot(d1.snapshot, true);
          }
          lastAutoPullAt = Date.now();
        }
        if (mode === 'both' || mode === 'push') {
          var snapW = exportFullSnapshot();
          var wBody = JSON.stringify({ action: 'push', key: cfg.syncKey || 'default', snapshot: snapW });
          var r2 = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: wBody,
            keepalive: !!opts.keepalive && wBody.length < 55000
          });
          if (!r2.ok) throw new Error('推送至云表格失败（HTTP ' + r2.status + '）');
          pendingCloudPush = false;
          var st2 = loadStore();
          st2.lastCloudSyncAt = Date.now();
          saveStore(st2, true);
        }
      }
      if (mergeRes) notifyPageSynced();
      return { ok: true, merged: mergeRes, syncedAt: Date.now(), stats: getStats() };
    } finally {
      syncInFlight = false;
    }
  }

  function scheduleAutoCloudSync() {
    var cfg = loadCloudConfig();
    if (!isCloudReady(cfg) || !cfg.autoSync) return;
    pendingCloudPush = true;
    clearTimeout(autoSyncTimer);
    autoSyncTimer = setTimeout(function () {
      cloudSyncNow('both').catch(function () {});
    }, 1200);
  }

  function flushPendingCloudSync() {
    if (!pendingCloudPush) return;
    var cfg = loadCloudConfig();
    if (!isCloudReady(cfg) || !cfg.autoSync) return;
    clearTimeout(autoSyncTimer);
    cloudSyncNow('push', { keepalive: true }).catch(function () {});
  }

  function autoPullFromCloudIfReady(force) {
    var cfg = loadCloudConfig();
    if (!isCloudReady(cfg) || !cfg.autoSync) return;
    if (!force && (Date.now() - lastAutoPullAt < 15000)) return;
    cloudSyncNow(pendingCloudPush ? 'both' : 'pull').catch(function () {});
  }

  function getDynamicMetaCache() {
    try { return JSON.parse(localStorage.getItem(WB_DYNMETA_KEY) || '{}'); } catch (e) { return {}; }
  }

  // Deep-link word jump helper on chapter pages (#word=suspension)
  function checkChapterDeepLink() {
    if (typeof window === 'undefined' || !window.location || !window.location.hash) return;
    var m = window.location.hash.match(/[#&]word=([^&]+)/);
    if (!m) return;
    var targetWord = decodeURIComponent(m[1]);
    setTimeout(function () {
      if (typeof global.jumpToWord === 'function') {
        global.jumpToWord(targetWord);
      } else if (typeof global.openCard === 'function') {
        global.openCard(targetWord);
      }
    }, 180);
  }

  function bootLifecycle() {
    var pairedNow = checkCloudPairingHash();
    scanOriginChapters();
    updateBadges();
    checkChapterDeepLink();
    if (!pairedNow) {
      autoPullFromCloudIfReady(true);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        flushPendingCloudSync();
      } else if (document.visibilityState === 'visible') {
        autoPullFromCloudIfReady(false);
      }
    });
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', flushPendingCloudSync);
      window.addEventListener('focus', function () { autoPullFromCloudIfReady(false); });
    }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bootLifecycle);
    } else {
      bootLifecycle();
    }
  }

  global.IELTSWeakbook = {
    WB_KEY: WB_KEY,
    KNOWN_CHAPTERS: KNOWN_CHAPTERS,
    resolveChapter: resolveChapter,
    chapterHref: chapterHref,
    makeId: makeId,
    loadStore: loadStore,
    saveStore: saveStore,
    scanOriginChapters: scanOriginChapters,
    record: record,
    getStats: getStats,
    getTier: getTier,
    isLeechEntry: isLeechEntry,
    isItemDue: isItemDue,
    requiredStreak: requiredStreak,
    requiredActive: requiredActive,
    computeWeakScore: computeWeakScore,
    dominantErrorType: dominantErrorType,
    updateBadges: updateBadges,
    getDynamicMetaCache: getDynamicMetaCache,
    exportFullSnapshot: exportFullSnapshot,
    mergeFullSnapshot: mergeFullSnapshot,
    generateSyncCode: generateSyncCode,
    applySyncCode: applySyncCode,
    loadCloudConfig: loadCloudConfig,
    saveCloudConfig: saveCloudConfig,
    isCloudReady: isCloudReady,
    generatePairingLink: generatePairingLink,
    scheduleAutoCloudSync: scheduleAutoCloudSync,
    gistCreate: gistCreate,
    cloudSyncNow: cloudSyncNow
  };
})(typeof window !== 'undefined' ? window : globalThis);
