// Occasional, distant outdoor sounds. Each context keeps at most one active source.
const GRDistrictAudio=(()=>{
  const parkAt=(x,z)=>(x-1045)**2+(z+1310)**2<260**2||(x+1080)**2+(z-3040)**2<140**2;
  function create(ctx,output){
    const clips=new Map();let voice=null,tail=null,wait=2,enabled=true;
    function sound(kind){
      if(clips.has(kind))return clips.get(kind);
      const rate=12000,seconds=kind==='bird'?.83:kind==='yard'?2.2:2.9;
      const buffer=ctx.createBuffer(1,Math.ceil(seconds*rate),rate),pcm=buffer.getChannelData(0);
      let phase=0,noise=0,low=0,seed=8594;
      for(let i=0;i<pcm.length;i++){
        const t=i/rate,u=t/seconds;
        seed=(Math.imul(1664525,seed)+1013904223)>>>0;
        noise+=(seed/2147483648-1-noise)*.23;
        low+=(noise-low)*.06;
        const envelope=Math.sin(Math.PI*u)**2;
        if(kind==='bird'){
          const tick=t<.27?t:t-.39,part=tick/.25;
          if(part<0||part>1)continue;
          phase+=(t<.27?1740:2120)*(1+.2*Math.sin(Math.PI*part))*2*Math.PI/rate;
          pcm[i]=.16*Math.sin(phase)*Math.sin(Math.PI*part)**2;
        }else if(kind==='yard'){
          pcm[i]=envelope*(.06*Math.sin(t*2*Math.PI*86)+.06*Math.sin(t*2*Math.PI*129)+.32*low);
        }else{
          pcm[i]=envelope*(.35*low+.06*noise)*(.8+.2*Math.cos(t*4.9));
        }
      }
      clips.set(kind,buffer);return buffer;
    }
    function stop(){
      if(voice){voice.onended=null;try{voice.stop();}catch{}voice.disconnect();tail.disconnect();voice=tail=null;}
      wait=Math.max(wait,2.6);
    }
    function update(dt,p,onFoot){
      if(!enabled||!p||!(dt>0)||ctx.state==='suspended'||typeof GRPlayArea==='undefined'||!ctx.createBuffer)return;
      wait-=dt;if(wait>0||voice)return;
      const district=GRPlayArea.district(p.x,p.z).id;
      const kind=parkAt(p.x,p.z)||district==='zoo'?'bird':district==='industrial'?'yard':['downtown','eastown','midtown'].includes(district)?'city':'bird';
      wait=(kind==='bird'?8:12)+Math.random()*14;
      const src=ctx.createBufferSource(),amp=ctx.createGain();
      src.buffer=sound(kind);src.playbackRate.value=.92+Math.random()*.16;
      amp.gain.value=(kind==='bird'?.17:.27)*(onFoot?1:.26);
      src.connect(amp);amp.connect(output);voice=src;tail=amp;
      src.onended=()=>{src.disconnect();amp.disconnect();if(voice===src)voice=tail=null;};
      src.start();
    }
    return {update,stop,dispose(){enabled=false;stop();clips.clear();}};
  }
  return {create};
})();

// Player and passing vehicles share the vehicle trim, upstream of the effects master.
const GRRoadAudio=(()=>{
  function create(ctx,effects){
    const trim=ctx.createGain();
    let level=1,owner=null,alive=false;
    trim.gain.value=level;trim.connect(effects);
    const player=GRVehicleAudio.create(ctx,trim),traffic=GRTrafficAudio.create(ctx,trim);
    const surroundings=GRDistrictAudio.create(ctx,effects);
    // v16.89 (update 27): the docks, the club and the arena crowd, by place and hour
    const places=globalThis.GRPlaceSounds?.create(ctx,effects)??null;
    function volume(percent=100){
      const next=Math.min(1.5,Math.max(0,percent/100));
      if(!Number.isFinite(next)||next===level)return;
      level=next;trim.gain.setTargetAtTime(level,ctx.currentTime,.035);
    }
    function stopEngines(){
      if(!alive)return;
      player.silence();traffic.silence();owner=null;alive=false;
    }
    function update(dt,listener,cars,weatherGrip,driver,name,power,gas,brake,hand,volumePercent,vehicle=driver,onFoot=!driver){
      volume(volumePercent);surroundings.update(dt,listener,onFoot);
      places?.update(dt,listener,onFoot,typeof daylight!=='undefined'?daylight.hour:12,globalThis.GRPlaceLife?.arena?.state);
      if(!level){stopEngines();return;}
      alive=true;
      traffic.update(dt,cars,listener,{grip:weatherGrip,onFoot});
      const nextOwner=driver?vehicle:null;
      if(owner&&owner!==nextOwner)player.silence();
      owner=nextOwner;
      if(!driver)return;
      player.update(dt,{active:power>0,model:name,speed:listener.v,gas,brake,hand,cough:vehicle?.cough||0,
        direction:driver.gear,top:GRDrive.profile(name).top,power,accel:driver.forwardAccel,
        slip:driver.tireSlip,burnout:driver.burnout,grip:driver.surfaceGrip??weatherGrip});
    }
    function silence(){surroundings.stop();places?.silence();stopEngines();}
    function dispose(){silence();surroundings.dispose();places?.dispose();player.dispose();traffic.dispose();trim.disconnect();}
    return {update,silence,dispose,volume,places};
  }
  return {create};
})();
