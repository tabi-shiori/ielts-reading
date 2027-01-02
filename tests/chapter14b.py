"""Check the chapter, its media and the hand-off between reading and review.
Run python3 tests/chapter14b.py. Browser requests are handled by tests/browser.py.
"""
from html import unescape
import json
import os
import re
import shutil

from browser import ROOT, Site, errors, sync_playwright

CHAPTER = ROOT / 'ch14b'
KEY = 'ielts-ch14b-p177-181-v1'
PAGE = (CHAPTER / 'index.html').read_text(encoding='utf-8')
DATA = json.loads(re.search(r'^const DATA = (.+);$', PAGE, re.M)[1])
GROUP, = DATA['groups']
WORDS = [item['w'] for item in DATA['words']]


def check_materials():
    assert len(set(WORDS)) == len(WORDS) == 68
    assert set(DATA['hints']) == set(DATA['synonyms']) == set(WORDS)
    assert {t['w']: t['alts'] for t in DATA['words'] if t.get('alts')} == {'harbour': ['harbor']}
    spans = []
    assert [p['sec'] for p in GROUP['paras']] == list('ABCDEF')
    for p in GROUP['paras']:
        assert unescape(re.sub('<[^>]+>', '', p['html'])) == p['plain']
        marked = re.findall(r'<span class="tw" data-w="([^"]+)">([^<]+)</span>', p['html'])
        assert [w for w, _ in marked] == p['words']
        assert p['zh'] and p['label']
        spans.extend(p['words'])
    assert spans == GROUP['words'] and sorted(spans) == sorted(WORDS)
    assert GROUP['passage'] == '\n\n'.join(p['plain'] for p in GROUP['paras'])
    texts = {p['sec']: p['plain'] for p in GROUP['paras']}
    assert len(GROUP['syntax']) == 5
    for item in GROUP['syntax']:
        assert item['en'] in texts[item['sec']] and item['trap'] and item['template']
    questions = GROUP['qgroups']
    assert [(q['type'], len(q['items'])) for q in questions] == [('tfng', 5), ('gap', 4), ('mcq', 4)]
    assert [q['num'] for group in questions for q in group['items']] == list(range(1, 14))
    for group in questions:
        for item in group['items']:
            quote = re.match(r'§([A-F]) “(.+?)” ', item['why'])
            assert quote and quote[1] == item['sec'] and quote[2] in texts[item['sec']], item['num']
            if group['type'] == 'gap':
                assert '{{' + str(item['num']) + '}}' in group['body']
                assert group['maxWords'] == 1 and len(item['a'].split()) == 1
                assert re.search(r'\b' + item['a'] + r'\b', quote[2], re.I)
            if group['type'] == 'mcq':
                assert [k for k, _ in item['opts']] == list('ABCD')
    assert sum(q['a'] not in WORDS for q in questions[1]['items']) >= 3
    assert 3 <= len(GROUP['sources']) <= 5
    assert all(s['url'].startswith('https://') for s in GROUP['sources'])
    assert len(GROUP['sources'][0]['links']) == 4
    assert all(not re.search('[A-Za-z]', zh) for w in DATA['words'] for _, zh in w['senses'])
    assert all(not re.search('[A-Za-z]', zh) for zh in DATA['hints'].values())
    for w, synonyms in DATA['synonyms'].items():
        for phrase in synonyms:
            assert 1 <= len(phrase.split()) <= 4
            assert not any(w[i:i+5] in phrase.lower() for i in range(len(w) - 4)), (w, phrase)
    assert [q['w'] for q in DATA['cloze']] == WORDS
    for q in DATA['cloze']:
        assert q['s'].count('___') == 1 and q['s'].replace('___', q['w']) == q['full']
        assert len(q['opts']) == 3 and len(set(q['opts'] + [q['w']])) == 4
        assert set(q['opts']) <= set(WORDS) and q['full'] not in GROUP['passage'] and q['zh']
    assert len(DATA['writing']) == 18
    assert all(q['zh'] and q['w'] in WORDS for q in DATA['writing'])
    manifest = json.loads((CHAPTER / 'audio_manifest.json').read_text(encoding='utf-8'))
    spoken = (WORDS + [w['ex_en'] for w in DATA['words']] + [q['full'] for q in DATA['cloze']]
              + [q['ex'] for q in DATA['writing']] + list(texts.values()) + [s['en'] for s in GROUP['syntax']])
    assert len(manifest) == len(spoken) == len(set(spoken)) == 233
    assert set(spoken) == set(DATA['audio'])
    assert DATA['audio'] == {text: 'audio/' + filename for filename, text in manifest.items()}
    files = list((CHAPTER / 'audio').glob('*.mp3'))
    assert {p.name for p in files} == set(manifest) and all(p.stat().st_size > 1000 for p in files)
    catalog = json.loads((ROOT / 'review/catalog.js').read_text().split('window.WB_CATALOG = ')[1].strip().removesuffix(';'))
    ch, = [ch for ch in catalog['chapters'] if ch['id'] == 'ch14b']
    assert ch['key'] == KEY and ch['pages'] == DATA['pageRange']
    entries = [e for e in catalog['words'] if e['ch'] == ch['id']]
    assert [e['w'] for e in entries] == WORDS
    for e in entries:
        assert e['ctxSent'].replace('[[', '').replace(']]', '') in texts[e['ctxSec']]
        assert e['audio'] == '../ch14b/' + DATA['audio'][e['w']]
        assert e['cloze']['audio'] == '../ch14b/' + DATA['audio'][e['cloze']['full']]
    print('OK · 68 words and contexts, 13 questions, 5 syntax notes, 68 clozes, 18 writing examples, 233 recordings')


