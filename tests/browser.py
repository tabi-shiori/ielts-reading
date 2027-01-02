"""Headless checks for the static site. Every request is fulfilled locally or aborted."""
from pathlib import Path
import json, os, shutil, sys
from urllib.parse import urlsplit, unquote
from playwright.sync_api import sync_playwright

ROOT = (Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parent.parent).resolve()
BASE = 'https://example.invalid/ielts-reading/'
GIST = 'https://api.github.com/gists/offline-test'
FN = 'ielts-zhenjing-cloud-sync.json'
CK = 'ielts-ch14a-p172-176-v1'
WORD = 'ch14a::navigate'
rows = []
errors = []

def check(num, title, actual, expected):
    row = dict(id=num,rule=title,actual=actual,expected=expected)
    row['pass'] = actual==expected
    rows.append(row)
    print(f"{num} {row['pass']} {title} {str(actual)[:180]}",file=sys.stderr)

class Site:
    def __init__(self, browser, screen=1200, remote=None):
        self.context = browser.new_context(viewport=dict(width=screen,height=880),service_workers='block',reduced_motion='reduce', locale='zh-CN')
        self.context.set_default_timeout(5000)
        self.context.route('**/*', self.serve)
        self.files = {FN: {"content":json.dumps(remote)}}
        self.calls = []
        self.slow = False
        self.waiting = []
        self.fail_patch = False
        self.page = self.new()
    def new(self):
        p=self.context.new_page()
        p.on('pageerror',lambda e:errors.append(str(e)[:200]))
        return p
    def serve(self,r):
        url=r.request.url
        if url.startswith(BASE):
            rel=unquote(urlsplit(url).path).removeprefix('/ielts-reading/')
            f=(ROOT/rel).resolve()
            if f.is_dir(): f=f/'index.html'
            if ROOT in f.parents and f.is_file():
                return r.fulfill(path=f)
            return r.fulfill(status=404,body='missing')
        if url==GIST:
            self.calls.append(r.request.method)
            if self.slow and r.request.method=='GET':
                self.waiting.append(r)
                return
            return self.respond(r)
        return r.abort()
    def respond(self,r):
        headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type',
                 'Access-Control-Allow-Methods':'PATCH,GET,OPTIONS'}
        if r.request.method=='PATCH':
            if self.fail_patch:return r.fulfill(status=503,headers=headers,json={'error':'offline test'})
            patch=r.request.post_data_json['files']
            assert FN not in patch
            self.files.update(patch)
        return r.fulfill(headers=headers,json={'public':False,'files':self.files})
    def connect(self):
        self.context.add_init_script("""localStorage.setItem('ielts-weakbook-cloud-v1',JSON.stringify({
            provider:'gist',gistId:'offline-test',binding:'sample',autoSync:true}));
            sessionStorage.setItem('ielts-weakbook-session-v2',JSON.stringify({binding:'sample',token:'dummy-only'}));""")
    def goto(self,path='review/',page=None):
        p=page or self.page
        p.goto(BASE+path,wait_until='domcontentloaded')
        return p
    def close(self):
        self.context.close()

def exercise(browser):
    s=Site(browser)
    p=s.goto('ch14a/')
    for _ in range(2):
        p.locator('#passage .tw[data-w="navigate"]').first.click()
        p.locator('#pop [data-mark="no"]').click()
    check('B01','14A 正文词卡两次标不会，徽章只计一个词',
        p.locator('[data-wb-badge="active"]').text_content(),'1')
    snap=p.evaluate('IELTSWeakbook.exportFullSnapshot()')
    check('B02','正文点词产生两次闪卡错误',snap['weakbook']['items'][WORD]['errorTypes']['card'],2)
    check('B03','答题后动态词条缓存可用',p.evaluate("!!IELTSWeakbook.getDynamicMetaCache()['ch14a::navigate']"),True)
    s.goto('')
    check('B04','首页从章节读到顽固词',p.locator('#hubLeech').text_content(),'1')
    p.locator('.wb-cta').click()
    p.wait_for_url(BASE+'review/')
    check('B05','攻坚中心读到顽固词',p.locator('#stLeech').text_content(),'1')
    stages=[]
    for i in range(3):
        stages.append(p.locator('#arenaBox .stage-pill').inner_text().split(' · ')[0])
        if i==0:p.locator('[data-ar-opt="ch14a::navigate"]').click()
        if i==1:p.locator('[data-ar-opt="navigate"]').click()
        if i==2:
            p.fill('#arSpellIn','navigate')
            p.click('#arSpellBtn')
        if i<2:
            p.click('#arNextBtn')
            p.click('#arNextRoundBtn')
    check('B06','智能攻坚按三阶段出题并在拼写通过后毕业',
         [stages,p.locator('#stGrad').inner_text()],[['Stage 1','Stage 2','Stage 3'],'1'])
    p.locator('#arenaBox a[href*="word=navigate"]').click()
    p.wait_for_selector('#passage .tw.tw-pulse[data-w="navigate"]')
    check('B07','返回原章后正确定位并更新掌握状态',
         p.locator('#passage .tw[data-w="navigate"].mastered').count()>0,True)
    s.close()
    return snap

