#!/usr/bin/env python3
"""
Compile unified word/synonym/cloze/context/audio catalog for /review/index.html
across all live SRS chapters (Ch.3-Ch.11 legacy repos + Ch.12A-Ch.22 local chapters).

Idempotent & future-proof:
- Automatically discovers any new ch<NN><a|b|c>/index.html in ielts-reading.
- Preserves legacy external chapters (ch3..ch11) from existing review/catalog.js
  even when external repositories are not mounted on disk.
"""
import glob
import json
import os
import re
from collections import Counter

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TABI_ROOT = os.path.dirname(REPO_ROOT)
OUT_PATH = os.path.join(REPO_ROOT, 'review', 'catalog.js')

EXTERNAL_CHAPTERS = [
    {
        'id': 'ch3', 'order': 30, 'tag': 'Ch.3', 'title': '动物保护（后半）', 'pages': 'p.040–043',
        'url': 'https://tabi-shiori.github.io/ielts-ch3/',
        'audioBase': '', 'lazyAudioPage': 'https://tabi-shiori.github.io/ielts-ch3/',
        'disk': os.path.join(TABI_ROOT, 'ielts-ch3', 'index.html'),
        'isLocal': False,
    },
    {
        'id': 'ch4', 'order': 40, 'tag': 'Ch.4', 'title': '太空探索', 'pages': 'p.046–051',
        'url': 'https://tabi-shiori.github.io/ielts-ch4/',
        'audioBase': '', 'lazyAudioPage': 'https://tabi-shiori.github.io/ielts-ch4/',
        'disk': os.path.join(TABI_ROOT, 'ielts-ch4', 'index.html'),
        'isLocal': False,
    },
    {
        'id': 'ch5a', 'order': 51, 'tag': 'Ch.5A', 'title': '学校教育（上）', 'pages': 'p.054–059',
        'url': 'https://tabi-shiori.github.io/ielts-ch5/',
        'audioBase': '', 'lazyAudioPage': 'https://tabi-shiori.github.io/ielts-ch5/',
        'disk': os.path.join(TABI_ROOT, 'ielts-ch5', 'index.html'),
        'isLocal': False,
    },
    {
        'id': 'ch5b', 'order': 52, 'tag': 'Ch.5B', 'title': '学校教育（下）', 'pages': 'p.060–065',
        'url': 'https://tabi-shiori.github.io/ielts-ch5b/',
        'audioBase': '', 'lazyAudioPage': 'https://tabi-shiori.github.io/ielts-ch5b/',
        'disk': os.path.join(TABI_ROOT, 'ielts-ch5b', 'index.html'),
        'isLocal': False,
    },
    {
        'id': 'ch5c', 'order': 53, 'tag': 'Ch.5C', 'title': '学校教育（续）', 'pages': 'p.066–071',
        'url': 'https://tabi-shiori.github.io/ielts-ch5c/',
        'audioBase': '', 'lazyAudioPage': 'https://tabi-shiori.github.io/ielts-ch5c/',
        'disk': os.path.join(TABI_ROOT, 'ielts-ch5c', 'index.html'),
        'isLocal': False,
    },
    {
        'id': 'ch5d', 'order': 54, 'tag': 'Ch.5D', 'title': '学校教育（完结）', 'pages': 'p.072–077',
        'url': 'https://tabi-shiori.github.io/ielts-ch5d/',
        'audioBase': '', 'lazyAudioPage': 'https://tabi-shiori.github.io/ielts-ch5d/',
        'disk': os.path.join(TABI_ROOT, 'ielts-ch5d', 'index.html'),
        'isLocal': False,
    },
    {
        'id': 'ch5e', 'order': 55, 'tag': 'Ch.5E', 'title': '学校教育（终章）', 'pages': 'p.078–084',
        'url': 'https://tabi-shiori.github.io/ielts-ch5e/',
        'audioBase': '', 'lazyAudioPage': 'https://tabi-shiori.github.io/ielts-ch5e/',
        'disk': os.path.join(TABI_ROOT, 'ielts-ch5e', 'index.html'),
        'isLocal': False,
    },
    {
        'id': 'ch6', 'order': 60, 'tag': 'Ch.6', 'title': '科技发明', 'pages': 'p.086–094',
        'url': 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch6/',
        'audioBase': 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch6/',
        'disk': os.path.join(TABI_ROOT, 'wildwords-reading', 'ielts-ch6', 'index.html'),
        'isLocal': False,
    },
    {
        'id': 'ch7', 'order': 70, 'tag': 'Ch.7', 'title': '文化历史', 'pages': 'p.096–101',
        'url': 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch7/',
        'audioBase': 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch7/',
        'disk': os.path.join(TABI_ROOT, 'wildwords-reading', 'ielts-ch7', 'index.html'),
        'isLocal': False,
    },
    {
        'id': 'ch8', 'order': 80, 'tag': 'Ch.8', 'title': '语言演化', 'pages': 'p.104–108',
        'url': 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch8/',
        'audioBase': 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch8/',
        'disk': os.path.join(TABI_ROOT, 'wildwords-reading', 'ielts-ch8', 'index.html'),
        'isLocal': False,
    },
    {
        'id': 'ch9a', 'order': 91, 'tag': 'Ch.9A', 'title': '娱乐运动（上）', 'pages': 'p.110–115',
        'url': 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch9/',
        'audioBase': 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch9/',
        'disk': os.path.join(TABI_ROOT, 'wildwords-reading', 'ielts-ch9', 'index.html'),
        'isLocal': False,
    },
    {
        'id': 'ch9b', 'order': 92, 'tag': 'Ch.9B', 'title': '娱乐运动（下）', 'pages': 'p.116–122',
        'url': 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch9b/',
        'audioBase': 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch9b/',
        'disk': os.path.join(TABI_ROOT, 'wildwords-reading', 'ielts-ch9b', 'index.html'),
        'isLocal': False,
    },
    {
        'id': 'ch10a', 'order': 101, 'tag': 'Ch.10A', 'title': '物品材料（上）', 'pages': 'p.124–129',
        'url': 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch10/',
        'audioBase': 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch10/',
        'disk': os.path.join(TABI_ROOT, 'wildwords-reading', 'ielts-ch10', 'index.html'),
        'isLocal': False,
    },
    {
        'id': 'ch10b', 'order': 102, 'tag': 'Ch.10B', 'title': '物品材料（下）', 'pages': 'p.130–133',
        'url': 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch10b/',
        'audioBase': 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch10b/',
        'disk': os.path.join(TABI_ROOT, 'wildwords-reading', 'ielts-ch10b', 'index.html'),
        'isLocal': False,
    },
    {
        'id': 'ch11', 'order': 110, 'tag': 'Ch.11', 'title': '时尚潮流', 'pages': 'p.136–143',
        'url': 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch11/',
        'audioBase': 'https://tabi-shiori.github.io/wildwords-reading/ielts-ch11/',
        'disk': os.path.join(TABI_ROOT, 'wildwords-reading', 'ielts-ch11', 'index.html'),
        'isLocal': False,
    },
]


