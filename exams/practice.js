/* A word has one chapter state across papers and question types, just as in
 * the reading checks. The in-page rotation only remembers submitted answers. */
(function(window) {
  'use strict';
  const mastered = s => s?.last === 'ok' && s.level >= 1;
  const missed = s => s?.last === 'no' || s?.last === 'mid';
  const eligible = (w,type) => type==='syn' ? !!w.syn :
    ['cloze','typed'].includes(type) ? !!w.options.length : true;
  function shuffle(list) {
    const a=list.slice();
    for (let i=a.length-1;i>0;i--) {
      const j=Math.floor(Math.random()*(i+1));
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  }

  function createDecks() {
    const history = new Map();
    function plan(rows,states,{scope,view,type,range,amount}) {
      const id=JSON.stringify([scope,view,type,range]);
      const seen=history.get(id);
      const candidates=rows.filter(w=>w.active && eligible(w,type));
      const list=candidates.filter(w=>range==='all' || (range==='missed'
        ? missed(states[w.key]) : !mastered(states[w.key])));
      const unseen=list.filter(w=>!seen?.has(w.key));
      const restart=!!list.length && !unseen.length;
      // "All" means all words in the selected range, including earlier misses.
      const next=restart || amount==='all' ? list : unseen;
      const count=amount==='all' ? next.length : Math.min(next.length,Number(amount));
      return {id,range,type,candidates:candidates.length,remaining:list.length,unseen:unseen.length,
        next,count,restart};
    }
    function draw(p,states) {
      const queue=shuffle(p.next);
      // Prefer untried targets, then earlier mistakes. A short last round stays short.
      if (p.range==='pending') queue.sort((a,b)=>(states[a.key]?.t || 0)-(states[b.key]?.t || 0));
      return shuffle(queue.slice(0,p.count));
    }
    function commit(p,words) {
      if (!p) return;
      if (p.restart || !history.has(p.id)) history.set(p.id,new Set());
      p.restart=false;
      const seen=history.get(p.id);
      for (const w of words) seen.add(w.key);
    }
    return {plan,draw,commit};
  }
  window.ExamPractice={mastered,missed,eligible,shuffle,createDecks};
})(window);
