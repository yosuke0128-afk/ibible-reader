'use strict';
function installExplorer(getData, chapterLink) {
  const field=document.getElementById('keyword'),form=field.form;
  const panel=document.createElement('section');
  const controls=document.createElement('div');
  const style=document.createElement('style');
  style.textContent=`
  .explore-controls{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin:0 0 10px}
  .explore-controls button{font:inherit;font-size:13px;min-height:36px;border:1px solid #d6cbbc;border-radius:18px;padding:5px 11px;background:#fff;color:#654729;cursor:pointer}
  .explore-controls button[aria-pressed=true]{background:#654729;color:white}
  .explore-view{font-size:15px;line-height:1.7;padding-bottom:16px}
  .explore-view details{border-bottom:1px solid #dfd6c8;padding:10px 0}
  .explore-view summary{cursor:pointer;font-weight:600;overflow-wrap:anywhere}
  .explore-view small{display:block;color:#6a593e;font-weight:400}
  .explore-view p{white-space:pre-line;margin:6px 0}
  .explore-view a{color:#654729;text-decoration:underline}
  `;
  document.head.append(style);
  controls.className='explore-controls';
  panel.className='explore-view';
  panel.hidden=true;
  form.before(controls);
  form.closest('.search-panel').after(panel);
  const label=form.querySelector('label'),hint=form.parentElement.querySelector('.hint');
  const original=[label.textContent,field.placeholder,hint.textContent];
  const submit=form.querySelector('[type=submit]');
  const pc=!document.getElementById('search-view');
  const stateNodes=pc?['search-status','search-results','copy-results']:['search-view','browse-view','reader-view'];
  const modes=[
    ['本文',...original],
    ['人物・出来事・主題','関連する場面を検索','例：ダビデ王のスキャンダル','未入力で全場面を表示。見出しや関連語は独自の索引です。'],
    ['AI検索','意味で検索','例：将来が不安なとき','検索を押すと検索文をOpenAIに送信します。聖書本文は送りません。']
  ];
  const localApi=location.origin==='http://127.0.0.1:8787';
  let mode=0,previous=[],seq=0,category='all';
  const filter=document.createElement('select');
  filter.setAttribute('aria-label','索引の対象');
  for(const [v,t] of Object.entries({all:'すべて',people:'人物',event:'出来事',themes:'主題'}))filter.add(new Option(t,v));
  filter.style.cssText='width:auto;min-height:34px;padding:4px;font-size:13px';
  filter.hidden=true;
  function choose(next) {
    seq++;
    if(!mode && next){
      previous=stateNodes.map(id=>document.getElementById(id)).filter(Boolean).map(node=>[node,node.hidden]);
      for(const [node] of previous)node.hidden=true;
      document.querySelector('.selection-bar button:last-child')?.click();
    }
    if(!next && mode)for(const [node,hidden] of previous)node.hidden=hidden;
    mode=next;
    panel.hidden=!mode;
    panel.replaceChildren();
    controls.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(mode===i)));
    [,label.textContent,field.placeholder,hint.textContent]=modes[mode];
    filter.hidden=mode!==1;
    if(mode===1)search();
    if(mode===2&&!localApi)panel.textContent='AI検索はPCの「PWAを確認.cmd」でAPIを設定した場合に使えます。';
  }
  modes.forEach(([title],i)=>{
    if(i===2 && !localApi && !pc)return;
    const button=document.createElement('button');
    button.type='button';button.textContent=title;button.onclick=()=>choose(i);controls.append(button);
  });
  controls.append(filter);
  function linkFor(scene,books){
    const book=books[scene.book];
    return book.name+' '+scene.chapter+book.unit+' '+scene.start+'〜'+scene.end+'節';
  }
  async function search(){
    const data=getData(),current=++seq,q=field.value.trim();
    if(!data){panel.textContent='先に聖書本文を読み込んでください。';return;}
    let hits;
    if(mode===2){
      if(!localApi)return;
      if(!q){panel.textContent='探したい場面を入力してください。';return;}
      panel.textContent='関連する場面を検索中…';
      try{
        const response=await fetch('./api/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:q}),signal:AbortSignal.timeout(30000)});
        const result=await response.json();
        if(seq!==current)return;
        if(!response.ok){panel.textContent=result.error;return;}
        hits=result.ids.map(i=>bibleScenes[i]);
      }catch{if(seq===current)panel.textContent='接続できません。PCの設定と通信状態をご確認ください。';return;}
    }else hits=findScenes(q,category);
    panel.textContent=(mode===2?'意味の近い場面':'関連する場面')+'　'+hits.length+'件 / 登録 '+bibleScenes.length+'件';
    if(!hits.length)panel.append('　短い語句や本文検索もお試しください。');
    for(const scene of hits){
      const card=document.createElement('details'),title=document.createElement('summary'),ref=document.createElement('small');
      title.textContent=scene.event;
      ref.textContent=linkFor(scene,data.books)+'　'+scene.people+'　'+scene.themes;
      title.append(ref);card.append(title);
      card.addEventListener('toggle',()=>{
        if(!card.open)return;
        for(const [b,c,v,text] of data.verses){
          if(b!==scene.book||c!==scene.chapter||v<scene.start||v>scene.end)continue;
          const p=document.createElement('p');p.textContent=v+'　'+text;card.append(p);
        }
        const link=document.createElement('a');
        link.textContent='章を開く';link.href=chapterLink(scene.book,scene.chapter,scene.start);
        if(pc){link.target='_blank';link.rel='noopener';}
        card.append(link);
      },{once:true});
      panel.append(card);
    }
  }
  form.addEventListener('submit',e=>{if(mode){e.preventDefault();e.stopImmediatePropagation();search();}},true);
  filter.onchange=search;
  document.getElementById('clear-search')?.addEventListener('click',()=>choose(0));
  window.addEventListener('hashchange',()=>{if(mode)choose(0);});
  choose(0);
}