def slug_order(cid: str) -> int:
    m = re.match(r'^ch(\d+)([a-z]?)$', cid)
    if not m:
        return 999
    num = int(m.group(1))
    sub = (ord(m.group(2)) - ord('a') + 1) if m.group(2) else 0
    return num * 10 + sub


def clean_synonym_list(word: str, syns: list) -> list:
    if not isinstance(syns, list):
        return []
    w_stem = word.lower()[:5] if len(word) >= 5 else word.lower()
    out = []
    for s in syns:
        if not isinstance(s, str):
            continue
        st = s.strip()
        if not st:
            continue
        tokens = re.split(r'[\s-]+', st)
        if len(tokens) > 4:
            continue
        # Reject 5-char stem leak against lemma
        leak = False
        if len(w_stem) >= 4:
            for t in tokens:
                tl = re.sub(r'[^a-z]', '', t.lower())
                if len(tl) >= 4 and tl[:5] == w_stem:
                    leak = True
                    break
        if not leak:
            out.append(st)
    return out


def extract_context_map(groups: list) -> dict:
    ctx = {}
    for g in (groups or []):
        for p in (g.get('paras') or []):
            html = p.get('html', '')
            sec = p.get('sec', '')
            sents = re.split(r'(?<=[.!?])\s+', html)
            for w in (p.get('words') or []):
                if w in ctx:
                    continue
                hit = next((s for s in sents if f'data-w="{w}"' in s), html)
                # Strip span tags except target word marked cleanly
                def repl(m):
                    dw, inner = m.group(1), m.group(2)
                    return f'[[{inner}]]' if dw == w else inner
                clean_s = re.sub(r'<span[^>]*data-w="([^"]+)"[^>]*>([^<]+)</span>', repl, hit)
                clean_s = re.sub(r'<[^>]+>', '', clean_s).strip()
                ctx[w] = {'sec': sec, 'sent': clean_s}
    return ctx


def resolve_audio_url(audio_map: dict, text_key: str, audio_base: str) -> str:
    if not text_key or not audio_base:
        return ''
    val = audio_map.get(text_key, '')
    if not val or val.startswith('data:'):
        return ''
    if val.startswith(('http://', 'https://', '../')):
        return val
    return audio_base + val.lstrip('./')


