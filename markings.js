'use strict';
(() => {
  const KEY='ibible-pwa.markings.v1';
  const colors=[['黄','#fff0ad'],['ピンク','#f7cdd4'],['緑','#d4edda'],['青','#cfe2ff'],['紫','#e3d8f3'],['灰','#e5e7eb']];
  const allowed=new Set(colors.map(c=>c[1]));
  function normalize(ranges,length){return Array.isArray(ranges)?ranges.filter(r=>r&&Number.isInteger(r.start)&&Number.isInteger(r.end)&&r.start>=0&&r.end>r.start&&r.end<=length&&allowed.has(r.color)).map(r=>({start:r.start,end:r.end,color:r.color})):[];}
  function paint(ranges,length,start,end,color){
    const clean=normalize(ranges,length);start=Math.max(0,Math.min(start,length));end=Math.max(start,Math.min(end,length));
    const edges=[...new Set([0,length,start,end,...clean.flatMap(r=>[r.start,r.end])])].sort((a,b)=>a-b),out=[];
    for(let i=0;i<edges.length-1;i++){const a=edges[i],b=edges[i+1];if(a===b)continue;let current=null;for(const r of clean)if(r.start<=a&&r.end>a)current=r.color;if(a>=start&&b<=end)current=allowed.has(color)?color:null;if(!current)continue;const last=out[out.length-1];if(last&&last.end===a&&last.color===current)last.end=b;else out.push({start:a,end:b,color:current});}
    return out;
  }
  function verseKey(books,row){return books[row[0]].name+':'+row[1]+':'+(row[4]||row[2]);}
  function segments(text,ranges,terms=[]){
    const clean=normalize(ranges,text.length),hits=[];let position=0;
    while(position<text.length){let next=text.length,length=0;for(const term of terms){if(!term)continue;const index=text.indexOf(term,position);if(index!==-1&&(index<next||(index===next&&term.length>length))){next=index;length=term.length;}}if(!length)break;hits.push({start:next,end:next+length});position=next+length;}
    const edges=[...new Set([0,text.length,...clean.flatMap(r=>[r.start,r.end]),...hits.flatMap(r=>[r.start,r.end])])].sort((a,b)=>a-b);
    return edges.slice(0,-1).map((start,i)=>{let color=null;for(const r of clean)if(r.start<=start&&r.end>start)color=r.color;return {text:text.slice(start,edges[i+1]),color,hit:hits.some(r=>r.start<=start&&r.end>start)};});
  }
  const api={KEY,colors,normalize,paint,verseKey,segments};
  if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
  const el=id=>document.getElementById(id),toolbar=el('mark-tools'),palette=el('mark-palette'),message=el('mark-message'),models=new WeakMap();
  let store={version:1,marks:{}},parts=[],selectedColor=colors[0][1],interacting=false,messageTimer;
  function notify(text){message.textContent=text;message.hidden=false;clearTimeout(messageTimer);messageTimer=setTimeout(()=>message.hidden=true,3500);}
  function read(){const text=localStorage.getItem(KEY);if(!text)return {version:1,marks:{}};const value=JSON.parse(text);if(value?.version!==1||!value.marks||typeof value.marks!=='object'||Array.isArray(value.marks))throw Error('Invalid marking data');return value;}
  try{store=read();}catch{notify('保存したマーカーを読み込めませんでした。');}
  function render(paragraph){
    const model=models.get(paragraph);if(!model)return;const saved=store.marks[model.key],ranges=saved?.text===model.text?saved.ranges:[];
    const fragment=document.createDocumentFragment();for(const segment of segments(model.text,ranges,model.terms)){const span=document.createElement(segment.hit?'mark':'span');if(segment.hit)span.classList.add('query-hit');if(segment.color){span.classList.add('user-marker');span.style.backgroundColor=segment.color;}span.textContent=segment.text;fragment.append(span);}paragraph.replaceChildren(fragment);
  }
  function bind(paragraph,key,text,terms=[]){paragraph.dataset.verseKey=key;models.set(paragraph,{key,text,terms});render(paragraph);}
  function refresh(){document.querySelectorAll('.verse-text[data-verse-key]').forEach(render);}
  function selectionParts(){
    const selection=window.getSelection();if(!selection?.rangeCount||selection.isCollapsed)return [];
    const selected=selection.getRangeAt(0),out=[];
    for(const paragraph of document.querySelectorAll('.verse-text[data-verse-key]')){
      if(!paragraph.getClientRects().length||!selected.intersectsNode(paragraph))continue;
      const model=models.get(paragraph);if(!model)continue;
      const within=document.createRange();within.selectNodeContents(paragraph);
      if(selected.compareBoundaryPoints(Range.START_TO_START,within)>0)within.setStart(selected.startContainer,selected.startOffset);
      if(selected.compareBoundaryPoints(Range.END_TO_END,within)<0)within.setEnd(selected.endContainer,selected.endOffset);
      const prefix=document.createRange();prefix.selectNodeContents(paragraph);prefix.setEnd(within.startContainer,within.startOffset);
      const start=prefix.toString().length,end=start+within.toString().length;if(end>start)out.push({...model,start,end});
    }
    return out;
  }
  function close(){parts=[];toolbar.hidden=true;palette.hidden=true;el('marker-palette-toggle').setAttribute('aria-expanded','false');window.getSelection()?.removeAllRanges();}
  function apply(color){
    if(!parts.length)return;
    try{
      const next=read();for(const part of parts){const saved=next.marks[part.key],old=saved?.text===part.text?saved.ranges:[],ranges=paint(old,part.text.length,part.start,part.end,color);if(ranges.length)next.marks[part.key]={text:part.text,ranges};else delete next.marks[part.key];}
      localStorage.setItem(KEY,JSON.stringify(next));store=next;close();refresh();notify(color?'マーカーを保存しました。':'選択範囲のマーカーを解除しました。');
    }catch{notify('マーカーを保存できませんでした。ブラウザーの保存設定や空き容量を確認してください。');}
  }
  for(const [name,color] of colors){const button=document.createElement('button');button.type='button';button.className='marker-swatch';button.style.backgroundColor=color;button.title=name;button.setAttribute('aria-label',name+'のマーカー');button.setAttribute('aria-pressed',String(color===selectedColor));button.addEventListener('click',()=>{selectedColor=color;palette.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));el('marker-color-indicator').style.backgroundColor=color;palette.hidden=true;el('marker-palette-toggle').setAttribute('aria-expanded','false');});palette.append(button);}
  toolbar.addEventListener('pointerdown',event=>{if(!event.target.closest('button'))return;const current=selectionParts();if(current.length)parts=current;interacting=true;event.preventDefault();});
  toolbar.addEventListener('click',()=>{interacting=false;});document.addEventListener('pointerup',()=>setTimeout(()=>interacting=false,0));window.addEventListener('pointercancel',()=>{interacting=false;});
  document.addEventListener('selectionchange',()=>{if(interacting)return;parts=selectionParts();toolbar.hidden=!parts.length;if(toolbar.hidden){palette.hidden=true;el('marker-palette-toggle').setAttribute('aria-expanded','false');}});
  el('apply-marker').addEventListener('click',()=>apply(selectedColor));el('erase-marker').addEventListener('click',()=>apply(null));el('close-marker-tools').addEventListener('click',close);
  el('marker-palette-toggle').addEventListener('click',()=>{palette.hidden=!palette.hidden;el('marker-palette-toggle').setAttribute('aria-expanded',String(!palette.hidden));});
  document.addEventListener('keydown',event=>{if(event.key==='Escape')close();});window.addEventListener('hashchange',close);
  window.addEventListener('storage',event=>{if(event.key===KEY||event.key===null){try{store=read();close();refresh();}catch{notify('保存したマーカーを読み込めませんでした。');}}});
  window.iBibleMarks={...api,bind};
})();
