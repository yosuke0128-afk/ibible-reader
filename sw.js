'use strict';
const ASSETS={"index.html":"4e9c6109bee04d49d2745da4fcc795bfe6096edbf74226a58d1ac8c6191ca414","app.css":"b4b1d624622c04084c10141c0220a655e1dbf6b8715582894fa9121100874e13","app.js":"ce7263acaebdfa09f94456124dc9f4fea229ecf96e26c8624818d04876231526","selection.js":"29ac7c5501c2a6e08d1a80224f3ea289d12db8ba6d6cf63c4a122d33687e0b8a","scenes.js":"962a2808ee8a7a1b8ac5e45dc1b12e0f476c537a610c68b51119b65dec3f0a7f","explore.js":"328e96188f9ea62c9f5a26b7c4fb4ca1118006606e423413f18f38ce2a16166e","search.js":"191e8dec0e5e0af3cf2a2f25ce718f598ad265fe99a72e0e51cc8e98085eb51e","markings.js":"77a32a033bebed7f8e0ae1341c18a4051482f3fd792f45cacde39415606acac8","manifest.webmanifest":"16a9ab3ef01b022d48995bc280447460539564bec3447546d164e0c15fafcf51","icons/icon-192.png":"004d2f84386d9d62431d3a7065d21eea444c67691a6121f7be3652cadc0f8241","icons/icon-512.png":"7ee2a3a06c4b638c8fcfb394ae4105122ae753957e7192ec9e7c5b277b0a3672","icons/icon-maskable-512.png":"28a8ffff87fec57bad9c42d0224041160eaec29c2d919a5d920d7fc1775f5774","icons/apple-touch-icon.png":"6b72ccb288190ac0d4628ea7afbd877e9e348386f06285d051a155800be0a6f2"};
const PREFIX='ibible-pwa:'+self.registration.scope+':';
const CACHE=PREFIX+'d1de9ab76e64fc8c90e1';
const ROOT=new URL('./',self.location.href);
const urls=new Set(Object.keys(ASSETS).map(path=>new URL(path,ROOT).href));
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    try{
      const responses=await Promise.all(Object.entries(ASSETS).map(async([path,expected])=>{
        const url=new URL(path,ROOT),response=await fetch(new Request(url,{cache:'reload'}));
        if(!response.ok)throw Error('Download failed: '+path);
        // Publishers may convert CRLF/LF without changing the application.
        const bytes=path.endsWith('.png')?await response.clone().arrayBuffer():new TextEncoder().encode((await response.clone().text()).replace(/\r\n?/g,'\n'));
        const digest=await crypto.subtle.digest('SHA-256',bytes),hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
        if(hash!==expected)throw Error('Version mismatch: '+path);
        return [url.href,response];
      }));
      const cache=await caches.open(CACHE);await Promise.all(responses.map(([url,response])=>cache.put(url,response)));
    }catch(error){await caches.delete(CACHE);throw error;}
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    await Promise.all((await caches.keys()).filter(name=>name.startsWith(PREFIX)&&name!==CACHE).map(name=>caches.delete(name)));
    await self.clients.claim();for(const client of await self.clients.matchAll())client.postMessage({type:'OFFLINE_READY'});
  })());
});
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')self.skipWaiting();});
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==ROOT.origin)return;
  const isEntry=url.pathname===ROOT.pathname||url.pathname===new URL('index.html',ROOT).pathname;
  const key=isEntry?new URL('index.html',ROOT).href:url.href;
  if(!urls.has(key))return;
  event.respondWith((async()=>{
    const cached=await(await caches.open(CACHE)).match(key);
    if(cached)return cached;
    try{return await fetch(request);}catch{return new Response('オフライン用のデータがありません。インターネットに接続して開き直してください。',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});}
  })());
});
