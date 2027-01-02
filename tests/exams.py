"""Real UI + synthetic devices. All requests are fulfilled locally by tests/browser.py."""
import json
import os
import shutil
from browser import Site, sync_playwright, errors, BASE

def opened(browser, width=390):
    site=Site(browser,width)
    p=site.goto('')
    p.set_default_timeout(7000)
    assert '1,742 / 3,674' in p.inner_text('.bar-label')
    assert p.locator('a.exam-top').is_visible()
    p.click('.exam-entry')
    p.wait_for_selector('[data-start]')
    assert p.inner_text('#included')=='59' and p.inner_text('#optional')=='17'
    assert p.inner_text('#paperTitle')=='The Davies Sisters'
    return site,p

def expect_counts(p,all_count,active,weak):
    assert p.inner_text('#included')==str(active)
    p.click('#nav [data-view=list]')
    assert p.locator('.entry').count()==active
    p.click('[data-filter=extra]')
    assert p.locator('[data-toggle]').count()==all_count
    assert p.inner_text('#weakCount')==str(weak)

def options_and_sources(browser):
    site,p=opened(browser)
    expect_counts(p,17,59,0)
    p.click('[data-toggle=mining]')
    assert p.inner_text('#included')=='60'
    p.reload()
    p.wait_for_selector('[data-start]')
    expect_counts(p,17,60,0)
    p.click('[data-bulk=on]')
    assert p.inner_text('#included')=='76'
    p.click('[data-bulk=off]')
    assert p.inner_text('#included')=='59'
    p.click('[data-toggle=mining]')
    p.locator('[data-word=mining]').first.click()
    p.click('[data-mark=no]')
    assert p.inner_text('#weakCount')=='1'
    p.click('[data-toggle=mining]')
    assert p.inner_text('#weakCount')=='0'
    p.click('[data-filter=repeat]')
    p.locator('[data-word=amass]').first.click()
    assert p.locator('#card .sources .quote').count()==3
    p.click('[data-again=amass]')
    assert p.input_value('#word')=='amass'
    p.fill('#word','  AMASSED  ')
    assert '已收录' in p.inner_text('#known')
    p.select_option('#origin','+')
    p.fill('#srcText','剑雅 21 · Test 1 · Passage 2')
    p.fill('#page','8')
    p.fill('#gloss','收集')
    p.fill('#context','We amassed evidence.')
    p.fill('#synonym','collect')
    p.click('#save')
    p.wait_for_selector('#wordList')
    assert p.inner_text('#included')=='1'
    assert '出现 4 次' in p.inner_text('#wordList') and '收集' in p.inner_text('#wordList')
    first_scope=p.input_value('#scope')
    p.select_option('#scope','all')
    assert p.inner_text('#included')=='59'
    p.locator('[data-word=amass]').first.click()
    assert p.locator('.sources .quote').count()==4 and 'We amassed evidence.' in p.inner_text('.sources')
    p.click('[data-mark=no]')
    p.select_option('#scope',first_scope)
    p.click('#add')
    p.fill('#word','orchard')
    p.fill('#gloss','果园')
    p.fill('#context','The [orchard] is full of apple trees.')
    p.click('#save')
    assert p.locator('.entry').count()==1
    p.locator('[data-word=orchard]').first.click()
    p.click('[data-mark=mid]')
    assert '2'==p.inner_text('#weakCount')
    p.select_option('#scope','all')
    assert p.inner_text('#included')=='60'
    p.click('.wb')
    p.wait_for_selector('#lgList .lex-item')
    assert p.input_value('#lgChapter')=='exam'
    assert p.locator('#lgList .lex-item').count()==2 and 'mining' not in p.inner_text('#lgList')
    p.select_option('#lgSource','c21-t1-p1')
    assert p.locator('#lgList .lex-item').count()==1 and 'amass' in p.inner_text('#lgList')
    p.select_option('#lgSource',first_scope)
    assert p.locator('#lgList .lex-item').count()==2 and '收集' in p.inner_text('#lgList')
    p.click('#lgList [data-open-id="exam::amass"]')
    assert 'We amassed evidence.' in p.inner_text('#pop')
    p.click('#pop .x')
    p.click('#lgTrain')
    assert p.input_value('#arScope')=='paper:'+first_scope
    assert p.locator('#arenaBox [data-ar-opt]').count()==4
    p.click('#tabs [data-t=ledger]')
    p.click('#lgList a[href*="word=orchard"]')
    p.wait_for_selector('#detail[open]')
    assert '果园' in p.inner_text('#card')
    p.keyboard.press('Escape')
    p.click('#cloud')
    p.wait_for_selector('#t-cloud:visible')
    print('✓ options, per-paper meaning, deduplication, manual word, ledger filtering, practice and back-link')
    snap=p.evaluate('IELTSWeakbook.exportFullSnapshot()')
    site.close()
    second=Site(browser,375,snap)
    second.connect()
    p=second.goto('exams/')
    p.wait_for_function("document.querySelectorAll('#scope option').length===3")
    p.select_option('#scope','all')
    assert p.inner_text('#included')=='60' and p.inner_text('#weakCount')=='2'
    p.click('#nav [data-view=list]')
    p.fill('#search','orchard')
    p.locator('[data-word=orchard]').first.click()
    p.on('dialog',lambda d:d.accept())
    p.click('[data-forget]')
    assert p.inner_text('#included')=='59' and p.inner_text('#weakCount')=='1'
    p.click('.wb')
    p.wait_for_selector('#lgList .lex-item')
    assert p.locator('#lgList .lex-item').count()==1 and 'amass' in p.inner_text('#lgList')
    print('✓ second device via mock Gist, undo a manual encounter, no ghost entries')
    second.close()

