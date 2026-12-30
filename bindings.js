// The browser owns Bluetooth/USB pairing. This adapter manages local input and its UI.
const GRController=(()=>{
  const storageKey='gr2009.externalController';
  const pedals={gas:0,brake:0,turn:0},look={x:0,y:0},move={x:0,y:0};
  const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v||0));
  // The sticks' dead zone (v16.32) is the player's, under Controls: 4 to 35%, 12% to start, apart from the touch stick's.
  const deadZone=()=>clamp((typeof GRSession!=='undefined'&&GRSession.settings?.padDeadZone)||12,4,35)/100;
  const axis=v=>{const d=deadZone();return Math.sign(v||0)*Math.max(0,(clamp(Math.abs(v),0,1)-d)/(1-d));};
  const value=b=>clamp(b?.value ?? Number(!!b?.pressed),0,1);
  function drive(input){
    if(pedals.gas)input.gas=Math.max(Number(input.gas),pedals.gas);
    if(pedals.brake)input.brake=Math.max(Number(input.brake),pedals.brake);
    if(!input.turn)input.turn=pedals.turn;
    return input;
  }
  function install(dialog,game,actions,bindings,send){
    const enabled=dialog.querySelector('[name=externalController]'),selector=dialog.querySelector('[name=controllerDevice]');
    const status=dialog.querySelector('#controllerStatus'),direct=dialog.querySelector('#controllerDirect'),body=document.body;
    direct.href=location.href;
    try{enabled.checked=localStorage.getItem(storageKey)!=='off';}catch{enabled.checked=true;}
    let using=false,focused=true,denied=false,waitNeutral=false,previous=0,lastDevice=null,listed=null,chosen='auto',lastStatus='',lastDriving=null;
    const buttons=new Set();
    let heldDuringCall=0, heldReply=0;
    function use(next){
      if(using!==next){
        using=next;body.classList.toggle('gr-pad-active',next);
        // v16.49 (item 58): a controller that takes over mid-session releases whatever touch was holding (a finger
        // on Fire or the gas), so nothing stays pressed under the hidden touch controls.
        if(next)game.controllerTook?.();
      }
    }
    function release(){
      pedals.gas=pedals.brake=pedals.turn=look.x=look.y=move.x=move.y=0;
      if(buttons.size){buttons.clear();send(buttons);}
    }
    function handoff(){
      if(using){waitNeutral=true;game.controllerLost?.();}
      use(false);release();
    }
    function deviceLabel(p){return p.id||('Controller '+(p.index+1));}
    function info(message){if(message!==lastStatus){lastStatus=message;status.textContent=message;}}
    function options(pads){
      if(listed&&listed.length===pads.length&&pads.every((p,i)=>p.index===listed[i].index&&p.id===listed[i].id&&p.mapping===listed[i].mapping))return;
      listed=pads.map(({index,id,mapping})=>({index,id,mapping}));
      selector.replaceChildren(new Option('Automatic','auto'));
      for(const p of pads)selector.add(new Option(deviceLabel(p),String(p.index)));
      if(!pads.some(p=>String(p.index)===chosen))chosen='auto';
      selector.value=chosen;selector.parentElement.hidden=pads.length<2&&!pads.some(p=>p.mapping!=='standard');
    }
    function onMenu(mask){
      const pressed=i=>!!(mask & 1<<i),tabs=Array.from(dialog.querySelectorAll('[role=tab]'));
      const current=tabs.findIndex(t=>t.getAttribute('aria-selected')==='true'),focus=document.activeElement;
      if(pressed(1)){dialog.querySelector('[data-act=back]').click();return;}
      if(current<0)return;
      const isTab=tabs.includes(focus),delta=pressed(14)?-1:pressed(15)?1:0;
      const tabStep=pressed(4)?-1:pressed(5)?1:isTab?delta:0;
      if(tabStep){tabs[(current+tabs.length+tabStep)%tabs.length].click();return;}
      if(pressed(12)||pressed(13)){
        const section=dialog.querySelector('#menu-page-'+tabs[current].dataset.tab);
        const fields=[tabs[current],...Array.from(section.querySelectorAll('button, input, select, summary')).filter(el=>!el.disabled&&el.getClientRects().length),dialog.querySelector('[data-act=back]')];
        const i=fields.indexOf(focus);
        fields[(i+fields.length+(pressed(12)?-1:1))%fields.length].focus();return;
      }
      if(delta&&focus?.tagName==='SELECT'&&focus.options.length){
        focus.selectedIndex=clamp(focus.selectedIndex+delta,0,focus.options.length-1);
        for(const type of ['input','change'])focus.dispatchEvent(new Event(type,{bubbles:true}));
      }else if(delta&&focus?.type==='range'){
        if(delta>0)focus.stepUp();else focus.stepDown();
        focus.dispatchEvent(new Event('input',{bubbles:true}));
      }else if(pressed(0)&&focus&&dialog.contains(focus)&&focus.tagName!=='SELECT')focus.click();
    }
    function update(){
      const driving=!!game.driving?.();
      if(driving!==lastDriving){
        if(lastDriving!==null&&using){release();waitNeutral=true;}
        lastDriving=driving;body.classList.toggle('gr-driving',driving);body.classList.toggle('gr-onfoot',!driving);
      }
      if(!enabled.checked){
        if(!direct.hidden)direct.hidden=true;
        handoff();previous=0;info('External controller is off.');selector.parentElement.hidden=true;listed=null;return;
      }
      const trace=game.view==='street' && globalThis.GRInputTrace, replaying=trace?.state==='play';
      let pads=[],accessible=replaying||(!denied&&typeof navigator.getGamepads==='function');
      if(accessible)try{
        const hardware=replaying?[]:navigator.getGamepads();
        pads=Array.from(trace?trace.inputPads(hardware):hardware).filter(p=>p&&p.connected!==false);
      }catch{denied=true;accessible=false;}
      if(direct.hidden!==accessible)direct.hidden=accessible;
      options(pads);
      const gp=replaying?pads[0]:chosen==='auto'?pads.find(p=>p.mapping==='standard'):pads.find(p=>String(p.index)===chosen);
      if(trace&&!replaying)trace.samplePad(gp);
      const id=gp?gp.index+'/'+gp.id:null;
      if(id!==lastDevice){handoff();waitNeutral=lastDevice!==null;previous=0;lastDevice=id;}
      if(!accessible||!gp){
        handoff();previous=0;
        info(!accessible?'Controller access is unavailable in this view.':pads.length?'Choose the connected device to try its button layout.':'Pair a Bluetooth controller or plug one in by USB, then press a button.');
        return;
      }
      info('Connected · '+deviceLabel(gp)+(gp.mapping==='standard'?'':' · Custom button layout'));
      let mask=0;
      for(let i=0;i<Math.min(16,gp.buttons.length);i++)if(gp.buttons[i]?.pressed)mask|=1<<i;
      const edge=mask&~previous;previous=mask;
      const [x,y,rx,ry]=gp.axes;
      const lt=value(gp.buttons[6]),rt=value(gp.buttons[7]);
      const active=!!mask||[x,y,rx,ry].some(a=>Math.abs(a)>.25)||lt>.12||rt>.12;
      if(!focused||document.hidden){handoff();waitNeutral=true;return;}
      if(waitNeutral){if(!active)waitNeutral=false;return;}
      if(active)use(true);
      if(!using)return;
      if(edge&(1<<9)){
        release();
        if(dialog.open)dialog.querySelector('[data-act=back]').click();
        else if(game.escape())document.getElementById('sessionButton').click();
        waitNeutral=true;return;
      }
      if(dialog.open){release();if(edge)onMenu(edge);return;}
      const mapAction=actions.findIndex(r=>r[1]==='KeyM');
      if(game.mapOpen?.()&&mapAction>=0&&(edge&(1<<bindings[mapAction][1]))){game.closeMap();release();waitNeutral=true;return;}
      if(!game.escape()){release();return;}
      // Consume a dialogue D-pad press until release so it cannot also trigger a bound action.
      heldReply &= mask;
      if ((edge & (1 << 14)) && game.streetReply?.('warm')) heldReply |= 1 << 14;
      else if ((edge & (1 << 15)) && game.streetReply?.('rude')) heldReply |= 1 << 15;
      else if ((edge & (1 << 12)) && game.streetReply?.('ride')) heldReply |= 1 << 12;   // v16.89: "You riding?"
      mask &= ~heldReply;
      buttons.clear();
      // A trigger held while talking must be released before it can fire after hang-up.
      const physical=mask|(rt>.16?128:0)|(lt>.16?64:0);
      heldDuringCall&=physical;
      if(game.phoneInHand?.()){
        let combatMask=192;
        actions.forEach((a,i)=>{if(a[1]==='KeyJ'||a[1]==='KeyK')combatMask|=1<<bindings[i][1];});
        heldDuringCall|=physical&combatMask;
      }
      actions.forEach((a,i)=>{
        const bit=1<<bindings[i][1];
        if((mask&bit)&&(!(heldDuringCall&bit)||(a[1]!=='KeyJ'&&a[1]!=='KeyK')))buttons.add(a[1]);
      });
      if(!driving&&game.view==='street'&&(edge&(1<<11))&&!bindings.some(v=>v[1]===11))game.cycleWeapon?.();
      if(driving){
        move.x=move.y=0;
        pedals.turn=axis(x);
        pedals.gas=rt>.04&&!bindings.some(v=>v[1]===7)?rt:0;
        pedals.brake=lt>.04&&!bindings.some(v=>v[1]===6)?lt:0;
        look.x=axis(rx);look.y=axis(ry);
      }else{
        pedals.gas=pedals.brake=pedals.turn=look.x=look.y=move.x=move.y=0;
        if(game.view==='street'&&game.armed?.()){
          look.x=axis(rx);look.y=axis(ry);move.x=axis(x);move.y=axis(y);
          if(lt>.16&&!(heldDuringCall&64)&&!bindings.some(v=>v[1]===6))buttons.add('KeyK');
          if(rt>.16&&!(heldDuringCall&128)&&!bindings.some(v=>v[1]===7))buttons.add('KeyJ');
        }else{
          if(x<-.24)buttons.add('KeyA');if(x>.24)buttons.add('KeyD');
          if(y<-.24)buttons.add('KeyW');if(y>.24)buttons.add('KeyS');
        }
      }
      send(buttons);
    }
    enabled.onchange=()=>{
      try{localStorage.setItem(storageKey,enabled.checked?'on':'off');}catch{}
      denied=false;handoff();waitNeutral=true;update();
    };
    selector.onchange=()=>{handoff();waitNeutral=true;chosen=selector.value;update();};
    window.addEventListener('gamepadconnected',update);
    window.addEventListener('gamepaddisconnected',update);
    window.addEventListener('pointerdown',handoff,true);
    window.addEventListener('touchstart',handoff,{capture:true,passive:true});
    window.addEventListener('blur',()=>{focused=false;handoff();waitNeutral=true;});
    window.addEventListener('focus',()=>{focused=true;denied=false;});
    document.addEventListener('visibilitychange',()=>{if(document.hidden){handoff();waitNeutral=true;}});
    dialog.addEventListener('close',()=>{release();waitNeutral=true;});
    function poll(){update();requestAnimationFrame(poll);}
    update();requestAnimationFrame(poll);
    return handoff;
  }
  return {install,drive,look,move,axis};
})();
globalThis.GRController=GRController;

