"""Real UI + synthetic devices. All requests are fulfilled locally by tests/browser.py."""
import os
import shutil
from browser import Site, sync_playwright, errors

def opened(browser, width=390):
    site=Site(browser,width)
    p=site.goto('')
    p.set_default_timeout(7000)
    assert '1,742 / 3,674' in p.inner_text('.bar-label')
    assert p.locator('a.exam-top').is_visible()
    assert '76' in p.inner_text('.exam-banner') and '备选' not in p.inner_text('.exam-banner')
    p.click('.exam-entry')
    p.wait_for_selector('[data-start]')
    assert p.inner_text('#included')=='76' and '备选' not in p.inner_text('body')
    assert p.locator('[data-range=pending][aria-pressed=true]').count()==1
    assert p.inner_text('#paperTitle')=='The Davies Sisters'
    return site,p

def sources(browser):
    site,p=opened(browser)
    p.click('#nav [data-view=list]')
    assert p.locator('.entry').count()==76
    assert 'mining' in p.inner_text('#wordList') and '备选' not in p.inner_text('#panel')
    assert p.locator('[data-toggle],[data-bulk]').count()==0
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
    assert p.inner_text('#included')=='76'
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
    assert p.inner_text('#included')=='77'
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
    print('✓ unified vocabulary, per-paper meaning, deduplication, manual word, ledger filtering, practice and back-link')
    snap=p.evaluate('IELTSWeakbook.exportFullSnapshot()')
    site.close()
    second=Site(browser,375,snap)
    second.connect()
    p=second.goto('exams/')
    p.wait_for_function("document.querySelectorAll('#scope option').length===3")
    p.select_option('#scope','all')
    assert p.inner_text('#included')=='77' and p.inner_text('#weakCount')=='2'
    p.click('#nav [data-view=list]')
    p.fill('#search','orchard')
    p.locator('[data-word=orchard]').first.click()
    p.on('dialog',lambda d:d.accept())
    p.click('[data-forget]')
    assert p.inner_text('#included')=='76' and p.inner_text('#weakCount')=='1'
    p.click('.wb')
    p.wait_for_selector('#lgList .lex-item')
    assert p.locator('#lgList .lex-item').count()==1 and 'amass' in p.inner_text('#lgList')
    print('✓ second device via mock Gist, undo a manual encounter, no ghost entries')
    second.close()

def drills(browser):
    site,p=opened(browser,375)
    p.click('[data-amount="10"]')
    for mode in ['reverse','listen','meaning','spell','syn','cloze','typed']:
        if mode=='typed':p.click('[data-mode=cloze]')
        p.click(f'[data-mode={mode}]')
        p.click('[data-start]')
        if mode=='listen':
            p.wait_for_selector('[data-listen]')
            assert p.locator('.prompt').count()==0
            p.click('[data-listen=slow]')
            p.wait_for_function("performance.getEntriesByType('resource').some(e=>e.name.includes('audio/davies/w'))")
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
    p.keyboard.press('Space')
    p.click('[data-rate=mid]')
    p.click('[data-exit]')
    p.click('#nav [data-view=list]')
    p.fill('#search','amass')
    p.locator('.item [data-say=amass]').click()
    p.wait_for_function("performance.getEntriesByType('resource').some(e=>e.name.endsWith('audio/davies/w01.mp3'))")
    print('✓ seven drills, keyboard, answer lock, live merge, flashcards and network-free audio')
    site.close()

