
;/* @street-part bindings.js */
// The browser owns Bluetooth/USB pairing. This adapter manages local input and its UI.
// Shared controller math. Stick deflection maps to radial movement, with a separate menu latch.
const GRPadNav=(()=>{
 function stick(x,y,dead,out){
   x=Number.isFinite(x)?x:0;y=Number.isFinite(y)?y:0;
   const length=Math.hypot(x,y);
   if(length<=dead){out.x=out.y=0;return out}
   const scale=Math.min(1,(length-dead)/(1-dead))/length;
   out.x=x*scale;out.y=y*scale;
   return out
 }
 function latch(){
   let last=0,at=0;
   return (mask,x=0,y=0,now=0)=>{
     const digital=mask&61440,vertical=Math.abs(y)>=Math.abs(x);
     const d=digital||((vertical?Math.abs(y):Math.abs(x))>(last?.39:.58)?
        1<<(vertical?(y<0?12:13):(x<0?14:15)):0);
     if(!d){last=at=0;return 0}
     if(last!==d){last=d;at=now+392;return d}
     if(now<at)return 0;
     at=now+119;return d
   }
 }
 function step(list,item,delta){
   if(!list.length)return null;
   const i=list.indexOf(item);
   return list[i<0?(delta<0?list.length-1:0):(i+delta+list.length)%list.length]
 }
 function choose(select,amount){
   if(!select||!amount||select.disabled||select.tagName!=='SELECT')return;
   const choices=Array.from(select.options).filter(o=>!o.disabled&&!o.hidden);
   const pick=step(choices,select.selectedOptions[0],amount);
   if(pick&&pick.index!==select.selectedIndex){
     select.selectedIndex=pick.index;
     for(const type of ['input','change'])select.dispatchEvent(new Event(type,{bubbles:true}))
   }
 }
 return {stick,latch,step,choose}
})();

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
  function install(dialog,game,actions,bindings,send,clearKeys){
    const enabled=dialog.querySelector('[name=externalController]'),selector=dialog.querySelector('[name=controllerDevice]');
    const status=dialog.querySelector('#controllerStatus'),direct=dialog.querySelector('#controllerDirect'),body=document.body;
    direct.href=location.href;
    try{enabled.checked=localStorage.getItem(storageKey)!=='off';}catch{enabled.checked=true;}
    let using=false,focused=true,denied=false,waitNeutral=false,previous=0,lastDevice=null,listed=null,chosen='auto',lastStatus='',lastDriving=null;
    const menuLatch=GRPadNav.latch(),phoneRow=actions.findIndex(a=>a[1]==='KeyG');
    const doorRow=actions.findIndex(a=>a[1]==='KeyF'),jogRow=actions.findIndex(a=>a[1]==='ShiftLeft');
    let hadPad=false,familyOpen=false;
    const buttons=new Set();
    let heldDuringCall=0, heldReply=0;
    function use(next){
      if(using!==next){
        using=next;body.classList.toggle('gr-pad-active',next);
        game.padChange?.(next);
        if(next)menuLatch(0);
        // v16.49 (item 58): a controller that takes over mid-session releases whatever touch was holding (a finger
        // on Fire or the gas), so nothing stays pressed under the hidden touch controls.
        if(next){clearKeys?.();game.controllerTook?.();}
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
      const family=globalThis.GRFamily;
      if(familyOpen!==!!family?.paused){
        familyOpen=!!family?.paused;
        if(using){release();waitNeutral=true;}
      }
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
      if(id!==lastDevice){
        handoff();waitNeutral=hadPad||!!gp;previous=0;lastDevice=id;
        if(gp)hadPad=true;
      }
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
      const threshold=Math.max(.16,deadZone());
      const active=!!mask||Math.hypot(x||0,y||0)>threshold||Math.hypot(rx||0,ry||0)>threshold||lt>.12||rt>.12;
      if(!focused||document.hidden){handoff();waitNeutral=true;return;}
      if(waitNeutral){menuLatch(0);if(!active&&lt<=.04&&rt<=.04)waitNeutral=false;return;}
      // This poll loop outlives the street frame after a WebGL reset.
      if(globalThis.GRReloadGraphics){
        release();
        if(edge&1)globalThis.GRReloadGraphics();
        return;
      }
      if(active)use(true);
      if(!using)return;
      // Consume input in the topmost supported dialog, including the phone above Pause.
      // Wait for a rest between gameplay and menus so a held action never selects a new item.
      const food=globalThis.GRTakeout,handset=globalThis.GRHandset;
      const modal=food?.active?food:handset?.active?handset:null;
      if(modal){
        release();
        const command=(edge&4095)|menuLatch(mask,x,y,performance.now());
        if(command)modal.padInput(command);
        if(!modal.active)waitNeutral=true;
        return;
      }
      const nav=dialog.open;
      if(nav){
        release();
        const grip=document.getElementById('grip');
        if(grip?.open){
          if(edge&514)grip.querySelector('#gripBack')?.click();
          waitNeutral=true;return
        }
        const command=(edge&4095)|menuLatch(mask,x,y,performance.now());
        if(game.padPage?.(command)){
          if(!dialog.open)waitNeutral=true;
          return;
        }
        if(command&512){dialog.querySelector('[data-act=back]').click();waitNeutral=true;return}
        if(command)onMenu(command);
        return
      }
      if(familyOpen){
        release();
        const command=(edge&4095)|menuLatch(mask,x,y,performance.now());
        if(command)family.padInput(command);
        return;
      }
      const room=game.room?.();
      if(room){
        release();
        if(room.padInput(mask,edge,menuLatch(mask,x,y,performance.now()),x,y,rx,ry,deadZone()))waitNeutral=true;
        return;
      }
      menuLatch(0);
      // At a pickup window, use Sprint + Enter/Exit to order. A plain
      // Enter/Exit still gets the player into or out of the parked car.
      const override=jogRow>=0&&!!(mask&(1<<bindings[jogRow][1]));
      const canVisit=food?.prompt?override:!driving;
      if(canVisit&&doorRow>=0&&game.escape()&&(edge&(1<<bindings[doorRow][1]))&&game.door?.(override)){
        release();waitNeutral=true;return
      }
      if(edge&512){
        release();
        if(game.mapOpen?.())game.closeMap();
        else if(game.escape())document.getElementById('sessionButton').click();
        waitNeutral=true;return;
      }
      if(game.view==='street'&&phoneRow>=0&&game.escape()&&(edge&(1<<bindings[phoneRow][1]))&&game.padPhone?.()){
        release();waitNeutral=true;return
      }

      const mapAction=actions.findIndex(r=>r[1]==='KeyM');
      if(game.mapOpen?.()&&mapAction>=0&&(edge&(1<<bindings[mapAction][1]))){game.closeMap();release();waitNeutral=true;return;}
      if(!game.escape()){release();if(active&&!game.mapOpen?.())waitNeutral=true;return;}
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
        // The station wheel takes the right stick while Aim is held. The press of B that cancels it is not a handbrake.
        const cancel=!!(edge&2)&&!bindings.some((b,i)=>b[1]===1&&actions[i][1]==='KeyK');   // unless B is Aim itself
        if(game.radioPad?.(buttons.has('KeyK'),rx||0,ry||0,cancel)){
          look.x=look.y=0;buttons.delete('KeyK');
          if(cancel){heldReply|=2;actions.forEach((a,i)=>{if(bindings[i][1]===1)buttons.delete(a[1]);});}
        }
      }else{
        pedals.gas=pedals.brake=pedals.turn=look.x=look.y=move.x=move.y=0;
        if(game.view==='street'&&game.armed?.()){
          look.x=axis(rx);look.y=axis(ry);move.x=axis(x);move.y=axis(y);
          if(lt>.16&&!(heldDuringCall&64)&&!bindings.some(v=>v[1]===6))buttons.add('KeyK');
          if(rt>.16&&!(heldDuringCall&128)&&!bindings.some(v=>v[1]===7))buttons.add('KeyJ');
        }else if(game.view==='street'){
          const dead=deadZone();
          GRPadNav.stick(x,y,dead,move);
          GRPadNav.stick(rx,ry,dead,look);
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
    ['Sprint / Focus','ShiftLeft',0],['Handbrake','Space',1],['Jump / climb','KeyQ',2],['Enter / exit car','KeyF',3],
    ['Aim','KeyK',4],['Fire','KeyJ',5],['Map','KeyM',8],['616 / Answer call','KeyG',10]
  ];
  const pads=['A / Cross','B / Circle','X / Square','Y / Triangle','LB / L1','RB / R1','LT / L2','RT / R2','View / Create','Menu / Options','LS / L3','RS / R3','D-pad up','D-pad down','D-pad left','D-pad right'];
  const keyLabel=k=>k==='ShiftLeft'?'Left Shift':k==='Space'?'Space':k.replace(/^Key/,'');
  const keyValue=k=>k==='ShiftLeft'?'Shift':k==='Space'?' ':k.replace(/^Key/,'').toLowerCase();
  let activeLabels=new Map(),phoneKeys=['G','L3'],padNames=new Map(),clearHeld;
  const padName=code=>padNames.get(code)||code;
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
    if(game.view==='street'){
      const help=document.createElement('p');
      help.className='sub';help.id='padInstructions';
      help.textContent='Ease the left stick forward to walk or push farther to run. Use the right stick to look around. In the car, tap the sprint button for Focus, or hold the aim button for the radio wheel. Press the call button to open 616 when no call is active. Bumpers switch phone tabs. Use the D-pad or left stick to browse, A / Cross to choose and B / Circle to go back.';
      dialog.querySelector('#controllerStatus').after(help);
    }
    bindings.append(note);
    const table=document.createElement('table');table.style.cssText='width:100%;font-size:13px;text-align:left';
    const head=table.createTHead().insertRow();
    for(const s of ['Action','Key','Controller']){const cell=document.createElement('th');cell.textContent=s;head.append(cell);}
    const body=table.createTBody(),fields=[];
    const refresh=()=>{
      activeLabels=new Map(actions.map(([_,code],i)=>[code==='ShiftLeft'?'Shift':keyLabel(code),values[i][0]==='ShiftLeft'?'Shift':keyLabel(values[i][0])]));
      padNames=new Map(actions.map((r,i)=>[r[1],['A','B','X','Y','LB','RB','LT','RT','View','Menu','L3','R3','↑','↓','←','→'][values[i][1]]]));
      game.padChange?.(document.body.classList.contains('gr-pad-active'));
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
    clearHeld=clear;
    let handoff=()=>{};
    function keyboardEvent(e){
      if(!generated.has(e)&&e.type==='keydown'){
        if(e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&document.body.classList.contains('gr-pad-active')&&values.some(v=>v[0]===e.code)){e.preventDefault();e.stopImmediatePropagation();return}
        handoff();
      }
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
    },()=>{keyboard.clear();apply()});
  }
  return {install,describe,padName,release:()=>clearHeld?.(),phoneShortcut:pad=>phoneKeys[pad?1:0]};
})();
globalThis.GRBindings=GRBindings;


