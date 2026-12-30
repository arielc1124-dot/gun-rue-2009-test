// Baked road rows contain road class and XYZ decimetres. Each legal direction is a lane.
// Distances are measured along the source polyline, including on reverse lanes.
const GRLanes = (() => {
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const bucket=(x,z)=>Math.floor(x/96)+','+Math.floor(z/96);
  const keyOf=(r,dir)=>r.id*2+(dir<0?1:0);
  const bearing=(dx,dz)=>Math.atan2(dx,-dz);
  function push(map,key,item){
    let list=map.get(key);if(!list){list=[];map.set(key,list);}list.push(item);
  }
  function nearby(grid,x,z,r,visit){
    for(let i=Math.floor((x-r)/96);i<=Math.floor((x+r)/96);i++)
      for(let j=Math.floor((z-r)/96);j<=Math.floor((z+r)/96);j++){
        const list=grid.get(i+','+j);if(list)for(const item of list)visit(item);
      }
  }
  function at(r,d,dir,shift=0){
    const c=r.cumulative,p=r.p;
    d=clamp(d,0,r.length);let lo=0,hi=c.length-1;
    while(hi-lo>1){const m=(hi+lo)>>1;if(c[m]<=d)lo=m;else hi=m;}
    const a=p[lo],b=p[hi],length=c[hi]-c[lo],t=(d-c[lo])/length;
    const dx=dir*(b[0]-a[0])/length,dz=dir*(b[2]-a[2])/length,off=(r.laneOffset??(r.fast?3.65:1.55))+shift;
    return {x:a[0]+t*(b[0]-a[0])-dz*off,y:a[1]+t*(b[1]-a[1]),z:a[2]+t*(b[2]-a[2])+dx*off,h:bearing(dx,dz),slope:dir*(b[1]-a[1])/length};
  }
  function roadIndex(controls={},rules={}){
    const nodes=new Map(),spawns=new Map(),segments=new Map(),signs=new Map();
    const roads=[],cache=new WeakMap(),stops=new WeakMap(),allowed=rules.oneWay||{};
    const edgeReverse=new Set(rules.edgeReverse||[]),edgeApproach=new Set(rules.edgeApproach||[]),edgeStop=new Set(rules.edgeStop||[]);
    function closureLimit(r,dir,d){
      if(!edgeStop.has(keyOf(r,dir)))return Infinity;
      const distance=(dir>0?r.length-d:d)-1.4;
      return distance<.4?0:Math.sqrt(2*4.4*distance);
    }
    const forbidden=new Set((rules.forbiddenTurns||[]).map(pair=>pair.join(',')));
    let serial=0;
    const junctions=new Set((rules.sharedNodes||[]).map(([x,y,z])=>x+','+y+','+z));
    const endKey=(p,fast)=>{
      const position=p.map(n=>Math.round(n*10)).join(',');
      return (junctions.has(position)?'J':fast)+':'+p[0]+','+p[2]+','+Math.round(p[1]*5);
    };
    const permits=(road,dir)=>!road.oneWay||road.oneWay===dir;
    function control(type,id,head,offset=0){
      const [x,y,z]=head.pos,h=head.dir;
      const obj={type,id,x,y,z,dx:Math.sin(h),dz:Math.cos(h),off:offset};
      push(signs,bucket(x,z),obj);
    }
    (controls.signals||[]).forEach((s,i)=>s.heads.forEach((h,j)=>control('signal','l'+i+'.'+j,h,s.off+30*h.grp)));
    (controls.stops||[]).forEach((s,i)=>control('stop','s'+i,s));
    function index(row,id){
      const p=[],cumulative=[];
      for(let i=1;i+2<row.length;i+=3){
        const v=[row[i]/10,row[i+1]/10,row[i+2]/10],last=p[p.length-1];
        const n=last?Math.hypot(v[0]-last[0],v[2]-last[2]):0;
        if(last&&n<.01)continue;
        cumulative.push(last?cumulative[cumulative.length-1]+n:0);p.push(v);
      }
      if(p.length<2)return;
      const fast=row[0],r={id,fast,p,cumulative,length:cumulative[cumulative.length-1],
        ends:[endKey(p[0],fast),endKey(p[p.length-1],fast)],oneWay:allowed[id]||0,laneOffset:rules.laneOffsets?.[id]};
      roads[id]=r;
      if(permits(r,1))push(nodes,r.ends[0],{r,dir:1});
      if(permits(r,-1))push(nodes,r.ends[1],{r,dir:-1});
      for(let j=1;j<p.length;j++){
        const a=p[j-1],b=p[j],rec={r,i:j-1};
        // Distinct samples along a segment index its crossed cells without allocating its bounding rectangle.
        const steps=Math.ceil((cumulative[j]-cumulative[j-1])/45);
        let old='';
        for(let k=0;k<=steps;k++){
          const t=k/steps,key=bucket(a[0]+t*(b[0]-a[0]),a[2]+t*(b[2]-a[2]));
          if(key!==old){push(segments,key,rec);old=key;}
        }
      }
      if(r.length>19)for(let d=Math.min(12,r.length/2);d<r.length-3;d+=24){
        const pose=at(r,d,r.oneWay||1);push(spawns,bucket(pose.x,pose.z),{r,d,x:pose.x,z:pose.z});
      }
    }
    function turns(r,dir){
      const end=r.ends[dir>0?1:0],incoming=at(r,dir>0?r.length:0,dir);
      const out=[];
      for(const l of nodes.get(end)||[]){
        if(l.r===r || forbidden.has([keyOf(r,dir),keyOf(l.r,l.dir)].join(',')))continue;
        const next=at(l.r,l.dir>0?0:l.r.length,l.dir);
        const angle=Math.atan2(Math.sin(next.h-incoming.h),Math.cos(next.h-incoming.h)),alignment=Math.cos(angle);
        if(alignment<-.78||Math.abs(incoming.y-next.y)>1.25)continue;
        out.push({r:l.r,dir:l.dir,alignment,closes:edgeApproach.has(keyOf(l.r,l.dir)),turn:Math.abs(angle)<.52?'straight':angle>0?'right':'left'});
      }
      if(edgeReverse.has(keyOf(r,dir)) && permits(r,-dir) && !out.some(link=>!link.closes)){
        out.push({r,dir:-dir,alignment:-1,turn:'reverse'});
      }
      return out;
    }
    function attach(pose,radius=26){
      if(!pose||!Number.isFinite(pose.x)||!Number.isFinite(pose.z))return null;
      let best=null,score=Infinity;
      const seen=new Set();
      nearby(segments,pose.x,pose.z,radius+8,rec=>{
        if(seen.has(rec))return;seen.add(rec);
        const {r,i}=rec,a=r.p[i],b=r.p[i+1],len=r.cumulative[i+1]-r.cumulative[i];
        const t=clamp(((pose.x-a[0])*(b[0]-a[0])+(pose.z-a[2])*(b[2]-a[2]))/(len*len),0,1);
        const d=r.cumulative[i]+len*t;const y=a[1]+(b[1]-a[1])*t;
        const dy=Number.isFinite(pose.y)?Math.abs(pose.y-y):0;if(dy>2.75)return;
        for(const dir of [1,-1]){
          if(!permits(r,dir))continue;
          const sample=at(r,d,dir),distance=Math.hypot(sample.x-pose.x,sample.z-pose.z);
          if(distance>radius)continue;
          const turn=Number.isFinite(pose.h)?1-Math.cos(pose.h-sample.h):0,rank=distance+dy*3+turn*4;
          if(rank<score){score=rank;best={r,dir,d,...sample,distance};}
        }
      });
      return best;
    }
    function stopAhead(car,clock,range=31){
      const lane=car.r?car:attach(car,13);
      if(!lane||lane.r.fast)return null;
      const sample=at(lane.r,lane.d,lane.dir),dx=Math.sin(sample.h),dz=-Math.cos(sample.h);
      let best=null;
      nearby(signs,sample.x,sample.z,range+14,s=>{
        if(Math.abs(s.y-sample.y)>2.8||dx*s.dx+dz*s.dz<.77)return;
        const x=s.x-sample.x,z=s.z-sample.z,lateral=Math.abs(dx*z-dz*x),forward=dx*x+dz*z;
        if(lateral>13||forward<-.6||forward>range)return;
        const phase=((clock+s.off)%60+60)%60;
        if(s.type==='signal'&&phase<26)return;
        const distance=Math.max(0,forward-3.5);
        // A stop post and a signal occasionally share an intersection in the old source.
        if(!best||distance<best.distance||s.type==='signal'&&Math.abs(distance-best.distance)<2)
          best={id:s.id,type:s.type,phase:s.type==='stop'?'stop':phase<30?'amber':'red',distance};
      });
      return best;
    }
    function speedLimit(vehicle,clock,range=Math.max(28,Math.min(66,9+Math.abs(vehicle.v||0)*2.3)),lane=vehicle){
      const next=stopAhead(lane,clock,range);
      if(!next)return Infinity;
      if(next.type==='stop'){
        let state=stops.get(vehicle);
        if(!state||state.id!==next.id||clock<state.last||clock-state.last>3){
          state={id:next.id,waitAt:null,passed:false,last:clock};stops.set(vehicle,state);
        }
        state.last=clock;
        if(state.passed)return Infinity;
        if(next.distance<1.3&&Math.abs(vehicle.v||0)<.85){
          if(state.waitAt===null)state.waitAt=clock;
          if(clock-state.waitAt>=1.1){state.passed=true;return Infinity;}
        }
      }
      return next.distance<.65?0:Math.sqrt(2*4.8*Math.max(0,next.distance-.4));
    }
    function computeRoute(start,dest,limit=520){
      if(!start||!dest)return null;
      const terminal=d=>start.r===dest.r&&(dest.d-start.d)*d>=-.1;
      if(terminal(start.dir))return [];
      // The destination may be reached in either permitted direction.
      const endPoint=at(dest.r,dest.d,dest.dir);
      const heap=[],best=new Map(),parents=new Map();
      function send(lane,g,previous){
        const k=keyOf(lane.r,lane.dir);
        if((best.get(k)??Infinity)<=g)return;
        best.set(k,g);parents.set(k,previous);
        const endpoint=lane.r.p[lane.dir>0?lane.r.p.length-1:0];
        const f=lane.r===dest.r?g+Math.abs(dest.d-(lane.dir>0?0:lane.r.length)):
          g+lane.r.length+Math.hypot(endpoint[0]-endPoint.x,endpoint[2]-endPoint.z);
        const item={r:lane.r,dir:lane.dir,g,k,f};let i=heap.length;heap.push(item);
        while(i){const parent=(i-1)>>1;if(heap[parent].f<=f)break;heap[i]=heap[parent];i=parent;}
        heap[i]=item;
      }
      function pop(){
        const top=heap[0],last=heap.pop();
        if(heap.length){let i=0;while(i*2+1<heap.length){let c=i*2+1;if(c+1<heap.length&&heap[c+1].f<heap[c].f)c++;
          if(last.f<=heap[c].f)break;heap[i]=heap[c];i=c;}heap[i]=last;}
        return top;
      }
      const cost=start.dir>0?start.r.length-start.d:start.d;
      for(const link of turns(start.r,start.dir))send(link,cost,null);
      for(let visited=0;heap.length&&visited<limit;visited++){
        const cur=pop();if(cur.g!==best.get(cur.k))continue;
        if(cur.r===dest.r){
          const result=[];for(let k=cur.k;k!==null;k=parents.get(k))result.push({r:roads[k>>1],dir:k%2?-1:1});
          return result.reverse();
        }
        for(const link of turns(cur.r,cur.dir))send(link,cur.g+cur.r.length+2.5*(1-link.alignment),cur.k);
      }
      return null;
    }
    function guide(vehicle,target,clock=0,ahead=15){
      if(!vehicle)return null;
      let s=cache.get(vehicle);
      if(!s){s={seed:(++serial*73856093)>>>0,t:-Infinity,planned:-Infinity};cache.set(vehicle,s);}
      if(s.output&&clock>=s.t&&clock-s.t<.12&&Math.hypot(vehicle.x-s.x,vehicle.z-s.z)<3&&Boolean(target)===s.targeted)return s.output;
      const lane=attach(vehicle,25);
      if(!lane){s.output=null;return null;}
      const replacement=!s.lane||s.lane.r!==lane.r||s.lane.dir!==lane.dir;
      if(replacement && s.path?.length){
        const idx=s.path.findIndex(v=>v.r===lane.r&&v.dir===lane.dir);
        if(idx>=0)s.path=s.path.slice(idx+1);else s.planned=-Infinity;
      }
      if(Boolean(target)!==s.targeted)s.planned=-Infinity;
      if(target&&(clock<s.planned||clock-s.planned>1.4||Math.hypot(target.x-s.goalX,target.z-s.goalZ)>22)){
        s.goal=attach({x:target.x,z:target.z,y:target.y},35);
        s.path=computeRoute(lane,s.goal);s.goalX=target.x;s.goalZ=target.z;s.planned=clock;
      }
      if(!target)s.path=null;
      let r=lane.r,dir=lane.dir,d=lane.d,remaining=clamp(ahead,4,48),i=0;
      while(remaining>0 && i<16){
        let span=dir>0?r.length-d:d;
        if(target&&s.path&&s.goal?.r===r&&(s.goal.d-d)*dir>=0)span=Math.min(span,Math.abs(s.goal.d-d));
        const step=Math.min(remaining,span);d+=step*dir;remaining-=step;
        if(remaining<=.001 || target&&s.path&&s.goal?.r===r&&Math.abs(s.goal.d-d)<.15)break;
        let l=s.path?.[i];
        if(!l){
          const branch=turns(r,dir);if(!branch.length)break;
          let high=-Infinity;
          for(const option of branch){
            const noise=((Math.imul(keyOf(option.r,option.dir)+1,2654435761)^s.seed)>>>0)/4294967296;
            const score=option.alignment*.54+noise*.87-(option.closes?3:0);
            if(score>high){high=score;l=option;}
          }
        }
        r=l.r;dir=l.dir;d=dir>0?0:r.length;i++;
      }
      const point=at(r,d,dir),limit=Math.min(speedLimit(vehicle,clock,undefined,lane),closureLimit(lane.r,lane.dir,lane.d));
      s.output={...point,lane,speedLimit:limit,reachable:target?Array.isArray(s.path):true};
      if(remaining>1&&r===lane.r&&dir===lane.dir&&Math.hypot(point.x-vehicle.x,point.z-vehicle.z)<3)s.output.speedLimit=0;
      s.t=clock;s.x=vehicle.x;s.z=vehicle.z;s.lane=lane;s.targeted=Boolean(target);
      return s.output;
    }
    return {nodes,spawns,signs,roads,index,at,permits,turns,attach,stopAhead,speedLimit,closureLimit,computeRoute,guide};
  }
  return {roadIndex,at};
})();