def check_reader(browser):
    site = Site(browser, 390)
    p = site.goto('')
    p.click('.featured a[href="./ch14b/"]')
    p.wait_for_selector('#paras .tw')
    assert p.locator('#paras .tw').count() == 68
    assert p.locator('#sourcesBox, .sx-trap').count() == 6
    assert not p.locator('#sourcesBox').is_visible()
    assert p.locator('#paras .tr:visible').count() == 0
    p.check('#trToggle')
    assert p.locator('#paras .tr:visible').count() == 6
    p.click('[data-m="hint"]')
    word = p.locator('.tw[data-w="steamer"]')
    assert word.inner_text() == DATA['hints']['steamer']
    word.press('Enter')
    assert word.inner_text() == 'steamers'
    word.press('Enter')
    assert p.locator('#pop .tw-inline').inner_text() == 'steamers'
    p.keyboard.press('Escape')
    assert word.evaluate('(el) => document.activeElement === el')
    p.click('[data-m="hl"]')
    p.fill('#rgap6', 'LOCOMOTIVE')
    p.click('[data-t="words"]')
    p.fill('#wSearch', 'harbor')
    assert p.locator('#lexList .lexw').all_inner_texts() == ['harbour']
    p.click('#lexList .lexw')
    p.click('#pop [data-jump]')
    p.wait_for_selector('.tw-pulse[data-w="harbour"]')
    assert p.input_value('#rgap6') == 'LOCOMOTIVE'
    answers = ['FALSE', 'TRUE', 'NOT GIVEN', 'TRUE', 'FALSE', 'LOCOMOTIVE', 'bags',
               'quarantine', 'name', 'B', 'D', 'A', 'C']
    for n, a in enumerate(answers, 1):
        if 6 <= n <= 9:
            p.fill(f'#rgap{n}', a)
        else:
            p.check(f'input[name="rq{n}"][value="{a}"]')
    p.click('#submitQ')
    assert '13 / 13' in p.inner_text('#qScore')
    assert p.evaluate('loadReadingRecord().score') == 13
    assert p.evaluate('Object.keys(S)') == []
    assert p.locator('#sourcesBox .src-ref:visible').count() == 5
    assert p.locator('.sx-trap:visible').count() == 5
    assert p.locator('#readingBox .jump-sec').count() == 13
    p.click('#rfb13 .jump-sec')
    p.wait_for_selector('#sec-F.sec-pulse')
    p.fill('#rgap7', 'whole bags')
    p.click('#submitQ')
    assert '12 / 13' in p.inner_text('#qScore') and 'ONE WORD ONLY' in p.inner_text('#rfb7')
    p.click('#redoQ')
    assert p.input_value('#rgap6') == '' and not p.locator('#sourcesBox').is_visible()
    assert p.locator('#readingBox :checked').count() == 0 and p.locator('#trToggle').is_checked()
    assert p.evaluate("matchSpell('Harbor','harbour') && !matchSpell('railroad','railway') && !matchSpell('oars','oar')")
    assert p.evaluate("""WL.every(w=>document.querySelector('.tw[data-w="'+w+'"]') &&
        WORD_CTX[w].sentHtml.includes('tw-inline') && !cardHTML(w, true).includes('undefined'))""")
    print('OK · mobile reader, keyboard, search, draft retention, grading, evidence, sources, spelling')
    site.close()