;/* @street-part menu-tools.js */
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


;/* @street-part heist-mode.js */
// Wardrobe and sponsor selection are independent of the voluntary fight and recruitment.
globalThis.GRHeist=(()=>{
  const key=typeof GRFamilyMode!=='undefined'&&GRFamilyMode?'gr2009.family.heist':typeof GRStoryMode!=='undefined'&&GRStoryMode?'gr2009.story.heist':'gr2009.freeRoam.heist';
  const catalog=Object.freeze(GRContent.heist.map(row=>Object.freeze({...row,
    rgb:Object.freeze([1,3,5].map(start=>parseInt(row.hex.slice(start,start+2),16)/255))
  })));
  const byId=new Map(catalog.map(row=>[row.id,row]));
  const first=catalog[0];
  let enabled=false,sponsor=first,paintMenu=null;
  function decode(value){
    return value&&typeof value.active==='boolean'&&byId.has(value.crew)
      ? {active:value.active,crew:value.crew}
      : {active:false,crew:first.id};
  }
  try{
    const saved=decode(JSON.parse(localStorage.getItem(key)));
    enabled=saved.active;sponsor=byId.get(saved.crew);
  }catch{}
  function snapshot(){return {active:enabled,crew:sponsor.id};}
  function write(active,row,loading=false){
    if(!loading&&active===enabled&&row===sponsor)return;
    const encounter=globalThis.GRHeistEncounter;
    if(encounter?.active()&&(loading||row!==sponsor||(!active&&encounter.kind()!=='gang-war')))encounter.stop();
    enabled=active;sponsor=row;
    try{localStorage.setItem(key,JSON.stringify(snapshot()));}catch{}
    paintMenu?.();
  }
  function restore(value){const state=decode(value);write(state.active,byId.get(state.crew),true);}
  function install(dialog,close){
    const group=document.createElement('section'),files=dialog.querySelector('#checkpointFiles');
    if(!files||dialog.querySelector('#heistOptions'))return;
    group.id='heistOptions';group.setAttribute('aria-labelledby','heistHeading');
    group.innerHTML='<h3 id="heistHeading">Heist mode</h3>'+
      '<label for="heistMode">Wear heist outfits<input type="checkbox" id="heistMode"></label>'+
      '<label for="heistCrew">Hiring crew<select id="heistCrew"></select></label>'+
      '<p class="sub"><canvas id="heistSwatch" width="36" height="18" aria-hidden="true"></canvas>Bandana · <strong id="heistColor"></strong></p>'+
      '<p class="sub">Outfits apply to Polvo and all six friends. Recruit backup near the Sheridan house under Crew &amp; races.</p>'+
      '<p class="sub">On foot, start a crew fight in heist outfits or a gang war in any outfit. Backup returns fire when attacked.</p>'+
      '<div class="actions"><button type="button" id="heistStart">Start heist crew fight</button>'+
      '<button type="button" id="heistWar">Start gang war</button>'+
      '<button type="button" id="heistEnd">End encounter</button></div><p id="heistStatus" class="sub" role="status"></p>';
    files.parentElement.insertBefore(group,files);
    const field=id=>group.querySelector('#heist'+id);
    const toggle=field('Mode'),select=field('Crew'),swatchCanvas=field('Swatch'),color=field('Color');
    const start=field('Start'),war=field('War'),end=field('End'),status=field('Status');
    swatchCanvas.style.cssText='display:inline-block;width:2.2em;height:1.1em;border:1px solid #e2d9c4;border-radius:2px;margin-right:.5em;vertical-align:-.2em;image-rendering:pixelated';
    for(const row of catalog)select.add(new Option(row.name,row.id));
    function refresh(){
      toggle.checked=enabled;select.value=sponsor.id;
      swatch(swatchCanvas,sponsor);color.textContent=sponsor.colorName+', '+sponsor.patternName;
      const encounter=globalThis.GRHeistEncounter,live=!!encounter?.active();
      start.hidden=war.hidden=live;start.disabled=!enabled||!encounter;war.disabled=!encounter;end.hidden=!live;
      status.textContent=enabled||live?(encounter?.status()||'Heist outfits equipped.'):'Everyday outfits equipped.';
    }
    paintMenu=refresh;
    // v50 (WS3): heist outfits, crew fights and gang wars are Sandbox's. Out of Sandbox the section is hidden, any
    // encounter ends, and the crew goes back to everyday clothes (the choice is kept for the next time).
    const sandbox=()=>{group.hidden=!GRSandbox.on;if(!GRSandbox.on)globalThis.GRHeistEncounter?.stop();refresh();};
    GRSandbox.listen(sandbox);group.hidden=!GRSandbox.on;
    toggle.onchange=()=>write(toggle.checked,sponsor);
    select.onchange=()=>{const row=byId.get(select.value);if(row)write(enabled,row);};
    function begin(kind){
      const encounter=globalThis.GRHeistEncounter;
      if(!encounter)return;
      if(encounter.start(kind)){close();refresh();}
      else{refresh();status.textContent=encounter.status(kind);}
    }
    start.onclick=()=>{if(enabled)begin('heist');};
    war.onclick=()=>begin('gang-war');
    end.onclick=()=>{globalThis.GRHeistEncounter?.stop();refresh();};
    document.getElementById('resetBtn')?.addEventListener('click',()=>restore(null));
    addEventListener('gr-heist-encounter-change',refresh);
    refresh();
  }
  // v16.48 (improvement list item 45): the crews' bandana patterns, the same as the character shader's crewInk (without
  // its screen-space smoothing), for the menu swatch and the checks.
  function ink(kind,u,v){
    const f=x=>x-Math.floor(x),s=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
    if(kind===0)return 1-s(.2,.22,Math.abs(f(v*30)-.5));
    if(kind===1){const gy=v*36,gx=u*36+.5*Math.floor(gy);return 1-s(.24,.27,Math.hypot(f(gx)-.5,f(gy)-.5));}
    if(kind===2)return 1-s(.06,.09,Math.abs(Math.abs(f(u*24)-.5)+Math.abs(f(v*24)-.5)-.5));
    const z=v*24+Math.abs(f(u*16)-.5)*1.5;return 1-s(.18,.21,Math.abs(f(z)-.5));
  }
  function inkColour(rgb){
    const l=.299*rgb[0]+.587*rgb[1]+.114*rgb[2];
    return l>.5?rgb.map(c=>c*.3):rgb.map((c,i)=>c+([.96,.93,.85][i]-c)*.8);
  }
  function bandAt(row,u,v){const k=catalog.indexOf(row),a=ink(k,u,v)*.92,b=inkColour(row.rgb);return row.rgb.map((c,i)=>c+(b[i]-c)*a);}
  function swatch(canvas,row){
    const w=canvas.width,h=canvas.height,g=canvas.getContext('2d'),img=g.createImageData(w,h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const c=bandAt(row,x/w*.1,1.5-y/h*.06);img.data.set([...c.map(v=>Math.round(v*255)),255],(y*w+x)*4);}
    g.putImageData(img,0,0);
  }
  return {catalog,ink,inkColour,bandAt,swatch,palette:()=>catalog.flatMap(row=>row.rgb),index:()=>catalog.indexOf(sponsor),
    active:()=>enabled&&GRSandbox.on,color:()=>sponsor.rgb,selected:()=>sponsor.id,crew:()=>enabled&&GRSandbox.on?sponsor.id:null,
    snapshot,restore,reset:()=>restore(null),install,refresh:()=>paintMenu?.()};
})();


