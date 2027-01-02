"""Run with python3 tests/chapter15a.py. All site and sync requests are local fixtures."""
import json
import os
import re
import shutil
from html import unescape
from browser import ROOT, Site, errors, sync_playwright


CH = ROOT / 'ch15a'
PAGE = (CH / 'index.html').read_text(encoding='utf-8')
KEY = 'ielts-ch15a-p184-195-v1'
DATA = json.loads(re.search(r'^const DATA = (.+);$', PAGE, re.M)[1])
GROUP, = DATA['groups']
WORDS = [e['w'] for e in DATA['words']]
ANSWERS = ['TRUE', 'NOT GIVEN', 'TRUE', 'FALSE', 'FALSE',
           'French', 'visa', 'nose', 'exceptions', 'C', 'A', 'D', 'B']


def check_content():
    assert len(WORDS) == len(set(WORDS)) == 69
    assert (WORDS[0], WORDS[-1]) == ('republic', 'immigrate')
    assert set(WORDS) == set(DATA['hints']) == set(DATA['synonyms'])
    assert {e['w']: e['alts'] for e in DATA['words'] if e.get('alts')} == {
        'organisation': ['organization']
    }
    text = {}
    spans = []
    for p in GROUP['paras']:
        text[p['sec']] = p['plain']
        assert unescape(re.sub('<[^>]+>', '', p['html'])) == p['plain']
        assert p['zh'] and p['words'] == re.findall(r'data-w="([^"]+)"', p['html'])
        spans.extend(p['words'])
    assert ''.join(text) == 'ABCDEF' and '\n\n'.join(text.values()) == GROUP['passage']
    assert spans == GROUP['words'] and sorted(spans) == sorted(WORDS)
    assert len(GROUP['sources']) == len(GROUP['syntax']) == 5
    for e in GROUP['syntax']:
        assert e['en'] in text[e['sec']] and e['trap'] and e['template']
    for e in DATA['words']:
        assert e.get('confuse') and e.get('colloc')
        assert not re.search('[A-Za-z]', DATA['hints'][e['w']])
        assert all(not re.search('[A-Za-z]', z) for _, z in e['senses'])
        w = e['w'].lower()
        for alt in DATA['synonyms'][e['w']]:
            assert 1 <= len(alt.split()) <= 4
            assert not any(w[i:i+5] in alt.lower() for i in range(len(w)-4))
    groups = GROUP['qgroups']
    assert [(g['type'], len(g['items'])) for g in groups] == [('tfng', 5), ('gap', 4), ('mcq', 4)]
    qs = [q for g in groups for q in g['items']]
    assert [q['num'] for q in qs] == list(range(1, 14))
    assert [q['a'] for q in qs] == ANSWERS
    for q in qs:
        quote = re.match(r'§([A-F]) “(.+?)” ', q['why'])
        assert quote and quote[1] == q['sec'] and quote[2] in text[q['sec']]
    assert groups[1]['maxWords'] == 1
    for q in groups[1]['items']:
        assert '{{' + str(q['num']) + '}}' in groups[1]['body']
        assert q['a'].lower() not in WORDS and len(q['a'].split()) == 1
        assert re.search(r'\b' + q['a'] + r'\b', text[q['sec']])
    assert [q['w'] for q in DATA['cloze']] == WORDS
    for c in DATA['cloze']:
        assert c['s'].count('___') == 1 and c['s'].replace('___', c['w']) == c['full']
        assert len(c['opts']) == 3 and len(set(c['opts'] + [c['w']])) == 4
        assert set(c['opts']) <= set(WORDS) and c['full'] not in GROUP['passage']
    spoken = WORDS + list(text.values()) + [w['ex_en'] for w in DATA['words']]
    spoken += [c['full'] for c in DATA['cloze']] + [x['ex'] for x in DATA['writing']]
    spoken += [x['en'] for x in GROUP['syntax']]
    manifest = json.loads((CH/'audio_manifest.json').read_text(encoding='utf-8'))
    assert len(manifest) == len(spoken) == len(set(spoken)) == 236
    assert set(spoken) == set(DATA['audio'])
    assert DATA['audio'] == {s: 'audio/' + f for f, s in manifest.items()}
    files = list((CH/'audio').glob('*.mp3'))
    assert {p.name for p in files} == set(manifest) and all(p.stat().st_size > 1000 for p in files)
    catalog = json.loads((ROOT/'review/catalog.js').read_text(encoding='utf-8')
                         .split('window.WB_CATALOG = ')[1].strip().removesuffix(';'))
    chapter, = [c for c in catalog['chapters'] if c['id'] == 'ch15a']
    assert chapter['key'] == KEY and chapter['pages'] == DATA['pageRange']
    entries = [e for e in catalog['words'] if e['ch'] == 'ch15a']
    assert [e['w'] for e in entries] == WORDS
    for e in entries:
        assert e['ctxSent'].replace('[[', '').replace(']]', '') in text[e['ctxSec']]
        assert e['audio'] == '../ch15a/' + DATA['audio'][e['w']]
        assert e['cloze']['audio'] == '../ch15a/' + DATA['audio'][e['cloze']['full']]
    print('OK · 69 targets, independent clozes, 13 evidence links, 236 audio files, review catalog')


