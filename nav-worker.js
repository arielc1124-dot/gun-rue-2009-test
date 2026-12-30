
;/* @street-part lane-graph.js */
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
        ends:[endKey(p[0],fast),endKey(p[p.length-1],fast)],oneWay:allowed[id]||0,laneOffset:rules.laneOffsets?.[id],narrow:!!rules.narrowRamps?.includes(id)};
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
    // v50: the search is a generator so a caller can spread it over frames: it pauses every `every` lanes visited (never,
    // by default). computeRoute runs it to the end in one call, as before.
    function computeRoute(start,dest,limit=520){return searchRoute(start,dest,limit).next().value;}
    function* searchRoute(start,dest,limit=520,every=Infinity){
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
        if(visited%every===every-1)yield visited;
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
    return {nodes,spawns,signs,roads,index,at,permits,turns,attach,stopAhead,speedLimit,closureLimit,computeRoute,searchRoute,guide};
  }
  return {roadIndex,at};
})();

;/* @street-part route-line.js */
// v50: the GPS line, on the same legal, graded lanes civilian traffic drives (GRLanes). One copy of this code runs on
// the page (GRCityRoute, GRCountyNav) and one in the route worker (nav-worker.js), so both draw the same line.
// A job is {legs: [{from, goal, zone}], direct}: the legs are planned in turn and joined; if any leg has no road, the
// direct leg is planned instead (the airport approach in GRCountyNav.job). `zone` allows a final approach in a lake district or marked lot,
// where the line may run the last stretch off the road to the door (the page knows the districts; the worker does not).
// route() and line() are generators that pause every `every` lanes searched; run() goes to the end at once.
globalThis.GRRouteLine=(()=>{
  function appendRoad(graph,list,r,dir,from,to){
    const add=d=>{const p=graph.at(r,d,dir),last=list[list.length-1];if(!last||Math.hypot(p.x-last[0],p.z-last[2])>.06)list.push([p.x,p.y,p.z]);};
    const prev=list.length;add(from);
    const joined=list.length>prev;
    if(dir>0){for(let i=1;i<r.cumulative.length-1;i++)if(r.cumulative[i]>from&&r.cumulative[i]<to)add(r.cumulative[i]);}
    else for(let i=r.cumulative.length-2;i>=1;i--)if(r.cumulative[i]<from&&r.cumulative[i]>to)add(r.cumulative[i]);
    add(to);return joined;
  }
  // At a junction the two lane offsets end on opposite sides of the same corner. A short connector can
  // send the line backwards, then forwards again. Trim only those lane joins, never points along a road.
  function joinCorner(pts,j){
    if(j<2||j+1>=pts.length)return;
    const a=pts[j-2],b=pts[j-1],c=pts[j],d=pts[j+1];
    const dx=c[0]-b[0],dz=c[2]-b[2],gap=Math.hypot(dx,dz);
    if(gap>6||gap<.06||Math.abs(c[1]-b[1])>.55)return;
    const ix=b[0]-a[0],iz=b[2]-a[2],ox=d[0]-c[0],oz=d[2]-c[2];
    const u=Math.hypot(ix,iz),v=Math.hypot(ox,oz);
    if(u<gap||v<gap||ix*ox+iz*oz<-.8*u*v)return;  // tight bend or a real reversal
    if(ix*dx+iz*dz>=-.2*u*gap&&ox*dx+oz*dz>=-.2*v*gap)return;
    pts.splice(j-1,2,[(b[0]+c[0])*.5,(b[1]+c[1])*.5,(b[2]+c[2])*.5]);
  }
  function* line(graph,from,goal,zone,every=Infinity){
    const start=graph.attach(from,92),dest=graph.attach(goal,110);
    if(!start||!dest)return [];
    if(start.r===dest.r&&Math.abs(start.d-dest.d)<.12&&Math.hypot(from.x-goal.x,from.z-goal.z)<105){
      return [[from.x,from.y??start.y,from.z],[goal.x,goal.y??dest.y,goal.z]];
    }
    const dirs=[start.dir];if(!start.r.oneWay)dirs.push(-start.dir);
    let best=null,score=Infinity;
    for(const dir of dirs){
      const startLane={...start,dir};
      const links=yield* graph.searchRoute(startLane,dest,Math.max(520,graph.roads.length*2),every);
      if(!links)continue;
      const lanes=[startLane,...links],pts=[];
      for(let i=0;i<lanes.length;i++){
        const {r,dir}=lanes[i];
        const j=pts.length;
        const joined=appendRoad(graph,pts,r,dir,i===0?start.d:dir>0?0:r.length,i===lanes.length-1?dest.d:dir>0?r.length:0);
        if(joined&&j&&pts.length>j+1)joinCorner(pts,j);
      }
      if(pts.length<2)continue;
      let length=dir===start.dir?0:12;
      for(let i=1;i<pts.length;i++)length+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][2]-pts[i-1][2]);
      if(length<score){best=pts;score=length;}
    }
    if(best){
      const p=best.at(-1),gap=Math.hypot(p[0]-goal.x,p[2]-goal.z);
      if(gap>11&&gap<=86&&zone)best.push([goal.x,goal.y??p[1],goal.z]);
    }
    return best||[];
  }
  function* route(graph,job,every=Infinity){
    const parts=[];
    for(const leg of job.legs){
      const pts=yield* line(graph,leg.from,leg.goal,leg.zone,every);
      if(!pts.length)break;
      parts.push(pts);
    }
    if(parts.length===job.legs.length)return parts.reduce((all,pts,i)=>i?all.concat(pts.slice(1)):pts,[]);
    return job.direct?yield* line(graph,job.direct.from,job.direct.goal,job.direct.zone,every):[];
  }
  const run=(graph,job)=>route(graph,job).next().value;
  // Points cross to and from the worker as one Float64Array (transferred, not copied).
  function pack(points){const a=new Float64Array(points.length*3);points.forEach((p,i)=>{a[3*i]=p[0];a[3*i+1]=p[1];a[3*i+2]=p[2];});return a;}
  function unpack(a){const out=[];for(let i=0;i+2<a.length;i+=3)out.push([a[i],a[i+1],a[i+2]]);return out;}
  return {appendRoad,line,route,run,pack,unpack};
})();