;/* @street-part phone-ui.js */
// The street caller owns call timing and input. This view only reflects its state.
globalThis.GRPhoneUI = (() => {
  let ui = null, latest = null;
  const labels = {ringing:'Incoming call', raising:'Connecting', talking:'On the phone', choosing:'Your answer', lowering:'Call ended'};

  function node(tag, id, text) {
    const out = document.createElement(tag);
    if (id) out.id = id;
    if (text) out.textContent = text;
    return out;
  }

  function action(id, label, method, shortcut = false) {
    const button = node('button', id, label);
    button.type = 'button';
    button.setAttribute('aria-label', label);
    if (shortcut) {
      for (const [text, cls] of [['G','phoneKey'], ['L3','phonePad']]) {
        const key = node('kbd', null, text);
        key.className = cls;
        key.setAttribute('aria-hidden', 'true');
        button.append(key);
      }
    }
    button.addEventListener('click', () => globalThis.GRPhoneCall?.[method]());
    return button;
  }

  function shortcuts() {
    if (!ui) return;
    const bindings = globalThis.GRBindings;
    for (const [selector, pad, fallback] of [['.phoneKey', false, 'G'], ['.phonePad', true, 'L3']]) {
      const label = bindings?.phoneShortcut?.(pad) || fallback;
      for (const key of ui.actions.querySelectorAll(selector)) key.textContent = label;
    }
  }

  // v16.84: a story call's question gets two reply buttons (Y and N, or D-pad left and right on a controller).
  function reply(id, key, pad) {
    const button = node('button', id === 'yes' ? 'phoneChoiceYes' : 'phoneChoiceNo');
    button.type = 'button'; button.hidden = true;
    const label = node('span'), k = node('kbd', null, key), p = node('kbd', null, pad);
    k.className = 'phoneReplyKey'; p.className = 'phoneReplyPad';
    for (const e of [k, p]) e.setAttribute('aria-hidden', 'true');
    button.append(label, k, p);button.label = label;
    button.addEventListener('click', () => globalThis.GRPhoneCall?.choose(id));
    return button;
  }

  function refresh() {
    if (!ui) return;
    const ray = globalThis.GRRayCall, phase = latest?.phase || 'idle';
    ui.ray.hidden = !ray?.owed;
    ui.ray.disabled = phase !== 'idle';
  }

  function update(state) {
    latest = state;
    if (!ui) return;
    const phase = state?.phase || 'idle', active = !!labels[phase];
    ui.hud.hidden = !active;
    ui.hud.dataset.phase = phase;
    ui.test.disabled = active;
    refresh();
    if (!active) return;
    shortcuts();
    ui.status.textContent = labels[phase];
    ui.caller.textContent = state.caller || 'Unknown caller';
    ui.answer.hidden = ui.dismiss.hidden = phase !== 'ringing';
    ui.end.hidden = phase !== 'raising' && phase !== 'talking' && phase !== 'choosing';
    ui.actions.hidden = phase === 'lowering';
    const choices = phase === 'choosing' ? state.choices || [] : [];
    for (const [button, id] of [[ui.yes, 'yes'], [ui.no, 'no']]) {
      const choice = choices.find(c => c.id === id);
      button.hidden = !choice;
      if (choice) { button.label.textContent = choice.label; button.setAttribute('aria-label', choice.label); }
    }
    // Hanging up while the caller waits for an answer means Polvo keeps walking.
    ui.end.setAttribute('aria-label', choices.length ? 'Keep walking (end call)' : 'End call');
    const line = phase === 'talking' || phase === 'choosing' ? state.line || '' : '';
    ui.subtitle.hidden = !line;
    ui.subtitle.textContent = line ? (state.speaker ? state.speaker + ' · ' : '') + line : '';
  }

  function install({dialog, close, game}) {
    if (ui || game.view !== 'street') return;
    const row = dialog.querySelector('#menu-page-game .saveRow') || dialog.querySelector('#menu-page-game .actions');
    if (!row) return;
    const hud = node('section', 'phoneHUD');
    hud.hidden = true;
    hud.setAttribute('role', 'region');
    hud.setAttribute('aria-label', 'Phone call');
    const head = node('div', 'phoneHeading');
    head.setAttribute('role', 'status');
    const status = node('span', 'phonePhase'), caller = node('strong', 'phoneCaller');
    head.append(status, caller);
    const subtitle = node('p', 'phoneSubtitle');
    subtitle.setAttribute('aria-live', 'polite');
    const actions = node('div', 'phoneActions');
    const answer = action('phoneAnswer', 'Answer', 'answer', true), dismiss = action('phoneDismiss', 'Dismiss', 'end');
    const end = action('phoneEnd', 'End call', 'end', true);
    const yes = reply('yes', 'Y', '◀'), no = reply('no', 'N', '▶');
    actions.append(answer, dismiss, yes, no, end);
    hud.append(head, actions, subtitle);
    document.body.append(hud);

    const test = node('button', 'phoneTestCall', 'Request a test call');
    test.type = 'button'; test.classList.add('gr-dev-only'); // v16.86: a developer tool (Show developer tools)
    const note = node('span', 'phoneTestNote');
    note.setAttribute('role', 'status');
    note.hidden = true;
    // v16.84: after "Call back later", Polvo can ring Ray from here.
    const ray = node('button', 'phoneCallRay', 'Call Ray back');
    ray.type = 'button'; ray.hidden = true;
    row.append(test, ray, note);
    ray.addEventListener('click', () => {
      if (typeof game.canReceiveCall === 'function' && !game.canReceiveCall()) { unavailable(); return; }
      note.hidden = true;
      const call = () => {
        dialog.removeEventListener('close', call);
        if (!globalThis.GRRayCall?.callBack()) { unavailable(); if (!dialog.open) document.getElementById('sessionButton')?.click(); }
      };
      if (dialog.open) { dialog.addEventListener('close', call); close(); } else call();
    });
    function unavailable() {
      note.textContent = 'Step out on foot to take a call.';
      note.hidden = false;
    }
    test.addEventListener('click', () => {
      if (typeof game.canReceiveCall === 'function' && !game.canReceiveCall()) {
        unavailable();
        return;
      }
      note.hidden = true;
      test.disabled = true;
      const request = () => {
        dialog.removeEventListener('close', request);
        const phone = globalThis.GRPhoneCall;
        if (!phone || phone.request() === false) {
          test.disabled = false;
          unavailable();
          if (!dialog.open) document.getElementById('sessionButton')?.click();
        }
      };
      if (dialog.open) {
        dialog.addEventListener('close', request);
        close();
      } else request();
    });
    // v16.86: the phone's inbox, newest first, below the pause page's first block.
    const inbox = node('section', 'phoneInbox'), inboxTitle = node('h3', null, 'Phone messages'), list = node('ol'), empty = node('p', null, 'No messages yet.');
    list.className = 'phoneInboxList'; empty.className = 'sub';
    inbox.append(inboxTitle, list, empty);
    const home = dialog.querySelector('#pauseHome');
    if (home) home.after(inbox); else dialog.querySelector('#menu-page-game')?.append(inbox);
    globalThis.GRPhoneInbox?.listen(items => {
      list.replaceChildren(...items.map(item => {
        const li = node('li'), who = node('strong', null, item.from);
        li.append(who, ...item.lines.map(text => node('p', null, text)));
        return li;
      }));
      empty.hidden = items.length > 0; list.hidden = !items.length;
    });
    ui = {hud, status, caller, subtitle, actions, answer, dismiss, end, yes, no, test, ray, inbox: list};
    dialog.addEventListener('close', shortcuts);
    update(globalThis.GRPhoneCall?.state || latest);
  }

  return {install, update, refresh};
})();


