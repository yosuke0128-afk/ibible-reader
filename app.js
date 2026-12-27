'use strict';
// Public build only. The selected file stays in this browser's IndexedDB.
async function readPrivateBible() {
  const status=document.getElementById('app-status');
  const db=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('ibible-personal',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('books');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  function store(value){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('books',value?'readwrite':'readonly');
      const table=tx.objectStore('books');
      const op=value?table.put(value,'data'):table.get('data');
      tx.oncomplete=()=>resolve(op.result);
      tx.onabort=()=>reject(tx.error);
    });
  }
  const saved=await store();
  if(saved){db.close();return saved;}
  const box=document.createElement('section');
  box.className='search-panel';
  box.innerHTML='<strong>初回の本文設定</strong><p class="hint">iPhoneでは先にホーム画面に追加し、アイコンから開いてください。ファイルはこの端末内に保存されます。</p><button type="button">本文を読み込む</button><input hidden type="file" accept=".json,application/json"><p role="status" class="hint">ファイルから bible-data.json を選択</p>';
  const target=box.querySelector('[role=status]'),button=box.querySelector('button'),input=box.querySelector('input');
  button.onclick=()=>input.click();
  document.querySelector('.search-panel').before(box);
  status.textContent='';
  return new Promise(resolve=>{
    input.onchange=async()=>{
      const file=input.files[0];if(!file)return;
      button.disabled=true;
      try{
        if(file.size>12000000)throw Error();
        target.textContent='本文を確認しています…';
        const raw=(await file.text()).replace(/\r\n?/g,'\n');
        const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw));
        if(Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')!=='11d7b9feaf532643d2652883e81634237b5790bed4488826f163d68eb340758b')throw Error();
        const data=JSON.parse(raw);
        try{await store(data);}catch{target.textContent='保存できません。空き容量とブラウザの設定をご確認ください。';return;}
        db.close();box.remove();resolve(data);
      }catch{target.textContent='ファイルが一致しません。指定された bible-data.json を選んでください。';}
      finally{button.disabled=false;input.value='';}
    };
  });
}

