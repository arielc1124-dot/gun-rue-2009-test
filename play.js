// v50 (WS3): the title launches one game. New Game puts Polvo in his car on Sheridan Ave at golden hour with the
// opening drive to Doña Chayo's. Continue opens the newest save. Extras holds the district jump, Sandbox and the
// Sheridan Tapes.
(()=>{
 const el=id=>document.getElementById(id),touch=matchMedia('(pointer:coarse)').matches||/iPhone|iPad|iPod|Android/.test(navigator.userAgent);
 const prefix='gr2009.freeRoam.';
 const store={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}};
 const settings=()=>{try{return JSON.parse(store.get(prefix+'settings')||'{}')||{}}catch{return {}}};
 if(touch){
  document.body.classList.add('phone');
  el('spawn').value='bridge';
  if(el('resume').hidden){
    const portrait=matchMedia('(orientation:portrait)');
    const hint=()=>el('detail').textContent=portrait.matches?'Turn sideways to play · Wi-Fi recommended':'Use the left stick to steer · Wi-Fi recommended';
    portrait.addEventListener('change',hint);hint();
  }
  // A phone's first visit starts on Performance.
  if(!settings().quality)try{store.set(prefix+'settings',JSON.stringify({...settings(),quality:'low'}));el('quality').value='low'}catch{}
 }
 // v48 and earlier saved Performance on PCs with a touchscreen. Put those back to Native, once.
 else if(navigator.maxTouchPoints>0)try{
  const flag=prefix+'touchPC',old=settings();
  if(!store.get(flag)){
    store.set(flag,'1');
    if(old.quality==='low'){store.set(prefix+'settings',JSON.stringify({...old,quality:'auto'}));el('quality').value='auto'}
  }
 }catch{}

 function go(url,label){window.GRLaunch?.(label);location.assign(url.href)}

 // ---- New Game and Continue
 const resume=el('resume'),start=el('start'),confirm=el('newConfirm');
 function newGame(){
   const url=new URL('drive.html',location.href);
   // Sheridan Ave: in his car in front of the house, at golden hour, with the opening drive every time.
   url.searchParams.set('place','Sheridan Ave');url.searchParams.set('sky','dusk');
   url.searchParams.set('intro','new');url.searchParams.set('driver','polvo');
   go(url,'Heading home to Sheridan…');
 }
 start.addEventListener('click',e=>{
   e.preventDefault();
   if(resume.hidden||!confirm.hidden){newGame();return}
   confirm.hidden=false;start.setAttribute('aria-expanded','true');el('newYes').focus();
 });
 el('newYes').onclick=newGame;
 el('newNo').onclick=()=>{confirm.hidden=true;start.setAttribute('aria-expanded','false');start.focus()};
 resume.addEventListener('click',e=>{
   e.preventDefault();
   try{sessionStorage.setItem(prefix+'resume.street',resume.dataset.slot||'auto')}catch{}
   go(new URL('drive.html',location.href),'Opening your saved game…');
 });

 // ---- Extras: the district jump, Sandbox and the driver
 const starts={party0:'Big Red Party Store',party1:'Blue Star Liquor',party2:'Lucky Seven Liquor',party3:'Cherry Hill Spirits',party4:'South End Party Store',party5:'East Side Party Store',gear0:'River City Arms',gear1:'Westside Supply',gear2:'North End Sports',gear3:'Eastown Arms',gear4:'Southside Supply',gear5:'Division Outfitters',gas0:'Speedway · Hall St',gas1:'BP · West Side',gas2:'Shell · North End',gas3:'Marathon · Southwest',gas4:'Meijer · South End',gas5:'Speedway · Division Ave',gas6:'Shell · Chicago Dr',gas7:'BP · 28th St SE',wreck:'Buck Creek wreck dive',fish:'Buck Creek fishing',boat:'Buck Creek speedboat',ski:'Buck Creek jet ski',yard:'Alpine Yard',fourth:'Fourth & Third Bank',huntley:'Huntley Bank',pursuit:'Pursuit Bank',mitten:'Lake Mitten Credit Union',blue:'Blue Bridge on foot',pikes:'Van Andel Arena',pearl:'Pearl Street eastbound',strip:'South 28th eastbound',fordpark:'Ford Museum & Ah-Nab-Awen Park',orchard:'Orchard Bend',rivertown:'Rivertown Causeway',ridge:'Pine Ridge Parkway',drive:'Downtown · Fulton St',bridge:'Airport Bridge',jumps:'Bridge jumps',cruise:'Rivertown Cruise Night',club:'Night Owl breakdown',works:'Alpine resurfacing',arrivals:'Gerald R. Ford International Airport · Arrivals',walker:'walker',grandville:'grandville',kentwood:'kentwood'};
 const spawn=el('spawn'),driver=el('driver'),sandbox=el('sandbox'),help=el('driverHelp'),driverKey=prefix+'driver';
 sandbox.checked=store.get(prefix+'sandbox')==='1';
 if(['laura','vivek'].includes(store.get(driverKey)))driver.value=store.get(driverKey);
 function reflect(){
   const on=sandbox.checked;
   const overdrive=driver.querySelector?.('[value=vivek]');if(overdrive)overdrive.disabled=!on;
   if(!on&&driver.value==='vivek')driver.value='polvo';
   el('garage').disabled=!on;el('garageChoice').hidden=!on;
   help.textContent=driver.value==='laura'?'Laura has Driver Focus. '+(touch?'Tap Focus.':'Press Shift to slow time and tighten turns.'):on?(driver.value==='vivek'?'Overdrive: Shift for six seconds of grip and pull, no slow motion.':
     'Driver Focus: Shift for six seconds of slow motion and tighter turns.')+(touch?' Tap Focus on a phone.':''):
     'Vivek joins the campaign after Arc 1 or at Street Rep 8. Sandbox has him now.';
 }
 sandbox.onchange=()=>{store.set(prefix+'sandbox',sandbox.checked?'1':'0');reflect()};
 driver.onchange=()=>{store.set(driverKey,driver.value);reflect()};
 reflect();
 el('jump').addEventListener('click',e=>{
   e.preventDefault();
   const mode=spawn.value,place=starts[mode],url=new URL('drive.html',location.href);
   if(place)url.searchParams.set('place',place);
   if(sandbox.checked)window.GRLoadout?.(url.searchParams);   // the Garage's car: Sandbox only
   try{if(!JSON.parse(store.get('gr2009.guide.1')||'{}')?.opening)url.searchParams.set('intro','1')}catch{}
   url.searchParams.set('driver',sandbox.checked||driver.value==='laura'?driver.value:'polvo');
   url.searchParams.set('sandbox',sandbox.checked?'1':'0');
   go(url,'Heading to '+spawn.selectedOptions[0].textContent+'…');
 });
})();
