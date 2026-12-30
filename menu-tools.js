// Move the existing controls, with their original event handlers and state, into Pause.
window.GRMenuTools=(()=>{
  let mounted=null;
  const byId=id=>document.getElementById(id);
  function move(parent,node){
    if(!node||!parent)return;
    node.remove();parent.append(node);
  }
  function afterClose(action){
    const {dialog,close}=mounted;
    if(!dialog.open){action();return;}
    dialog.addEventListener('close',action,{once:true});close();
  }
  // Location/camera actions should run after gameplay resumes, including focus
  // restoration and the original select listeners' input and camera cleanup.
  function resumeFor(node,type){
    node.addEventListener(type,event=>{
      if(!mounted.dialog.open)return;
      event.preventDefault();event.stopImmediatePropagation();
      afterClose(()=>type==='click'?node.click():node.dispatchEvent(new Event(type,{bubbles:true})));
    },true);
  }
  function button(tab,id,label,resume){
    const el=byId(id);if(!el)return;
    if(label)el.textContent=label;
    if(resume)resumeFor(el,'click');
    move(mounted.tabs[tab],el);
  }
  function developer(panel){
    if(!mounted||!panel||!byId('devBtns')||mounted.devSection)return;
    const section=document.createElement('div');section.className='gr-dev-menu-actions';
    mounted.tabs.display.append(section);mounted.devSection=section;
    move(section,byId('devHelp'));
    const actions=byId('devBtns');
    for(const id of ['devTop','devDrop','devExit']){
      const el=byId(id);if(el){if(id==='devExit')el.textContent='Exit developer camera';resumeFor(el,'click');}
    }
    move(section,actions);
  }
  function attach({dialog,game,close}){
    if(mounted?.dialog===dialog)return;
    const tabs={};
    for(const tab of ['map','controls','audio','display','graphics','game']){
      tabs[tab]=dialog.querySelector('[data-menu-tools="'+tab+'"]');
      if(!tabs[tab])return;
    }
    mounted={dialog,tabs,close,devSection:null};
    const street=game.view==='street',name=street?'startSel':'places',selector=byId(name);
    if(selector){
      const label=document.createElement('label');label.textContent='Travel to a location';
      label.setAttribute('for',name);selector.setAttribute('aria-label','Travel to a location');
      tabs.map.append(label);move(label,selector);resumeFor(selector,'change');
      if(street)document.querySelector('#modes label[for="startSel"]')?.remove();
    }
    if(street){
      // v16.93: named as on the menu's first page (Full map), with its key
      const open=document.createElement('button'),key=document.createElement('kbd');open.type='button';open.textContent='Open the full map ';
      key.textContent='M';open.append(key);open.setAttribute('data-map','full');
      open.addEventListener('click',()=>afterClose(()=>byId('radarWrap')?.click()));
      tabs.map.append(open);
      button('game','resetBtn','Reset to current start',true);
      button('display','camBtn','Overview camera',true);
      button('display','devBtn','Developer camera',true);byId('devBtn')?.classList.add('gr-dev-only'); // v16.86
      button('graphics','resBtn','Retro pixels',false);
      const modes=byId('modes');modes?.setAttribute('aria-label','Player actions and pause');
      for(const el of document.querySelectorAll('#modes [data-mode]')){el.hidden=true;el.classList.add('gr-menu-source');}
    }
    const reference=byId(street?'help':'hintText');
    if(reference){reference.className='gr-control-reference';move(tabs.controls,reference);}
    const radio=byId('radioPanel');
    if(radio){
      radio.hidden=true;
      const trigger=byId('radioButton');if(trigger){trigger.hidden=true;trigger.classList.add('gr-menu-source');}
      const station=byId('stationSelect');
      if(station)move(tabs.audio,station.closest('label')||station);
      move(tabs.audio,byId('songTitle'));
      const transport=byId('musicToggle')?.parentElement;
      if(transport){transport.classList.add('gr-radio-transport');move(tabs.audio,transport);}
    }
    button('audio','sndBtn',null,false);
    const sound=byId('sndBtn');if(sound)sound.setAttribute('aria-label','Master sound');
    developer(byId('devHud'));
    const style=document.createElement('style');
    style.textContent=`
      #modes .gr-menu-source,.tools .gr-menu-source{display:none!important}
      #sessionPanel #help,#sessionPanel #hintText,#sessionPanel #devHelp{display:block!important;position:static;inset:auto;
        transform:none;max-width:none;max-height:none;white-space:normal;opacity:1;pointer-events:auto;
        margin:.6rem 0;padding:0;background:none;color:inherit;border:0;box-shadow:none;text-shadow:none;
        font:inherit;font-size:.89em;line-height:1.5}
      #sessionPanel .gr-radio-transport,#sessionPanel #devBtns{display:flex;flex-wrap:wrap;gap:.45rem}
      #sessionPanel #songTitle{font-size:.9em;margin:.35rem 0}
      body:not(.devcam) #sessionPanel .gr-dev-menu-actions{display:none}
      #sessionPanel [data-menu-tools] select{max-width:100%;min-width:0}
      body.gr-menu-street #tag{font-size:0}
      body.gr-menu-street #tag>small,body.gr-menu-overhead>header>h1,body.gr-menu-overhead>header>p{display:none}
      body.gr-menu-overhead>header{padding:.35rem .65rem}
    `;
    document.head.append(style);document.body.classList.add(street?'gr-menu-street':'gr-menu-overhead');
    window.GRTopoMenu?.attach(dialog);
  }
  return {attach,developer};
})();