def quiz(browser):
    for chapter in ('ch12a','ch12b','ch13a','ch13b','ch14a','ch14b','ch15a'):
        s=Site(browser)
        p=s.goto(chapter+'/')
        p.click('#pills [data-i="quiz"]')
        # Answer every vocabulary question once. Only the first is wrong.
        chosen=p.evaluate("""() => {
            quiz.vocab.forEach(({w},i)=>{
                const inputs=[...document.querySelectorAll('input[name=qv'+i+']')];
                inputs.find(el=>i===0?el.value!==w:el.value===w).click();
            });return quiz.vocab[0].w;
        }""")
        p.click('#quizSubmit')
        def lapse():
            return p.evaluate("id=>IELTSWeakbook.loadStore().items[id].lapses",chapter+'::'+chosen)
        count1=lapse()
        p.click('#backRead')
        p.click('#pills [data-i="quiz"]')
        assert p.locator('#quizSubmit').is_disabled()
        assert p.locator('#quiz input:checked').count() == p.evaluate('quiz.vocab.length')
        p.evaluate("gradeQuiz(); gradeQuiz()")
        check('B08-'+chapter,'同卷重复点击交卷不应增加错次', [count1,lapse()],[1,1])
        s.close()

def sync(browser,snap):
    s=Site(browser,390,snap)
    s.connect()
    p=s.goto()
    p.wait_for_function("document.querySelector('#stLeech').textContent==='1'")
    check('B09','移动端初次自动拉取应让空队列出现已到的词',
          [p.locator('#stLeech').inner_text(),p.locator('#arenaBox .qprompt').count()],['1',1])
    p.select_option('#arMode','spell')
    p.click('#arStartBtn')
    p.fill('#arSpellIn','navi')
    p.evaluate("IELTSWeakbook.cloudSyncNow('pull')")
    check('B10','后台拉取不应清空正在输入的拼写',p.locator('#arSpellIn').input_value(),'navi')
    p.click('#cloudTopBtn')
    check('B11','390px 屏幕下同步面板不产生横向页面溢出',
        p.evaluate('document.documentElement.scrollWidth<=innerWidth'), True)
    check('B11b','四个导航按钮在手机宽度直接可见',
        p.evaluate("[...document.querySelectorAll('#tabs button')].every(b=>b.getBoundingClientRect().right<=innerWidth)"),True)
    s.close()

