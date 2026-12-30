// Two reusable civilian engine voices, mixed at the listener in world metres.
// Both renderers feed the same traffic cars after their simulation step.
const GRTrafficAudio=(()=>{
  const radius=54, retainMetres=5;
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  function create(ctx,master){
    const slots=[];
    let wait=0,disposed=false,previousListener=null;
    function target(param,value,time){
      param.cancelScheduledValues(ctx.currentTime);
      param.setTargetAtTime(value,ctx.currentTime,time);
    }
    function makeSlot(){
      const gain=ctx.createGain(),pan=ctx.createStereoPanner?.();
      gain.gain.value=0;
      if(pan){gain.connect(pan);pan.connect(master);}else gain.connect(master);
      const slot={gain,pan,engine:GRVehicleAudio.create(ctx,gain),car:null,level:0,side:0,lastSpeed:null,held:false};
      slots.push(slot);return slot;
    }
    function clear(slot){
      if(!slot.car)return;
      slot.engine.silence();target(slot.gain.gain,0,.025);
      slot.car=null;slot.distance=null;slot.lastSpeed=null;slot.level=0;slot.held=false;
    }
    function silence(){
      for(const slot of slots)clear(slot);
      previousListener=null;wait=0;
    }
    function distance(c,p){
      const dy=Number.isFinite(p.y)&&Number.isFinite(c.y)?(c.y-p.y)*1.65:0;
      return Math.hypot(c.x-p.x,c.z-p.z,dy);
    }
    function select(cars,p){
      const ranked=[];
      for(const c of cars){
        if(!c||!Number.isFinite(c.x)||!Number.isFinite(c.z)||!Number.isFinite(c.v)||c.hp===0||c.wreck)continue;
        const d=distance(c,p);
        if(d>=radius)continue;
        const held=slots.some(s=>s.car===c);
        // Avoid replacing an audible engine for a one-metre change of order.
        ranked.push({c,rank:d-(held?retainMetres:0)});
      }
      ranked.sort((a,b)=>a.rank-b.rank);
      const wanted=ranked.slice(0,2).map(o=>o.c);
      for(const slot of slots)if(slot.car&&!wanted.includes(slot.car))clear(slot);
      for(const car of wanted){
        if(slots.some(s=>s.car===car))continue;
        const slot=slots.find(s=>!s.car)||makeSlot();
        // A previous occupant may still be fading out. Prime the engine at zero gain.
        slot.gain.gain.cancelScheduledValues(ctx.currentTime);
        slot.gain.gain.setValueAtTime(0,ctx.currentTime);
        slot.car=car;slot.distance=null;slot.lastSpeed=null;slot.level=0;
      }
    }
    function update(dt,cars,listener,options={}){
      if(disposed)return;
      if(!(dt>0)||dt>.5||!Number.isFinite(listener?.x)||!Number.isFinite(listener?.z)||
         !Array.isArray(cars)||!cars.length||ctx.state==='suspended'||ctx.state==='closed'||
         (typeof document!=='undefined'&&document.hidden)){silence();return;}
      if(previousListener&&Math.hypot(listener.x-previousListener.x,listener.z-previousListener.z)>24)silence();
      if(!previousListener)previousListener={x:listener.x,z:listener.z};
      previousListener.x=listener.x;previousListener.z=listener.z;
      wait-=dt;
      if(wait<=0||slots.some(s=>s.car&&(!cars.includes(s.car)||s.car.hp===0||s.car.wreck))){
        select(cars,listener);wait=.12;
      }
      for(const slot of slots){
        const car=slot.car;if(!car)continue;
        const d=distance(car,listener);
        if(d>=radius||!Number.isFinite(d)){clear(slot);wait=0;continue;}
        const held=!!car.doorHold, speed=held?0:Math.max(0,car.v);
        const raw=slot.lastSpeed===null||held!==slot.held?NaN:(speed-slot.lastSpeed)/dt;
        // The fleet accelerates at 2.5 and brakes at 6.8 metres per second squared.
        // Instant changes at route ends, transfers and first observations have no tire event.
        const measured=Number.isFinite(raw)&&raw>=-7.25&&raw<=3.1;
        const accel=measured?raw:0;
        const brake=measured&&!held&&car.braking&&speed>.15?clamp(-accel/6.8,0,1):0;
        let gas=0;
        if(measured&&!held&&!car.stopped&&brake<.06){
          gas=accel>.12?clamp(.20+.70*accel/2.5,0,.92):speed>.45?clamp(.13+speed*.009,.13,.33):0;
        }
        slot.lastSpeed=speed;slot.held=held;
        // Radial speed changes the colour of the passing noise. A parked car cannot
        // trigger it when the listener walks past. Height separates a bridge from the road.
        const radial=slot.distance==null?0:clamp((slot.distance-d)/dt,-32,32);
        slot.distance=d;
        const range=clamp(1-d/32,0,1), motion=clamp((speed-3)/12,0,1);
        const pass=options.onFoot&&!held?motion*range*range*(3-2*range):0;
        slot.engine.update(dt,{active:true,traffic:true,pass,passRate:clamp(1+radial/110,.76,1.25),model:car.model,speed,gas,brake,hand:0,accel,
          slip:0,burnout:false,grip:Number.isFinite(options.grip)?options.grip:1});
        const q=1-d/radius,falloff=q*q*(3-2*q);
        const engineLevel=.18+.14*clamp(speed/16,0,1);
        const dy=Number.isFinite(listener.y)&&Number.isFinite(car.y)?Math.abs(car.y-listener.y):0;
        const level=engineLevel*falloff/(1+.07*Math.max(0,dy-2));
        if(Math.abs(level-slot.level)>.002){target(slot.gain.gain,level,.065);slot.level=level;}
        if(slot.pan){
          const dx=car.x-listener.x,dz=car.z-listener.z,h=Number.isFinite(listener.h)?listener.h:0;
          const side=.70*(dx*Math.cos(h)+dz*Math.sin(h))/Math.max(3.5,Math.hypot(dx,dz));
          if(Math.abs(side-slot.side)>.02){target(slot.pan.pan,side,.09);slot.side=side;}
        }
      }
    }
    function dispose(){
      if(disposed)return;
      silence();disposed=true;
      for(const s of slots){s.engine.dispose();s.gain.disconnect();s.pan?.disconnect();}
      slots.length=0;
    }
    return {update,silence,dispose};
  }
  return {create};
})();