def quiz(browser):
    site,p=opened(browser,1140)
    p.click('#nav [data-view=test]')
    assert '76 题' in p.inner_text('[data-start]')
    p.click('[data-amount="20"]')
    seen=[]
    for i,n in enumerate([20,20,20,16]):
        p.click('[data-start]' if not i else '[data-continue]')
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
          const bar=document.querySelector('.runhead progress');
          if(bar.value!==bar.max)throw Error('incorrect progress bar');
          const b=document.querySelector('[data-submit]');b.click();b.click()
        }""")
        assert f'{n-1} / {n}' in p.inner_text('.runhead')
        assert p.locator('.sheet input:enabled').count()==0
        p.locator('[data-finish]').first.click()
        assert p.locator('[data-retry]').is_visible()
    p.click('[data-exit]')
    expected=p.evaluate('ExamPapers[0].items.map(w=>w.word)')
    assert sorted(seen)==sorted(expected)
    assert p.evaluate("Object.keys(IELTSWeakbook.loadStore().items).length===4 && Object.values(IELTSWeakbook.loadStore().items).every(it=>it.lapses===1)")
    assert p.inner_text('#trained')=='72' and p.inner_text('#remaining')=='4'
    p.click('nav [data-view=learn]')
    p.click('[data-mode=spell]')
    p.click('[data-start]')
    assert '1 / 4' in p.inner_text('.runhead')
    p.evaluate("""()=>{
      for(let i=0;i<4;i++){
        const word=ExamPapers[0].items.find(w=>w.zh===document.querySelector('.prompt').textContent)
        document.querySelector('#spell').value=word.word
        document.querySelector('#verify').click()
        document.querySelector('[data-next]').click()
      }
    }""")
    assert '76 个词都已掌握' in p.inner_text('#progressNote')
    assert not p.locator('[data-continue],[data-retry]').count()
    p.click('[data-exit]')
    assert p.inner_text('#weakCount')=='0'
    assert p.evaluate('IELTSWeakbook.getStats().activeTotal')==0
    p.reload()
    for mode in ['reverse','meaning','listen','spell','syn','cloze','typed']:
        p.click('[data-mode='+mode+']')
        assert not p.locator('[data-start]').count() and '都已掌握' in p.inner_text('#planInfo')
    p.click('#nav [data-view=test]')
    assert p.locator('[data-start]').count()==0
    p.locator('.options [data-range=all]').click()
    p.click('[data-start]')
    assert p.locator('.sheet').count()==76
    p.click('[data-exit]')
    assert p.locator('[data-start]').count()==0
    print('✓ 76 in one test or 20+20+20+16, no overlap, no double scoring, 4 retries, opt-in only after passing')
    site.close()

def remaining(browser):
    site,p=opened(browser,390)
    p.evaluate("""()=>{
      const ws=ExamBook.list(ExamBook.build())
      IELTSWeakbook.updateExam({exclude:ws.slice(1,30).filter(w=>w.id>=60).map(w=>w.word)})
      IELTSWeakbook.recordBatch('exam',ws.slice(3).map(k=>({word:k.key,result:'ok',modality:'meaning'})),{
        roundId:IELTSWeakbook.newId(),syncChapter:true});
      const log=JSON.parse(localStorage.getItem('ielts-exam-v1'))
      for (const s of Object.values(log.states))s.due='2020-01-01'
      localStorage.setItem('ielts-exam-v1',JSON.stringify(log))
    }""")
    p.reload()
    assert p.inner_text('#included')=='76'
    assert p.inner_text('#remaining')=='3' and p.inner_text('#trained')=='73'
    p.click('[data-mode=meaning]')
    p.click('[data-start]')
    word=p.inner_text('.prompt')
    p.click('[data-skip]')
    p.click('[data-exit]')
    # The other two are untested. The first wrong word can be retried or passed in any mode.
    p.click('[data-mode=spell]')
    p.click('[data-range=missed]')
    assert '1 题' in p.inner_text('[data-start]')
    p.click('[data-start]')
    p.fill('#spell',word)
    p.press('#spell','Enter')
    assert p.locator('.judge.ok').is_visible()
    p.click('[data-next]')
    p.click('[data-exit]')
    assert p.inner_text('#trained')=='74' and p.inner_text('#weakCount')=='0'
    p.click('nav [data-view=review]')
    assert p.locator('[data-review=due]').count()>0
    p.click('nav [data-view=test]')
    p.click('[data-start]')
    assert p.locator('.sheet').count()==2 and word not in p.locator('.qword').all_inner_texts()
    p.click('[data-exit]')
    p.click('[data-view=pending]')
    assert p.locator('.entry').count()==2
    p.click('[data-filter=passed]')
    assert p.locator('.entry').count()==74
    snap=p.evaluate('IELTSWeakbook.exportFullSnapshot()')
    site.close()
    second=Site(browser,390,snap)
    second.connect()
    p=second.goto('exams/')
    p.wait_for_function("document.querySelector('#remaining').textContent==='2'")
    p.click('[data-mode=meaning]')
    p.click('[data-start]')
    assert '1 / 2' in p.inner_text('.runhead') and p.inner_text('.prompt')!=word
    p.click('[data-skip]')
    p.click('[data-exit]')
    p.click('.wb')
    p.wait_for_selector('#lgList .lex-item')
    assert p.locator('#lgList .lex-item').count()==1
    p.click('#lgTrain')
    p.wait_for_selector('#arenaBox [data-ar-opt]')
    assert '真题词汇' in p.inner_text('.stage-pill')
    p.evaluate("""()=>{
      const m=Object.values(IELTSWeakbook.loadStore().items).find(w=>!w.graduated)
      const el=[...document.querySelectorAll('[data-ar-opt]')].find(b=>b.dataset.arOpt===m.id || b.dataset.arOpt===m.w)
      el.click()
    }""")
    assert '已掌握' in p.inner_text('.remedy')
    assert p.evaluate('IELTSWeakbook.getStats().activeTotal')==0
    p=second.goto('exams/')
    p.wait_for_function("document.querySelector('#remaining').textContent==='1'")
    second.close()
    print('✓ legacy exclusions ignored, overdue passes skipped, failed word passed by spelling, sync, review centre pass removes a target')

def live_update(browser):
    site,p=opened(browser)
    p.click('[data-mode=spell]')
    p.click('[data-start]')
    p.fill('#spell','work in progress')
    # A second tab passes all future targets while the first answer is being typed.
    other=site.goto('exams/',site.new())
    other.evaluate("""zh=>{
      const ws=ExamBook.list(ExamBook.build()).filter(w=>w.zh!==zh)
      IELTSWeakbook.recordBatch('exam',ws.map(w=>({word:w.key,result:'ok',modality:'meaning'})),
        {syncChapter:true,roundId:'tab-two'})
    }""",p.inner_text('.prompt'))
    p.bring_to_front()
    p.wait_for_function("Object.keys(JSON.parse(localStorage.getItem('ielts-exam-v1')).states).length===75")
    assert p.input_value('#spell')=='work in progress'
    p.fill('#spell',p.evaluate("ExamPapers[0].items.find(w=>w.zh===document.querySelector('.prompt').textContent).word"))
    p.press('#spell','Enter')
    p.click('[data-next]')
    assert p.inner_text('.score')=='1 / 1'
    p.click('[data-exit]')
    assert p.inner_text('#remaining')=='0' and p.locator('[data-start]').count()==0
    p.click('nav [data-view=review]')
    p.click('[data-review=passed][data-type=card]')
    p.click('[data-flip]')
    p.click('[data-rate=mid]')
    p.click('[data-exit]')
    p.click('nav [data-view=learn]')
    assert p.inner_text('#remaining')=='1' and '1 题' in p.inner_text('[data-start]')
    site.close()
    print('✓ cross-tab updates keep typed input, drop future passes and support voluntary re-practice')

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'),headless=True)
        try:
            sources(browser)
            drills(browser)
            quiz(browser)
            remaining(browser)
            live_update(browser)
            assert not errors,errors
        finally:
            browser.close()