def flows(browser,snap):
    s=Site(browser)
    chapter=s.goto('ch14a/')
    chapter.locator('#passage .tw[data-w="navigate"]').first.click()
    chapter.click('#pop [data-mark="no"]')
    review=s.goto('review/',s.new())
    review.select_option('#arMode','spell')
    review.click('#arStartBtn')
    review.fill('#arSpellIn','navigate')
    review.click('#arSpellBtn')
    get=lambda:chapter.evaluate("k=>JSON.parse(localStorage.getItem(k)).states.navigate.last",CK)
    before=get()
    chapter.bring_to_front()
    chapter.locator('#passage .tw[data-w="voyage"]').first.click()
    chapter.click('#pop [data-mark="no"]')
    check('B12','旧章节标签页标记另一个词后不应撤销攻坚中心对前一词的回写',
          [before,get()],['ok','ok'])
    s.close()
    s=Site(browser,remote=snap)
    s.connect()
    p=s.goto('ch14a/')
    p.wait_for_function("IELTSWeakbook.getStats().leech===1")
    p.click('#submitQ')
    p.wait_for_timeout(1800)
    check('B13','13A 及以后章节仅交阅读卷也应调度上传（14A 实测）',
          [p.evaluate("Boolean(localStorage.getItem(READ_KEY))"),'PATCH' in s.calls],[True,True])
    p.click('[data-t="review"]')
    p.on('dialog',lambda d:d.accept())
    p.click('#resetBtn')
    before=p.evaluate("Object.keys(JSON.parse(localStorage.getItem(KEY)).states).length")
    p.wait_for_timeout(1800)
    after=p.evaluate("Object.keys(JSON.parse(localStorage.getItem(KEY)).states).length")
    check('B14','章节清空后，自动同步不应在无提示的情况下把旧进度恢复回来',[before,after],[0,0])
    s.close()
    s=Site(browser,remote=snap)
    s.slow=True
    s.connect()
    p=s.goto()
    p.click('#cloudTopBtn')
    if not s.waiting:raise AssertionError('延迟的初始化请求未发出')
    assert p.locator('#gistSyncBtn').is_disabled()
    p.evaluate("document.getElementById('gistSyncBtn').click()")
    text=p.locator('#syncMsg').text_content()
    check('B15','首次拉取尚未返回时，点击立即同步不得提前显示完成',
          '确认本次上传' in text,False)
    rows[-1]['toast']=text
    s.slow=False
    for r in s.waiting:s.respond(r)
    p.wait_for_function("IELTSWeakbook.getStats().leech===1")
    s.close()
    s=Site(browser)
    p=s.goto('ch14a/')
    p.click('#tabs [data-t="drill"]')
    p.click('#dSub [data-d="zh2en"]')
    p.fill('#spell','incorrectanswer')
    p.click('#chk')
    check('B16','专项自测中途退出前已记入首个拼写错误',
          p.evaluate("Object.values(IELTSWeakbook.loadStore().items).map(x=>x.errorTypes.spell)"),[1])
    s.close()
    s=Site(browser)
    p=s.goto('review/')
    p.evaluate("IELTSWeakbook.record('ch14a','tyre','no','spell')")
    p.select_option('#arMode','spell')
    p.click('#arStartBtn')
    hint=p.locator('#arenaBox .qprompt .meta').inner_text()
    check('B17','不应在作答前显示可直接提交的完整替代拼写','tire' in hint,False)
    rows[-1]['hint']=hint
    s.close()
    s=Site(browser)
    p=s.goto('review/')
    p.evaluate("for(let i=0;i<2;i++)IELTSWeakbook.record('ch14a','navigate','no','meaning')")
    p.select_option('#arMode','cloze')
    for _ in range(3):
        p.click('#arStartBtn')
        p.click('#arenaBox [data-ar-opt="navigate"]')
    check('B18','若按主动产出定义，连续三轮只点四选一不应认证毕业',
          p.evaluate("IELTSWeakbook.loadStore().items['ch14a::navigate'].graduated"),False)
    p.select_option('#arMode','typedCloze')
    p.click('#arStartBtn')
    form=p.evaluate("WB_CATALOG.words.find(w=>w.id==='ch14a::navigate').cloze.form || 'navigate'")
    p.fill('#arSpellIn',form)
    p.click('#arSpellBtn')
    check('B18b','手填完整语境词形后可完成主动产出认证',
          p.evaluate("IELTSWeakbook.loadStore().items['ch14a::navigate'].graduated"),True)
    s.close()

