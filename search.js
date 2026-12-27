'use strict';
(() => {
  function terms(query){return [...new Set(query.trim().split(/\s+/u).filter(Boolean))];}
  function search(verses,query){const words=terms(query);return {terms:words,matches:words.length?verses.filter(row=>words.every(word=>row[3].includes(word))):[]};}
  function label(books,row){const book=books[row[0]];return book.name+' '+(book.name==='ユダの手紙'?'':row[1]+book.unit+' ')+row[2]+'節'+(row[4]?'（'+row[4]+'節と共通）':'');}
  function highlighted(text,words){const fragment=document.createDocumentFragment();let position=0;while(position<text.length){let next=text.length,length=0;for(const word of words){const index=text.indexOf(word,position);if(index!==-1&&(index<next||(index===next&&word.length>length))){next=index;length=word.length;}}fragment.append(document.createTextNode(text.slice(position,next)));if(!length)break;const mark=document.createElement('mark');mark.textContent=text.slice(next,next+length);fragment.append(mark);position=next+length;}return fragment;}
  const api={terms,search,label,highlighted};if(typeof module!=='undefined'&&module.exports)module.exports=api;else window.iBibleSearch=api;
})();
