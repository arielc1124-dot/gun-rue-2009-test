// Lightweight status view. Counts reflect finished same-origin resource transfers.
// The five phases are linked to engine milestones, not an estimated download timer.
const GRFamilyMode=new URLSearchParams(location.search).get('mode')==='family';
// Install before the campaign and street capture listeners. If the renderer
// fails, keyboard input belongs only to the recovery dialog until reload.
function graphicsRecoveryKey(e){
  const reload=globalThis.GRReloadGraphics;
  if(!reload)return;
  e.stopImmediatePropagation();
  if(e.ctrlKey||e.altKey||e.metaKey||e.key==='F5')return;
  e.preventDefault();
  if(e.type==='keydown'&&!e.repeat&&(e.key==='Enter'||e.key===' '))reload();
}
addEventListener('keydown',graphicsRecoveryKey,true);
addEventListener('keyup',graphicsRecoveryKey,true);
if(GRFamilyMode){
  document.title='Gun Rue 2009 · Friends & Family';
  // The first three cards use cast, winter, cast. Let their CSS consume the
  // preloads, even on a browser that immediately discards detached images.
  // Leave the city sheet on demand for later scenes.
  if(document.head){
    for(const sheet of ['cast','winter']){
      const picture=document.createElement('link');
      picture.rel='preload';picture.as='image';
      picture.href='family-'+sheet+'.webp';
      document.head.append(picture);
    }
  }
  // Let the campaign sheet consume Escape and navigation before the street bindings.
  addEventListener('keydown',e=>globalThis.GRFamily?.key?.(e),true);
  addEventListener('keyup',e=>globalThis.GRFamily?.keyup?.(e),true);
  document.body.classList.add('familyMode');
  document.querySelector('#load h1').textContent='FRIENDS & FAMILY';
}
const GRStoryMode=new URLSearchParams(location.search).get('mode')==='story';
const GRStoryStill=GRStoryMode&&matchMedia('(prefers-reduced-motion: reduce)').matches;
if(GRStoryMode){
  document.title='Gun Rue 2009 · Story Mode';
  document.querySelector('#load h1').textContent='STORY MODE';
  document.querySelector('#loadActions a').href='./#story';
  document.addEventListener('click',e=>{
    if(!e.target.closest?.('[data-act=title]'))return;
    e.stopImmediatePropagation();
    if(confirm('Return to Story Mode on the main menu? Unsaved progress will be lost.'))location.assign('./#story');
  },true);
}
const GRBoot=(()=>{
 const get=id=>document.getElementById(id);
 const shell=get('load'),track=get('bar'),bar=track.firstElementChild;
 const message=get('loadMsg'),stage=get('bootStage'),stats=get('bootBytes');
 const lag=get('bootWait'),retry=get('bootRetry'),help=get('driveTip');
 const keys=new URLSearchParams(location.search);
 let resuming=false;
 try{resuming=['auto','1'].includes(sessionStorage.getItem((GRStoryMode?'gr2009.story.':'gr2009.freeRoam.')+'resume.street'))}catch{}
 const isPhone=matchMedia('(pointer:coarse)').matches||/iPhone|iPad|iPod|Android/.test(navigator.userAgent);
 const place=keys.get('place')||'Sheridan Ave';
 // v50: ?place=Sheridan Ave is New Game's start, in the car; with no place the start is the porch, on foot.
 const water=/Buck Creek/.test(place),walker=keys.get('place')!=='Sheridan Ave'&&/on foot|Yard|Ford Museum|Sheridan|foot/i.test(place);
 const trip=resuming?'Continue':place.split(' · ')[0].slice(0,39).replaceAll('+',' ').replace(/^[a-z]/,c=>c.toUpperCase());
 if(GRStoryMode&&!resuming)try{
   resuming=sessionStorage.getItem('gr2009.story.resume.street')!=='new'&&
     !!(localStorage.getItem('gr2009.story.save.1.street')||localStorage.getItem('gr2009.story.auto.1.street'));
 }catch{}
 get('bootDest').textContent=GRFamilyMode?'Bridge Street':resuming?'Continue':trip;
 get('bootCrew').textContent=resuming?'Loading save':['laura','lolo'].includes(keys.get('driver'))?'Laura':keys.get('driver')==='vivek'?'Vivek':'Polvo';
 if(!resuming&&!GRStoryMode&&keys.get('intro')==='new'){const h=document.querySelector('#load h1');if(h)h.textContent='NEW GAME';}   // v50: New Game
 const dir=isPhone?'the left stick':'WASD';
 help.textContent=resuming?'You can return to the menu and load your other save from Pause.':
    water?(isPhone?'Use the stick to steer. Open 616 to find the marina.':'Use WASD to steer. Open 616 with O for the marina.'):
    walker?'Move with '+dir+'. '+(isPhone?'Swipe on the right to look around.':'Use F to get into a car.'):
    isPhone?'Steer with the left stick and hold Gas. Tap Focus for tighter turns.':
            'Drive with WASD. Tap Shift for tighter turns. Open 616 with O.';
 const clock=()=>performance.now();
 const start=clock();
 let last=start,amount=0,count=0,finished=false,failed=false,recent=0,phase=0,drawn=0,observer;
 const fmt=n=>n<1048576?Math.max(0,Math.round(n/1024))+' KB':(n/1048576).toFixed(1)+' MB';
 function note(){
   if(finished||failed)return;
   const offline=navigator.onLine===false;
   const delayed=(clock()-last)>12800;
   lag.hidden=!offline&&!delayed;
   if(!lag.hidden)lag.textContent=offline?'Connection lost. Reconnect to keep loading.':'Still loading. You can retry if the connection stalled.';
   retry.hidden=!offline&&!delayed;
   const text=(amount?fmt(amount)+'  ·  ':'')+count+' files';
   if(stats.textContent!==text)stats.textContent=text;
 }
 function record(entries){
   if(finished||failed)return;
   for(const item of entries){
     if(!item.name.startsWith(location.origin+'/')||item.initiatorType==='audio'||item.responseStatus>=400)continue;
     count++;amount+=item.encodedBodySize||0;last=clock()
   }
 }
 try{
   performance.setResourceTimingBufferSize(1200);
   observer=new PerformanceObserver(list=>record(list.getEntries()));
   observer.observe({type:'resource',buffered:true});
 }catch{}
 function step(n,text,fraction){
   if(failed||finished)return;
   if(n>phase){
     phase=n;stage.textContent='0'+n+' / 05';
     shell.dataset.step=n;
     shell.querySelectorAll('.segments i').forEach((x,i)=>{x.className=i<n-1?'done':i===n-1?'now':''})
   }
   const v=Math.round(Math.max(0,Math.min(100,fraction)));
   if(text&&message.textContent!==text){message.textContent=text;last=clock()}
   if(v>drawn){
     bar.style.width=v+'%';track.setAttribute('aria-valuenow',String(v));drawn=v;last=clock()
   }
   if(clock()-recent>150||fraction===100){note();recent=clock()}
 }
 const timer=setInterval(note,700);
 function done(){
   finished=true;clearInterval(timer);observer?.disconnect();window.removeEventListener('online',note);
   window.removeEventListener('offline',note);window.removeEventListener('error',missing,true);
 }
 function stop(reason){
   if(failed||finished)return;
   failed=true;shell.dataset.failure='1';stage.textContent='STOP';
   message.textContent='Couldn’t open the city';
   const msg=String(reason||'');
   help.textContent=!msg||/failed to fetch|networkerror|load failed|network request failed/i.test(msg)?
     'A city file didn’t load. Check your connection, then tap Retry.':msg.slice(0,210);
   track.removeAttribute('aria-valuenow');retry.hidden=false;lag.hidden=true;
   done();
   if(!shell.contains(document.activeElement))retry.focus();
 }
 function missing(e){
   if(e.target?.tagName==='SCRIPT')stop('A game file did not load. Check your connection and try again.');
   else if(e.message)stop(e.message)
 }
 addEventListener('error',missing,true);
 addEventListener('offline',note);addEventListener('online',note);
 retry.onclick=()=>location.reload();
 step(1,'Opening game files…',1);note();
 return {step,stop,done,newGame:!resuming&&!GRStoryMode&&keys.get('intro')==='new',get phase(){return phase},get amount(){return amount},get count(){return count}}
})();


