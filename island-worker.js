// Gun Rue 2009 · the installed game's worker (v50, WS2C).
// v49 kept no cache at all: it only answered a failed page load with a "Connection lost" page. v50 keeps the game's
// shell (its pages, code, styles, data tables and icons; build.mjs writes the list and the cache's name below) so an
// installed game starts from the device. Everything else (city tiles, models, textures, audio, radio, saves) is never
// touched: the city still streams from the network as before.
//   pages            network first (4 s), then the kept copy; offline, the game page gets the notice (the city streams)
//   versioned files  (?v=<hash>) the kept copy, else the network; kept only if its bytes match the hash in its name,
//                    since a static server ignores ?v= and may answer an old name with a newer file
//   icons, manifest  the kept copy, refreshed in the background
// A new release has a new cache and takes over at once (skipWaiting: a waiting worker never would while the game's one
// tab stays open). That is safe because a kept file is only ever the file its name stands for; a tab still running the
// release before finds its files in the previous cache, which is kept for one more release.
const CACHE='gr2009-v58-992f66d245',FILES=["boot.js?v=df7d7b5c03","credits.html","drive-head.css?v=0a0e3cd9e7","drive.css?v=cf7b78d12c","drive.html","drive.js?v=0a7a0d5c62","follow.js?v=659e8234c8","index.html","input-trace.js?v=55251b9d9e","loader.js?v=d48532006d","nav-worker.js?v=246647a796","play.js?v=755df80eab","runtime-core.js?v=255c3ecbd4","runtime-report.js?v=fd05950cc0","store.js?v=a6b9bdc371","stream-data.js?v=00d413dacc","street-characters.js?v=170bd02f30","street-interface.js?v=bc578f2c61","street-simulation.js?v=864ae0d574","street-vehicles-and-audio.js?v=dcaae18096","street-world-geography.js?v=909b8d7057","street-world-rendering.js?v=308a1cee58","data/blocks-signs.json?v=b8fb2b7f3f","data/blocks-fronts.json?v=26b4f2cc18","data/shop-walks.json?v=0fde4457b3","data/place-board-posts.json?v=5b7e0c7798","data/street-scenes.json?v=53700b60cd","data/freeway-barriers.json?v=bb76f86b4d","data/hall-roads.json?v=11127970b6","data/paper-map.json?v=0b24c1a049","data/downtown-clearance.json?v=d235d0745a","data/start-points.json?v=b26257fb8e","data/airport-fixtures.json?v=de2a15870f","data/harbor-clearance.json?v=c36d289015","data/river-stretches.json?v=b5409a0a56","data/wyoming-district.json?v=d39948f2cc","data/harbor-shore.json?v=d8a4c89b19","data/places-division.json?v=579cbc713d","data/places-wyoming.json?v=8d40358cb7","data/places-28th-street.json?v=4268eb7218","data/places-cedar-works.json?v=76c4f80370","data/places-burlingame.json?v=a570cefbc7","data/places-clyde-park.json?v=061cf9186a","data/footstep-foley.json?v=ac6834bd4b","data/radio-stations.json?v=dbb7ba80b5"],ICONS=["favicon.ico","island.json","island-192.png","island-512.png"];
const root=new URL(self.registration.scope);
const at=f=>new URL(f,root);
const PAGES=new Map([['',  'index.html'],['index','index.html'],['index.html','index.html'],['drive','drive.html'],['drive.html','drive.html'],
  ['credits','credits.html'],['credits.html','credits.html']]
  .map(([p,f])=>[at(p).pathname,f]));