;/* @street-part session.js */
/* Shared pause and browser save UI. Each renderer owns a separate playtest slot. */
const GRSession = (() => {
  const story=typeof GRStoryMode!=='undefined'&&GRStoryMode;
  const prefix=typeof GRFamilyMode!=='undefined'&&GRFamilyMode?'gr2009.family.world.':story?'gr2009.story.':'gr2009.freeRoam.',saveVersion=story?2:1;
  const defaults = { quality:'auto', frameRate:'auto', hudStyle:'compact', camera:'chase', subtitleSize:'normal', colorRadar:false, toggleAim:false, toggleSprint:false, devTools:false, dialogue:80, effects:80, vehicleVolume:100, sensitivity:100, invert:false, touchStick:true, cameraStick:true, touchDeadZone:8, padDeadZone:12, rumble:true, voiceStyle:'voices' };
  const clamp = (value,low,high) => Math.max(low,Math.min(high,value));
  function read(key) {
    const raw=localStorage.getItem(key==='settings'?'gr2009.freeRoam.settings':prefix+key);
    return raw===null ? null : JSON.parse(raw);
  }
  const maxBackupBytes=4*1024*1024;
  function validateSave(save,game){
    if(!save||save.version!==saveVersion)throw Error(save?.version===(story?1:2)?'Open this checkpoint in '+(story?'Free Roam':'Story Mode')+'.':'This checkpoint uses an unsupported file format.');
    if(save.view!==game.view)throw Error(!story&&save.view==='overhead'&&game.convert?
      'Select “Convert legacy checkpoints” and choose this file again.':'This checkpoint belongs to a different game mode.');
    if(!Number.isFinite(save.time)||save.time<0||save.time>8.64e15||!game.valid(save.data))throw Error('This checkpoint contains invalid game data.');
    // v16.86: a short description of where the save was made ("Union hall · On foot · $250"), when the view gives one
    const about=typeof save.about==='string'?save.about.slice(0,140):null;
    return {version:saveVersion,view:game.view,time:save.time,data:save.data,...(about?{about}:{})};
  }
  function parseBackup(raw,game,transfer=false){
    if(typeof raw!=='string'||raw.length>maxBackupBytes)throw Error('Checkpoint exceeds the 4 MB limit.');
    let parsed;
    try{parsed=JSON.parse(raw,(key,value)=>{
      if(key==='__proto__'||key==='constructor'||key==='prototype'||(typeof value==='number'&&!Number.isFinite(value)))throw Error();
      return value;
    });}catch{throw Error('Choose a valid Grand Rapids checkpoint JSON file.');}
    if(!story&&transfer&&parsed?.version===1&&['street','overhead'].includes(parsed.view)&&parsed.view!==game.view&&game.convert){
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
    settings.rumble=value.rumble!==false;   // v50 (WS6): controller rumble, on unless switched off
    if(['voices','chimes','off'].includes(value.voiceStyle))settings.voiceStyle=value.voiceStyle;   // v50 (WS7)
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
      controls:'<label>Use external controller <input name="externalController" type="checkbox"></label><p class="sub" id="controllerStatus" role="status"></p><a id="controllerDirect" target="_blank" rel="noopener" hidden>Open game directly</a><label hidden>Controller <select name="controllerDevice"></select></label><label>Controller stick dead zone <input name="padDeadZone" type="range" min="4" max="35" step="1"></label><label>Controller rumble <input name="rumble" type="checkbox"></label><label>Look sensitivity <input name="sensitivity" type="range" min="25" max="200" step="5"></label><label>Invert vertical look <input name="invert" type="checkbox"></label><label data-street-setting>Toggle aim <input name="toggleAim" type="checkbox"></label><label data-street-setting>Toggle sprint <input name="toggleSprint" type="checkbox"></label><label data-street-setting>Thumbstick movement and free camera <input name="touchStick" type="checkbox"></label><label data-street-setting>Touch steering dead zone <input name="touchDeadZone" type="range" min="0" max="30" step="1"></label><label data-street-setting>Camera stick (second joystick, right thumb) <input name="cameraStick" type="checkbox"></label><div id="bindingRows"></div>',
      audio:'<label>Music volume <input name="music" type="range" min="0" max="100"></label><label>Effects volume <input name="effects" type="range" min="0" max="100"></label><label data-street-setting>Dialogue volume <input name="dialogue" type="range" min="0" max="100"></label><label data-street-setting>Voice style <select name="voiceStyle"><option value="voices">Stylized voices</option><option value="chimes">Subtle chimes</option><option value="off">Subtitles only</option></select></label><label>Vehicle volume <input name="vehicleVolume" type="range" min="0" max="150"></label>',
      display:'<label>HUD layout <select name="hudStyle"><option value="compact">Compact</option><option value="full">Full</option></select></label><label data-street-setting>Driving camera <select name="camera"><option value="chase">Chase</option><option value="hood">Hood</option><option value="bumper">Bumper</option><option value="first">Driver seat</option></select></label><label data-street-setting>Subtitle size <select name="subtitleSize"><option value="normal">Standard</option><option value="large">Large</option><option value="largest">Extra large</option></select></label><label data-street-setting>High-contrast radar <input name="colorRadar" type="checkbox"></label><div id="citySettings"></div>',
      graphics:'<label>Graphics quality <select name="quality"><option value="auto">Native · adaptive</option><option value="high">High · supersampling</option><option value="low">Performance</option></select></label><label data-street-setting>Frame rate <select name="frameRate"><option value="auto">Automatic (30 on phones)</option><option value="60">60</option><option value="30">30, easier on the battery</option></select></label>',
      // v16.86: the first page a player sees: Resume, Map, the current job, and saving (two slots: yours and the autosave)
      game:`<div id="pauseHome"><div class="actions homeRow"><button data-act="title" style="order:5">Main menu</button><button id="testCar" style="order:4">Next car</button><button data-act="resume">Resume</button><button data-act="toMap">Map</button><button data-act="openMap" hidden>Full map <kbd>M</kbd></button></div>
        <div id="currentJobBox"><h3>Current job</h3><p id="currentJob" role="status"></p></div>
        <div class="actions saveRow"><button data-act="save">Save game</button><button data-act="load">Load game</button><button data-act="loadAuto">Load autosave</button></div>
        <p class="sub" id="saveSlots"></p><p class="sub" id="sessionVersion"></p></div>
        <details id="checkpointFiles"><summary>Backup files</summary><p class="sub">Export your current position or import a checkpoint.</p>
        <div class="actions"><button data-act="export">Export checkpoint</button><button data-act="import">Choose file</button></div>
        <label>Convert legacy checkpoints <input type="checkbox" id="convertCheckpoint"></label><input type="file" accept=".json,application/json" hidden><div class="actions" id="applyCheckpoint" hidden><button data-act="apply">Use imported save</button><button data-act="cancelImport">Cancel import</button></div></details><div id="activityRows"></div>
        <label id="devToolsSetting">Show developer tools <input name="devTools" type="checkbox"></label>`
    };
    dialog.innerHTML=`<nav class="menuTabs" role="tablist" aria-label="Pause menu">${tabs.map(title=>{
      const id=title.toLowerCase();return '<button role="tab" id="menu-tab-'+id+'" data-tab="'+id+'" aria-controls="menu-page-'+id+'">'+title+'</button>';
    }).join('')}</nav><div class="menuArea"><img class="pauseMap" ${game.view==='street'?'data-map-src':'src'}="city3/mapfull.png" alt="Grand Rapids city map" hidden>${tabs.map(title=>{
      const id=title.toLowerCase();return '<section class="menuPage" id="menu-page-'+id+'" data-page="'+id+'" role="tabpanel" aria-labelledby="menu-tab-'+id+'" hidden><h2>'+({map:'City map',stats:'Travel stats',controls:'Player controls',audio:'Sound & radio',display:'World & camera',graphics:'Rendering',game:story?'Story mode':'Free roam'})[id]+'</h2>'+panes[id]+'<div data-menu-tools="'+id+'"></div></section>';
    }).join('')}</div><footer class="menuFoot"><h2 id="pauseTitle">Paused</h2><output role="status"></output><button data-act="back" aria-label="Resume">Resume <kbd>Esc</kbd></button></footer>`;
    document.body.append(dialog);
    const get=s=>dialog.querySelector(s), msg=get('output'), load=get('[data-act=load]'), loadAuto=get('[data-act=loadAuto]');
    const family=typeof GRFamilyMode!=='undefined'&&GRFamilyMode;
    const autoKey='auto.1.'+game.view; // v16.86: the autosave has its own slot; "Save game" never touches it
    if(story){get('#convertCheckpoint').disabled=true;get('#convertCheckpoint').closest('label').hidden=true;}
    get('#sessionVersion').textContent=(story?'Story Mode · Separate from Free Roam':typeof GRFamilyMode!=='undefined'&&GRFamilyMode?'Friends & Family':'Free Roam')+' · Your save and an autosave, in this browser';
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
      if(family){
        get('#menu-page-game h2').textContent='Friends & Family';
        get('#sessionVersion').textContent='Progress saves at each story beat in this browser. To retry a leg or replay a chapter, open Campaign menu here or press P on the street.';
        get('#saveSlots').hidden=true;get('#checkpointFiles').hidden=true;
        get('[data-act=save]').textContent='Save checkpoint';load.hidden=true;loadAuto.hidden=true;
        return {mine:null,auto:null};
      }
      const mine=quietSlot(key),auto=quietSlot(autoKey);
      load.disabled=!mine;loadAuto.disabled=!auto;
      get('#saveSlots').textContent=[mine?'Your save: '+describe(mine):'No save yet.',auto?'Autosave: '+describe(auto):'No autosave yet.'].join(' · ');
      return {mine,auto};
    }
    function showJob(){
      const job=(family&&globalThis.GRFamily?.task?.[2])||game.currentJob?.()||null;
      get('#currentJobBox').hidden=job===null;if(job!==null)get('#currentJob').textContent=job;
    }
    const filePicker=get('input[type=file]'),applyRow=get('#applyCheckpoint');
    let pendingSave=null,selection=0;
    function clearImport(){pendingSave=null;selection++;applyRow.hidden=true;filePicker.value='';}
    function capture(){
      const data=game.snapshot();
      if(!game.valid(data))throw Error('Wait for a stable position before saving.');
      let about=null;try{about=game.describe?.()||null;}catch{}
      return {version:saveVersion,view:game.view,time:Date.now(),data,...(about?{about:String(about).slice(0,140)}:{})};
    }
    // v50: writes go through GRStore.set, which makes room by dropping cached keys when the browser says storage is full.
    const store=(k,v)=>globalThis.GRStore?GRStore.set(k,v):localStorage.setItem(k,v);
    const quota=err=>globalThis.GRStore?GRStore.isQuota(err):err?.name==='QuotaExceededError';
    function writeSlot(save){store(prefix+key,JSON.stringify(save));load.disabled=false;showSlots();}
    // v16.86: the autosave. The game asks for one after a payout or when Polvo comes home; if he can't be saved this
    // moment (mid-vault, loading), it tries again each second for a while. At most one every 15 s.
    let autoAt=-Infinity,autoRetry=0,autoTimer=0,autoFullAt=-Infinity;
    const note=document.createElement('div');note.id='grAutosaveNote';note.hidden=true;note.setAttribute('role','status');document.body.append(note);
    // v50: when storage is full a save is not written, and the player is told at once and offered the save as a file.
    const full=document.createElement('div');full.id='grStorageFull';full.hidden=true;full.setAttribute('role','alert');
    full.innerHTML='<b>Browser storage is full</b><span>This save could not be kept here. Your last save is safe. Download this one as a file. Pause → Choose file brings it back.</span><div><button type="button" data-full="get">Download save</button><button type="button" data-full="hide">Not now</button></div>';
    document.body.append(full);
    function storageFull(){full.hidden=false;autoFullAt=performance.now();}   // no focus: the player may be driving
    full.querySelector('[data-full=hide]').onclick=()=>{full.hidden=true;};
    full.querySelector('[data-full=get]').onclick=()=>{try{downloadBackup();full.hidden=true;}catch(err){full.querySelector('span').textContent=err.message;}};
    function autosave(reason='auto',force=false){
      if(!force&&performance.now()-autoAt<15000)return false;
      if(family){const ok=!!globalThis.GRFamily?.checkpoint?.();if(ok)autoAt=performance.now();return ok;}
      if(!force&&performance.now()-autoFullAt<120000)return false;   // storage was full a moment ago: wait for the player
      try{
        const save=capture();store(prefix+autoKey,JSON.stringify(save));autoAt=performance.now();autoRetry=0;
        showSlots();note.textContent='Autosaved'+(save.about?' · '+save.about.split(' · ')[0]:'');note.hidden=false;
        cancelLater(autoTimer);autoTimer=later(()=>{note.hidden=true;},2600);return true;
      }catch(err){
        if(quota(err)){autoRetry=0;storageFull();return false;}
        if(!force&&autoRetry++<20)later(()=>autosave(reason),1000);else autoRetry=0;
        return false;
      }
    }
    attach.autosave=autosave;
    // v16.87: reload into a slot ('auto' or your save), e.g. after the graphics context is lost
    attach.reloadInto=which=>family?location.reload():resumeFrom(which==='auto'?autoKey:key);
    function saveError(err){
      // Pause is a modal dialog, so the card outside it could not be pressed: the way out is Export checkpoint, here.
      if(quota(err)){msg.textContent='Browser storage is full. Your previous save was kept. Export checkpoint keeps this one as a file.';autoFullAt=performance.now();}
      else msg.textContent=err.message;
    }
    function downloadBackup(){
      const save=capture(),blob=new Blob([JSON.stringify(save)],{type:'application/json'});
      if(blob.size>maxBackupBytes)throw Error('Checkpoint exceeds the 4 MB limit.');
      const link=document.createElement('a'),url=URL.createObjectURL(blob);
      link.href=url;link.download='Grand-Rapids-'+(story?'story':game.view)+'-'+new Date(save.time).toISOString().slice(0,10)+'.json';
      try{document.body.append(link);link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
    }
    get('[data-act=export]').onclick=()=>{
      try{downloadBackup();msg.textContent='Checkpoint ready for download.';}catch(err){saveError(err);}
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
        msg.textContent='Checkpoint from '+new Date(save.time).toLocaleString()+'. Select “Use imported save” to replace your saved game in this mode.';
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
    if(family){
      // Offer the keyboard's P action to controller players without rebinding
      // an existing street control. Restore pause focus before the handoff.
      const campaign=document.createElement('button');
      campaign.type='button';campaign.textContent='Campaign menu';
      campaign.onclick=()=>{
        if(!globalThis.GRFamily?.canOpen(true)){msg.textContent='Return to the street first.';return;}
        dialog.addEventListener('close',()=>document.getElementById('ffChip')?.click(),{once:true});
        close();
      };
      get('.saveRow').append(campaign);
    }
    get('[data-act=save]').onclick=()=>{
      if(family){
        msg.textContent=globalThis.GRFamily?.checkpoint?.()?'Story checkpoint saved. Your next drive starts at the last stop.':'Could not save this checkpoint.';
        return;
      }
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
      settings[field.name]=field.type==='checkbox'?field.checked:['quality','frameRate','hudStyle','camera','subtitleSize','voiceStyle'].includes(field.name)?field.value:Number(field.value);
      if(field.name==='hudStyle')applyHUD();
      if(field.name==='subtitleSize')document.body.dataset.subtitleSize=settings.subtitleSize;
      if(field.name==='colorRadar')document.body.classList?.toggle?.('gr-radar-contrast',settings.colorRadar);
      if(field.name==='devTools')document.body.classList?.toggle?.('gr-dev-tools',settings.devTools);
      game.settings(settings);
      try{localStorage.setItem('gr2009.freeRoam.settings',JSON.stringify(settings));}catch{msg.textContent='Settings apply until this tab closes.';}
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
      let flag=sessionStorage.getItem(prefix+'resume.'+game.view);
      // A reload of the story URL must never silently replace an ongoing campaign.
      if(story&&!flag){
        const mine=quietSlot(key),auto=quietSlot(autoKey);
        flag=auto&&(!mine||auto.time>mine.time)?'auto':mine?'1':null;
      }
      if(story&&flag==='new')sessionStorage.removeItem(prefix+'resume.'+game.view);
      if(!family&&(flag==='1'||flag==='auto')){
        resuming=true;sessionStorage.removeItem(prefix+'resume.'+game.view);
        const save=slot(flag==='auto'?autoKey:key);if(save)game.restore(save.data);
      }
    }catch(err){open();msg.textContent='Load failed. '+err.message;}
    // Continue at launch: once the city is ready, if this load isn't already a resume.
    if(false&&!resuming&&typeof setInterval==='function'){const wait=setInterval(()=>{if(!game.ready())return;clearInterval(wait);if(!dialog.open)offerContinue();},500);}
  }
  function pose(p){return {x:p.x,y:p.y||0,z:p.z,h:p.h};}
  function validPose(p){return p&&['x','y','z','h'].every(k=>Number.isFinite(p[k])&&Math.abs(p[k])<100000);}
  function distanceLabel(m){return (m/1609.344).toFixed(2)+' mi';}
  return {attach, settings, pose, validPose, distanceLabel, parseBackup, get paused(){return !!globalThis.GRReloadGraphics||!!dialog?.open||!!globalThis.GRTakeout?.active||!!globalThis.GRGunShop?.active||!!globalThis.GRStores?.active||!!globalThis.GRHandset?.active;},
    autosave:(reason,force)=>attach.autosave?.(reason,force)??false, offerContinue:()=>attach.offerContinue?.()??false,
    reloadInto:which=>attach.reloadInto?.(which)};
})();


;/* @street-part vehicle-health.js */
// Damage records use 0..1000 HP. The meter observes them without changing them.
// v16.48 (improvement list item 47): the meter is for when damage matters. It stays out of the way while the car is
// whole and steady, shows for 5 s whenever the car is hit (and 2.5 s when it is repaired, 3 s on getting into a car
// that is already damaged), and stays up while the car is below a quarter. A hit flashes the frame and shows the part
// of the bar it took away, which then drains. On a narrow phone the label shortens and the percentage gets bigger.
const GRVehicleHealth=(()=>{
  const SHOW=5000,REPAIR=2500,ENTER=3000,HOLD=150,DRAIN=700,FLASH=450,LOW=25;
  function mount(root,now=()=>performance.now()){
    const label=root.querySelector('#vehicleHealthLabel');
    const number=root.querySelector('#vehicleHealthValue');
    const fill=root.querySelector('#vehicleHealthFill');
    const loss=root.querySelector('#vehicleHealthLoss');
    let target=null,until=0,previous=-1,kind='',subject=undefined,lastHp=NaN,lastPercent=-1;
    let showUntil=0,lossFrom=0,lossTo=0,lossAt=-1e9,hitAt=-1e9,lossShown=-1,flash='';
    const hp=value=>typeof value==='number'?value:value?.hp;
    const toPercent=value=>value<=0?0:Math.max(1,Math.min(100,Math.round(value/10)));
    function clear(){target=null;until=0;}
    function hide(){if(!root.hidden)root.hidden=true;subject=undefined;lastHp=NaN;lastPercent=-1;showUntil=0;}
    function lossNow(t){
      if(t-lossAt>=HOLD+DRAIN)return 0;
      return (lossFrom-lossTo)*(1-Math.max(0,Math.min(1,(t-lossAt-HOLD)/DRAIN)));
    }
    function update(vehicle,showTarget=true){
      const t=now(),active=hp(vehicle);
      if(Number.isFinite(active)||!showTarget||t>=until)clear();
      const own=Number.isFinite(active),value=own?active:hp(target);
      if(!Number.isFinite(value)){hide();return;}
      const caption=own?'Vehicle health':'Target vehicle',short=own?'Car':'Target';
      const percent=toPercent(value);
      // What is being watched: the car itself (or the meter's own kind when it is only a number) or the target.
      const who=own?(typeof vehicle==='object'?vehicle:'own'):target;
      if(who!==subject){
        subject=who;lossAt=-1e9;hitAt=-1e9;
        showUntil=own?(percent<100?t+ENTER:0):Infinity;
      }else if(value<lastHp-.5){
        // A hit: the bar loses what it took, from wherever the last loss still showed.
        const shown=lastPercent+lossNow(t);
        lossFrom=Math.max(shown,lastPercent);lossTo=percent;lossAt=t;hitAt=t;
        if(own)showUntil=t+SHOW;
      }else if(value>lastHp+.5){if(own)showUntil=Math.max(showUntil,t+REPAIR);lossAt=-1e9;}
      lastHp=value;lastPercent=percent;
      if(own&&t>=showUntil&&percent>LOW){if(!root.hidden)root.hidden=true;return;}
      if(kind!==caption){
        label.textContent=caption;if(label.dataset)label.dataset.short=short;root.setAttribute('aria-label',caption);kind=caption;
      }
      if(previous!==percent){
        number.textContent=percent+'%';root.setAttribute('aria-valuenow',String(percent));
        root.setAttribute('aria-valuetext',percent+'%');
        root.dataset.band=percent<=LOW?'low':percent<=55?'worn':'good';
        fill.style.width=percent+'%';previous=percent;
      }
      const drop=Math.round(lossNow(t)*10)/10;
      if(loss&&drop!==lossShown){loss.style.left=percent+'%';loss.style.width=drop+'%';lossShown=drop;}
      const lit=t-hitAt<FLASH?'1':'';
      if(lit!==flash){root.dataset.hit=lit;flash=lit;}
      if(root.hidden)root.hidden=false;
    }
    return {update,clear,hit(record){
      if(!record||!Number.isFinite(hp(record)))return;
      target=record;until=now()+2200;
    }};
  }
  return {mount};
})();


;/* @street-part hud-activity.js */
// v16.49 (improvement list item 59): the street HUD follows what Polvo is doing.
// - A quiet drive (driving, no race, no wanted level, no job or fare) needs the speed and the radar. After four quiet
//   seconds the status line (health and clock) and the cash and stars step back. A change to cash, health or wanted
//   level, or stopping the car, brings them back for five seconds.
// - A race keeps the same quiet HUD and adds its own panel (place and next turn, scripts/activities_page.js).
// - On foot, with a wanted level, or on a job or fare, everything shows.
// The state is published as body.dataset.activity (foot, drive, race, busy) and the class gr-hud-quiet.
const GRHudActivity=(()=>{
  const QUIET=4000,REVEAL=5000;
  let mode='',signature=null,revealUntil=0,quiet=false;
  function update(now,s){
    const next=!s.driving?'foot':s.busy?'busy':s.race?'race':'drive';
    // What the status shows. Health is rounded so slow regeneration does not keep it awake.
    const sig=[s.cash,Math.round(s.health??100),s.wanted||0].join('|');
    if(signature!==null&&sig!==signature)revealUntil=now+REVEAL;
    signature=sig;
    if(next!==mode){
      if(mode&&(next==='drive'||next==='race'))revealUntil=Math.max(revealUntil,now+QUIET);
      mode=next;document.body.dataset.activity=mode;
    }
    if(s.stopped)revealUntil=Math.max(revealUntil,now+1000);
    const want=(mode==='drive'||mode==='race')&&!s.paused&&now>=revealUntil;
    if(want!==quiet){quiet=want;document.body.classList.toggle('gr-hud-quiet',quiet);}
    return {mode,quiet};
  }
  function reset(){mode='';signature=null;revealUntil=0;if(quiet){quiet=false;document.body.classList.remove('gr-hud-quiet');}}
  return {update,reset,QUIET,REVEAL};
})();


;/* @street-part cash-drop.js */
// Pedestrian cash drops (v16.68). Ariel: "Polvo should see bills fall beside a defeated NPC and collect them by
// walking over them."
// Each street person carries a wallet, rolled once: TUNE.emptyChance of carrying nothing, otherwise a whole number of
// dollars from TUNE.min to TUNE.max. The first time that person is knocked out (on the ground with no health left)
// or killed, the whole wallet becomes one stack of folded bills in the world and the wallet is emptied, so a later
// death, a second knockout or a repeated callback pays nothing. A knockdown that leaves health (a car bump, a shove,
// a blast at the edge) and an ordinary hit do nothing. An empty wallet drops nothing.
// The stack falls from the body's hip to the ground beside it, then rests on walkable ground, lifted to the highest
// ground under its footprint so a slope or a curb cannot bury it, and turns slowly. It belongs to this module, not to
// the person, so it stays when the person is cleaned up. Only the player on foot picks it up, by walking over it:
// the amount is added to the existing cash once, "+$12" flashes in green beside the cash, a short chime plays and
// the stack goes. A stack nobody picks up disappears after TUNE.life seconds and pays nothing.
// The page wires this in through scripts/cash_drop_build.py (cashDropEnv in the page supplies the ground, the
// player, the cash and the sound). Tuning: GRCashDrop.TUNE below. Check: tests/qa_cash_drop.cjs.
const GRCashDrop=(()=>{
  const TUNE={
    emptyChance:.25,    // chance a person carries $0
    min:2,max:25,       // otherwise a whole-dollar amount from min to max, both included
    life:60,            // seconds an unclaimed stack stays in the world
    reach:.9,           // metres from the player's feet to the stack's centre that picks it up
    rise:1.6,           // how far above or below his feet it can be and still be picked up
    side:.75,           // metres from the body to the stack
    fall:.45,           // seconds the bills take to fall from the hip to the ground
    settle:2.5,         // most seconds the stack follows a sliding body before it is laid down
    spin:.9,            // radians a second
    lift:.035,          // metres above the highest ground under the stack
    footprint:.14,      // half width of the stack used to sample the ground under it
    step:.45,           // most height difference from the body to the stack's ground
    stacks:48,          // stacks in the world at once; past this the oldest goes, as if expired
    flash:1.6,          // seconds "+$n" shows beside the cash
    draw:70             // metres within which stacks are drawn
  };
  const drops=[];
  let seq=0,mesh=null,gain=null,gainTimer=0;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function roll(rand=Math.random){
    if(rand()<TUNE.emptyChance)return 0;
    const lo=Math.ceil(TUNE.min),hi=Math.max(lo,Math.floor(TUNE.max));
    return lo+Math.min(hi-lo,Math.floor(rand()*(hi-lo+1)));
  }
  // The wallet is rolled once; a person made without one (crowds, encounters) gets it the first time it is asked for.
  function wallet(p,rand){if(!Number.isInteger(p.wallet))p.wallet=roll(rand);return p.wallet;}
  // Street people only: not officers, not the crew, not a fighter hired on Polvo's side.
  const eligible=p=>!!p&&!p.off&&!p.crew&&!p.heistAlly;
  // Knocked out: on the ground with no health left. A knockdown that leaves health is temporary.
  const defeated=p=>p.mode==='dead'||(p.mode==='down'&&Number.isFinite(p.hp)&&p.hp<=0);
  // Where the stack sits: the highest ground under its footprint, so a slope or a curb edge cannot hide it.
  function restHeight(x,z,y,env){
    let top=-Infinity;const f=TUNE.footprint;
    for(const [dx,dz] of [[0,0],[f,f],[f,-f],[-f,f],[-f,-f]]){
      const g=env.ground(x+dx,z+dz,y+.6);
      if(g!==null&&Number.isFinite(g)&&Math.abs(g-y)<=TUNE.step+.2)top=Math.max(top,g);
    }
    return top===-Infinity?null:top+TUNE.lift;
  }
  // Beside the body, on open walkable ground at about the body's height; failing that any open ground, then the body.
  function place(p,env){
    const by=Number.isFinite(p.y)?p.y:0,right=(p.a||0)+Math.PI/2,spots=[];
    for(const r of [TUNE.side,TUNE.side*1.6])for(let i=0;i<8;i++){
      const a=right+(i%2?-1:1)*Math.ceil(i/2)*Math.PI/4;spots.push([p.x+Math.sin(a)*r,p.z+Math.cos(a)*r]);
    }
    let open=null;
    for(const [x,z] of spots){
      const g=env.ground(x,z,by+.6);
      if(g===null||!Number.isFinite(g)||Math.abs(g-by)>TUNE.step)continue;
      if(env.solid?.(x,z,g)||env.water?.(x,z,g))continue;
      const y=restHeight(x,z,g,env);if(y===null)continue;
      if(!env.walkable||env.walkable(x,z,g))return {x,y,z};
      open??={x,y,z};
    }
    if(open)return open;
    const g=env.ground(p.x,p.z,by+.6),y=g===null?null:restHeight(p.x,p.z,g,env);
    return {x:p.x,y:y??by+TUNE.lift,z:p.z};
  }
  // Moves the wallet into one stack. Returns the stack, or null when nothing was dropped (already paid, empty, not
  // a street person). Safe to call any number of times for the same person.
  function defeat(p,env){
    if(!eligible(p)||p.cashSettled)return null;
    const amount=wallet(p,env.random);
    p.cashSettled=true;p.wallet=0;
    if(amount<=0)return null;
    while(drops.length>=TUNE.stacks)drops.shift();
    const by=Number.isFinite(p.y)?p.y:0,d={id:++seq,amount,x:p.x,y:by+.9,z:p.z,
      a:(env.random||Math.random)()*Math.PI*2,age:0,claimed:false,body:p,laid:false,ground:by,person:p.id};
    follow(d,env,0);drops.push(d);
    env.dropped?.(d);
    return d;
  }
  // While falling, the bills keep beside the (maybe sliding) body; once they land and the body is still, or the body
  // is gone, they are laid on the ground for good and the body is let go.
  function follow(d,env,dt){
    const p=d.body;
    if(p&&!p.gone){
      const right=(p.a||0)+Math.PI/2,x=p.x+Math.sin(right)*TUNE.side,z=p.z+Math.cos(right)*TUNE.side;
      const g=env.ground(x,z,(p.y||0)+.6);
      d.x=x;d.z=z;d.ground=g!==null&&Number.isFinite(g)&&Math.abs(g-p.y)<=TUNE.step?g+TUNE.lift:(p.y||0)+TUNE.lift;
    }
    const k=clamp(d.age/TUNE.fall,0,1),top=(p&&Number.isFinite(p.y)?p.y:d.ground)+.9;
    d.y=top+(d.ground-top)*k*k;
    const still=!p||p.gone||Math.hypot(p.vx||0,p.vz||0)<.3;
    if(k>=1&&(still||d.age>=TUNE.settle)){
      const at=p&&!p.gone?place(p,env):{x:d.x,y:d.ground,z:d.z};
      Object.assign(d,at);d.laid=true;d.body=null;
    }
  }
  function claim(d,env){
    if(d.claimed)return 0;
    d.claimed=true;const i=drops.indexOf(d);if(i>=0)drops.splice(i,1);
    env.credit(d.amount);env.flash?.(d.amount);env.sound?.();
    return d.amount;
  }
  // Each frame: watch for the first knockout or death, let bills fall and settle, pick up, expire.
  function step(dt,env,people){
    if(people)for(const p of people)if(!p.cashSettled&&eligible(p)&&defeated(p))defeat(p,env);
    const who=env.player?.();
    for(let i=drops.length-1;i>=0;i--){
      const d=drops[i];d.age+=dt;
      if(d.age>=TUNE.life){drops.splice(i,1);env.expired?.(d);continue;}
      if(!d.laid){follow(d,env,dt);continue;}
      if(who&&Math.hypot(who.x-d.x,who.z-d.z)<=TUNE.reach&&Math.abs(who.y-d.y)<=TUNE.rise)claim(d,env);
    }
    if(gainTimer>0&&(gainTimer-=dt)<=0&&gain)gain.classList.remove('on');
  }
  // "+$12" beside the cash. The element is made on first use, after the cash in the HUD.
  function flash(amount,doc=globalThis.document){
    const cash=doc?.getElementById?.('cash');if(!cash)return null;
    if(!gain||!gain.isConnected){
      gain=doc.getElementById('cashGain')||doc.createElement('div');gain.id='cashGain';gain.setAttribute?.('aria-live','polite');
      if(gain.parentNode!==cash.parentNode)cash.parentNode.insertBefore(gain,cash.nextSibling);
    }
    gain.textContent='+$'+amount;
    if(Number.isFinite(cash.offsetTop))gain.style.top=cash.offsetTop+'px';
    gain.classList.remove('on');void gain.offsetWidth;gain.classList.add('on');gainTimer=TUNE.flash;
    return gain;
  }
  // A small stack of folded bills: four notes, each turned a little, with a paper band.
  function build(gl){
    const boxes=[],green=[.36,.55,.33],deep=[.25,.42,.24],pale=[.78,.84,.70],band=[.86,.83,.70];
    for(let i=0;i<4;i++){
      const y=.011+i*.019,yaw=[0,.22,-.17,.09][i];
      boxes.push([0,y,0,.085,.009,.05,i%2?deep:green,yaw]);
      boxes.push([.082*Math.cos(yaw),y+.002,-.082*Math.sin(yaw),.006,.0075,.048,pale,yaw]);
    }
    boxes.push([0,.04,0,.02,.041,.053,band,0]);
    const data=[],indices=[];
    for(const [cx,cy,cz,hw,hh,hd,color,yaw] of boxes){
      const c=Math.cos(yaw),s=Math.sin(yaw),turn=([x,y,z])=>[x*c+z*s,y,-x*s+z*c];
      for(const [normal,u,v] of [[[1,0,0],[0,1,0],[0,0,1]],[[-1,0,0],[0,0,1],[0,1,0]],[[0,1,0],[0,0,1],[1,0,0]],
        [[0,-1,0],[1,0,0],[0,0,1]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[0,1,0],[1,0,0]]]){
        const n=data.length/9;
        for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
          const local=[0,1,2].map(i=>[hw,hh,hd][i]*(normal[i]+a*u[i]+b*v[i])),w=turn(local);
          data.push(cx+w[0],cy+w[1],cz+w[2],...turn(normal),...color);
        }
        indices.push(n,n+1,n+2,n,n+2,n+3);
      }
    }
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,12*i);}
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
    return {vao,n:indices.length};
  }
  // Drawn with the weapon program (world-space model matrix, like the supply pickups).
  function draw(gl,uM,eye,time){
    if(!drops.length)return 0;
    mesh??=build(gl);let n=0;
    for(const d of drops){
      if(Math.hypot(d.x-eye[0],d.z-eye[2])>TUNE.draw)continue;
      const a=d.a+time*TUNE.spin,c=Math.cos(a),s=Math.sin(a);
      gl.uniformMatrix4fv(uM,false,[c,0,-s,0,0,1,0,0,s,0,c,0,d.x,d.y,d.z,1]);
      gl.bindVertexArray(mesh.vao);gl.drawElements(gl.TRIANGLES,mesh.n,gl.UNSIGNED_SHORT,0);n++;
    }
    return n;
  }
  function clear(){drops.length=0;}
  return {TUNE,drops,roll,wallet,eligible,defeated,defeat,place,restHeight,step,claim,flash,draw,clear};
})();