def check_reading(browser):
    session = Site(browser, 375)
    p = session.goto('')
    p.locator('a[href="./ch15a/"]').first.click()
    p.wait_for_selector('#paras .tw')
    assert p.locator('#paras .tw').count() == 69 and not p.locator('#sourcesBox').is_visible()
    p.check('#trToggle')
    assert p.locator('#paras .tr:visible').count() == 6
    p.click('[data-m=plain]')
    assert p.locator('.secnav:visible,.syntax-box:visible,.tr:visible,.tw[tabindex="0"]').count() == 0
    p.click('#startClock')
    assert p.is_visible('#elapsed')
    p.fill('#rgap6', 'FRENCH')
    p.click('[data-t=words]')
    p.fill('#wSearch', 'organization')
    assert p.locator('#lexList .lexw').all_inner_texts() == ['organisation']
    p.click('[data-t=read]')
    assert p.input_value('#rgap6') == 'FRENCH'
    for i, a in enumerate(ANSWERS, 1):
        if 6 <= i <= 9:
            p.fill(f'#rgap{i}', a.upper())
        else:
            p.check(f'input[name=rq{i}][value="{a}"]')
    p.click('#submitQ')
    assert '13 / 13' in p.inner_text('#qScore')
    assert p.evaluate('loadReadingRecord().score===13 && clockStart===null && !Object.keys(S).length')
    assert p.locator('.sx-trap:visible').count() == p.locator('.src-ref:visible').count() == 5
    p.click('#rfb11 .jump-sec')
    p.wait_for_selector('#sec-E.sec-pulse')
    p.fill('#rgap9', 'special exceptions')
    p.click('#submitQ')
    assert '12 / 13' in p.inner_text('#qScore') and 'ONE WORD ONLY' in p.inner_text('#rfb9')
    p.click('#redoQ')
    assert p.input_value('#rgap6') == '' and not p.is_visible('#sourcesBox')
    p.click('[data-m=hl]')
    assert p.locator('#paras .tr:visible').count() == 6
    p.click('#readAll')
    p.wait_for_function('player.currentTime > 0 && player.duration > 30 && !player.paused')
    p.click('[data-m=plain]')
    assert p.evaluate('player.paused && !seqMode')
    assert p.locator('#paras .para.active').count() == 0
    p.click('[data-m=hl]')
    p.click('[data-i=quiz]')
    rotation = []
    for n in range(3):
        if n:
            p.click('#quizNew')
        batch = p.evaluate("""() => quiz.vocab.map(({w,opts},i) => {
          if (new Set(opts.map(ccZh)).size !== 4 || opts.some(x=>x!==w && confusable(w,x))) throw Error(w);
          document.querySelector('input[name=qv'+i+'][value="'+w+'"]').click();
          return w;
        })""")
        assert len(batch) == 23
        rotation.extend(batch)
        p.click('#quizSubmit')
        assert '23 / 23' in p.inner_text('#quizScore') and p.is_disabled('#quizSubmit')
    assert sorted(rotation) == sorted(WORDS)
    assert p.evaluate('matchSpell("Organization","organisation") && !matchSpell("immigrate","emigrate")')
    print('OK · mobile focus mode and clock, two grading paths, audio, 3 × 23 quiz, spelling variants')
    session.close()


def check_sync(browser):
    first = Site(browser)
    p = first.goto('ch15a/')
    for _ in range(2):
        p.click('#paras [data-w=authority]')
        p.click('#pop [data-mark=no]')
    snap = p.evaluate('IELTSWeakbook.exportFullSnapshot()')
    assert snap['weakbook']['items']['ch15a::authority']['lapses'] == 2
    assert p.inner_text('[data-wb-badge]') == '1'
    first.close()
    other = Site(browser, 390, snap)
    other.connect()
    p = other.goto()
    p.wait_for_function("document.getElementById('stLeech').textContent === '1'")
    p.click('[data-t=ledger]')
    p.select_option('#lgChapter', 'ch15a')
    assert '词序 1–69' in p.inner_text('#lgList') and 'authority' in p.inner_text('#lgList')
    p.click('#lgList a[href*="word=authority"]')
    p.wait_for_selector('#sec-F .tw.tw-pulse[data-w=authority]')
    assert p.evaluate("S.authority.last==='no' && IELTSWeakbook.loadStore().items['ch15a::authority'].lapses===2")
    print('OK · isolated sync fixture → review ledger → exact paragraph in Ch.15A')
    other.close()


if __name__ == '__main__':
    check_content()
    with sync_playwright() as pl:
        chrome = os.environ.get('CHROMIUM') or shutil.which('chromium') or shutil.which('google-chrome')
        browser = pl.chromium.launch(executable_path=chrome, headless=True)
        try:
            check_reading(browser)
            check_sync(browser)
            assert not errors, errors
        finally:
            browser.close()