const STREAMS=new Set(['drive.html']);       // pages that need the network to be any use
const VERSIONED=new Map(FILES.filter(f=>f.includes('?v=')).map(f=>{const u=at(f);return [u.pathname+u.search,u.searchParams.get('v')];}));
const STATIC=new Set(ICONS.map(f=>at(f).pathname));
// What install keeps at once: the pages and the small files the title page needs. The rest is kept as it is first used.
const FIRST=[...new Set(FILES.filter(f=>!f.includes('?v=')||/^(boot|store|loader|play|menu-tools)\.js|\.css\?/.test(f)).concat(ICONS))];
const notice=`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0d1622"><title>Gun Rue 2009 · Offline</title>
<style>
*{box-sizing:border-box}body{display:grid;place-items:center;margin:0;padding:24px;background:#101c2a;color:#fff4d8;min-height:100svh;font:17px/1.48 system-ui}
main{max-width:28rem}small{font:bold 14px monospace;color:#ffb45f;letter-spacing:.15em}
h1{font:italic 900 clamp(36px,7vw,66px)/1 system-ui;margin:.54em 0}
p{color:#d0dbe1}nav{display:flex;flex-wrap:wrap;gap:10px;margin-top:26px}
a{display:inline-block;color:#112032;background:#ffb45f;border-radius:5px;text-decoration:none;padding:13px 19px;font-weight:800}
a+a{background:#2c4057;color:#fff4d8}
</style></head><body><main><small>616 / GUN RUE 2009</small>
<h1>Connection lost</h1><p>Gun Rue 2009 streams city blocks as you play. Reconnect to Wi-Fi or mobile data, then try again.</p>
<nav><a href="">Try again</a><a href="./">Main menu</a></nav></main></body></html>`;
const offline=()=>new Response(notice,{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});

async function hashTag(response){
  const bytes=await response.clone().arrayBuffer(),d=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return Array.from(d.slice(0,5),b=>b.toString(16).padStart(2,'0')).join('');
}
async function keep(cache,key,response,tag){
  if(!response||!response.ok||response.type!=='basic')return false;
  if(tag&&await hashTag(response)!==tag)return false;        // not the file this name stands for
  await cache.put(key,response.clone());return true;
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  self.skipWaiting();
  const cache=await caches.open(CACHE);
  // one by one, so a single missing icon does not stop the rest
  await Promise.all(FIRST.map(async f=>{
    try{const u=at(f),r=await fetch(u,{cache:'no-cache'});await keep(cache,u.pathname+u.search,r,u.searchParams.get('v'));}catch{}
  }));
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const meta=await caches.open('gr2009-meta'),prev=await (await meta.match('current'))?.text();
  if(prev!==CACHE)await meta.put('current',new Response(CACHE));
  const keepAlso=prev!==CACHE?prev:(await (await meta.match('previous'))?.text());
  if(prev&&prev!==CACHE)await meta.put('previous',new Response(prev));
  for(const key of await caches.keys())if(key.startsWith('gr2009-v')&&key!==CACHE&&key!==keepAlso)await caches.delete(key);
  await self.clients.claim();
})()));

async function page(event,file){
  const cache=await caches.open(CACHE),key=at(file).pathname;
  const net=fetch(event.request).then(async r=>{if(r.ok)await keep(cache,key,r.clone());return r;});
  const slow=new Promise(r=>setTimeout(()=>r(null),4000));
  try{
    const r=await Promise.race([net,slow]);
    if(r)return r;
    event.waitUntil(net.catch(()=>{}));                       // still keep the late answer
    return (await cache.match(key))||await net;
  }catch{
    if(STREAMS.has(file)&&self.navigator.onLine===false)return offline();
    return (await cache.match(key))||offline();
  }
}
async function versioned(event,key,tag){
  const cache=await caches.open(CACHE),hit=await cache.match(key)||await caches.match(key);   // or the release before's
  if(hit)return hit;
  const r=await fetch(event.request);
  event.waitUntil(keep(cache,key,r.clone(),tag).catch(()=>{}));
  return r;
}
async function icon(event,key){
  const cache=await caches.open(CACHE),hit=await cache.match(key);
  const fresh=fetch(event.request).then(async r=>{await keep(cache,key,r.clone());return r;});
  if(hit){event.waitUntil(fresh.catch(()=>{}));return hit;}
  return fresh;
}
self.addEventListener('fetch',event=>{
  const r=event.request;
  if(r.method!=='GET'||r.headers.has('Range'))return;
  const u=new URL(r.url);
  if(u.origin!==root.origin)return;
  if(r.mode==='navigate'){const file=PAGES.get(u.pathname);if(file)event.respondWith(page(event,file));return;}
  const key=u.pathname+u.search;
  if(VERSIONED.has(key))event.respondWith(versioned(event,key,VERSIONED.get(key)));
  else if(!u.search&&STATIC.has(u.pathname))event.respondWith(icon(event,u.pathname));
  // anything else (city tiles, models, audio, saves, radio): the network, untouched
});
// For the page and its tests: what is kept.
self.addEventListener('message',event=>{
  if(event.data?.type!=='shell')return;
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE),keys=await cache.keys();
    event.source?.postMessage({type:'shell',cache:CACHE,kept:keys.length,files:FILES.length+ICONS.length});
  })());
});