def parse_chapter_html(spec: dict) -> tuple[dict, list]:
    txt = open(spec['disk'], encoding='utf-8').read()
    m_key = re.search(r"const\s+KEY\s*=\s*['\"]([^'\"]+)['\"]", txt)
    if not m_key:
        raise ValueError(f"Missing storage key in {spec['disk']}")
    ls_key = m_key.group(1)

    m_title = re.search(r'<title>([^<]+)</title>', txt)
    page_title = spec.get('title', '')
    if not page_title and m_title:
        # e.g. 建筑场所（下篇）· 原创雅思学术阅读训练... -> 建筑场所（下篇）
        page_title = m_title.group(1).split('·')[0].strip()

    m_data = re.search(r"const\s+DATA\s*=\s*(\{.*?\});\s*\n", txt, re.S) or re.search(r"const\s+DATA\s*=\s*(\{.*\});", txt)
    if not m_data:
        raise RuntimeError(f"Could not parse DATA in {spec['disk']}")
    data = json.loads(m_data.group(1))

    words_raw = data.get('words', [])
    pages = spec.get('pages') or data.get('pageRange', '')
    if not pages and words_raw:
        p_nums = [w.get('page') for w in words_raw if w.get('page')]
        if p_nums:
            pages = f"p.{min(p_nums):03d}–{max(p_nums):03d}"

    ch_meta = {
        'id': spec['id'],
        'order': spec['order'],
        'key': ls_key,
        'tag': spec['tag'],
        'title': page_title or spec['tag'],
        'pages': pages,
        'url': spec['url'],
        'isLocal': spec['isLocal'],
        'wordCount': len(words_raw),
    }
    if spec.get('lazyAudioPage'):
        ch_meta['lazyAudioPage'] = spec['lazyAudioPage']

    audio_map = data.get('audio', {})
    hints = data.get('hints', {})
    syns_map = data.get('synonyms', {})
    ctx_map = extract_context_map(data.get('groups', []))

    cloze_by_word = {}
    for c in (data.get('cloze') or []):
        cw = c.get('w')
        if not cw or cw in cloze_by_word:
            continue
        raw_opts = c.get('opts') or []
        clean_opts = [o for o in raw_opts if o and o != cw][:3]
        cloze_by_word[cw] = {
            's': c.get('s', ''),
            'zh': c.get('zh', ''),
            'full': c.get('full', ''),
            'form': c.get('form') or cw,
            'opts': clean_opts,
            'audio': resolve_audio_url(audio_map, c.get('full', ''), spec['audioBase']),
        }

    def infer_senses(pos_str: str, zh_str: str) -> list:
        parts = list(re.finditer(r'(?<![A-Za-z])((?:n|v|vt|vi|adj|adv|prep|conj|pron|num|int)\.(?:/(?:n|v|adj|adv)\.)?)\s*', zh_str))
        if parts and parts[0].start() == 0:
            out = []
            for idx, m_pos in enumerate(parts):
                p_lbl = m_pos.group(1)
                seg_end = parts[idx + 1].start() if idx + 1 < len(parts) else len(zh_str)
                seg_zh = zh_str[m_pos.end():seg_end].strip(' \u3000；;')
                if seg_zh:
                    out.append([p_lbl, seg_zh])
            if out:
                return out
        return [[pos_str, zh_str]]

    compiled_words = []
    for w in words_raw:
        lemma = w['w']
        wid = f"{spec['id']}::{lemma}"
        cinfo = ctx_map.get(lemma, {})
        senses_val = w.get('senses') or infer_senses(w.get('pos', ''), w.get('zh', ''))
        entry = {
            'id': wid,
            'ch': spec['id'],
            'w': lemma,
            'ipa': w.get('ipa', ''),
            'pos': w.get('pos', ''),
            'zh': w.get('zh', ''),
            'book_zh': w.get('book_zh', ''),
            'senses': senses_val,
            'poly': bool(w.get('poly')) or len(senses_val) >= 2,
            'page': w.get('page', 0),
            'hint': hints.get(lemma, ''),
            'ctxSec': cinfo.get('sec', ''),
            'ctxSent': cinfo.get('sent', ''),
            'synonyms': clean_synonym_list(lemma, syns_map.get(lemma, [])),
            'confuse': w.get('confuse', ''),
            'colloc': w.get('colloc', ''),
            'deriv': w.get('deriv', ''),
            'note': w.get('note', ''),
            'ex_en': w.get('ex_en', ''),
            'ex_zh': w.get('ex_zh', ''),
            'alts': w.get('alts') or [],
            'audio': resolve_audio_url(audio_map, lemma, spec['audioBase']),
            'exAudio': resolve_audio_url(audio_map, w.get('ex_en', ''), spec['audioBase']),
            'cloze': cloze_by_word.get(lemma),
        }
        # Strip empty string/list fields to keep catalog compact
        compact = {k: v for k, v in entry.items() if v not in ('', [], None, False) or k in ('id', 'ch', 'w', 'pos', 'zh')}
        compiled_words.append(compact)

    return ch_meta, compiled_words


