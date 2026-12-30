/* Free-roam systems shared by both renderers. Positions are world metres. */
const GRWorld=(()=>{
  const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  const pose=(x,y,z,h)=>({x,y,z,h});
  const dist=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
  const clock=t=>{const cs=Math.floor(Math.max(0,t)*100);return Math.floor(cs/6000)+':'+String(Math.floor(cs/100)%60).padStart(2,'0')+'.'+String(cs%100).padStart(2,'0');};
  let simTime=0,revision=0;
  const damaged=new Map(),cells=new Map(),cell=(x,z)=>Math.floor(x/48)+','+Math.floor(z/48);
  function forget(id){
    const rec=damaged.get(id);if(!rec)return;
    const key=cell(rec.prop.x,rec.prop.z),bucket=cells.get(key);bucket.delete(id);if(!bucket.size)cells.delete(key);
    damaged.delete(id);revision++;
  }
  function breakProp(prop,direction=0,age=0){
    if(!prop||typeof prop.id!=='string'||!Object.hasOwn(GRContent.props,prop.kind)||![prop.x,prop.z,prop.y].every(Number.isFinite)||damaged.has(prop.id))return false;
    if(damaged.size>=384)forget(damaged.keys().next().value);
    const key=cell(prop.x,prop.z);if(!cells.has(key))cells.set(key,new Set());
    cells.get(key).add(prop.id);damaged.set(prop.id,{prop:{...prop},start:simTime-age,direction:Number.isFinite(direction)?direction:0});
    revision++;return true;
  }
  const props={break:breakProp,broken:id=>damaged.has(id),get revision(){return revision;},
    eachBroken(fn){for(const {prop,start,direction} of damaged.values())fn(prop,simTime-start,direction);},
    near(x,z,r,fn){for(let i=Math.floor((x-r)/48);i<=Math.floor((x+r)/48);i++)for(let j=Math.floor((z-r)/48);j<=Math.floor((z+r)/48);j++){
      for(const id of cells.get(i+','+j)||[]){const d=damaged.get(id);if(Math.hypot(x-d.prop.x,z-d.prop.z)<=r)fn(d.prop,simTime-d.start,d.direction);}
    }}
  };

  const roster=new Map(), spawnKeys=new Set(GRContent.crew.map(d=>d.key));
  function enlist(key){if(!spawnKeys.has(key)||roster.has(key))return false;roster.set(key,{riding:false,cooldown:0});return true;}
  function dismiss(key){return roster.delete(key);}
  // Single file where the way is narrow (v16.34, improvement list item 42). Friends walk to spots beside and behind
  // Polvo. Where he passes through a gate, a gap between parked cars or any opening under NARROW m wide, the trail of
  // his footsteps is marked narrow; a friend with narrow trail between him and Polvo walks the trail instead, GAP m
  // behind the one ahead, waiting his turn, and spreads back to his spot once the narrow part is behind him.
  const TRAIL={pts:[]},TRAIL_STEP=.4,TRAIL_KEEP=70,GAP=1.35,NARROW=2.1,ON_TRAIL=2.5;
  function freeWidth(x,z,y,h,ops){
    const rx=Math.cos(h),rz=Math.sin(h);let left=0,right=0;
    for(const d of [.45,.8,1.15]){if(ops.stand(x-rx*d,z-rz*d,y)==null)break;left=d;}
    for(const d of [.45,.8,1.15]){if(ops.stand(x+rx*d,z+rz*d,y)==null)break;right=d;}
    return left+right;
  }
  function track(actor,driving,ops){
    const P=TRAIL.pts;
    if(driving){P.length=0;return;}
    const last=P[P.length-1],step=last?Math.hypot(actor.x-last.x,actor.z-last.z):Infinity;
    if(last&&step>6){P.length=0;}   // a jump (a cutscene, a respawn): start again
    else if(last&&step<TRAIL_STEP)return;
    const prev=P[P.length-1],h=prev?Math.atan2(actor.x-prev.x,-(actor.z-prev.z)):actor.h||0,y=actor.y||0;
    // Fences are thin, so look across the way every 10 cm of the step just taken.
    let narrow=false;const n=prev?Math.max(1,Math.ceil(Math.hypot(actor.x-prev.x,actor.z-prev.z)/.1)):1;
    for(let i=1;i<=n&&!narrow;i++){const t=i/n,x=prev?prev.x+(actor.x-prev.x)*t:actor.x,z=prev?prev.z+(actor.z-prev.z)*t:actor.z;narrow=freeWidth(x,z,y,h,ops)<NARROW;}
    P.push({x:actor.x,z:actor.z,y,s:prev?prev.s+Math.hypot(actor.x-prev.x,actor.z-prev.z):0,narrow});
    if(P.length>TRAIL_KEEP)P.shift();
  }
  // Where a friend should walk while the way is narrow, or null to keep to his spot.
  function fileTarget(p,member,key){
    const P=TRAIL.pts;member.trail=null;if(P.length<2)return null;
    let at=-1,best=ON_TRAIL;
    for(let i=P.length-1;i>=0;i--){const d=Math.hypot(P[i].x-p.x,P[i].z-p.z);if(d<best){best=d;at=i;}}
    if(at<0)return null;
    let narrow=false;for(let i=at;i<P.length;i++)if(P[i].narrow){narrow=true;break;}
    member.trail=P[at].s;if(!narrow)return null;
    // His place in the file: friends further along the trail go first.
    const keys=[...roster.keys()];let rank=0;
    for(const [k,m] of roster)if(k!==key&&m.trail!=null&&!m.riding&&(m.trail>member.trail||(m.trail===member.trail&&keys.indexOf(k)<keys.indexOf(key))))rank++;
    const want=P[P.length-1].s-(rank+1)*GAP,behind=want-P[at].s;
    if(behind<.15&&best<.6)return {x:p.x,z:p.z,wait:true};   // in his place: wait his turn
    let i=at;while(i+1<P.length&&P[i+1].s<=want+.05&&P[i+1].s-P[at].s<2)i++;
    if(i===at&&best<.35)return {x:p.x,z:p.z,wait:true};
    return {x:P[i].x,z:P[i].z,speed:behind>3?5.9:Math.max(1.2,Math.min(3.8,1.1+behind*.9))};
  }
  // Seats (v16.34, improvement list item 43). With door spots from the view (ops.doors: one per passenger seat, front
  // passenger first), each friend holds a seat of his own and, once Polvo's car has stopped, walks to that seat's door,
  // round the car if he has to. If the door is blocked (a parked car, a wall) he uses the nearest door he can reach.
  // He gets in at the door, or after BOARD_WAIT seconds of trying if he is within reach of the car, so boarding never
  // stalls. He gets out by the door he used. Without door spots (the overhead view) friends hop in when close, as before.
  const BOARD_WAIT=5,STOPPED=1.5,AT_DOOR=.6,CLEAR=.45,exits=new Map();
  function reserve(member,key,seats){
    const taken=new Set();for(const [k,m] of roster)if(k!==key&&m.seat!=null)taken.add(m.seat);
    if(member.seat!=null&&member.seat<seats&&!taken.has(member.seat))return member.seat;
    for(let i=0;i<seats;i++)if(!taken.has(i))return i;
    return null;
  }
  function doorFor(p,seat,spots,ops,y){
    const own=spots[seat];if(own&&ops.stand(own.x,own.z,y)!=null)return seat;
    let best=null,bd=Infinity;
    for(const [i,d] of spots.entries()){if(ops.stand(d.x,d.z,y)==null)continue;const g=Math.hypot(d.x-p.x,d.z-p.z);if(g<bd){bd=g;best=i;}}
    return best;
  }
  // The next point on the way to a door: straight there if the line clears the car, else round the nearer end.
  function towardDoor(p,door,box){
    if(!box)return door;
    const f=[Math.sin(box.h),-Math.cos(box.h)],r=[Math.cos(box.h),Math.sin(box.h)];
    const cz=box.cz||0,local=(x,z)=>{const dx=x-box.x,dz=z-box.z;return [dx*r[0]+dz*r[1],dx*f[0]+dz*f[1]-cz];};
    const world=(lx,lz)=>({x:box.x+r[0]*lx+f[0]*(lz+cz),z:box.z+r[1]*lx+f[1]*(lz+cz)});
    const clear=(a,b)=>{const n=Math.max(2,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.25));
      for(let i=1;i<n;i++){const [lx,lz]=local(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n);if(Math.abs(lx)<box.hw+.12&&Math.abs(lz)<box.hl+.12)return false;}return true;};
    if(clear(p,door))return door;
    const [px]=local(p.x,p.z),[dx]=local(door.x,door.z),mine=px<0?-1:1,theirs=dx<0?-1:1;
    let best=null,cost=Infinity;
    for(const end of [1,-1]){
      const a=world(mine*(box.hw+CLEAR),end*(box.hl+CLEAR)),b=world(theirs*(box.hw+CLEAR),end*(box.hl+CLEAR));
      const c=Math.hypot(a.x-p.x,a.z-p.z)+Math.hypot(b.x-a.x,b.z-a.z)+Math.hypot(door.x-b.x,door.z-b.z);
      if(c<cost){cost=c;best=clear(p,b)?b:a;}
    }
    return best;
  }
  function crewStep(p,actor,driving,dt,ops){
    const member=roster.get(p.crew.key);if(!member)return false;
    const key=p.crew.key,slot=[...roster.keys()].indexOf(key), side=(slot%2?1:-1)*(1.15+.28*Math.floor(slot/2)),back=2.25+Math.floor(slot/2)*1.35;
    const px=actor.x+Math.cos(actor.h)*side-Math.sin(actor.h)*back,pz=actor.z+Math.sin(actor.h)*side+Math.cos(actor.h)*back;
    member.cooldown=Math.max(0,member.cooldown-dt);
    if(ops.stand)track(actor,driving,ops);
    const riders=[...roster.values()].filter(m=>m.riding).length,seats=ops.seats?.()??3,level=Math.abs((p.y||0)-(actor.y||0))<2;
    const canBoard=driving&&Math.abs(actor.v||0)<4&&dist(p,actor)<4.8&&level&&riders<seats;
    const board=()=>{member.riding=true;member.walk=0;exits.clear();p.riding=true;p.x=actor.x;p.z=actor.z;p.y=actor.y||0;return true;};
    if(driving&&member.riding)return board();
    if(driving){
      const car=ops.doors?.()||null,doors=car?.spots||null;
      if(doors&&doors.length){
        const seat=Math.abs(actor.v||0)<STOPPED&&level&&dist(p,actor)<16?reserve(member,key,Math.min(seats,doors.length)):null;
        if(seat!=null){
          member.seat=seat;member.walk=(member.walk||0)+dt;
          const door=doorFor(p,seat,doors,ops,actor.y||0);member.door=door;
          if(door==null){if(canBoard)return board();}   // every door blocked: in from close by, as before
          else{
            const d=doors[door],gap=Math.hypot(d.x-p.x,d.z-p.z);
            if(gap<AT_DOOR||(member.walk>BOARD_WAIT&&dist(p,actor)<4.8))return board();
            const next=towardDoor(p,d,car.box),speed=gap>4?3.8:Math.min(2.4,1+gap*.6);
            ops.step(p,next.x,next.z,speed,dt);ops.animate(p,speed>3.7?'Run':'Walk',dt);
            const turn=Math.atan2(Math.sin(p.want-p.a),Math.cos(p.want-p.a));p.a+=clamp(turn,-dt*5.5,dt*5.5);
            p.riding=false;return true;
          }
        }else if(!member.riding){member.seat=null;member.door=null;member.walk=0;}
      }else if(canBoard)return board();
    }
    if(member.riding||member.restore){
      // Rejoin only at a valid standing position on the same level: by the door he got in at first, a step along the
      // car for a second friend out of the same door.
      let found=false;
      const car=member.door!=null&&!driving?ops.doors?.():null,door=car?.spots?.[member.door];
      const spots=[];
      if(door){const k=exits.get(member.door)||0,f=[Math.sin(car.box.h),-Math.cos(car.box.h)],along=[0,-.8,.8][Math.min(k,2)];
        exits.set(member.door,k+1);spots.push([door.x+f[0]*along-px,door.z+f[1]*along-pz]);}
      for(const [dx,dz] of spots.concat([[0,0],[1,0],[-1,0],[0,2],[0,-2],[2,2],[-2,-2]])){
        const ground=ops.stand(px+dx,pz+dz,actor.y||0);
        if(ground!=null){p.x=px+dx;p.z=pz+dz;p.y=ground;found=true;break;}
      }
      if(!found){p.riding=true;return true;}
      member.riding=false;member.restore=false;member.seat=null;member.door=null;member.walk=0;
      if(![...roster.values()].some(m=>m.riding))exits.clear();
    }
    p.riding=false;
    const foe=!driving&&ops.foe?.(p);
    let tx=px,tz=pz;
    if(foe){tx=foe.x;tz=foe.z;member.trail=null;}
    else if(!driving&&ops.stand){
      const f=fileTarget(p,member,key);
      if(f){
        if(!f.wait){ops.step(p,f.x,f.z,f.speed,dt);ops.animate(p,f.speed>3.7?'Run':'Walk',dt);}
        else ops.animate(p,'Idle',dt);
        const turn=Math.atan2(Math.sin(p.want-p.a),Math.cos(p.want-p.a));p.a+=clamp(turn,-dt*5.5,dt*5.5);
        return true;
      }
    }
    const distance=Math.hypot(tx-p.x,tz-p.z), stop=foe?1.45:.85;
    if(member.pending){
      member.pending.time-=dt;
      if(member.pending.time<=0){const target=member.pending.target;member.pending=null;if(target===foe&&distance<2.0)ops.hit(p,foe);}
    }
    if(foe&&distance<1.85&&member.cooldown===0){ops.swing?.(p);member.pending={target:foe,time:.2};member.cooldown=1.2;}
    const hitPose=foe&&member.cooldown>.68;
    if(distance>stop&&!hitPose){const speed=distance>5?5.9:Math.min(3.8,1.1+distance*.48);ops.step(p,tx,tz,speed,dt);ops.animate(p,speed>3.7?'Run':'Walk',dt);}
    else{if(foe)p.want=Math.atan2(tx-p.x,tz-p.z);ops.animate(p,hitPose?'Point':'Idle',dt);}
    const turn=Math.atan2(Math.sin(p.want-p.a),Math.cos(p.want-p.a));p.a+=clamp(turn,-dt*5.5,dt*5.5);
    return true;
  }

  const tracks=new Map();
  for(const def of GRContent.activities.races){
    let total=0;const cumulative=[0],points=def.points;
    for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i];total+=Math.hypot(b[0]-a[0],b[2]-a[2]);cumulative.push(total);}
    tracks.set(def.id,{...def,cumulative,total});
  }
  // v16.49 (improvement list item 53): crew racers drive the course their own way, so a player can learn who is
  // ahead without a name on screen. Each racer's line and speed are worked out once per course, a metre at a time:
  // the corner speed from its grip and the corner's radius (a wider line adds to the radius), then braking back from
  // each corner at its own rate (and some metres early), then accelerating out at its own rate. The car's brake
  // lights come on wherever its speed is falling. Angel brakes early, turns in tight and is first back on the power;
  // Los brakes late and hard and swings wide through the corner. The name is only given with the result.
  const RACERS=GRContent.activities.racers||{},plans=new Map(),STEP=1;
  function planFor(track,key){
    const id=track.id+'/'+key;if(plans.has(id))return plans.get(id);
    const R=RACERS[key];if(!R)return null;
    const n=Math.floor(track.total/STEP)+1,heading=[],turn=new Float32Array(n),wide=new Float32Array(n),lateral=new Float32Array(n),speed=new Float32Array(n);
    for(let i=0;i<n;i++)heading.push(sample(track,i*STEP).h);
    const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),bend=(i,w)=>{const a=Math.max(0,i-w),b=Math.min(n-1,i+w);return wrap(heading[b]-heading[a])/((b-a)*STEP||1);};
    // Signed curvature (positive turns right): over 6 m for the corner speed, and smoothed over 14 m either side
    // (a raised-cosine window) for the line, so a wide line swings out before the corner and comes back after it.
    const step=[],smooth=new Float32Array(n),W=14;let peak=1e-6;
    for(let i=0;i<n;i++){turn[i]=bend(i,6);step.push(i+1<n?wrap(heading[i+1]-heading[i])/STEP:0);}
    for(let i=0;i<n;i++){let sum=0,weight=0;for(let j=-W;j<=W;j++){const q=i+j;if(q<0||q>=n)continue;const w=1+Math.cos(Math.PI*j/(W+1));sum+=w*step[q];weight+=w;}smooth[i]=sum/weight;peak=Math.max(peak,Math.abs(smooth[i]));}
    for(let i=0;i<n;i++){
      // A wide line is out for the whole corner; a tight one only cuts in round the apex.
      const k=smooth[i],share=Math.min(1,Math.abs(k)/peak),out=(R.wide||0)*share,cut=(R.inside||0)*share**3;
      wide[i]=out-cut;                                         // metres to the outside of the turn (negative: inside)
      lateral[i]=-Math.sign(k)*(out-cut);                      // the same, as metres to the right of the course line
      const r=Math.abs(turn[i])>1e-4?1/Math.abs(turn[i]):1e9;
      speed[i]=Math.min(R.topSpeed,Math.sqrt(R.lateralGrip*Math.max(2,r+(R.line||0))));
    }
    for(let i=n-2;i>=0;i--)speed[i]=Math.min(speed[i],Math.sqrt(speed[i+1]**2+2*R.brake*STEP));
    if(R.brakeEarly){const copy=Float32Array.from(speed),w=Math.round(R.brakeEarly/STEP);for(let i=0;i<n;i++)for(let j=1;j<=w&&i+j<n;j++)speed[i]=Math.min(speed[i],copy[i+j]);}
    speed[0]=0;
    for(let i=1;i<n;i++)speed[i]=Math.min(speed[i],Math.sqrt(speed[i-1]**2+2*R.accel*STEP));
    const plan={key,turn,wide,lateral,speed,n,lap:0};
    for(let i=1;i<n;i++)plan.lap+=STEP/Math.max(.5,(speed[i]+speed[i-1])/2);
    plans.set(id,plan);return plan;
  }
  const at=(plan,array,d)=>{const f=clamp(d/STEP,0,plan.n-1),i=Math.min(plan.n-2,Math.floor(f)),t=f-i;return array[i]+(array[i+1]-array[i])*t;};
  // Where the racer's car is: the course point pushed to the outside of the turn by its line.
  function racerPose(track,plan,d){
    const p=sample(track,d);
    if(!plan)return p;
    // The offset is taken square to the course's direction over 8 m, not to its last segment: the course turns a
    // corner in two 4 m segments, and an offset square to each would jump round the corner point.
    const push=d=>{const q=sample(track,d),a=sample(track,d-4),b=sample(track,d+4),h=Math.atan2(b.x-a.x,a.z-b.z),o=at(plan,plan.lateral,d);
      return [q.x+Math.cos(h)*o,q.z+Math.sin(h)*o];};   // right of heading h is (cos h, sin h)
    const [x,z]=push(d),[x2,z2]=push(Math.min(track.total,d+1.5));
    return {...p,x,z,h:Math.hypot(x2-x,z2-z)>.01?Math.atan2(x2-x,z-z2):p.h};
  }
  let current=null,result=null,rivalTurn=0;
  function sample(r,d){
    d=clamp(d,0,r.total);let lo=0,hi=r.points.length-1;
    while(hi-lo>1){const m=(hi+lo)>>1;if(r.cumulative[m]<=d)lo=m;else hi=m;}
    const a=r.points[lo],b=r.points[hi],t=(d-r.cumulative[lo])/(r.cumulative[hi]-r.cumulative[lo]||1);
    return pose(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,Math.atan2(b[0]-a[0],a[2]-b[2]));
  }
  function begin(id){
    const track=tracks.get(id);if(!track)return null;
    const start=sample(track,0);
    const rivals=(track.rivals||[]).filter(k=>RACERS[k]),racer=track.type==='race'&&rivals.length?rivals[rivalTurn++%rivals.length]:null;
    current={track,next:0,count:3,elapsed:0,recoveries:0,past:{...start},rivalDistance:track.cumulative[track.rivalStartPoint||0],rivalFinish:null,
      racer,plan:racer?planFor(track,racer):null};
    result=null;return start;
  }
  // Choose a stopped, forward-facing pose on the course near the most recent
  // gate. The view verifies the live road and nearby actors before moving.
  async function recover(place,stillPaused=()=>true){
    const run=current;
    if(!run||run.count>0||run.recovering)return false;
    const checkpoint=run.next,track=run.track;
    const distance=checkpoint?track.cumulative[track.gates[checkpoint-1]]:0;
    const offsets=checkpoint?[0,-4,-8,-12,-16,-20]:[0,4,8,12];
    const poses=offsets.map(offset=>sample(track,distance+offset));
    const valid=()=>current===run&&run.next===checkpoint&&stillPaused();
    run.recovering=true;
    try{
      const placed=await place(poses,valid);
      if(!placed||!valid())return false;
      run.past={x:placed.x,y:placed.y,z:placed.z};
      run.recoveries++;
      return true;
    }finally{run.recovering=false;}
  }
  function rival(){
    if(current?.track.type!=='race')return null;
    const s=current,plan=s.plan,d=s.rivalDistance,p=racerPose(s.track,plan,d);
    const v=s.count||s.rivalFinish!=null?0:plan?Math.max(.5,at(plan,plan.speed,d)):(s.track.rivalSpeed||13.2);
    const braking=!!plan&&!s.count&&s.rivalFinish==null&&at(plan,plan.speed,d+1.5)<at(plan,plan.speed,d)-.04;
    return {...p,model:'hatch',col:2,hl:2.1,hw:.92,v,braking,wheel:d/.33,pitch:0,roll:0};
  }
  function best(id,view){try{const n=Number(localStorage.getItem('gr2009.time.'+view+'.'+id));return n>0?n:null;}catch{return null;}}
  function cancel(){current=null;result=null;}
  function raceStep(dt,actor,view){
    if(!current)return;
    const s=current,r=s.track;
    if(s.count>0){s.count=Math.max(0,s.count-dt);s.past={...actor};return;}
    s.elapsed+=dt;
    if(r.type==='race'&&s.rivalFinish==null){
      // A racer's own line is longer through a corner than the course line by 1 + offset x curvature.
      const plan=s.plan,d=s.rivalDistance,step=plan?Math.max(.5,at(plan,plan.speed,d))*dt/Math.max(.5,1+at(plan,plan.wide,d)*Math.abs(at(plan,plan.turn,d))):(r.rivalSpeed||13.2)*dt;
      s.rivalDistance=Math.min(r.total,d+step);
      if(s.rivalDistance>=r.total)s.rivalFinish=s.elapsed;
    }
    const index=r.gates[s.next],p=r.points[index],a=s.past;
    // Test the swept segment so fast cars cannot skip a checkpoint between frames.
    const dx=actor.x-a.x,dz=actor.z-a.z,l2=dx*dx+dz*dz;
    const t=clamp(((p[0]-a.x)*dx+(p[2]-a.z)*dz)/(l2||1),0,1);
    const old=r.points[index-1],along=dx*(p[0]-old[0])+dz*(p[2]-old[2]);
    const level=actor.y==null||Math.abs(p[1]-actor.y)<4.5;
    if(level&&along>0&&l2<900&&Math.hypot(a.x+dx*t-p[0],a.z+dz*t-p[2])<r.radius){
      s.next++;
      if(s.next===r.gates.length){
        const prior=best(r.id,view),pb=s.recoveries===0&&(!prior||s.elapsed<prior);
        if(pb)try{localStorage.setItem('gr2009.time.'+view+'.'+r.id,String(s.elapsed));}catch{}
        const who=s.racer?GRContent.crew.find(c=>c.key===s.racer)?.name||s.racer:null;
        result={text:(r.type==='race'?(s.rivalFinish!=null?'2nd place':'1st place'):'Time trial complete')+' · '+clock(s.elapsed)+(s.recoveries?' · Assisted run':pb?' · Personal best':'')+
          (who?(s.rivalFinish!=null?' · '+who+' won':' · ahead of '+who):''),racer:s.racer,until:simTime+9};
        current=null;return;
      }
    }
    s.past={x:actor.x,z:actor.z,y:actor.y};
  }
  // v16.49 (item 59): who is ahead. The player's progress is the course distance to the next gate less the
  // straight-line distance still to cover to it; the rival's is its course distance.
  // A view that can project the player onto the course (the street's GRRaceGates.progress) passes that instead.
  function standing(actor,along=null){
    const s=current;if(!s||s.track.type!=='race'||s.count>0||!actor)return null;
    if(s.rivalFinish!=null)return {place:2,of:2,gap:-Infinity};
    const r=s.track,i=r.gates[s.next],p=r.points[i],before=s.next?r.cumulative[r.gates[s.next-1]]:0;
    const mine=Number.isFinite(along)&&along>=before-20&&along<=r.cumulative[i]+20?along:r.cumulative[i]-Math.hypot(actor.x-p[0],actor.z-p[2]);
    return {place:mine>=s.rivalDistance?1:2,of:2,gap:mine-s.rivalDistance};
  }
  const race={tracks,begin,cancel,recover,rival,sample,best,clock,standing,plan:planFor,racers:RACERS,racer:()=>current?.racer??null,get current(){return current;},get result(){return result;},
    gate(){if(!current)return null;return current.track.points[current.track.gates[current.next]];}
  };
  function advance(dt,actor,driving,view,ready=true){
    simTime+=dt;if(result&&simTime>result.until)result=null;
    if(!driving&&current)cancel();
    if(current&&ready)raceStep(dt,actor,view);
  }
  function snapshot(){
    return {crew:[...roster.keys()],props:[...damaged.values()].map(d=>[d.prop,Math.min(120,simTime-d.start),d.direction])};
  }
  function restore(s){
    roster.clear();for(const key of [...damaged.keys()])forget(key);cancel();
    if(!s)return;
    for(const key of Array.isArray(s.crew)?s.crew:[])if(enlist(key))roster.get(key).restore=true;
    for(const row of Array.isArray(s.props)?s.props.slice(-384):[])if(Array.isArray(row)&&Number.isFinite(row[1]))breakProp(row[0],row[2],clamp(row[1],0,120));
  }
  return {props,propThreshold:kind=>GRContent.props[kind]?.speed??Infinity,roster,enlist,dismiss,crewStep,trail:TRAIL,race,advance,snapshot,restore};
})();
