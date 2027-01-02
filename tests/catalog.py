"""Read-only syntax, registry, reference and scratch-build checks for ielts-reading."""
from pathlib import Path
from tempfile import TemporaryDirectory
import collections, json, re, shutil, subprocess, sys, os
folder=Path(__file__).resolve().parent
repo=(Path(sys.argv[1]) if len(sys.argv)>1 else folder.parent).resolve()
catfile=repo/'review/catalog.js'

def parse(f):
    return json.loads(f.read_text(encoding='utf-8').split('window.WB_CATALOG = ',1)[1].strip().removesuffix(';'))

cat=parse(catfile)
chapters=cat['chapters']
catalog=cat['words']
sums={}
errors=[]
def verify(label,value):
    if not value: errors.append(label)

scripts=[]
for f in sorted([repo/'index.html',repo/'review/index.html']+list(repo.glob('ch*/index.html'))):
    text=f.read_text(encoding='utf-8')
    for num,source in enumerate(re.findall(r'<script(?: [^>]*)?>(.*?)</script>',text,re.S)):
        if not source.strip(): continue
        subprocess.run(['node','--check','-'],input=source,text=True,check=True)
        scripts.append(str(f.relative_to(repo))+'#'+str(num))
for f in ['shared/weakbook.js','review/catalog.js']:
    subprocess.run(['node','--check',str(repo/f)],check=True)
    scripts.append(f)
sums['syntaxChecked']=scripts
verify('chapterCount',cat['totalChapters']==len(chapters)==len({x['id'] for x in chapters}))
verify('wordCount',cat['totalWords']==len(catalog)==len({x['id'] for x in catalog}))
verify('keys',len(chapters)==len({x['key'] for x in chapters}))
verify('requiredFields',all(x['id']==x['ch']+'::'+x['w'] and x['zh'] and x['pos'] for x in catalog))
by_id={x['id']:x for x in chapters}
verify('chapterFK',all(w['ch'] in by_id for w in catalog))
verify('early chapters', all(ch in by_id for ch in ['ch3','ch4','ch5a','ch5b']))
sums.update(chapters=len(chapters),uniqueIDs=len({w['id'] for w in catalog}),
            distinctLemmas=len({w['w'].lower() for w in catalog}),
            contextCount=sum(bool(w.get('ctxSent')) for w in catalog),
            clozeCount=sum(bool(w.get('cloze')) for w in catalog),
            alternateSpellingCount=sum(bool(w.get('alts')) for w in catalog),
            localWords=sum(1 for w in catalog if by_id[w['ch']]['isLocal']),
            externalWords=sum(1 for w in catalog if not by_id[w['ch']]['isLocal']))
sums['localAudioReferences']=0
sums['chaptersInfo']={}
for c in chapters:
    id=c['id']
    words=[w for w in catalog if w['ch']==id]
    verify(id+' count',len(words)==c['wordCount'])
    sums['chaptersInfo'][id]={'words':len(words),'local':c['isLocal'],'context':sum(bool(w.get('ctxSent')) for w in words)}
    if not c['isLocal']: continue
    page=(repo/id/'index.html').read_text(encoding='utf-8')
    verify(id+' key',"const KEY = '"+c['key']+"'" in page)
    verify(id+' hook','../shared/weakbook.js' in page and 'book.recordBatch(' in page and 'book.registerChapter(DATA)' in page)
    data=json.loads(re.search(r'const\s+DATA\s*=\s*(\{.*?\});\s*\n',page,re.S)[1])
    verify(id+' entries',[w['w'] for w in words]==[w['w'] for w in data['words']])
    for w in words:
        verify(w['id']+' context','[[' in w.get('ctxSent',''))
        for path in [w.get('audio'),w.get('exAudio'),(w.get('cloze') or {}).get('audio')]:
            if not path: continue
            f=(repo/'review'/path).resolve()
            verify(w['id']+' audio',repo in f.parents and f.is_file() and f.stat().st_size>0)
            sums['localAudioReferences']+=1

def rebuild(seed):
    # Copy only owned test inputs. The target repository is never written to.
    with TemporaryDirectory(prefix='wb-build-') as temp:
        root=Path(temp)/'app'
        files=[repo/'scripts/rebuild_review_catalog.py']+list(repo.glob('ch*/index.html'))
        if seed:files.append(catfile)
        for src in files:
            out=root/src.relative_to(repo)
            out.parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(src,out)
        proc=subprocess.run([sys.executable,str(root/'scripts/rebuild_review_catalog.py')],capture_output=True,text=True,cwd=root)
        if proc.returncode:return dict(success=False,exit=proc.returncode)
        target=root/'review/catalog.js'
        data=parse(target)
        return dict(success=True,chapters=len(data['chapters']),words=len(data['words']),sameBytes=target.read_bytes()==catfile.read_bytes())
sums['rebuildWithSeed']=rebuild(True)
sums['rebuildNoSeed']=rebuild(False)
verify('normal rebuild',sums['rebuildWithSeed'].get('sameBytes'))
verify('no silent loss if old catalog is unavailable',not sums['rebuildNoSeed']['success'] or sums['rebuildNoSeed'].get('sameBytes'))
sums['exceptions']=errors
print(json.dumps(sums,ensure_ascii=False,indent=2))
sys.exit(int(bool(errors)))