def pairing(browser,snap):
    s=Site(browser,390,snap)
    p=s.goto('review/')
    p.click('#cloudTopBtn')
    p.fill('#gistTokenIn','synthetic-token-for-test')
    p.fill('#gistIdIn','offline-test')
    p.click('#gistCreateBtn')
    p.wait_for_function("IELTSWeakbook.syncStatus().lastPush > 0")
    p.click('#pairLinkBtn')
    p.wait_for_selector('#pairUrl')
    url=p.input_value('#pairUrl')
    code=p.inner_text('#pairCodeOut')
    local=p.evaluate('JSON.stringify(localStorage)')
    check('B20','配对链接和持久存储中不含本机令牌',
          ('synthetic-token-for-test' in url+local or code in url or 'offline-test' in url),False)
    s.close()
    t=Site(browser,360,snap)
    p=t.page
    p.goto(url)
    p.wait_for_selector('#pairCodeIn')
    check('B21','接收端不自动绑定并清除地址栏片段',[p.url,t.calls],[BASE+'review/',[]])
    p.fill('#pairCodeIn',code)
    p.click('#pairOpenBtn')
    p.wait_for_function("document.querySelector('#gistIdIn').value==='offline-test'")
    check('B22','配对仅回填目标，接收端需明确授权',
        [p.input_value('#gistTokenIn'),p.evaluate("IELTSWeakbook.syncStatus().ready"),t.calls],['',False,[]])
    p.click('#gasDetails summary')
    p.wait_for_function("!document.querySelector('#copyGasBtn').disabled")
    check('B23','移动端展开表格脚本仍无横向溢出',p.evaluate('document.documentElement.scrollWidth<=innerWidth'),True)
    t.close()
    t=Site(browser,360,snap)
    p=t.goto('review/#wbpair=legacy-secret')
    p.wait_for_selector('#pairReceive')
    check('B24','拒绝旧链接且不接触远端',[p.url,t.calls,p.evaluate('IELTSWeakbook.syncStatus().ready')],[BASE+'review/',[],False])
    t.close()

def scale(browser):
    s=Site(browser)
    p=s.goto('review/')
    size=p.evaluate("""() => {
      const book=IELTSWeakbook.loadStore();
      for(const w of WB_CATALOG.words){
        book.items[w.id]={id:w.id,ch:w.ch,w:w.w,chKey:IELTSWeakbook.resolveChapter(w.ch).key,
          lapses:1,hesitations:0,last:'no',due:'2027-01-01',interval:0,ease:2.05,
          errorTypes:{meaning:1},streak:0,activePass:0,corrects:0,updatedAt:Date.now(),rev:1};
      }
      IELTSWeakbook.saveStore(book,true);
      return WB_CATALOG.words.length;
    }""")
    p.select_option('#arScope','active')
    p.select_option('#arMode','meaning')
    p.select_option('#arLimit','all')
    values=p.evaluate("""() => {
      const start=performance.now();
      document.querySelector('#arStartBtn').click();
      const elapsedMs=Math.round(performance.now()-start);
      return {elapsedMs:elapsedMs,indicator:document.querySelector('#arenaBox .qhead .meta').textContent};
    }""")
    check('B19','全部待攻克词 + 全部题量应覆盖整个队列',int(values['indicator'].split('/')[1].strip().split()[0]),size)
    rows[-1]['measurement']=values
    print('首题耗时',values['elapsedMs'],'ms',file=sys.stderr)
    s.close()

def concurrent(browser):
    seed={'schema':'ielts-zhenjing-cloud-v1','weakbook':{'version':1,'items':{}},'chapters':{},'readings':{}}
    a=Site(browser,390,seed)
    b=Site(browser,1200,seed)
    sites=[a,b]
    b.files=a.files
    for s in sites:
        s.connect()
        p=s.goto('ch14a/')
        p.wait_for_function('IELTSWeakbook.syncStatus().lastPull > 0 && !IELTSWeakbook.syncStatus().busy')
        p.evaluate('IELTSWeakbook.saveCloudConfig({...IELTSWeakbook.loadCloudConfig(),autoSync:false})')
        p.locator('#passage .tw[data-w="navigate"]').first.click()
        p.click('#pop [data-mark="no"]')
        s.slow=True
        p.evaluate("window.pending=IELTSWeakbook.cloudSyncNow();void 0")
    for s in sites:
        for _ in range(40):
            if s.waiting:break
            s.page.wait_for_timeout(25)
        assert len(s.waiting)==1
    # Both read the same pre-write state, even if the first PATCH is fast.
    original=dict(a.files)
    for s in sites:
        shared=s.files
        s.files=original
        s.slow=False
        s.respond(s.waiting[0])
        s.files=shared
    for s in sites:
        assert s.page.evaluate("pending.then(r=>r.uploaded)")
    for s in sites:
        s.page.evaluate("IELTSWeakbook.cloudSyncNow('pull')")
    check('B25','手机、电脑并发各错一次，两端合并均计为两次',
          [s.page.evaluate("IELTSWeakbook.loadStore().items['ch14a::navigate'].lapses") for s in sites],[2,2])
    check('B26','每端只更新自己的 Gist 文件且保留旧文件',[len(a.files),json.loads(a.files[FN]['content'])==seed],[3,True])
    for s in sites:s.close()