def check_exercises(browser):
    site = Site(browser)
    p = site.goto('ch14b/')
    p.click('#readAll')
    for index in range(6):
        p.wait_for_function("""i => player.dataset.key === DATA.groups[0].paras[i].plain &&
            !player.paused && player.currentTime > 0 && player.duration > 5""", arg=index, timeout=15000)
        # Let the decoder finish each complete clip. Our offline server does not implement Range.
        p.evaluate("player.playbackRate = 12")
    p.wait_for_function('player.ended && !seqMode', timeout=15000)
    p.click('[data-i="quiz"]')
    cycle = []
    for n in range(4):
        if n:
            p.evaluate('document.querySelector("#quizNew").click()')
        picked = p.evaluate("""() => quiz.vocab.map(({w, opts}, i) => {
            if (new Set(opts).size !== 4 || opts.some(o=> o!==w && confusable(w,o))) throw Error(w);
            document.querySelector('input[name=qv'+i+'][value="'+w+'"]').click();
            return w;
        })""")
        assert len(picked) == 17
        cycle.extend(picked)
        p.evaluate('document.querySelector("#quizSubmit").click()')
        assert '17 / 17' in p.inner_text('#quizScore') and p.is_disabled('#quizSubmit')
    assert sorted(cycle) == sorted(WORDS)
    p.click('#backRead')
    p.select_option('#ccScope', 'sec:0')
    p.click('#ccGo')
    assert sorted(p.evaluate('cc.qs.map(q => q.w)')) == sorted(GROUP['paras'][0]['words'])
    p.click('[data-t="drill"]')
    p.click('[data-dl="all"]')
    for kind in ['en2zh', 'zh2en', 'cloze', 'syn']:
        p.click(f'[data-d="{kind}"]')
        questions = p.evaluate('drill.qs.map(q=>q.w)')
        expect = [w for w in WORDS if kind != 'syn' or DATA['synonyms'][w]]
        assert sorted(questions) == sorted(expect)
        if kind != 'zh2en':
            assert p.evaluate("""drill.qs.every(q => new Set(q.opts).size === 4 &&
                q.opts.filter(x => q.correct.includes(x)).length === 1)""")
    p.click('[data-t="write"]')
    assert p.locator('#wlist li').count() == 18
    p.click('[data-wcat="task1"]')
    assert p.locator('#wlist li').count() == 8
    p.click('[data-wcat="task2"]')
    assert p.locator('#wlist li').count() == 10
    p.click('[data-t="words"]')
    by_topic = []
    for topic in sorted({w['topic'] for w in DATA['words']}):
        p.click(f'[data-pf="{topic}"]')
        by_topic.extend(p.locator('#lexList .lexw').all_inner_texts())
    assert sorted(by_topic) == sorted(WORDS)
    print('OK · playback A–F, vocabulary cycle, paragraph practice, 4 drills, writing and 7 themes')
    site.close()


def check_review(browser):
    a = Site(browser, 390)
    p = a.goto('ch14b/')
    for _ in range(2):
        p.click('#paras [data-w="harbour"]')
        p.click('#pop [data-mark="no"]')
    assert p.inner_text('[data-wb-badge]') == '1'
    snapshot = p.evaluate('IELTSWeakbook.exportFullSnapshot()')
    assert snapshot['weakbook']['items']['ch14b::harbour']['lapses'] == 2
    a.close()
    b = Site(browser, 390, snapshot)
    b.connect()  # Local request handler, no GitHub credentials or network access.
    p = b.goto()
    p.wait_for_function("document.getElementById('stLeech').textContent === '1'")
    p.click('[data-t="ledger"]')
    p.select_option('#lgChapter', 'ch14b')
    assert 'p.177–181' in p.inner_text('#lgList')
    assert 'harbour' in p.inner_text('#lgList')
    p.click('#lgList a[href*="word=harbour"]')
    p.wait_for_selector('#sec-B .tw.tw-pulse[data-w="harbour"]')
    assert p.evaluate("S.harbour.last") == 'no'
    assert p.evaluate("IELTSWeakbook.loadStore().items['ch14b::harbour'].lapses") == 2
    print('OK · independent phone context, cloud fixture, ledger filter and return to the exact sentence')
    b.close()


def main():
    check_materials()
    with sync_playwright() as pl:
        chromium = os.environ.get('CHROMIUM') or shutil.which('chromium') or shutil.which('google-chrome')
        browser = pl.chromium.launch(executable_path=chromium, headless=True)
        try:
            check_reader(browser)
            check_exercises(browser)
            check_review(browser)
            assert not errors, errors
        finally:
            browser.close()


if __name__ == '__main__':
    main()
