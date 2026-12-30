// v50: every key the game keeps in this browser, in one list, and one way to write a big one.
//
// localStorage holds about 5 MB per site, shared by Free Roam's two slots, Story Mode's two slots and the
// preferences below. v49 wrote each key where it was used; a full storage made a save fail (the manual save said
// so, the autosave retried quietly). GRStore.set() is the quota-aware write: when the browser refuses, it removes the
// keys marked 'cache' (rebuilt as you play) and tries once more, then throws a QuotaExceededError the caller can show
// with a download-backup button. Keys are listed with their kind:
//   save      a save slot (never removed by the game)
//   progress  records and story memory (kept)
//   pref      settings, bindings, layouts (kept)
//   cache     safe to drop when storage is full
// Prefix entries end in '.' or '*'. Story Mode's keys are the same with gr2009.story. in place of gr2009. or
// gr2009.freeRoam.
const GRStore = globalThis.GRStore = (() => {
  const KEYS = [
    ['gr2009.graphics.once', 'cache', 'One lighter reload after graphics loss (this tab only)'],
    ['gr2009.family.world.*', 'save', 'Friends & Family street save'],
    ['gr2009.family.story.*', 'save', 'Friends & Family campaign and branches'],
    ['gr2009.family.waypoint', 'cache', 'Winter route'],
    ['gr2009.family.*', 'progress', 'Winter street memory'],
    ['gr2009.freeRoam.save.1.street', 'save', 'Free Roam: your save'],
    ['gr2009.freeRoam.auto.1.street', 'save', 'Free Roam: the autosave'],
    ['gr2009.story.save.1.street', 'save', 'Story Mode: your save'],
    ['gr2009.story.auto.1.street', 'save', 'Story Mode: the autosave'],
    ['gr2009.freeRoam.settings', 'pref', 'Graphics, sound, frame rate and game options'],
    ['gr2009.freeRoam.driver', 'pref', 'The lead last chosen for a new game'],
    ['gr2009.freeRoam.touchPC', 'pref', 'A one-time fix for touchscreen PCs (v49)'],
    ['gr2009.freeRoam.sandbox', 'pref', 'Sandbox Chaos: all cars, the full weapon wheel and heists (v50)'],
    ['gr2009.freeRoam.heist', 'progress', 'Heist crew and takings'],
    ['gr2009.story.heist', 'progress', 'Heist crew and takings, Story Mode'],
    ['gr2009.bindings.1.*', 'pref', 'Remapped keys and pad buttons'],
    ['gr2009.externalController', 'pref', 'Use a game controller on the title page'],
    ['gr2009.thumbLayout.1', 'pref', 'The touch control layout'],
    ['gr2009.mapFilter.1', 'pref', 'Pins shown on the map'],
    ['gr2009.music.*', 'pref', 'Radio station and volume'],
    ['gr2009.guide.1', 'progress', 'The first drive has been seen'],
    ['gr2009.course.best.1', 'progress', 'Driving course record'],
    ['gr2009.time.*', 'progress', 'Race records, both views'],
    ['gr2009.rayStory.1', 'progress', 'Ray’s errand story'],
    ['gr2009.learned.1', 'progress', 'What the police have learned about the player'],
    ['gr2009.neighbors.1', 'progress', 'What the neighbors remember'],
    ['gr2009.street-waypoint.1', 'cache', 'The map waypoint'],
  ];
  const find = key => KEYS.find(([k]) => k.endsWith('*') ? key.startsWith(k.slice(0, -1)) : k === key);
  const match = key => find(key) ?? (key.startsWith('gr2009.story.') ? find('gr2009.' + key.slice(13)) ?? find('gr2009.freeRoam.' + key.slice(13)) : undefined);
  const kind = key => match(key)?.[1] ?? (key.startsWith('gr2009.') ? 'unknown' : null);
  // The animation test yard (?lab=1, src/motion/lab.js) keeps preferences only: no save, record or memory is written there.
  if (typeof location !== 'undefined' && typeof Storage !== 'undefined' && new URLSearchParams(location.search).get('lab') === '1') {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      const k = kind(String(key)); if (this === localStorage && k && k !== 'pref') return;
      write.call(this, key, value);
    };
  }
  const isQuota = e => !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);
  function keys() {
    const out = [];
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k?.startsWith('gr2009.')) out.push(k); } } catch {}
    return out;
  }
  // Bytes used by the game's keys (the browser counts UTF-16, two bytes a character).
  function usage() {
    let bytes = 0;
    for (const k of keys()) { try { bytes += 2 * (k.length + (localStorage.getItem(k)?.length || 0)); } catch {} }
    return bytes;
  }
  // Remove what is safe to lose. Returns the bytes freed.
  function prune() {
    let freed = 0;
    for (const k of keys()) if (kind(k) === 'cache') {
      try { freed += 2 * (k.length + (localStorage.getItem(k)?.length || 0)); localStorage.removeItem(k); } catch {}
    }
    return freed;
  }
  function set(key, value) {
    try { localStorage.setItem(key, value); return true; } catch (e) {
      if (!isQuota(e)) throw e;
      if (prune() > 0) { localStorage.setItem(key, value); return true; }   // throws again if it still does not fit
      throw e;
    }
  }
  function get(key) { try { return localStorage.getItem(key); } catch { return null; } }
  function report() { return keys().map(k => [k, kind(k), 2 * (k.length + (get(k)?.length || 0))]); }
  return {KEYS, kind, isQuota, keys, usage, prune, set, get, report};
})();
// ---------- v50 (WS3): Sandbox ----------
// The Gun Rue 2009 campaign is the neighborhood story: fists, the bat and the knife, and police up to three stars.
// Sandbox brings back v49's whole kit for players who want it: guns, the rocket launcher and the flamethrower, heists
// and gang wars, five-star pursuits with the SWAT van, every car in the Garage, and Vivek from the first minute.
// One preference for the browser (gr2009.freeRoam.sandbox), set from the title's Extras (?sandbox=1|0 on the launch
// address) or live from Pause › Game. Story Mode (The Sheridan Tapes) never runs in Sandbox.
const GRSandbox=globalThis.GRSandbox=(()=>{
  const KEY='gr2009.freeRoam.sandbox';
  const story=()=>typeof GRFamilyMode!=='undefined'&&GRFamilyMode||typeof GRStoryMode!=='undefined'&&!!GRStoryMode;
  let chosen=false;
  try{chosen=localStorage.getItem(KEY)==='1';}catch{}
  try{
    const flag=new URLSearchParams(location.search).get('sandbox');
    if(flag==='1'||flag==='0'){chosen=flag==='1';try{localStorage.setItem(KEY,flag);}catch{}}
  }catch{}
  const listeners=new Set();
  function set(value){
    value=!!value;if(value===chosen)return false;
    chosen=value;
    try{localStorage.setItem(KEY,value?'1':'0');}catch{}
    for(const f of listeners)try{f(on());}catch(e){console.warn('Sandbox listener:',e);}
    return true;
  }
  const on=()=>chosen&&!story();
  return {set,listen:f=>{listeners.add(f);return ()=>listeners.delete(f);},KEY,
    get on(){return on();},
    // The wanted level's ceiling: three stars in the campaign, five in Sandbox.
    get maxStars(){return (globalThis.GRFamily?.enabled||on())?5:3;}};
})();
// v50 (WS4): what things cost and pay, in one place.
//
// Free Roam (the twelve-mission campaign) runs on the v50 economy. The missions pay $14,250 at gold, rising arc by
// arc. Street Rep pays $5,500 in milestones, and its levels unlock parts, paints, Vivek and discounts. Side work pays
// 3–4× what it did in v49. The three homes, the three businesses and a full Motor Works build cost $27,430
// together; business expansions, downtown partners and cars from Southside Motors come on top.
//
// Story Mode (The Sheridan Tapes, the bonus chapters) keeps v49's prices, which its six chapters were balanced for.
// Sandbox has every part and car unlocked; prices still apply.
function makeEconomy(v50){
  const v=(old,now)=>v50?now:old;
  const missionPay={m01:250,m02:350,m03:450,m04:600,m05:800,m06:1000,m07:1200,m08:1400,m09:1600,m10:1900,m11:2200,m12:2500};
  // v49 paid $100 × level at every level up, $20,900 by level 20. v50 pays these milestones ($5,500) plus the unlocks.
  const milestones={3:250,5:400,8:600,11:800,14:1000,17:1100,20:1350};
  const unlocks=[
    [2,'Roadside repair at half price'],
    [4,'Street springs · Graphite split and Bronze eight wheels'],
    [6,'Drift spec springs and diff · Lake green, Saffron and Plum'],
    [8,'Vivek joins as a driver'],
    [10,'Free roadside repair · 15% off Motor Works and 616 services'],
    [12,'Stage 2 engine · Pearl and Jet black'],
    [15,'15% off the Sable GT and Sunset 400 at Southside'],
    [20,'Royal gold paint · Focus and Overdrive recharge 25% faster']
  ];
  // The Street Rep level each Motor Works option needs (0: from the start). coat is by lacquer number (MotorWorks
  // paints): 3 Lake green, 4 Saffron, 6 Plum, 5 Pearl, 8 Jet black, 9 Royal gold.
  const parts=v50?{stance:[0,4,0,6],rims:[0,0,4,4],motor:[0,0,12],tires:[0,0],diff:[0,6],coat:{3:6,4:6,6:6,5:12,8:12,9:20}}:{};
  // Motor Works: a flat fee per section, or one per option (index 0 is stock and free).
  const motor={coat:v(32,150),roofPaint:v(16,80),rims:v(26,200),tint:v(12,100),stance:v([0,35,35,35],[0,350,450,600]),
    motor:v([0,59,99],[0,650,1400]),tires:v([0,45],[0,450]),diff:v([0,55],[0,550])};
  const homes=v([145,320,490],[1800,4200,7500]);
  // cost, till per 90 s cycle, share per contract; an expansion's price and what it adds to each.
  const firms=v([{cost:95,pay:12,job:18,up:120,upPay:10,upJob:16},{cost:280,pay:22,job:32,up:120,upPay:10,upJob:16},{cost:510,pay:37,job:54,up:120,upPay:10,upJob:16}],
    [{cost:1200,pay:60,job:90,up:800,upPay:30,upJob:45},{cost:3200,pay:140,job:200,up:1800,upPay:70,upJob:100},{cost:6000,pay:260,job:360,up:3200,upPay:130,upJob:180}]);
  // Downtown partners (616 Shops): Hall Street Grill and Second Spin; the Wyoming duplex safehouse.
  const partners=v({cycle:[18,25],job:[45,65],price:[710,930],duplex:375},{cycle:[60,90],job:[150,220],price:[2500,3200],duplex:1300});
  const dealer=v(['hatch','compact','pickup','coupe','trail','estate','sedan','truck','van','wagon','breeze','sunset'].map((model,k)=>({model,price:135+k*65})),
    [{model:'hatch',price:900},{model:'compact',price:1100},{model:'sedan',price:1200},{model:'wagon',price:1300},
     {model:'estate',price:1400},{model:'breeze',price:1500},{model:'van',price:1700},{model:'pickup',price:1900},
     {model:'coupe',price:2200,arc:1,muscle:true},{model:'truck',price:2400},{model:'trail',price:2600},
     {model:'sunset',price:6500,arc:3,muscle:true},
     {model:'furbz95',price:0,arc:1,crew:true},{model:'angel95',price:0,arc:1,crew:true},
     {model:'ray93',price:0,arc:2,crew:true},{model:'tcup93',price:0,arc:2,crew:true}]);
  return {v50,missionPay:(id,old)=>v50&&missionPay[id]||old,levelCash:level=>v50?milestones[level]||0:100*level,
    unlocks:v50?unlocks:[],parts,motor,homes,firms,partners,dealer,
    work:v([115,210,180,150],[400,720,630,520]),series:v([150,600],[500,1800]),finds:v([25,325],[80,1000]),
    yard:v(50,200),jumps:v([45,115],[150,400]),cruise:v([35,65,85],[120,230,300]),roadside:v([12,7],[40,25])};
}
const GREconomy=globalThis.GREconomy=(()=>{
  const e=makeEconomy(!GRStoryMode);
  const level=()=>e.v50?globalThis.GRRep?.level|0:0;
  const free=()=>globalThis.GRSandbox?.on===true;
  // A whole arc done: all its missions.
  function arcDone(n){
    const list=globalThis.GRMissions?.list?.()||[];
    const arc=list.filter(m=>m.arc===n);
    return arc.length>0&&arc.every(m=>m.state==='done');
  }
  // The level a Motor Works option needs, or 0 when it is open (Sandbox and Story Mode: always).
  function needs(key,i){
    if(free()||!e.v50)return 0;
    const t=e.parts[key];
    const n=Array.isArray(t)?t[i]|0:t?.[i]|0;
    return n>level()?n:0;
  }
  const rate=(n,cut)=>Math.round(n*(1-cut));
  return {...e,arcDone,needs,
    // What a Rep level gives: its milestone cash and the unlocks at that level.
    reward:n=>({cash:e.levelCash(n),unlocks:e.unlocks.filter(u=>u[0]===n).map(u=>u[1])}),
    nextUnlock:n=>e.unlocks.find(u=>u[0]>n)||null,
    // Lv 10: 15% off Motor Works and the 616's services. Lv 15: 15% off the muscle cars at Southside.
    motorPrice:n=>level()>=10?rate(n,.15):n,servicePrice:n=>level()>=10?rate(n,.15):n,
    carPrice:c=>c.muscle&&level()>=15?rate(c.price,.15):c.price,
    // A car at Southside: open, or the arc it waits for.
    carOpen:c=>free()||!c.arc||arcDone(c.arc),
    // Roadside repair: half price from Lv 2, free from Lv 10.
    repair:n=>level()>=10?0:level()>=2?Math.round(n/2):n,
    // Lv 20 in Free Roam: Focus and Overdrive recharge 25% faster.
    get focusRecharge(){return level()>=20?1.25:1},
    get level(){return level()}};
})();