'use strict';
(() => {
  const el=id=>document.getElementById(id),Search=window.iBibleSearch,Marks=window.iBibleMarks,field=el('keyword'),status=el('app-status');
  let data=null,matches=[],words=[],shown=0,registration=null,loading=false,previousRoute='';
  const pageSize=50;
  function chapterLink(book,chapter,verse){return '#'+new URLSearchParams({book,chapter,...(verse!==undefined?{verse}:{})});}
  function route(){return new URLSearchParams(location.hash.slice(1));}
  function show(view){for(const name of ['browse','search','reader'])el(name+'-view').hidden=name!==view;}
  async function copyText(text,button){
    try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);return;}}catch{}
    const area=document.createElement('textarea');area.value=text;area.style.cssText='position:fixed;opacity:0';document.body.append(area);area.focus();area.select();
    try{if(!document.execCommand('copy'))throw Error('コピーできませんでした。');}finally{area.remove();button.focus();}
  }
  function copyButton(row){
    const button=document.createElement('button');button.type='button';button.className='secondary copy-verse';button.textContent='コピー';button.setAttribute('aria-label',Search.label(data.books,row)+'をコピー');
    button.addEventListener('click',async()=>{const text=Search.label(data.books,row)+'\n'+row[3];try{await copyText(text,button);button.textContent='コピーしました';setTimeout(()=>button.textContent='コピー',1800);}catch{status.textContent='コピーできませんでした。本文を長押ししてコピーしてください。';}});
    return button;
  }
  const selection=createVerseSelection(el('search-results'),copyText);
  function more(){
    const fragment=document.createDocumentFragment(),end=Math.min(shown+pageSize,matches.length);
    for(const row of matches.slice(shown,end)){const item=document.createElement('li');item.className='result';const link=document.createElement('a');link.className='result-reference';link.href=chapterLink(row[0],row[1],row[2]);link.textContent=Search.label(data.books,row);const p=document.createElement('p');p.className='verse-text';Marks.bind(p,Marks.verseKey(data.books,row),row[3],words);item.append(selection.header(link,link.textContent+'\n'+row[3],copyButton(row)),p);fragment.append(item);}
    shown=end;el('copy-all-results').disabled=!matches.length;el('search-results').append(fragment);el('more-results').hidden=shown>=matches.length;el('result-count').textContent='検索結果：'+matches.length+'節'+(matches.length?'（'+shown+'節を表示）':'');
  }
  function renderSearch(query){selection.reset();const found=Search.search(data.verses,query);words=found.terms;matches=found.matches;shown=0;field.value=query;show('search');el('search-results').replaceChildren();more();status.textContent=words.length?'':'キーワードを入力してください。';const letters=Array.from(query);document.title=letters.slice(0,7).join('')+(letters.length>7?'～':'')+' | iBible';}
  let copyingAll=false;
  el('copy-all-results').addEventListener('click',async()=>{
    if(copyingAll||!matches.length)return;const button=el('copy-all-results'),rows=matches.slice(),current=location.hash,text=rows.map(row=>Search.label(data.books,row)+'\n'+row[3]).join('\n\n');copyingAll=true;button.disabled=true;
    try{await copyText(text,button);if(location.hash===current)status.textContent=rows.length+'節の検索結果をすべてコピーしました。';}
    catch{status.textContent='全件コピーできませんでした。各聖句のコピーボタンをお試しください。';}
    finally{copyingAll=false;button.disabled=!matches.length;}
  });
  function fillChapters(){const book=data.books[Number(el('book-select').value)];el('chapter-select').replaceChildren();for(let number=1;number<=book.chapters;number++){const option=document.createElement('option');option.value=number;option.textContent=book.name==='ユダの手紙'?'本文':number+book.unit;el('chapter-select').append(option);}}
  function renderReader(params){
    const bookIndex=Number(params.get('book')),chapter=Number(params.get('chapter')),book=data.books[bookIndex],verse=params.get('verse');
    if(!Number.isInteger(bookIndex)||!book||!Number.isInteger(chapter)||chapter<1||chapter>book.chapters){show('browse');status.textContent='指定された章が見つかりません。';return;}
    show('reader');status.textContent='';const heading=book.name+(book.name==='ユダの手紙'?'':' 第'+chapter+book.unit);el('reader-heading').textContent=heading;document.title=heading+' | iBible';
    const fragment=document.createDocumentFragment();for(const row of data.verses.filter(r=>r[0]===bookIndex&&r[1]===chapter)){const section=document.createElement('section');section.className='verse';section.id='verse-'+row[2];if(String(row[2])===verse)section.classList.add('focused');const number=document.createElement('span');number.className='verse-number';number.textContent=row[2]+'節';const p=document.createElement('p');p.className='verse-text';Marks.bind(p,Marks.verseKey(data.books,row),row[3]);section.append(number,p,copyButton(row));fragment.append(section);}el('chapter-verses').replaceChildren(fragment);
    const prev=el('previous-chapter'),next=el('next-chapter');prev.hidden=chapter===1;next.hidden=chapter===book.chapters;prev.href=chapterLink(bookIndex,Math.max(1,chapter-1));next.href=chapterLink(bookIndex,Math.min(book.chapters,chapter+1));prev.textContent='前の'+book.unit;next.textContent='次の'+book.unit;
    el('book-select').value=bookIndex;fillChapters();el('chapter-select').value=chapter;
    requestAnimationFrame(()=>{const target=verse?document.getElementById('verse-'+verse):el('reader-heading');target?.scrollIntoView({block:'start'});el('reader-heading').focus({preventScroll:true});});
  }
  function render(){if(!data)return;selection.reset();const params=route();if(params.has('search'))renderSearch(params.get('search'));else if(params.has('book'))renderReader(params);else{show('browse');status.textContent='';document.title='iBible';}if(!params.has('book'))window.scrollTo(0,0);}
  async function load(){
    if(loading)return;loading=true;el('retry-data').hidden=true;status.textContent='聖書本文を読み込んでいます…';
    try{const value=await readPrivateBible();if(value.version!==1||value.books.length!==66||value.verses.length!==31105)throw Error('本文データを確認してください。');data=value;
      const select=el('book-select');select.replaceChildren();for(const testament of ['旧約聖書','新約聖書']){const group=document.createElement('optgroup');group.label=testament;data.books.forEach((book,index)=>{if(book.testament!==testament)return;const option=document.createElement('option');option.value=index;option.textContent=book.name;group.append(option);});select.append(group);}fillChapters();for(const id of ['search-button','book-select','chapter-select','open-chapter'])el(id).disabled=false;render();
    }catch{status.textContent='聖書本文を読み込めませんでした。初回はインターネットに接続して読み込んでください。';el('retry-data').hidden=false;}finally{loading=false;}
  }
  el('search-form').addEventListener('submit',event=>{event.preventDefault();if(!data)return;const query=field.value.trim();if(!query){status.textContent='キーワードを入力してください。';field.focus();return;}field.blur();const next='#'+new URLSearchParams({search:query});if(location.hash===next)render();else location.hash=next;});
  el('more-results').addEventListener('click',more);el('retry-data').addEventListener('click',load);el('book-select').addEventListener('change',fillChapters);el('open-chapter').addEventListener('click',()=>location.hash=chapterLink(el('book-select').value,el('chapter-select').value));
  el('reader-back').addEventListener('click',()=>{if(previousRoute)history.back();else location.hash='';});
  let lastRoute=location.hash;window.addEventListener('hashchange',()=>{previousRoute=lastRoute;lastRoute=location.hash;render();});
  function waiting(reg){if(reg.waiting){el('update-notice').hidden=false;el('update-app').disabled=false;}}
  function offlineReady(){el('offline-status').textContent='アプリのオフライン保存完了';el('retry-offline').hidden=true;}
  async function offline(){
    if(!('serviceWorker' in navigator)||!window.isSecureContext){el('offline-status').textContent='オフライン利用にはHTTPSのサイトから開いてください。';return;}
    el('offline-status').textContent='オフライン用にアプリを保存しています…';el('retry-offline').hidden=true;
    try{registration=await navigator.serviceWorker.register('sw.js',{scope:'./',updateViaCache:'none'});waiting(registration);if(registration.active)offlineReady();
      function monitor(worker){if(!worker)return;worker.addEventListener('statechange',()=>{if(worker.state==='activated')offlineReady();if(worker.state==='installed')waiting(registration);if(worker.state==='redundant'&&!registration.active){el('offline-status').textContent='オフライン用の保存に失敗しました。接続を確認して再試行してください。';el('retry-offline').hidden=false;}});}
      monitor(registration.installing);registration.addEventListener('updatefound',()=>monitor(registration.installing));navigator.serviceWorker.ready.then(offlineReady);
    }catch{el('offline-status').textContent='オフライン用の保存ができませんでした。接続を確認して再試行してください。';el('retry-offline').hidden=false;}
  }
  el('retry-offline').addEventListener('click',offline);el('update-app').addEventListener('click',()=>{if(registration?.waiting){el('update-app').disabled=true;registration.waiting.postMessage({type:'SKIP_WAITING'});}});
  let refreshing=false;let hadController=!!navigator.serviceWorker?.controller;navigator.serviceWorker?.addEventListener('controllerchange',()=>{if(hadController&&!refreshing){refreshing=true;location.reload();}else{hadController=true;offlineReady();}});navigator.serviceWorker?.addEventListener('message',event=>{if(event.data?.type==='OFFLINE_READY')offlineReady();});
  installExplorer(()=>data,chapterLink);
  load();offline();
})();