;/* @street-part nav-worker.js */
// v50 (WS2B): the GPS planner off the main thread. v49 planned a 2–5 km route inside GRCityRoute.set (50–80 ms, a
// visible hitch). Built as dist/nav-worker.js from GRLanes (street/simulation/01-lanes.js), GRRouteLine
// (nav/route-line.js) and this file. GRCountyNav (sim/navigation.js) sends the county road network once, as
// transferred typed arrays, then one job per route; each answer names its job, and the page keeps only the newest.
//   page → worker  {type: 'roads', rules, values, starts, ids, offsets}   {type: 'plan', id, job}
//   worker → page  {type: 'ready', roads}   {type: 'plan', id, points (Float64Array, transferred), ms}   {type: 'error', id, message}
let graph=null;
function build({rules,values,starts,ids,offsets}){
  const g=GRLanes.roadIndex({},rules||{});
  for(let i=0;i<ids.length;i++)g.index(Array.from(values.subarray(starts[i],starts[i+1])),ids[i]);
  for(const [id,offset] of offsets)if(g.roads[id])g.roads[id].laneOffset=offset;
  return g;
}
onmessage=e=>{
  const m=e.data;
  if(m.type==='roads'){
    try{graph=build(m);postMessage({type:'ready',roads:graph.roads.length});}
    catch(err){postMessage({type:'error',id:0,message:'roads: '+(err?.message||err)});}
    return;
  }
  if(m.type!=='plan')return;
  const t=performance.now();
  try{
    if(!graph)throw new Error('no road network yet');
    const points=GRRouteLine.pack(GRRouteLine.run(graph,m.job));
    postMessage({type:'plan',id:m.id,points,ms:performance.now()-t},[points.buffer]);
  }catch(err){postMessage({type:'error',id:m.id,message:String(err?.message||err)});}
};