// The transparent contour layer uses the same north-up pixel grid as mapfull.png.
window.GRTopoMenu=(()=>{
  // v16.84: the first time the map page is shown it opens one level closer (2×), centred on Polvo, or on Sheridan when
  // he's outside the mapped area or there's no street (the overhead view). Afterwards it reopens where the player left
  // it: the same zoom and the same centre, even after the page was hidden.
  const SHERIDAN={x:-540.01,z:2686.86};
  let showMap=()=>{};
  function shown(){showMap();}
  function attach(dialog){
    const base=dialog.querySelector('img.pauseMap'),panel=dialog.querySelector('#menu-page-map');
    if(!base||!panel)return;
    const area=base.parentElement;
    const make=(tag,cls)=>{const e=document.createElement(tag);if(cls)e.className=cls;return e;};
    const viewport=make('div','pauseMap grMapViewport'),layers=make('div','grMapLayers');
    viewport.hidden=base.hidden;viewport.tabIndex=0;
    viewport.setAttribute('role','region');viewport.setAttribute('aria-label','City map. Zoom in to pan with touch or arrow keys.');
    area.insertBefore(viewport,base);
    base.remove();base.className='grMapBase';base.hidden=false;base.draggable=false;
    const contours=make('img','grMapContours');contours.alt='';contours.draggable=false;contours.hidden=true;
    layers.append(base,contours);viewport.append(layers);

    const controls=make('div','grMapControls'),label=make('label'),select=make('select');
    label.textContent='Map layer';select.setAttribute('aria-label','Map layer');
    select.add(new Option('Street map','street'));select.add(new Option('Topographic map','topo'));
    label.append(select);controls.append(label);
    const legend=make('p','grMapLegend');legend.hidden=true;
    legend.textContent='Contours every 10 ft. Bold lines mark index contours. Elevations in feet, NAVD 88. USGS, Grand Rapids West (2019).';
    controls.append(legend);
    const zoom=make('div','grMapZoom'),less=make('button'),more=make('button'),level=make('output');
    less.type=more.type='button';less.textContent='−';more.textContent='+';
    less.setAttribute('aria-label','Zoom out');more.setAttribute('aria-label','Zoom in');
    level.setAttribute('aria-label','Map zoom');level.setAttribute('aria-live','polite');
    zoom.append(less,level,more);controls.append(zoom);
    panel.insertBefore(controls,panel.querySelector('[data-menu-tools="map"]'));

    function choose(){
      const topo=select.value==='topo';legend.hidden=!topo;contours.hidden=!topo;
      if(topo&&!contours.getAttribute('src'))contours.setAttribute('src','usgs-contours.png');
      viewport.setAttribute('aria-label',(topo?'Topographic map':'Street map')+'. Zoom in to pan with touch or arrow keys.');
    }
    select.onchange=choose;
    contours.addEventListener('error',()=>{
      contours.hidden=true;legend.hidden=false;
      legend.textContent='Contours could not load. The street map is available.';
      select.value='street';select.options[1].disabled=true;
      viewport.setAttribute('aria-label','Street map.');
    });
    const core=GRCoreMap.menu(viewport,layers,base,contours,controls);
    const levels=[1,2,4,8];let index=0;
    function zoomTo(i){
      const factor=levels[i]/levels[index],x=(viewport.scrollLeft+viewport.clientWidth/2)*factor,y=(viewport.scrollTop+viewport.clientHeight/2)*factor;
      index=i;layers.style.width=layers.style.height=(levels[i]*100)+'%';level.textContent=levels[i]+'×';
      less.disabled=i===0;more.disabled=i===levels.length-1;core.zoom(levels[i]);
      viewport.scrollLeft=x-viewport.clientWidth/2;viewport.scrollTop=y-viewport.clientHeight/2;
    }
    less.onclick=()=>{zoomTo(Math.max(0,index-1));remember();};more.onclick=()=>{zoomTo(Math.min(levels.length-1,index+1));remember();};
    zoomTo(0);
    // The player's view: zoom index and the map point at the centre, as fractions of the zoom layer.
    let view=null;
    const size=()=>[viewport.clientWidth||0,viewport.clientHeight||0];
    function remember(){
      const [vw,vh]=size();if(!vw||!vh||viewport.hidden)return;
      const k=levels[index];view={index,fx:(viewport.scrollLeft+vw/2)/(k*vw),fy:(viewport.scrollTop+vh/2)/(k*vh)};
    }
    function centre(px,py){const [vw,vh]=size();viewport.scrollLeft=Math.max(0,px-vw/2);viewport.scrollTop=Math.max(0,py-vh/2);}
    viewport.addEventListener('scroll',remember,{passive:true});
    // v16.93: "You are here" on the map (GRMapHere, scripts/street/map_page.js), and a button that brings him back into
    // view; the overhead view has no Polvo to find, so it has neither
    const findMe=make('button');findMe.type='button';findMe.className='grMapFindMe';findMe.textContent='Find me';findMe.hidden=true;
    findMe.setAttribute('aria-label','Centre the map on Polvo');zoom.append(findMe);
    findMe.onclick=()=>{const f=globalThis.GRMapFocus?.(),core=window.GRCoreMap,[vw,vh]=size();
      if(!f||!core?.menuPoint||!core.inside(f.x,f.z)||!vw||!vh)return;centre(...core.menuPoint(f.x,f.z,vw,vh,levels[index]));remember();};
    showMap=()=>{
      const [vw,vh]=size();if(!vw||!vh||viewport.hidden)return;
      const here=globalThis.GRMapHere?.place(viewport,layers);findMe.hidden=!here||here.hidden; // off the map: nothing to find
      if(view){zoomTo(view.index);const k=levels[index];centre(view.fx*k*vw,view.fy*k*vh);remember();return;}
      const core=window.GRCoreMap,f=globalThis.GRMapFocus?.();
      const at=f&&Number.isFinite(f.x)&&Number.isFinite(f.z)&&core?.inside(f.x,f.z)?f:SHERIDAN;
      zoomTo(1);
      if(core?.menuPoint)centre(...core.menuPoint(at.x,at.z,vw,vh,levels[index]));
      remember();
    };
    const narrow=matchMedia('(max-width:760px)');
    function placeMap(){
      const parent=narrow.matches?panel:area;
      if(viewport.parentElement!==parent){viewport.remove();parent.append(viewport);}
    }
    placeMap();
    if(narrow.addEventListener)narrow.addEventListener('change',placeMap);else narrow.addListener?.(placeMap);
    const style=make('style');
    style.textContent=`
      #sessionPanel .grMapViewport{overflow:auto;overscroll-behavior:contain;pointer-events:auto;touch-action:pan-x pan-y;scrollbar-width:thin}
      #sessionPanel .grMapViewport:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
      #sessionPanel .grMapLayers{position:relative}
      #sessionPanel .grMapLayers img{display:block;position:absolute;top:0;left:0;width:100%;height:100%;object-fit:contain;pointer-events:none;user-select:none}
      #sessionPanel .grMapZoom{display:flex;align-items:center;gap:10px;margin:8px 0 12px}
      #sessionPanel .grMapZoom button{min-width:44px;min-height:44px;font-size:20px;padding:2px 9px}
      #sessionPanel .grMapZoom output{min-width:2em;text-align:center;color:var(--paper)}
      #sessionPanel .grMapLegend{font-size:13px;color:#f2d39b}
      @media(max-width:760px){
        #sessionPanel .grMapViewport{display:block;position:relative;top:auto;right:auto;width:100%;height:225px;height:clamp(195px,38dvh,350px);margin:12px 0 4px}
        #sessionPanel .menuPage[data-page=map]:after{display:none}
      }`;
    document.head.append(style);
  }
  return {attach,shown};
})();