;/* @street-part union-mission.js */
// "Shift change" (v16.76): the union hall's mini mission. An original story for the game: the hall's steward needs a
// driver to bring a worker from the axle plant's north gate on Burlingame Ave back to the hall before a meeting. It runs
// on the street with a waypoint and a timer, and pays on arrival in the hall's lot. No real union, plant or person is
// named or described.
//
// v16.85: the steward offers the job when Polvo talks to him inside the hall (scripts/interiors_page.js, person
// 'steward'), and the timer starts when Polvo says yes. Walking out no longer starts it, so the building can be explored
// at any pace. If Benny's ride runs out of time, or the car is wrecked, the player can retry (T or the button) from
// outside the hall with Polvo's sedan parked and the full time.
//
// Places come from content/missions/union-hall.json (doors, start, parking) and content/missions/axle-gate.json (the
// pickup), put in by scripts/union_mission_build.py. The page hands the module its world each frame (unionMissionEnv).
const GRUnionMission=(()=>{
  'use strict';
  const M={"door": [-2645.25, 10.2, 5601.15], "start": [-2645.25, 10.28, 5603.3], "parking": [-2649.9, 10.26, 5607.0], "drive": [-2690.0, 10.08, 5572.0], "pickup": [-2725.58, 8.13, 4704.1]};
  const TUNE={time:240,pickupRadius:11,dropRadius:13,slow:3.2,pay:250,bonusPerSecond:1,bonusMax:100,cooldown:3};
  // The words: the steward (unnamed), Benny (a worker coming off second shift) and Polvo. All original.
  const LINES={
    brief:[['Steward','You must be Ray\'s friend. Polvo, right? Good. I need a driver, not a speech.'],
      ['Steward','Benny\'s coming off second shift at the axle works, and his truck quit on him again.'],
      ['Steward','The meeting starts soon. Bring him from the north gate on Burlingame. Quietly.'],
      ['Polvo','North gate, Benny, back here before the meeting. Easy.']],
    needCar:['Steward','You walked here? Find some wheels, the gate\'s down Burlingame.'],
    pickup:[['Benny','You\'re my ride? Ray says you drive like the road owes you money.'],['Polvo','Seat belt, Benny.']],
    arrive:[['Benny','Made it with time to spare. Coffee\'s on me. Well, on the hall.'],
      ['Steward','Nice work. Here\'s gas money. Come by again, we always need a driver.']],
    late:['Benny','(phone) Forget it, my cousin\'s picking me up. Tell them I\'m sorry.'],
    heat:['Steward','(phone) Cops on your tail? Don\'t bring that to our door. Come back when it\'s quiet.'],
    wrecked:['Steward','(phone) No car, no ride. Come back when you have wheels.'],
    // v16.85: the conversation in the hall, and the retry
    ask:['Steward','Can you do it? The clock starts when you say yes.'],
    go:['Steward','Then the clock is running. Four minutes. Go.'],
    later:['Steward','Suit yourself. If you change your mind, I\'m right here.'],
    again:[['Steward','Back again? Good timing.'],['Steward','Benny\'s truck quit on him again. Same gate, same hurry.']],
    waiting:['Steward','Benny\'s still standing at that gate. Go!'],
    riding:['Steward','Benny\'s in your car? Then bring him to the lot, not to me.'],
    retry:'Shift change · Benny is back at the north gate. Your car is outside.'
  };
  // The two waypoints the mission sets. A save keeps the stage, so a load puts back the matching one (v16.84).
  const STOPS={pickup:'Axle works north gate',return:'Union hall'};
  const RETRY_WAIT=30; // seconds the retry stays on offer
  let state='idle',timer=0,queue=[],gap=0,runs=0,cool=0,hooked=false,last=null,retryT=0;
  const dist=(a,b)=>Math.hypot(a[0]-b.x,a[2]-b.z);
  const active=()=>state==='pickup'||state==='return';
  function routeFor(env){const p=state==='pickup'?M.pickup:M.parking;env.route(p[0],p[2],STOPS[state]);}
  // v16.86: what's said is also kept on Polvo's phone (Pause → Game), so a missed instruction can be read again.
  function note(env,lines){env.note?.('Shift change',lines.map(([who,text])=>who+': '+text));}
  function speak(lines,env){queue=lines.map(([who,text])=>who+': "'+text+'"');gap=0;note(env,lines);}
  function hook(env){
    if(hooked||!window.GRInteriors)return;hooked=true;
    const before=GRInteriors.onTalk;
    GRInteriors.onTalk=(id,who)=>id==='union-hall'&&who==='steward'?talk(env):typeof before==='function'?before(id,who):null;
  }
  // The steward's conversation: the brief, then the question. Yes starts the job (and its timer) right there.
  function talk(env){
    if(env.racing?.())return {lines:[['Steward','Finish your race first. I’ll be here.']]};
    if(state==='pickup')return {lines:[LINES.waiting]};
    if(state==='return')return {lines:[LINES.riding]};
    return {lines:[...(runs>0?LINES.again:LINES.brief.slice(0,3)),LINES.ask],ask:{
      yes:{label:"I'm in",lines:[LINES.brief[3],LINES.go],act:()=>begin(env,true)},
      no:{label:'Not now',lines:[LINES.later]}}};
  }
  function begin(env,quiet=false){
    if(env.racing?.())return;
    state='pickup';timer=TUNE.time;closeRetry(env);if(!quiet)speak(LINES.brief,env);else note(env,[...LINES.brief,LINES.go]);routeFor(env);
  }
  function offerRetry(env){retryT=RETRY_WAIT;env.offerRetry?.(true);}
  function closeRetry(env){if(retryT>0){retryT=0;env.offerRetry?.(false);}}
  // One button: the page puts Polvo outside the hall beside his sedan, with Benny waiting and the full time.
  function retry(env){
    if(retryT<=0||active()||env.racing?.())return false;
    if(!env.retry?.({state:'pickup',timer:TUNE.time}))return false; // the offer stays if Polvo can't be moved yet
    closeRetry(env);queue.push(LINES.retry);return true;
  }
  // A checkpoint holds the stage (Benny waiting at the gate, or riding with Polvo) and the time left, so loading it
  // brings back the job, its timer and its waypoint together. Nothing is saved when no job is running.
  function snapshot(){return active()?{state,timer:Math.max(.1,Math.round(timer*10)/10)}:null;}
  function valid(s){return s==null||(typeof s==='object'&&Object.hasOwn(STOPS,s.state)&&Number.isFinite(s.timer)&&s.timer>0&&s.timer<=TUNE.time);}
  function restore(s,env,completed=runs){
    runs=completed;
    queue=[];gap=0;last=null;cool=0;closeRetry(env);
    if(s&&valid(s)){state=s.state;timer=s.timer;routeFor(env);return true;}
    state='idle';timer=0;env.job(null);return false;
  }
  function leaveFor(env,action){
    if(active()){
      if(!window.confirm?.('Abandon “Shift change” and '+action+'? You’ll lose this fare.'))return false;
      env.route(null);
    }
    restore(null,env);
    return true;
  }
  function end(env,how,line){
    state=how;env.job(null);env.route(null);cool=TUNE.cooldown;
    if(line)speak([line],env);
    if(line===LINES.late||line===LINES.wrecked)offerRetry(env);
  }
  function step(dt,env){
    hook(env);
    // subtitles one after another, about three seconds each
    gap-=dt;if(queue.length&&gap<=0){env.subtitle(queue.shift(),3000);gap=3.1;}
    cool=Math.max(0,cool-dt);
    if(retryT>0&&(retryT-=dt)<=0){retryT=0;env.offerRetry?.(false);}
    const p=env.player();if(!p)return;
    if(retryT>0&&p.wanted>0)closeRetry(env); // no fresh start with the police after you
    if(state!=='pickup'&&state!=='return')return;
    if(p.wanted>0)return end(env,'failed',LINES.heat);
    timer-=dt;
    if(timer<=0)return end(env,'failed',LINES.late);
    const t=Math.ceil(timer)+' s';
    if(p.foot){
      if(state==='pickup'&&!queue.length&&last!=='car'){last='car';speak([LINES.needCar],env);}
      env.job('Shift change · Get a car · '+t);return;
    }
    last=null;
    if(p.wrecked)return end(env,'failed',LINES.wrecked);
    if(state==='pickup'){
      const d=dist(M.pickup,p);
      env.job('Shift change · Pick up Benny at the axle works gate · '+Math.round(d)+' m · '+t);
      if(d<TUNE.pickupRadius&&Math.abs(p.v)<TUNE.slow){
        state='return';speak(LINES.pickup,env);env.door();routeFor(env);
      }
    }else{
      const d=dist(M.parking,p);
      env.job('Shift change · Bring Benny to the union hall · '+Math.round(d)+' m · '+t);
      if(d<TUNE.dropRadius&&Math.abs(p.v)<TUNE.slow){
        const pay=TUNE.pay+Math.min(TUNE.bonusMax,Math.floor(timer*TUNE.bonusPerSecond));
        env.credit(pay);env.cash();env.door();runs++;
        end(env,'done',null);speak(LINES.arrive,env);env.paid?.();
        globalThis.GRRadio?.news('union_hall_mission');
        queue.push('Shift change complete · $'+pay);
      }
    }
  }
  return {step,begin,talk,retry,snapshot,valid,restore,leaveFor,TUNE,LINES,STOPS,places:M,get state(){return state;},get timer(){return timer;},get runs(){return runs;},
    get active(){return active();},get retryOpen(){return retryT>0;}};
})();

