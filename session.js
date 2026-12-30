/* Shared pause and browser save UI. Each renderer owns a separate playtest slot. */
const GRSession = (() => {
  const prefix = 'gr2009.freeRoam.';
  const defaults = { quality:'auto', frameRate:'auto', hudStyle:'compact', camera:'chase', subtitleSize:'normal', colorRadar:false, toggleAim:false, toggleSprint:false, devTools:false, dialogue:80, effects:80, vehicleVolume:100, sensitivity:100, invert:false, touchStick:true, cameraStick:true, touchDeadZone:8, padDeadZone:12 };
  const clamp = (value,low,high) => Math.max(low,Math.min(high,value));
  function read(key) {
    const raw=localStorage.getItem(prefix+key);
    return raw===null ? null : JSON.parse(raw);
  }
  const maxBackupBytes=4*1024*1024;
  function validateSave(save,game){
    if(!save||save.version!==1)throw Error('This checkpoint uses an unsupported file format.');
    if(save.view!==game.view)throw Error('Open a '+(save.view==='street'?'street':save.view==='overhead'?'overhead':'matching')+' view to import this checkpoint.');
    if(!Number.isFinite(save.time)||save.time<0||save.time>8.64e15||!game.valid(save.data))throw Error('This checkpoint contains invalid game data.');
    // v16.86: a short description of where the save was made ("Union hall · On foot · $250"), when the view gives one
    const about=typeof save.about==='string'?save.about.slice(0,140):null;
    return {version:1,view:game.view,time:save.time,data:save.data,...(about?{about}:{})};
  }
  function parseBackup(raw,game,transfer=false){
    if(typeof raw!=='string'||raw.length>maxBackupBytes)throw Error('Checkpoint exceeds the 4 MB limit.');
    let parsed;
    try{parsed=JSON.parse(raw,(key,value)=>{
      if(key==='__proto__'||key==='constructor'||key==='prototype'||(typeof value==='number'&&!Number.isFinite(value)))throw Error();
      return value;
    });}catch{throw Error('Choose a valid Grand Rapids checkpoint JSON file.');}
    if(transfer&&parsed?.version===1&&['street','overhead'].includes(parsed.view)&&parsed.view!==game.view&&game.convert){
      if(!Number.isFinite(parsed.time)||!parsed.data||typeof parsed.data!=='object')throw Error('Invalid checkpoint.');
      parsed={version:1,time:parsed.time,view:game.view,data:game.convert(parsed.data)};
    }
    return validateSave(parsed,game);
  }
  let settings={...defaults};
  try {
    const value=read('settings') || {};
    if(['auto','low','high'].includes(value.quality))settings.quality=value.quality;
    if(['auto','60','30'].includes(value.frameRate))settings.frameRate=value.frameRate;
    for(const [name,choices] of Object.entries({camera:['chase','hood','bumper','first'],subtitleSize:['normal','large','largest']})){
      if(choices.includes(value[name]))settings[name]=value[name];
    }
    for(const name of ['colorRadar','toggleAim','toggleSprint','devTools'])settings[name]=value[name]===true;
    if(Number.isFinite(value.dialogue))settings.dialogue=clamp(value.dialogue,0,100);
    if(value.hudStyle==='full')settings.hudStyle='full';
    if(Number.isFinite(value.effects))settings.effects=clamp(value.effects,0,100);
    if(Number.isFinite(value.vehicleVolume))settings.vehicleVolume=clamp(value.vehicleVolume,0,150);
    if(Number.isFinite(value.sensitivity))settings.sensitivity=clamp(value.sensitivity,25,200);
    settings.invert=value.invert===true;settings.touchStick=value.touchStick!==false;settings.cameraStick=value.cameraStick!==false;
    // Steering dead zones (v16.32), set apart: the touch stick's (no drift, so small) and a controller's (worn sticks drift).
    if(Number.isFinite(value.touchDeadZone))settings.touchDeadZone=clamp(value.touchDeadZone,0,30);
    if(Number.isFinite(value.padDeadZone))settings.padDeadZone=clamp(value.padDeadZone,4,35);
  } catch {}
  let dialog=null;
  // v16.86: timers, where the page has them (a bare test context may not)
  const later=(fn,ms)=>typeof setTimeout==='function'?setTimeout(fn,ms):0,cancelLater=k=>{if(typeof clearTimeout==='function')clearTimeout(k);};
  function attach(game) {
    const key='save.1.'+game.view;
    const openButton=document.createElement('button');
    openButton.id='sessionButton';openButton.textContent='Pause';openButton.title='Pause and save (Esc)';
    game.mount.prepend(openButton);
    const style=document.createElement('style');
    style.textContent=`
    #sessionPanel{--gold:#ffbb36;--paper:#f7edda;position:fixed;top:0;left:0;inset:0;width:100%;max-width:none;height:100%;height:100dvh;max-height:none;padding:0;margin:0;border:0;border-radius:0;background:transparent;color:var(--paper);font:500 15px/1.45 "Arial",sans-serif;text-align:left;box-sizing:border-box;overflow:hidden;color-scheme:dark}
    #sessionPanel[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto}
    #sessionPanel::backdrop{background:#05050438}
    body.grPauseActive > :not(canvas):not(dialog){visibility:hidden}
    #sessionPanel *{box-sizing:border-box}
    #sessionPanel .menuTabs{display:flex;gap:clamp(15px,2.1vw,38px);align-items:flex-end;padding:clamp(18px,4vh,46px) max(4vw,env(safe-area-inset-right)) 0 max(4vw,env(safe-area-inset-left));background:#10100ff5;border-bottom:1px solid #676560;overflow-x:auto;scrollbar-width:thin}
    #sessionPanel .menuTabs button{flex:0 0 auto;min-height:44px;background:none;color:#bab6ac;border:0;border-bottom:3px solid transparent;border-radius:0;padding:0 0 9px;font:bold clamp(19px,2.55vw,37px)/1.12 "Arial Narrow","Arial",sans-serif;letter-spacing:-.045em}
    #sessionPanel .menuTabs button[aria-selected=true]{border-color:var(--gold);color:var(--gold)}
    #sessionPanel .menuArea{position:relative;overflow:hidden;background:linear-gradient(90deg,#0e0e0dfa 0%,#10100ff7 37%,#100f0c94 65%,#0c0b091b 100%);border-bottom:1px solid #68655b}
    #sessionPanel .menuPage{position:relative;width:min(51%,680px);height:100%;overflow-y:auto;overscroll-behavior:contain;scrollbar-color:#82755d #171614;padding:clamp(20px,4vh,54px) 16px 24px max(4vw,env(safe-area-inset-left));}
    #sessionPanel .menuPage h2{margin:0 0 18px;color:var(--gold);font-size:clamp(18px,2vw,27px);font-weight:800;letter-spacing:-.035em}
    #sessionPanel h3{margin:15px 0 5px;color:#f4deac;font-size:16px}#sessionPanel p{margin:7px 0}
    #sessionPanel .sub{color:#c5c0b5;font-size:13px;margin:7px 0 14px}
    #sessionPanel button,#sessionPanel select,#sessionPanel summary{font:inherit;cursor:pointer}
    #sessionPanel button,#sessionPanel select{background:#292824;color:var(--paper);border:1px solid #5c584c;border-radius:2px;min-height:36px;padding:6px 10px}
    #sessionPanel button:focus-visible,#sessionPanel summary:focus-visible,#sessionPanel input:focus-visible,#sessionPanel select:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
    #sessionPanel button:hover,#sessionPanel summary:hover{color:var(--gold)}#sessionPanel button:disabled{opacity:.45;cursor:default}
    #sessionPanel .actions{display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin:8px 0}
    #sessionPanel label{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:10px 0;border-bottom:1px solid #514e4280;font-weight:600}
    #sessionPanel input[type=range]{width:44%;min-width:80px;accent-color:var(--gold)}#sessionPanel input[type=checkbox]{width:20px;height:20px;accent-color:var(--gold)}
    #sessionPanel #controllerDirect{color:var(--gold)}
    #sessionPanel select{max-width:65%}#sessionPanel details{margin:12px 0}#sessionPanel summary{padding:8px 0;color:#e4dbca}
    #sessionPanel .menuFoot{display:flex;align-items:center;justify-content:space-between;gap:15px;background:#10100ff5;padding:8px max(4vw,env(safe-area-inset-right)) max(9px,env(safe-area-inset-bottom)) max(4vw,env(safe-area-inset-left))}
    #sessionPanel #pauseTitle{margin:0;color:var(--gold);font:bold 12px/1.3 Arial,sans-serif;text-transform:uppercase;letter-spacing:.14em}
    #sessionPanel .menuFoot output{margin-right:auto;color:#f8d791;font-size:13px}
    #sessionPanel .menuFoot button{white-space:nowrap;min-height:38px}
    #sessionPanel .menuFoot kbd{font-size:10px;color:#cbc3b1;margin-left:10px;border:1px solid #817c70;border-radius:2px;padding:2px 3px}
    #sessionPanel [hidden]{display:none!important}
    body:not(.gr-dev-tools) .gr-dev-only{display:none!important}
    #sessionPanel #pauseHome{padding-bottom:6px;border-bottom:1px solid #514e4280;margin-bottom:10px}
    #sessionPanel #pauseHome .homeRow button{min-width:110px;font-weight:700}
    #sessionPanel #currentJob{margin:2px 0 6px;color:#9fd8f5;font-weight:600}
    #sessionPanel #devToolsSetting{margin-top:18px;color:#c5c0b5;font-weight:500}
    #grContinue{position:fixed;z-index:9;left:50%;bottom:max(90px,calc(env(safe-area-inset-bottom) + 90px));transform:translateX(-50%);width:min(440px,92vw);box-sizing:border-box;padding:12px 14px;background:#141412f0;color:#f7edda;border-left:3px solid #ffbb36;box-shadow:0 4px 18px #0008;font:500 14px/1.4 Arial,sans-serif}
    #grContinue[hidden]{display:none}#grContinue strong{display:block;color:#ffbb36;font-size:15px}#grContinue p{margin:4px 0 10px}
    #grContinue .actions{display:flex;gap:8px;flex-wrap:wrap}#grContinue button{min-height:40px;padding:6px 12px;background:#292824;color:#f7edda;border:1px solid #5c584c;font:600 14px Arial,sans-serif;cursor:pointer}
    #grContinue button:first-child{background:#ffbb36;color:#16130c;border-color:#ffbb36}
    #grAutosaveNote{position:fixed;z-index:7;right:16px;top:max(64px,calc(env(safe-area-inset-top) + 64px));padding:5px 10px;background:#141412dd;color:#f8d791;font:600 12px Arial,sans-serif;border-radius:3px;pointer-events:none}
    #grAutosaveNote[hidden]{display:none}body.grPauseActive #grContinue,body.grPauseActive #grAutosaveNote{display:none}
    #sessionPanel .pauseMap{position:absolute;top:8%;right:4%;width:42%;height:84%;object-fit:contain;background:#242320;box-shadow:0 0 0 1px #b8a88260;pointer-events:none}
    @media (max-width:760px){#sessionPanel .menuTabs{gap:18px;padding:15px 16px 0;scrollbar-width:none}#sessionPanel .menuTabs button{font-size:20px}#sessionPanel .menuArea{background:linear-gradient(90deg,#10100ff7,#10100fc9)}#sessionPanel .menuPage{width:100%;padding:16px max(17px,env(safe-area-inset-right)) 20px max(17px,env(safe-area-inset-left))}#sessionPanel .pauseMap{display:none}#sessionPanel .menuPage[data-page=map]:after{content:"";display:block;margin-top:18px;background:#201f1b url("city3/mapfull.png") center/contain no-repeat;width:100%;height:clamp(150px,30dvh,280px)}#sessionPanel .menuFoot{padding-inline:16px}#sessionPanel #freeRoamActivities select{max-width:100%}}
    @media (max-width:520px) and (orientation:portrait){#sessionPanel .menuTabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:2px 5px;padding:8px 12px 0}#sessionPanel .menuTabs button{font-size:17px;min-height:39px;padding-bottom:4px}}
    @media (max-height:490px){#sessionPanel .menuTabs{padding-top:4px}#sessionPanel .menuTabs button{min-height:37px;font-size:19px;padding-bottom:5px}#sessionPanel .menuPage{padding-top:12px}#sessionPanel .menuFoot{padding-block:4px}}
    `;
    document.head.append(style);
    dialog=document.createElement('dialog');dialog.id='sessionPanel';dialog.setAttribute('aria-labelledby','pauseTitle');
    const tabs=['Map','Stats','Controls','Audio','Display','Graphics','Game'];
    const panes={
      map:'',
      stats:'<p id="sessionStats"></p>',
      controls:'<label>Use external controller <input name="externalController" type="checkbox"></label><p class="sub" id="controllerStatus" role="status"></p><a id="controllerDirect" target="_blank" rel="noopener" hidden>Open game directly</a><label hidden>Controller <select name="controllerDevice"></select></label><label>Controller stick dead zone <input name="padDeadZone" type="range" min="4" max="35" step="1"></label><label>Look sensitivity <input name="sensitivity" type="range" min="25" max="200" step="5"></label><label>Invert vertical look <input name="invert" type="checkbox"></label><label data-street-setting>Toggle aim <input name="toggleAim" type="checkbox"></label><label data-street-setting>Toggle sprint <input name="toggleSprint" type="checkbox"></label><label data-street-setting>Thumbstick movement and free camera <input name="touchStick" type="checkbox"></label><label data-street-setting>Touch steering dead zone <input name="touchDeadZone" type="range" min="0" max="30" step="1"></label><label data-street-setting>Camera stick (second joystick, right thumb) <input name="cameraStick" type="checkbox"></label><div id="bindingRows"></div>',
      audio:'<label>Music volume <input name="music" type="range" min="0" max="100"></label><label>Effects volume <input name="effects" type="range" min="0" max="100"></label><label data-street-setting>Dialogue volume <input name="dialogue" type="range" min="0" max="100"></label><label>Vehicle volume <input name="vehicleVolume" type="range" min="0" max="150"></label>',
      display:'<label>HUD layout <select name="hudStyle"><option value="compact">Compact</option><option value="full">Full</option></select></label><label data-street-setting>Driving camera <select name="camera"><option value="chase">Chase</option><option value="hood">Hood</option><option value="bumper">Bumper</option><option value="first">Driver seat</option></select></label><label data-street-setting>Subtitle size <select name="subtitleSize"><option value="normal">Standard</option><option value="large">Large</option><option value="largest">Extra large</option></select></label><label data-street-setting>High-contrast radar <input name="colorRadar" type="checkbox"></label><div id="citySettings"></div>',
      graphics:'<label>Graphics quality <select name="quality"><option value="auto">Automatic</option><option value="high">High</option><option value="low">Low</option></select></label><label data-street-setting>Frame rate <select name="frameRate"><option value="auto">Automatic (30 on phones)</option><option value="60">60</option><option value="30">30, easier on the battery</option></select></label>',
      // v16.86: the first page a player sees: Resume, Map, the current job, and saving (two slots: yours and the autosave)
      game:`<div id="pauseHome"><div class="actions homeRow"><button data-act="title" style="order:5">Main menu</button><button data-act="resume">Resume</button><button data-act="toMap">Map</button><button data-act="openMap" hidden>Full map <kbd>M</kbd></button></div>
        <div id="currentJobBox"><h3>Current job</h3><p id="currentJob" role="status"></p></div>
        <div class="actions saveRow"><button data-act="save">Save game</button><button data-act="load">Load game</button><button data-act="loadAuto">Load autosave</button></div>
        <p class="sub" id="saveSlots"></p><p class="sub" id="sessionVersion"></p></div>
        <details id="checkpointFiles"><summary>Backup files</summary><p class="sub">Export your current position or import a checkpoint from this view.</p>
        <div class="actions"><button data-act="export">Export checkpoint</button><button data-act="import">Choose file</button></div>
        <label>Convert checkpoints from the other view <input type="checkbox" id="convertCheckpoint"></label><input type="file" accept=".json,application/json" hidden><div class="actions" id="applyCheckpoint" hidden><button data-act="apply">Use imported save</button><button data-act="cancelImport">Cancel import</button></div></details><div id="activityRows"></div>
        <label id="devToolsSetting">Show developer tools <input name="devTools" type="checkbox"></label>`
    };
    dialog.innerHTML=`<nav class="menuTabs" role="tablist" aria-label="Pause menu">${tabs.map(title=>{
      const id=title.toLowerCase();return '<button role="tab" id="menu-tab-'+id+'" data-tab="'+id+'" aria-controls="menu-page-'+id+'">'+title+'</button>';
    }).join('')}</nav><div class="menuArea"><img class="pauseMap" ${game.view==='street'?'data-map-src':'src'}="city3/mapfull.png" alt="Grand Rapids city map" hidden>${tabs.map(title=>{
      const id=title.toLowerCase();return '<section class="menuPage" id="menu-page-'+id+'" data-page="'+id+'" role="tabpanel" aria-labelledby="menu-tab-'+id+'" hidden><h2>'+({map:'City map',stats:'Travel stats',controls:'Player controls',audio:'Sound & radio',display:'World & camera',graphics:'Rendering',game:'Free roam'})[id]+'</h2>'+panes[id]+'<div data-menu-tools="'+id+'"></div></section>';
    }).join('')}</div><footer class="menuFoot"><h2 id="pauseTitle">Paused</h2><output role="status"></output><button data-act="back" aria-label="Resume">Resume <kbd>Esc</kbd></button></footer>`;
    document.body.append(dialog);
    const get=s=>dialog.querySelector(s), msg=get('output'), load=get('[data-act=load]'), loadAuto=get('[data-act=loadAuto]');
    const autoKey='auto.1.'+game.view; // v16.86: the autosave has its own slot; "Save game" never touches it
    get('#sessionVersion').textContent=(game.view==='street'?'Street view':'Overhead view')+' · Your save and an autosave, in this browser';
    const skyClock=document.createElement('label'),cycle=document.createElement('input');
    skyClock.textContent='Advance city clock';cycle.type='checkbox';skyClock.append(cycle);
    const hourLabel=document.createElement('label'),hour=document.createElement('select');
    hourLabel.textContent='Time and weather';for(const [value,text] of Object.entries({sunset:'Sunset',noon:'Noon',night:'Night',winter:'Winter'}))hour.add(new Option(text,value));
    hourLabel.append(hour);get('#citySettings').append(skyClock,hourLabel);
    cycle.onchange=()=>{game.daylight.live=cycle.checked;};hour.onchange=()=>{
      if(game.view==='street')document.querySelector('[data-mode="'+hour.value+'"]')?.click();else game.daylight.select(hour.value);
    };
    for(const el of dialog.querySelectorAll('[data-street-setting]'))el.hidden=game.view!=='street';
    for(const name of ['sensitivity','invert'])get('[name='+name+']').parentElement.hidden=game.view!=='street';
    let selectedTab='game';
    function selectTab(id,focus=false){
      if(!Object.hasOwn(panes,id))return;
      selectedTab=id;
      for(const title of tabs){
        const key=title.toLowerCase(),selected=key===id,tab=get('#menu-tab-'+key);
        tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;
        get('#menu-page-'+key).hidden=!selected;
      }
      get('.pauseMap').hidden=id!=='map';if(dialog.open&&id==='map')globalThis.GRCityRoute?.shown();
      if(focus){const tab=get('#menu-tab-'+id);tab.focus({preventScroll:true});tab.scrollIntoView?.({block:'nearest',inline:'nearest'});}
      if(dialog.open&&id==='map')globalThis.GRTopoMenu?.shown(); // v16.84: first view on Polvo, then the player's own
    }
    for(const title of tabs){
      const id=title.toLowerCase();get('#menu-tab-'+id).onclick=()=>selectTab(id,true);
    }
    function applyHUD(){
      const compact=settings.hudStyle==='compact';
      document.body.classList?.toggle?.('gr-hud-compact',compact);
      document.body.classList?.toggle?.('gr-hud-full',!compact);
    }
    function reflect() {
      applyHUD();
      for(const [name,v] of Object.entries(settings)){
        const field=get('[name='+name+']');if(field.type==='checkbox')field.checked=v;else field.value=v;
      }
      get('[name=music]').value=game.music.value;
      document.body.dataset.subtitleSize=settings.subtitleSize;
      document.body.classList?.toggle?.('gr-radar-contrast',settings.colorRadar);
      document.body.classList?.toggle?.('gr-dev-tools',settings.devTools);
      game.settings(settings);cycle.checked=game.daylight.live;hour.value=game.daylight.selected;
    }
    function slot(which=key){
      const save=read(which);
      if(!save)return null;
      return validateSave(save,game);
    }
    // v16.86: both slots, described: where, how and when ("Union hall · On foot · $250 · Dec 6, 10:42 PM")
    function quietSlot(which){try{return slot(which);}catch{return null;}}
    const when=t=>new Date(t).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
    const describe=s=>(s.about?s.about+' · ':'')+when(s.time);
    function showSlots(){
      const mine=quietSlot(key),auto=quietSlot(autoKey);
      load.disabled=!mine;loadAuto.disabled=!auto;
      get('#saveSlots').textContent=[mine?'Your save: '+describe(mine):'No save yet.',auto?'Autosave: '+describe(auto):'No autosave yet.'].join(' · ');
      return {mine,auto};
    }
    function showJob(){
      const job=game.currentJob?.()||null;
      get('#currentJobBox').hidden=job===null;if(job!==null)get('#currentJob').textContent=job;
    }
    const filePicker=get('input[type=file]'),applyRow=get('#applyCheckpoint');
    let pendingSave=null,selection=0;
    function clearImport(){pendingSave=null;selection++;applyRow.hidden=true;filePicker.value='';}
    function capture(){
      const data=game.snapshot();
      if(!game.valid(data))throw Error('Wait for a stable position before saving.');
      let about=null;try{about=game.describe?.()||null;}catch{}
      return {version:1,view:game.view,time:Date.now(),data,...(about?{about:String(about).slice(0,140)}:{})};
    }
    function writeSlot(save){localStorage.setItem(prefix+key,JSON.stringify(save));load.disabled=false;showSlots();}
    // v16.86: the autosave. The game asks for one after a payout or when Polvo comes home; if he can't be saved this
    // moment (mid-vault, loading), it tries again each second for a while. At most one every 15 s.
    let autoAt=-Infinity,autoRetry=0,autoTimer=0;
    const note=document.createElement('div');note.id='grAutosaveNote';note.hidden=true;note.setAttribute('role','status');document.body.append(note);
    function autosave(reason='auto',force=false){
      if(!force&&performance.now()-autoAt<15000)return false;
      try{
        const save=capture();localStorage.setItem(prefix+autoKey,JSON.stringify(save));autoAt=performance.now();autoRetry=0;
        showSlots();note.textContent='Autosaved'+(save.about?' · '+save.about.split(' · ')[0]:'');note.hidden=false;
        cancelLater(autoTimer);autoTimer=later(()=>{note.hidden=true;},2600);return true;
      }catch{
        if(!force&&autoRetry++<20)later(()=>autosave(reason),1000);else autoRetry=0;
        return false;
      }
    }
    attach.autosave=autosave;
    // v16.87: reload into a slot ('auto' or your save), e.g. after the graphics context is lost
    attach.reloadInto=which=>resumeFrom(which==='auto'?autoKey:key);
    function saveError(err){msg.textContent=err.name==='QuotaExceededError'?'Browser storage is full. Your previous save was kept.':err.message;}
    get('[data-act=export]').onclick=()=>{
      try{
        const save=capture(),blob=new Blob([JSON.stringify(save)],{type:'application/json'});
        if(blob.size>maxBackupBytes)throw Error('Checkpoint exceeds the 4 MB limit.');
        const link=document.createElement('a'),url=URL.createObjectURL(blob);
        link.href=url;link.download='Grand-Rapids-'+game.view+'-'+new Date(save.time).toISOString().slice(0,10)+'.json';
        try{document.body.append(link);link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
        msg.textContent='Checkpoint ready for download.';
      }catch(err){saveError(err);}
    };
    get('[data-act=import]').onclick=()=>{clearImport();msg.textContent='';filePicker.click();};
    filePicker.onchange=async()=>{
      const file=filePicker.files?.[0],ticket=++selection;
      if(!file)return;
      try{
        if(file.size>maxBackupBytes)throw Error('Checkpoint exceeds the 4 MB limit.');
        const save=parseBackup(await file.text(),game,get('#convertCheckpoint').checked);
        if(ticket!==selection||!dialog.open)return;
        pendingSave=save;applyRow.hidden=false;
        msg.textContent='Checkpoint from '+new Date(save.time).toLocaleString()+'. Use imported save to replace this view’s saved slot.';
      }catch(err){if(ticket===selection){clearImport();saveError(err);}}
    };
    get('[data-act=cancelImport]').onclick=()=>{clearImport();msg.textContent='Import canceled.';};
    get('[data-act=apply]').onclick=()=>{
      if(!pendingSave)return;
      try{writeSlot(pendingSave);clearImport();msg.textContent='Checkpoint imported. Choose Load game to play it.';}catch(err){saveError(err);}
    };
    function open() {
      if(dialog.open||!game.ready())return;
      msg.textContent='';
      try{const saved=slot();load.disabled=!saved;if(saved)msg.textContent='Saved '+new Date(saved.time).toLocaleString();}
      catch(err){load.disabled=true;msg.textContent=err.message;}
      showSlots();showJob();hideContinue();
      if(game.view==='street')globalThis.GRHeist?.refresh();
      get('#sessionStats').textContent=game.summary();game.reviewRefresh?.();refreshActivities();reflect();game.pause(true);dialog.showModal();document.body.classList?.add('grPauseActive');selectTab(selectedTab,true);
    }
    function close(){dialog.close();}
    dialog.addEventListener('close',()=>{document.body.classList?.remove('grPauseActive');clearImport();game.pause(!!game.photoActive?.());openButton.focus({preventScroll:true});});
    dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    openButton.onclick=open;
    get('[data-act=back]').onclick=close;
    get('[data-act=save]').onclick=()=>{
      try{
        writeSlot(capture());clearImport();msg.textContent='Game saved.';
      }catch(err){saveError(err);}
    };
    // Loading starts with a clean city, so an already moved parked car cannot linger at its old location.
    // The resume flag says which slot: '1' your save, 'auto' the autosave.
    function resumeFrom(which){
      const save=slot(which===autoKey?autoKey:key);if(!save)throw Error('This slot is empty.');
      sessionStorage.setItem(prefix+'resume.'+game.view,which===autoKey?'auto':'1');location.reload();
    }
    load.onclick=()=>{try{resumeFrom(key);}catch(err){msg.textContent=err.message;}};
    loadAuto.onclick=()=>{try{resumeFrom(autoKey);}catch(err){msg.textContent=err.message;}};
    get('[data-act=resume]').onclick=close;
    get('[data-act=toMap]').onclick=()=>selectTab('map',true);
    // v16.93: Full map on the first page: the full-screen map, as M opens it (the street view's; the overhead view has
    // none). The Map page's own button (scripts/menu_tools_page.js) opens the same map. It opens once the menu has
    // closed: a browser fires the dialog's close event later, and that handler's focus would otherwise move focus from
    // the map's close button back to the menu button.
    let mapAfterClose=false;
    dialog.addEventListener('close',()=>{if(mapAfterClose){mapAfterClose=false;game.openMap();}});
    for(const b of dialog.querySelectorAll('[data-act=openMap]')){
      if(typeof game.openMap!=='function')continue;
      b.hidden=false;b.onclick=()=>{mapAfterClose=true;close();};
    }
    // v16.86: Continue at launch. When there's a save and this load isn't already resuming one, a card offers the
    // newer of the two slots, described ("Union hall · On foot · $250"), or a fresh start from here.
    const card=document.createElement('section');card.id='grContinue';card.hidden=true;card.setAttribute('aria-label','Continue');
    card.innerHTML='<strong>Continue</strong><p></p><div class="actions"><button type="button" data-continue="yes">Continue</button><button type="button" data-continue="no">Start fresh</button></div>';
    document.body.append(card);
    let cardSlot=null,cardTimer=0;
    function hideContinue(){card.hidden=true;cancelLater(cardTimer);}
    function offerContinue(){
      const {mine,auto}=showSlots(),pick=mine&&auto?(auto.time>mine.time?[autoKey,auto]:[key,mine]):mine?[key,mine]:auto?[autoKey,auto]:null;
      if(!pick)return false;
      cardSlot=pick[0];card.querySelector('p').textContent=describe(pick[1])+(pick[0]===autoKey?' (autosave)':'');
      card.hidden=false;cardTimer=later(hideContinue,45000);return true;
    }
    card.querySelector('[data-continue=yes]').onclick=()=>{try{resumeFrom(cardSlot);}catch(err){hideContinue();}};
    card.querySelector('[data-continue=no]').onclick=hideContinue;
    addEventListener('keydown',e=>{if(!card.hidden&&e.code==='Enter'&&!dialog.open&&!e.target.closest?.('input,select,textarea,button')){e.preventDefault();card.querySelector('[data-continue=yes]').click();}});
    attach.offerContinue=offerContinue;
    dialog.addEventListener('input',e=>{
      const field=e.target;if(field.name!=='music'&&!Object.hasOwn(settings,field.name))return;
      if(field.name==='music'){game.music.value=field.value;game.music.dispatchEvent(new Event('input'));return;}
      settings[field.name]=field.type==='checkbox'?field.checked:['quality','frameRate','hudStyle','camera','subtitleSize'].includes(field.name)?field.value:Number(field.value);
      if(field.name==='hudStyle')applyHUD();
      if(field.name==='subtitleSize')document.body.dataset.subtitleSize=settings.subtitleSize;
      if(field.name==='colorRadar')document.body.classList?.toggle?.('gr-radar-contrast',settings.colorRadar);
      if(field.name==='devTools')document.body.classList?.toggle?.('gr-dev-tools',settings.devTools);
      game.settings(settings);
      // v50: the street game shares this record; keep what it saved that this page has no control for (voice style, rumble)
      let kept={};try{kept=read('settings')||{};}catch{}
      try{localStorage.setItem(prefix+'settings',JSON.stringify({...kept,...settings}));}catch{msg.textContent='Settings apply until this tab closes.';}
    });
    addEventListener('keydown',e=>{
      if(e.code==='Escape'&&(dialog.open||game.escape())){
        e.preventDefault();e.stopImmediatePropagation();if(!e.repeat){if(dialog.open)close();else open();}return;
      }
      if(dialog.open){
        if(e.target.closest?.('[role=tab]')&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
          const i=tabs.findIndex(title=>title.toLowerCase()===selectedTab);
          const j=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;
          e.preventDefault();selectTab(tabs[j].toLowerCase(),true);
        }
        e.stopImmediatePropagation();
      }
    },true);
    addEventListener('keyup',e=>{if(dialog.open)e.stopImmediatePropagation();},true);
    const refreshActivities=GRActivities.install(dialog,game);
    GRBindings.install(dialog,game);
    globalThis.GRMenuTools?.attach({dialog,game,close,selectTab});
    if(game.view==='street'){
      globalThis.GRPhoneUI?.install({dialog,game,close});
      globalThis.GRHeist?.install(dialog,close);
    }
    if(game.view==='street')globalThis.GRInputTrace?.install(game,dialog,close);
    if(game.view==='street'&&game.review)game.review({dialog,close,save:()=>writeSlot(capture())});
    selectTab(selectedTab);
    reflect();showSlots();
    let resuming=false;
    try {
      const flag=sessionStorage.getItem(prefix+'resume.'+game.view);
      if(flag==='1'||flag==='auto'){
        resuming=true;sessionStorage.removeItem(prefix+'resume.'+game.view);
        const save=slot(flag==='auto'?autoKey:key);if(save)game.restore(save.data);
      }
    }catch(err){open();msg.textContent='Load failed. '+err.message;}
    // Continue at launch: once the city is ready, if this load isn't already a resume.
    if(!resuming&&typeof setInterval==='function'){const wait=setInterval(()=>{if(!game.ready())return;clearInterval(wait);if(!dialog.open)offerContinue();},500);}
  }
  function pose(p){return {x:p.x,y:p.y||0,z:p.z,h:p.h};}
  function validPose(p){return p&&['x','y','z','h'].every(k=>Number.isFinite(p[k])&&Math.abs(p[k])<100000);}
  function distanceLabel(m){return (m/1609.344).toFixed(2)+' mi';}
  return {attach, settings, pose, validPose, distanceLabel, parseBackup, get paused(){return !!dialog?.open;},
    autosave:(reason,force)=>attach.autosave?.(reason,force)??false, offerContinue:()=>attach.offerContinue?.()??false,
    reloadInto:which=>attach.reloadInto?.(which)};
})();
