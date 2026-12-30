const GRActivities=(()=>{
  let banner,marker,previous='';
  const R=GRWorld.race;
  function install(panel,game){
    const section=document.createElement('details'),heading=document.createElement('summary');
    section.id='freeRoamActivities';heading.textContent='Crew & races';section.append(heading);
    const crewTitle=document.createElement('h3'),crewBox=document.createElement('div');
    crewTitle.textContent='Crew';section.append(crewTitle,crewBox);
    const raceTitle=document.createElement('h3'),select=document.createElement('select'),score=document.createElement('p'),actions=document.createElement('div');
    raceTitle.textContent='Races';select.setAttribute('aria-label','Race or time trial');
    for(const race of R.tracks.values())select.add(new Option(race.name,race.id));
    score.className='sub';actions.className='actions';section.append(raceTitle,select,score,actions);
    const start=document.createElement('button'),leave=document.createElement('button'),recover=document.createElement('button');
    start.textContent='Line up';leave.textContent='Leave race';recover.textContent='Recover at checkpoint';actions.append(start,recover,leave);
    const fares=document.createElement('div');section.append(fares);
    panel.querySelector('#activityRows').append(section);
    function refresh(){
      crewBox.replaceChildren();const near=game.world.members().filter(p=>!p.riding&&game.world.onFoot()&&Math.hypot(p.x-game.world.actor().x,p.z-game.world.actor().z)<12&&Math.abs((p.y||0)-(game.world.actor().y||0))<3);
      for(const c of GRContent.crew){
        const recruited=GRWorld.roster.has(c.key);
        if(!recruited&&!near.some(p=>p.crew.key===c.key))continue;
        const b=document.createElement('button');b.textContent=(recruited?'Dismiss ':'Recruit ')+c.name;
        b.onclick=()=>{if(recruited){game.world.release(c.key);GRWorld.dismiss(c.key);}else GRWorld.enlist(c.key);refresh();};crewBox.append(b);
      }
      if(!crewBox.childElementCount){const p=document.createElement('p');p.className='sub';p.textContent='Meet the crew on foot outside Polvo’s house on Sheridan.';crewBox.append(p);}
      fares.replaceChildren();
      for(const job of game.world.fareOptions?.()||[]){
        const b=document.createElement('button'),running=game.world.fare===job;
        b.textContent=(running?'End ':'Start ')+job.label;
        b.onclick=()=>{if(running)game.world.stopFare();else game.world.chooseFare(job);panel.close();};
        fares.append(b);
      }
      const best=R.best(select.value,game.view),track=R.tracks.get(select.value);
      score.textContent=(track.type==='race'?'One rival':'Solo time trial')+' · '+(track.total/1000).toFixed(2)+' km'+(best?' · Best '+R.clock(best):'')+'. Line up takes you to the start in a car.';
      start.disabled=!!R.current;leave.hidden=!R.current;recover.hidden=!R.current;
      recover.disabled=!R.current||R.current.count>0||R.current.recovering;
      if(R.current)score.textContent='Recover at your last gate, or the grid before gate 1. The timer and rival keep their progress. Wrecks are repaired. Only clean runs set a best time.';
    }
    select.onchange=refresh;section.addEventListener('toggle',refresh);
    start.onclick=()=>{
      if(R.current)return;
      const d=R.tracks.get(select.value),pose=R.sample(d,0);
      if(!game.world.stage(pose)){panel.querySelector('output').textContent='Race not started. Your current activity continues.';return;}
      R.begin(d.id);panel.close();
    };
    recover.onclick=async()=>{
      const out=panel.querySelector('output');recover.disabled=true;out.textContent='Checking the checkpoint…';
      try{
        const moved=await R.recover((poses,valid)=>game.world.recover(poses,valid),()=>panel.open);
        if(!panel.open)return;
        if(moved){out.textContent='';panel.close();}
        else out.textContent='Checkpoint unavailable. Try again when the road is clear.';
      }catch{if(panel.open)out.textContent='Could not load the checkpoint. Your race is still in progress.';}
      finally{if(panel.open)refresh();}
    };
    leave.onclick=()=>{R.cancel();refresh();panel.close();};
    banner=document.createElement('div');banner.id='raceTiming';banner.hidden=true;
    marker=document.createElement('div');marker.id='raceGate';marker.hidden=true;marker.setAttribute('aria-hidden','true');
    const style=document.createElement('style');style.textContent=`
    #freeRoamActivities{margin:10px 0;padding:8px 0;border-block:1px solid #46584a}
    #freeRoamActivities summary{cursor:pointer;color:#f0cb84;font-weight:650}#freeRoamActivities button{margin:3px}
    #freeRoamActivities select{width:100%}
    /* v16.49 (item 59): the race panel sits in the top band between the radar and the status, out of the road ahead
       and away from the thumbs. Place first, then the next turn, then gate and time. */
    #raceTiming{position:fixed;pointer-events:none;z-index:6;top:calc(max(8px,env(safe-area-inset-top)) + 2px);left:50%;transform:translateX(-50%);color:#fff4db;background:#13281de8;border-bottom:2px solid #edc366;padding:5px 12px 6px;border-radius:4px;font:600 14px/1.25 system-ui;max-width:min(440px,46vw);width:max-content;text-align:center;font-variant-numeric:tabular-nums;display:flex;align-items:center;gap:10px}
    #raceTiming .racePlace{font:700 26px/1 'Anton',Impact,'Arial Narrow',sans-serif;letter-spacing:.04em;color:#ffd77a}
    #raceTiming .racePlace small{font-size:13px;color:#e9dcc2;margin-left:1px}
    #raceTiming .raceNext{display:flex;flex-direction:column;align-items:flex-start;text-align:left;min-width:0}
    #raceTiming .raceTurn{font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
    #raceTiming .raceMeta{font-size:12px;color:#d9cdb5}
    #raceTiming.raceNote{display:block;font-size:15px}
    @media (max-width:560px){#raceTiming{top:calc(max(8px,env(safe-area-inset-top)) + 126px);max-width:min(330px,84vw)}}
    #raceGate{position:fixed;pointer-events:none;z-index:3;transform:translate(-50%,-100%);border:3px solid #ffe29a;border-bottom:3px dashed #fff4d6;background:linear-gradient(0deg,#ffbd3d65,transparent 55%);box-sizing:border-box;box-shadow:0 0 7px #ffbc4380}
    #raceTiming[hidden],#raceGate[hidden]{display:none}
    `;document.head.append(style);document.body.append(banner,marker);return refresh;
  }
  const ORDINAL=['','1st','2nd','3rd'];
  function hud(player){
    if(!banner)return;
    const s=R.current;let txt=R.result?.text||'',parts=null;
    if(s){
      const g=R.gate(),dx=g[0]-player.x,dz=g[2]-player.z,d=Math.hypot(dx,dz);
      const rel=Math.atan2(Math.sin(Math.atan2(dx,-dz)-player.h),Math.cos(Math.atan2(dx,-dz)-player.h));
      const dir=Math.abs(rel)<.35?'↑':Math.abs(rel)>2.65?'↓':rel>0?'→':'←';
      const turn=s.count>0?'':globalThis.GRRaceGates?.hint(player)||'';
      const time=R.clock(Math.floor(s.elapsed*10)/10).slice(0,-1),gates='Gate '+(s.next+1)+'/'+s.track.gates.length;
      if(s.count>0)txt='Starting in '+Math.ceil(s.count);
      else{
        const stand=R.standing?.(player,globalThis.GRRaceGates?.progress?.(player)),next=turn?(turn[0].toUpperCase()+turn.slice(1)).replace(/ in 0 m$/,' now'):'Next gate';
        parts=[stand?ORDINAL[stand.place]+'/'+stand.of:'',next+' · '+dir+' '+Math.round(d)+' m',gates+' · '+time+(s.recoveries?' · Assisted':'')];
        txt=parts.join(' · ');
      }
    }
    if(txt!==previous){
      previous=txt;
      if(parts){
        const place=document.createElement('b'),next=document.createElement('span'),turnEl=document.createElement('span'),meta=document.createElement('span');
        place.className='racePlace';next.className='raceNext';turnEl.className='raceTurn';meta.className='raceMeta';
        if(parts[0]){const [n,of]=parts[0].split('/'),small=document.createElement('small');small.textContent='/'+of;place.textContent=n;place.append(small);}
        turnEl.textContent=parts[1];meta.textContent=parts[2];next.append(turnEl,meta);
        banner.replaceChildren(...(parts[0]?[place]:[]),next);banner.classList.remove('raceNote');
      }else{banner.textContent=txt;banner.classList.add('raceNote');}
    }
    banner.hidden=!txt;if(!s)marker.hidden=true;
    document.body.classList.toggle('gr-racing',!!s);
  }
  function project(vp){
    if(!marker)return;const g=R.gate();if(!g){marker.hidden=true;return;}const [x,y,z]=g;
    const w=vp[3]*x+vp[7]*y+vp[11]*z+vp[15],sx=vp[0]*x+vp[4]*y+vp[8]*z+vp[12],sy=vp[1]*x+vp[5]*y+vp[9]*z+vp[13];
    // Within 90 m the street view's gate stands across the road; the box is only a far-off beacon.
    if(w<2||Math.abs(sx/w)>1.12||Math.abs(sy/w)>1.1||globalThis.GRRaceGates&&w<90){marker.hidden=true;return;}
    const size=Math.max(12,Math.min(innerWidth*.42,innerHeight*R.current.track.radius*1.5/w));
    marker.hidden=false;Object.assign(marker.style,{left:((sx/w+1)*50)+'%',top:((1-sy/w)*50)+'%',width:size+'px',height:Math.max(10,size*.4)+'px'});
  }
  function drawCourse(ctx,x,z,range){
    const s=R.current;if(!s)return;const g=R.gate(),r=s.track;
    ctx.save();ctx.strokeStyle='#edca71';ctx.lineWidth=.65;ctx.setLineDash([2.6,1.7]);ctx.beginPath();
    const begin=s.next?r.gates[s.next-1]:0,end=r.gates[s.next];
    for(let i=begin;i<=end;i++){const p=r.points[i];if(i===begin)ctx.moveTo(p[0],p[2]);else ctx.lineTo(p[0],p[2]);}ctx.stroke();ctx.setLineDash([]);
    if(Math.hypot(x-g[0],z-g[2])<range){ctx.beginPath();ctx.arc(g[0],g[2],r.radius,0,2*Math.PI);ctx.fillStyle='#efbd4e44';ctx.fill();ctx.lineWidth=1;ctx.stroke();}
    ctx.restore();
  }
  return {install,hud,project,drawCourse};
})();