// Translate standard Xbox / PlayStation inputs into the same actions as keyboard play.
const GRBindings=(()=>{
  const rows=[
    ['Forward / gas','KeyW',12],['Back / brake','KeyS',13],['Left','KeyA',14],['Right','KeyD',15],
    ['Sprint','ShiftLeft',0],['Handbrake','Space',1],['Jump / climb','KeyQ',2],['Enter / exit car','KeyF',3],
    ['Aim','KeyK',4],['Fire','KeyJ',5],['Map','KeyM',8],['Answer / end call','KeyG',10]
  ];
  const pads=['A / Cross','B / Circle','X / Square','Y / Triangle','LB / L1','RB / R1','LT / L2','RT / R2','View / Create','Menu / Options','LS / L3','RS / R3','D-pad up','D-pad down','D-pad left','D-pad right'];
  const keyLabel=k=>k==='ShiftLeft'?'Left Shift':k==='Space'?'Space':k.replace(/^Key/,'');
  const keyValue=k=>k==='ShiftLeft'?'Shift':k==='Space'?' ':k.replace(/^Key/,'').toLowerCase();
  let activeLabels=new Map(),phoneKeys=['G','L3'];
  function describe(text){
    return text.replace(/\b(WASD|W|A|S|D|J|K|F|Q|M|Shift|Space)\b/g,label=>{
      if(label==='WASD')return ['W','A','S','D'].map(k=>activeLabels.get(k)||k).join('');
      return activeLabels.get(label)||label;
    });
  }
  function install(dialog,game){
    const actions=rows.slice(0,game.view==='street'?rows.length:8);
    const possible=[...new Set([...rows.map(r=>r[1]),...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(k=>'Key'+k)])]
      .filter(k=>!['KeyC','KeyR','KeyV','KeyE','KeyH','KeyY','KeyN','KeyP'].includes(k));
    const key='gr2009.bindings.1.'+game.view;
    let values=actions.map(r=>[r[1],r[2]]);
    try{
      const saved=JSON.parse(localStorage.getItem(key));
      if(game.view==='street'&&Array.isArray(saved)&&saved.length===values.length-1&&saved.every(Array.isArray)){
        const keyOrder=['KeyG',...possible],padOrder=[10,...pads.keys()];
        const freeKey=keyOrder.find(k=>!saved.some(v=>v[0]===k)),freePad=padOrder.find(b=>b!==9&&!saved.some(v=>v[1]===b));
        saved.push([freeKey,freePad]);
      }
      if(Array.isArray(saved)&&saved.length===values.length&&saved.every(v=>Array.isArray(v)&&possible.includes(v[0])&&Number.isInteger(v[1])&&v[1]>=0&&v[1]<16&&v[1]!==9)&&
        new Set(saved.map(v=>v[0])).size===values.length&&new Set(saved.map(v=>v[1])).size===values.length)values=saved;
    }catch{}
    const bindings=document.createElement('details'), summary=document.createElement('summary');
    summary.textContent='Remap buttons and keys';bindings.append(summary);
    const note=document.createElement('p');note.className='sub';note.textContent='Left stick moves and steers. In cars, RT / R2 accelerates, LT / L2 brakes and the right stick looks around in street view. Turn with the handbrake to drift. From a stop, hold gas and brake together for a burnout. Menu / Options pauses. Use the bumpers to change tabs, the D-pad to navigate and A / Cross to select.';if(game.view==='street')note.textContent+=' On foot with a gun, the left stick moves, the right stick aims, LT / L2 aims and RT / R2 fires. Click the right stick to cycle weapons. On touch, drag Move or Aim. Drag Fire to adjust your aim while shooting.';
    bindings.append(note);
    const table=document.createElement('table');table.style.cssText='width:100%;font-size:13px;text-align:left';
    const head=table.createTHead().insertRow();
    for(const s of ['Action','Key','Controller']){const cell=document.createElement('th');cell.textContent=s;head.append(cell);}
    const body=table.createTBody(),fields=[];
    const refresh=()=>{
      activeLabels=new Map(actions.map(([_,code],i)=>[code==='ShiftLeft'?'Shift':keyLabel(code),values[i][0]==='ShiftLeft'?'Shift':keyLabel(values[i][0])]));
      const phone=actions.findIndex(row=>row[1]==='KeyG');
      if(phone>=0){const [k,b]=values[phone];phoneKeys=[keyLabel(k),b===10?'L3':pads[b]];}
      fields.forEach(([a,b],i)=>{a.value=values[i][0];b.value=String(values[i][1]);});
      document.querySelectorAll('[data-binding-hint]').forEach(e=>e.textContent=describe(e.dataset.bindingHint));
    };
    actions.forEach(([name],i)=>{
      const row=body.insertRow();row.insertCell().textContent=name;const pair=[];
      for(let col=0;col<2;col++){
        const select=document.createElement('select');select.style.cssText='font-size:12px;padding:4px;max-width:100%';
        select.setAttribute('aria-label',name+(col?' controller':' key'));
        const choices=col?pads.map((title,i)=>[i,title]).filter(x=>x[0]!==9):possible.map(k=>[k,keyLabel(k)]);
        for(const [v,title] of choices)select.add(new Option(title,String(v)));
        select.onchange=()=>{
          const next=col?Number(select.value):select.value, other=values.findIndex(v=>v[col]===next);
          if(other>=0&&other!==i)values[other][col]=values[i][col];values[i][col]=next;refresh();
          try{localStorage.setItem(key,JSON.stringify(values));}catch{dialog.querySelector('output').textContent='Bindings apply until this tab closes.';}
        };
        row.insertCell().append(select);pair.push(select);
      }
      fields.push(pair);
    });
    refresh();bindings.append(table);dialog.querySelector('#bindingRows').append(bindings);
    const keyboard=new Set(),pad=new Set(),held=new Set(),generated=new WeakSet();
    function apply(){
      const next=new Set([...keyboard,...pad]);
      for(const [_,code] of actions)if(next.has(code)!==held.has(code)){
        if(next.has(code))held.add(code);else held.delete(code);
        const event=new KeyboardEvent(next.has(code)?'keydown':'keyup',{code,key:keyValue(code),bubbles:true,cancelable:true});
        generated.add(event);document.body.dispatchEvent(event);
      }
    }
    function clear(){keyboard.clear();pad.clear();apply();}
    let handoff=()=>{};
    function keyboardEvent(e){
      if(!generated.has(e)&&e.type==='keydown')handoff();
      if(generated.has(e)||dialog.open||!game.escape()||e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input,select,textarea'))return;
      const i=values.findIndex(v=>v[0]===e.code);
      if(i===-1&&!actions.some(r=>r[1]===e.code))return;
      e.preventDefault();e.stopImmediatePropagation();if(i<0)return;
      const code=actions[i][1];if(e.type==='keydown')keyboard.add(code);else keyboard.delete(code);apply();
    }
    window.addEventListener('keydown',keyboardEvent,true);window.addEventListener('keyup',keyboardEvent,true);
    window.addEventListener('blur',clear);document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});
    dialog.addEventListener('close',clear);
    handoff=GRController.install(dialog,game,actions,values,buttons=>{
      if(buttons.size===pad.size){
        let same=true;for(const code of buttons)if(!pad.has(code)){same=false;break;}
        if(same)return;
      }
      pad.clear();for(const code of buttons)pad.add(code);apply();
    });
  }
  return {install,describe,phoneShortcut:pad=>phoneKeys[pad?1:0]};
})();
globalThis.GRBindings=GRBindings;