def drills(browser):
    site,p=opened(browser,375)
    for mode in ['meaning','spell','syn','cloze','typed']:
        if mode=='typed':p.click('[data-mode=cloze]')
        p.click(f'[data-mode={mode}]')
        p.click('[data-start]')
        if mode in ('spell','typed'):
            p.fill('#spell','typed on this device')
            p.evaluate("dispatchEvent(new CustomEvent('wb:synced'))")
            assert p.input_value('#spell')=='typed on this device'
            p.press('#spell','Enter')
            assert p.locator('.judge.danger').is_visible()
        else:
            assert p.locator('[data-pick]').count()==4
            p.click('[data-pick="1"]')
            assert p.locator('[data-pick]:disabled').count()==4
        p.click('[data-next]')
        assert p.inner_text('.runhead b')=='2 / 10'
        p.click('[data-exit]')
    assert p.is_enabled('#add')
    p.click('#nav [data-view=review]')
    p.click('[data-review=weak][data-type=card]')
    p.click('[data-flip]')
    p.click('[data-rate=mid]')
    p.click('[data-exit]')
    p.click('#nav [data-view=list]')
    p.fill('#search','amass')
    p.locator('.item [data-say=amass]').click()
    p.wait_for_function("performance.getEntriesByType('resource').some(e=>e.name.endsWith('audio/davies/w01.mp3'))")
    print('✓ five drills, keyboard, answer lock, live merge, flashcards and network-free audio')
    site.close()

def quiz(browser):
    site,p=opened(browser,1140)
    p.click('#nav [data-view=test]')
    seen=[]
    for i,n in enumerate([20,20,19]):
        p.click(f'[data-set="{i}"]')
        assert p.locator('.sheet').count()==n
        words=p.locator('.sheet .qword').all_inner_texts()
        seen.extend(words)
        p.click('[data-submit]')
        assert p.locator('#sheet0:focus').count()==1
        p.evaluate("""() => {
          const bank=ExamPapers[0].items;
          document.querySelectorAll('.sheet').forEach((el,i)=>{
            const ans=bank.find(r=>r.word===el.querySelector('.qword').textContent).opts[0];
            if (i===0) el.querySelector('.dont input').click();
            else [...el.querySelectorAll('.qopt')].find(a=>a.textContent===ans).click();
          });
          const b=document.querySelector('[data-submit]');b.click();b.click()
        }""")
        assert f'{n-1} / {n}' in p.inner_text('.runhead')
        assert p.locator('.sheet input:enabled').count()==0
        p.locator('[data-finish]').first.click()
        assert p.locator('[data-retry]').is_visible()
        p.click('[data-exit]')
    expected=p.evaluate('ExamPapers[0].items.filter(w=>!w.extra).map(w=>w.word)')
    assert sorted(seen)==sorted(expected)
    assert p.evaluate("Object.keys(IELTSWeakbook.loadStore().items).length===3 && Object.values(IELTSWeakbook.loadStore().items).every(it=>it.lapses===1)")
    assert p.inner_text('#trained')=='59'
    p.click('[data-set="-1"]')
    assert p.locator('.sheet').count()==59
    print('✓ full 59 and 20+20+19 with no overlap, no blank submission, no double counting')
    site.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'),headless=True)
        try:
            options_and_sources(browser)
            drills(browser)
            quiz(browser)
            assert not errors,errors
        finally:
            browser.close()
