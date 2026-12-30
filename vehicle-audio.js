// Original engine and tire voices. All samples are made at the game's AudioContext rate.
// The player's car and audible traffic can share the native-rate buffer bank per context.
const GRVehicleAudio = (() => {
  const fleet={
    motorbike:['twin',1400,9200,47,.93], bmx:['chain',180,950,9,.32],
    hatch:  ['four', 840,5800,39,.95], sedan: ['six', 720,5100,40,1],
    cruiser:['eight',650,4900,43,1.04],police:['eight',710,5500,46,1.08],
    taxi:   ['six', 680,4600,39,.97],  wagon: ['six', 700,4900,38,.98],
    van:    ['six', 660,4250,33,1.02], truck: ['diesel',650,3550,29,1.1],
    classic:['old', 625,4450,34,1.1],  wreck: ['worn',790,3600,21,.89],
    fullsize:['muscle',560,4500,44,1.30],
    // The crew's cars (v16.57): Ray's and T-Cup's small fours, Furbz's V6 coupe, Angel's V8 pickup.
    ray93:  ['four', 780,5900,40,.92], tcup93:['four',770,5600,42,.89],
    furbz95:['six',  700,5200,41,1.02], angel95:['eight',620,4700,42,1.12],
    swat04: ['diesel',640,3600,31,1.14]
  };
  // Cylinder count, per-bank unevenness, exhaust resonance and intake resonance.
  const families={twin:[2,.34,350,1260],four:[4,.09,260,700],six:[6,.08,240,640],eight:[8,.26,215,590],
    diesel:[6,.33,245,900],old:[8,.38,190,510],worn:[4,.57,285,760],muscle:[8,.22,222,500]};
  // A big cross-plane V8 through open pipes. Each bank fires unevenly (two close, a gap, one, a gap), which is
  // the burble; `bank` is one pipe's share of the eight firings. `second` lifts the octave above the exhaust
  // note so the rumble still carries on a small speaker, `rasp` is the torn edge on each firing, `idle` holds
  // the exhaust up at low revs, `growl` keeps some of the open-throttle bark in the idle, and `open` is how
  // much louder it gets when the throttle opens.
  const voices={muscle:{bank:[1,.42,1,1,.42,1,.42,.42],second:.66,rasp:[.20,.30],idle:.075,growl:.045,open:1.45}};
  const banks=new WeakMap(),caps=[.208,.356,.546,.783,1.05];
  const clamp=(v,l=0,h=1)=>Math.min(h,Math.max(l,v)),mix=(a,b,t)=>a+(b-a)*t;
  const finite=(v,f=0)=>Number.isFinite(+v)?+v:f;
  const smooth=(lo,hi,x)=>{const t=clamp((x-lo)/(hi-lo));return t*t*(3-2*t);};
  // Headroom at the shared 0.5 effects master leaves the original radio intelligible.
  const engineMix=.316,tireMix=.531,launchMix=.631;
  const tau=Math.PI*2;
  function generator(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;};}
  function engineBuffer(ctx,name,intake){
    const [cyl,uneven,exhaust,intakeHz]=families[name],sr=ctx.sampleRate||44100,voice=voices[name];
    // Twelve complete crank revolutions at 1,200 RPM. The waveform table and the
    // firing accents wrap together, so even a slow idle has no splice pulse.
    const length=Math.round(.6*sr),buffer=ctx.createBuffer(1,length,sr),data=buffer.getChannelData(0);
    const ntab=2048,shape=new Float32Array(ntab),base=10*cyl,body=intake?intakeHz:exhaust;
    for(let k=1;k<=27;k++){
      const freq=k*base,centre=Math.log(freq/body),formant=Math.exp(-centre*centre/(intake?.50:.38));
      const second=Math.exp(-Math.pow(Math.log(freq/(body*2.0)),2)/.24);
      const a=(intake?.53:.82)*Math.pow(k,-(intake?.65:.97))*(.18+formant+(voice?voice.second:.28)*second);
      const ph=.35*Math.sin(k*1.62+.1*cyl)+(intake?.23:.04);
      for(let i=0;i<ntab;i++)shape[i]+=a*Math.sin(tau*k*i/ntab+ph);
    }
    let energy=0,mean=0,grit=0;
    const random=voice?generator(intake?48611:27143):null,soften=1-Math.exp(-tau*1500/sr),rasp=voice?voice.rasp[intake?1:0]:0;
    for(let i=0;i<length;i++){
      const phase=i/length,crank=phase*12,fire=crank*cyl/2;
      const wobble=uneven*.024*Math.sin(tau*crank/2)+.004*Math.sin(tau*phase);
      const p=(fire+wobble+1)*ntab,j=Math.floor(p),f=p-j;
      let pulse=mix(shape[j%ntab],shape[(j+1)%ntab],f);
      if(voice){
        // This firing's weight, eased in from the last one over its first sixth, and a burst of noise that is
        // silent at each firing's edge (so the loop's end meets its start in silence).
        const n=Math.floor(fire),part=fire-n,bank=voice.bank,w=mix(bank[(n+bank.length-1)%bank.length],bank[n%bank.length],smooth(0,.16,part));
        grit+=soften*(random()-grit);
        pulse=pulse*w+rasp*3.2*grit*Math.pow(.5-.5*Math.cos(tau*part),3)*bank[n%bank.length];
      }
      const bankBeat=1+uneven*(.55*Math.cos(tau*crank/2)+.35*Math.sin(tau*crank));
      const bodyTone=intake?.06:.16;
      const sample=pulse*bankBeat+bodyTone*Math.sin(tau*crank)+bodyTone*.30*Math.sin(tau*crank*2);
      data[i]=sample;energy+=sample*sample;mean+=sample;
    }
    const scale=(intake?.30:.32)/Math.sqrt(energy/length);mean/=length;
    for(let i=0;i<length;i++)data[i]=Math.tanh((data[i]-mean)*scale);
    return buffer;
  }
  function rubberBuffer(ctx,kind){
    const sr=ctx.sampleRate||44100,loop=kind==='friction',dur=loop?.72:kind==='launch'?.185:.118;
    const n=Math.ceil(dur*sr),buffer=ctx.createBuffer(1,n,sr),data=buffer.getChannelData(0);
    const rand=generator(kind==='friction'?13773:kind==='launch'?23997:9841);
    let phase=0,high=0,low=0,wander=0;
    const a=1-Math.exp(-tau*480/sr),b=1-Math.exp(-tau*2840/sr),w=1-Math.exp(-tau*18/sr);
    for(let i=0;i<n;i++){
      const t=i/sr,u=i/n,noise=rand();high+=b*(noise-high);low+=a*(noise-low);wander+=w*(noise-wander);
      const hz=loop?870+150*Math.sin(tau*u*2)+66*Math.sin(tau*u*5)+290*wander
        :kind==='launch'?1470-660*u+110*Math.sin(Math.PI*u)+130*wander
        :480-198*u+50*Math.cos(Math.PI*3*u);
      phase+=tau*hz/sr;
      const hiss=(high-low)*1.85;
      const rubber=.55*Math.sin(phase)+.19*Math.sin(phase*2+.4)+.11*Math.sin(phase*3+.7);
      if(loop)data[i]=.48*hiss+(.12+.07*Math.sin(tau*u*3))*rubber;
      else if(kind==='launch')data[i]=(.48*rubber+.46*hiss)*smooth(0,.08,u)*(1-smooth(.26,1,u));
      else data[i]=(.41*rubber+.31*hiss)*smooth(0,.1,u)*(1-smooth(.19,1,u));
    }
    if(loop){
      // Cross the final grain into the first. Store the blend at the end and
      // start the loop after the matching opening grain.
      const grain=Math.round(.024*sr);
      for(let j=0;j<grain;j++)data[n-grain+j]=mix(data[n-grain+j],data[j],j/(grain-1));
    }
    return buffer;
  }
  function roadWash(ctx){
    // Band-limited tire and air noise. One shared, seamless half-second loop.
    const sr=16000,n=9600,overlap=320,rng=generator(90311);
    const buf=ctx.createBuffer(1,n,sr),data=buf.getChannelData(0),head=new Float32Array(overlap);
    let bass=0,mid=0,air=0;
    for(let i=0;i<n+overlap;i++){
      const x=rng(); bass+=.037*(x-bass);mid+=.22*(x-mid);air+=.56*(x-air);
      const v=(mid-bass)*1.32+(air-mid)*.36;
      if(i<overlap)head[i]=v;
      else if(i<n)data[i-overlap]=v;
      else {const j=i-n;data[n-overlap+j]=mix(v,head[j],j/(overlap-1));}
    }
    return buf;
  }
  function bicycleLoop(ctx,mechanical){
    const rate=ctx.sampleRate||44100,n=Math.round(rate*.5),buf=ctx.createBuffer(1,n,rate),data=buf.getChannelData(0),random=generator(9110);
    let low=0,last=0;
    for(let i=0;i<n;i++){
      const t=i/rate,noise=random();
      if(mechanical){
        // Freewheel: nine short, bright ticks per loop. Nothing below about 2 kHz, so it cannot read as a motor.
        const since=((t*18)%1)/18,edge=noise-last;last=noise;
        data[i]=(.55*Math.sin(2*Math.PI*3600*since)+.45*edge)*Math.exp(-since*1500)*.5;
      }else{low+=.035*(noise-low);data[i]=low*1.1;}          // tyres and moving air: a soft hush
    }
    return buf;
  }
  function sample(ctx,key){
    let bank=banks.get(ctx);if(!bank){bank=new Map();banks.set(ctx,bank);}
    if(bank.has(key)){const value=bank.get(key);bank.delete(key);bank.set(key,value);return value;}
    const [kind,part]=key.split('/');
    const value=kind==='chain'?bicycleLoop(ctx,part==='load'):key==='pass'?roadWash(ctx):part?engineBuffer(ctx,kind,part==='load'):rubberBuffer(ctx,kind);
    if(bank.size>=15)bank.delete(bank.keys().next().value);
    bank.set(key,value);return value;
  }
  function create(ctx,output){
    let voice=null,retiring=null,disposed=false,gear=0,rpm=0,shift=0,load=0;
    let lastGas=0,lastSpeed=0,launchWindow=0,launchCool=0,brakeCool=0,brakeArmed=false,first=true;
    const shots=new Set();
    function lane(key,bus,label){
      const src=ctx.createBufferSource(),amp=ctx.createGain();amp.gain.value=0;
      src.buffer=sample(ctx,key);src.loop=true;
      if(key==='friction')src.loopStart=.024;
      src.connect(amp);amp.connect(bus);return {src,amp,label};
    }
    function stopBank(bank,t,hard){
      if(!bank)return;
      if(hard)bank.bus.disconnect();
      else {bank.bus.gain.cancelScheduledValues(t);bank.bus.gain.setTargetAtTime(0,t,.016);}
      let remaining=bank.lanes.length;
      for(const l of bank.lanes){
        l.src.onended=()=>{l.src.disconnect();l.amp.disconnect();if(!--remaining){bank.bus.disconnect();if(retiring===bank)retiring=null;}};
        try{l.src.stop(t+(hard?0:.105));}catch{}
      }
    }
    function reset(){gear=0;rpm=0;shift=0;load=0;lastGas=0;lastSpeed=0;launchWindow=0;launchCool=0;brakeCool=0;brakeArmed=false;first=true;}
    function release(hard){
      const t=ctx.currentTime;
      if(hard&&retiring){stopBank(retiring,t,true);retiring=null;}
      if(voice){
        if(retiring)stopBank(retiring,t,true);
        const old=voice;voice=null;stopBank(old,t,hard);retiring=hard?null:old;
      }
      if(hard)for(const shot of shots){shot.amp.disconnect();try{shot.src.stop(t);}catch{}}
      reset();
    }
    function start(name,model,t,initialRPM){
      const bus=ctx.createGain();bus.gain.value=0;bus.connect(output);
      bus.gain.setTargetAtTime(1,t,.022);
      const lanes=[lane(name+'/body',bus,'body'),lane(name+'/load',bus,'load'),lane('friction',bus,'tires')];
      for(const l of lanes){if(l.label!=='tires')l.src.playbackRate.value=initialRPM/1200;l.src.start(t);}
      voice={model,bus,lanes};rpm=initialRPM;
    }
    function shot(kind,level,t){
      if(shots.size>=3)return;
      const src=ctx.createBufferSource(),amp=ctx.createGain();src.buffer=sample(ctx,kind);amp.gain.value=level;
      src.connect(amp);amp.connect(voice.bus);const record={src,amp};shots.add(record);
      src.onended=()=>{src.disconnect();amp.disconnect();shots.delete(record);};src.start(t);
    }
    function update(dt,u={}){
      if(disposed)return;
      if(!u.active||ctx.state==='closed'){if(voice)release(false);return;}
      if(ctx.state!=='running')return;
      const t=ctx.currentTime,step=clamp(finite(dt),0,.13),model=fleet[u.model]?u.model:'sedan';
      const [family,idleRPM,redline,maxSpeed,bodyLevel]=fleet[model],top=Math.max(8,finite(u.top,maxSpeed)),character=voices[family];
      const v=finite(u.speed),speed=Math.abs(v),gas=clamp(finite(u.gas)),brake=clamp(finite(u.brake)),hand=clamp(finite(u.hand));
      const accel=finite(u.accel),slip=clamp(finite(u.slip)),burn=clamp(finite(u.burnout)),power=clamp(finite(u.power,1));
      const cough=clamp(finite(u.cough));          // v16.48 (item 47): a damaged engine cuts out for a moment
      const reversing=v<-.25||(Math.abs(v)<=.25&&u.direction<0);
      const service=gas&&brake?Math.min(gas,brake):reversing?gas:brake;
      const drive=clamp((reversing?brake:gas)-service);
      if(!voice||voice.model!==model){if(voice)release(false);start(family,model,t,idleRPM);}
      if(model==='bmx'){
        // A bicycle has no engine voice: tyre hush that grows with speed, freewheel ticks only while coasting, brake rub.
        const [rubber,chain,brakes]=voice.lanes,rolling=clamp(speed/9),coasting=drive<.05&&speed>1.2;
        rubber.src.playbackRate.setTargetAtTime(.6+.8*rolling,t,.08);rubber.amp.gain.setTargetAtTime(.10*rolling+.06*clamp((speed-8.5)/4),t,.08);
        chain.src.playbackRate.setTargetAtTime(clamp(.55+speed*.1,.55,1.9),t,.09);
        chain.amp.gain.setTargetAtTime(coasting?.07*clamp(speed/4):0,t,.05);
        brakes.amp.gain.setTargetAtTime(.16*service*rolling,t,.045);
        lastGas=gas;lastSpeed=speed;first=false;return;
      }
      if(first&&speed>2&&!reversing){while(gear<caps.length-1&&speed>top*caps[gear]*.82)gear++;}
      if(reversing){gear=0;shift=0;}
      else if(gear<caps.length-1&&speed>top*caps[gear]*(.74+.19*drive)){gear++;shift=1;}
      else if(gear>0&&speed<top*caps[gear-1]*(.54+.065*drive)){gear--;shift=.48;}
      const revRatio=clamp(speed/(reversing?Math.min(9,top*.24):top*caps[gear]),0,1.06);
      const moving=smooth(.1,2.5,speed);
      const targetLoad=drive*(.44+.43*moving+.13*clamp((reversing?-accel:accel)/5))*power;
      load=mix(load,targetLoad,1-Math.exp(-step*(targetLoad>load?9:5)));
      const targetRPM=idleRPM+(redline-idleRPM)*Math.max(burn*.76,revRatio*(.74+.19*load)+.13*load);
      rpm=mix(rpm,targetRPM,1-Math.exp(-step*(targetRPM>rpm?5.9:7.1)));
      shift*=Math.exp(-step*9);
      const rpmRate=rpm/1200*(1-.16*cough),rev=clamp((rpm-idleRPM)/(redline-idleRPM));
      const [body,intake,tires]=voice.lanes;
      body.src.playbackRate.setTargetAtTime(rpmRate,t,.03);intake.src.playbackRate.setTargetAtTime(rpmRate,t,.03);
      body.amp.gain.setTargetAtTime(engineMix*bodyLevel*(.135+.155*rev+.05*load+(character?character.idle*(1-rev):0))*(1-.15*shift)*(1-.8*cough),t,cough>.05?.012:.035);
      intake.amp.gain.setTargetAtTime(engineMix*(character?character.open:1)*(.025+.40*load+.12*rev+.16*burn+(character?character.growl*(1-rev):0))*(1-.52*shift)*(1-.85*cough),t,cough>.05?.012:.027);
      if(u.pass>0&&!voice.wash){
        voice.wash=lane('pass',voice.bus,'passing tires');
        voice.lanes.push(voice.wash);voice.wash.src.start(t);
      }
      if(voice.wash){
        voice.wash.src.playbackRate.setTargetAtTime(finite(u.passRate,1),t,.10);
        voice.wash.amp.gain.setTargetAtTime(.62*clamp(finite(u.pass)),t,.07);
      }
      const decel=clamp((reversing?accel:-accel)/9.5);
      const braking=service*smooth(.45,8,speed)*(.32+.68*decel);
      const friction=Math.max(braking*.89,slip,hand*smooth(2,13,speed)*.84);
      const grip=clamp(finite(u.grip,1),.45,1.2);
      tires.src.playbackRate.setTargetAtTime(.70+.36*smooth(0,24,speed)+.15*friction,t,.055);
      tires.amp.gain.setTargetAtTime(tireMix*(.61*friction)*(.45+.55*grip),t,friction<.04?.040:.050);
      launchCool=Math.max(0,launchCool-step);brakeCool=Math.max(0,brakeCool-step);
      if(gas>.72&&lastGas<=.72&&speed<1.15&&!brake&&!hand&&!reversing)launchWindow=.85;
      if(gas<.50||brake>.16||hand>.20||reversing)launchWindow=0;
      if(launchWindow>0){
        launchWindow-=step;
        if(speed>=1.05&&speed<4.6&&accel>2.05&&speed>lastSpeed&&launchCool===0){
          if(!u.traffic)shot('launch',launchMix*.64*grip*(.70+.30*clamp(accel/6)),t);
          launchCool=1.35;launchWindow=0;
        }
      }
      if(service>.30&&speed>2.6&&decel>.18)brakeArmed=true;
      if(brakeArmed&&service>.15&&lastSpeed>.42&&speed<=.42&&brakeCool===0){
        if(!u.traffic)shot('stop',tireMix*.37*grip,t);
        brakeCool=1.0;brakeArmed=false;
      }
      if(service<.12||reversing)brakeArmed=false;
      lastGas=gas;lastSpeed=speed;first=false;
    }
    return {update,silence:()=>{if(!disposed)release(true);},dispose:()=>{if(!disposed){release(true);disposed=true;}}};
  }
  return {create,sampleFor:sample};
})();