def local_failure(browser):
    s=Site(browser)
    p=s.goto()
    state=p.evaluate("""() => {
        const w=IELTSWeakbook;
        w.record('ch14a','navigate','no','meaning',{syncChapter:true});
        const storage=Storage.prototype.setItem;
        Storage.prototype.setItem=function(k,v){
            if(k===w.WB_KEY)throw new DOMException('full','QuotaExceededError');
            return storage.call(this,k,v);
        };
        try {w.record('ch14a','navigate','no','meaning',{syncChapter:true});}
        catch(e) {return w.loadStore().items['ch14a::navigate'].lapses;}
        finally {Storage.prototype.setItem=storage;}
    }""")
    check('B27','配额耗尽时保留原记录并提供应急导出',[state,p.is_visible('#wbLocalError button')],[1,True])
    with p.expect_download() as event:
        p.click('#wbLocalError button')
    raw=json.loads(event.value.path().read_text())
    check('B28','应急导出保留原记录并排除连接设置',[CK in raw,'ielts-weakbook-cloud-v1' in raw],[True,False])
    s.close()

def capacity(browser):
    s=Site(browser,390)
    p=s.goto()
    p.evaluate("""() => {
      window.runRound=(i)=>{
        for(const c of WB_CATALOG.chapters){
          IELTSWeakbook.recordBatch(c.id,WB_CATALOG.words.filter(w=>w.ch===c.id)
            .map(w=>({word:w.w,result:'no',modality:'meaning'})),{syncChapter:true,roundId:IELTSWeakbook.newId()})
        }
        const raw=localStorage.getItem(IELTSWeakbook.WB_KEY),items=Object.values(JSON.parse(raw).items);
        if(items.length!==WB_CATALOG.totalWords || items.some(it=>it.lapses!==i))throw Error('lost counts');
        return {words:items.length,round:i,chars:raw.length,total:Object.values(localStorage).join('').length,
          minTail:Math.min(...items.map(it=>it.log.rows.length)),maxTail:Math.max(...items.map(it=>it.log.rows.length))}
      }
    }""")
    metrics=[]
    for i in range(1,35):
        metrics.append(p.evaluate('i=>runRound(i)',i))
        if i in [1,23,34]:
            p.evaluate("IELTSWeakbook.mergeFullSnapshot(IELTSWeakbook.exportFullSnapshot())")
    check('B29','全库 34 轮后触发压缩且累计错次正确',
        p.evaluate("Object.values(IELTSWeakbook.loadStore().items).every(it=>it.log.rows.length<=24 && it.lapses===34)") and
        any(a['total']>b['total'] for a,b in zip(metrics,metrics[1:])),True)
    rows[-1]['metrics']=metrics
    s.close()


def main():
    with sync_playwright() as pl:
        browser=pl.chromium.launch(executable_path=os.environ.get('CHROMIUM') or shutil.which('chromium') or shutil.which('google-chrome'),headless=True)
        snap=exercise(browser)
        quiz(browser)
        sync(browser,snap)
        flows(browser,snap)
        pairing(browser,snap)
        scale(browser)
        concurrent(browser)
        local_failure(browser)
        if os.environ.get('WB_STRESS')=='1':capacity(browser)
        check('B99','浏览器未抛出未处理异常',errors,[])
        browser.close()
    print(json.dumps(rows,ensure_ascii=False,indent=2))
    return int(any(not row['pass'] for row in rows))

if __name__=='__main__':
    raise SystemExit(main())
