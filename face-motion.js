// Rest-space landmarks, in metres. The clothing, hair and eyewear use separate materials.
const GRFaces = (() => {
  const rigs = {
    office_worker: [1.5665, 1.5060, .0302, .022], young_man: [1.7395, 1.6721, .0326, .022],
    polvo: [1.6802, 1.6174, .0372, .031], angel: [1.6872, 1.6128, .0395, .034],
    los: [1.6709, 1.5988, .0372, .028], furbz: [1.6756, 1.6128, .0395, .025],
    juan: [1.6802, 1.6128, .0395, .026], ray: [1.6849, 1.6244, .0395, .025],
    't-cup': [1.6686, 1.6012, .0395, .029]
  };
  function profile(family,layers) {
    const points=rigs[family];
    if(!points)return {points:[0,0,0,0],skin:-1};
    const atlas=family==='office_worker'||family==='young_man'?254:layers.indexOf(family==='polvo'?'polvo_47':family+'_0');
    return {points,skin:atlas};
  }

  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
  const noise=x=>{const n=Math.sin(x*57.237+19.83)*17634.43;return n-Math.floor(n);};
  function blinkAt(t,seed) {
    // One blink per irregular window. The closing phase is faster than the reopening.
    const cycle=4.1+noise(seed+3)*1.6, time=t+noise(seed+31)*cycle;
    const block=Math.floor(time/cycle), pos=time-block*cycle-.35-noise(seed+block*.93)*(cycle-1.35);
    const lid=age=>age<0||age>.185?0:age<.064?ease(age/.064):1-ease((age-.064)/.121);
    return Math.max(lid(pos),noise(seed+block+10)>.88?lid(pos-.255):0);
  }
  // One quick blink: closing is faster than reopening.
  const pulse=age=>age<0||age>.185?0:age<.064?ease(age/.064):1-ease((age-.064)/.121);
  // v16.39 (improvement list item 7): short reactions the cast can be told apart by. A grin waits until the face is
  // actually drawn (a friend riding in the car is not), within a time limit.
  function react(p,kind,now,{amount=1,open=0,seconds=4,delay=0,limit=40}={}){
    if(!p)return;
    p.faceReact={kind,amount,open,seconds,delay,start:null,end:null,expires:now+limit};
  }
  // At the end of a race the friends riding along react: Angel grins whatever the result, the others smile at a
  // win or a personal best.
  let lastFinish=null;
  function finish(result,crew,now){
    if(!result){lastFinish=null;return;}
    if(result===lastFinish)return;
    lastFinish=result;
    const won=/^1st place|Personal best/.test(result.text||'');
    crew.forEach((p,i)=>{
      const angel=p?.m?.fam==='angel'||p?.crew?.key==='angel';
      if(angel)react(p,'grin',now,{amount:1,open:.13,seconds:5.5,delay:.2});
      else if(won)react(p,'grin',now,{amount:.55,open:0,seconds:3.4,delay:.45+.2*i});
    });
  }
  // Polvo looks at someone he is about to pass, a quick turn of the head that comes back before he draws level.
  // Returns the head turn for this frame (radians, + toward his left).
  function passGlance(p,now,speed,groups){
    if(p.passGlance&&now-p.passGlance.start>1.05)p.passGlance=null;
    if(!p.passGlance&&speed>1.1&&now>=(p.passScan||0)&&now-(p.passLast??-9)>1.8){
      p.passScan=now+.12;
      const sn=Math.sin(p.a),cs=Math.cos(p.a),reach=2.2+1.1*Math.min(speed,7);
      const seen=p.passSeen??=new Map();let best=null,nearest=Infinity;
      for(const group of groups)for(const o of group||[]){
        if(!o||o===p||o.riding||o.gone||o.mode==='dead')continue;
        const dx=o.x-p.x,dz=o.z-p.z,ahead=dx*sn+dz*cs,side=dx*cs-dz*sn;
        if(ahead<1||ahead>reach||Math.abs(side)<.35||Math.abs(side)>2.6||Math.abs((o.y||0)-(p.y||0))>1.6)continue;
        if((seen.get(o)??-99)>now-6||ahead>=nearest)continue;
        nearest=ahead;best=o;
      }
      if(best){
        if(seen.size>48)for(const [o,t] of seen)if(t<now-6)seen.delete(o);
        seen.set(best,now);p.passGlance={o:best,start:now};p.passLast=now;p.faceBlinkAt=now+.03;
      }
    }
    const g=p.passGlance;if(!g)return 0;
    const t=now-g.start,envelope=ease(t/.16)*(1-ease((t-.55)/.32));
    const raw=Math.atan2(g.o.x-p.x,g.o.z-p.z)-p.a,angle=Math.atan2(Math.sin(raw),Math.cos(raw));
    return envelope*Math.max(-.8,Math.min(.8,angle));
  }
  function voice(p,now,durations,shapes) {
    if(!p)return;
    let end=.02;
    p.faceBeats=durations.map((len,i)=>{const beat={start:end,len,round:shapes[i]};end+=len+.03;return beat;});
    p.faceStart=now;p.faceEnd=now+end;
  }
  function line(p,text,ms,warm=false) {
    if(!p)return;
    const now=performance.now()/1000;
    if(warm)p.faceWarm=now+Math.min(3.2,ms/1000);
    if(now<(p.faceEnd||0))return;
    const words=text.replace(/^[^:]{1,24}:\s*/,'').trim().split(/\s+/);
    const beats=[];let end=.04;
    for(let i=0;i<words.length;i++){
      const word=words[i],count=Math.max(1,Math.min(3,(word.toLowerCase().match(/[aeiouy]+/g)||[]).length));
      for(let j=0;j<count;j++){const len=.105+.055*noise(p.id+i*.73+j);beats.push({start:end,len,round:/[ou]/i.test(word)?.82:.24});end+=len+.025;}
      end+=/[.!?,;:]$/.test(word)?.17:.045;
    }
    const scale=Math.min(1,(ms/1000-.08)/Math.max(.1,end));
    for(const beat of beats){beat.start*=scale;beat.len*=scale;}
    p.faceStart=now;p.faceBeats=beats;p.faceEnd=now+end*scale;
  }
  function sample(p,now,dt,distance=0) {
    if(distance>=28||p.mode==='dead')return 0;
    const id=p.id||0,seed=id+1;
    const clip=p.clip, idle=clip==='Talk'||clip==='PhoneCall', hurt=clip==='Hit'||clip==='Startle';
    // A startle starts with a blink. Los blinks twice and sets his jaw: mouth shut, brow down, for over a second.
    if(clip!==p._faceClip){if(hurt&&p._faceClip!=='Hit'&&p._faceClip!=='Startle')p.faceStartle=now;p._faceClip=clip;}
    const startled=now-(p.faceStartle??-99),steel=p.m?.fam==='los'&&startled>=0&&startled<1.45;
    let jaw=0,round=0;
    if(now<(p.faceEnd||0) && (p.mode!=='chat' || p.lineI===0)){
      const t=now-p.faceStart;
      for(const b of p.faceBeats){const f=(t-b.start)/b.len;if(f<0)break;if(f<=1){jaw=Math.sin(Math.PI*Math.pow(f,.82))*.88;round=b.round;break;}}
    } else if(idle && p.mode!=='chat') {
      const t=now+noise(seed)*19;
      const phrase=ease((Math.sin(t*1.87)+.24)*3);
      jaw=phrase*.49*Math.pow(.5+.5*Math.sin(t*19+Math.sin(t*4.7)),1.5);
      round=.46+.28*Math.sin(t*9.8);
    }
    const run=clip==='Flee'||clip==='Run'&&p.mode==='flee';
    const effort=p.faceEffort||0;
    p.faceEffort=effort+((run?1:0)-effort)*(1-Math.exp(-(run?3.8:1.9)*Math.max(0,dt)));
    const breath=p.faceEffort*(.20+.15*Math.sin(4.7*now+seed));
    jaw=Math.max(jaw,breath,hurt&&!steel?.27:0);
    if(steel&&now>=(p.faceEnd||0))jaw=0;
    // v16.40 (item 10): breathing hard after a fight, each friend on his own rhythm.
    const winded=globalThis.GRAfterAction?.breath(p,now);if(winded)jaw=Math.max(jaw,winded.amount*(.1+.12*(.5+.5*winded.cycle)));
    let grin=0;const r=p.faceReact;
    if(r){
      if(r.start==null){if(now>r.expires)p.faceReact=null;else{r.start=now+r.delay;r.end=r.start+r.seconds;}}
      if(p.faceReact&&r.start!=null){
        if(now>r.end)p.faceReact=null;
        else if(now>=r.start){grin=r.amount*ease((now-r.start)/.3)*(1-ease((now-r.end+.7)/.7));jaw=Math.max(jaw,r.open*grin/r.amount);}
      }
    }
    const warm=now<(p.faceWarm||0)||clip==='Wave'?.56:clip==='Listen'||clip==='Nod'?.18:0;
    let brow=warm-(hurt?.8:clip==='Guard'?.56:run?.32:0);
    if(steel)brow=Math.min(brow,-.72*(1-ease((startled-1.0)/.45)));
    else if(grin>0&&!hurt)brow=Math.max(brow,grin);
    const k=1-Math.exp(-11*Math.max(0,dt));p.faceMood=(p.faceMood||0)+(brow-(p.faceMood||0))*k;
    const fade=1-ease((distance-9)/19), value=x=>Math.round(clamp(x)*63);
    const lid=Math.max(blinkAt(now,seed),pulse(startled),steel?pulse(startled-.27):0,pulse(now-(p.faceBlinkAt??-9)));
    return value(jaw*fade)+64*value(lid*fade)+4096*value(round)+262144*(32+Math.round(31*p.faceMood*fade));
  }
  return Object.freeze({profile,voice,line,sample,blinkAt,react,finish,passGlance});
})();