def load_existing_catalog() -> dict:
    if not os.path.exists(OUT_PATH):
        return {'chapters': [], 'words': []}
    txt = open(OUT_PATH, encoding='utf-8').read()
    m = re.search(r'window\.WB_CATALOG\s*=\s*(\{.*\});\s*$', txt, re.S)
    if not m:
        return {'chapters': [], 'words': []}
    return json.loads(m.group(1))


def main():
    prev = load_existing_catalog()
    prev_ch_by_id = {c['id']: c for c in prev.get('chapters', [])}
    prev_words_by_ch = {}
    for w in prev.get('words', []):
        prev_words_by_ch.setdefault(w['ch'], []).append(w)

    chapters_out = []
    words_out = []

    # 1. External chapters (Ch.3-Ch.11)
    for spec in EXTERNAL_CHAPTERS:
        if os.path.exists(spec['disk']):
            ch_meta, c_words = parse_chapter_html(spec)
            chapters_out.append(ch_meta)
            words_out.extend(c_words)
        elif spec['id'] in prev_ch_by_id:
            chapters_out.append(prev_ch_by_id[spec['id']])
            words_out.extend(prev_words_by_ch.get(spec['id'], []))
        else:
            raise ValueError(f"Missing {spec['id']}. Restore review/catalog.js or supply {spec['disk']}.")

    # 2. Local chapters in ielts-reading (Ch.12A .. Ch.22)
    local_htmls = sorted(glob.glob(os.path.join(REPO_ROOT, 'ch*', 'index.html')))
    local_specs = []
    for p in local_htmls:
        cid = os.path.basename(os.path.dirname(p)).lower()
        if not re.match(r'^ch\d+[a-z]?$', cid):
            continue
        local_specs.append({
            'id': cid,
            'order': slug_order(cid),
            'tag': 'Ch.' + cid[2:].upper(),
            'title': '',
            'pages': '',
            'url': f'../{cid}/',
            'audioBase': f'../{cid}/',
            'disk': p,
            'isLocal': True,
        })
    local_specs.sort(key=lambda x: x['order'])

    for spec in local_specs:
        ch_meta, c_words = parse_chapter_html(spec)
        chapters_out.append(ch_meta)
        words_out.extend(c_words)

    chapters_out.sort(key=lambda x: x['order'])
    # Never replace the working catalog with a partial or ambiguous build.
    ids = {ch['id'] for ch in chapters_out}
    if len(ids) != len(chapters_out) or len({c['key'] for c in chapters_out}) != len(ids):
        raise ValueError("Duplicate chapter ID or storage key")
    missing = set(prev_ch_by_id) - ids
    if missing:
        raise ValueError(f"Missing chapters: {sorted(missing)}")
    counts = Counter(w['ch'] for w in words_out)
    for ch in chapters_out:
        if not ch['wordCount'] or ch['wordCount'] != counts[ch['id']]:
            raise ValueError(f"Incomplete chapter: {ch['id']}")
        if not re.fullmatch(r'ielts-ch[0-9]+[a-z]?-p[0-9]+-[0-9]+(?:-mine)?-v[0-9]+', ch['key']):
            raise ValueError(f"Invalid storage key: {ch['key']}")
    if len({w['id'] for w in words_out}) != len(words_out):
        raise ValueError("Duplicate word IDs")
    for w in words_out:
        if w['ch'] not in ids or w['id'] != w['ch'] + '::' + w['w'] or not w.get('zh'):
            raise ValueError(f"Invalid word: {w.get('id')}")
    payload = {
        'generatedAt': '2027-01-02',
        'totalChapters': len(chapters_out),
        'totalWords': len(words_out),
        'chapters': chapters_out,
        'words': words_out,
    }

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    js = '/* Auto-generated by scripts/rebuild_review_catalog.py */\nwindow.WB_CATALOG = ' + json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + ';\n'
    with open(OUT_PATH + '.tmp', 'w', encoding='utf-8') as f:
        f.write(js)
    os.replace(OUT_PATH + '.tmp', OUT_PATH)

    print(f"Built {OUT_PATH}: {len(chapters_out)} chapters, {len(words_out)} words, {len(js.encode('utf-8')):,} bytes.")


if __name__ == '__main__':
    main()
