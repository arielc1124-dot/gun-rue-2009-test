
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


;/* @street-part bloom.js */
// Two low-resolution axes soften only bright highlights; desktop/high quality can afford a scene copy.
// Stage 0 copies the frame and blurs its highlights across at quarter size; stage 1 (composite) blurs them down at full
// size and adds them to the frame, or above 22 m/s draws the frame with a radial speed blur plus the highlights.
// Pass C: when the film grade (GRGrade, appended after this file) will run its full pass, bloom may leave its composite
// to it: it keeps its copy and blur in `pending`, and GRGrade.draw takes them and draws bloom and grade in one
// full-screen pass with no second copy of the frame. GLSL holds the stage-1 kernel and the speed blur for both shaders.
// The fold applies only where it gives the same picture: on speed-blur frames (over 22 m/s stage 1 writes every pixel
// with blending off, so each MSAA sample gets the same value), or when the canvas is not multisampled. On a
// multisampled canvas (the street's is created with antialias:true) a still frame's additive blend is clamped per
// sample and resolved afterwards, avg(clamp(s+b)), while the copy the fold reads is already resolved, clamp(avg(s)+b):
// antialiased edges against bright light came out up to 25/255 brighter. Those frames keep the two-pass composite.
// Whether the default framebuffer is multisampled is read once (again after a restored context) and reported in
// __grade('state').multisampled for tests (null until bloom first draws).
const GRBloom=(()=>{
  const GLSL=`
  vec3 bloomLight(sampler2D t,vec2 p,bool hi){vec3 c=texture(t,p).rgb;
    if(hi){float v=max(max(c.r,c.g),c.b);return c*smoothstep(.78,.99,v)*smoothstep(.40,.77,dot(c,vec3(.30,.57,.13)));}
    return c;}
  vec3 bloomTaps(sampler2D t,vec2 uv,vec2 axis,bool hi){return bloomLight(t,uv,hi)*.30+(bloomLight(t,uv+axis*1.45,hi)+bloomLight(t,uv-axis*1.45,hi))*.24+
    (bloomLight(t,uv+axis*3.3,hi)+bloomLight(t,uv-axis*3.3,hi))*.11;}
  vec3 motionTaps(sampler2D s,vec2 uv,float speed){vec2 d=uv-vec2(.5),shift=d*min(.028,speed*.023)*smoothstep(.20,.70,length(d));
    return texture(s,uv).rgb*.48+texture(s,uv-shift*.52).rgb*.32+texture(s,uv-shift).rgb*.20;}
`;
  const vs=`#version 300 es
  out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
  const fs=`#version 300 es
  precision mediump float;uniform sampler2D inputTex,scene;uniform float speed;uniform vec2 axis;uniform int stage;uniform float amount;
  in vec2 uv;out vec4 color;${GLSL}
  void main(){vec3 c=bloomTaps(inputTex,uv,axis,stage==0);color=vec4(c*amount,0.);
    if(stage==1&&speed>0.)color=vec4(motionTaps(scene,uv,speed)+c*amount,1.);}`;
  let buffers=null,failed=false,pending=null,msaa=null,watching=false;
  // call with the default framebuffer bound: samples > 0 there means each pixel is resolved from several samples
  function multisampled(gl){
    if(msaa===null){
      msaa=(gl.getParameter(gl.SAMPLES)|0)>0;
      if(!watching&&gl.canvas&&gl.canvas.addEventListener){watching=true;gl.canvas.addEventListener('webglcontextrestored',()=>{msaa=null;});}
      if(typeof GRGrade!=='undefined'&&GRGrade.state)GRGrade.state.multisampled=msaa;
    }
    return msaa;
  }
  function create(gl,program){
    const p=program(vs,fs),fb=gl.createFramebuffer(),vao=gl.createVertexArray();
    const tex=[gl.createTexture(),gl.createTexture()];
    for(const t of tex){gl.bindTexture(gl.TEXTURE_2D,t);for(const flag of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,flag,gl.LINEAR);
      for(const flag of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,flag,gl.CLAMP_TO_EDGE);}
    return {p,fb,vao,tex,w:0,h:0};
  }
  function fail(gl,w,h,error){failed=true;pending=null;gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w,h);gl.depthMask(true);gl.enable(gl.DEPTH_TEST);console.warn('Highlight bloom unavailable',error);}
  function restore(gl){gl.disable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.bindVertexArray(null);}
  // stage 1 on its own: the blur of p.blur added to the frame (or the speed blur of p.scene plus it, written over it)
  function composite(gl,p){
    try{
      const b=buffers;
      gl.useProgram(b.p.p);gl.bindVertexArray(b.vao);gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,p.w,p.h);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,p.blur);
      gl.uniform1i(b.p.u.stage,1);gl.uniform1f(b.p.u.amount,p.amount);gl.uniform2f(b.p.u.axis,p.axis[0],p.axis[1]);gl.uniform1f(b.p.u.speed,0);
      if(p.motion>0){gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,p.scene);gl.activeTexture(gl.TEXTURE0);gl.uniform1f(b.p.u.speed,p.motion);}
      else{gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);}
      gl.drawArrays(gl.TRIANGLES,0,3);
      restore(gl);
    }catch(error){fail(gl,p.w,p.h,error);}
  }
  function draw(gl,program,w,h,night,quality,retro,velocity=0){
    pending=null;
    if(failed||quality==='low'||retro||w*h>3200000||(quality==='auto'&&w*h>1550000))return;
    try{
      const b=buffers||(buffers=create(gl,program)),dw=Math.max(1,Math.ceil(w/4)),dh=Math.max(1,Math.ceil(h/4));
      gl.activeTexture(gl.TEXTURE0);
      if(w!==b.w||h!==b.h){for(let i=0;i<2;i++){
        gl.bindTexture(gl.TEXTURE_2D,b.tex[i]);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,i?dw:w,i?dh:h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);}
        b.w=w;b.h=h;gl.bindFramebuffer(gl.FRAMEBUFFER,b.fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,b.tex[1],0);
        const ok=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;gl.bindFramebuffer(gl.FRAMEBUFFER,null);if(!ok){failed=true;return;}}
      gl.bindTexture(gl.TEXTURE_2D,b.tex[0]);gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,w,h);
      // unit 1 is the `scene` sampler; the grade leaves the blur (tex[1], drawn into below) there, which WebGL rejects as a feedback loop
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,b.tex[0]);gl.activeTexture(gl.TEXTURE0);
      gl.useProgram(b.p.p);gl.bindVertexArray(b.vao);gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.disable(gl.BLEND);
      gl.uniform1i(b.p.u.scene,1);gl.uniform1f(b.p.u.speed,0);gl.uniform1i(b.p.u.inputTex,0);gl.uniform1i(b.p.u.stage,0);gl.uniform1f(b.p.u.amount,1);gl.uniform2f(b.p.u.axis,1/dw,0);
      gl.bindFramebuffer(gl.FRAMEBUFFER,b.fb);gl.viewport(0,0,dw,dh);gl.drawArrays(gl.TRIANGLES,0,3);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w,h);
      const p={scene:b.tex[0],blur:b.tex[1],amount:.08+.20*night,axis:[0,1/dh],motion:Math.min(1,Math.max(0,(velocity-22)/20)),w,h};
      // fold only where it is exact: a speed-blur frame, or a canvas without multisampling (see the header)
      const exact=!multisampled(gl)||p.motion>0;
      if(exact&&typeof GRGrade!=='undefined'&&GRGrade.foldable(gl,program)){restore(gl);pending=p;return;}
      composite(gl,p);
    }catch(error){fail(gl,w,h,error);}
  }
  // GRGrade takes the pending composite (once) in the same frame; composite() draws it if the grade cannot
  function take(){const p=pending;pending=null;return p;}
  return {draw,composite,take,glsl:GLSL};
})();

// v16.80 (the Dusk Drive look): a film grade over the finished picture, after bloom and before the HUD.
// Warm highlights, cool violet shadows, a gentle S-curve with softened blacks, greens held back a little, a vignette
// and a faint moving grain. At sunset and dusk it leans warmer; at night the shadows go bluer. On low quality, in
// retro mode or when the frame is over budget it falls back to the vignette and the tint alone, drawn by multiplying
// the frame (no copy of it). window.__grade('state' | 'off' | 'on' | 'tune', {...}) for playtests and screenshots.
// Pass C: on frames where bloom left its composite pending, the full grade does not copy the frame again. It takes it
// (GRBloom.take(): bloom's own copy of the frame and its quarter-size blur) and draws bloom and grade in one pass, rounding
// the bloomed colour to 8 bits first as the old two-pass framebuffer did. Bloom leaves it only where that is exact: on
// speed-blur frames (over 22 m/s), or when the canvas is not multisampled. On a multisampled canvas a still frame's
// additive blend works per sample before the resolve, which a pass over the resolved copy cannot reproduce at
// antialiased edges, so bloom composites those itself and the grade copies the frame as before.
// state.folded counts the folded frames; state.multisampled is bloom's reading of the canvas (null until bloom drew);
// __grade('tune',{fold:false}) turns the fold off for A/B checks.
const GRGrade=(()=>{
  const BLOOM=typeof GRBloom!=='undefined'&&GRBloom.glsl?GRBloom:null;
  const tune={on:true,amount:1,warm:[1.075,1.02,.93],cool:[.94,1.,1.09],sat:1.03,curve:.176,fade:.024,vignette:.135,grain:.008};
  const vs=`#version 300 es
  out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
  const fs=`#version 300 es
  precision mediump float;uniform sampler2D scene;uniform int full;uniform vec3 warm,cool;
  uniform float amount,sat,curve,fade,vignette,grainAmt,time,aspect;
  in vec2 uv;out vec4 color;
  float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}${BLOOM?`
  #define FOLD 1
  uniform sampler2D blurTex;uniform int bloomOn;uniform vec2 blurAxis;uniform float bloomAmt,motion;${BLOOM.glsl}`:''}
  void main(){
    vec2 d=(uv-.5)*vec2(aspect,1.)/max(aspect,1.);
    float vig=1.-vignette*smoothstep(.30,.95,length(d)*1.25);
    if(full==0){color=vec4(mix(vec3(1.),mix(cool,warm,.55)*vig,amount),1.);return;}
    vec3 c;
#ifdef FOLD
    if(bloomOn==1){                                             // bloom's composite, clamped and rounded as the framebuffer did
      vec3 base=motion>0.?motionTaps(scene,uv,motion):texelFetch(scene,ivec2(gl_FragCoord.xy),0).rgb;
      c=floor(clamp(base+bloomTaps(blurTex,uv,blurAxis,false)*bloomAmt,0.,1.)*255.+.5)/255.;
    }else
#endif
    c=texture(scene,uv).rgb;
    float l=dot(c,vec3(.2126,.7152,.0722));
    vec3 g=mix(vec3(l),c,sat);
    g.g=mix(g.g,min(g.g,max(g.r,g.b)*1.08),.25);              // greens toward olive, as in late light
    g*=mix(cool,warm,smoothstep(.05,.75,l));
    vec3 s=g*g*(3.-2.*clamp(g,0.,1.));
    g=mix(g,s,curve);
    g=g*(1.-fade)+fade*vec3(.92,.88,1.);                       // blacks lifted a touch, toward violet
    g*=vig;
    g+=(h(uv*vec2(1733.,977.)+time)-.5)*grainAmt;
    color=vec4(mix(c,g,amount),1.);
  }`;
  let b=null,failed=false;const state={drawn:0,full:false,folded:0,multisampled:null};
  function setup(gl,program){
    const p=program(vs,fs),vao=gl.createVertexArray(),tex=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,f,gl.NEAREST);
    for(const f of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,f,gl.CLAMP_TO_EDGE);
    return {p,vao,tex,w:0,h:0};
  }
  function fail(gl,error){failed=true;gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.depthMask(true);gl.enable(gl.DEPTH_TEST);console.warn('Colour grade unavailable',error);}
  // called by bloom after its quarter-size pass: may bloom leave its composite to the grade this frame?
  function foldable(gl,program){
    if(!BLOOM||!tune.on||failed||tune.amount<=0||tune.fold===false)return false;
    try{b=b||setup(gl,program);return true;}catch(error){fail(gl,error);return false;}
  }
  // mode: the daylight sample (night 0..1, sunCol); cheap: no copy of the frame
  function draw(gl,program,w,h,mode,cheap,time,focus){
    let p=BLOOM?BLOOM.take():null;
    if(p&&(cheap||!tune.on||failed||tune.amount<=0)){BLOOM.composite(gl,p);p=null;}
    if(!tune.on||failed||tune.amount<=0)return;
    try{
      b=b||setup(gl,program);
      const night=Math.max(0,Math.min(1,mode.night||0)),sc=mode.sunCol||[1,1,1];
      const low=Math.max(0,Math.min(1,(sc[0]-sc[2])/.6))*(1-night);   // a low, warm sun: sunset and dusk
      const warm=tune.warm.map((v,i)=>1+(v-1)*(1+.5*low)*(1-.6*night)),cool=tune.cool.map((v,i)=>1+(v-1)*(1+.6*night));
      // Let the concrete core and river take on a colder cast over several blocks.
      const edge=focus?Math.max(0,Math.min(1,(1350-Math.hypot(focus.x-250,focus.z-180))/750)):0;
      const downtown=edge*edge*(3-2*edge);
      warm[0]-=.048*downtown;warm[2]+=.062*downtown;
      cool[0]-=.092*downtown;cool[1]+=.012*downtown;cool[2]+=.043*downtown;
      gl.useProgram(b.p.p);gl.bindVertexArray(b.vao);gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
      const u=b.p.u;
      gl.uniform3fv(u.warm,warm);gl.uniform3fv(u.cool,cool);gl.uniform1f(u.amount,tune.amount);gl.uniform1f(u.sat,tune.sat+.06*night-.12*downtown);
      gl.uniform1f(u.curve,tune.curve);gl.uniform1f(u.fade,tune.fade);gl.uniform1f(u.vignette,tune.vignette);
      gl.uniform1f(u.grainAmt,tune.grain);gl.uniform1f(u.time,(time||0)%97.);gl.uniform1f(u.aspect,w/Math.max(1,h));
      gl.uniform1i(u.bloomOn,0);gl.uniform1i(u.blurTex,0);
      if(cheap){
        gl.uniform1i(u.full,0);gl.enable(gl.BLEND);gl.blendFunc(gl.DST_COLOR,gl.ZERO);
      }else if(p){
        // bloom's copy of the frame on unit 0, its quarter-size blur on unit 1: no copy of our own
        gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,p.blur);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,p.scene);
        gl.uniform1i(u.scene,0);gl.uniform1i(u.blurTex,1);gl.uniform1i(u.bloomOn,1);gl.uniform2f(u.blurAxis,p.axis[0],p.axis[1]);
        gl.uniform1f(u.bloomAmt,p.amount);gl.uniform1f(u.motion,p.motion);gl.uniform1i(u.full,1);gl.disable(gl.BLEND);
      }else{
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,b.tex);
        if(w!==b.w||h!==b.h){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);b.w=w;b.h=h;}
        gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,w,h);
        gl.uniform1i(u.scene,0);gl.uniform1i(u.full,1);gl.disable(gl.BLEND);
      }
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.disable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.bindVertexArray(null);
      state.drawn++;state.full=!cheap;if(p)state.folded++;
    }catch(error){fail(gl,error);if(p)BLOOM.composite(gl,p);}
  }
  window.__grade=(cmd,arg)=>{if(cmd==='off')tune.on=false;else if(cmd==='on')tune.on=true;else if(cmd==='tune')Object.assign(tune,arg||{});
    return {...state,failed,tune:{...tune}};};
  return {draw,foldable,tune,state};
})();


;/* @street-part body-shapes.js */
// Procedural civilian proportions for the two baked street-pedestrian rigs.
const GRBody = (() => {
  const height = [1, .966, 1.083, .985, .926, 1.035, .971];
  const distribution = [0, 0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6];
  function assign(p) {
    if (p.off || p.gang || p.crew || p.mode === 'player' ||
        (p.m.fam !== 'young_man' && p.m.fam !== 'office_worker')) return;
    let n = Math.imul((p.id | 0) ^ 0x537ab, 0x21f0aaad);
    n = Math.imul(n ^ n >>> 15, 0x735a2d97);
    n = (n ^ n >>> 15) >>> 0;
    const profile = distribution[n % distribution.length];
    p.bodyBits = profile << 20;
    // Uniform scaling keeps the head, hands, phone and footwear in proportion.
    p.hs = p.ws = height[profile] * (.981 + .038 * ((n >>> 10) & 255) / 255);
  }
  const glsl = `
  // Hip, waist, chest and abdominal depth changes relative to the source rig.
  vec4 grBodyProfile(int id) {
    if (id == 1) return vec4(.22, .34, .13, .46);
    if (id == 2) return vec4(-.11, -.16, -.105, -.15);
    if (id == 3) return vec4(.07, .09, -.075, .12);
    if (id == 4) return vec4(-.055, -.10, -.06, -.035);
    if (id == 5) return vec4(.035, .075, .285, .09);
    return vec4(.185, .27, .065, .35);
  }
  // Deform the same rest-space field on skin, garments, lanyards and straps.
  // Outer arms, ankles, headwear and small carried objects keep their shape.
  void grBodyRest(int id, int part, float eye, vec3 rest, inout vec3 pos, inout vec3 n) {
    if(id==0 || part==2 || part==3 || part==4 || part==6 || part>=8) return;
    vec4 form=grBodyProfile(id);
    vec3 q=rest/eye;
    if (part==1) { pos.z+=.10*form.w; return; } // translate the rigid carried box
    float thigh=smoothstep(.255,.47,q.y);
    float hipToWaist=smoothstep(.53,.655,q.y);
    float waistToChest=smoothstep(.665,.81,q.y);
    float torso=thigh*(1.-smoothstep(.871,.928,q.y));
    float axial=1.-smoothstep(.119,.23,abs(q.x));
    float width=mix(mix(form.x,form.y,hipToWaist),form.z,waistToChest);
    float depth=mix(.66*form.x,form.w,hipToWaist);
    depth=mix(depth,.65*form.z,waistToChest);
    vec2 scale=1.+torso*axial*vec2(width,depth);
    pos.xz*=scale;
    n.xz/=scale;
  }
  // Rotate the upper body around the animated spine's own lateral axis. This
  // keeps eyewear on the head and the phone in the hand, even in a fall.
  void grBodyPosture(int id, float eye, vec3 rest, int r0, int r1, float weight,
                     inout vec4 pos, inout vec3 n) {
    if (id!=3 && id!=6) return;
    float influence=smoothstep(.49,.848,rest.y/eye);
    if (influence==0.) return;
    mat4 lumbar=bm(r0,10);
    if (r0!=r1) lumbar=lumbar*(1.-weight)+bm(r1,10)*weight;
    vec3 pivot=(lumbar*vec4(0.,.57*eye,0.,1.)).xyz;
    vec3 axis=normalize(lumbar[0].xyz);
    float angle=(id==3?.133:.098)*influence,s=sin(angle),c=cos(angle);
    vec3 offset=pos.xyz-pivot;
    pos.xyz=pivot+c*offset+s*cross(axis,offset)+(1.-c)*axis*dot(axis,offset);
    n=c*n+s*cross(axis,n)+(1.-c)*axis*dot(axis,n);
  }`;
  return Object.freeze({assign, glsl});
})();


;/* @street-part daylight.js */
// One in-game minute per second of unpaused play. The manual presets also set the clock.
const GRDaylight=(()=>{
  const anchors=[[0,'night'],[4.5,'night'],[6.4,'dawn'],[9,'noon'],[15,'noon'],[18.3,'sunset'],[20.4,'dusk'],[22,'night'],[24,'night']];
  const starts={sunset:18.3,noon:12,night:0,winter:13};
  function create(presets){
    let hour=starts.sunset,live=true,winter=false,selected='sunset',cached=null,minute=-1;
    const dawn={...presets.sunset,hor:[.89,.69,.60],zen:[.39,.49,.69],sunCol:[1,.83,.71],tint:[1,.98,.97]};
    const dusk={...presets.night,hor:[.45,.30,.38],zen:[.12,.16,.32],night:.68,sky:[.38,.37,.49],fog:[.39,.32,.40],sunCol:[.54,.40,.48]};
    const modes={...presets,dawn,dusk};
    function select(key){if(Object.hasOwn(starts,key)){hour=starts[key];selected=key;winter=key==='winter';minute=-1;}}
    function sample(){
      const m=Math.floor(hour*60+1e-8)%1440;if(cached&&minute===m)return cached;minute=m;
      const i=anchors.findIndex(v=>v[0]>hour),[t,a]=anchors[i-1],[end,b]=anchors[i];
      let f=(hour-t)/(end-t);f=f*f*(3-2*f);const mix=(u,v,k)=>u+(v-u)*k;
      const scene={};for(const key of Object.keys(presets.noon)){
        const u=modes[a][key],v=modes[b][key];
        scene[key]=Array.isArray(u)?u.map((n,j)=>mix(n,v[j],f)):mix(u,v,f);
      }
      const angle=(hour-6)*Math.PI/12;
      scene.sun=[Math.cos(angle)*.92,Math.max(.10,Math.sin(angle))*(winter?.56:1),.27];
      if(winter){
        const flat=(1-scene.night)*.8;
        for(const k of ['zen','hor','sky','gnd','fog','sunCol','tint'])scene[k]=scene[k].map((n,j)=>mix(n,presets.winter[k][j],flat));
        scene.fogD=mix(scene.fogD,presets.winter.fogD,flat);scene.snow=1;
      }
      cached=scene;return scene;
    }
    return {select,sample,advance(dt){if(live)hour=(hour+Math.max(0,dt)/60)%24;return sample();},get hour(){return hour;},
      get live(){return live;},set live(v){live=!!v;minute=-1;},get selected(){return selected;},
      label(){const m=Math.floor(hour*60+1e-8)%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');},
      snapshot(){return {hour,winter,live,selected};},
      restore(s){if(!s||!Number.isFinite(s.hour)||!Object.hasOwn(starts,s.selected))return;select(s.selected);hour=((s.hour%24)+24)%24;winter=!!s.winter;live=s.live!==false;minute=-1;}
    };
  }
  return {create};
})();


;/* @street-part vehicle-review.js */
// The street renderer uses the same live vehicle damage object for taking hits, ownership and repairs.
globalThis.GRVehicleReview=(()=>{
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  const smooth=t=>t*t*(3-2*t);
  // Seconds of unpaused free roam. Wet pavement drains more slowly than the shower.
  const fronts=[[0,0,0,0],[52,0,0,0],[87,.56,.08,.48],[130,.86,.12,.88],[160,0,.26,.78],[215,0,.74,.38],[250,0,.22,.09],[290,0,0,0],[340,0,0,0]];
  // Fair-weather cloud over the same cycle: [second, cumulus cover, cirrus]. A few puffs and high streaks
  // in clear spells, building ahead of the rain and breaking up after it (scripts/clouds_page.js).
  const skies=[[0,.30,.40],[40,.36,.50],[70,.58,.30],[87,.72,.10],[130,.80,0],[160,.70,0],[215,.52,.10],[250,.42,.30],[290,.30,.40],[340,.30,.40]];
  const seasons=['Spring','Summer','Autumn','Winter'];
  function weather(clock){
    let elapsed=0,season=0,pinned='auto',lastMode,lastKey,result;
    // Snowpack belongs to simulated play time, independent of the clock lock.
    // 4 inches fills this map's ploughed verge. Visual coverage tops out at 1.
    let inches=.4;
    function settle(dt){
      const scene=observe();
      if(scene.season!==3)return;
      const fall=scene.flurries;
      const change=fall>0?.078*fall:-(.009+.023*(1-scene.night));
      inches=clamp(inches+change*clamp(dt,0,1),0,4);
    }
    const observe=()=>{
      const source=clock.sample(),s=source.snow?3:season;
      const key=Math.floor(elapsed*4)+'/'+s+'/'+pinned+'/'+(s===3?Math.floor(inches*100+.0001):0);
      if(lastMode===source&&lastKey===key)return result;
      lastMode=source;lastKey=key;
      const beat=elapsed%340;
      const next=fronts.findIndex(a=>a[0]>beat),a=fronts[next-1],b=fronts[next];
      const mix=smooth((beat-a[0])/(b[0]-a[0]));
      let [rain,fog,wet]=[1,2,3].map(i=>a[i]+(b[i]-a[i])*mix);
      const sky=skies.findIndex(k=>k[0]>beat),ka=skies[sky-1],kb=skies[sky],kt=smooth((beat-ka[0])/(kb[0]-ka[0]));
      let [cover,cirrus]=[1,2].map(i=>ka[i]+(kb[i]-ka[i])*kt);
      if(pinned==='clear'){cover=.30;cirrus=.45;}
      if(pinned==='rain'){cover=.80;cirrus=0;}
      if(pinned==='fog'){cover=.50;cirrus=0;}
      if(pinned==='clear')rain=fog=wet=0;
      if(pinned==='rain'){rain=.86;fog=.12;wet=.88;}
      if(pinned==='fog'){rain=0;fog=.82;wet=.34;}
      const winter=s===3,flurries=winter?(pinned==='clear'||pinned==='fog'?0:pinned==='rain'?1:.71+.28*rain):0;
      const snow=winter?Math.sqrt(Math.floor(inches*100+.0001)/400):0;
      if(winter){rain=0;wet=clamp(.12+.23*(1-snow)+(flurries?0:.21),0,1);}
      const haze=s===1?.16:0,flat=clamp(rain*.5+fog*.36+haze,0,.8);
      if(flurries){cover=Math.max(cover,.54+.35*flurries);cirrus=0;}
      if(s===1)cover*=.85;
      result={...source,rain,wet,snow,cover,cirrus,fogAmount:fog,season:s,flurries,grip:winter?.89-.23*snow:1-wet*.30,
        fogD:source.fogD*(1+fog*4.9+rain*1.15+haze+flurries*1.9)};
      for(const k of ['zen','hor','fog','sky','sunCol']){
        const v=source[k];if(!v)continue;
        const grey=(v[0]*.24+v[1]*.55+v[2]*.21)*(k==='sunCol'?.74:1);
        result[k]=v.map((c,i)=>c+(grey*(i===2?1.08:1)-c)*flat);
      }
      // Under rain cloud the sun is mostly gone: weak soft shadows, light from the whole sky, a darker
      // sky. cloud is how much of the sky is covered, for the sky itself and the stars.
      if(rain>0){
        if(result.sunCol)result.sunCol=result.sunCol.map(c=>c*(1-.74*rain));
        if(result.sky)result.sky=result.sky.map(c=>c*(1+.10*rain));
        for(const k of ['zen','hor','fog'])if(result[k])result[k]=result[k].map(c=>c*(1-.20*rain));
      }
      result.cloud=clamp(Math.max(rain*1.15+fog*.55,flurries*.97),0,1);
      if(haze)result.tint=source.tint.map((v,i)=>v*(i===0?1.025:i===2?.97:1));
      return result;
    };
    return {get hour(){return clock.hour;},get live(){return clock.live;},set live(v){clock.live=v;},
      get selected(){return clock.selected;},label:()=>clock.label(),sample:observe,
      advance(dt){settle(dt);clock.advance(dt);if(clock.live)elapsed=(elapsed+clamp(dt,0,1))%340;return observe();},
      select(key){if(key==='winter'&&season!==3)inches=.4;clock.select(key);if(key==='winter')season=3;else if(season===3)season=0;lastKey=null;},
      setWeather(value){if(['auto','clear','rain','fog'].includes(value)){pinned=value;lastKey=null;}},
      setSeason(value){if(Number.isInteger(value)&&value>=0&&value<4){
        if(value===3&&season!==3)inches=.4;if(clock.selected==='winter'&&value!==3)clock.select('noon');season=value;lastKey=null;}},
      snapshot(){return {...clock.snapshot(),weatherSeconds:elapsed,weather:pinned,season,snowInches:season===3?inches:0};},
      restore(save){clock.restore(save);elapsed=Number.isFinite(save?.weatherSeconds)?clamp(save.weatherSeconds,0,339.999):0;
        season=Number.isInteger(save?.season)?clamp(save.season,0,3):(save?.winter?3:0);
        inches=season===3?(Number.isFinite(save?.snowInches)?clamp(save.snowInches,0,4):1.85):.4;
        pinned=['auto','clear','rain','fog'].includes(save?.weather)?save.weather:'auto';lastKey=null;}
    };
  }
  const beam={hatch:[43,.40],sedan:[52,.36],wagon:[53,.37],cruiser:[54,.37],police:[58,.36],
    taxi:[50,.39],classic:[36,.45],van:[49,.42],truck:[60,.39],wreck:[0,.4],motorbike:[37,.32],bmx:[0,.4]};
  const beamFor=n=>beam[n]||beam.sedan;
  const wheelCache=new WeakMap();
  function wheels(model){
    if(wheelCache.has(model))return wheelCache.get(model);
    const groups=[[],[],[],[]];
    for(const face of model.wheelFaces||[]){
      const o=(Math.abs(face)-1)*9;
      for(let k=o;k<o+9;k+=3){
        const x=model.pos[k],y=model.pos[k+1],z=model.pos[k+2];
        groups[(z<0?2:0)+(x>0?1:0)].push([x,y,z]);
      }
    }
    const out=groups.map(g=>g.length?[0,1,2].map(k=>{
      const vals=g.map(p=>p[k]);return (Math.min(...vals)+Math.max(...vals))*.5;
    }):null);
    wheelCache.set(model,out);return out;
  }
  function contact(d,model,p,energy,powered=true){
    if(!p||!model||!Number.isFinite(energy)||energy<10)return;
    const r=model.wheelRadius||.33;
    const axle=wheels(model);
    for(let i=0;i<4;i++){
      const w=axle[i];if(!w)continue;
      if(Math.abs(w[0]-p[0])<.42 && Math.hypot(w[1]-p[1],w[2]-p[2])<r+.14)
        d.tireMask=(d.tireMask||0)|(1<<i);
    }
    if(powered&&energy>=68&&p[2]>model.max[2]*.47&&p[1]<model.max[1]*.72)d.oilLeak=true;
  }
  function mechanical(d,car,input,dt,powered=true){
    const mask=d.tireMask||0,left=((mask>>1)&1)+((mask>>3)&1),right=(mask&1)+((mask>>2)&1);
    if(!powered){d.oilLeak=false;d.stall=0;d.hotwire=0;}
    if(d.oilLeak)d.oil=Math.max(0,(d.oil??1)-dt*(.0025+Math.abs(car.v)*.00022));
    const oil=d.oil??1;
    if(d.stall>0)d.stall=Math.max(0,d.stall-dt);
    if(d.hotwire>0)d.hotwire=Math.max(0,d.hotwire-dt);
    if(powered&&d.hp>0&&d.hp<410&&input.gas&&!(d.stall>0)){
      d.strain=(d.strain||0)+dt*((410-d.hp)/410+(d.oilLeak?(1-oil)*.5:0));
      if(d.strain>4.25){d.stall=1.35;d.strain=0;}
    }
    input.turn=clamp(input.turn+(right-left)*.105*clamp(car.v/6,-1,1),-1,1);
    return {grip:Math.max(.43,1-(left+right)*.145),power:d.stall>0||d.hotwire>0?0:
      (1-.085*(left+right))*(1-(d.oilLeak?(1-oil)*.37:0)),lean:(left-right)*.023};
  }
  function serial(d){
    return {tireMask:(d.tireMask|0)&15,oilLeak:d.oilLeak===true,oil:Number.isFinite(d.oil)?clamp(d.oil,0,1):1,
      strain:Number.isFinite(d.strain)?clamp(d.strain,0,4.25):0,stall:Number.isFinite(d.stall)?clamp(d.stall,0,1.35):0,
      hotwire:Number.isFinite(d.hotwire)?clamp(d.hotwire,0,2.6):0,unlocked:d.unlocked===true,
      roofPaint:[0,1,2].includes(d.roofPaint)?d.roofPaint:0,rims:[0,1,2,3].includes(d.rims)?d.rims:0,
      stance:[0,1,2,3].includes(d.stance)?d.stance:0,motor:[1,2].includes(d.motor)?d.motor:0,   // v50: Drift spec, Stage 2
      tires:d.tires===1?1:0,diff:d.diff===1?1:0,
      coat:Number.isInteger(d.coat)&&d.coat>0&&d.coat<=9?d.coat:0,
      tint:d.tint===true,hydraulics:d.hydraulics===true,odometer:Number.isFinite(d.odometer)?clamp(d.odometer,0,1e6):0,
      headMode:[0,1,2].includes(d.headMode)?d.headMode:0};
  }
  return {weather,contact,mechanical,serial,wheels,beamFor,seasons};
})();


;/* @street-part world-tiles.js */
// Only an entire model inside the geometric shadow of a *drawn opaque wall*
// can be hidden. All tests use the current camera, including its elevation.
globalThis.GRWorldOcclusion=(()=>{
  let cells=new Map(),bounds={},active=[];
  function init(rectangles,modelBounds){
    cells=new Map();bounds=modelBounds||{};
    for(const [tile,rows] of Object.entries(rectangles||{}))for(const q of rows){
      const x=(q[0]+q[2])/2,z=(q[1]+q[3])/2,key=Math.floor(x/110)+','+Math.floor(z/110);
      if(!cells.has(key))cells.set(key,[]);
      cells.get(key).push({tile,q,x,z,area:Math.hypot(q[2]-q[0],q[3]-q[1])*(q[5]-q[4])});
    }
  }
  function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  function volume(q,eye){
    const [x,z,X,Z,low,high]=q,c=[(x+X)/2,(low+high)/2,(z+Z)/2];
    const quad=[[x,low,z],[X,low,Z],[X,high,Z],[x,high,z]];
    const rays=quad.map(p=>p.map((s,i)=>s-eye[i]));
    const toward=c.map((s,i)=>s-eye[i]),norm=[Z-z,0,x-X],length=Math.hypot(...norm);
    if(Math.abs(dot(norm,toward))<1.8*length)return null;
    const planes=[];
    function add(n,p){
      const len=Math.hypot(...n);if(len<.001)return false;
      const k=(dot(n,toward)<0?-1:1)/len;
      const unit=n.map(s=>s*k);planes.push([...unit,-dot(unit,p)]);return true;
    }
    add(norm,c);
    for(let i=0;i<4;i++)if(!add(cross(rays[i],rays[(i+1)%4]),eye))return null;
    return planes;
  }
  function prepare(tiles,eye){
    active=[];
    if(eye[0]<-1050||eye[0]>1700||eye[2]<-900||eye[2]>1350)return;
    const candidates=[],drawn=new Set(tiles.filter(t=>t.drawCity).map(t=>t.meta.key.join('_')));
    for(let i=Math.floor((eye[0]-190)/110);i<=Math.floor((eye[0]+190)/110);i++)
      for(let j=Math.floor((eye[2]-190)/110);j<=Math.floor((eye[2]+190)/110);j++)
        for(const wall of cells.get(i+','+j)||[]){
          if(!drawn.has(wall.tile))continue;
          const dx=wall.x-eye[0],dz=wall.z-eye[2],d2=dx*dx+dz*dz;
          if(d2>190*190)continue;
          const score=wall.area/(12+d2);
          if(score>.035)candidates.push([score,wall.q]);
        }
    candidates.sort((a,b)=>b[0]-a[0]);
    for(const [,q] of candidates.slice(0,10)){const v=volume(q,eye);if(v)active.push(v);}
  }
  function hidden(id){
    const b=bounds[id];if(!b)return false;
    // The minimum signed distance over all eight AABB corners is analytic.
    // Every corner must be behind all five planes with a positive clearance.
    return active.some(planes=>planes.every(([x,y,z,d])=>
      x*b[0]+y*b[1]+z*b[2]+d-Math.abs(x)*b[3]-Math.abs(y)*b[4]-Math.abs(z)*b[5]>.055));
  }
  return {init,prepare,hidden};
})();

// The index is small. Geometry, LODs and foot-contact fixtures follow the player.
globalThis.GRBakedWorld=(()=>{
  let models={},readBlob,ready;
  const fixed=[],groups=new Map(),waiting=[];
  let inflight=0,uploads=0,focusX=0,focusZ=0,stamp=0;
  const clock=()=>performance.now();
  async function binary(url){
    const blob=await readBlob(url),b=await blob.arrayBuffer(),v=new Uint8Array(b,0,Math.min(2,b.byteLength));
    // Some static hosts serve the gzip content-encoding themselves.
    if(v[0]!==31||v[1]!==139)return b;
    return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  function parseModels(buffer){
    const view=new DataView(buffer);
    if(view.getUint32(0,true)!==0x314d5747)throw Error('Unknown district mesh format');
    const n=view.getUint32(4,true),entries=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,8,n)).replace(/\0+$/,'')),records=new Map();
    let o=8+n;
    function take(T,length){const data=new T(buffer,o,length);o+=(data.byteLength+3)&~3;return data;}
    for(const [id,v,t] of entries)records.set(id,{pos:take(Float32Array,v*3),mat:take(Uint8Array,v),uv:take(Uint16Array,v*2),idx:take(Uint32Array,t*3)});
    if(o!==buffer.byteLength)throw Error('Invalid district mesh length');
    return records;
  }
  function init(getBlob,needMeshes=true){
    if(ready)return ready;
    readBlob=getBlob||((url)=>fetch(url).then(r=>{if(!r.ok)throw Error('Could not read '+url);return r.blob();}));
    const json=name=>readBlob(name).then(b=>b.text()).then(JSON.parse);
    // v16.97: the street packs' poles (scripts/pack_poles_page.js) are read here, with the index, where they were part
    // of the script bundle until v16.96. The street page's start-up waits for this, so the poles are in place before
    // anything can drive; the page's script has run by then and added the props further down it (the barriers), which
    // is why each pole is put into its cell where it stood before (the register hook of scripts/pack_poles_build.py),
    // not after them. Without the list the street still loads: its poles neither stop a car nor fall, and the console
    // says so.
    const poles=needMeshes&&typeof GRPackPoles!=='undefined'?json('world/data/pack-poles.json').catch(e=>{console.warn('Street poles:',e.message);return null;}):null;
    ready=Promise.all([needMeshes?json('world/manifest.json'):null,json('world/data/hall.json'),json('world/data/roosevelt.json'),json('world/data/edges.json'),poles])
      .then(([index,hall,roosevelt,edges,poles])=>{
        if(index&&index.version!==1)throw Error('Unknown world manifest');
        if(poles)GRPackPoles.use(poles);
        models=index?.models||{};if(index)GRWorldOcclusion.init(index.occluders,index.modelBounds);GRWorldDistricts({hall,roosevelt,edges});
      });
    return ready;
  }
  function next(){
    if(inflight>=2||!waiting.length)return;
    const item=waiting.shift();inflight++;
    binary('world/models/'+item.key+'.bin.gz').then(parseModels).then(data=>{item.data=data;item.error=false;},e=>{
      console.warn('District mesh:',item.key,e.message);item.error=true;item.retry=clock()+1800;
    }).finally(()=>{inflight--;item.resolve();next();});
  }
  function demand(key){
    let item=groups.get(key);
    if(item&&!(item.error&&clock()>item.retry)){item.used=stamp;return item;}
    let resolve;
    const promise=new Promise(done=>{resolve=done;});
    item={key,data:null,promise,resolve,used:stamp};
    groups.set(key,item);waiting.push(item);next();return item;
  }
  function begin(x,z){
    focusX=x;focusZ=z;stamp=clock();uploads=0;
    for(const [key,item] of groups)if((item.data||item.error)&&stamp-item.used>8000)groups.delete(key);
  }
  function geometry(h){
    // v50: a model made at run time (h.build: Tío Beto's garage, GRBetoGarage) instead of one from the baked index.
    if(h.build)return h.built||(h.built=h.build());
    const key=models[h.id];
    if(!key)throw Error('Missing baked model '+h.id);
    return demand(key).data?.get(h.id);
  }
  function dynamic(pack,h,upload){
    const g=geometry(h);if(!g||uploads>=2)return null;
    uploads++;return upload(pack,h,g);
  }
  function register(pack,h){if(!models[h.id]&&!h.build)return false;const item={pack,h,draw:null};fixed.push(item);return item;}
  function fixedDraw(upload,release){
    const list=[];
    for(const item of fixed){
      const {h,pack}=item,d=Math.hypot(h.x-focusX,h.z-focusZ),range=h.drawRange??850;
      if(d>range+165){if(item.draw){if(h.panes)GRPropEffects.releaseGlass(item.draw.mesh);if(typeof GRPackPoles!=='undefined')GRPackPoles.release(item.draw.mesh);release(item.draw.mesh);item.draw=null;}continue;}
      if(!item.draw&&d<range+76)item.draw=dynamic(pack,h,upload);
      // v50 (WS5): a model with show() is drawn only while it says so (the crew's shop sign after m12); it stays uploaded.
      if(item.draw&&(!h.show||h.show()))list.push(item.draw);
    }
    return list;
  }
  async function warm(x,z,upload){
    begin(x,z);
    // Restoring a save can warm two overlapping neighbourhoods at startup.
    const local=fixed.filter(({h,draw})=>!draw&&Math.hypot(h.x-x,h.z-z)<(h.drawRange??850)+76);
    await Promise.all(local.filter(({h})=>!h.build).map(({h})=>demand(models[h.id]).promise));
    for(const it of local){
      if(it.draw)continue; // another warm or stream may have finished during the await
      const g=geometry(it.h);if(g)it.draw=upload(it.pack,it.h,g);
    }
  }
  async function grid(file){
    const key=file.slice(2,-4),buf=await binary('world/grids/'+key+'.bin.gz'),view=new DataView(buf);
    if(view.getUint32(0,true)!==0x31475747)throw Error('Unknown district collision grid');
    const n=view.getUint32(4,true),[W,H,x0,z0,layers,swimming]=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,8,n)).replace(/\0+$/,''));
    if(layers!==5||W<1||H<1||W*H>4000000)throw Error('Invalid city grid bounds');
    const cells=W*H;let o=8+n;
    function take(T,k){const a=new T(buf,o,k);o+=(a.byteLength+3)&~3;return a;}
    const result={W,H,x0,z0,L:take(Int16Array,cells*layers),cls:take(Uint8Array,cells),name:take(Uint16Array,cells),
      water:take(Uint8Array,cells),wLo:take(Int16Array,cells),wHi:take(Int16Array,cells),wLo2:take(Int16Array,cells),wHi2:take(Int16Array,cells)};
    if(swimming)result.swimHeights=take(Int16Array,cells);
    if(o!==buf.byteLength)throw Error('Invalid city grid length');
    return result;
  }
  // v16.99 (Pass C): the tile's height field (scripts/height_field_page.js over its grid), baked by
  // scripts/bake_world_tiles.cjs: 'GWH1', [W,H,x0,z0,4], then the four channels one after another, W*H floats each
  // (they pack smaller that way), interleaved here into the RGBA floats the page uploads. The page checks it against
  // the grid.
  async function heights(file){
    const key=file.slice(2,-4),buf=await binary('world/heights/'+key+'.bin.gz'),view=new DataView(buf);
    if(view.getUint32(0,true)!==0x31485747)throw Error('Unknown height field');
    const n=view.getUint32(4,true),[W,H,x0,z0,channels]=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,8,n)).replace(/\0+$/,'')),o=8+n;
    if(channels!==4||W<1||H<1||W*H>4000000||o+W*H*16!==buf.byteLength)throw Error('Invalid height field');
    const cells=W*H,planes=new Float32Array(buf,o,cells*4),d=typeof Float16Array==="function"?new Float16Array(cells*4):new Float32Array(cells*4);
    for(let c=0,k=0;c<cells;c++,k+=4){d[k]=planes[c];d[k+1]=planes[cells+c];d[k+2]=planes[2*cells+c];d[k+3]=planes[3*cells+c];}
    return {W,H,x0,z0,d};
  }
  async function surface(file){
    return binary('world/city/'+file.replace(/\.txt$/,'.bin.gz'));
  }
  return {init,surface,grid,heights,begin,dynamic,register,fixedDraw,warm};
})();


;/* @street-part world-districts.js */
globalThis.GRWorldDistricts=function(raw){
// Original street-view architecture for the Hall/Century industrial district.
// World coordinates use the same fitted road alignment as the collision and map.
window.GRHallFactories = (() => {
  const data = raw.hall;
  const palette = {
    3:[.35,.35,.335,'asphalt'], 6:[.64,.62,.56,'concrete'], 7:[.41,.40,.37,'concrete'],
    10:[.60,.32,.225,'brick'], 11:[.45,.245,.175,'brick'], 12:[.73,.71,.64],
    18:[.47,.475,.46], 28:[.20,.235,.23], 29:[.63,.61,.53], 30:[.28,.305,.30],
    31:[.155,.175,.17], 34:[.34,.47,.46,null,1], 37:[.34,.28,.235], 40:[.83,.80,.69],
    41:[.76,.61,.25], 48:[.83,.73,.51], 54:[.62,.67,.66], 55:[.73,.745,.71],
    56:[.44,.49,.495], 60:[.50,.26,.20], 61:[.67,.38,.30], 62:[.48,.45,.40,'concrete'], 63:[.61,.63,.62], 57:[.34,.39,.37], 58:[.56,.585,.565], 59:[.55,.52,.46]
  };
  function xz(h,x,z){
    return [h.x+Math.cos(h.a)*x+Math.sin(h.a)*z,h.z-Math.sin(h.a)*x+Math.cos(h.a)*z];
  }
  function inside(p,x,z,pad=0){
    const dx=x-p.x,dz=z-p.z,c=Math.cos(p.a),s=Math.sin(p.a);
    return Math.abs(dx*c-dz*s)<=p.w/2+pad && Math.abs(dx*s+dz*c)<=p.d/2+pad;
  }
  const buildings=data.buildings, yards=data.yards;
  const rails=data.rail.map(line=>{
    const middle=line.points[Math.floor(line.points.length/2)];
    return {...line,x:middle[0],z:middle[1],a:0,y:0,style:'rail'};
  });
  const sites=buildings.concat(yards,rails);
  const distanceToLine=(ax,az,bx,bz,x,z)=>{
    const dx=bx-ax,dz=bz-az;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
    return Math.hypot(x-ax-dx*t,z-az-dz*t);
  };
  // The sparse cell table lets the hood and foliage importers query this once per
  // instance without walking every track and all 3 km of freeway for each item.
  const network=new Map();
  for(const path of data.rail.concat(data.roadClearance)){
    const radius=path.radius||3.5;
    for(let i=1;i<path.points.length;i++){
      const [ax,az]=path.points[i-1],[bx,bz]=path.points[i];
      const edge={ax,az,bx,bz,radius};
      for(let ix=Math.floor((Math.min(ax,bx)-radius-6)/64);ix<=Math.floor((Math.max(ax,bx)+radius+6)/64);ix++)
      for(let iz=Math.floor((Math.min(az,bz)-radius-6)/64);iz<=Math.floor((Math.max(az,bz)+radius+6)/64);iz++){
        const key=ix+','+iz;if(!network.has(key))network.set(key,[]);network.get(key).push(edge);
      }
    }
  }
  function inNetwork(x,z,pad){
    const cell=network.get(Math.floor(x/64)+','+Math.floor(z/64));
    return cell&&cell.some(e=>distanceToLine(e.ax,e.az,e.bx,e.bz,x,z)<e.radius+pad);
  }
  for(const h of sites){
    h.y=h.y||0; h.boxes=[]; // Large footprints are indexed over their entire area below.
  }
  function broad(x,z){return x>=data.bounds[0]&&z>=data.bounds[1]&&x<=data.bounds[2]&&z<=data.bounds[3];}
  function replaced(x,z,pad=0){
    return broad(x,z)&&(data.clear.some(zone=>inside(zone,x,z,pad)) || inNetwork(x,z,pad));
  }
  function occupied(x,z,pad=0){return broad(x,z)&&buildings.some(h=>inside(h,x,z,pad));}
  function clearHood(k,x,z,angle=0,length=0){
    if(/^(girder|pcap|pcol|hwlight)$/.test(k)){
      return data.legacyFreeway.some((p,i)=>i&&distanceToLine(...p,...data.legacyFreeway[i-1],x,z)<19.5);
    }
    if(/^(spcol|spwall|blamp|bluelight)$/.test(k))return false;
    if(replaced(x,z))return true;
    if(/^fence_|^(curb|hedge)$/.test(k)){
      const count=Math.min(64,Math.ceil(Math.abs(length)/2));
      for(let i=1;i<=count;i++){
        const t=length*i/count;if(replaced(x+t*Math.cos(angle),z-t*Math.sin(angle))) return true;
      }
    }
    return false;
  }
  function filterRows(rows,stride,allow){
    const kept=[];
    for(let i=0;i<rows.length;i+=stride)if(allow(rows[i],rows[i+2])){
      for(let k=0;k<stride;k++)kept.push(rows[i+k]);
    }
    return kept;
  }
  // Only object ids that actually carry a baked generic roof can be retired.
  // Unrelated pavement and bridge ids share the same 16-bit id space.
  function registerGrid(grid){
    for(const h of buildings){
      const p={kind:'box',x:h.x,y:h.y,z:h.z,h:Math.PI-h.a,hl:h.d/2,hw:h.w/2,top:h.height};
      const corners=[xz(h,-p.hw,-p.hl),xz(h,p.hw,-p.hl),xz(h,p.hw,p.hl),xz(h,-p.hw,p.hl)];
      const cells=axis=>corners.map(v=>Math.floor(v[axis]/20));
      const xs=cells(0),zs=cells(1);
      for(let z=Math.min(...zs);z<=Math.max(...zs);z++)for(let x=Math.min(...xs);x<=Math.max(...xs);x++){
        const key=x+','+z;if(!grid.has(key)) grid.set(key,[]);grid.get(key).push(p);
      }
    }
  }
  // v16.43 (item 27): the loft's loading-door lights, [x, y, z, ground y, pool x, pool z], and their night glow and pool.
  const lamps=[];
  for(const h of sites.filter(s=>s.id==='hall-401-loft'))for(const i of [2,5]){
    const step=h.w/8,l=-h.w/2+i*step+.48,cx=l+(step-.68)/2,[x,z]=xz(h,cx,h.d/2+.17),[px,pz]=xz(h,cx,h.d/2+3.2);
    lamps.push([x,h.y+3.8,z,h.y,px,pz]);
  }
  for(const h of sites.filter(s=>s.style==='shed'))for(const u of [-3.2,3.2]){   // v16.44: the loading shed's door lights
    const [x,z]=xz(h,u,h.d/2+.17),[px,pz]=xz(h,u,h.d/2+3.4);
    lamps.push([x,h.y+3.8,z,h.y,px,pz]);
  }
  function glows(eye,night,glow){
    if(night<.3)return;
    for(const [x,y,z,ground,px,pz] of lamps){
      const d=Math.hypot(x-eye[0],z-eye[2]);if(d>280)continue;
      glow(x,y,z,.9,1,.64,.32,.8*night);
      if(d<160)glow(px,ground+.2,pz,6.5,1,.64,.32,.2*night,3);
    }
  }
  return {data,buildings,yards,sites,palette,xz,inside,occupied,replaced,clearHood,filterRows,registerGrid,lamps,glows};
})();

// Superseded native architecture and scenery in the Michigan Street campus.
window.GRMedicalClear=(()=>{
  const data={"bounds":[804,-405,1283,-199],"clear":[[[816.0,-302.0],[813.17,-300.83],[812.0,-298.0],[812.0,-216.0],[813.17,-213.17],[816.0,-212.0],[890.0,-212.0],[892.83,-213.17],[894.0,-216.0],[894.0,-298.0],[892.83,-300.83],[890.0,-302.0]],[[972.0,-263.0],[969.17,-261.83],[968.0,-259.0],[968.0,-214.0],[969.17,-211.17],[972.0,-210.0],[1009.0,-210.0],[1009.0,-206.0],[1010.17,-203.17],[1013.0,-202.0],[1078.0,-202.0],[1081.33,-203.78],[1087.33,-212.78],[1088.0,-215.0],[1088.0,-288.0],[1086.83,-290.83],[1084.0,-292.0],[1037.0,-292.0],[1034.17,-290.83],[1033.0,-288.0],[1033.0,-263.0]],[[1084.14,-275.04],[1084.0,-274.0],[1084.0,-228.0],[1085.17,-225.17],[1088.0,-224.0],[1126.0,-224.0],[1128.83,-225.17],[1130.0,-228.0],[1130.0,-239.0],[1145.0,-239.0],[1147.83,-240.17],[1149.0,-243.0],[1149.0,-274.0],[1148.86,-275.04],[1147.89,-278.66],[1147.09,-280.2],[1144.24,-283.58],[1143.34,-284.37],[1138.81,-287.27],[1138.06,-287.64],[1132.16,-289.86],[1131.55,-290.04],[1124.68,-291.44],[1124.14,-291.51],[1116.76,-291.99],[1116.24,-291.99],[1108.86,-291.51],[1108.32,-291.44],[1101.45,-290.04],[1100.84,-289.86],[1094.94,-287.64],[1094.19,-287.27],[1089.66,-284.37],[1088.76,-283.58],[1085.91,-280.2],[1085.11,-278.66]],[[1183.0,-375.0],[1180.17,-373.83],[1179.0,-371.0],[1179.0,-350.0],[1179.53,-348.02],[1183.53,-341.02],[1184.78,-339.67],[1193.78,-333.67],[1194.63,-333.24],[1205.63,-329.24],[1206.78,-329.01],[1224.78,-328.01],[1225.3,-328.01],[1252.3,-330.01],[1253.05,-330.14],[1275.05,-336.14],[1277.18,-337.57],[1278.0,-340.0],[1278.0,-384.0],[1276.83,-386.83],[1274.0,-388.0],[1208.0,-388.0],[1205.17,-386.83],[1204.0,-384.0],[1204.0,-375.0]],[[969.21,-298.26],[966.21,-289.26],[966.0,-288.0],[966.0,-276.0],[966.05,-275.34],[968.05,-263.34],[969.41,-260.95],[972.0,-260.0],[1030.0,-260.0],[1032.83,-261.17],[1034.0,-264.0],[1034.0,-285.0],[1033.85,-286.1],[1031.85,-293.1],[1029.68,-295.63],[1016.68,-301.63],[1015.5,-301.97],[999.5,-303.97],[998.77,-303.99],[981.77,-302.99],[981.13,-302.9],[972.13,-300.9]],[[976.0,-397.18],[974.0,-352.18],[975.44,-348.93],[981.44,-343.93],[984.0,-343.0],[1013.72,-343.0],[1027.43,-341.04],[1027.6,-341.02],[1047.6,-339.02],[1048.17,-339.0],[1072.17,-340.0],[1073.66,-340.36],[1084.66,-345.36],[1086.5,-347.06],[1091.5,-356.06],[1092.0,-358.0],[1092.0,-385.0],[1091.33,-387.22],[1083.33,-399.22],[1080.2,-401.0],[1020.2,-404.0],[1019.7,-403.99],[979.7,-400.99],[977.13,-399.79]]]};
  const zones=data.clear.map(points=>{
    const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
    return {points,x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)};
  });
  const [west,north,east,south]=data.bounds;
  function replaced(x,z,pad=0){
    if(x<west-pad||x>east+pad||z<north-pad||z>south+pad)return false;
    for(const area of zones){
      if(x<area.x0-pad||x>area.x1+pad||z<area.z0-pad||z>area.z1+pad)continue;
      let inside=false;
      const p=area.points;
      for(let i=0,j=p.length-1;i<p.length;j=i++){
        const [ax,az]=p[j],[bx,bz]=p[i],dx=bx-ax,dz=bz-az;
        if((az>z)!==(bz>z) && x<ax+dx*(z-az)/dz)inside=!inside;
        const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
        if((x-ax-t*dx)**2+(z-az-t*dz)**2<=pad*pad+1e-8)return true;
      }
      if(inside)return true;
    }
    return false;
  }
  function cutsSegment(ax,az,bx,bz){
    if(Math.max(ax,bx)<west||Math.min(ax,bx)>east||Math.max(az,bz)<north||Math.min(az,bz)>south)return false;
    if(replaced(ax,az)||replaced(bx,bz))return true;
    const x=bx-ax,z=bz-az;
    for(const {points} of zones)for(let i=0,j=points.length-1;i<points.length;j=i++){
      const [cx,cz]=points[j],[dx,dz]=points[i],u=dx-cx,v=dz-cz,den=x*v-z*u;
      if(Math.abs(den)<1e-9)continue;
      const t=((cx-ax)*v-(cz-az)*u)/den,s=((cx-ax)*z-(cz-az)*x)/den;
      if(t>=0&&t<=1&&s>=0&&s<=1)return true;
    }
    return false;
  }
  return {replaced,cutsSegment};
})();

// Original Medical Mile exteriors, fitted to the game's Michigan Street grade.
window.GRMedicalMile = (() => {
  'use strict';
  const data={"sites":[{"id":"vai","style":"institute","name":"Van Andel Institute","x":854,"y":21,"z":-256,"height":33,"footprint":[[816,-298],[816,-216],[890,-216],[890,-298]],"roof":[124,162,159],"entry":[873,-302],"boxes":[],"a":0},{"id":"butterworth","style":"hospital","name":"Butterworth Hospital","x":1033,"y":28.9,"z":-245,"height":38,"footprint":[[972,-259],[972,-214],[1013,-214],[1013,-206],[1078,-206],[1084,-215],[1084,-288],[1037,-288],[1037,-259]],"roof":[154,143,134],"entry":[1062,-293],"boxes":[],"a":0},{"id":"meijer-heart","style":"heart","name":"Fred and Lena Meijer Heart Center","x":1116,"y":31.0,"z":-258,"height":41,"footprint":[[1088,-274],[1088,-228],[1126,-228],[1126,-243],[1145,-243],[1145,-274],[1144.03,-277.62],[1141.18,-281.0],[1136.65,-283.9],[1130.75,-286.12],[1123.88,-287.52],[1116.5,-288.0],[1109.12,-287.52],[1102.25,-286.12],[1096.35,-283.9],[1091.82,-281.0],[1088.97,-277.62]],"roof":[171,181,174],"entry":[1120,-291],"boxes":[],"a":0},{"id":"cook-devos","style":"healthSciences","name":"Cook-DeVos Center for Health Sciences","x":1225,"y":33.8,"z":-358,"height":28.6,"footprint":[[1183,-371],[1183,-350],[1187,-343],[1196,-337],[1207,-333],[1225,-332],[1252,-334],[1274,-340],[1274,-384],[1208,-384],[1208,-371]],"roof":[178,184,185],"entry":[1204,-327],"boxes":[],"a":0},{"id":"childrens2009","style":"childrensConstruction","name":"Children\u2019s hospital construction","x":1000,"y":27.3,"z":-280,"height":52,"footprint":[[973,-297],[982,-299],[999,-300],[1015,-298],[1028,-292],[1030,-285],[1030,-264],[972,-264],[970,-276],[970,-288]],"roof":[113,125,128],"entry":[991,-304],"boxes":[],"a":0},{"id":"lemmen","style":"lemmenPavilion","name":"Lemmen-Holton Cancer Pavilion","x":1032,"y":28.6,"z":-372,"height":25.5,"footprint":[[980,-397],[1020,-400],[1080,-397],[1088,-385],[1088,-358],[1083,-349],[1072,-344],[1048,-343],[1028,-345],[1014,-347],[984,-347],[978,-352]],"roof":[135,147,147],"entry":[1050,-338],"boxes":[],"a":0}],"clear":[[[816.0,-302.0],[813.17,-300.83],[812.0,-298.0],[812.0,-216.0],[813.17,-213.17],[816.0,-212.0],[890.0,-212.0],[892.83,-213.17],[894.0,-216.0],[894.0,-298.0],[892.83,-300.83],[890.0,-302.0]],[[972.0,-263.0],[969.17,-261.83],[968.0,-259.0],[968.0,-214.0],[969.17,-211.17],[972.0,-210.0],[1009.0,-210.0],[1009.0,-206.0],[1010.17,-203.17],[1013.0,-202.0],[1078.0,-202.0],[1081.33,-203.78],[1087.33,-212.78],[1088.0,-215.0],[1088.0,-288.0],[1086.83,-290.83],[1084.0,-292.0],[1037.0,-292.0],[1034.17,-290.83],[1033.0,-288.0],[1033.0,-263.0]],[[1084.14,-275.04],[1084.0,-274.0],[1084.0,-228.0],[1085.17,-225.17],[1088.0,-224.0],[1126.0,-224.0],[1128.83,-225.17],[1130.0,-228.0],[1130.0,-239.0],[1145.0,-239.0],[1147.83,-240.17],[1149.0,-243.0],[1149.0,-274.0],[1148.86,-275.04],[1147.89,-278.66],[1147.09,-280.2],[1144.24,-283.58],[1143.34,-284.37],[1138.81,-287.27],[1138.06,-287.64],[1132.16,-289.86],[1131.55,-290.04],[1124.68,-291.44],[1124.14,-291.51],[1116.76,-291.99],[1116.24,-291.99],[1108.86,-291.51],[1108.32,-291.44],[1101.45,-290.04],[1100.84,-289.86],[1094.94,-287.64],[1094.19,-287.27],[1089.66,-284.37],[1088.76,-283.58],[1085.91,-280.2],[1085.11,-278.66]],[[1183.0,-375.0],[1180.17,-373.83],[1179.0,-371.0],[1179.0,-350.0],[1179.53,-348.02],[1183.53,-341.02],[1184.78,-339.67],[1193.78,-333.67],[1194.63,-333.24],[1205.63,-329.24],[1206.78,-329.01],[1224.78,-328.01],[1225.3,-328.01],[1252.3,-330.01],[1253.05,-330.14],[1275.05,-336.14],[1277.18,-337.57],[1278.0,-340.0],[1278.0,-384.0],[1276.83,-386.83],[1274.0,-388.0],[1208.0,-388.0],[1205.17,-386.83],[1204.0,-384.0],[1204.0,-375.0]],[[969.21,-298.26],[966.21,-289.26],[966.0,-288.0],[966.0,-276.0],[966.05,-275.34],[968.05,-263.34],[969.41,-260.95],[972.0,-260.0],[1030.0,-260.0],[1032.83,-261.17],[1034.0,-264.0],[1034.0,-285.0],[1033.85,-286.1],[1031.85,-293.1],[1029.68,-295.63],[1016.68,-301.63],[1015.5,-301.97],[999.5,-303.97],[998.77,-303.99],[981.77,-302.99],[981.13,-302.9],[972.13,-300.9]],[[976.0,-397.18],[974.0,-352.18],[975.44,-348.93],[981.44,-343.93],[984.0,-343.0],[1013.72,-343.0],[1027.43,-341.04],[1027.6,-341.02],[1047.6,-339.02],[1048.17,-339.0],[1072.17,-340.0],[1073.66,-340.36],[1084.66,-345.36],[1086.5,-347.06],[1091.5,-356.06],[1092.0,-358.0],[1092.0,-385.0],[1091.33,-387.22],[1083.33,-399.22],[1080.2,-401.0],[1020.2,-404.0],[1019.7,-403.99],[979.7,-400.99],[977.13,-399.79]]],"bounds":[804,-405,1283,-199]},sites=data.sites;
  const palette={
    6:[.72,.69,.60,'concrete'],7:[.45,.46,.435,'concrete'],
    10:[.60,.345,.26,'brick'],11:[.37,.23,.20,'brick'],12:[.80,.76,.65],
    18:[.51,.535,.51],27:[.26,.29,.295],30:[.31,.35,.355],31:[.15,.19,.205],
    33:[.22,.365,.415],34:[.355,.56,.595,null,.45],35:[.43,.63,.58],
    41:[.74,.405,.115],42:[.17,.43,.64,null,.35],43:[.17,.355,.54],48:[.61,.72,.73],54:[.64,.68,.68],55:[.82,.83,.79],
    56:[.405,.505,.545],57:[.72,.65,.51],58:[.455,.53,.545],59:[.63,.66,.65],
    60:[.57,.39,.29],61:[.76,.59,.46],62:[.70,.69,.61],63:[.345,.385,.385]
  };
  const signed=(p)=>p.reduce((v,a,i)=>{const b=p[(i+1)%p.length];return v+a[0]*b[1]-a[1]*b[0];},0);
  const clockwise=p=>signed(p)>0?p.slice().reverse():p;
  const orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  function inPolygon(poly,x,z){
    let hit=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const a=poly[i],b=poly[j];
      if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])hit=!hit;
    }
    return hit;
  }
  const inBounds=(x,z)=>x>=data.bounds[0]&&x<=data.bounds[2]&&z>=data.bounds[1]&&z<=data.bounds[3];
  const occupied=(x,z)=>inBounds(x,z)&&sites.some(s=>inPolygon(s.footprint,x,z));
  const replaced=(x,z)=>inBounds(x,z)&&data.clear.some(p=>inPolygon(p,x,z));
  for(const h of sites){
    const xs=h.footprint.map(p=>p[0]),zs=h.footprint.map(p=>p[1]);
    h.bounds=[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)];
  }
  // v16.42 (improvement list item 24): the tiling materials take metric coordinates, R to the metre: level along a wall
  // or roof (along the first edge on a flat face) and up or across it, from the face's own lowest corner, so their
  // pictures repeat at the material's own size whatever the face's size (the game brings R to that size per model).
  const METRIC=new Set([0,1,2,3,4,5,6,7,9,10,11,12,13,14,15,16,17,18,19,20,34,35]);
  function metricUV(p,R){
    const un=x=>{const l=Math.hypot(x[0],x[1],x[2])||1;return [x[0]/l,x[1]/l,x[2]/l];};
    let n=[0,0,0];
    for(let i=0;i<p.length;i++){const q=p[i],r=p[(i+1)%p.length];n[0]+=(q[1]-r[1])*(q[2]+r[2]);n[1]+=(q[2]-r[2])*(q[0]+r[0]);n[2]+=(q[0]-r[0])*(q[1]+r[1]);}
    n=un(n);
    const a=Math.abs(n[1])>.96?un([p[1][0]-p[0][0],0,p[1][2]-p[0][2]]):un([n[2],0,-n[0]]);
    const b=[n[1]*a[2]-n[2]*a[1],n[2]*a[0]-n[0]*a[2],n[0]*a[1]-n[1]*a[0]];
    const U=p.map(q=>q[0]*a[0]+q[1]*a[1]+q[2]*a[2]),V=p.map(q=>q[0]*b[0]+q[1]*b[1]+q[2]*b[2]),u0=Math.min(...U),v0=Math.min(...V);
    return p.map((q,i)=>[Math.min(65535,Math.round((U[i]-u0)*R)),Math.min(65535,Math.round((V[i]-v0)*R))]);
  }
  function registerGrid(grid){
    for(const h of sites){
      const [x,z,X,Z]=h.bounds;
      const prop={kind:'medical',footprint:h.footprint,x:h.x,z:h.z,y:h.y-6,top:h.height+6,id:h.id};
      for(let i=Math.floor(x/20);i<=Math.floor(X/20);i++)for(let j=Math.floor(z/20);j<=Math.floor(Z/20);j++){
        const key=i+','+j;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(prop);
      }
    }
  }
  return {data,sites,palette,inPolygon,replaced,occupied,registerGrid};
})();

// Original public-facing street furniture for the Michigan Street hill. All dimensions are metres.
window.GRMedicalFrontage = (() => {
  const items = GRData.get('airport-fixtures');
  const stone = 6, brick = 10, steel = 31, soil = 37, leaves = 54, lightLeaves = 55;
  const white = 56, teal = 57, wood = 58, navy = 59;
  const palette = {
    6:[.74,.70,.60,'concrete'], 10:[.44,.216,.15,'brick'], 31:[.19,.24,.24],
    37:[.16,.13,.10], 54:[.20,.30,.14], 55:[.31,.40,.20], 56:[.91,.90,.82],
    57:[.13,.39,.40], 58:[.46,.32,.20], 59:[.10,.18,.24], 36:[.80,.10,.08]
  };
  const text = {
    butterworth:['BUTTERWORTH','HOSPITAL'], heart:['MEIJER','HEART CENTER'],
    vai:['VAN ANDEL','INSTITUTE'], cook:['COOK-DEVOS','HEALTH SCIENCES'], lemmen:['LEMMEN-HOLTON','CANCER PAVILION']
  };
  // Each glyph is seven 5-bit rows. Continuous pixels in one row share a quad.
  const glyph = {
    ' ':[0,0,0,0,0,0,0], '-':[0,0,0,14,0,0,0], A:[14,17,17,31,17,17,17],
    B:[30,17,17,30,17,17,30], C:[14,17,16,16,16,17,14], D:[30,17,17,17,17,17,30],
    E:[31,16,16,30,16,16,31], F:[31,16,16,30,16,16,16], G:[14,17,16,23,17,17,14],
    H:[17,17,17,31,17,17,17], I:[14,4,4,4,4,4,14], J:[7,2,2,2,2,18,12],
    K:[17,18,20,24,20,18,17], L:[16,16,16,16,16,16,31], M:[17,27,21,21,17,17,17],
    N:[17,25,25,21,19,19,17], O:[14,17,17,17,17,17,14], P:[30,17,17,30,16,16,16],
    R:[30,17,17,30,20,18,17], S:[15,16,16,14,1,1,30], T:[31,4,4,4,4,4,4],
    U:[17,17,17,17,17,17,14], V:[17,17,17,17,17,10,4], W:[17,17,17,21,21,21,10]
  };
  // v16.42 (improvement list item 24): the tiling materials take metric coordinates, R to the metre: level along a wall
  // or roof (along the first edge on a flat face) and up or across it, from the face's own lowest corner, so their
  // pictures repeat at the material's own size whatever the face's size (the game brings R to that size per model).
  const METRIC=new Set([0,1,2,3,4,5,6,7,9,10,11,12,13,14,15,16,17,18,19,20,34,35]);
  function metricUV(p,R){
    const un=x=>{const l=Math.hypot(x[0],x[1],x[2])||1;return [x[0]/l,x[1]/l,x[2]/l];};
    let n=[0,0,0];
    for(let i=0;i<p.length;i++){const q=p[i],r=p[(i+1)%p.length];n[0]+=(q[1]-r[1])*(q[2]+r[2]);n[1]+=(q[2]-r[2])*(q[0]+r[0]);n[2]+=(q[0]-r[0])*(q[1]+r[1]);}
    n=un(n);
    const a=Math.abs(n[1])>.96?un([p[1][0]-p[0][0],0,p[1][2]-p[0][2]]):un([n[2],0,-n[0]]);
    const b=[n[1]*a[2]-n[2]*a[1],n[2]*a[0]-n[0]*a[2],n[0]*a[1]-n[1]*a[0]];
    const U=p.map(q=>q[0]*a[0]+q[1]*a[1]+q[2]*a[2]),V=p.map(q=>q[0]*b[0]+q[1]*b[1]+q[2]*b[2]),u0=Math.min(...U),v0=Math.min(...V);
    return p.map((q,i)=>[Math.min(65535,Math.round((U[i]-u0)*R)),Math.min(65535,Math.round((V[i]-v0)*R))]);
  }
  // Night: the red lamps on the roof masts and on the head of the children's hospital tower crane.
  // (Above mesh(): the game's bundle drops everything from mesh() to register().)
  const beacons=items.filter(i=>i.type==='beacon').map(i=>[i.x,i.y+i.height+.3,i.z]).concat([[982,92.2,-272]]);
  function glows(eye,night,glow){
    if(night<.3)return;
    for(const [x,y,z] of beacons)if(Math.hypot(x-eye[0],z-eye[2])<900)glow(x,y,z,2.4,1,.12,.08,.9*night);
  }
  function register(add) {
    for(const i of items){
      if(i.type==='beacon')continue;                     // on a roof
      // (not `boxes`: the game reads a model's `boxes` as [local x, local z, half width, half length, top])
      if(i.type==='climb'){for(const [x,y,z,h,hl,hw,top] of i.colliders)add({kind:'box',x,y,z,h,hl,hw,top});continue;}
      add({kind:'medicalFixture',x:i.x,y:i.y,z:i.z,h:-i.h,
      hw:i.width/2,hl:i.depth/2,top:i.type==='pylon'?2.7:i.type==='bench'?.9:.8});
    }
  }
  return {items,palette,register,beacons,glows};
})();

// Superseded native architecture and scenery in the Michigan Street campus.
window.GRRooseveltRetirement=(()=>{
  const data=GRData.get('harbor-clearance');
  const zones=data.clear.map(points=>{
    const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
    return {points,x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)};
  });
  const [west,north,east,south]=data.bounds;
  function replaced(x,z,pad=0){
    if(x<west-pad||x>east+pad||z<north-pad||z>south+pad)return false;
    for(const area of zones){
      if(x<area.x0-pad||x>area.x1+pad||z<area.z0-pad||z>area.z1+pad)continue;
      let inside=false;
      const p=area.points;
      for(let i=0,j=p.length-1;i<p.length;j=i++){
        const [ax,az]=p[j],[bx,bz]=p[i],dx=bx-ax,dz=bz-az;
        if((az>z)!==(bz>z) && x<ax+dx*(z-az)/dz)inside=!inside;
        const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
        if((x-ax-t*dx)**2+(z-az-t*dz)**2<=pad*pad+1e-8)return true;
      }
      if(inside)return true;
    }
    return false;
  }
  function cutsSegment(ax,az,bx,bz){
    if(Math.max(ax,bx)<west||Math.min(ax,bx)>east||Math.max(az,bz)<north||Math.min(az,bz)>south)return false;
    if(replaced(ax,az)||replaced(bx,bz))return true;
    const x=bx-ax,z=bz-az;
    for(const {points} of zones)for(let i=0,j=points.length-1;i<points.length;j=i++){
      const [cx,cz]=points[j],[dx,dz]=points[i],u=dx-cx,v=dz-cz,den=x*v-z*u;
      if(Math.abs(den)<1e-9)continue;
      const t=((cx-ax)*v-(cz-az)*u)/den,s=((cx-ax)*z-(cz-az)*x)/den;
      if(t>=0&&t<=1&&s>=0&&s<=1)return true;
    }
    return false;
  }
  return {replaced,cutsSegment};
})();

// Original architecture built on the recorded Roosevelt Park footprint polygons.
window.GRRooseveltBlocks=(()=>{
  'use strict';
  const data=raw.roosevelt.layout,sites=data.sites,groupMap=new Map(),cells=new Map(),infill=raw.roosevelt.infill;
  const palette={6:[.66,.65,.61,'concrete'],7:[.47,.47,.43,'concrete'],10:[.51,.29,.22,'brick'],
    11:[.37,.28,.24],12:[.80,.76,.64],13:[.73,.74,.67],14:[.53,.60,.53],
    15:[.53,.59,.635],16:[.705,.595,.48],17:[.65,.655,.64],18:[.37,.345,.32],
    19:[.34,.34,.34],20:[.43,.405,.355],21:[.39,.36,.32],22:[.39,.38,.365],23:[.46,.41,.34],
    26:[.51,.39,.30],27:[.25,.27,.275],28:[.75,.73,.65],29:[.36,.27,.225],30:[.46,.47,.45],
    31:[.18,.205,.205],32:[.50,.44,.385],33:[.285,.36,.38],34:[.36,.475,.49,null,.25],
    37:[.51,.45,.38],40:[.75,.64,.39],48:[.67,.69,.63],54:[.66,.685,.665],55:[.81,.81,.75],
    56:[.45,.49,.46],57:[.65,.65,.59],58:[.59,.60,.56],59:[.67,.665,.60],62:[.69,.685,.63]};
  // v16.42 (improvement list item 24): the tiling materials take metric coordinates, R to the metre: level along a wall
  // or roof (along the first edge on a flat face) and up or across it, from the face's own lowest corner, so their
  // pictures repeat at the material's own size whatever the face's size (the game brings R to that size per model).
  const METRIC=new Set([0,1,2,3,4,5,6,7,9,10,11,12,13,14,15,16,17,18,19,20,34,35]);
  function metricUV(p,R){
    const un=x=>{const l=Math.hypot(x[0],x[1],x[2])||1;return [x[0]/l,x[1]/l,x[2]/l];};
    let n=[0,0,0];
    for(let i=0;i<p.length;i++){const q=p[i],r=p[(i+1)%p.length];n[0]+=(q[1]-r[1])*(q[2]+r[2]);n[1]+=(q[2]-r[2])*(q[0]+r[0]);n[2]+=(q[0]-r[0])*(q[1]+r[1]);}
    n=un(n);
    const a=Math.abs(n[1])>.96?un([p[1][0]-p[0][0],0,p[1][2]-p[0][2]]):un([n[2],0,-n[0]]);
    const b=[n[1]*a[2]-n[2]*a[1],n[2]*a[0]-n[0]*a[2],n[0]*a[1]-n[1]*a[0]];
    const U=p.map(q=>q[0]*a[0]+q[1]*a[1]+q[2]*a[2]),V=p.map(q=>q[0]*b[0]+q[1]*b[1]+q[2]*b[2]),u0=Math.min(...U),v0=Math.min(...V);
    return p.map((q,i)=>[Math.min(65535,Math.round((U[i]-u0)*R)),Math.min(65535,Math.round((V[i]-v0)*R))]);
  }
  const between=(n,lo,hi)=>Math.min(hi,Math.max(n,lo));
  const key=(x,z)=>Math.floor(x/36)+','+Math.floor(z/36);
  const signed=p=>p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-a[1]*b[0];},0);
  function grid(poly,h,porch){
    const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]),r={id:h.id,footprint:poly,porch,x:h.x,z:h.z,y:h.y-.4,top:porch?.98:h.height+.4};
    r.bounds=[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)];
    for(let x=Math.floor(r.bounds[0]/36);x<=Math.floor(r.bounds[2]/36);x++)for(let z=Math.floor(r.bounds[1]/36);z<=Math.floor(r.bounds[3]/36);z++){
      const k=x+','+z;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(r);
    }
    return r;
  }
  const records=[];
  for(const h of sites.concat(infill)){
    records.push(grid(h.footprint,h,false));if(h.porch)records.push(grid(h.porch,h,true));
    const k=(h.district?h.district+'-':'')+(h.kind==='warehouse'?'warehouse':Math.floor(h.x/88)+','+Math.floor(h.z/88));
    if(!groupMap.has(k))groupMap.set(k,{id:(h.district?'district-':'roosevelt-')+k,district:h.district,sites:[],roosevelt:true,boxes:[],a:0});
    groupMap.get(k).sites.push(h);
  }
  const batches=[...groupMap.values()],viewCells=new Map(),active=new Set();
  for(const b of batches){
    const pts=b.sites.reduce((p,s)=>p.concat(s.footprint),[]),x=pts.map(a=>a[0]),z=pts.map(a=>a[1]);
    b.x=(Math.min(...x)+Math.max(...x))/2;b.z=(Math.min(...z)+Math.max(...z))/2;b.y=b.sites[0].y;
    b.r=Math.max(...pts.map(p=>Math.hypot(p[0]-b.x,p[1]-b.z)));b.low=null;b.high=null;
    for(let i=Math.floor((b.x-b.r-305)/512);i<=Math.floor((b.x+b.r+305)/512);i++)for(let j=Math.floor((b.z-b.r-305)/512);j<=Math.floor((b.z+b.r+305)/512);j++){
      const k=i+','+j;if(!viewCells.has(k))viewCells.set(k,[]);viewCells.get(k).push(b);
    }
  }
  const pointIn=(p,x,z)=>window.GRMedicalMile.inPolygon(p,x,z);
  function occupied(x,z){return (cells.get(key(x,z))||[]).some(r=>pointIn(r.footprint,x,z));}
  function registerGrid(g){
    for(const p of records){
      const prop={...p,kind:'roosevelt'};
      for(let i=Math.floor(p.bounds[0]/20);i<=Math.floor(p.bounds[2]/20);i++)for(let j=Math.floor(p.bounds[1]/20);j<=Math.floor(p.bounds[3]/20);j++){
        const k=i+','+j;if(!g.has(k))g.set(k,[]);g.get(k).push(prop);
      }
    }
  }

  const empty=[];
  function stream(eye,at,upload,release){
    const x=eye[0],z=eye[2],nearby=viewCells.get(Math.floor(x/512)+','+Math.floor(z/512))||empty;
    if(!active.size&&!nearby.length)return empty;
    for(const g of active){
      const d=Math.hypot(g.x-x,g.z-z)-g.r;
      if(g.high&&d>124){release(g.high.mesh);g.high=null;}
      if(g.low&&d>300){release(g.low.mesh);g.low=null;}
      if(!g.low&&!g.high)active.delete(g);
    }
    const list=[],vx=at[0]-x,vz=at[2]-z,vh=Math.hypot(vx,vz),ux=vh?vx/vh:0,uz=vh?vz/vh:0;
    let choice=null,priority=Infinity;
    for(const g of nearby){
      const dx=g.x-x,dz=g.z-z,dist=Math.hypot(dx,dz),edge=dist-g.r;
      const along=dx*ux+dz*uz,across=Math.abs(dx*uz-dz*ux);
      if(edge>244||(eye[1]<75&&vh>.01&&(along< -g.r-8||across>Math.max(0,along)*1.65+g.r*2+18)))continue;
      const render=g.high&&edge<91?g.high:g.low;
      if(render)list.push(render);
      const tier=!g.low?'low':!g.high&&edge<68?'high':null;
      if(tier){
        const score=edge+(tier==='high'?36:0);
        if(score<priority){priority=score;choice={g,tier};}
      }
    }
    // Expand at most one batch per frame. Current shells remain while the near
    // mesh is prepared. Turnaround and return visits use a separate unload radius.
    if(choice){
      const {g,tier}=choice,model={...g,id:g.id+'-'+tier,tier,drawRange:tier==='high'?91+g.r:244+g.r,shadowRange:69+g.r};
      g[tier]=upload(model);if(!g[tier])return list;active.add(g);
      if(!list.includes(g.low)&&!list.includes(g.high))list.push(g[tier]);
    }
    return list;
  }
  window.GRDistrictInfill={sites:infill,occupied:(x,z)=>(cells.get(key(x,z))||[]).some(p=>p.id.startsWith('infill-')&&pointIn(p.footprint,x,z))};
  return {data,sites,records,batches:batches.filter(b=>!b.district),districtBatches:batches.filter(b=>b.district),palette,registerGrid,occupied,stream};
})();

// Superseded native architecture and scenery in the Michigan Street campus.
window.GRPewClear=(()=>{
  const data={"bounds":[-673,567,-589,820],"clear":[[[-662,573],[-595,573],[-595,704],[-597,748],[-662,751]],[[-660,787],[-596,787],[-596,814],[-660,814]],[[-631.3,756.5],[-621.5,756.5],[-621.5,786.5],[-631.3,786.5]]]};
  const zones=data.clear.map(points=>{
    const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
    return {points,x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)};
  });
  const [west,north,east,south]=data.bounds;
  function replaced(x,z,pad=0){
    if(x<west-pad||x>east+pad||z<north-pad||z>south+pad)return false;
    for(const area of zones){
      if(x<area.x0-pad||x>area.x1+pad||z<area.z0-pad||z>area.z1+pad)continue;
      let inside=false;
      const p=area.points;
      for(let i=0,j=p.length-1;i<p.length;j=i++){
        const [ax,az]=p[j],[bx,bz]=p[i],dx=bx-ax,dz=bz-az;
        if((az>z)!==(bz>z) && x<ax+dx*(z-az)/dz)inside=!inside;
        const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
        if((x-ax-t*dx)**2+(z-az-t*dz)**2<=pad*pad+1e-8)return true;
      }
      if(inside)return true;
    }
    return false;
  }
  function cutsSegment(ax,az,bx,bz){
    if(Math.max(ax,bx)<west||Math.min(ax,bx)>east||Math.max(az,bz)<north||Math.min(az,bz)>south)return false;
    if(replaced(ax,az)||replaced(bx,bz))return true;
    const x=bx-ax,z=bz-az;
    for(const {points} of zones)for(let i=0,j=points.length-1;i<points.length;j=i++){
      const [cx,cz]=points[j],[dx,dz]=points[i],u=dx-cx,v=dz-cz,den=x*v-z*u;
      if(Math.abs(den)<1e-9)continue;
      const t=((cx-ax)*v-(cz-az)*u)/den,s=((cx-ax)*z-(cz-az)*x)/den;
      if(t>=0&&t<=1&&s>=0&&s<=1)return true;
    }
    return false;
  }
  return {replaced,cutsSegment};
})();

(()=>{
  const earlier=window.GRMedicalClear, pew=window.GRPewClear;
  window.GRMedicalClear={
    replaced(x,z,pad){return earlier.replaced(x,z,pad)||pew.replaced(x,z,pad);},
    cutsSegment(ax,az,bx,bz){return earlier.cutsSegment(ax,az,bx,bz)||pew.cutsSegment(ax,az,bx,bz);}
  };
})();
// West Fulton on the Pew campus. Original exteriors share one GPU submission.
window.GRPewCampus=(()=>{
  const data={"sites":[{"id":"pew-devos","name":"Richard M. DeVos Center","style":"devos","x":-628,"y":1,"z":632,"height":17,"footprint":[[-659,579],[-598,579],[-598,695],[-607,695],[-607,660],[-644,660],[-644,683],[-659,683]],"roof":[135,106,96],"boxes":[]},{"id":"pew-tower","name":"Beckering Family Carillon Tower","style":"clock","x":-650,"y":0.76,"z":688.4,"height":46.0,"footprint":[[-654.6,683.8],[-645.4,683.8],[-645.4,693],[-654.6,693]],"roof":[115,119,116],"boxes":[]},{"id":"pew-secchia","name":"Secchia Hall","style":"secchia","x":-628,"y":0.48,"z":800,"height":15.6,"footprint":[[-657,790],[-599,790],[-599,811],[-657,811]],"roof":[119,105,100],"boxes":[]},{"id":"pew-fountain","name":"DeVos Center fountain","style":"fountain","x":-626,"y":0.68,"z":695,"height":1.0,"footprint":[[-620.7,695.0],[-620.96,696.64],[-621.71,698.12],[-622.88,699.29],[-624.36,700.04],[-626.0,700.3],[-627.64,700.04],[-629.12,699.29],[-630.29,698.12],[-631.04,696.64],[-631.3,695.0],[-631.04,693.36],[-630.29,691.88],[-629.12,690.71],[-627.64,689.96],[-626.0,689.7],[-624.36,689.96],[-622.88,690.71],[-621.71,691.88],[-620.96,693.36]],"roof":[110,150,153],"boxes":[]},{"id":"pew-gallery","name":"Fulton Street gallery wing","style":"gallery","x":-650.7,"y":0.55,"z":745.2,"height":7.6,"footprint":[[-661.0,741.6],[-640.4,741.6],[-640.4,748.8],[-661.0,748.8]],"roof":[106,108,106],"boxes":[]}],"bounds":[-673,567,-589,820],"clear":[[[-662,573],[-595,573],[-595,704],[-597,748],[-662,751]],[[-660,787],[-596,787],[-596,814],[-660,814]]],"decor":[{"type":"square","polygon":[[-601.3,695.0],[-601.6,698.86],[-602.51,702.63],[-603.99,706.21],[-606.02,709.52],[-608.53,712.47],[-611.48,714.98],[-614.79,717.01],[-618.37,718.49],[-622.14,719.4],[-626.0,719.7],[-629.86,719.4],[-633.63,718.49],[-637.21,717.01],[-640.52,714.98],[-643.47,712.47],[-645.98,709.52],[-648.01,706.21],[-649.49,702.63],[-650.4,698.86],[-650.7,695.0],[-650.4,691.14],[-649.49,687.37],[-648.01,683.79],[-645.98,680.48],[-643.47,677.53],[-640.52,675.02],[-637.21,672.99],[-633.63,671.51],[-629.86,670.6],[-626.0,670.3],[-622.14,670.6],[-618.37,671.51],[-614.79,672.99],[-611.48,675.02],[-608.53,677.53],[-606.02,680.48],[-603.99,683.79],[-602.51,687.37],[-601.6,691.14]],"color":[159,138,113]},{"type":"walk","polygon":[[-628.6,717],[-623.4,717],[-623.4,753],[-628.6,753]],"color":[205,193,169]},{"type":"walk","polygon":[[-666.0,692.5],[-648,692.5],[-648,697.5],[-666.0,697.5]],"color":[205,193,169]},{"type":"walk","polygon":[[-605,692.5],[-594,692.5],[-594,697.5],[-605,697.5]],"color":[205,193,169]}],"start":{"n":"GVSU Pew Campus - DeVos Center","x":-621,"y":0.54,"z":738,"h":-0.26,"walk":true},"labels":[{"n":"Richard M. DeVos Center","x":-628,"z":632},{"n":"Beckering Family Carillon Tower","x":-650,"z":688.4},{"n":"Secchia Hall","x":-628,"z":800}],"fixtures":[{"type":"flag","id":"pew-flag-0","x":-611.69,"z":682.12,"w":0.15,"d":0.15,"height":6.5,"material":42},{"type":"flag","id":"pew-flag-1","x":-608.41,"z":687.17,"w":0.15,"d":0.15,"height":6.5,"material":43},{"type":"flag","id":"pew-flag-2","x":-606.86,"z":692.99,"w":0.15,"d":0.15,"height":6.5,"material":55},{"type":"flag","id":"pew-flag-3","x":-607.17,"z":699.0,"w":0.15,"d":0.15,"height":6.5,"material":42},{"type":"flag","id":"pew-flag-4","x":-609.33,"z":704.62,"w":0.15,"d":0.15,"height":6.5,"material":41},{"type":"flag","id":"pew-flag-5","x":-613.12,"z":709.31,"w":0.15,"d":0.15,"height":6.5,"material":43},{"type":"flag","id":"pew-flag-6","x":-618.17,"z":712.59,"w":0.15,"d":0.15,"height":6.5,"material":55},{"type":"bench","id":"pew-bench-0","x":-638,"z":713,"w":1.76,"d":0.6,"height":0.83},{"type":"bench","id":"pew-bench-1","x":-634,"z":716,"w":1.76,"d":0.6,"height":0.83},{"type":"bench","id":"pew-bench-2","x":-621,"z":717,"w":1.76,"d":0.6,"height":0.83},{"type":"bench","id":"pew-bench-3","x":-617,"z":716,"w":1.76,"d":0.6,"height":0.83},{"type":"bench","id":"pew-bench-4","x":-637,"z":676,"w":1.76,"d":0.6,"height":0.83},{"type":"bench","id":"pew-bench-5","x":-630,"z":673,"w":1.76,"d":0.6,"height":0.83},{"type":"lamp","id":"pew-lamp-0","x":-632,"z":728,"w":0.22,"d":0.22,"height":4.23},{"type":"lamp","id":"pew-lamp-1","x":-622,"z":728,"w":0.22,"d":0.22,"height":4.23},{"type":"lamp","id":"pew-lamp-2","x":-642,"z":708,"w":0.22,"d":0.22,"height":4.23},{"type":"lamp","id":"pew-lamp-3","x":-611,"z":676,"w":0.22,"d":0.22,"height":4.23}],"approach":{"corridor":[[-631.3,756.5],[-621.5,756.5],[-621.5,786.5],[-631.3,786.5]],"axis":-626.0,"straight":[-662.0,-613.0],"tris":[[-610.08,0.24,781.36,-607.2,0.2,780.92,-611.96,0.28,760.4],[-607.2,0.36,780.92,-610.08,0.4,781.36,-601.52,0.28,826.2],[-598.8,0.44,749.8,-598.32,0.48,733.12,-611.6,0.52,732.76],[-598.8,0.44,749.8,-611.6,0.52,732.76,-612.2,0.48,753.88],[-502.08,0.08,748.8,-611.96,0.28,760.4,-607.2,0.2,780.92],[-611.96,0.28,760.4,-502.08,0.08,748.8,-509.16,0.12,729.0],[-611.96,0.28,760.4,-690.0,0.44,761.84,-767.76,0.4,784.28],[-610.08,0.24,781.36,-611.96,0.28,760.4,-767.76,0.4,784.28],[-594.6,0.08,837.32,-501.16,0.04,764.32,-601.52,0.12,826.2],[-509.16,0.08,754.08,-601.52,0.12,826.2,-501.16,0.04,764.32],[-665.16,1.08,557.36,-673.0,0.68,659.52,-667.84,0.4,761.44],[-673.0,0.68,659.52,-680.88,0.4,761.68,-667.84,0.4,761.44],[-668.8,0.36,842.68,-601.52,0.28,826.2,-668.12,0.52,782.44],[-610.08,0.4,781.36,-668.12,0.52,782.44,-601.52,0.28,826.2],[-509.16,0.24,754.08,-607.2,0.36,780.92,-601.52,0.28,826.2],[-594.6,0.24,837.32,-454.88,0.16,852.44,-501.16,0.2,764.32],[-607.2,0.36,780.92,-509.16,0.24,754.08,-502.08,0.24,748.8],[-611.96,0.44,760.4,-592.64,0.4,754.52,-665.16,1.24,557.36],[-587.08,1.2,554.64,-665.16,1.24,557.36,-592.64,0.4,754.52],[-611.96,0.44,760.4,-665.16,1.24,557.36,-667.84,0.56,761.44]],"curbN":[760.662,-0.01861],"curbS":[781.656,-0.01861]}}, sites=data.sites, campus={id:'pew-square',x:-626,z:695,y:0,boxes:[],drawRange:450,shadowRange:140};
  const palette={6:[.75,.69,.59,'concrete'],7:[.37,.39,.38],10:[.55,.275,.20,'brick'],
    11:[.41,.195,.14,'brick'],12:[.85,.79,.65],18:[.34,.35,.335],27:[.12,.15,.15],
    30:[.19,.21,.21],31:[.22,.25,.23],33:[.15,.235,.25],34:[.34,.46,.47,null,.35],
    35:[.40,.49,.44],41:[.63,.43,.21],42:[.13,.32,.54],43:[.63,.25,.22],48:[.93,.91,.77],
    54:[.54,.57,.56],55:[.20,.375,.32],56:[.57,.43,.31],57:[.43,.58,.585],58:[.76,.83,.75],
    59:[.65,.67,.61],60:[.68,.55,.41],61:[.46,.39,.32],62:[.57,.50,.41],
    // v16.46, the Fulton approach: brick pavers, road paint, tactile paving, the crossing sign, hedge, soil, two bicycle frames,
    // banner blue, tyres.
    13:[.66,.43,.34,'brick'],36:[.90,.90,.86],37:[.84,.66,.15],38:[.74,.82,.16],39:[.16,.33,.17],40:[.24,.19,.15],44:[.62,.14,.12],45:[.13,.30,.52],
    46:[.05,.22,.52],49:[.06,.06,.065]};
  // v16.42 (improvement list item 24): the tiling materials take metric coordinates, R to the metre: level along a wall
  // or roof (along the first edge on a flat face) and up or across it, from the face's own lowest corner, so their
  // pictures repeat at the material's own size whatever the face's size (the game brings R to that size per model).
  const METRIC=new Set([0,1,2,3,4,5,6,7,9,10,11,12,13,14,15,16,17,18,19,20,34,35]);
  function metricUV(p,R){
    const un=x=>{const l=Math.hypot(x[0],x[1],x[2])||1;return [x[0]/l,x[1]/l,x[2]/l];};
    let n=[0,0,0];
    for(let i=0;i<p.length;i++){const q=p[i],r=p[(i+1)%p.length];n[0]+=(q[1]-r[1])*(q[2]+r[2]);n[1]+=(q[2]-r[2])*(q[0]+r[0]);n[2]+=(q[0]-r[0])*(q[1]+r[1]);}
    n=un(n);
    const a=Math.abs(n[1])>.96?un([p[1][0]-p[0][0],0,p[1][2]-p[0][2]]):un([n[2],0,-n[0]]);
    const b=[n[1]*a[2]-n[2]*a[1],n[2]*a[0]-n[0]*a[2],n[0]*a[1]-n[1]*a[0]];
    const U=p.map(q=>q[0]*a[0]+q[1]*a[1]+q[2]*a[2]),V=p.map(q=>q[0]*b[0]+q[1]*b[1]+q[2]*b[2]),u0=Math.min(...U),v0=Math.min(...V);
    return p.map((q,i)=>[Math.min(65535,Math.round((U[i]-u0)*R)),Math.min(65535,Math.round((V[i]-v0)*R))]);
  }
  const inside=(p,x,z)=>window.GRMedicalMile.inPolygon(p,x,z);
  const areas=sites.map(p=>({id:p.id,x:p.x,z:p.z,y:p.y-2,top:p.height+2,footprint:p.footprint}));
  const ground=(x,z)=>.68-.0022*(x+626)-.0035*(z-695);
  for(const f of data.fixtures){
    const w=f.w/2,d=f.d/2,x=f.x,z=f.z;
    areas.push({id:f.id,x,z,y:ground(x,z)-.11,top:f.height+.11,
      footprint:[[x-w,z-d],[x+w,z-d],[x+w,z+d],[x-w,z+d]]});
  }
  // v16.46 (improvement list item 36): the approach from West Fulton. The campus walk meets the street between two brick
  // sign walls with lantern piers; a brick forecourt lies between the walls and the curb; a marked crossing leads over
  // Fulton to Secchia Hall, with a lamp and a pedestrian sign on a post at each end; banners stand along the curb, bike
  // racks east of the forecourt and by Secchia Hall; and a low brick wing with glazed arches (a site of its own, so it
  // is solid and on the map) brings the DeVos Center's brick-and-glass front down to the street, a block south of
  // where the game's street grid left the building itself. It is a model of its own, drawn from Fulton.
  // Heights come from the city tile's own triangles (scripts/pew_approach.py), not from the fitted plane above.
  const A=data.approach,AX=A.axis;
  const curbN=x=>A.curbN[0]+A.curbN[1]*(x-AX),curbS=x=>A.curbS[0]+A.curbS[1]*(x-AX);
  function gy(x,z){
    let best=null;
    for(const [ax,ay,az,bx,by,bz,cx,cy,cz] of A.tris){
      const d=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);if(Math.abs(d)<1e-9)continue;
      const l1=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/d,l2=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/d,l3=1-l1-l2;
      if(Math.min(l1,l2,l3)<-1e-6)continue;
      const y=l1*ay+l2*by+l3*cy;if(best===null||y>best)best=y;
    }
    return best===null?ground(x,z):best;
  }
  const approach={id:'pew-approach',x:AX,z:762,y:0,boxes:[],drawRange:340,shadowRange:110};
  const GATE={z0:748.2,z1:748.8,top:2.05,walls:[[-638.55,-629.575,['GRAND VALLEY','STATE UNIVERSITY']],[-622.425,-613.45,['PEW CAMPUS','GRAND RAPIDS']]],
    piers:[[-629.1,.95,3.4,1],[-622.9,.95,3.4,1],[-638.95,.8,2.45,0],[-613.05,.8,2.45,0]]};   // x, side, height, lantern
  const FORE={x0:-640,x1:-612,z0:750.2,band:1.05,walk:[-628.6,-623.4]};   // pavers to `band` short of the curb
  const LAND={x0:-630,x1:-622,z1:787.4};                                     // the landing on the Secchia side
  const CROSS={x0:-628.4,x1:-623.6,inset:.45,stops:[[-620.6,-1],[-631.8,1]]};   // bars; stop lines [x, half: -1 north]
  // Crossing posts: [x, z, the side the arm reaches to (+1 south), the way the sign faces (+1 east)].
  const POSTS=[[-622.0,curbN(-622.0)-.75,1,1],[-630.0,curbS(-630.0)+.75,-1,-1]];
  const BANNERS=[-638.2,-631.2,-620.8,-613.8].map(x=>[x,curbN(x)-2.0]);
  // Racks: [x, z, a bicycle's frame colour or 0]; a rack is a hoop across the walk, a bicycle leans on its east side.
  const RACKS=[[-610.2,754.9,44],[-608.7,754.9,0],[-607.2,754.9,45],[-605.7,754.9,44],[-604.2,754.9,0],[-602.7,754.9,0],
    ...[[-647.2,45],[-645.7,0],[-644.2,44],[-642.7,0]].map(([x,c])=>[x,curbS(x)+2.7,c])];
  const square=(x,z,h)=>[[x-h,z-h],[x+h,z-h],[x+h,z+h],[x-h,z+h]];
  const solid=(id,footprint,height)=>{const x=(footprint[0][0]+footprint[2][0])/2,z=(footprint[0][1]+footprint[2][1])/2;
    areas.push({id,x,z,y:gy(x,z)-.15,top:height+.15,footprint});};
  GATE.walls.forEach(([x0,x1],i)=>solid('pew-gate-wall-'+i,[[x0,GATE.z0],[x1,GATE.z0],[x1,GATE.z1],[x0,GATE.z1]],GATE.top+.12));
  GATE.piers.forEach(([x,w,h],i)=>solid('pew-gate-pier-'+i,square(x,(GATE.z0+GATE.z1)/2,w/2),h+.5));
  POSTS.forEach(([x,z],i)=>solid('pew-cross-post-'+i,square(x,z,.16),7.6));
  BANNERS.forEach(([x,z],i)=>solid('pew-banner-'+i,square(x,z,.12),6.2));
  RACKS.forEach(([x,z,bike],i)=>{const L=bike?.9:.5,W=bike?.42:.06;solid('pew-rack-'+i,[[x-.06,z-L],[x+W,z-L],[x+W,z+L],[x-.06,z+L]],bike?1.05:.9);});
  // Night: the pier lanterns and the two lamps over the crossing, which light it.
  const lamps=[];
  for(const [x,w,h,lantern] of GATE.piers)if(lantern){const z=(GATE.z0+GATE.z1)/2;lamps.push([x,gy(x,z)+h+.38,z,0,0,1,.80,.52,.6]);}
  for(const [x,z,arm] of POSTS)lamps.push([x,gy(x,z)+7.2,z+arm*2.3,gy(x,z+arm*5),8.5,1,.86,.62,1,x+(AX-x)*.6,z+arm*5.5]);
  function glows(eye,night,glow){
    if(night<.3)return;
    for(const [x,y,z,floor,pool,r,g,b,size,px=x,pz=z] of lamps){
      const d=Math.hypot(x-eye[0],z-eye[2]);if(d>280)continue;
      glow(x,y,z,size,r,g,b,.7*night);
      if(pool&&d<160)glow(px,floor+.2,pz,pool,r,g,b,.2*night,3);
    }
  }
  function occupied(x,z){
    if(x<data.bounds[0]||x>data.bounds[2]||z<data.bounds[1]||z>data.bounds[3])return false;
    return areas.some(p=>inside(p.footprint,x,z));
  }
  function registerGrid(grid){
    for(const area of areas){
      const p={...area,kind:'pewCampus'},xs=p.footprint.map(a=>a[0]),zs=p.footprint.map(a=>a[1]);
      for(let i=Math.floor(Math.min(...xs)/20);i<=Math.floor(Math.max(...xs)/20);i++)
      for(let j=Math.floor(Math.min(...zs)/20);j<=Math.floor(Math.max(...zs)/20);j++){
        const k=i+','+j;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(p);
      }
    }
  }
  return {data,sites,models:[campus,approach],palette,registerGrid,occupied,lamps,glows,
    approach:{gate:GATE,forecourt:FORE,landing:LAND,crossing:CROSS,posts:POSTS,banners:BANNERS,racks:RACKS,curbN,curbS,ground:gy}};
})();

// Superseded native architecture and scenery in the Michigan Street campus.
window.GRArenaRetire=(()=>{
  const data={"bounds":[282,437,455,648],"clear":[[[416.404,490.443],[412.728,510.102],[441.529,515.488],[443.512,514.129],[446.876,496.141]],[[353.7,478.4],[356.8,460.9],[369.0,463.1],[367.3,472.2],[363.2,471.5],[361.4,480.0]]]};
  const zones=data.clear.map(points=>{
    const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
    return {points,x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)};
  });
  const [west,north,east,south]=data.bounds;
  function replaced(x,z,pad=0){
    if(x<west-pad||x>east+pad||z<north-pad||z>south+pad)return false;
    for(const area of zones){
      if(x<area.x0-pad||x>area.x1+pad||z<area.z0-pad||z>area.z1+pad)continue;
      let inside=false;
      const p=area.points;
      for(let i=0,j=p.length-1;i<p.length;j=i++){
        const [ax,az]=p[j],[bx,bz]=p[i],dx=bx-ax,dz=bz-az;
        if((az>z)!==(bz>z) && x<ax+dx*(z-az)/dz)inside=!inside;
        const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
        if((x-ax-t*dx)**2+(z-az-t*dz)**2<=pad*pad+1e-8)return true;
      }
      if(inside)return true;
    }
    return false;
  }
  function cutsSegment(ax,az,bx,bz){
    if(Math.max(ax,bx)<west||Math.min(ax,bx)>east||Math.max(az,bz)<north||Math.min(az,bz)>south)return false;
    if(replaced(ax,az)||replaced(bx,bz))return true;
    const x=bx-ax,z=bz-az;
    for(const {points} of zones)for(let i=0,j=points.length-1;i<points.length;j=i++){
      const [cx,cz]=points[j],[dx,dz]=points[i],u=dx-cx,v=dz-cz,den=x*v-z*u;
      if(Math.abs(den)<1e-9)continue;
      const t=((cx-ax)*v-(cz-az)*u)/den,s=((cx-ax)*z-(cz-az)*x)/den;
      if(t>=0&&t<=1&&s>=0&&s<=1)return true;
    }
    return false;
  }
  return {replaced,cutsSegment};
})();

// Exterior additions are baked once at startup. Coordinates are local to the original street façades.
window.GRArenaDistrict = (() => {
  'use strict';
  const data={"start":{"n":"Copper Tap - Ionia and Weston","x":448.9,"y":5.75,"z":512.5,"h":-1.73,"walk":true},"sites":[{"id":"copper-tap","name":"Copper Tap","x":429.8,"z":503.3,"y":5.4,"height":21.1,"footprint":[[416.404,490.443],[412.728,510.102],[441.529,515.488],[443.512,514.129],[446.876,496.141]],"entry":[443.3,5.55,515.05],"roof":[126,100,87]},{"id":"van-andel-arena","name":"Van Andel Arena","x":348.9,"z":573.8,"y":1.8,"height":31.6,"footprint":[[296.6,631.7],[286.3,617.2],[304.9,511.7],[319.7,500.4],[346.1,495.3],[378.2,500.9],[401.4,514.8],[411.4,530.4],[392.9,635.9],[378.3,646.1]],"entry":[361.5,2.0,493.8],"roof":[155,147,142]}],"bounds":[282,437,455,648],"clear":[[[416.404,490.443],[412.728,510.102],[441.529,515.488],[443.512,514.129],[446.876,496.141]],[[353.7,478.4],[356.8,460.9],[369.0,463.1],[367.3,472.2],[363.2,471.5],[361.4,480.0]]],"arenaStart":{"n":"Van Andel Arena - north entrance","x":364,"y":2.25,"z":490,"h":3.02,"walk":true},"hopFrame":[443.2,515.8,0.18486488741627716],"arenaFrame":[361.5,501.94,0.17421807407099413],"forecourt":{"outline":[[359.1,449.8],[377.2,453.0],[372.0,495.3],[352.0,491.9]],"palette":[171,151,127]}};
  const [pub,arena]=data.sites;
  const models=[
    {...pub,id:'copper-tap-shell',style:'shell',drawRange:600,shadowRange:225,boxes:[]},
    {...pub,id:'copper-tap-details',style:'pub',drawRange:155,shadowRange:95,boxes:[]},
    {...arena,id:'arena-entry',style:'arena',x:361.5,z:502,drawRange:220,shadowRange:120,boxes:[]},
    // v16.45 (improvement list item 35): a public side and a service side.
    {...arena,id:'arena-public',style:'public',x:361.5,z:497,drawRange:170,shadowRange:70,boxes:[]},
    {...arena,id:'arena-service',style:'service',x:398.5,z:618,drawRange:190,shadowRange:90,boxes:[]}
  ];
  // The service frame lies on the east wall (Ionia side), between its two southern doors: u runs north along the
  // wall, v points out from it. The landmark's four ribbed doors there are 6.3 m wide, their centres at BAYS.
  const eA=arena.footprint[7],eB=arena.footprint[8],eL=Math.hypot(eB[0]-eA[0],eB[1]-eA[1]),T0=88.75;
  const SERVICE=[eA[0]+(eB[0]-eA[0])*T0/eL,eA[1]+(eB[1]-eA[1])*T0/eL,Math.atan2(eA[1]-eB[1],eA[0]-eB[0])];
  const BAYS=[[28.9,1],[17.3,2],[5.8,3],[-5.8,4]];
  const northGrade=(u,v)=>2.515+.0287*u+.00214*v,northFront=u=>-2.22+.0014*u*u;
  const eastGrade=(u,v)=>4.881-.0028*u+.0445*v;
  const QUEUE=[-8.6,-6.4,-4.2,4.2,6.4,8.6],POSTERS=[[-14.2,0],[-11.2,1],[11.2,2],[14.2,3]];
  const frameOf=style=>style==='arena'||style==='public'?data.arenaFrame:style==='service'?SERVICE:data.hopFrame;
  const world=(frame,u,v)=>[frame[0]+u*Math.cos(frame[2])-v*Math.sin(frame[2]),frame[1]+u*Math.sin(frame[2])+v*Math.cos(frame[2])];
  const palette={
    6:[.68,.58,.47,'concrete'],7:[.51,.46,.42,'concrete'],
    10:[.52,.275,.195,'brick'],11:[.38,.20,.155,'brick'],12:[.69,.49,.335,'brick'],
    18:[.30,.30,.285],21:[.69,.57,.415],23:[.87,.75,.54],25:[.61,.415,.235],
    27:[.21,.24,.225],28:[.52,.55,.53],30:[.30,.32,.30],31:[.135,.155,.145],
    33:[.185,.25,.255],34:[.295,.405,.40,null,.16],41:[.78,.53,.245],
    43:[.38,.485,.46],54:[.63,.63,.58],55:[.76,.72,.64],58:[.365,.39,.365],
    59:[.40,.39,.35],60:[.40,.26,.185],61:[.57,.365,.22],62:[.31,.35,.25],
    // posters, paint and lamp lenses (48 lights at night)
    35:[.08,.14,.30],36:[.72,.12,.10],37:[.30,.14,.40],44:[.95,.80,.20],45:[.70,.52,.30],46:[.10,.45,.50],48:[.98,.93,.76],56:[.93,.93,.90]
  };
  const nearPub=(x,z)=>Math.abs(x-pub.x)<24&&Math.abs(z-pub.z)<23;
  function occupied(x,z){return nearPub(x,z)&&window.GRMedicalMile.inPolygon(pub.footprint,x,z);}
  function register(grid,addProp){
    const prop={kind:'medical',id:pub.id,x:pub.x,z:pub.z,y:pub.y-3,top:pub.height+3,footprint:pub.footprint};
    const xs=pub.footprint.map(p=>p[0]),zs=pub.footprint.map(p=>p[1]);
    for(let i=Math.floor(Math.min(...xs)/20);i<=Math.floor(Math.max(...xs)/20);i++){
      for(let j=Math.floor(Math.min(...zs)/20);j<=Math.floor(Math.max(...zs)/20);j++){
        const k=i+','+j;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(prop);
      }
    }
    // Low rails and six bollards are physical props, with entrances kept open.
    const place=(frame,u,z,y,options)=>{
      const [cx,cz,a]=frame;addProp({...options,x:cx+u*Math.cos(a)-z*Math.sin(a),z:cz+u*Math.sin(a)+z*Math.cos(a),y});
    };
    place(data.hopFrame,-16.95,3.56,pub.y-.3,{kind:'box',h:Math.PI/2+data.hopFrame[2],hl:7.8,hw:.15,top:1.18});
    for(const u of [-22,-18,-14,14,18,22])place(data.arenaFrame,u,-8.63,2.37+u*.023,{kind:'pole',r:.19,top:.76});
    // v16.45: the queue rails and poster cases at the doors; the trailer, container, lift truck, cases, pallets and
    // bollards at the dock. A box's long half (hl) lies along (sin h, -cos h): along the frame's v at pi + a, along u
    // at pi/2 + a.
    const N=data.arenaFrame,S=SERVICE,alongV=f=>Math.PI+f[2],alongU=f=>Math.PI/2+f[2];
    for(const u of QUEUE){const v=northFront(u)-3.75;place(N,u,v,northGrade(u,v)-.1,{kind:'box',h:alongV(N),hl:2.3,hw:.07,top:1.1});}
    for(const [u] of POSTERS){const v=northFront(u)-1.4;place(N,u,v,northGrade(u,v)-.1,{kind:'box',h:alongU(N),hl:.74,hw:.12,top:2.75});}
    place(S,-5.8,7.1,eastGrade(-5.8,1),{kind:'box',h:alongV(S),hl:6.15,hw:1.32,top:4.75});
    place(S,-13.75,2.4,eastGrade(-13.75,1.2),{kind:'box',h:alongU(S),hl:2.8,hw:1.25,top:1.9});
    place(S,4.0,7.3,eastGrade(4,6),{kind:'box',h:alongV(S),hl:1.65,hw:.68,top:2.3});
    place(S,11.1,1.4,eastGrade(11.1,.6),{kind:'box',h:alongU(S),hl:1.45,hw:.86,top:1.7});
    place(S,-.05,1.4,eastGrade(0,.8),{kind:'box',h:alongU(S),hl:1.85,hw:.66,top:1.3});
    for(const [c,n] of BAYS)if(n>2)for(const e of [-3.55,3.55])place(S,c+e,1.0,eastGrade(c+e,1)-.1,{kind:'pole',r:.14,top:1.2});
  }
  // v16.48 (improvement list item 40): the pub's street floor at night. Its shop bays are 3.66 m wide: eight on Weston
  // (south, s = u from -31 to -1.7) and five on Ionia (east, s = -v from 1.7 to 20). One bay on each street is a
  // recessed door, 0.95 m back; the others are lit windows onto the room. s is a wall's own horizontal coordinate.
  const HOP={depth:.95,bays:{south:[-31,-1.7,8],east:[1.7,20,5]},doorBay:{south:6,east:2},doors:{}};
  for(const side of ['south','east']){const [lo,hi,n]=HOP.bays[side],step=(hi-lo)/n,b=HOP.doorBay[side];HOP.doors[side]=[lo+b*step+.45,lo+(b+1)*step-.45];}
  HOP.strings={posts:[-24.9,-19.6,-14.3,-9.1],v:3.58,top:3.15,wall:3.45};       // patio string lights: post u, rail v, heights over the pub's base
  HOP.blade={s:2.35,out:[.12,1.02],y:[5.15,7.75],word:'ALES'};                 // the blade sign on Ionia, by the corner
  // Night: the lights over the doors on both sides, and the pools they throw.
  const lamps=[];
  // The pub: light from the windows lies on the Ionia sidewalk and the Weston patio; a lamp in each door recess.
  {
    const F=data.hopFrame,g=pub.y+.12;
    const put=(u,v,y,pool,pu=u,pv=v)=>{const [x,z]=world(F,u,v),[px,pz]=world(F,pu,pv);lamps.push([x,pub.y+y,z,g,pool,1,.80,.50,px,pz]);};
    for(const s of [4.4,7.2,15.4,18.2])put(.3,-s,3.0,4.6,2.3,-s);                 // Ionia windows
    for(const u of [-28.2,-22.4,-15.8,-3.6])put(u,.3,3.0,4.6,u,2.2);              // Weston windows and the patio
    for(const side of ['south','east']){const m=(HOP.doors[side][0]+HOP.doors[side][1])/2;
      if(side==='south')put(m,-.45,3.1,3.6,m,1.4);else put(-.45,-m,3.1,3.6,1.4,-m);}
    put(HOP.blade.out[1]-.3,-HOP.blade.s,6.4,0);                                   // the blade sign
  }
  for(const u of [-15.8,-7.8,.2,8.2,16.2]){const v=northFront(u)-1.45,[x,z]=world(data.arenaFrame,u,v);lamps.push([x,9.3,z,northGrade(u,v),5.5,1,.86,.62]);}
  for(const [c,n] of BAYS){const [x,z]=world(SERVICE,c,.3),[px,pz]=world(SERVICE,c,4.2);lamps.push([x,13.2,z,eastGrade(c,4.2),n>2?7.5:0,1,.66,.34,px,pz]);}
  function glows(eye,night,glow){
    if(night<.3)return;
    for(const [x,y,z,ground,pool,r,g,b,px=x,pz=z] of lamps){
      const d=Math.hypot(x-eye[0],z-eye[2]);if(d>260)continue;
      glow(x,y,z,.9,r,g,b,.7*night);
      if(pool&&d<150)glow(px,ground+.2,pz,pool,r,g,b,.2*night,3);
    }
  }
  // Frame u runs along the street façade; v points across it. Visibility and materials are per mesh.
  return {data,sites:data.sites,models,palette,occupied,register,lamps,glows,service:{frame:SERVICE,bays:BAYS,grade:eastGrade},entrance:{queue:QUEUE,posters:POSTERS,grade:northGrade,front:northFront},world,hop:HOP};
})();

// The source coordinates and elevations come from the final in-game pavement,
// crossings and terrain. The same panels drive close-up scenery and both collisions.
globalThis.GRCoreEdges=(()=>{
  const data=raw.edges;
  const palette={
    6:[.54,.51,.455,'concrete'],7:[.66,.64,.56,'concrete'],10:[.27,.24,.225],
    12:[.86,.80,.69],18:[.345,.36,.34],28:[.245,.26,.245],29:[.42,.43,.39],
    30:[.25,.27,.25],31:[.42,.44,.42],36:[.16,.23,.18],37:[.25,.285,.22],
    40:[.91,.84,.67],41:[.81,.24,.075],54:[.37,.36,.30],55:[.55,.49,.40]
  };
  const groups=new Map(), nearby=new Map(), panels=[], signs=[];
  // v16.42 (improvement list item 24): the tiling materials take metric coordinates, R to the metre: level along a wall
  // or roof (along the first edge on a flat face) and up or across it, from the face's own lowest corner, so their
  // pictures repeat at the material's own size whatever the face's size (the game brings R to that size per model).
  const METRIC=new Set([0,1,2,3,4,5,6,7,9,10,11,12,13,14,15,16,17,18,19,20,34,35]);
  function metricUV(p,R){
    const un=x=>{const l=Math.hypot(x[0],x[1],x[2])||1;return [x[0]/l,x[1]/l,x[2]/l];};
    let n=[0,0,0];
    for(let i=0;i<p.length;i++){const q=p[i],r=p[(i+1)%p.length];n[0]+=(q[1]-r[1])*(q[2]+r[2]);n[1]+=(q[2]-r[2])*(q[0]+r[0]);n[2]+=(q[0]-r[0])*(q[1]+r[1]);}
    n=un(n);
    const a=Math.abs(n[1])>.96?un([p[1][0]-p[0][0],0,p[1][2]-p[0][2]]):un([n[2],0,-n[0]]);
    const b=[n[1]*a[2]-n[2]*a[1],n[2]*a[0]-n[0]*a[2],n[0]*a[1]-n[1]*a[0]];
    const U=p.map(q=>q[0]*a[0]+q[1]*a[1]+q[2]*a[2]),V=p.map(q=>q[0]*b[0]+q[1]*b[1]+q[2]*b[2]),u0=Math.min(...U),v0=Math.min(...V);
    return p.map((q,i)=>[Math.min(65535,Math.round((U[i]-u0)*R)),Math.min(65535,Math.round((V[i]-v0)*R))]);
  }
  const byCell=(x,z,size)=>Math.floor(x/size)+','+Math.floor(z/size);
  function group(x,z){
    const span=220,k=byCell(x,z,span);
    let g=groups.get(k);
    if(!g){g={id:'core-edge-'+k,x:(Math.floor(x/span)+.5)*span,z:(Math.floor(z/span)+.5)*span,y:0,a:0,boxes:[],sections:[],signs:[],horizon:[],drawRange:725,shadowRange:75};groups.set(k,g);}
    return g;
  }
  function insertIndex(p) {
    const left=Math.floor((Math.min(p.ax,p.bx)-1.1)/20),right=Math.floor((Math.max(p.ax,p.bx)+1.1)/20);
    const top=Math.floor((Math.min(p.az,p.bz)-1.1)/20),bottom=Math.floor((Math.max(p.az,p.bz)+1.1)/20);
    for(let x=left;x<=right;x++)for(let z=top;z<=bottom;z++){
      const k=x+','+z;if(!nearby.has(k))nearby.set(k,[]);nearby.get(k).push(p);
    }
  }
  for(const [ax,ay,az,bx,by,bz,style,edge] of data.segments){
    if((edge===6&&Math.abs((az+bz)/2-155)<7.7)||(edge===28&&Math.abs((az+bz)/2-6044.4)<11.6)||(edge===25&&Math.abs((ax+bx)/2-1601)<8.3))continue;
    if(edge===23&&Math.abs(ax-4134)<1&&Math.min(az,bz)<6962&&Math.max(az,bz)>6938)continue;
    const length=Math.hypot(bx-ax,bz-az);if(length<.05)continue;
    const x=(ax+bx)*.5,z=(az+bz)*.5;
    const top=style==='fence'?2.38:style==='water'||style==='shore'?1.05:style==='path'?1.4:1.22;
    const p={kind:'coreEdge',style,edge,ax,ay,az,bx,by,bz,x,z,y:Math.min(ay,by)-.13,h:Math.atan2(bx-ax,az-bz),
      hw:style==='water'?.55:style==='shore'?.45:style==='fence'?.23:style==='path'?.27:.57,hl:length/2+.08,top:Math.abs(by-ay)+top+.16,length};
    panels.push(p);insertIndex(p);group(x,z).sections.push(p);
  }
  for(const mark of data.crossings){
    if(mark.id==='6-3-598'||mark.id==='25-3-393'||mark.id==='28-3-710')continue;
    const normal=data.normals[mark.edge],dx=normal[0],dz=normal[1];
    const x=mark.x+dx*1.5,z=mark.z+dz*1.5;
    const sign={...mark,x,z,dx,dz};signs.push(sign);group(x,z).signs.push(sign);
  }
  for(const [x,z,y,edge,kind] of data.outskirts)group(x,z).horizon.push({x,z,y,edge,kind});
  const regions=new Map(),resident=new Map(),empty=[];
  for(const g of groups.values()){
    const bounds=[Infinity,Infinity,-Infinity,-Infinity];
    function include(x,z){
      bounds[0]=Math.min(bounds[0],x);bounds[1]=Math.min(bounds[1],z);
      bounds[2]=Math.max(bounds[2],x);bounds[3]=Math.max(bounds[3],z);
    }
    for(const p of g.sections){
      include(p.ax,p.az);include(p.bx,p.bz);
      if(p.style==='fence'){
        const [nx,nz]=data.normals[p.edge];include(p.ax-124*nx,p.az-124*nz);include(p.bx-124*nx,p.bz-124*nz);
      }
    }
    for(const s of g.signs)include(s.x,s.z);
    for(const p of g.horizon){const [nx,nz]=data.normals[p.edge];include(p.x-82*nx-30,p.z-82*nz-30);include(p.x-82*nx+30,p.z-82*nz+30);}
    g.bounds=bounds;g.x=(bounds[0]+bounds[2])/2;g.z=(bounds[1]+bounds[3])/2;
    g.radius=Math.hypot(bounds[2]-bounds[0],bounds[3]-bounds[1])/2+3;
    g.drawRange=405+g.radius;g.shadowRange=76+g.radius;
    for(let x=Math.floor((bounds[0]-410)/512);x<=Math.floor((bounds[2]+410)/512);x++)
      for(let z=Math.floor((bounds[1]-410)/512);z<=Math.floor((bounds[3]+410)/512);z++){
        const k=x+','+z;if(!regions.has(k))regions.set(k,[]);regions.get(k).push(g);
      }
  }
  function stream(eye,at,upload,release){
    const x=eye[0],z=eye[2],local=regions.get(byCell(x,z,512))||empty;
    if(!resident.size&&!local.length)return empty;
    const separation=(g)=>Math.hypot(Math.max(g.bounds[0]-x,0,x-g.bounds[2]),Math.max(g.bounds[1]-z,0,z-g.bounds[3]));
    for(const [g,item] of resident)if(separation(g)>515){release(item.mesh);resident.delete(g);}
    let best=null,priority=Infinity;
    const visible=[],vx=at[0]-x,vz=at[2]-z,vl=Math.hypot(vx,vz);
    for(const g of local){
      const d=separation(g);if(d>398)continue;
      const along=vl?((g.x-x)*vx+(g.z-z)*vz)/vl:0;
      if(d>26&&eye[1]<80&&along < -g.radius-14)continue;
      const item=resident.get(g);
      if(item)visible.push(item);
      else if(d<priority){best=g;priority=d;}
    }
    if(best){const entry=upload(best);if(entry){resident.set(best,entry);visible.push(entry);}}
    return visible;
  }
  function inPanel(p,x,z){
    const dx=x-p.ax,dz=z-p.az,ux=(p.bx-p.ax)/p.length,uz=(p.bz-p.az)/p.length,l=dx*ux+dz*uz;
    return l>=-.08&&l<=p.length+.08&&Math.abs(dx*uz-dz*ux)<p.hw;
  }
  function hit(p,x,z,altitude){return altitude>=p.y-.18&&altitude<=p.y+p.top+.06&&inPanel(p,x,z);}
  function blocked(x,z){return nearby.get(byCell(x,z,20))?.some(p=>inPanel(p,x,z))||false;}
  function register(add){for(const p of panels)add(p);}
  const colors={water:'#e5a275',shore:'#8fa7b8',fence:'#656b59',path:'#585a4b',street:'#dfccad',freeway:'#f1d8a2'};
  function draw(ctx,x,z,rx,rz){
    ctx.save();ctx.lineCap='butt';
    for(let ix=Math.floor((x-rx-100)/220);ix<=Math.floor((x+rx+100)/220);ix++)
      for(let iz=Math.floor((z-rz-100)/220);iz<=Math.floor((z+rz+100)/220);iz++){
        const g=groups.get(ix+','+iz);if(!g)continue;
        for(const p of g.horizon){
          const [nx,nz]=data.normals[p.edge],seed=Math.abs(Math.sin(p.x*.188+p.z*.422)),d=34+seed*32;
          ctx.save();ctx.translate(p.x-nx*d,p.z-nz*d);ctx.rotate(Math.atan2(-nx,nz));
          ctx.fillStyle=p.kind==='industrial'?'#65665a':'#536346';
          if(p.kind==='industrial')ctx.fillRect(-18,-6,36,12);else{
            for(let j=-1;j<=1;j++){
              ctx.beginPath();ctx.fillStyle=j===0?'#53694d':'#596e50';
              ctx.ellipse(j*8.6,j===0?1.6:-.8,4.6+seed*1.6,3.9+j*.22,j*.4,0,Math.PI*2);ctx.fill();
            }
          }
          ctx.restore();
        }
        for(const p of g.sections){
          ctx.strokeStyle=colors[p.style];ctx.lineWidth=p.style==='water'?.27:p.style==='fence'?.75:1.06;
          ctx.beginPath();ctx.moveTo(p.ax,p.az);ctx.lineTo(p.bx,p.bz);ctx.stroke();
          if(p.style==='water'||p.style==='street'||p.style==='freeway'){
            ctx.fillStyle=p.style==='water'?'#ed9864':'#b96537';ctx.fillRect(p.x-.33,p.z-.33,.66,.66);
          }
        }
        ctx.fillStyle='#e7c491';for(const s of g.signs){ctx.fillRect(s.x-.72,s.z-.37,1.44,.74);}
      }
    ctx.restore();
  }
  return {crossings:data.crossings,sites:[...groups.values()],palette,stream,register,hit,blocked,draw};
})();

// Hall Street SW by Sheridan Ave SW (Roosevelt Park): original low-poly storefronts, two houses, a party store,
// the pole line along the south curb and the street furniture between them. Street photos of the southwest side
// informed proportions, materials and the kinds of signs only: no photograph is a texture, every business name is
// invented, and the mural is an original design. Replaces four plain boxes of the generic city grid (listed in
// the Roosevelt retirement record under content/, tile t_-1_2) and the rooftop units of earlier retired boxes.
window.GRHallStreet=(()=>{
  'use strict';
  const A=-.0235,S=Math.PI+A;   // Hall St bearing. Items with a=S face north across Hall; local +x then points west.
  const items=[
    {id:'hallst-mercado',type:'mercado',x:-719,y:0,z:2743,a:S,w:38,depth:22,boxes:[[0,0,19,11,9.5]]},
    {id:'hallst-llantera',type:'tires',x:-677,y:0,z:2744.5,a:S,w:26,depth:15,
      boxes:[[0,0,13,7.5,6.3],[-23,9,10,.08,2.1],[-23,-9.5,10,.08,2.1],[-33,-.25,.08,9.25,2.1],[-29,-6,3.2,1.3,2.7]]},
    {id:'hallst-house-a',type:'house',x:-633,y:0,z:2746.75,a:S,w:7.6,depth:10.5,variant:0,
      boxes:[[0,0,3.8,5.25,8.6],[0,6.45,3.8,1.2,1.7],[-5.3,12.45,2.7,.06,1.2],[3.25,12.45,4.75,.06,1.2]]},
    {id:'hallst-house-b',type:'house',x:-616,y:0,z:2746.75,a:S,w:8.2,depth:10.5,variant:1,
      boxes:[[0,0,4.1,5.25,8.8],[0,6.45,4.1,1.2,1.7],[-5.3,12.45,2.7,.06,1.2],[3.25,12.45,4.75,.06,1.2]]},
    {id:'hallst-plaza',type:'strip',x:-570,y:0,z:2753.5,a:S,w:44,depth:15,
      boxes:[[0,0,22,7.5,6.2],[20,18.3,.2,.2,6.8],[-15.6,8.5,.8,.45,1.3],[-1.5,8.2,.9,.3,1.1]]},
    {id:'hallst-party',type:'party',x:-526,y:0,z:2749,a:S,w:24,depth:14,boxes:[[0,0,12,7,5.2],[-11.3,7.5,.3,.3,2],[6.3,7.45,.8,.45,1.3],[9.1,7.4,.6,.4,1.4]]},
    {id:'hallst-walks',type:'walks',x:-650,y:0,z:2732,a:0,w:0,depth:0,boxes:[]},
    {id:'hallst-poles',type:'poles',x:-630,y:0,z:2732,a:0,w:0,depth:0,boxes:[],
      // [x, ground y, z, streetlight, transformer] in world metres, along the south curb from Grandville to the bridge.
      poles:[[-748,.31,2728.8,1,0],[-712,0,2730.8,0,0],[-683,.13,2730.8,1,1],[-650,.31,2730.8,0,0],[-618,0,2732.8,1,0],
             [-596,0,2732.8,0,1],[-566,.06,2732.8,1,0],[-541,.25,2734.8,0,0],[-511,1.06,2734.8,1,1]],
      // Service drops: pole index, then the house or store wall they feed (world x, y, z).
      drops:[[2,-668.5,5.2,2737.1],[4,-633,5.8,2741.6],[5,-616,5.8,2741.6],[6,-560,4.6,2746.1],[8,-518,4.4,2742.1]],
      stop:[-597,2734.9],speed:[-705,.2,2713.8],speedMeshZ:2716.9},
    // A billboard on the north lawn by the bridge, turned to face traffic coming east along Hall.
    {id:'hallst-billboard',type:'billboard',x:-478,y:.19,z:2707,a:-1.07,w:8.2,depth:1.6,boxes:[[-2.4,-.3,.22,.22,9],[2.4,-.3,.22,.22,9]]},
    // v16.45 (improvement list item 33): Hall over US-131 reads as a bridge from the driver's seat, and the freeway
    // under it as a freeway. On the deck (y = its surface): steel railings on the parapets, four lamps on davit poles
    // and a HALL ST board on each fascia, over the lanes that drive toward it. Frame a = 0: local = world - item.
    {id:'hallst-overpass',type:'overpass',x:-377,y:7.17,z:2725,a:0,w:0,depth:0,boxes:[],
      deck:[[-417.93,2727.74],[-407.94,2727.91],[-400.32,2727.41],[-392.7,2726.91],[-385.08,2726.41],[-375.17,2725.66],
            [-365.26,2724.91],[-358.4,2724.16],[-351.55,2723.41],[-343.93,2722.28],[-336.3,2721.16]],
      // lights, boards: [side of the deck (+1 north parapet, -1 south), world x]. The south fascia faces northbound
      // traffic and the north fascia southbound, so each board hangs over the lanes that drive toward it.
      lights:[[1,-404],[1,-366],[-1,-385],[-1,-347]],boards:[[-1,-355.5],[1,-361.5]]},
    // The southbound advance guide sign on a truss over the lanes, 0.4 km before the exit; frame along the freeway
    // (+z the way southbound traffic goes, +x toward the median).
    {id:'hallst-gantry',type:'gantry',x:-241.0,y:.4,z:2330,a:-.3055,w:0,depth:0,boxes:[[-8.6,0,.5,.8,8],[7.0,0,.5,.8,8]]},
    // The exit sign in the gore where the ramp leaves the southbound lanes.
    {id:'hallst-gore',type:'gore',x:-349.3,y:.4,z:2660,a:-.2965,w:0,depth:0,boxes:[[-.65,0,.08,.08,3.6],[.65,0,.08,.08,3.6]]},
    // On Hall eastbound before the access road down to the southbound entrance.
    {id:'hallst-trail',type:'trail',x:-524,y:.3,z:2736.3,a:0,w:0,depth:0,boxes:[[0,0,.07,.07,3.9]]},
  ];
  for(const p of items)if(p.type==='poles'){
    // Register at the shaft's world coordinates and base elevation. A box
    // this thin slips between the bumper corners and the centre probe.
    p.utilityPosts=p.poles.map(([x,y,z])=>({kind:'pole',utility:true,x,y,z,r:.17,top:11}));
    p.boxes.push([p.stop[0]-p.x,p.stop[1]-p.z,.97,.28,1.1]);
    const [x,y,z]=p.speed;
    p.smallSign={id:'hall-speed',kind:'sign',variant:'rsign',x,y,z,base:y,top:2.5};
  }
  const trail=items.find(h=>h.id==='hallst-trail');
  trail.boxes=[];
  trail.smallSign={id:trail.id,kind:'sign',variant:'rsign',x:trail.x,y:trail.y,z:trail.z,base:trail.y,top:3.9};
  // Parked cars in the new lots: x, y, z, heading, model (parked.json order), paint layer.
  const parked=[[-551.6,.05,2743.0,Math.PI,1,2],[-557.2,.05,2743.0,Math.PI,9,1],[-568.1,.05,2743.1,Math.PI,2,3],
    [-584.6,.05,2743.2,Math.PI,0,1],[-519.5,.05,2739.3,Math.PI,3,0],[-668,.05,2734.7,Math.PI/2+A,8,2],[-654.5,0,2748,.62,7,1]];
  const palette={
    2:[.30,.30,.31,'asphalt'],3:[.74,.72,.67,'walk'],6:[.72,.70,.65,'concrete'],7:[.50,.49,.46,'concrete'],
    9:[.90,.84,.66,'stucco'],10:[.60,.28,.19,'brick'],11:[.48,.27,.20,'brick'],12:[.93,.70,.20,'stucco'],
    13:[.88,.87,.80,'clapboard'],14:[.52,.64,.70,'clapboard'],15:[.93,.92,.88,'stucco'],18:[.33,.33,.35,'shingles'],
    19:[.38,.28,.22,'shingles'],20:[.40,.40,.41,'membrane'],25:[1,1,1,'shopfront',1],
    27:[.34,.40,.44,'street_glass'],28:[.10,.10,.10],29:[.92,.92,.88],30:[.60,.62,.62],31:[.08,.09,.09],
    32:[.72,.11,.09],33:[.07,.42,.22],34:[.22,.30,.33,null,1],35:[.96,.80,.14],36:[.09,.24,.58],37:[.94,.50,.10],
    38:[.32,.23,.15],39:[.05,.05,.05],40:[.90,.90,.86],43:[.13,.62,.62],
    44:[.30,.18,.45],45:[.09,.30,.17],46:[.55,.45,.36],47:[.96,.93,.82],48:[.98,.93,.76],49:[.48,.70,.86],
    50:[.99,.72,.18],51:[.52,.36,.62],52:[.36,.66,.28],53:[.80,.47,.30],
    56:[.95,.95,.92],57:[.05,.05,.06],60:[.72,.74,.74],61:[.22,.34,.46],63:[.46,.22,.12]
  };
  const xz=(p,x,z)=>[p.x+x*Math.cos(p.a)+z*Math.sin(p.a),p.z-x*Math.sin(p.a)+z*Math.cos(p.a)];
  // Night: the sodium cobra heads glow and light a pool on the road below (same budget as the kit lamps).
  const lamps=[],halos=[];
  for(const p of items)if(p.type==='poles')for(const [x,y,z,light] of p.poles)if(light)lamps.push([x,y+8.55,z-2.75,y]);
  for(const p of items)if(p.type==='overpass'){   // v16.45: the bridge's four davit lamps light the deck
    const line=p.deck,N=line.length;
    for(const [side,wx] of p.lights){
      let i=0;while(i+2<N&&line[i+1][0]<wx)i++;
      const [a,b]=[line[i],line[i+1]],t=(wx-a[0])/(b[0]-a[0]),x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t,dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
      lamps.push([x+dz/l*side*7.4,p.y+.93+8.5,z-dx/l*side*7.4,p.y]);
    }
  }
  const byId=Object.fromEntries(items.map(p=>[p.id,p]));
  // [item, local x, height, local z, size, r, g, b, strength]
  for(const [id,lx,y,lz,size,r,g,b,k] of [
    ['hallst-plaza',-14.67,3.85,7.9,5.5,1,.22,.12,.3],['hallst-plaza',0,3.85,7.9,5.5,.3,.5,1,.3],['hallst-plaza',14.67,3.85,7.9,5,.25,1,.45,.28],
    ['hallst-plaza',20,5.95,18.3,3.6,1,.3,.15,.35],['hallst-plaza',20,4.55,18.3,2.6,.3,.5,1,.3],['hallst-plaza',-18,1.75,7.3,1.1,1,.15,.1,.5],
    ['hallst-party',0,3.85,7.3,8,1,.25,.15,.3],['hallst-party',-1.5,1.85,6.8,1.1,1,.15,.1,.5],['hallst-mercado',9.7,1.9,10.75,1.1,1,.15,.1,.5],
    ['hallst-billboard',-2.6,8.9,1.1,1.1,1,.85,.6,.7],['hallst-billboard',0,8.9,1.1,1.1,1,.85,.6,.7],['hallst-billboard',2.6,8.9,1.1,1.1,1,.85,.6,.7],
    ['hallst-billboard',0,7.1,.3,7,1,.9,.6,.14]]){
    const p=byId[id],[x,z]=xz(p,lx,lz);halos.push([x,p.y+y,z,size,r,g,b,k]);
  }
  function glows(eye,night,glow){
    if(night<.3)return;
    for(const [x,y,z,ground] of lamps){
      const d=Math.hypot(x-eye[0],z-eye[2]);if(d>280)continue;
      glow(x,y,z,1.2,1,.66,.32,.8*night);
      if(d<160)glow(x,ground+.2,z,8.5,1,.66,.32,.2*night,3);
    }
    for(const [x,y,z,size,r,g,b,k] of halos)if(Math.hypot(x-eye[0],z-eye[2])<220)glow(x,y,z,size,r,g,b,k*night);
  }
  return {items,parked,palette,xz,lamps,glows};
})();

// US-131 corridor scenery (v16.55): what a driver sees beside the freeway from the south edge of the map to the
// north edge. The plan (the corridor plan in content/, written by scripts/corridor131/plan.py) lists batches of parts
// per stretch and side; this file turns each batch into one low-poly mesh, baked with the district exteriors
// (pack Corridor131). Everything is original: aerial and street photos informed only the kinds of buildings, their
// sizes and where the tracks, yards and homes sit. Business names, advertisers and phone numbers are invented.
window.GRCorridor131=(()=>{
  'use strict';
  const data=GRData.get('river-stretches');
  const items=data.items;
  const palette={
    2:[.30,.30,.31,'asphalt'],6:[.70,.69,.64,'concrete'],7:[.47,.46,.43,'concrete'],9:[.84,.80,.68,'stucco'],
    10:[.58,.30,.21,'brick'],11:[.43,.25,.18,'brick'],12:[.72,.62,.44,'stucco'],13:[.86,.85,.78,'clapboard'],
    14:[.55,.63,.68,'clapboard'],15:[.90,.89,.85,'stucco'],18:[.30,.30,.32,'shingles'],19:[.36,.27,.22,'shingles'],
    20:[.38,.38,.39,'membrane'],27:[.34,.40,.44,'street_glass'],28:[.11,.11,.12],29:[.90,.90,.86],30:[.60,.62,.62],
    31:[.09,.10,.10],33:[.05,.36,.20],34:[.17,.21,.25,null,2],35:[.96,.80,.14],36:[.10,.25,.60],37:[.94,.50,.10],
    38:[.32,.23,.15],39:[.05,.05,.05],40:[.93,.93,.89],41:[.46,.20,.14],43:[.13,.58,.58],44:[.32,.19,.47],
    45:[.17,.32,.13],46:[.55,.45,.36],47:[.95,.92,.80],48:[.98,.93,.76],49:[.48,.70,.86],50:[.99,.72,.18],
    51:[.86,.32,.52],52:[.30,.46,.19],53:[.72,.66,.50],54:[.62,.66,.68],55:[.46,.53,.47],58:[.56,.60,.63],
    21:[.05,.36,.20,null,16],22:[.93,.93,.89,null,16],23:[.95,.92,.80,null,16],24:[.99,.72,.18,null,16],25:[.96,.80,.14,null,16],26:[.48,.70,.86,null,16],
    60:[.42,.10,.14],61:[.06,.08,.22],62:[.42,.40,.38,'concrete'],63:[.46,.24,.13]
  };
  const ASPH=2,CONC=6,FOUND=7,BLOCK=9,BRICK=10,BROWN=11,TAN=12,SIDEA=13,SIDEB=14,WHITEW=15,SHG=18,SHB=19,ROOF=20,
    UPPER=27,DARK=28,TRIM=29,GALV=30,STEEL=31,GREEN=33,GLASS=34,YEL=35,BLUE=36,ORANGE=37,POLE=38,INK=39,WHITE=40,
    BOXCAR=41,TEAL=43,PURPLE=44,LEAF=45,WOOD=46,CREAM=47,LENS=48,SKY=49,SUN=50,PINK=51,LEAF2=52,SIDEC=53,
    METAL=54,METALB=55,RIB=58,MAROON=60,NAVY=61,BALLAST=62,RUST=63;
  const xz=(p,x,z)=>[p.x+x*Math.cos(p.a)+z*Math.sin(p.a),p.z-x*Math.sin(p.a)+z*Math.cos(p.a)];
  const rnd=s=>{let v=(s*2654435761)>>>0;return()=>(v=(v*1664525+1013904223)>>>0)/4294967296;};
  // Night: lamps on docks, yards, lit billboards and tall structures, and the pole line's cobra heads.
  const lights=[];
  for(const it of items)for(const l of it.lights)lights.push(l);
  function glows(eye,night,glow){
    if(night<.3)return;
    for(const [x,y,z,size,r,g,b,k,ground] of lights){
      const d=Math.hypot(x-eye[0],z-eye[2]);if(d>(r>.95&&g<.2?1500:size>2.5||b>.95?620:420))continue;
      glow(x,y,z,size,r,g,b,k*night);
      if(ground!==undefined&&d<150)glow(x,ground+.2,z,8.5,1,.66,.32,.2*night,3);
    }
  }
  return {data,items,palette,xz,lights,glows};
})();

// Gerald R. Ford International Airport (GRR), late 2009 (v16.56). The ground, pavement, markings and the parking
// ramp's decks are city tiles (scripts/airport/bake.py); this module adds what stands on them, baked with the district
// exteriors as pack Airport: the terminal, Grand Hall, concourses A and B with jet bridges, the wave canopy, the two
// sky bridges, the parking ramp's facade and towers, the tower, the fire station, cargo and general aviation, the
// fence, runway, approach and taxiway lights, navaids, signs and lamps. It also flies the Grand Air regional jet (Ariel's
// model, fictional airline) in and out on 08R/26L and lights everything at night. Layout notes: scripts/airport/layout.py.
window.GRAirport=(()=>{
  'use strict';
  const plan={"version":1,"game":[6700.0,7305.0],"y0":37.5,"runways":{"08R/26L":{"a":[-1583.677917811319,466.588870747603],"b":[1429.3114431773572,5.871126799176514],"w":46.0,"ux":0.989,"uz":-0.151,"length":3048.01,"ends":["08R","26L"],"light":"HIRL"},"08L/26R":{"a":[-1420.5029899603394,-888.3990591722579],"b":[86.36614170729777,-1118.6338802171633],"w":30.5,"ux":0.989,"uz":-0.151,"length":1524.356,"ends":["08L","26R"],"light":"MIRL"},"17/35":{"a":[290.00766736096944,-966.1975066631753],"b":[681.492964110753,1595.152379796691],"w":46.0,"ux":0.151,"uz":0.989,"length":2591.095,"ends":["17","35"],"light":"HIRL"}},"lights":[{"kind":"threshold","end":"08R","x":-1583.677917811319,"z":466.588870747603,"dx":0.9885102858268817,"dz":-0.1511536133026813,"w":46.0},{"kind":"malsr","end":"08R","x":-1583.677917811319,"z":466.588870747603,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"papi","end":"08R","x":-1287.9261179396221,"z":382.9236278288637,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"threshold","end":"26L","x":1429.3114431773572,"z":5.871126799176514,"dx":-0.9885102858268817,"dz":0.1511536133026813,"w":46.0},{"kind":"malsr","end":"26L","x":1429.3114431773572,"z":5.871126799176514,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"papi","end":"26L","x":1133.5596433056603,"z":89.53636971791582,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"edge","runway":"08R/26L","ax":-1583.677917811319,"az":466.588870747603,"bx":1429.3114431773572,"bz":5.871126799176514,"w":46.0,"step":61.0,"light":"HIRL"},{"kind":"threshold","end":"08L","x":-1420.5029899603394,"z":-888.3990591722579,"dx":0.988528050786836,"dz":-0.15103738877370246,"w":30.5},{"kind":"reil","end":"08L","x":-1420.5029899603394,"z":-888.3990591722579,"dx":0.988528050786836,"dz":-0.15103738877370246,"w":30.5},{"kind":"papi","end":"08L","x":-1123.570815480759,"z":-964.368436284539,"dx":0.988528050786836,"dz":-0.15103738877370246},{"kind":"threshold","end":"26R","x":86.36614170729777,"z":-1118.6338802171633,"dx":-0.988528050786836,"dz":0.15103738877370246,"w":30.5},{"kind":"reil","end":"26R","x":86.36614170729777,"z":-1118.6338802171633,"dx":-0.988528050786836,"dz":0.15103738877370246,"w":30.5},{"kind":"papi","end":"26R","x":-210.5660327722827,"z":-1042.6645031048824,"dx":-0.988528050786836,"dz":0.15103738877370246},{"kind":"edge","runway":"08L/26R","ax":-1420.5029899603394,"az":-888.3990591722579,"bx":86.36614170729777,"bz":-1118.6338802171633,"w":30.5,"step":61.0,"light":"MIRL"},{"kind":"threshold","end":"17","x":290.00766736096944,"z":-966.1975066631753,"dx":0.15108873929408265,"dz":0.9885202035661814,"w":46.0},{"kind":"reil","end":"17","x":290.00766736096944,"z":-966.1975066631753,"dx":0.15108873929408265,"dz":0.9885202035661814,"w":46.0},{"kind":"papi","end":"17","x":373.6535005811795,"z":-670.4402166686652,"dx":0.15108873929408265,"dz":0.9885202035661814},{"kind":"threshold","end":"35","x":681.492964110753,"z":1595.152379796691,"dx":-0.15108873929408265,"dz":-0.9885202035661814,"w":46.0},{"kind":"malsr","end":"35","x":681.492964110753,"z":1595.152379796691,"dx":-0.15108873929408265,"dz":-0.9885202035661814},{"kind":"papi","end":"35","x":597.8471308905428,"z":1299.395089802181,"dx":-0.15108873929408265,"dz":-0.9885202035661814},{"kind":"edge","runway":"17/35","ax":290.00766736096944,"az":-966.1975066631753,"bx":681.492964110753,"bz":1595.152379796691,"w":46.0,"step":61.0,"light":"HIRL"},{"kind":"hold","x":-1595.1655924223228,"z":391.46208902475996,"runway":"08R-26L","dx":-0.1511536133026813,"dz":-0.9885102858268817},{"kind":"hold","x":-903.2083923435056,"z":285.65455971288304,"runway":"08R-26L","dx":-0.1511536133026813,"dz":-0.9885102858268817},{"kind":"hold","x":-260.67670655603257,"z":187.40471106614018,"runway":"08R-26L","dx":-0.1511536133026813,"dz":-0.9885102858268817},{"kind":"hold","x":184.1529220660643,"z":119.38558507993368,"runway":"08R-26L","dx":-0.1511536133026813,"dz":-0.9885102858268817},{"kind":"hold","x":1417.8237685663535,"z":-69.25565492366648,"runway":"08R-26L","dx":-0.1511536133026813,"dz":-0.9885102858268817},{"kind":"hold","x":-1411.4407466339173,"z":-829.0873761250477,"runway":"08L-26R","dx":0.15103738877370246,"dz":0.988528050786836},{"kind":"hold","x":-660.1594280359218,"z":-943.8757915930616,"runway":"08L-26R","dx":0.15103738877370246,"dz":0.988528050786836},{"kind":"hold","x":95.42838503372,"z":-1059.3221971699531,"runway":"08L-26R","dx":0.15103738877370246,"dz":0.988528050786836},{"kind":"hold","x":242.07610496287452,"z":-776.7811258349124,"runway":"17-35","dx":-0.9885202035661814,"dz":0.15108873929408265},{"kind":"hold","x":350.8599972546141,"z":-65.04657926726176,"runway":"17-35","dx":-0.9885202035661814,"dz":0.15108873929408265},{"kind":"hold","x":384.0995198993122,"z":152.4278655172981,"runway":"17-35","dx":-0.9885202035661814,"dz":0.15108873929408265},{"kind":"hold","x":597.3001042820782,"z":1547.3239117690705,"runway":"17-35","dx":-0.9885202035661814,"dz":0.15108873929408265}],"signs":[{"kind":"distance","text":"1","x":1121.8162099119136,"z":11.413826414931641,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"distance","text":"1","x":1134.2108062027332,"z":92.47166985273594,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"distance","text":"1","x":-1276.1826845458754,"z":461.04617113184787,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"distance","text":"1","x":-1288.577280836695,"z":379.98832769404356,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"distance","text":"2","x":820.5182747918801,"z":57.48544774958885,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"distance","text":"2","x":832.9128710827,"z":138.54329118739315,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"distance","text":"2","x":-974.884749425842,"z":414.97454979719066,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"distance","text":"2","x":-987.2793457166619,"z":333.91670635938635,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"distance","text":"3","x":519.2203396718463,"z":103.55706908424611,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"distance","text":"3","x":531.6149359626662,"z":184.61491252205042,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"distance","text":"3","x":-673.5868143058082,"z":368.9029284625334,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"distance","text":"3","x":-685.981410596628,"z":287.8450850247291,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"distance","text":"4","x":217.92240455181297,"z":149.62869041890337,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"distance","text":"4","x":230.31700084263286,"z":230.68653385670768,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"distance","text":"4","x":-372.2888791857748,"z":322.83130712787613,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"distance","text":"4","x":-384.6834754765947,"z":241.77346369007182,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"distance","text":"5","x":-83.37553056822058,"z":195.70031175356064,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"distance","text":"5","x":-70.98093427740072,"z":276.75815519136495,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"distance","text":"5","x":-70.99094406574126,"z":276.75968579321886,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"distance","text":"5","x":-83.38554035656112,"z":195.70184235541456,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"distance","text":"6","x":-384.67346568825417,"z":241.7719330882179,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"distance","text":"6","x":-372.2788693974343,"z":322.8297765260222,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"distance","text":"6","x":230.30699105429233,"z":230.6880644585616,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"distance","text":"6","x":217.91239476347243,"z":149.6302210207573,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"distance","text":"7","x":-685.9714008082875,"z":287.8435544228751,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"distance","text":"7","x":-673.5768045174676,"z":368.9013978606794,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"distance","text":"7","x":531.6049261743257,"z":184.61644312390436,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"distance","text":"7","x":519.2103298835058,"z":103.55859968610005,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"distance","text":"8","x":-987.2693359283213,"z":333.91517575753244,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"distance","text":"8","x":-974.8747396375014,"z":414.97301919533675,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"distance","text":"8","x":832.9028612943595,"z":138.54482178924707,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"distance","text":"8","x":820.5082650035396,"z":57.486978351442765,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"distance","text":"9","x":-1288.5672710483548,"z":379.9867970921897,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"distance","text":"9","x":-1276.172674757535,"z":461.044640529994,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"distance","text":"9","x":1134.200796414393,"z":92.47320045458979,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"distance","text":"9","x":1121.8062001235733,"z":11.415357016785492,"dx":-0.9885102858268817,"dz":0.1511536133026813}],"models":[{"kind":"windsock","x":-1272.3117779595916,"z":518.116794767833},{"kind":"localizer","x":1725.8645289254216,"z":-39.47495719162788,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"glideslope","x":-1279.0844901907315,"z":275.3512074844741,"dx":0.9885102858268817,"dz":-0.1511536133026813},{"kind":"windsock","x":1117.9453033256298,"z":-45.6567972210535},{"kind":"localizer","x":-1880.2310035593835,"z":511.9349547384074,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"glideslope","x":1124.7180155567696,"z":197.10879006230542,"dx":-0.9885102858268817,"dz":0.1511536133026813},{"kind":"windsock","x":-1110.313450387462,"z":-844.4956192208567},{"kind":"windsock","x":-223.82339786557966,"z":-1162.5373201685645},{"kind":"windsock","x":238.45930919970843,"z":-654.8347491425008},{"kind":"windsock","x":733.041322272014,"z":1283.7896222760166},{"kind":"localizer","x":244.6810455727446,"z":-1262.7535677330297,"dx":-0.15108873929408265,"dz":-0.9885202035661814},{"kind":"glideslope","x":490.2752910337417,"z":1290.546402338905,"dx":-0.15108873929408265,"dz":-0.9885202035661814}],"gates":[{"name":"A1","x":-770.0,"z":-448.0,"side":-1,"concourse":"A"},{"name":"A2","x":-710.0,"z":-448.0,"side":-1,"concourse":"A"},{"name":"A3","x":-650.0,"z":-448.0,"side":-1,"concourse":"A"},{"name":"A4","x":-590.0,"z":-448.0,"side":-1,"concourse":"A"},{"name":"A5","x":-760.0,"z":-412.0,"side":1,"concourse":"A"},{"name":"A6","x":-680.0,"z":-412.0,"side":1,"concourse":"A"},{"name":"A7","x":-600.0,"z":-412.0,"side":1,"concourse":"A"},{"name":"B1","x":-775.0,"z":-252.0,"side":1,"concourse":"B"},{"name":"B2","x":-725.0,"z":-252.0,"side":1,"concourse":"B"},{"name":"B3","x":-675.0,"z":-252.0,"side":1,"concourse":"B"},{"name":"B4","x":-625.0,"z":-252.0,"side":1,"concourse":"B"},{"name":"B5","x":-766.7,"z":-288.0,"side":-1,"concourse":"B"},{"name":"B6","x":-700.0,"z":-288.0,"side":-1,"concourse":"B"},{"name":"B7","x":-633.3,"z":-288.0,"side":-1,"concourse":"B"}],"taxiways":[{"path":[[-1611.3,285.7],[1401.7,-175.0]],"w":23.0,"letter":""},{"path":[[-1588.2,436.9],[-1611.3,285.7]],"w":23.0,"letter":""},{"path":[[-896.3,331.1],[-919.4,179.9]],"w":23.0,"letter":""},{"path":[[-253.7,232.9],[-276.9,81.6]],"w":23.0,"letter":""},{"path":[[191.1,164.9],[168.0,13.6]],"w":23.0,"letter":""},{"path":[[1424.8,-23.8],[1401.7,-175.0]],"w":23.0,"letter":""},{"path":[[-1402.4,-769.8],[104.5,-1000.0]],"w":23.0,"letter":""},{"path":[[-1416.9,-864.7],[-1402.4,-769.8]],"w":23.0,"letter":""},{"path":[[-665.6,-979.5],[-651.1,-884.6]],"w":23.0,"letter":""},{"path":[[90.0,-1094.9],[104.5,-1000.0]],"w":23.0,"letter":""},{"path":[[136.3,-760.6],[491.5,1563.5]],"w":23.0,"letter":""},{"path":[[287.5,-783.7],[136.3,-760.6]],"w":23.0,"letter":""},{"path":[[396.3,-72.0],[245.1,-48.9]],"w":23.0,"letter":""},{"path":[[429.6,145.5],[278.3,168.6]],"w":23.0,"letter":""},{"path":[[642.8,1540.4],[491.5,1563.5]],"w":23.0,"letter":""},{"path":[[-560,-640],[-560,-780],[-300,-938.2]],"w":23.0,"letter":""},{"path":[[-700,-60],[-700,146.3]],"w":23.0,"letter":""},{"path":[[-450,-60],[-450,108.1]],"w":23.0,"letter":""},{"path":[[-300,-350],[96.3,-350],[136.3,-760.6]],"w":23.0,"letter":""},{"path":[[-600,520.0],[-600,131.0]],"w":23.0,"letter":""},{"path":[[-480,520.0],[-480,112.7]],"w":23.0,"letter":""},{"path":[[-1230,550.0],[-1230,227.4]],"w":23.0,"letter":""}],"roads":[{"name":"28th St SE","path":[[-2589.0,-1212.0],[-2440.0,-1212.0]],"width":16.0,"oneway":0},{"name":"Patterson Ave SE","path":[[-2440.0,-1272.0],[-2440.0,-1212.0],[-2440.0,-355.0],[-2440.0,820.0],[-2440.0,980.0]],"width":17.0,"oneway":0},{"name":"44th St SE","path":[[-2440.0,-355.0],[-1240.0,-355.0]],"width":21.0,"oneway":0},{"name":"Airport Dr","path":[[-1240.0,-355.0],[-1240,-520],[-1236.96,-535.31],[-1228.28,-548.28],[-1215.31,-556.96],[-1200.0,-560.0],[-960,-560],[-944.69,-556.96],[-931.72,-548.28],[-923.04,-535.31],[-920.0,-520.0]],"width":11.0,"oneway":1},{"name":"Terminal drive","path":[[-920,-520],[-920,-180]],"width":26.0,"oneway":1},{"name":"Airport Dr","path":[[-920.0,-180.0],[-923.04,-164.69],[-931.72,-151.72],[-944.69,-143.04],[-960.0,-140.0],[-1200,-140],[-1215.31,-143.04],[-1228.28,-151.72],[-1236.96,-164.69],[-1240.0,-180.0],[-1240.0,-355.0]],"width":11.0,"oneway":1},{"name":"Freight Dr","path":[[-2440.0,820.0],[-1840,820.0],[-1840,820.0],[-560,820.0],[-560,710.0]],"width":9.0,"oneway":0},{"name":"North Lot access","path":[[-1180,-560],[-1180,-610]],"width":9.0,"oneway":0},{"name":"Long-Term Lot access","path":[[-1200,-140],[-1200,-110]],"width":9.0,"oneway":0},{"name":"Parking ramp entrance","path":[[-1000,-560],[-1000,-505]],"width":8.0,"oneway":1},{"name":"Parking ramp exit","path":[[-1000,-195],[-1000,-140]],"width":8.0,"oneway":1}],"fence":[[[-1830.0,-1190.0],[1760.0,-1190.0],[1760.0,1790.0],[-1830.0,1790.0],[-1830.0,160],[-860,160],[-860,-230]],[[-860,-470],[-860,-830],[-1830.0,-830],[-1830.0,-1190.0]]],"oneway":{"4":1,"5":1,"6":1},"garage":{"x0":-1062.0,"x1":-950.0,"z0":-505.0,"z1":-195.0,"levels":4,"step":3.4,"bay":[-1062.0,-1047.0],"rampZ":[-493.0,-207.0],"levelZ":[-493.0,-397.6666666666667,-302.33333333333337,-207.0]},"terminal":{"x0":-900.0,"x1":-840.0,"z0":-470.0,"z1":-230.0,"height":14.0},"hall":{"x0":-840.0,"x1":-790.0,"z0":-400.0,"z1":-300.0,"height":18.0},"concourses":{"A":{"x0":-840.0,"x1":-560.0,"zc":-430.0,"w":28.0,"gates":[["n",4],["s",3]]},"B":{"x0":-840.0,"x1":-600.0,"zc":-270.0,"w":28.0,"gates":[["s",4],["n",3]]}},"curb":{"x0":-937.0,"x1":-903.0,"z0":-500.0,"z1":-190.0},"canopy":{"x0":-950.0,"x1":-900.0,"zc":-350.0,"length":182.9},"skybridges":[-405.0,-295.0],"tower":[-640.0,-760.0],"fire":[220.0,-260.0],"cargo":{"x0":-760.0,"x1":-380.0,"z0":560.0,"z1":700.0},"ga":{"x0":-1460.0,"x1":-1000.0,"z0":580.0,"z1":740.0},"lots":{"north":{"x0":-1700.0,"x1":-1160.0,"z0":-800.0,"z1":-610.0},"long":{"x0":-1700.0,"x1":-1160.0,"z0":-110.0,"z1":140.0}},"patterson":-2440.0,"z28":-1212.0,"z44":-355.0,"service":820.0,"tiles":["t_4_5.txt","t_4_6.txt","t_4_7.txt","t_4_8.txt","t_4_9.txt","t_4_10.txt","t_5_5.txt","t_5_6.txt","t_5_7.txt","t_5_8.txt","t_5_9.txt","t_5_10.txt","t_6_5.txt","t_6_6.txt","t_6_7.txt","t_6_8.txt","t_6_9.txt","t_6_10.txt","t_7_5.txt","t_7_6.txt","t_7_7.txt","t_7_8.txt","t_7_9.txt","t_7_10.txt","t_8_5.txt","t_8_6.txt","t_8_7.txt","t_8_8.txt","t_8_9.txt","t_8_10.txt","t_9_5.txt","t_9_6.txt","t_9_7.txt","t_9_8.txt","t_9_9.txt","t_9_10.txt"]};
  const [GX,GZ]=plan.game,Y0=plan.y0;
  const W=(x,z)=>[x+GX,z+GZ];
  const items=[],lights=[];
  // ---- items: what is baked, where it is drawn from, what it blocks, and its lamps (world metres) ----
  function item(id,kind,lx,lz,range,extra={}){
    const [x,z]=W(lx,lz);const it={id:'grr-'+id,kind,x,y:Y0,z,a:0,drawRange:range,boxes:[],lights:[],...extra};items.push(it);return it;
  }
  const block=(it,x0,z0,x1,z1,h)=>{const [a,b]=W((x0+x1)/2,(z0+z1)/2);it.boxes.push([+(a-it.x).toFixed(2),+(b-it.z).toFixed(2),+(Math.abs(x1-x0)/2).toFixed(2),+(Math.abs(z1-z0)/2).toFixed(2),h]);};
  const lamp=(it,lx,ly,lz,size,r,g,b,k,kind)=>{const [x,z]=W(lx,lz);const l=[+x.toFixed(2),+(Y0+ly).toFixed(2),+z.toFixed(2),size,r,g,b,k,kind||0];it.lights.push(l);lights.push(l);};
  const T=plan.terminal,HL=plan.hall,GR=plan.garage,CU=plan.curb,CA=plan.canopy;
  const term=item('terminal','terminal',(T.x0+GR.x0)/2,(T.z0+T.z1)/2,2200);
  block(term,T.x0,T.z0,T.x1,T.z1,T.height);block(term,HL.x0,HL.z0,HL.x1,HL.z1,HL.height);
  for(let z=CA.zc-CA.length/2;z<=CA.zc+CA.length/2+.1;z+=CA.length/10){block(term,-948.6,z-.3,-948,z+.3,9);lamp(term,-925,7.4,z,3.2,1,.9,.75,.5);}
  for(const [cn,c] of Object.entries(plan.concourses)){
    const it=item('concourse-'+cn,'concourse',(c.x0+c.x1)/2,c.zc,2200,{concourse:cn});
    block(it,c.x0,c.zc-c.w/2,c.x1,c.zc+c.w/2,9.5);
  }
  const garage=item('garage','garage',(GR.x0+GR.x1)/2,(GR.z0+GR.z1)/2,2200);
  for(let x=GR.x0+12;x<GR.x1;x+=26)for(let z=GR.z0+15;z<GR.z1;z+=40)lamp(garage,x,GR.step*(GR.levels-1)+7.6,z,4,1,.86,.62,.55);
  for(let lvl=0;lvl<GR.levels-1;lvl++)for(let x=GR.x0+20;x<GR.x1;x+=30)for(let z=GR.z0+25;z<GR.z1;z+=60)lamp(garage,x,lvl*GR.step+GR.step-.5,z,2.2,.95,.95,1,.45);
  const tower=item('tower','tower',plan.tower[0],plan.tower[1],4500);block(tower,plan.tower[0]-12,plan.tower[1]-9,plan.tower[0]+12,plan.tower[1]+9,9);block(tower,plan.tower[0]-4,plan.tower[1]-4,plan.tower[0]+4,plan.tower[1]+4,40);
  lamp(tower,plan.tower[0],50.6,plan.tower[1],2.6,1,.12,.08,.9);
  const beacon=[...W(plan.tower[0],plan.tower[1]),Y0+52.4];
  const fire=item('fire','fire',plan.fire[0],plan.fire[1],1800);block(fire,plan.fire[0]-25,plan.fire[1]-13,plan.fire[0]+25,plan.fire[1]+13,9);
  lamp(fire,plan.fire[0],7,plan.fire[1]+14,3,1,.85,.6,.5);
  const C=plan.cargo,cargo=item('cargo','cargo',(C.x0+C.x1)/2,(C.z0+C.z1)/2,1800);
  for(const x0 of [C.x0+10,C.x0+200])block(cargo,x0,C.z0+60,x0+150,C.z1-10,12),lamp(cargo,x0+75,9,C.z0+58,4,1,.8,.5,.6);
  const ga=plan.ga,gaIt=item('ga','ga',(ga.x0+ga.x1)/2,(ga.z0+ga.z1)/2,1800);
  for(let i=0;i<3;i++){const x0=ga.x0+20+i*60;block(gaIt,x0,ga.z0+70,x0+45,ga.z1-15,12);lamp(gaIt,x0+22,11,ga.z0+68,3,1,.85,.6,.5);lamp(gaIt,x0,13,ga.z0+70,1.2,1,.12,.08,.8);}
  // fence: posts and wire; boxes keep cars and walkers out except at the Freight Dr gate
  const fenceItems=[];
  plan.fence.forEach((path,pi)=>{for(let i=0;i+1<path.length;i++){
    const [ax,az]=path[i],[bx,bz]=path[i+1],L=Math.hypot(bx-ax,bz-az);if(L<1)continue;
    const it=item(`fence-${pi}-${i}`,'fence',(ax+bx)/2,(az+bz)/2,700,{a0:[ax,az],a1:[bx,bz]});fenceItems.push(it);
    const n=Math.ceil(L/250);
    for(let k=0;k<n;k++){
      let s0=k*L/n,s1=(k+1)*L/n;const P=s=>[ax+(bx-ax)*s/L,az+(bz-az)*s/L];
      const [p0x,p0z]=P(s0),[p1x,p1z]=P(s1);
      // the Freight Dr gate stays open
      if(Math.abs(ax-bx)<1&&Math.abs(ax-plan.fence[0][0][0])<1&&plan.service>Math.min(p0z,p1z)&&plan.service<Math.max(p0z,p1z)){
        block(it,p0x-.15,Math.min(p0z,p1z),p0x+.15,plan.service-9,2.6);block(it,p0x-.15,plan.service+9,p0x+.15,Math.max(p0z,p1z),2.6);continue;
      }
      block(it,Math.min(p0x,p1x)-.15,Math.min(p0z,p1z)-.15,Math.max(p0x,p1x)+.15,Math.max(p0z,p1z)+.15,2.6);
    }
  }});
  // runway, approach, threshold, taxiway lights: fixtures in the bake, glows at night
  const rwLights=[],taxiLights=[],strobes=[],papis=[],beacons=[];
  for(const l of plan.lights){
    if(l.kind==='edge'){
      const it=item('lights-'+l.runway.replace('/','-'),'edge',(l.ax+l.bx)/2,(l.az+l.bz)/2,1600,{light:l});
      const L=Math.hypot(l.bx-l.ax,l.bz-l.az),ux=(l.bx-l.ax)/L,uz=(l.bz-l.az)/L,n=Math.round(L/l.step);
      for(let i=0;i<=n;i++)for(const s of [-1,1]){const d=i*L/n,o=l.w/2+.7;const x=l.ax+ux*d-uz*s*o,z=l.az+uz*d+ux*s*o;
        const caution=l.light==='HIRL'&&(L-d<610);   // the last 2,000 ft show amber to a pilot rolling out (seen from one end)
        rwLights.push([...W(x,z),Y0+.45,caution?1:0]);}
      it.n=n;
    }else if(l.kind==='threshold'){
      for(let i=0;i<8;i++){const off=-l.w/2+1+(l.w-2)*i/7,x=l.x-l.dz*off,z=l.z+l.dx*off;rwLights.push([...W(x,z),Y0+.3,2]);rwLights.push([...W(x-l.dx*1.5,z-l.dz*1.5),Y0+.3,3]);}
    }else if(l.kind==='malsr'){
      const it=item('malsr-'+l.end,'malsr',l.x-l.dx*370,l.z-l.dz*370,1800,{light:l});
      for(let d=61;d<=427;d+=61)for(let k=-2;k<=2;k++)rwLights.push([...W(l.x-l.dx*d-l.dz*k*1,l.z-l.dz*d+l.dx*k*1),Y0+.8+d*.004,4]);
      for(let k=-7;k<=7;k++)if(Math.abs(k)>2)rwLights.push([...W(l.x-l.dx*305-l.dz*k*1.5,l.z-l.dz*305+l.dx*k*1.5),Y0+2,4]);
      for(let i=0;i<5;i++){const d=488+i*61;strobes.push({x:W(l.x-l.dx*d,l.z-l.dz*d),y:Y0+1.5+d*.004,phase:(4-i)*.1,period:.5,end:l.end});}
    }else if(l.kind==='reil'){
      for(const s of [-1,1]){const o=l.w/2+12;strobes.push({x:W(l.x-l.dz*s*o,l.z+l.dx*s*o),y:Y0+1,phase:0,period:1,end:l.end});}
    }else if(l.kind==='papi'){
      papis.push({x:l.x,z:l.z,dx:l.dx,dz:l.dz,end:l.end});
    }else if(l.kind==='hold'){
      // hold-position sign: a lit red panel beside the taxiway
    }
  }
  const navaids=item('navaids','navaids',0,0,2200);
  for(const p of papis)navaids.papi=(navaids.papi||[]).concat([p]);
  for(const t of plan.taxiways){
    const P=t.path;for(let i=0;i+1<P.length;i++){const [ax,az]=P[i],[bx,bz]=P[i+1],L=Math.hypot(bx-ax,bz-az),n=Math.max(1,Math.round(L/60));
      for(let k=0;k<=n;k++)for(const s of [-1,1]){const d=k*L/n,o=t.w/2+1.2;taxiLights.push([...W(ax+(bx-ax)*d/L-(bz-az)/L*s*o,az+(bz-az)*d/L+(bx-ax)/L*s*o),Y0+.35]);}}
  }
  const taxiItem=item('taxi-lights','taxilights',-300,0,1600);
  // roads: lamps, signs, trees
  const roads=item('roads','roads',-1800,-500,2600);
  const sodium=(it,lx,lz,h=10)=>lamp(it,lx,h,lz,5,1,.62,.28,.62,1);
  for(let z=plan.z28+30;z<plan.service;z+=45)sodium(roads,plan.patterson+10,z),sodium(roads,plan.patterson-10,z+22);
  for(let x=plan.patterson+40;x<-1260;x+=40)sodium(roads,x,plan.z44-12),sodium(roads,x+20,plan.z44+12);
  for(const r of plan.roads)if(r.name==='Airport Dr')for(let i=0;i+1<r.path.length;i+=2){const [x,z]=r.path[i];sodium(roads,x+7,z+7,9);}
  for(const lot of Object.values(plan.lots))for(let x=lot.x0+30;x<lot.x1;x+=60)for(let z=lot.z0+20;z<lot.z1;z+=40)sodium(roads,x,z,11);
  const apron=item('apron','apron',-570,-350,2000);
  for(const [x,z] of [[-800,-620],[-600,-620],[-400,-560],[-330,-350],[-400,-120],[-600,-80],[-800,-90]]){block(apron,x-.5,z-.5,x+.5,z+.5,25);for(const s of [-1.2,-.4,.4,1.2])lamp(apron,x+s,24.5,z,6,1,.9,.75,.5);}
  const trees=['n','e','s','w'].map(side=>item('treeline-'+side,'treeline',side==='e'?2500:side==='w'?-2380:0,side==='n'?-1500:side==='s'?2700:0,5000,{side}));
  block(roads,plan.patterson+26,plan.z44-30,plan.patterson+40,plan.z44-27,3.2);   // the entrance monument
  // the gates and the jet stands
  const gates=plan.gates;

  const palette={
    2:[.30,.30,.31,'asphalt'],6:[.70,.69,.64,'concrete'],7:[.47,.46,.43,'concrete'],9:[.84,.80,.68,'stucco'],
    10:[.58,.30,.21,'brick'],11:[.43,.25,.18,'brick'],12:[.72,.62,.44,'stucco'],13:[.86,.85,.78,'clapboard'],
    14:[.55,.63,.68,'clapboard'],15:[.90,.89,.85,'stucco'],18:[.30,.30,.32,'shingles'],19:[.36,.27,.22,'shingles'],
    20:[.38,.38,.39,'membrane'],27:[.34,.40,.44,'street_glass'],28:[.11,.11,.12],29:[.90,.90,.86],30:[.60,.62,.62],
    31:[.09,.10,.10],33:[.05,.36,.20],34:[.17,.21,.25,null,2],35:[.96,.80,.14],36:[.10,.25,.60],37:[.94,.50,.10],
    38:[.32,.23,.15],39:[.05,.05,.05],40:[.93,.93,.89],41:[.46,.20,.14],43:[.13,.58,.58],44:[.32,.19,.47],
    45:[.17,.32,.13],46:[.55,.45,.36],47:[.95,.92,.80],48:[.98,.93,.76],49:[.48,.70,.86],50:[.99,.72,.18],
    51:[.86,.32,.52],52:[.30,.46,.19],53:[.72,.66,.50],54:[.62,.66,.68],55:[.46,.53,.47],58:[.56,.60,.63],
    21:[.05,.36,.20,null,16],22:[.93,.93,.89,null,16],23:[.95,.92,.80,null,16],24:[.99,.72,.18,null,16],25:[.96,.80,.14,null,16],26:[.48,.70,.86,null,16],
    60:[.42,.10,.14],61:[.06,.08,.22],62:[.42,.40,.38,'concrete'],63:[.46,.24,.13]
  };
  const ASPH=2,CONC=6,FOUND=7,BLOCK=9,BRICK=10,BROWN=11,TAN=12,SIDEA=13,SIDEB=14,WHITEW=15,SHG=18,SHB=19,ROOF=20,
    UPPER=27,DARK=28,TRIM=29,GALV=30,STEEL=31,GREEN=33,GLASS=34,YEL=35,BLUE=36,ORANGE=37,POLE=38,INK=39,WHITE=40,
    BOXCAR=41,TEAL=43,PURPLE=44,LEAF=45,WOOD=46,CREAM=47,LENS=48,SKY=49,SUN=50,PINK=51,LEAF2=52,SIDEC=53,
    METAL=54,METALB=55,RIB=58,MAROON=60,NAVY=61,BALLAST=62,RUST=63;
  const rnd=s=>{let v=(s*2654435761)>>>0;return()=>(v=(v*1664525+1013904223)>>>0)/4294967296;};
  Object.assign(palette,{
    0:[.42,.52,.58,'street_glass',16],1:[.86,.87,.88],3:[.16,.24,.24,null,2],4:[.70,.70,.66,'concrete'],5:[.95,.95,.90,null,16],
    8:[.08,.24,.52,null,16],16:[.74,.08,.06],17:[.82,.07,.05,null,16],32:[.04,.04,.04],42:[.80,.78,.72,'concrete'],56:[.96,.80,.12,null,16],57:[.58,.60,.62],59:[.95,.42,.08]
  });
  const TGLASS=0,PANEL=1,CAB=3,TCONC=4,LITW=5,BLUESIGN=8,FIRERED=16,HOLDRED=17,BLACK=32,TOWERC=42,TAXIY=56,WIRE=57,SOCK=59;
  // ======== meshes (the bake builds these; the shipped bundle leaves them out) ========
  // Night: airport lights (glows): runway edges (white, amber caution zone), thresholds (green) and ends (red), the
  // approach light bars and their sequenced flashers, REIL strobes, PAPI (white over red by the viewer's angle), blue
  // taxiway edges, the tower's beacon, lamps, and the aircraft's navigation lights.
  const COL=[[1,.93,.78],[1,.72,.25],[.35,1,.45],[1,.16,.1],[1,.95,.85]];
  let last=0,eyeNow=[0,0,0];
  function glows(eye,night,glow){
    eyeNow=eye;NIGHT=night;
    const near=Math.hypot(eye[0]-(GX-200),eye[2]-GZ);if(near>7000)return;
    const t=performance.now()/1000,hand=!!globalThis.GRRuntime?.handheld,far=hand?1400:2400;
    NIGHT=night;
    if(night>=.3)for(const [x,y,z,size,r,g,b,k] of lights){const d=Math.hypot(x-eye[0],z-eye[2]);if(d>(size>3.5?1800:700))continue;glow(x,y,z,size,r,g,b,k*night);}
  }
  // Runway, approach and taxiway lights, strobes, PAPI, the beacon and the jets' lights are drawn as points of fixed
  // brightness by their own little program (the shared glow list holds 160 a frame and the city's lamps fill it).
  let NIGHT=0,LP=null,LIFT=null;
  const LVS=`#version 300 es
uniform highp sampler2D uGrLift; float grLiftAt(vec2 xz){if((abs(xz.x+3730.)<=672.&&(xz.y>=-2120.&&xz.y<=507.))||(abs(xz.x+3940.)<=832.&&(xz.y>=5212.4&&xz.y<=7510.))||((xz.x>=-330.&&xz.x<=2912.)&&abs(xz.y-7270.)<=832.))return 0.; ivec2 n=textureSize(uGrLift,0); if(n.x<2)return 0.; vec2 f=clamp((xz-vec2(-3120.0,-2360.0))*0.025,vec2(0.),vec2(n)-1.001); ivec2 i=ivec2(f); vec2 a=f-vec2(i); float h10=texelFetch(uGrLift,i+ivec2(1,0),0).r,h01=texelFetch(uGrLift,i+ivec2(0,1),0).r; if(a.x+a.y<1.){ float h00=texelFetch(uGrLift,i,0).r; return h00+(h10-h00)*a.x+(h01-h00)*a.y; } float h11=texelFetch(uGrLift,i+ivec2(1,1),0).r; return h11+(h01-h11)*(1.-a.x)+(h10-h11)*(1.-a.y); } vec4 grL(vec4 w){ float h=grLiftAt(w.xz); w.y+=h; return w; } layout(location=0) in vec3 aP; layout(location=1) in vec4 aC; uniform mat4 uVP; uniform float uScale,uLift; out vec3 vC;
void main(){ vec4 c=uVP*grL(vec4(aP.x,aP.y+uLift,aP.z,1.)); gl_Position=c; vC=aC.rgb; gl_PointSize=clamp(aC.a*uScale/max(c.w,1.),1.6,22.); }`;
  const LFS=`#version 300 es
precision mediump float; in vec3 vC; out vec4 o; uniform float uK;
void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.)discard; float a=(1.-r); o=vec4(vC*a*a*uK,1.); }`;
  const pts=new Float32Array(7*6000);
  function points(eye,VP){
    const t=performance.now()/1000,far=globalThis.GRRuntime?.handheld?910:1510;let n=0;
    const put=(x,y,z,r,g,b,s)=>{
      if(n>=6000)return;
      const dist2=(x-eye[0])**2+(z-eye[2])**2;
      if(y<Y0+8&&dist2>1090*1090)return;
      if(y<Y0+8&&dist2>420*420){const a=Math.min(1,(1090-Math.sqrt(dist2))/670);r*=a;g*=a;b*=a}
      // Check the point sprite in clip space before querying WebGL state for the light pass.
      const h=y+LIFT,w=VP[3]*x+VP[7]*h+VP[11]*z+VP[15];
      if(w<=0 || Math.abs(VP[2]*x+VP[6]*h+VP[10]*z+VP[14])>w ||
          Math.abs(VP[0]*x+VP[4]*h+VP[8]*z+VP[12])>1.16*w ||
          Math.abs(VP[1]*x+VP[5]*h+VP[9]*z+VP[13])>1.16*w)return;
      const o=n*7;pts[o]=x;pts[o+1]=y;pts[o+2]=z;pts[o+3]=r;pts[o+4]=g;pts[o+5]=b;pts[o+6]=s;n++;
    };
    const near=(x,z,lim)=>{const d=Math.abs(x-eye[0])+Math.abs(z-eye[2]);return d<lim;};
    if(NIGHT>=.3&&eye[0]>3550&&eye[2]>4300){
      for(const [x,z,y,c] of rwLights)if(near(x,z,far)){const q=COL[c];put(x,y,z,q[0],q[1],q[2],c===4?1.4:1.0);}
      for(const [x,z,y] of taxiLights)if(near(x,z,far*.6))put(x,y,z,.25,.42,1,.8);
      for(const s of strobes){const ph=((t+s.phase)%s.period)/s.period;if(ph<.1&&near(s.x[0],s.x[1],far))put(s.x[0],s.y,s.x[1],1,1,1,3);}
      for(const pp of papis)for(let k=0;k<4;k++){const [x,z]=W(pp.x-pp.dz*k*9,pp.z+pp.dx*k*9),d=Math.hypot(x-eye[0],z-eye[2]);if(d>far||d<5)continue;
        const ang=Math.atan2(eye[1]-Y0,d)*180/Math.PI,white=ang>2.5+k*.33;put(x,Y0+.6,z,1,white?1:.12,white?1:.08,1.6);}
      const bw=(t%2)<1;put(beacon[0],beacon[2],beacon[1],bw?1:.15,1,bw?1:.35,3.2);
    }
    for(const j of JET.list)if(j.mat){const d=Math.hypot(j.x-eye[0],j.z-eye[2]);if(d>7000)continue;
      const m=j.mat,P=(a,b,c)=>[m[12]+m[0]*a+m[4]*b+m[8]*c,m[13]+m[1]*a+m[5]*b+m[9]*c,m[14]+m[2]*a+m[6]*b+m[10]*c],k=NIGHT>=.3?1:.6;
      let q=P(-11.4,2.6,1.6);put(q[0],q[1],q[2],k,.08*k,.06*k,.9);q=P(11.4,2.6,1.6);put(q[0],q[1],q[2],.15*k,k,.3*k,.9);
      if((t*1.1+j.seed)%1<.12){q=P(0,4.3,2);put(q[0],q[1],q[2],1,.1,.06,1.4);}
      if(((t*.9+j.seed*3)%1.3)<.06){q=P(0,8.2,13.5);put(q[0],q[1],q[2],1,1,1,1.8);}
      if(j.lit){q=P(0,1.2,-10);put(q[0],q[1],q[2],1,.97,.9,NIGHT>=.3?4.5:2.5);}
    }
    return n;
  }
  function drawLights(gl,VP,eye){
    if(LIFT===null)LIFT=globalThis.GRTerrain?.lift?GRTerrain.lift(GX,GZ):0;
    const n=points(eye,VP);if(!n)return;
    if(!LP){const sh=(type,src)=>{const s_=gl.createShader(type);gl.shaderSource(s_,src);gl.compileShader(s_);return s_;};
      const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,LVS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,LFS));gl.linkProgram(pr);
      if(!gl.getProgramParameter(pr,gl.LINK_STATUS)){LP=false;return;}
      const vao=gl.createVertexArray(),buf=gl.createBuffer();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,pts.byteLength,gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,28,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,28,12);gl.bindVertexArray(null);
      LP={pr,vao,buf,uVP:gl.getUniformLocation(pr,'uVP'),uScale:gl.getUniformLocation(pr,'uScale'),uLift:gl.getUniformLocation(pr,'uLift'),uK:gl.getUniformLocation(pr,'uK')};}
    if(!LP)return;
    gl.useProgram(LP.pr);gl.uniformMatrix4fv(LP.uVP,false,VP);gl.uniform1f(LP.uScale,(window.__picture?.rows||gl.drawingBufferHeight)*.9);gl.uniform1f(LP.uLift,LIFT);gl.uniform1f(LP.uK,1);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);
    gl.bindVertexArray(LP.vao);gl.bindBuffer(gl.ARRAY_BUFFER,LP.buf);gl.bufferSubData(gl.ARRAY_BUFFER,0,pts,0,n*7);gl.drawArrays(gl.POINTS,0,n);gl.bindVertexArray(null);
    gl.depthMask(true);gl.disable(gl.BLEND);
  }

  // ======== the Grand Air jet: arrivals to 26L and departures from 26L, taxiing to and from the gates ========
  const JET={list:[],mesh:null,loading:false,gpu:null,clip:null,next:25,arrive:true,audio:null,gates:new Set()};
  const RW=plan.runways['08R/26L'],UX=RW.ux,UZ=RW.uz,NX=-UZ,NZ=UX;            // N: toward the south side; north is -N
  const along=(d)=>[RW.a[0]+UX*d,RW.a[1]+UZ*d];
  const head=(dx,dz)=>Math.atan2(dx,-dz);
  function smooth(path,step=2){   // corners rounded (Chaikin, three passes), then points every `step` metres
    let P=[];   // keep corners tight: points 12 m either side of each corner, so the rounding stays on the pavement
    path.forEach((p,i)=>{if(i>0&&i<path.length-1){const a=path[i-1],c=path[i+1],la=Math.hypot(p[0]-a[0],p[1]-a[1]),lc=Math.hypot(c[0]-p[0],c[1]-p[1]),ra=Math.min(12,la/2)/la,rc=Math.min(12,lc/2)/lc;
      P.push([p[0]+(a[0]-p[0])*ra,p[1]+(a[1]-p[1])*ra],[p[0],p[1]],[p[0]+(c[0]-p[0])*rc,p[1]+(c[1]-p[1])*rc]);}else P.push([p[0],p[1]]);});
    for(let k=0;k<3;k++){const Q=[P[0]];for(let i=0;i+1<P.length;i++){const [a,b]=[P[i],P[i+1]];Q.push([a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25],[a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75]);}Q.push(P[P.length-1]);P=Q;}
    const out=[P[0]];let carry=0;
    for(let i=0;i+1<P.length;i++){const [a,b]=[P[i],P[i+1]],L=Math.hypot(b[0]-a[0],b[1]-a[1]);let s=step-carry;while(s<L){out.push([a[0]+(b[0]-a[0])*s/L,a[1]+(b[1]-a[1])*s/L]);s+=step;}carry=L-(s-step);}
    out.push(P[P.length-1]);return out;
  }
  const lane=g=>g.concourse==='A'?(g.side<0?-500:-350):(g.side<0?-350:-200);
  function arrivalTaxi(gate){
    const exit=along(1800),par=[exit[0]-NX*183,exit[1]-NZ*183];
    const parX=x=>{const a=along(0),b=along(RW.length);const t=(x-a[0])/(b[0]-a[0]);return [x,a[1]+(b[1]-a[1])*t-NZ*183];};
    const lz=lane(gate);
    return [along(RW.length-628),exit,par,parX(-450),[-450,-60],[-480,-120],[-480,lz],[gate.x,lz],[gate.x,gate.z+gate.side*20]];
  }
  function departTaxi(gate){
    const parX=x=>{const a=along(0),b=along(RW.length);const t=(x-a[0])/(b[0]-a[0]);return [x,a[1]+(b[1]-a[1])*t-NZ*183];};
    const lz=lane(gate),end=along(RW.length),stub=[end[0]-NX*183,end[1]-NZ*183];
    return [[gate.x,lz+(gate.side<0?-14:14)*0],[-480,lz],[-480,-120],[-700,-60],parX(-700),stub,[end[0]-NX*40,end[1]-NZ*40],[end[0]-UX*30,end[1]-UZ*30]];
  }
  function matrix(x,y,z,h,p,r){
    const ch=Math.cos(h),sh=Math.sin(h),cp=Math.cos(p),sp=Math.sin(p);
    const f=[sh*cp,sp,-ch*cp],rt=[ch,0,sh];
    const up=[rt[1]*f[2]-rt[2]*f[1],rt[2]*f[0]-rt[0]*f[2],rt[0]*f[1]-rt[1]*f[0]];
    const cr=Math.cos(r),sr=Math.sin(r),R=[rt[0]*cr-up[0]*sr,rt[1]*cr-up[1]*sr,rt[2]*cr-up[2]*sr],U=[up[0]*cr+rt[0]*sr,up[1]*cr+rt[1]*sr,up[2]*cr+rt[2]*sr];
    return new Float32Array([R[0],R[1],R[2],0,U[0],U[1],U[2],0,-f[0],-f[1],-f[2],0,x,y,z,1]);
  }
  function load(){
    if(JET.loading)return;JET.loading=true;
    fetch('airport-jet.json').then(r=>r.json()).then(d=>{
      const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
      const raw=new Int16Array(b64(d.mesh.p).buffer),col=b64(d.mesh.c),n=d.mesh.tris;
      const P=new Float32Array(n*9),N=new Float32Array(n*9),Cc=new Uint8Array(n*9);
      for(let i=0;i<n*9;i++)P[i]=raw[i]/100;
      for(let t=0;t<n;t++){const o=t*9,ax=P[o+3]-P[o],ay=P[o+4]-P[o+1],az=P[o+5]-P[o+2],bx=P[o+6]-P[o],by=P[o+7]-P[o+1],bz=P[o+8]-P[o+2];
        let nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;const l=Math.hypot(nx,ny,nz)||1;nx/=l;ny/=l;nz/=l;
        for(let k=0;k<3;k++){N[o+k*3]=nx;N[o+k*3+1]=ny;N[o+k*3+2]=nz;Cc[o+k*3]=col[t*3];Cc[o+k*3+1]=col[t*3+1];Cc[o+k*3+2]=col[t*3+2];}}
      JET.mesh={P,N,C:Cc,count:n*3};JET.clip=d.clip;
      // parked jets at five gates
      for(const i of [0,3,5,8,12]){const g=gates[i%gates.length];JET.gates.add(g.name);JET.list.push(parkedAt(g));}
    }).catch(()=>{JET.loading=false;});
  }
  function parkedAt(g){const [x,z]=W(g.x,g.z+g.side*20),h=head(0,-g.side);return {mode:'park',gate:g.name,x,z,y:Y0,h,p:0,r:0,seed:Math.random(),mat:matrix(x,Y0,z,h,0,0)};}
  function follow(j,path,speed){j.path=smooth(path);j.i=0;j.s=0;j.v=j.v||speed;j.vmax=speed;}
  function stepPath(j,dt){
    const P=j.path;if(!P||j.i>=P.length-1)return true;
    const remain=(P.length-1-j.i)*2;j.v+=Math.sign(Math.min(j.vmax,Math.sqrt(2*.8*remain)+.5)-j.v)*Math.min(1.5*dt,Math.abs(Math.min(j.vmax,Math.sqrt(2*.8*remain)+.5)-j.v));
    j.s+=j.v*dt;while(j.s>=2&&j.i<P.length-1){j.s-=2;j.i++;}
    const a=P[Math.min(j.i,P.length-1)],b=P[Math.min(j.i+1,P.length-1)],f=Math.min(1,j.s/2);
    const lx=a[0]+(b[0]-a[0])*f,lz=a[1]+(b[1]-a[1])*f,[x,z]=W(lx,lz);
    const c=P[Math.min(j.i+3,P.length-1)],dh=head(c[0]-a[0],c[1]-a[1]);
    if(Math.hypot(c[0]-a[0],c[1]-a[1])>.5){let d=dh-j.h;d=Math.atan2(Math.sin(d),Math.cos(d));j.h+=d*Math.min(1,dt*2.2);}
    j.x=x;j.z=z;j.y=Y0;return j.i>=P.length-1;
  }
  function startArrival(){
    const free=gates.filter(g=>!JET.gates.has(g.name));if(!free.length)return false;
    const g=free[Math.floor(Math.random()*free.length)];JET.gates.add(g.name);
    JET.list.push({mode:'approach',gate:g.name,g,t:0,seed:Math.random(),lit:true,x:0,y:0,z:0,h:0,p:0,r:0});return true;
  }
  function startDeparture(){
    const parked=JET.list.filter(j=>j.mode==='park');if(!parked.length)return false;
    const j=parked[Math.floor(Math.random()*parked.length)],g=gates.find(q=>q.name===j.gate);
    j.mode='push';j.g=g;j.t=0;j.v=0;return true;
  }
  const T26=RW.b,D26=[-UX,-UZ],RT26=[-D26[1],D26[0]];   // landing on 26L: westbound; right of travel
  function clipAt(t){const C=JET.clip,i=Math.min(C.length-2,Math.floor(t*10)),f=t*10-i,a=C[i],b=C[i+1];return a.map((v,k)=>v+(b[k]-v)*f);}
  function step(dt){
    const eye=eyeNow,near=Math.hypot(eye[0]-(GX-200),eye[2]-GZ)<5200;
    if(!near&&!JET.list.some(j=>j.mode!=='park'))return;
    if(!JET.mesh){load();return;}
    JET.next-=dt;
    if(JET.next<=0&&JET.list.filter(j=>j.mode!=='park').length<2){JET.next=110+Math.random()*90;(JET.arrive?startArrival():startDeparture())||(JET.arrive?startDeparture():startArrival());JET.arrive=!JET.arrive;}
    for(const j of JET.list){
      if(j.mode==='approach'){   // straight in on a 3-degree path, from 6 km out
        j.t+=dt;const D=6000-j.t*64;
        if(D<=460){j.mode='clip';j.t=0;sound('arrival',j);}
        else{const y=Y0+24.7+(D-460)*.0524,[x,z]=W(T26[0]-D26[0]*D,T26[1]-D26[1]*D);Object.assign(j,{x,y,z,h:head(D26[0],D26[1]),p:.05,r:0});}
      }
      if(j.mode==='clip'){
        j.t+=dt;const c=clipAt(Math.min(j.t,31)),[lx,lz]=[T26[0]+D26[0]*(-c[3])+RT26[0]*c[1],T26[1]+D26[1]*(-c[3])+RT26[1]*c[1]],[x,z]=W(lx,lz);
        Object.assign(j,{x,z,y:Y0+Math.max(0,c[2]),h:head(D26[0],D26[1])+c[4],p:c[5],r:c[6]});if(j.t>8)j.lit=j.t<26;
        if(j.t>=31){j.mode='taxi-in';j.v=6;follow(j,arrivalTaxi(j.g),9);}
      }
      if(j.mode==='taxi-in'){if(stepPath(j,dt)){j.mode='park';j.gate=j.g.name;j.p=j.r=0;}}
      if(j.mode==='push'){   // push back 40 m, then taxi out
        j.t+=dt;const g=j.g,[x0,z0]=[g.x,g.z+g.side*20],d=Math.min(40,j.t*1.6),[x,z]=W(x0,z0+g.side*d);Object.assign(j,{x,z});
        if(d>=40){JET.gates.delete(g.name);j.mode='taxi-out';j.v=2;follow(j,departTaxi(g),9);}
      }
      if(j.mode==='taxi-out'){if(stepPath(j,dt)){j.mode='roll';j.t=0;j.v=0;j.d=0;j.lit=true;sound('takeoff',j);}}
      if(j.mode==='roll'){   // take-off run westbound on 26L, rotate at 70 m/s, climb out over the city
        j.t+=dt;j.v=Math.min(88,j.v+2.3*dt);j.d+=j.v*dt;const [lx,lz]=[T26[0]+D26[0]*(j.d+30),T26[1]+D26[1]*(j.d+30)],[x,z]=W(lx,lz);
        const air=Math.max(0,j.d-1060);j.p+=((air>0?.16:0)-j.p)*Math.min(1,dt*.9);const y=Y0+air*Math.tan(Math.max(0,j.p)*.75);
        Object.assign(j,{x,z,y,h:head(D26[0],D26[1]),r:0});if(j.d>9000)j.mode='gone';
      }
      if(j.mode!=='gone')j.mat=matrix(j.x,j.y,j.z,j.h,j.p,j.r);
      if(j.audio)j.audio(eye,j,dt);
    }
    JET.list=JET.list.filter(j=>j.mode!=='gone');
  }
  // sound: the model's recorded arrival (approach, touchdown, reversers, rollout) placed at the jet; a synthesised
  // turbofan for the take-off run; both fade with distance through the game's own sound output
  let arrivalBuffer=null,arrivalLoad=null;
  function sound(kind,j){
    const S=globalThis.GRState?.sound,out=S?.world||S?.master;if(!S||!S.on||!S.ctx||!out)return;const ctx=S.ctx;
    const gain=ctx.createGain();gain.gain.value=0;gain.connect(out);
    // Each step asks for a level and for silence a moment later, so a jet goes quiet when the street stops stepping
    // (the map, a building's rooms) instead of holding its last level.
    const level=v=>{const t=ctx.currentTime;gain.gain.cancelScheduledValues(t);gain.gain.setTargetAtTime(v,t,.05);gain.gain.setTargetAtTime(0,t+.4,.15);};
    const place=(eye,j)=>{const d=Math.hypot(j.x-eye[0],j.y-eye[1],j.z-eye[2]);return Math.min(1,1/(1+Math.pow(d/180,1.5)));};
    if(kind==='arrival'){
      const play=b=>{const src=ctx.createBufferSource();src.buffer=b;src.connect(gain);src.start(0,0,31);j.stop=()=>{try{src.stop();}catch(e){}};};
      if(arrivalBuffer)play(arrivalBuffer);else{arrivalLoad=arrivalLoad||fetch('airport-jet-arrival.m4a').then(r=>r.arrayBuffer()).then(a=>ctx.decodeAudioData(a)).then(b=>arrivalBuffer=b).catch(()=>null);arrivalLoad.then(b=>b&&play(b));}
      let age=0;j.audio=(eye,j,dt)=>{age+=dt;level(place(eye,j)*.9*(age<31?1:Math.max(0,1-(age-31)/2)));if(age>34){gain.disconnect();j.audio=null;}};
    }else{
      const n=ctx.createBufferSource(),len=ctx.sampleRate*2,buf=ctx.createBuffer(1,len,ctx.sampleRate),ch=buf.getChannelData(0);
      for(let i=0,b=0;i<len;i++){b=b*.97+(Math.random()*2-1)*.03;ch[i]=b*6;}n.buffer=buf;n.loop=true;
      const lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=900;const whine=ctx.createOscillator();whine.frequency.value=2900;const wg=ctx.createGain();wg.gain.value=.02;
      n.connect(lp);lp.connect(gain);whine.connect(wg);wg.connect(gain);n.start();whine.start();
      let age=0;j.audio=(eye,j,dt)=>{age+=dt;const thrust=Math.min(1,age/4);level(place(eye,j)*.8*thrust*(j.mode==='gone'||age>70?0:1));lp.frequency.value=600+thrust*900;whine.frequency.value=2600+thrust*900;
        if(age>70||j.mode==='gone'){try{n.stop();whine.stop();}catch(e){}gain.disconnect();j.audio=null;}};
    }
  }
  // draw: the weapon pass's vertex-colour program (positions, normals, colours) with a matrix per jet
  function drawJets(gl,uModel,eye,VP){

    if(!JET.mesh||!JET.list.length)return 0;
    if(!JET.gpu){const vao=gl.createVertexArray();gl.bindVertexArray(vao);
      const buf=(data,loc,type,norm)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,type,norm,0,0);};
      buf(JET.mesh.P,0,gl.FLOAT,false);buf(JET.mesh.N,1,gl.FLOAT,false);buf(JET.mesh.C,2,gl.UNSIGNED_BYTE,true);gl.bindVertexArray(null);JET.gpu=vao;}
    gl.bindVertexArray(JET.gpu);let n=0;
    for(const j of JET.list){if(!j.mat)continue;const d=Math.hypot(j.x-eye[0],j.z-eye[2]);if(d>(j.mode==='park'?1600:7000))continue;
      gl.uniformMatrix4fv(uModel,false,j.mat);gl.drawArrays(gl.TRIANGLES,0,JET.mesh.count);n++;}
    gl.bindVertexArray(null);return n;
  }
  return {plan,items,palette,lights,glows,drawLights,step,drawJets,jets:JET,arrive:startArrival,depart:startDeparture,xz:(p,x,z)=>[x,z]};
})();

// John Ball Zoo as it stood in 2009 (v16.59). Baked with the district exteriors as pack Zoo: the entrance and its gate
// arch, admissions, the paths, benches and lamps, the perimeter fence, Living Shores Aquarium, the gift shop and cafe,
// Treasures of the Tropics, Stingray Lagoon, the waterfowl ponds, bald eagles, the Australian walk-through and budgies,
// the cougars and snow leopards on their ledges, the North American hilltop (bear and sheep grottos, wolverine, otters),
// the South American boardwalk between Monkey Island and the pampas, maned wolves, the tiger and tapir grottos, and Africa
// at the far end (Mokomboso Valley chimpanzees, the Lions of Lake Manyara hillside with its huts, platform and concrete
// tree, the veldt and the warthogs), and the Children's Zoo. Layout: scripts/zoo/plan.py (from Ariel's OpenStreetMap
// files and 2008-09 accounts; notes in content/zoo/RESEARCH.md). The animals come with the next version.
window.GRZoo=(()=>{
  'use strict';
  const data=GRData.get('wyoming-district');
  const items=data.items,lights=items.flatMap(it=>it.lights);
  // ---- palette: [r,g,b,texture,lit]; textured slots take the city material's surface class at that number ----
  const palette={
    4:[.60,.58,.53,'walk'],3:[.70,.69,.65,'walk'],7:[.68,.67,.63,'concrete'],6:[.60,.55,.47,'concrete'],24:[.88,.84,.74,'concrete'],
    42:[.46,.37,.27,'concrete'],35:[.38,.50,.27,'lawn'],38:[.22,.34,.36,'river'],39:[.14,.27,.30,'river'],9:[.84,.79,.66,'stucco'],
    13:[.80,.76,.64,'clapboard'],10:[.56,.30,.22,'brick'],43:[.32,.46,.40,'concrete'],19:[.36,.27,.22,'shingles'],34:[.30,.40,.44,'street_glass'],
    0:[.50,.40,.30],1:[.58,.46,.33],2:[.36,.38,.38],5:[.24,.25,.25],11:[.20,.21,.20],12:[.55,.42,.29],14:[.33,.24,.17],
    15:[.24,.38,.17],16:[.16,.28,.14],17:[.33,.25,.18],18:[.16,.27,.20],20:[.93,.90,.78],21:[.62,.52,.36],22:[.78,.70,.52],
    23:[.36,.26,.17],25:[.92,.91,.87],26:[.70,.12,.10],27:[.90,.72,.16],28:[1,.93,.74,null,16],29:[.40,.30,.20],30:[.62,.52,.30],
    31:[.60,.62,.34],32:[.22,.34,.18],33:[.86,.92,.95],36:[.16,.30,.58],37:[.92,.92,.88],40:[.78,.66,.38],41:[.80,.76,.46],44:[.44,.40,.35]
  };
  const xz=(h,x,z)=>[h.x+x,h.z+z];
  // ======== meshes (the bake builds these; the shipped bundle leaves them out) ========
  // Night: the path lamps and the aquarium's entrance light (the city's shared glow list).
  function glows(eye,night,glow){
    if(night<.3||Math.hypot(eye[0]+2860,eye[2]-940)>1400)return;
    for(const [x,y,z,size,r,g,b,k] of lights){if(Math.hypot(x-eye[0],z-eye[2])>500)continue;glow(x,y,z,size,r,g,b,k*night);}
  }
  const exhibits=data.exhibits,anchors=data.anchors,paths=data.paths,habitats=data.habitats;
  return {data,items,palette,xz,lights,glows,exhibits,anchors,paths,habitats,boundary:data.boundary};
})();

// River Mouth Terminal and the lake (v16.61): the first stretch of the fictional Great Lakes shore from Ariel's island
// brief. Baked with the district exteriors as pack Harbor: the lake (drawn level, out to the fog), the quay's light
// masts and ladders, two portal cranes, the moored lake freighter, salt and aggregate piles with their conveyor, cement
// silos, the container and timber yard, the warehouses along Harbor Drive that hide the water until the bend, the
// harbor office, the signs, and the red pier light on its breakwater at the river mouth. Layout: scripts/harbor/plan.py.
// The ground and roads are city tiles (scripts/harbor/bake.py); the quay wall and bollards are the play-area edge's
// shore style (scripts/core_edges_page.js).
window.GRHarbor=(()=>{
  'use strict';
  const data=GRData.get('harbor-shore');
  const items=data.items,lights=items.flatMap(it=>it.lights);
  // ---- palette: [r,g,b,texture,lit]; textured slots take the city material's surface class at that number ----
  const palette={
    7:[.70,.69,.65,'concrete'],34:[.30,.40,.46,'street_glass'],38:[.15,.29,.36],39:[.12,.24,.30],21:[.62,.36,.26,'warehouse_bays'],
    20:[.40,.40,.41,'membrane'],1:[.62,.64,.64],2:[.22,.23,.24],5:[.48,.26,.16],11:[.74,.12,.10],12:[.92,.91,.88],14:[.08,.08,.09],
    15:[.92,.74,.12],16:[.90,.46,.10],17:[.14,.30,.58],18:[.08,.38,.22],19:[.44,.10,.09],22:[.36,.30,.26],23:[.10,.30,.20],24:[.95,.95,.92],
    25:[.90,.90,.88],26:[.56,.54,.50],27:[.12,.12,.12],28:[1,.93,.74,null,16],29:[.72,.66,.50],30:[.9,.15,.1,null,16],
    32:[.68,.18,.14],33:[.16,.36,.56],35:[.30,.46,.24],36:[.82,.62,.18],37:[.58,.44,.28],40:[.82,.80,.76],41:[.9,.85,.6,null,16],42:[.50,.52,.52]
  };
  const xz=(h,x,z)=>[h.x+x,h.z+z];
  // ======== meshes (the bake builds these; the shipped bundle leaves them out) ========
  // Night: the masts, the cranes' warning lights, the freighter's lights and the pier light.
  function glows(eye,night,glow){
    if(night<.3||Math.hypot(eye[0]+2150,eye[2]-2600)>3200)return;
    const t=performance.now()/1000;
    for(const [x,y,z,size,r,g,b,k] of lights){const d=Math.hypot(x-eye[0],z-eye[2]);if(d>(size>=6?2600:900))continue;
      const red=r>.9&&g<.3,blink=red&&size>=6?((t%4)<1.2?1:.15):1;glow(x,y,z,size,r,g,b,k*night*blink);}
  }
  const water=data.water,shore=data.shore,roads=data.roads;
  return {data,items,palette,xz,lights,glows,water,shore,roads};
})();

// South Division Ave (v16.62): the commercial strip from Burton St to 28th St, Wyoming part 1 of Ariel's list.
// Baked with the district exteriors as pack Division: one- and two-storey storefront rows with awnings and sign bands,
// brick blocks with flats upstairs, auto and tire shops, used car lots with pennant strings, a no-name gas station,
// striped lots and pole signs, all fictional. The houses and yard clutter inside the new lots are retired at the bake
// (retire, matched exactly like the other districts). Layout: scripts/division/plan.py; cars and the map:
// scripts/division/bake.py.
window.GRDivision=(()=>{
  'use strict';
  const data=GRData.get('places-division');
  const items=data.items,lights=items.flatMap(it=>it.lights),retire=data.retire||[];
  // ---- palette: [r,g,b,texture,lit]; textured slots take the city material's surface class at that number ----
  const palette={
    10:[.78,.46,.34,'brick'],11:[.60,.40,.32,'brick'],9:[.88,.84,.74,'stucco'],12:[.84,.70,.48,'stucco'],7:[.72,.71,.67,'concrete'],
    13:[.86,.84,.78,'clapboard'],20:[.46,.46,.46,'membrane'],34:[.30,.38,.44,'street_glass'],25:[1,1,1,'shopfront'],
    28:[.20,.20,.21],29:[.62,.62,.60],31:[.12,.13,.13],30:[.66,.68,.68,'concrete'],2:[.92,.92,.90,'asphalt'],3:[1,1,1,'walk'],
    40:[.92,.92,.88],41:[.95,.78,.12],14:[.06,.06,.07],15:[1,.93,.74,null,16],16:[.78,.12,.10],17:[.10,.42,.22],18:[.12,.24,.56],
    19:[.92,.48,.10],21:[.94,.90,.78],22:[.44,.16,.50],23:[.80,.14,.12],24:[.97,.96,.92],26:[.16,.16,.17],27:[.09,.09,.09],
    32:[.70,.14,.12],33:[.12,.40,.20],35:[.14,.28,.56],36:[.90,.70,.14],37:[.84,.84,.80],42:[.54,.55,.55],43:[.26,.20,.16],
    44:[.08,.48,.50],45:[.88,.42,.60],46:[.95,.30,.55,null,16]
  };
  const xz=(h,x,z)=>[h.x+x,h.z+z];
  // ======== meshes (the bake builds these; the shipped bundle leaves them out) ========
  // Night: the sign-band lamps over every shop, the pole signs and the gas canopy.
  function glows(eye,night,glow){
    if(night<.3||Math.abs(eye[0]-720)>1400||eye[2]<3900||eye[2]>6700)return;
    for(const [x,y,z,size,r,g,b,k] of lights){if(Math.hypot(x-eye[0],z-eye[2])>700)continue;glow(x,y,z,size,r,g,b,k*night);}
  }
  return {data,items,palette,xz,lights,glows,retire};
})();

// West Wyoming (v16.63), Wyoming part 2 of Ariel's list. Baked with the district exteriors as pack Wyoming: Lee High
// School and its athletic field, Rogers High School and its stadium, the Wyoming Police Department headquarters,
// Pinery Park (diamonds, courts, lodge, playground, pines), Ray's house on Martindale Ave, and every OSM building too
// big to be a house (shops, flats, churches, works, a fictional plant). Layout: scripts/wyoming/models.py; streets,
// ground and houses: scripts/wyoming/plan.py and scripts/wyoming/bake.py.
window.GRWyoming=(()=>{
  'use strict';
  const data=GRData.get('places-wyoming');
  const items=data.items,lights=items.flatMap(it=>it.lights),retire=data.retire||[];
  // ---- palette: [r,g,b,texture,lit]; textured slots take the city material's surface class at that number ----
  const palette={
    10:[.78,.46,.34,'brick'],11:[.60,.40,.32,'brick'],9:[.88,.84,.74,'stucco'],12:[.86,.76,.56,'stucco'],7:[.72,.71,.67,'concrete'],
    13:[.86,.84,.78,'clapboard'],20:[.44,.44,.44,'membrane'],34:[.30,.38,.44,'street_glass'],25:[1,1,1,'shopfront'],21:[.92,.80,.70,'warehouse_bays'],
    6:[.86,.82,.72,'concrete'],19:[.42,.30,.24,'shingles'],30:[.62,.66,.68,'concrete'],2:[.92,.92,.90,'asphalt'],3:[1,1,1,'walk'],
    28:[.20,.20,.21],29:[.62,.62,.60],31:[.12,.13,.13],40:[.94,.94,.90],41:[.95,.78,.12],14:[.06,.06,.07],15:[1,.93,.74,null,16],
    16:[.78,.12,.10],17:[.16,.40,.20],18:[.12,.24,.56],23:[.12,.20,.40],24:[.97,.96,.92],26:[.16,.16,.17],35:[.30,.50,.24],36:[.86,.66,.16],
    42:[.54,.55,.55],43:[.94,.90,.78],44:[.28,.20,.16],46:[.66,.34,.22],47:[.10,.14,.32],49:[.75,.10,.12],50:[.95,.95,.95],51:[.12,.18,.45],
    52:[.42,.28,.18],53:[.82,.80,.62,'clapboard'],54:[.55,.57,.58],55:[.86,.66,.16],56:[.92,.48,.10],57:[.70,.72,.74],58:[.18,.46,.50],60:[.14,.30,.18],61:[1,.22,.72,null,16],62:[.62,.22,1,null,16],63:[.25,.62,1,null,16],
    4:[.27,.27,.29,'shingles'],8:[.33,.34,.35],5:[.40,.41,.42],32:[.40,.10,.13],33:[.12,.32,.72],37:[.82,.81,.77,'concrete']
  };
  const xz=(h,x,z)=>[h.x+x,h.z+z];
  // ======== meshes (the bake builds these; the shipped bundle leaves them out) ========
  // Night: the stadium and field lights, the shop signs, the police station, the lodge, the porch lights and the neon at Volt.
  function glows(eye,night,glow){
    if(night<.3)return;
    for(const [x,y,z,size,r,g,b,k] of lights){if(Math.hypot(x-eye[0],z-eye[2])>(size>=4?1800:700))continue;glow(x,y,z,size,r,g,b,k*night);}
  }
  return {data,items,palette,xz,lights,glows,retire};
})();

// 28th Street corridor (v16.70): 28th St from Burlingame Ave to Kalamazoo Ave as it stood in 2009, baked with the
// district exteriors as pack Corridor28. The two Wyoming malls, the multiplex that closed in November 2008, the motels by
// US-131, the grocery and bakery at Division, strip plazas with pylon signs, fast-food pads with drive-throughs, car
// dealers, tire shops, banks, gas stations, car washes, the 1962 supercenter's arched roof by Kalamazoo, and along the
// whole street the sidewalks, cobra-head lights, utility poles and bus stops. Every business name is invented.
// The city's own boxes and trees inside the new lots are folded away by scripts/corridor28/bake.py; the neighbourhood
// instances there are retired at the world bake (retire). Layout: scripts/corridor28/plan.py.
window.GRCorridor28=(()=>{
  'use strict';
  const data=GRData.get('places-28th-street');
  const items=data.items,lights=items.flatMap(it=>it.lights),retire=data.retire||[];
  // v16.73: the street's own lamps decide where its glows are drawn (Chicago Dr's copy of the 28th St box drew none)
  const bounds=lights.reduce((b,[x,,z])=>[Math.min(b[0],x-700),Math.min(b[1],z-700),Math.max(b[2],x+700),Math.max(b[3],z+700)],[Infinity,Infinity,-Infinity,-Infinity]);
  // ---- palette: [r,g,b,texture,lit]; textured slots take the city material's surface class at that number ----
  const palette={
    10:[.78,.46,.34,'brick'],11:[.58,.38,.30,'brick'],9:[.88,.84,.74,'stucco'],12:[.84,.70,.48,'stucco'],7:[.72,.71,.67,'concrete'],
    13:[.86,.84,.78,'clapboard'],20:[.46,.46,.46,'membrane'],34:[.30,.38,.44,'street_glass'],25:[1,1,1,'shopfront'],
    28:[.20,.20,.21],29:[.62,.62,.60],31:[.12,.13,.13],30:[.66,.68,.68,'concrete'],2:[.92,.92,.90,'asphalt'],3:[1,1,1,'walk'],
    40:[.92,.92,.88],41:[.95,.78,.12],14:[.06,.06,.07],15:[1,.93,.74,null,16],16:[.78,.12,.10],17:[.10,.42,.22],18:[.12,.24,.56],
    19:[.92,.48,.10],21:[.94,.90,.78],22:[.44,.16,.50],23:[.80,.14,.12],24:[.97,.96,.92],26:[.16,.16,.17],27:[.09,.09,.09],
    32:[.70,.14,.12],33:[.12,.40,.20],35:[.14,.28,.56],36:[.90,.70,.14],37:[.84,.84,.80],42:[.54,.55,.55],43:[.26,.20,.16],
    44:[.08,.48,.50],45:[.88,.42,.60],46:[.95,.30,.55,null,16],
    47:[.46,.32,.24,'shingles'],49:[.86,.80,.68,'stucco'],50:[.52,.62,.68,'curtainwall'],
    51:[1,.97,.90,null,16],52:[1,.20,.16,null,16],53:[.30,.56,1,null,16],54:[.30,.95,.45,null,16],55:[1,.86,.25,null,16],
    56:[.36,.27,.19],57:[.10,.14,.34],58:[.80,.70,.54,'stucco'],60:[.10,.30,.20],61:[.80,.79,.75,'concrete'],62:[.46,.12,.14],
    63:[.72,.74,.75],6:[.50,.52,.53]
  };
  const xz=(h,x,z)=>[h.x+x,h.z+z];
  // ======== meshes (the bake builds these; the shipped bundle leaves them out) ========
  // Night: street lights, the sign-band and channel-letter lamps, pole signs, pylons, lot lights and canopies.
  function glows(eye,night,glow){
    if(night<.3||eye[0]<bounds[0]||eye[0]>bounds[2]||eye[2]<bounds[1]||eye[2]>bounds[3])return;
    for(const [x,y,z,size,r,g,b,k] of lights){if(Math.abs(x-eye[0])>650||Math.abs(z-eye[2])>650)continue;glow(x,y,z,size,r,g,b,k*night);}
  }
  return {data,items,palette,xz,lights,glows,retire};
})();

// Chicago Drive SW (v16.72): the old M-21 / Business I-196 through Wyoming's Godfrey-Lee side, from the west edge of the
// map to the city line, as it stood in 2009, baked with the district exteriors as pack ChicagoDr. Brick and block works
// with docks, fenced yards and sawtooth roofs, a truck service by the tracks, auto shops, used car lots, corner taverns,
// a gas station, one-storey shop rows and the odd lunch counter; sidewalks, cobra-head lights, poles and bus stops.
// Every business name is invented. Built by the same tools as 28th St (scripts/corridor28/plan.py chicago), so the
// palette and the mesh code are the same as 28th St's module. The OSM buildings in the frontage are left out by the Wyoming
// plan (content/chicago/zones.json); the neighbourhood instances there are retired at the world bake (retire).
window.GRChicagoDr=(()=>{
  'use strict';
  const data=GRData.get('places-cedar-works');
  const items=data.items,lights=items.flatMap(it=>it.lights),retire=data.retire||[];
  // v16.73: the street's own lamps decide where its glows are drawn (Chicago Dr's copy of the 28th St box drew none)
  const bounds=lights.reduce((b,[x,,z])=>[Math.min(b[0],x-700),Math.min(b[1],z-700),Math.max(b[2],x+700),Math.max(b[3],z+700)],[Infinity,Infinity,-Infinity,-Infinity]);
  // ---- palette: [r,g,b,texture,lit]; textured slots take the city material's surface class at that number ----
  const palette={
    10:[.78,.46,.34,'brick'],11:[.58,.38,.30,'brick'],9:[.88,.84,.74,'stucco'],12:[.84,.70,.48,'stucco'],7:[.72,.71,.67,'concrete'],
    13:[.86,.84,.78,'clapboard'],20:[.46,.46,.46,'membrane'],34:[.30,.38,.44,'street_glass'],25:[1,1,1,'shopfront'],
    28:[.20,.20,.21],29:[.62,.62,.60],31:[.12,.13,.13],30:[.66,.68,.68,'concrete'],2:[.92,.92,.90,'asphalt'],3:[1,1,1,'walk'],
    40:[.92,.92,.88],41:[.95,.78,.12],14:[.06,.06,.07],15:[1,.93,.74,null,16],16:[.78,.12,.10],17:[.10,.42,.22],18:[.12,.24,.56],
    19:[.92,.48,.10],21:[.94,.90,.78],22:[.44,.16,.50],23:[.80,.14,.12],24:[.97,.96,.92],26:[.16,.16,.17],27:[.09,.09,.09],
    32:[.70,.14,.12],33:[.12,.40,.20],35:[.14,.28,.56],36:[.90,.70,.14],37:[.84,.84,.80],42:[.54,.55,.55],43:[.26,.20,.16],
    44:[.08,.48,.50],45:[.88,.42,.60],46:[.95,.30,.55,null,16],
    47:[.46,.32,.24,'shingles'],49:[.86,.80,.68,'stucco'],50:[.52,.62,.68,'curtainwall'],
    51:[1,.97,.90,null,16],52:[1,.20,.16,null,16],53:[.30,.56,1,null,16],54:[.30,.95,.45,null,16],55:[1,.86,.25,null,16],
    56:[.36,.27,.19],57:[.10,.14,.34],58:[.80,.70,.54,'stucco'],60:[.10,.30,.20],61:[.80,.79,.75,'concrete'],62:[.46,.12,.14],
    63:[.72,.74,.75],6:[.50,.52,.53]
  };
  const xz=(h,x,z)=>[h.x+x,h.z+z];
  // ======== meshes (the bake builds these; the shipped bundle leaves them out) ========
  // Night: street lights, the sign-band and channel-letter lamps, pole signs, pylons, lot lights and canopies.
  function glows(eye,night,glow){
    if(night<.3||eye[0]<bounds[0]||eye[0]>bounds[2]||eye[2]<bounds[1]||eye[2]>bounds[3])return;
    for(const [x,y,z,size,r,g,b,k] of lights){if(Math.abs(x-eye[0])>650||Math.abs(z-eye[2])>650)continue;glow(x,y,z,size,r,g,b,k*night);}
  }
  return {data,items,palette,xz,lights,glows,retire};
})();

// Burlingame Avenue SW (v16.74): Wyoming's west edge street from south of Chicago Dr to the south edge, as it stood in
// 2009, baked with the district exteriors as pack Burlingame. The axle plant's fenced front with its gates, guard houses,
// monument sign and flagpoles; shops, lots and a gas station by 28th St; sidewalks, cobra-head lights, poles and bus stops
// the whole length. Every business name is invented. Built by the 28th St tools turned a quarter
// (scripts/corridor28/plan.py burlingame), so the palette and the mesh code are the same as 28th St's module.
window.GRBurlingame=(()=>{
  'use strict';
  const data=GRData.get('places-burlingame');
  const items=data.items,lights=items.flatMap(it=>it.lights),retire=data.retire||[];
  // v16.73: the street's own lamps decide where its glows are drawn (Chicago Dr's copy of the 28th St box drew none)
  const bounds=lights.reduce((b,[x,,z])=>[Math.min(b[0],x-700),Math.min(b[1],z-700),Math.max(b[2],x+700),Math.max(b[3],z+700)],[Infinity,Infinity,-Infinity,-Infinity]);
  // ---- palette: [r,g,b,texture,lit]; textured slots take the city material's surface class at that number ----
  const palette={
    10:[.78,.46,.34,'brick'],11:[.58,.38,.30,'brick'],9:[.88,.84,.74,'stucco'],12:[.84,.70,.48,'stucco'],7:[.72,.71,.67,'concrete'],
    13:[.86,.84,.78,'clapboard'],20:[.46,.46,.46,'membrane'],34:[.30,.38,.44,'street_glass'],25:[1,1,1,'shopfront'],
    28:[.20,.20,.21],29:[.62,.62,.60],31:[.12,.13,.13],30:[.66,.68,.68,'concrete'],2:[.92,.92,.90,'asphalt'],3:[1,1,1,'walk'],
    40:[.92,.92,.88],41:[.95,.78,.12],14:[.06,.06,.07],15:[1,.93,.74,null,16],16:[.78,.12,.10],17:[.10,.42,.22],18:[.12,.24,.56],
    19:[.92,.48,.10],21:[.94,.90,.78],22:[.44,.16,.50],23:[.80,.14,.12],24:[.97,.96,.92],26:[.16,.16,.17],27:[.09,.09,.09],
    32:[.70,.14,.12],33:[.12,.40,.20],35:[.14,.28,.56],36:[.90,.70,.14],37:[.84,.84,.80],42:[.54,.55,.55],43:[.26,.20,.16],
    44:[.08,.48,.50],45:[.88,.42,.60],46:[.95,.30,.55,null,16],
    47:[.46,.32,.24,'shingles'],49:[.86,.80,.68,'stucco'],50:[.52,.62,.68,'curtainwall'],
    51:[1,.97,.90,null,16],52:[1,.20,.16,null,16],53:[.30,.56,1,null,16],54:[.30,.95,.45,null,16],55:[1,.86,.25,null,16],
    56:[.36,.27,.19],57:[.10,.14,.34],58:[.80,.70,.54,'stucco'],60:[.10,.30,.20],61:[.80,.79,.75,'concrete'],62:[.46,.12,.14],
    63:[.72,.74,.75],6:[.50,.52,.53]
  };
  const xz=(h,x,z)=>[h.x+x,h.z+z];
  // ======== meshes (the bake builds these; the shipped bundle leaves them out) ========
  // Night: street lights, the sign-band and channel-letter lamps, pole signs, pylons, lot lights and canopies.
  function glows(eye,night,glow){
    if(night<.3||eye[0]<bounds[0]||eye[0]>bounds[2]||eye[2]<bounds[1]||eye[2]>bounds[3])return;
    for(const [x,y,z,size,r,g,b,k] of lights){if(Math.abs(x-eye[0])>650||Math.abs(z-eye[2])>650)continue;glow(x,y,z,size,r,g,b,k*night);}
  }
  return {data,items,palette,xz,lights,glows,retire};
})();

// The city's own streets from the owner's list (v16.75), baked as one pack (Streets): Clyde Park Ave SW from Burton St
// to the 28th St lots, Burton St SW from the seam with Wyoming east to Godfrey Ave, and Kalamazoo Ave SE by 28th St.
// Small plazas, pads, shop rows, brick blocks, banks, a gas station or two and the odd bar, with sidewalks, cobra-head
// lights, poles and bus stops. Every business name is invented. Built by the 28th St tools (scripts/corridor28/plan.py
// clyde | burton | kalamazoo); the city's own boxes in the new lots are folded by scripts/corridor28/bake.py.
window.GRStreets=(()=>{
  'use strict';
  const data=GRData.get('places-clyde-park');
  const items=data.items,lights=items.flatMap(it=>it.lights),retire=data.retire||[];
  // v16.73: the street's own lamps decide where its glows are drawn (Chicago Dr's copy of the 28th St box drew none)
  const bounds=lights.reduce((b,[x,,z])=>[Math.min(b[0],x-700),Math.min(b[1],z-700),Math.max(b[2],x+700),Math.max(b[3],z+700)],[Infinity,Infinity,-Infinity,-Infinity]);
  // ---- palette: [r,g,b,texture,lit]; textured slots take the city material's surface class at that number ----
  const palette={
    10:[.78,.46,.34,'brick'],11:[.58,.38,.30,'brick'],9:[.88,.84,.74,'stucco'],12:[.84,.70,.48,'stucco'],7:[.72,.71,.67,'concrete'],
    13:[.86,.84,.78,'clapboard'],20:[.46,.46,.46,'membrane'],34:[.30,.38,.44,'street_glass'],25:[1,1,1,'shopfront'],
    28:[.20,.20,.21],29:[.62,.62,.60],31:[.12,.13,.13],30:[.66,.68,.68,'concrete'],2:[.92,.92,.90,'asphalt'],3:[1,1,1,'walk'],
    40:[.92,.92,.88],41:[.95,.78,.12],14:[.06,.06,.07],15:[1,.93,.74,null,16],16:[.78,.12,.10],17:[.10,.42,.22],18:[.12,.24,.56],
    19:[.92,.48,.10],21:[.94,.90,.78],22:[.44,.16,.50],23:[.80,.14,.12],24:[.97,.96,.92],26:[.16,.16,.17],27:[.09,.09,.09],
    32:[.70,.14,.12],33:[.12,.40,.20],35:[.14,.28,.56],36:[.90,.70,.14],37:[.84,.84,.80],42:[.54,.55,.55],43:[.26,.20,.16],
    44:[.08,.48,.50],45:[.88,.42,.60],46:[.95,.30,.55,null,16],
    47:[.46,.32,.24,'shingles'],49:[.86,.80,.68,'stucco'],50:[.52,.62,.68,'curtainwall'],
    51:[1,.97,.90,null,16],52:[1,.20,.16,null,16],53:[.30,.56,1,null,16],54:[.30,.95,.45,null,16],55:[1,.86,.25,null,16],
    56:[.36,.27,.19],57:[.10,.14,.34],58:[.80,.70,.54,'stucco'],60:[.10,.30,.20],61:[.80,.79,.75,'concrete'],62:[.46,.12,.14],
    63:[.72,.74,.75],6:[.50,.52,.53]
  };
  const xz=(h,x,z)=>[h.x+x,h.z+z];
  // ======== meshes (the bake builds these; the shipped bundle leaves them out) ========
  // Night: street lights, the sign-band and channel-letter lamps, pole signs, pylons, lot lights and canopies.
  function glows(eye,night,glow){
    if(night<.3||eye[0]<bounds[0]||eye[0]>bounds[2]||eye[2]<bounds[1]||eye[2]>bounds[3])return;
    for(const [x,y,z,size,r,g,b,k] of lights){if(Math.abs(x-eye[0])>650||Math.abs(z-eye[2])>650)continue;glow(x,y,z,size,r,g,b,k*night);}
  }
  return {data,items,palette,xz,lights,glows,retire};
})();

};


;/* @street-part pack-poles.js */
// v16.92: the street packs' poles stop a car or go down (scripts/pack_poles.cjs finds them in the bake). Every pole is a
// collision pole for the drive (solidProp). Utility poles are fixed. A street or lot light can break
// (GRPropEffects: struck at 10 m/s or faster it goes down and the car runs on, damaged with the speed; slower it holds).
// Once one is down its faces in the pack model are blanked in the element buffer, as broken shop glass is
// (GRPropEffects.syncGlass), its night glow goes out, and GRPropEffects draws it lying in the street.
//
// v16.97: the list is data, not part of this script. Until v16.96 it was 222 KB of JSON inside the script bundle, every
// model that streamed in was searched for its poles' faces (each triangle against each pole, on the main thread), and
// six districts' glows() were replaced one by one, by name. Now:
// - the bake writes world/data/pack-poles.json with each breakable pole's faces already found, by this file's own
//   measure() on the model as the page uploads it (fitted to the terrain as the page fits it);
// - the page fetches it with the world's index (GRBakedWorld.init, scripts/world_tiles_page.js) and hands it to use();
// - attach() takes the bake's faces after checking each against its pole, and searches the model itself only when they
//   do not fit the mesh it was given (no terrain loaded, or a browser whose arithmetic split a triangle differently);
// - the districts with a lamp in reach of one of these poles (out(), below) are marked in content/districts.json
//   (poleLamps), and scripts/district_registry_build.py passes them lamps(glow) for their glow.
// The list: {models: {model id: {tris, poles: [[x, z, foot y, height, radius, fittings box [x0, y0, z0, x1, y1, z1] or
// 0, variant, 'break' or 'solid', faces], ...]}}}. faces (breakable poles only) is [first triangle, count, ...] in the
// model's element buffer, which has `tris` triangles; a model whose poles only stand has no `tris`, and is not attached.
globalThis.GRPackPoles=(()=>{   // globalThis: the bundle is also read by checks without a window, and the bake runs measure()
  'use strict';
  const byModel=new Map(),records=new Map(),rows=new Map(),stats={baked:0,searched:0};
  let revision=-1,darkRevision=-1,dark=new Map(),listed=false,add=null;
  const state=()=>typeof GRWorld==='undefined'?null:GRWorld.props;
  const keyOf=(x,z)=>Math.round(x*5)+','+Math.round(z*5);
  const pole=([x,z,y,top,r,box,variant,mode])=>({x,z,y,top,r,box:box||null,variant,breaks:mode==='break'});
  // Is vertex v part of pole p? In its shaft (its radius + 0.15 m, from 0.6 m under its foot to 0.6 m over its top) or
  // in its fittings' box (+ 5 cm).
  function inside(P,p,v){
    const x=P[v*3],y=P[v*3+1],z=P[v*3+2];
    if(y>=p.y-.6&&y<=p.y+p.top+.6&&Math.hypot(x-p.x,z-p.z)<=p.r+.15)return true;
    const b=p.box;return !!b&&x>=b[0]-.05&&x<=b[3]+.05&&y>=b[1]-.05&&y<=b[4]+.05&&z>=b[2]-.05&&z<=b[5]+.05;
  }
  // The faces of the breakable poles of L in the mesh g (world metres; fitting it to the terrain leaves heights and
  // places as they were): every triangle whose three corners are part of one pole (the first such pole in the list
  // takes it), as runs [first triangle, count] for each pole.
  function search(L,g){
    const P=g.pos,I=g.idx,T=I.length/3,hit=L.map(()=>[]);
    const reach=L.map(p=>{const b=p.box;return b?[Math.min(b[0],p.x-p.r)-.2,Math.min(b[2],p.z-p.r)-.2,Math.max(b[3],p.x+p.r)+.2,Math.max(b[5],p.z+p.r)+.2]:[p.x-p.r-.2,p.z-p.r-.2,p.x+p.r+.2,p.z+p.r+.2];});
    for(let t=0;t<T;t++){
      const a=I[t*3],b=I[t*3+1],c=I[t*3+2],x=P[a*3],z=P[a*3+2];
      for(let k=0;k<L.length;k++){const R=reach[k];if(!L[k].breaks||x<R[0]||x>R[2]||z<R[1]||z>R[3])continue;
        if(inside(P,L[k],a)&&inside(P,L[k],b)&&inside(P,L[k],c)){hit[k].push(t);break;}}
    }
    return hit.map(faces=>{const runs=[];for(const t of faces){const last=runs[runs.length-1];if(last&&last[0]+last[1]===t)last[1]++;else runs.push([t,1]);}return runs;});
  }
  // For the bake: the poles as it lists them, and the model as the page uploads it. Each breakable pole's faces, flat
  // ([first triangle, count, ...]); null for a pole that only stands.
  function measure(list,g){const L=list.map(pole);return search(L,g).map((runs,k)=>L[k].breaks?runs.flat():null);}
  // The bake's faces for this mesh, each checked against its pole; null when a face is not its pole's (or a breakable
  // pole has none listed): the mesh is not the one the bake measured.
  function bakedFaces(L,g){
    const P=g.pos,I=g.idx,T=I.length/3,found=[];
    for(const p of L){
      const runs=[];
      if(p.breaks){
        if(!p.faces)return null;
        for(let i=0;i<p.faces.length;i+=2){
          const s=p.faces[i],n=p.faces[i+1];
          if(!(n>0)||!(s>=0)||s+n>T)return null;
          for(let t=s;t<s+n;t++)if(!inside(P,p,I[t*3])||!inside(P,p,I[t*3+1])||!inside(P,p,I[t*3+2]))return null;
          runs.push([s,n]);
        }
      }
      found.push(runs);
    }
    return found;
  }
  // collision: one pole per place (a model's two detail tiers share their poles), handed to the page's props once both
  // the list and the page's function are here
  function list(){
    const seen=new Set(),put=add;let n=0;add=null;
    for(const L of byModel.values())for(const p of L){
      if(seen.has(p.key))continue;seen.add(p.key);n++;
      put(p.rec?{kind:'pole',x:p.x,z:p.z,y:p.y,r:p.r,top:p.top,packPole:p.rec}:{kind:'pole',x:p.x,z:p.z,y:p.y,r:p.r,top:p.top});
    }
    return n;
  }
  function register(addProp){add=addProp;return listed?list():0;}
  // The bake's list, once. Returns the collision poles it added (0 while the page has not registered).
  function use(data){
    if(listed||!data||!data.models||typeof data.models!=='object')return 0;
    listed=true;
    for(const [model,entry] of Object.entries(data.models)){
      const L=[];
      for(const row of entry.poles){
        const p=pole(row);
        p.key=keyOf(p.x,p.z);p.faces=Array.isArray(row[8])?row[8]:null;p.rec=null;
        if(p.breaks){p.rec=records.get(p.key);if(!p.rec)records.set(p.key,p.rec={id:'packpole:'+p.key,kind:'lamp',variant:p.variant,x:p.x,z:p.z,y:p.y,base:p.y,h:0,top:p.top,hl:p.r,hw:p.r});}
        if(p.rec&&model.includes('-street-'))p.rec.corridor=model.split('-')[0];
        L.push(p);
      }
      L.tris=entry.tris;L.lamps=L.some(p=>p.rec);byModel.set(model,L);
    }
    darkRevision=-1;
    return add?list():0;
  }
  const hasPoles=h=>byModel.has(h?.id);
  // Model h's breakable poles in its uploaded mesh, kept as runs of the element buffer with their indices, to blank and
  // restore. (Nothing to keep for a model whose poles only stand.)
  function attach(h,g,mesh){
    let L=byModel.get(h?.id);
    if(h.smallSign){
      const rec=h.smallSign,{x,z,y,top}=rec;
      L=[{x,y,z,top,r:.11,breaks:true,rec,box:[x-1,y-.55,z-1,x+1,y+top+.6,z+1]}];
      L.lamps=true;
    }
    if(!L||!L.lamps||!mesh)return;
    const I=g.idx;
    let found=I.length===L.tris*3?bakedFaces(L,g):null;
    if(found)stats.baked++;else{found=search(L,g);stats.searched++;}
    for(let k=0;k<L.length;k++){
      if(!L[k].rec||!found[k].length)continue;
      rows.set(h.id+'#'+k,{rec:L[k].rec,mesh,runs:found[k].map(([s,n])=>[s*3,new Uint32Array(I.slice(s*3,(s+n)*3))]),missing:false});
    }
    revision=-1;
  }
  function release(mesh){for(const [k,row] of rows)if(row.mesh===mesh)rows.delete(k);}
  function sync(gl){
    const f=state();if(!f||f.revision===revision)return;
    revision=f.revision;
    for(const row of rows.values()){
      const missing=!!f.broken(row.rec.id);
      if(missing===row.missing)continue;
      row.missing=missing;
      gl.bindVertexArray(row.mesh.vao);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,row.mesh.bufs[2]);
      for(const [offset,indices] of row.runs)gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,offset*4,missing?new Uint32Array(indices.length):indices);
    }
    gl.bindVertexArray(null);
  }
  // night glows: a lamp within 4 m of a pole that is down, and higher than half of it, is out
  function out(x,y,z){
    const f=state();if(!f)return false;
    if(f.revision!==darkRevision){darkRevision=f.revision;dark=new Map();
      for(const rec of records.values())if(f.broken(rec.id)){const k=Math.floor(rec.x/16)+','+Math.floor(rec.z/16);(dark.get(k)||dark.set(k,[]).get(k)).push(rec);}}
    if(!dark.size)return false;
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const rec of dark.get((Math.floor(x/16)+i)+','+(Math.floor(z/16)+j))||[])
      if(Math.hypot(x-rec.x,z-rec.z)<4.2&&y>rec.y+rec.top*.5)return true;
    return false;
  }
  // The page's glow for the packs whose lamps hang on these poles: the same glow, but for a lamp that is out. Made once
  // for each glow function it is given (the page has one), so a frame makes nothing new.
  let plain=null,lit=null;
  function lamps(glow){
    if(glow!==plain){plain=glow;lit=(x,y,z,s,r,g,b,a,m,h)=>{if(!out(x,y,z))glow(x,y,z,s,r,g,b,a,m,h);};}
    return lit;
  }
  return {use,register,attach,release,sync,hasPoles,out,lamps,measure,stats,count:()=>byModel.size,records:()=>[...records.values()]};
})();


;/* @street-part world-footsteps.js */
// The fixture lookup remains synchronous. Prefetch the nine surrounding km squares
// before spawn, then refresh them on area changes in both views.
const GRFootPatches=Object.create(null);
globalThis.GRFootPatchStream=(()=>{
  const available=new Set(["-1_-1","-1_-2","-1_-3","-1_-4","-1_-5","-1_-6","-1_-7","-1_-8","-1_0","-1_1","-1_2","-1_3","-1_4","-1_5","-1_6","-2_-1","-2_-2","-2_-3","-2_-4","-2_-5","-2_-6","-2_-7","-2_-8","-2_0","-2_1","-2_2","-2_3","-2_4","-2_5","-2_6","-3_-1","-3_-2","-3_-3","-3_-4","-3_-5","-3_0","-3_1","-3_2","-4_-1","-4_-2","-4_-3","-4_-4","-4_0","-4_1","-4_2","-5_-1","-5_-2","-5_-3","-5_-4","-5_-5","-5_0","-5_1","-5_2","-6_-1","-6_-2","-6_-3","-6_-4","-6_-5","-6_0","-6_1","-6_2","0_-1","0_-2","0_-3","0_-4","0_-5","0_-6","0_-7","0_-8","0_0","0_1","0_2","0_3","0_4","0_5","0_6","1_-1","1_-2","1_-3","1_-4","1_-5","1_-6","1_-7","1_-8","1_0","1_1","1_2","1_3","1_4","1_5","1_6","2_-1","2_-2","2_-3","2_-4","2_-5","2_-6","2_-7","2_-8","2_0","2_1","2_2","2_3","2_4","2_5","2_6","3_-1","3_-2","3_-3","3_-4","3_-5","3_-6","3_-7","3_-8","3_0","3_1","3_2","3_3","3_4","3_5","3_6","4_-1","4_-2","4_-3","4_-4","4_-5","4_-6","4_-7","4_-8","4_1","4_2","4_3","4_4","4_5","4_6","5_-2","5_-3","5_-4","5_-5","5_-6","5_-7","5_-8"]),cache=new Map();
  let previous='',lastRequest=Promise.resolve(),retryAt=0;
  function request(x,z){
    const i=Math.floor(x/1000),j=Math.floor(z/1000),key=i+'_'+j;
    if(key===previous&&(!retryAt||performance.now()<retryAt))return lastRequest;
    previous=key;retryAt=0;const next=new Set();
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){const cell=a+'_'+b;if(available.has(cell))next.add(cell);}
    for(const [cell,item] of cache)if(!next.has(cell)){
      for(const k of item.keys)delete GRFootPatches[k];
      cache.delete(cell);
    }
    const all=[];
    for(const cell of next){
      let item=cache.get(cell);
      if(!item){
        item={keys:[],promise:null};cache.set(cell,item);
        item.promise=fetch('world/feet/'+cell+'.json').then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();}).then(data=>{
          if(cache.get(cell)!==item)return;
          item.keys=Object.keys(data);Object.assign(GRFootPatches,data);
        }).catch(()=>{
          if(cache.get(cell)===item){cache.delete(cell);retryAt=performance.now()+2500;}
        });
      }
      all.push(item.promise);
    }
    lastRequest=Promise.all(all);return lastRequest;
  }
  return {request};
})();


;/* @street-part footsteps.js */
// The shoe probes are the weighted average of the lowest 45 mm of Polvo's original
// skinned mesh. Applying the final blended skin matrices places them where the boots render.
const GRFootsteps = (() => {
  const probes=[
    [[15,.07428,.02369,.00770,.62877],[16,.04364,.01454,.07141,.37123]],
    [[19,-.07397,.02361,.00795,.62669],[20,-.04387,.01465,.07151,.37331]]
  ];
  const banks=new WeakMap();
  // The overhead sprite uses the same stride lengths as the three shipped Polvo clips.
  const gaits=[{"speed":1.45,"dur":1.02},{"speed":3.4,"dur":0.73},{"speed":5.8,"dur":0.65}];
  function blendStride(a,b,w){return a.speed*a.dur+(b.speed*b.dur-a.speed*a.dur)*w;}
  function strideAt(speed){
    const hi=speed<=gaits[1].speed?1:2,a=gaits[hi-1],b=gaits[hi];
    const w=Math.max(0,Math.min(1,(speed-a.speed)/(b.speed-a.speed)));
    return blendStride(a,b,w);
  }
  function meshContacts(emit) {
    let lastTime=-1, lastX=NaN,lastZ=NaN, previous=[null,null], raised=[false,false];
    return (pose,actor,speed,time)=>{
      if(!pose||!actor||!(speed>=.18)||!Number.isFinite(time)){
        previous[0]=previous[1]=null;raised[0]=raised[1]=false;
        lastTime=-1;lastX=lastZ=NaN;return;
      }
      // Drawing the same simulation tick twice must preserve the airborne sole.
      if(time===lastTime&&actor.x===lastX&&actor.z===lastZ)return;
      const elapsed=time-lastTime;
      if(elapsed<=0||elapsed>.18||Math.hypot(actor.x-lastX,actor.z-lastZ)>Math.max(.75,speed*elapsed+.35)){
        previous[0]=previous[1]=null;raised[0]=raised[1]=false;
      }
      lastTime=time;lastX=actor.x;lastZ=actor.z;
      const ca=Math.cos(actor.a),sa=Math.sin(actor.a);
      for(let side=0;side<2;side++){
        const p=[0,0,0];
        for(const [bone,x,y,z,w] of probes[side]){
          let k=bone*12;
          for(let axis=0;axis<3;axis++,k+=4)p[axis]+=pose[k]*x+pose[k+1]*y+pose[k+2]*z+pose[k+3]*w;
        }
        const point={x:actor.x+ca*p[0]+sa*p[2],z:actor.z-sa*p[0]+ca*p[2],y:actor.y,height:p[1]};
        const old=previous[side];previous[side]=point;
        // Two thresholds keep a grounded, rolling sole from firing more than once.
        if(!raised[side] && point.height>.092){
          raised[side]=true;
          if(old && old.height<=.092)emit('off',point,side,speed,Math.PI-actor.a);
        }else if(raised[side] && old && point.height<=.067 && point.height<old.height){
          raised[side]=false;
          const t=Math.max(0,Math.min(1,(old.height-.067)/(old.height-point.height)));
          emit('strike',{x:old.x+(point.x-old.x)*t,z:old.z+(point.z-old.z)*t,y:point.y},side,speed,Math.PI-actor.a);
        }
      }
    };
  }
  function spriteContacts(emit,oldPhase,actor,px,pz,dt) {
    const span=actor.phase-oldPhase,distance=Math.hypot(actor.x-px,actor.z-pz);
    if(span<=0||span>Math.PI||!dt||distance/dt<.18)return;
    const half=Math.PI,releaseLead=.18*half,reverse=actor.v<0;
    // Strike at the forward extreme. The trailing foot lifts just before that impact.
    const first=Math.floor((oldPhase-half/2)/half),last=Math.floor((actor.phase-half/2+releaseLead)/half);
    const sin=Math.sin(actor.h),cos=Math.cos(actor.h),speed=distance/dt;
    function contact(event,angle,foot){
      if(angle<=oldPhase||angle>actor.phase)return;
      const t=(angle-oldPhase)/span, cx=px+(actor.x-px)*t,cz=pz+(actor.z-pz)*t;
      const x=(foot===0?-.24:.24)*1.2,z=(.30+(foot===0?-.35:.35)*Math.sin(angle))*1.2;
      emit(event,{x:cx+x*cos-z*sin,z:cz+x*sin+z*cos,y:null},foot,speed,actor.h);
    }
    for(let n=first;n<=last;n++){
      const angle=half/2+n*half,side=(n%2+2)%2,planted=reverse?1-side:side;
      contact('off',angle-releaseLead,1-planted);
      contact('strike',angle,planted);
    }
  }
  function advanceSprite(emit,actor,px,pz,dt){
    const distance=Math.hypot(actor.x-px,actor.z-pz),speed=distance/dt;
    if(!(dt>0&&dt<=.18)||!(speed>=.18&&speed<=gaits[2].speed+.05))return;
    const before=actor.phase;
    actor.phase+=2*Math.PI*distance/strideAt(speed);
    spriteContacts(emit,before,actor,px,pz,dt);
  }
  function fixtures(tiles) {
    const recent=new Map();
    function tile(i,j){
      const key=i+','+j;
      if(!tiles[key])return null;
      if(recent.has(key))return recent.get(key);
      const raw=atob(tiles[key]), bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
      const view=new DataView(bytes.buffer),cells=new Map();
      for(let k=0;k<bytes.length;k+=8){
        const x=i*250+view.getUint16(k,true)/128,z=j*250+view.getUint16(k+2,true)/128;
        const heading=bytes[k+6]*Math.PI/128;
        const patch={x,y:view.getInt16(k+4,true)/64,z,c:Math.cos(heading),s:Math.sin(heading),kind:bytes[k+7]};
        const cell=Math.floor(x/12)+','+Math.floor(z/12);
        if(!cells.has(cell))cells.set(cell,[]);cells.get(cell).push(patch);
      }
      if(recent.size===9)recent.delete(recent.keys().next().value);
      recent.set(key,cells);return cells;
    }
    return (x,y,z)=>{
      let wet=false;
      for(let i=Math.floor((x-1.6)/250);i<=Math.floor((x+1.6)/250);i++){
        for(let j=Math.floor((z-1.6)/250);j<=Math.floor((z+1.6)/250);j++){
          const cells=tile(i,j);if(!cells)continue;
          for(let u=Math.floor((x-1.6)/12);u<=Math.floor((x+1.6)/12);u++){
            for(let v=Math.floor((z-1.6)/12);v<=Math.floor((z+1.6)/12);v++){
              for(const p of cells.get(u+','+v)||[]){
                const dx=x-p.x,dz=z-p.z;
                if(y!==null&&Math.abs(p.y-y)>.90)continue;
                if(p.kind===0){if(dx*dx+dz*dz<=.35*.35)return 'metal';continue;}
                const along=dx*p.c-dz*p.s,across=dx*p.s+dz*p.c;
                if(p.kind===4){if(Math.abs(along)<=.45&&Math.abs(across)<=.28)return 'metal';}
                else if((along/1.5)**2+across**2<=.75*.75)wet=true;
              }
            }
          }
        }
      }
      return wet?'puddle':null;
    };
  }
  function ground(name,winter,fixture,exposed=true) {
    if(fixture)return fixture;
    if(!exposed)return 'pavement';
    if(name==='Street'||name==='Highway'||name==='Paint')return 'asphalt';
    if(!name || name==='Water')return 'pavement';
    if(winter)return 'snow';
    return ['Park','Turf','Base'].includes(name)?'grass':'pavement';
  }
  function palette(r,g,b) {
    if(r===84&&g===108&&b===60 || r===108&&g===130&&b===97 || r===58&&g===56&&b===51)return 'Park';
    if(r===206&&g===199&&b===183 || r===226&&g===198&&b===122)return 'Street';
    return 'Sidewalk';
  }
  function track() {
    const marks=[];
    return {marks,advance(now,snow){if(!snow)marks.length=0;else while(marks.length&&now-marks[0].born>20)marks.shift();},
      plant(point,side,heading,now,plane){
        if(marks.length===64)marks.shift();
        marks.push({x:point.x,y:plane.h,z:point.z,sx:plane.sx,sz:plane.sz,side,h:heading+(side?.07:-.07),born:now});
      },
      drawMap(ctx,now){
        if(!marks.length)return;
        ctx.save();
        for(const p of marks){
          ctx.save();ctx.translate(p.x,p.z);ctx.rotate(p.h);
          ctx.globalAlpha=.8*Math.min(1,(20-now+p.born)/6);
          ctx.fillStyle='#b5c4c9';ctx.fillRect(-.11,-.20,.22,.41);
          ctx.fillStyle='#536876';ctx.fillRect(-.085,-.17,.17,.20);ctx.fillRect(-.074,.078,.148,.10);
          ctx.restore();
        }
        ctx.restore();
      }};
  }
  const foley=GRData.get('footstep-foley');
  // Decode a single surface on first contact. Each context owns two reusable buffers.
  const amplitudes=Float32Array.from({length:256},(_,code)=>{
    const magnitude=(Math.pow(256,(code&127)/127)-1)/255;
    return code&128?-magnitude:magnitude;
  });
  function voice(ctx,material,side,hard,scuff) {
    let banksForContext=banks.get(ctx);
    if(!banksForContext){banksForContext=new Map();banks.set(ctx,banksForContext);}
    const key=material+(scuff?'-scuff':'-step');
    let bank=banksForContext.get(key);
    if(!bank){
      const samples=foley.frames, takes=scuff?3:6;
      const buffer=ctx.createBuffer(1,takes*samples,foley.rate), pcm=buffer.getChannelData(0);
      const encoded=atob(foley.surfaces[material]), offset=scuff?6*samples:0;
      for(let i=0;i<pcm.length;i++)pcm[i]=amplitudes[encoded.charCodeAt(offset+i)];
      bank={samples,buffer,last:[-1,-1]};
      banksForContext.set(key,bank);
    }
    const group=hard&&!scuff?1:0,previous=bank.last[group];
    const index=previous<0?(side+Math.floor(Math.random()*3))%3:(previous+1+(Math.random()<.5?1:0))%3;
    bank.last[group]=index;
    const take=index+3*group;
    return {buffer:bank.buffer,start:take*bank.samples/foley.rate,length:bank.samples/foley.rate};
  }
  function sound(ctx,output,material,side,speed,scuff=false) {
    if(!ctx||ctx.state!=='running'||!output)return;
    const surface=Object.prototype.hasOwnProperty.call(foley.surfaces,material)?material:'pavement';
    const effort=Math.min(1,Math.max(0,(Math.abs(speed)-1.2)/4.6));
    const take=voice(ctx,surface,side,effort>.30,scuff);
    const src=ctx.createBufferSource(),amp=ctx.createGain();
    src.buffer=take.buffer;
    src.playbackRate.value=.977+Math.random()*.043+effort*.025;
    amp.gain.value=(scuff?.035:.105+.055*effort)*(.86+.20*effort)*(.95+.10*Math.random());
    src.connect(amp);amp.connect(output);
    src.onended=()=>{src.disconnect();amp.disconnect();};
    src.start(0,take.start,take.length);
  }
  return {meshContacts,spriteContacts,advanceSprite,blendStride,fixtures,ground,palette,track,sound};
})();


;/* @street-part locomotion.js */
// Polvo's standing pivot, velocity response and unarmed upper-body motion.
// Translation stays in the existing collision solver. All rotations below are cosmetic.
// v16.38: turns go in stages (the head looks first, the chest follows, the hips carry the heading), and walking,
// jogging and sprinting get their own upper bodies (relaxed near-straight arms, a relaxed bent-arm swing with the
// shoulders working against it, then a deeper lean with tight elbows).
const GRLocomotion=(()=>{
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
  function create(){return {accel:0,yaw:0,pitch:0,roll:0,swing:0,measured:0,last:-1,turnIn:0,travel:0,headYaw:0,chestYaw:0};}
  function reset(s){Object.assign(s,create());}
  function step(s,current,target,turn,allowYaw,dt,now){
    if(s.last<0||now-s.last>Math.max(.17,dt+.055)||now<s.last)reset(s);
    s.last=now;
    const moving=Math.abs(current),stopping=target===0||current*target<0;
    // Analytic critically damped response keeps starts light and braking finite at any frame rate.
    const omega=stopping?22:target<0?15:target<2?16:target<4?16.8:11.8;
    const x=current-target,e=Math.exp(-omega*dt),v=s.accel+omega*x;
    let speed=target+(x+v*dt)*e;s.accel=(s.accel-omega*v*dt)*e;
    if((current-target)*(speed-target)<0||Math.abs(speed-target)<.012&&Math.abs(s.accel)<.19){speed=target;s.accel=0;}
    const lock=2.82-.78*clamp((moving-1)/4.8,0,1);
    s.yaw=allowYaw?s.yaw+(turn*lock-s.yaw)*(1-Math.exp(-dt*(turn?11:14))):0;
    if(Math.abs(s.yaw)<.015&&!turn)s.yaw=0;
    s.turnIn=allowYaw?clamp(turn,-1,1):0;
    return speed;
  }
  // The stick leads the heading, so the head answers it at once, the chest a little later, and the hips (the model's
  // heading) last. Positive yaw turns right; in model space +x is Polvo's left, so turning right is a negative spin.
  const lead=x=>Math.sign(x)*Math.max(0,Math.abs(x)-.15)/.85;
  function after(s,travel,forward,dt,grounded){
    const signed=Math.sign(forward)*travel,accel=clamp((signed-s.measured)/Math.max(dt,.001),-12,12);
    s.measured=signed;s.travel=grounded&&forward>=0?travel:0;
    const gait=grounded?clamp(travel/5.8,0,1):0;
    const pitch=grounded?clamp(.105*gait*gait+.0085*accel,-.11,.18):0;
    const roll=grounded?clamp(.0175*s.yaw*travel,-.17,.17):0;
    const lag=1-Math.exp(-dt*9.5);
    s.pitch+=(pitch-s.pitch)*lag;s.roll+=(roll-s.roll)*lag;
    s.swing+=((grounded&&forward>0?clamp((travel-.16)/1.2,0,1)*(.042+.095*gait):0)-s.swing)*lag;
    const turn=lead(s.turnIn);
    const head=-clamp(.4*turn+.07*s.yaw,-.52,.52),chest=-clamp(.15*turn+.05*s.yaw,-.24,.24);
    s.headYaw+=(head-s.headYaw)*(1-Math.exp(-dt*17));
    s.chestYaw+=(chest-s.chestYaw)*(1-Math.exp(-dt*6.5));
  }
  function pivot(rows,i,bind){
    const n=i*12,p=bind[i];
    return [0,4,8].map(k=>rows[n+k]*p[0]+rows[n+k+1]*p[1]+rows[n+k+2]*p[2]+rows[n+k+3]);
  }
  // Rotate a complete skeletal branch about the posed joint. Children keep their attachments.
  function rotate(rows,first,last,p,pitch,roll){
    const a=Math.cos(pitch),b=Math.sin(pitch),c=Math.cos(roll),d=Math.sin(roll);
    for(let j=first;j<=last;j++)for(let k=0;k<4;k++){
      const n=j*12+k,tr=k===3,x=rows[n]-(tr?p[0]:0),y=rows[n+4]-(tr?p[1]:0),z=rows[n+8]-(tr?p[2]:0);
      const tilted=a*y-b*z;
      rows[n]=c*x-d*tilted+(tr?p[0]:0);rows[n+4]=d*x+c*tilted+(tr?p[1]:0);rows[n+8]=b*y+a*z+(tr?p[2]:0);
    }
  }
  // The same about any unit axis (Rodrigues).
  function spin(rows,first,last,p,axis,angle){
    const [ax,ay,az]=axis,c=Math.cos(angle),s=Math.sin(angle),t=1-c;
    const R=[t*ax*ax+c,t*ax*ay-s*az,t*ax*az+s*ay,t*ax*ay+s*az,t*ay*ay+c,t*ay*az-s*ax,t*ax*az-s*ay,t*ay*az+s*ax,t*az*az+c];
    for(let j=first;j<=last;j++)for(let k=0;k<4;k++){
      const n=j*12+k,tr=k===3,x=rows[n]-(tr?p[0]:0),y=rows[n+4]-(tr?p[1]:0),z=rows[n+8]-(tr?p[2]:0);
      rows[n]=R[0]*x+R[1]*y+R[2]*z+(tr?p[0]:0);rows[n+4]=R[3]*x+R[4]*y+R[5]*z+(tr?p[1]:0);rows[n+8]=R[6]*x+R[7]*y+R[8]*z+(tr?p[2]:0);
    }
  }
  // Gait weights from the measured travel: walk below about 2 m/s, sprint above about 5, a jog between.
  function gaitWeights(travel){
    const sprint=smooth(4.3,5.4,travel),walk=1-smooth(1.7,2.6,travel);
    return {walk,jog:Math.max(0,1-walk-sprint),sprint,moving:smooth(.25,.9,travel)};
  }
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=a=>Math.hypot(a[0],a[1],a[2]);
  // Interior elbow angle (radians, pi = straight) and the axis that bends it further.
  function elbow(rows,rig,side){
    const j=rig.J,b=rig.bind,S=pivot(rows,j['UpperArm.'+side],b),E=pivot(rows,j['Forearm.'+side],b),H=pivot(rows,j['Hand.'+side],b);
    const u=sub(E,S),f=sub(H,E),lu=norm(u),lf=norm(f);
    if(lu<1e-4||lf<1e-4)return null;
    const between=Math.acos(clamp((u[0]*f[0]+u[1]*f[1]+u[2]*f[2])/lu/lf,-1,1));
    let axis=cross(u,f);const la=norm(axis);
    // A nearly straight arm has no bending plane of its own: bend it forward (+z) in the sagittal plane.
    axis=la>.05*lu*lf?axis.map(v=>v/la):[-1,0,0];
    return {angle:Math.PI-between,axis,pivot:E};
  }
  function upper(rows,rig,state,phase){
    const j=rig.J,b=rig.bind;
    if(Math.abs(state.pitch)+Math.abs(state.roll)>.0002)rotate(rows,j.Spine,j['Hand.R'],pivot(rows,j.Spine,b),state.pitch,state.roll);
    // Turning in stages: the chest (with arms and head) a little, then the head on the neck a lot more.
    if(Math.abs(state.chestYaw)>.0004)spin(rows,j.Chest,j['Hand.R'],pivot(rows,j.Chest,b),[0,1,0],state.chestYaw);
    if(Math.abs(state.headYaw)>.0004)spin(rows,j.Neck,j.Head,pivot(rows,j.Neck,b),[0,1,0],state.headYaw-state.chestYaw*.5);
    if(!Number.isFinite(phase)||state.swing<.0001)return;
    const beat=phase*2*Math.PI,w=gaitWeights(state.travel||0);
    // Jogging and sprinting: the shoulders work against the arms. The chest turns toward the hand that is forward.
    const handZ=s=>pivot(rows,j['Hand.'+s],b)[2]-pivot(rows,j.Chest,b)[2];
    const counter=clamp(-(.16*w.jog+.22*w.sprint)*(handZ('L')-handZ('R')),-.16,.16)*w.moving*(state.counter??1);
    if(Math.abs(counter)>.0004){
      spin(rows,j.Chest,j['Hand.R'],pivot(rows,j.Chest,b),[0,1,0],counter);
      spin(rows,j.Neck,j.Head,pivot(rows,j.Neck,b),[0,1,0],-counter);   // the head stays on the line of travel
    }
    for(const [side,sign] of [['L',1],['R',-1]]){
      const arm=j['UpperArm.'+side],el=j['Forearm.'+side],hand=j['Hand.'+side];
      rotate(rows,arm,hand,pivot(rows,arm,b),sign*state.swing*Math.cos(beat),0);
      rotate(rows,el,hand,pivot(rows,el,b),sign*state.swing*.22*Math.cos(beat-.27),0);
      // Elbow silhouette: a walk keeps a soft bend, a jog a relaxed one, a sprint stays tight.
      const cap=(w.walk*165+w.jog*128+w.sprint*100)*Math.PI/180,e=elbow(rows,rig,side);
      if(e&&e.angle>cap)spin(rows,el,hand,e.pivot,e.axis,(e.angle-cap)*w.moving);
    }
  }
  function unyawPivot(rows){
    // Each authored pivot turns the hips through 90 degrees. The controller already
    // applies heading in world space, so keep the stance without applying that turn twice.
    const n=Math.hypot(rows[2],rows[10]);if(n<.001)return;
    const c=rows[10]/n,s=rows[2]/n;
    for(let j=0;j<21;j++)for(let k=0;k<4;k++){
      const i=j*12+k,x=rows[i],z=rows[i+8];rows[i]=c*x-s*z;rows[i+8]=s*x+c*z;
    }
  }
  return {create,reset,step,after,upper,unyawPivot,gaitWeights,elbow};
})();


;/* @street-part navigation.js */
// One-metre sampled sidewalk, plaza, park-path and marked crossing polygons.
// World positions and elevations are metres; the overhead view can omit elevation.
const GRNav=(()=>{
  const folder=globalThis.GRCoreAI?'core-navigation/':'navigation/';
  const side=1000, binSize=16, rankSize=1048576;
  const tiles=new Map(), pending=new Set(), retry=new Map();
  let available=null, manifest=null, manifestRetry=0, desired=new Set(), generation=0;
  const tag=(tx,tz)=>tx+'_'+tz;
  const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
  async function loadIndex(){
    if(available)return available;
    if(!manifest&&Date.now()>=manifestRetry)manifest=fetch(folder+'tiles.json').then(async r=>{
      if(!r.ok)throw Error('Navigation index unavailable');
      available=new Set(await r.json());return available;
    }).catch(()=>{manifestRetry=Date.now()+5000;return null;}).finally(()=>{manifest=null;});
    return manifest;
  }
  async function load(key){
    if(!available?.has(key)||tiles.has(key)||pending.has(key)||Date.now()<(retry.get(key)||0))return;
    pending.add(key);
    try{
      const response=await fetch(folder+key+'.bin.gz');
      if(!response.ok)throw Error('Navigation tile unavailable');
      let bytes=await response.arrayBuffer();
      const header=new Uint8Array(bytes);
      if(header[0]===31&&header[1]===139)bytes=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      if(bytes.byteLength%12)throw Error('Invalid navigation tile');
      const [tx,tz]=key.split('_').map(Number),ox=tx*side,oz=tz*side;
      const tile={tx,tz,ox,oz,rank:((tx+64)*128+tz+64)*rankSize,data:new DataView(bytes),bins:new Map(),nodes:new Map()};
      let slice=performance.now();
      for(let i=0;i<bytes.byteLength/12;i++){
        const d=tile.data,offset=i*12,x=d.getUint16(offset,true),z=d.getUint16(offset+2,true);
        const x1=x+d.getUint16(offset+4,true)-1,z1=z+d.getUint16(offset+6,true)-1;
        for(let j=z>>4;j<=z1>>4;j++)for(let k=x>>4;k<=x1>>4;k++){
          const slot=j*64+k;if(!tile.bins.has(slot))tile.bins.set(slot,[]);
          tile.bins.get(slot).push(i);
        }
        if(i%768===0&&performance.now()-slice>3){
          if(!desired.has(key))return;
          await tick();slice=performance.now();
        }
      }
      if(desired.has(key)){tiles.set(key,tile);generation++;}
    }catch{retry.set(key,Date.now()+5000);}
    finally{pending.delete(key);}
  }
  function stream(x,z){
    if(!Number.isFinite(x)||!Number.isFinite(z))return Promise.resolve();
    const want=new Set();
    for(let tx=Math.floor((x-180)/side);tx<=Math.floor((x+180)/side);tx++)for(let tz=Math.floor((z-180)/side);tz<=Math.floor((z+180)/side);tz++)want.add(tag(tx,tz));
    desired=want;
    for(const [key,t] of tiles)if(Math.abs(t.ox+side/2-x)>1220||Math.abs(t.oz+side/2-z)>1220){tiles.delete(key);generation++;}
    if(available){
      if([...want].every(k=>!available.has(k)||tiles.has(k)||pending.has(k)))return;
      return Promise.all([...want].map(load));
    }
    return loadIndex().then(ok=>ok&&Promise.all([...desired].map(load)));
  }
  function get(t,i){
    let n=t.nodes.get(i);if(n)return n;
    const at=i*12,d=t.data,x=t.ox+d.getUint16(at,true),z=t.oz+d.getUint16(at+2,true),right=x+d.getUint16(at+4,true),bottom=z+d.getUint16(at+6,true);
    n={x,z,right,bottom,mx:(x+right)/2,mz:(z+bottom)/2,y:d.getInt16(at+8,true)/10,cross:!!d.getUint8(at+10),id:t.rank+i};
    t.nodes.set(i,n);return n;
  }
  function visit(x0,z0,x1,z1,fn){
    const seen=new Set();
    for(let tx=Math.floor(x0/side);tx<=Math.floor(x1/side);tx++)for(let tz=Math.floor(z0/side);tz<=Math.floor(z1/side);tz++){
      const t=tiles.get(tag(tx,tz));if(!t)continue;
      const minX=Math.max(0,Math.floor((x0-t.ox)/binSize)),maxX=Math.min(62,Math.floor((x1-t.ox)/binSize));
      const minZ=Math.max(0,Math.floor((z0-t.oz)/binSize)),maxZ=Math.min(62,Math.floor((z1-t.oz)/binSize));
      for(let j=minZ;j<=maxZ;j++)for(let i=minX;i<=maxX;i++)for(const index of t.bins.get(j*64+i)||[]){
        const id=t.rank+index;if(seen.has(id))continue;seen.add(id);
        const n=get(t,index);
        if(n.x<=x1&&n.right>=x0&&n.z<=z1&&n.bottom>=z0)fn(n);
      }
    }
  }
  function nearest(x,z,y=null,maxDistance=5){
    if(!Number.isFinite(x)||!Number.isFinite(z))return null;
    const r=Math.max(0,Math.min(48,maxDistance));let point=null,best=Infinity;
    visit(x-r-.001,z-r-.001,x+r+.001,z+r+.001,n=>{
      const dy=Number.isFinite(y)?Math.abs(n.y-y):0;if(dy>2.2)return;
      const px=Math.max(n.x+.015,Math.min(n.right-.015,x)),pz=Math.max(n.z+.015,Math.min(n.bottom-.015,z));
      const planar=Math.hypot(px-x,pz-z),score=planar+dy*.9;
      if(planar<=r+.025&&score<best){best=score;point={x:px,y:n.y,z:pz,cross:n.cross,node:n};}
    });return point;
  }
  function adjacent(a){
    if(a.gen===generation)return a.edges;
    const edges=[];
    visit(a.x-.01,a.z-.01,a.right+.01,a.bottom+.01,b=>{
      if(a===b||Math.abs(a.y-b.y)>.55)return;
      const z0=Math.max(a.z,b.z),z1=Math.min(a.bottom,b.bottom),x0=Math.max(a.x,b.x),x1=Math.min(a.right,b.right);
      let x,z;
      if((a.x===b.right||a.right===b.x)&&z1>z0){x=a.x===b.right?a.x:a.right;z=(z0+z1)/2;}
      else if((a.z===b.bottom||a.bottom===b.z)&&x1>x0){z=a.z===b.bottom?a.z:a.bottom;x=(x0+x1)/2;}
      else return;
      edges.push({b,x,z,cost:Math.hypot(a.mx-x,a.mz-z)+Math.hypot(b.mx-x,b.mz-z)});
    });
    a.gen=generation;a.edges=edges;return edges;
  }
  function push(heap,entry){
    let i=heap.length;heap.push(entry);
    while(i){const parent=(i-1)>>1;if(heap[parent].f<=entry.f)break;heap[i]=heap[parent];i=parent;}heap[i]=entry;
  }
  function pop(heap){
    const first=heap[0],last=heap.pop();if(!heap.length)return first;let i=0;
    while(2*i+1<heap.length){let child=2*i+1;if(child+1<heap.length&&heap[child+1].f<heap[child].f)child++;if(heap[child].f>=last.f)break;heap[i]=heap[child];i=child;}
    heap[i]=last;return first;
  }
  const point=p=>({x:p.x,y:p.y,z:p.z,cross:p.cross});
  function route(from,to,options={}){
    if(!from||!to)return null;
    const maxSnap=options.snap??5, a=nearest(from.x,from.z,from.y,maxSnap),b=nearest(to.x,to.z,to.y,maxSnap);
    if(!a||!b)return null;
    const head=a.node,goal=b.node;
    const heap=[],cost=new Map([[head.id,0]]),parent=new Map();
    push(heap,{n:head,g:0,f:0});
    let left=Math.min(8000,Math.max(0,options.limit??1300));
    while(heap.length&&left>0){
      const current=pop(heap),n=current.n;
      if(current.g!==cost.get(n.id))continue;
      left--;
      if(n===goal){
        const path=[point(b)];let step=n;
        while(step!==head){
          const prev=parent.get(step.id);
          path.push({x:prev.edge.x,z:prev.edge.z,y:(step.y+prev.n.y)/2,cross:step.cross||prev.n.cross});
          step=prev.n;
        }
        path.push(point(a));path.reverse();
        // Remove strictly collinear portal centres only. Corners and crossing transitions survive.
        const compact=[];
        for(const p of path){
          const u=compact[compact.length-2],v=compact[compact.length-1];
          if(u&&u.cross===v.cross&&v.cross===p.cross){
            const dx=v.x-u.x,dz=v.z-u.z,ex=p.x-v.x,ez=p.z-v.z;
            if(Math.abs(dx*ez-dz*ex)<.00001&&dx*ex+dz*ez>0&&Math.abs(p.y-u.y)<.5)compact.pop();
          }
          compact.push(p);
        }
        return compact;
      }
      for(const edge of adjacent(n)){
        const next=edge.b,g=current.g+edge.cost;
        if(g>=(cost.get(next.id)??Infinity))continue;
        cost.set(next.id,g);parent.set(next.id,{n,edge});
        push(heap,{n:next,g,f:g+Math.hypot(goal.mx-next.mx,goal.mz-next.mz)});
      }
    }
    return null;
  }
  return {stream,route,nearest,covers:(x,z)=>tiles.has(tag(Math.floor(x/side),Math.floor(z/side))),get ready(){return tiles.size>0;},get tileCount(){return tiles.size;},get revision(){return generation;}};
})();


;/* @street-part pursuit-music.js */
// Original score for Grand Rapids 2009. All instruments and patterns are synthesized here.
globalThis.GRPursuitMusic = (() => {
  'use strict';
  const RATE = 22050, STEP = 60 / 94 / 4, TAU = 2 * Math.PI;
  const ROOT = [41, 41, 39, 39, 37, 37, 39, 41]; // Eight-bar bass phrase.
  const BASS = [[0,0,3.3], [5,0,1.3], [8,7,2], [11,0,1.5], [14,3,1.2]];
  const ANSWER = [[0,0,3.8], [6,0,1.2], [8,7,2], [13,2,1.1], [15,0,.65]];
  const BUSES = ['bass','kit','hats','keys','line','search'];
  const clamp = (n,a,b) => Math.max(a,Math.min(b,n));

  function instruments(context) {
    const bank = {};
    function make(name,seconds,render) {
      const buf=context.createBuffer(1,Math.ceil(seconds*RATE),RATE), out=buf.getChannelData(0);
      let seed=0x378f2840, previous=0, smooth=0;
      for(let i=0;i<out.length;i++) {
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const n=seed/2147483648-1, high=(n-previous)*.5;
        previous=n; smooth+=(n-smooth)*.24;
        const t=i/RATE, gate=Math.min(1,i/52,(out.length-1-i)/100);
        out[i]=render(t,high,smooth)*gate;
      }
      bank[name]=buf;
    }
    const sin=Math.sin, exp=Math.exp;
    make('kick',.33,(t,h)=>.91*exp(-t*17)*sin(TAU*(49*t+.66*(1-exp(-t*46))))+
      h*exp(-t*230)*.22);
    make('snare',.25,(t,h,n)=>.33*exp(-t*35)*sin(TAU*(167*t+.19*(1-exp(-t*56))))+
      (.56*n+.28*h)*exp(-t*19)+.12*n*exp(-Math.abs(t-.017)*105));
    make('rim',.12,(t,h)=>exp(-t*78)*(.53*sin(TAU*709*t)+.22*sin(TAU*1163*t)+.24*h));
    make('hat',.095,(t,h)=>exp(-t*70)*(h*.56+.11*sin(TAU*7031*t)*sin(TAU*4019*t)));
    make('shaker',.155,(t,h)=>exp(-t*27)*(.66*h+.055*sin(TAU*5483*t))*Math.min(1,t*120));
    // F2 with upper harmonics that remain audible on small speakers.
    make('bass',1.25,t=>{
      const p=TAU*(87.307*t+.026*(1-exp(-t*31)));
      return exp(-t*2.0)*(.59*sin(p)+.24*sin(2*p)+.12*exp(-t*4)*sin(3*p)+.05*exp(-t*9)*sin(5*p));
    });
    // A struck electric tine at C4, with a short, inharmonic attack.
    make('keys',1.25,t=>{
      const p=TAU*261.626*t, attack=exp(-t*12);
      return exp(-t*3.9)*(.56*sin(p+.72*attack*sin(2.01*p))+
        .21*sin(2.002*p)+.13*attack*sin(3.89*p));
    });
    // Muted metallic ostinato at F4. Its syncopation appears only at higher heat.
    make('line',.65,t=>{
      const p=TAU*349.228*t;
      return exp(-t*7.2)*(.50*sin(p)+.2*sin(2.006*p)+.10*exp(-t*8)*sin(4.17*p));
    });
    return bank;
  }

  function levels(stars,searching) {
    const s=stars;
    if(searching) return {bass:.34,kit:.07,hats:.06,keys:.12,line:0,search:.30};
    return {bass:.50+s*.035,kit:.50+s*.044,hats:.17+s*.058,
      keys:.16+s*.024,line:s>=3?.14+(s-3)*.09:0,search:0};
  }

  function scoreStep(step,when,state,play) {
    const bar=Math.floor(step/16)%8, k=step%16, root=ROOT[bar],alt=bar%2,stars=state.stars;
    const swing=k%2?.016:0;
    const drum=(bus,name,v,delay=0)=>play(bus,name,when+swing+delay,1,v);
    const note=(bus,name,n,base,len,v,delay=0)=>play(bus,name,when+swing+delay,
      2**((n-base)/12),v,len*STEP);
    if (state.searching) {
      if(k===0||k===10)note('bass','bass',root,41,k===0?4.5:1.7,k===0?.67:.37);
      if(k===0||k===8)drum('kit','kick',.39);
      if(k===4||k===12)drum('hats','hat',.35);
      if(k===2||k===11)note('search','keys',root+(k===2?19:14),60,k===2?5:3.5,k===2?.66:.37);
      return;
    }
    for(const [offset,n,length] of (alt?ANSWER:BASS)) if(k===offset)
      note('bass','bass',root+n,41,length,k===0?.76:.53);
    if(k===0||k===8||k===(alt?14:10)||stars>=4&&k===6)drum('kit','kick',k===0?.78:k===8?.68:.48);
    if(k===4||k===12) {
      drum('kit',stars===1?'rim':'snare',k===12?.60:.55,.007);
      if(stars>=3)drum('kit','rim',.26,.018);
    }
    if(stars>=2&&alt&&k===15)drum('kit','snare',.21,.013);
    if(k%2===0)drum('hats','hat',k%4===2?.67:.36);
    if(stars>=2&&[3,11,15].includes(k))drum('hats','shaker',k===15?.31:.48,.007);
    if((alt&&k===6)||(!alt&&(k===2||k===13))) {
      const upper=(bar===6||bar===7)?14:15;
      note('keys','keys',root+12,60,2.8,.42);
      note('keys','keys',root+upper,60,3.4,.37,.015);
      note('keys','keys',root+19,60,3.9,.34,.027);
    }
    if(stars>=3) {
      const intervals=alt?[19,null,17,null,14,null,12,null]:[12,null,15,null,14,null,19,null];
      const n=intervals[k>>1];
      if(n!==null&&k%2===0)note('line','line',root+n,65,1.7,.57);
      if(stars>=4&&(k===5||k===13))note('line','line',root+24,65,1.1,.36);
      if(stars>=5&&bar%4===3&&k===14)drum('kit','snare',.39);
    }
  }

  function create() {
    let context=null, own=false, bank=null, run=null, disposed=false, savedStep=0;
    const state={stars:0,searching:false,paused:false,muted:false,volume:.28};
    const hidden=()=>typeof document!=='undefined'&&document.hidden;
    const audible=()=>context&&context.state==='running'&&!hidden()&&!state.muted&&!state.paused&&state.volume>0;

    function gainAt(node,value,time,seconds) {
      node.gain.setTargetAtTime(value,time,seconds);
    }
    function finish(r,fade) {
      if(!r)return;
      clearInterval(r.timer);
      if(run===r)run=null;
      const t=context.currentTime;
      if(fade)gainAt(r.output,0,t,.009);
      for(const voice of r.voices) {
        try{voice.stop(t+(fade?.045:0));}catch(_){}
      }
      const disconnect=()=>{
        for(const b of Object.values(r.buses))b.disconnect();
        r.output.disconnect();
      };
      if(fade)setTimeout(disconnect,55);else disconnect();
    }
    function voice(r,bus,name,when,rate,amplitude,length) {
      const source=context.createBufferSource(),env=context.createGain();
      source.buffer=bank[name];source.playbackRate.value=rate;
      const duration=Math.min(source.buffer.duration/rate,length??Infinity);
      // Preserve instrument transients and end pitched notes without clicks.
      const release=Math.min(.075,duration*.28);
      env.gain.setValueAtTime(amplitude,when);
      env.gain.setValueAtTime(amplitude,when+duration-release);
      env.gain.linearRampToValueAtTime(0,when+duration);
      source.connect(env);env.connect(r.buses[bus]);r.voices.add(source);
      source.onended=()=>{r.voices.delete(source);source.disconnect();env.disconnect();};
      source.start(when);source.stop(when+duration);
    }
    function pump(r) {
      if(run!==r)return;
      if(!audible()) {finish(r,true);return;}
      const t=context.currentTime;
      if(r.clearAt&&t>=r.clearAt) {savedStep=0;finish(r,false);return;}
      // If a tab stalls, skip missed beats rather than scheduling a burst of catch-up notes.
      if(r.next<t) {
        const missed=Math.ceil((t-r.next)/STEP);
        r.next+=missed*STEP;r.step=(r.step+missed)%128;
      }
      while(r.next<t+.15) {
        scoreStep(r.step,r.next,r.phrase,(...args)=>voice(r,...args));
        r.next+=STEP;r.step=(r.step+1)%128;savedStep=r.step;
      }
    }
    function sync() {
      if(disposed)return;
      if(!audible()) {
        if(run)finish(run,true);
        if(!state.stars)savedStep=0;
        return;
      }
      const t=context.currentTime;
      if(!state.stars) {
        if(!run){savedStep=0;return;}
        if(!run.clearAt) {
          run.clearAt=t+1.2;
          gainAt(run.output,0,t,.18);
        }
        return;
      }
      if(!run) {
        if(!bank)bank=instruments(context);
        const output=context.createGain(),buses={};
        output.gain.value=0;output.connect(context.destination);
        for(const bus of BUSES){
          const gain=context.createGain();gain.gain.value=0;gain.connect(output);buses[bus]=gain;
        }
        run={output,buses,voices:new Set(),next:t+.028,step:savedStep,clearAt:0,key:'',volume:-1,phrase:null,timer:0};
        const r=run;r.timer=setInterval(()=>pump(r),55);
      }
      const key=state.stars+'-'+state.searching;
      if(run.key!==key) {
        run.key=key;run.phrase={stars:state.stars,searching:state.searching};
        const targets=levels(state.stars,state.searching);
        for(const bus of BUSES)gainAt(run.buses[bus],targets[bus],t,.17);
      }
      if(run.clearAt||run.volume!==state.volume) {
        run.clearAt=0;run.volume=state.volume;gainAt(run.output,state.volume*.70,t,.11);
      }
      pump(run);
    }
    function update(next={}) {
      if(disposed)return;
      if(Number.isFinite(next.stars))state.stars=clamp(Math.floor(next.stars),0,6);
      if(Number.isFinite(next.volume))state.volume=clamp(next.volume,0,1);
      for(const k of ['searching','paused','muted'])if(typeof next[k]==='boolean')state[k]=next[k];
      sync();
    }
    function unlock(shared) {
      if(disposed)return;
      if(!context) {
        const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
        if(!shared&&!Context)return;
        try{context=shared||new Context({latencyHint:'interactive'});}catch(_){return;}
        own=!shared;
        context.addEventListener('statechange',sync);
      }
      // The owner decides whether its shared effects context may resume.
      if(own&&context.state==='suspended')context.resume().then(sync).catch(()=>{});
      sync();
    }
    function dispose() {
      if(disposed)return;
      disposed=true;
      if(typeof document!=='undefined')document.removeEventListener('visibilitychange',sync);
      if(context)context.removeEventListener('statechange',sync);
      if(run)finish(run,false);
      if(own&&context&&context.state!=='closed')context.close().catch(()=>{});
      bank=null;
    }
    if(typeof document!=='undefined')document.addEventListener('visibilitychange',sync);
    return Object.freeze({unlock,update,dispose});
  }
  return Object.freeze({create});
})();


;/* @street-part game-content.js */
const GRContent={"crew":[{"key":"angel","name":"Angel","g":0,"u":8.6,"v":-2.6,"line":"Polvo! Look who finally made it home.","color":"#294c62"},{"key":"t-cup","name":"T-Cup","g":0,"u":9.8,"v":0.3,"line":"Ey, it's Rafa! Grand Rapids missed you, man.","color":"#7b3845"},{"key":"los","name":"Los","g":0,"u":8.2,"v":2.7,"line":"You hungry? T\u00eda's got tamales on the stove.","color":"#617052"},{"key":"furbz","name":"Furbz","g":1,"u":13.6,"v":-7.6,"line":"Sheridan ain't the same without you, bro.","color":"#55505f"},{"key":"juan","name":"Juan","g":1,"u":15.1,"v":-5.4,"line":"My cousin says they might be hiring out on 28th. Might.","color":"#996e44"},{"key":"ray","name":"Ray","g":1,"u":13.2,"v":-4.6,"line":"Careful out there. GRPD been rolling down Grandville all day.","color":"#544535"}],"vehicles":{"hatch":{"top":55,"acceleration":7,"braking":11.8,"wheelbase":2.44,"lock":0.61,"cornerGrip":12.3,"response":6.7,"slide":0.88,"bodyRoll":0.071,"passengers":1,"traffic":true},"sedan":{"top":56,"acceleration":6.6,"braking":11.5,"wheelbase":2.72,"lock":0.57,"cornerGrip":11.8,"response":5.8,"slide":1,"bodyRoll":0.075,"passengers":3,"traffic":true},"cruiser":{"top":60,"acceleration":7.1,"braking":10.9,"wheelbase":2.98,"lock":0.55,"cornerGrip":11.2,"response":5,"slide":1.14,"bodyRoll":0.093,"passengers":3,"traffic":true},"fullsize":{"top":62,"acceleration":7.3,"braking":11.2,"wheelbase":2.94,"lock":0.55,"cornerGrip":11.4,"response":5.1,"slide":1.12,"bodyRoll":0.09,"passengers":3,"traffic":false},"police":{"top":65,"acceleration":8.2,"braking":12.8,"wheelbase":2.98,"lock":0.57,"cornerGrip":12.6,"response":6,"slide":1.03,"bodyRoll":0.073,"passengers":3,"traffic":false},"taxi":{"top":55,"acceleration":6.2,"braking":10.5,"wheelbase":2.98,"lock":0.57,"cornerGrip":10.8,"response":4.9,"slide":1.09,"bodyRoll":0.098,"passengers":3,"traffic":true},"wagon":{"top":53,"acceleration":6.2,"braking":10.7,"wheelbase":2.7,"lock":0.56,"cornerGrip":10.9,"response":5.3,"slide":1.05,"bodyRoll":0.096,"passengers":3,"traffic":true},"van":{"top":41,"acceleration":4.9,"braking":9.8,"wheelbase":2.85,"lock":0.53,"cornerGrip":9.7,"response":4.2,"slide":0.93,"bodyRoll":0.119,"passengers":6,"traffic":true},"truck":{"top":36,"acceleration":4,"braking":8.9,"wheelbase":3.08,"lock":0.51,"cornerGrip":8.9,"response":3.7,"slide":0.82,"bodyRoll":0.135,"passengers":1,"traffic":true},"classic":{"top":48,"acceleration":5.1,"braking":9.3,"wheelbase":2.69,"lock":0.55,"cornerGrip":9.6,"response":4.7,"slide":1.17,"bodyRoll":0.111,"passengers":3,"traffic":false},"wreck":{"top":21,"acceleration":3.1,"braking":7.8,"wheelbase":2.68,"lock":0.48,"cornerGrip":8,"response":3.6,"slide":1.03,"bodyRoll":0.12,"passengers":1,"traffic":false},"motorbike":{"top":61,"acceleration":8.6,"braking":13.1,"wheelbase":1.43,"lock":0.86,"cornerGrip":13.2,"response":8,"slide":0.6,"bodyRoll":0.04,"passengers":0,"traffic":false},"bmx":{"top":9,"acceleration":2.8,"braking":7.1,"wheelbase":1.09,"lock":0.86,"cornerGrip":9,"response":7,"slide":0.7,"bodyRoll":0.04,"passengers":0,"traffic":false},"ray93":{"top":54,"acceleration":6.4,"braking":11.3,"wheelbase":2.43,"lock":0.6,"cornerGrip":12.0,"response":6.4,"slide":0.92,"bodyRoll":0.08,"passengers":3,"traffic":false},"furbz95":{"top":60,"acceleration":7.2,"braking":11.4,"wheelbase":2.73,"lock":0.56,"cornerGrip":11.6,"response":5.6,"slide":1.0,"bodyRoll":0.085,"passengers":3,"traffic":false},"angel95":{"top":52,"acceleration":6.2,"braking":9.8,"wheelbase":3.59,"lock":0.5,"cornerGrip":9.8,"response":4.4,"slide":0.85,"bodyRoll":0.12,"passengers":3,"traffic":false},"tcup93":{"top":55,"acceleration":6.6,"braking":11.6,"wheelbase":2.46,"lock":0.61,"cornerGrip":12.2,"response":6.6,"slide":0.9,"bodyRoll":0.07,"passengers":3,"traffic":false},"swat04":{"top":46,"acceleration":5.6,"braking":9.5,"wheelbase":3.38,"lock":0.5,"cornerGrip":9.4,"response":4.0,"slide":0.85,"bodyRoll":0.12,"passengers":3,"traffic":false},"coupe":{"top":64,"acceleration":8.2,"braking":13,"wheelbase":2.59,"lock":0.622,"cornerGrip":13.4,"response":7.1,"slide":1.16,"bodyRoll":0.064,"passengers":1,"traffic":true},"pickup":{"top":52,"acceleration":6.35,"braking":11.4,"wheelbase":3.22,"lock":0.542,"cornerGrip":10.9,"response":5.4,"slide":1.19,"bodyRoll":0.116,"passengers":1,"traffic":true},"trail":{"top":53,"acceleration":6.1,"braking":11.75,"wheelbase":2.88,"lock":0.559,"cornerGrip":10.85,"response":5.5,"slide":1.06,"bodyRoll":0.112,"passengers":4,"traffic":true},"estate":{"top":57,"acceleration":6.7,"braking":12,"wheelbase":2.75,"lock":0.574,"cornerGrip":11.6,"response":6.1,"slide":0.95,"bodyRoll":0.086,"passengers":4,"traffic":true},"compact":{"top":55,"acceleration":7.6,"braking":12.4,"wheelbase":2.47,"lock":0.63,"cornerGrip":12.95,"response":7.5,"slide":0.91,"bodyRoll":0.068,"passengers":1,"traffic":true},"sunset":{"top":61,"acceleration":8.86,"braking":10.6,"wheelbase":2.882,"lock":0.56,"cornerGrip":10.44,"response":5.88,"slide":1.385,"bodyRoll":0.104,"passengers":1,"traffic":true},"breeze":{"top":50.5,"acceleration":5.87,"braking":11.35,"wheelbase":3.042,"lock":0.545,"cornerGrip":11.25,"response":5.49,"slide":0.96,"bodyRoll":0.105,"passengers":4,"traffic":true}},"weapons":{"slots":[["fist"],["bat","knife"],["pistol"],["ak","shotgun"],["sniper"],["rpg","flame"]],"weapons":{"fist":{"name":"Fists","kind":"fist","slot":0},"bat":{"name":"Baseball Bat","kind":"melee","slot":1,"moves":["BatSwing","BatSwing2"]},"knife":{"name":"Knife","kind":"melee","slot":1,"moves":["KnifeSlash","KnifeStab"]},"pistol":{"name":"Pistol","kind":"gun","slot":2,"mag":12,"ammo":96,"rate":0.16,"auto":false,"dmg":34,"range":70,"spread":0.012,"pellets":1,"reload":1.3,"push":1.2,"snd":"pistol","flash":0.32},"ak":{"name":"Assault Rifle","kind":"gun","slot":3,"mag":30,"ammo":240,"rate":0.1,"auto":true,"dmg":26,"range":90,"spread":0.022,"pellets":1,"reload":2,"push":1.6,"snd":"rifle","flash":0.45},"shotgun":{"name":"Pump Shotgun","kind":"gun","slot":3,"mag":8,"ammo":48,"rate":0.85,"auto":false,"dmg":16,"range":28,"spread":0.075,"pellets":8,"reload":2.4,"push":3.5,"snd":"shotgun","flash":0.65},"sniper":{"name":"Sniper Rifle","kind":"gun","slot":4,"mag":5,"ammo":30,"rate":1.25,"auto":false,"dmg":220,"range":330,"spread":0,"pellets":1,"reload":2.6,"push":2.5,"snd":"sniper","flash":0.5,"scope":true},"rpg":{"name":"Rocket Launcher","kind":"rocket","slot":5,"mag":1,"ammo":8,"rate":0.6,"reload":2.2,"recoil":1.5,"range":200},"flame":{"name":"Flamethrower","kind":"flame","slot":5,"mag":450,"ammo":0,"rate":0,"reload":0,"recoil":0.05,"range":7.5}}},"civilians":["cardigan","cherry_coat","denim_shirt","courier","varsity","field_vest"],"activities":{"races":[{"id":"midtown-block-circuit","name":"Midtown Block Circuit","type":"race","radius":9,"points":[[2820.0,40.29,-487.5],[2824.0,40.29,-487.5],[2828.0,40.3,-487.5],[2831.99,40.31,-487.5],[2835.99,40.32,-487.5],[2839.99,40.33,-487.5],[2843.99,40.34,-487.5],[2847.98,40.34,-487.5],[2851.98,40.35,-487.5],[2855.98,40.36,-487.5],[2859.98,40.37,-487.5],[2863.97,40.38,-487.5],[2867.97,40.39,-487.5],[2871.97,40.39,-487.5],[2875.97,40.4,-487.5],[2879.96,40.41,-487.5],[2883.96,40.42,-487.5],[2887.96,40.43,-487.5],[2891.96,40.44,-487.5],[2895.95,40.44,-487.5],[2899.95,40.45,-487.5],[2903.95,40.46,-487.5],[2907.95,40.47,-487.5],[2911.94,40.48,-487.5],[2915.94,40.49,-487.5],[2919.94,40.49,-487.51],[2923.93,40.49,-487.72],[2927.87,40.45,-488.35],[2931.82,40.41,-489.02],[2935.8,40.38,-489.33],[2939.8,40.35,-489.4],[2943.79,40.32,-489.42],[2945.49,40.31,-486.64],[2945.5,40.32,-482.65],[2945.5,40.34,-478.65],[2945.5,40.35,-474.65],[2945.5,40.36,-470.65],[2945.5,40.37,-466.66],[2945.5,40.38,-462.66],[2945.46,40.39,-458.66],[2945.0,40.4,-454.7],[2944.23,40.4,-450.77],[2943.63,40.4,-446.82],[2943.5,40.41,-442.83],[2943.5,40.41,-438.83],[2943.5,40.42,-434.83],[2943.5,40.43,-430.83],[2943.5,40.43,-426.84],[2943.5,40.44,-422.84],[2943.5,40.44,-418.84],[2943.5,40.45,-414.84],[2943.5,40.46,-410.85],[2943.5,40.46,-406.85],[2943.5,40.47,-402.85],[2943.5,40.48,-398.85],[2943.5,40.48,-394.86],[2943.5,40.49,-390.86],[2943.5,40.49,-386.86],[2943.33,40.51,-382.87],[2942.66,40.54,-378.93],[2941.91,40.58,-375.0],[2941.53,40.61,-371.03],[2941.5,40.62,-367.03],[2941.5,40.63,-363.03],[2941.5,40.65,-359.04],[2941.5,40.66,-355.04],[2941.5,40.68,-351.04],[2941.5,40.69,-347.04],[2941.5,40.7,-343.05],[2941.5,40.72,-339.05],[2941.5,40.73,-335.05],[2941.5,40.74,-331.05],[2941.5,40.76,-327.06],[2941.5,40.77,-323.06],[2941.49,40.79,-319.06],[2939.47,40.78,-316.53],[2935.48,40.76,-316.5],[2931.48,40.74,-316.5],[2927.48,40.72,-316.5],[2923.48,40.7,-316.5],[2919.49,40.68,-316.5],[2915.49,40.65,-316.5],[2911.49,40.63,-316.5],[2907.49,40.61,-316.5],[2903.5,40.59,-316.5],[2899.5,40.57,-316.5],[2895.5,40.55,-316.5],[2891.5,40.53,-316.5],[2887.51,40.51,-316.5],[2883.51,40.49,-316.5],[2879.51,40.46,-316.5],[2875.51,40.44,-316.5],[2871.52,40.42,-316.5],[2867.52,40.4,-316.5],[2863.52,40.38,-316.5],[2859.52,40.36,-316.5],[2855.52,40.34,-316.5],[2851.53,40.32,-316.5],[2847.53,40.29,-316.5],[2843.53,40.27,-316.5],[2839.53,40.25,-316.5],[2835.54,40.23,-316.5],[2831.54,40.21,-316.5],[2827.54,40.19,-316.5],[2823.54,40.17,-316.5],[2819.55,40.15,-316.5],[2815.55,40.13,-316.5],[2811.55,40.1,-316.5],[2807.55,40.08,-316.5],[2803.56,40.06,-316.5],[2799.56,40.04,-316.5],[2795.56,40.02,-316.5],[2791.56,40.0,-316.5],[2787.57,39.98,-316.5],[2783.57,39.96,-316.5],[2779.57,39.93,-316.5],[2775.58,39.91,-316.61],[2774.5,39.91,-320.01],[2774.5,39.92,-324.01],[2774.5,39.92,-328.01],[2774.5,39.93,-332.01],[2774.5,39.94,-336.0],[2774.5,39.94,-340.0],[2774.5,39.95,-344.0],[2774.5,39.95,-348.0],[2774.5,39.96,-351.99],[2774.5,39.97,-355.99],[2774.5,39.97,-359.99],[2774.5,39.98,-363.99],[2774.5,39.99,-367.98],[2774.51,39.99,-371.98],[2774.78,40.0,-375.97],[2775.51,40.0,-379.9],[2776.22,40.0,-383.83],[2776.49,40.0,-387.81],[2776.5,40.01,-391.81],[2776.5,40.02,-395.81],[2776.5,40.02,-399.81],[2776.5,40.03,-403.8],[2776.5,40.04,-407.8],[2776.5,40.04,-411.8],[2776.5,40.05,-415.8],[2776.5,40.05,-419.79],[2776.5,40.06,-423.79],[2776.5,40.07,-427.79],[2776.5,40.07,-431.79],[2776.5,40.08,-435.78],[2776.5,40.09,-439.78],[2776.5,40.09,-443.78],[2776.56,40.1,-447.78],[2777.09,40.13,-451.74],[2777.85,40.17,-455.66],[2778.4,40.2,-459.62],[2778.5,40.2,-463.61],[2778.5,40.2,-467.61],[2778.5,40.2,-471.61],[2778.5,40.2,-475.6],[2778.5,40.2,-479.6],[2778.54,40.2,-483.6],[2780.09,40.2,-487.15],[2784.02,40.21,-487.5],[2788.02,40.22,-487.5],[2792.02,40.23,-487.5],[2796.01,40.24,-487.5],[2800.01,40.24,-487.5],[2804.01,40.25,-487.5],[2808.01,40.26,-487.5],[2812.0,40.27,-487.5],[2816.0,40.28,-487.5],[2820.0,40.29,-487.5]],"gates":[19,39,58,77,96,116,135,154,169],"lengthMeters":673,"startHeading":1.5708,"rivalStartPoint":2,"rivals":["angel","los"]},{"id":"us131-southbound-trial","name":"US-131 Southbound Time Trial","type":"timeTrial","radius":14,"points":[[-232.5,10.2,-1805.52],[-233.0,10.2,-1800.58],[-233.0,10.2,-1795.6],[-233.0,10.2,-1790.62],[-233.0,10.2,-1785.63],[-233.0,10.2,-1780.65],[-233.0,10.2,-1775.67],[-233.0,10.2,-1770.68],[-233.0,10.2,-1765.7],[-233.0,10.2,-1760.72],[-233.0,10.2,-1755.73],[-233.44,10.2,-1750.79],[-234.42,10.2,-1745.91],[-235.0,10.2,-1740.98],[-235.0,10.2,-1736.0],[-235.0,10.2,-1731.01],[-235.0,10.2,-1726.03],[-235.0,10.2,-1721.05],[-235.0,10.2,-1716.06],[-235.0,10.2,-1711.08],[-235.0,10.2,-1706.1],[-235.0,10.2,-1701.11],[-235.0,10.2,-1696.13],[-235.36,10.2,-1691.18],[-236.34,10.2,-1686.29],[-237.0,10.2,-1681.38],[-237.0,10.2,-1676.39],[-237.0,10.2,-1671.41],[-237.0,10.2,-1666.43],[-237.0,10.2,-1661.44],[-237.0,10.2,-1656.46],[-237.0,10.2,-1651.47],[-237.0,10.2,-1646.49],[-237.0,10.2,-1641.51],[-237.0,10.2,-1636.52],[-237.29,10.2,-1631.57],[-238.26,10.2,-1626.68],[-239.0,10.2,-1621.77],[-239.0,10.2,-1616.79],[-239.0,10.2,-1611.8],[-239.0,10.2,-1606.82],[-239.0,10.2,-1601.84],[-239.0,10.2,-1596.85],[-239.0,10.2,-1591.87],[-239.0,10.2,-1586.89],[-239.0,10.2,-1581.9],[-239.0,10.2,-1576.92],[-239.21,10.2,-1571.96],[-240.19,10.2,-1567.07],[-241.0,10.2,-1562.17],[-241.0,10.2,-1557.18],[-241.0,10.2,-1552.2],[-241.0,10.2,-1547.22],[-241.0,10.2,-1542.23],[-241.0,10.2,-1537.25],[-241.0,10.2,-1532.27],[-241.0,10.2,-1527.28],[-241.0,10.2,-1522.3],[-241.0,10.2,-1517.31],[-241.13,10.2,-1512.34],[-242.11,10.2,-1507.46],[-243.0,10.2,-1502.56],[-243.0,10.2,-1497.58],[-243.0,10.21,-1492.6],[-243.0,10.21,-1487.61],[-243.0,10.21,-1482.63],[-243.0,10.22,-1477.64],[-243.0,10.22,-1472.66],[-243.0,10.22,-1467.68],[-243.0,10.23,-1462.69],[-243.0,10.23,-1457.71],[-243.0,10.23,-1452.73],[-243.0,10.24,-1447.74],[-243.0,10.24,-1442.76],[-243.0,10.24,-1437.78],[-243.0,10.25,-1432.79],[-243.0,10.25,-1427.81],[-243.0,10.25,-1422.83],[-243.0,10.26,-1417.84],[-243.0,10.26,-1412.86],[-243.0,10.26,-1407.88],[-243.0,10.27,-1402.89],[-243.0,10.27,-1397.91],[-243.0,10.27,-1392.92],[-243.0,10.28,-1387.94],[-243.0,10.28,-1382.96],[-243.0,10.28,-1377.97],[-243.0,10.29,-1372.99],[-243.0,10.29,-1368.01],[-243.0,10.29,-1363.02],[-243.0,10.3,-1358.04],[-243.0,10.3,-1353.06],[-243.0,10.3,-1348.07],[-243.0,10.31,-1343.09],[-243.0,10.31,-1338.11],[-243.0,10.31,-1333.12],[-243.0,10.32,-1328.14],[-243.0,10.32,-1323.15],[-243.0,10.32,-1318.17],[-243.0,10.33,-1313.19],[-243.0,10.33,-1308.2],[-243.0,10.33,-1303.22],[-243.0,10.34,-1298.24],[-243.0,10.34,-1293.25],[-243.0,10.34,-1288.27],[-243.0,10.35,-1283.29],[-243.0,10.35,-1278.3],[-243.0,10.35,-1273.32],[-243.0,10.36,-1268.34],[-243.0,10.36,-1263.35],[-243.0,10.36,-1258.37],[-243.0,10.37,-1253.39],[-243.0,10.37,-1248.4],[-243.0,10.37,-1243.42],[-243.0,10.38,-1238.43],[-243.0,10.38,-1233.45],[-243.0,10.38,-1228.47],[-243.0,10.39,-1223.48],[-243.0,10.39,-1218.5],[-243.0,10.39,-1213.52],[-243.0,10.4,-1208.53],[-243.0,10.4,-1203.55],[-243.0,10.4,-1198.57],[-243.0,10.41,-1193.58],[-243.0,10.41,-1188.6],[-243.0,10.41,-1183.62],[-243.0,10.42,-1178.63],[-243.0,10.42,-1173.65],[-243.0,10.42,-1168.67],[-243.0,10.43,-1163.68],[-243.0,10.43,-1158.7],[-243.0,10.43,-1153.71],[-243.0,10.44,-1148.73],[-243.0,10.44,-1143.75],[-243.0,10.44,-1138.76],[-243.0,10.45,-1133.78],[-243.0,10.45,-1128.8],[-243.0,10.45,-1123.81],[-243.0,10.45,-1118.83],[-243.0,10.46,-1113.85],[-243.0,10.46,-1108.86],[-243.0,10.46,-1103.88],[-243.0,10.47,-1098.9],[-243.0,10.47,-1093.91],[-243.0,10.47,-1088.93],[-243.0,10.48,-1083.95],[-243.0,10.48,-1078.96],[-243.0,10.48,-1073.98],[-243.0,10.49,-1068.99],[-243.0,10.49,-1064.01],[-243.0,10.49,-1059.03],[-243.0,10.5,-1054.04],[-243.54,10.5,-1049.14],[-244.81,10.5,-1044.33],[-244.88,10.5,-1039.35],[-244.95,10.5,-1034.37],[-245.45,10.5,-1029.45],[-246.81,10.5,-1024.66],[-247.14,10.51,-1019.68],[-247.48,10.53,-1014.71],[-247.81,10.54,-1009.74],[-248.14,10.56,-1004.77],[-248.48,10.57,-999.79],[-248.81,10.58,-994.82],[-249.14,10.6,-989.85],[-250.26,10.6,-985.01],[-250.88,10.6,-980.1],[-251.03,10.6,-975.11],[-251.17,10.6,-970.13],[-251.88,10.6,-965.21],[-252.76,10.6,-960.31],[-253.65,10.6,-955.4],[-254.53,10.6,-950.5],[-255.09,10.59,-945.55],[-255.51,10.57,-940.58],[-255.93,10.55,-935.62],[-256.35,10.53,-930.65],[-256.77,10.51,-925.69],[-258.73,10.5,-921.51],[-262.51,10.5,-918.26],[-264.78,10.5,-914.11],[-265.83,10.5,-909.24],[-266.89,10.5,-904.37],[-267.94,10.5,-899.5],[-268.99,10.5,-894.62],[-270.04,10.5,-889.75],[-271.1,10.5,-884.88],[-272.15,10.5,-880.01],[-273.11,10.5,-875.12],[-273.93,10.5,-870.21],[-274.75,10.5,-865.29],[-274.96,10.5,-860.31],[-275.12,10.5,-855.33],[-275.88,10.5,-850.44],[-276.85,10.5,-845.58],[-277.01,10.5,-840.6],[-277.18,10.5,-835.62],[-278.33,10.5,-830.78],[-278.9,10.5,-825.86],[-279.07,10.5,-820.88],[-279.48,10.5,-815.94],[-280.77,10.5,-811.12],[-281.16,10.48,-806.16],[-281.54,10.47,-801.19],[-281.91,10.45,-796.22],[-282.28,10.44,-791.25],[-282.65,10.42,-786.28],[-283.03,10.41,-781.31],[-283.89,10.4,-776.42],[-284.84,10.4,-771.56],[-284.98,10.4,-766.58],[-285.13,10.4,-761.59],[-285.82,10.4,-756.69],[-286.81,10.4,-751.84],[-286.83,10.4,-746.85],[-286.86,10.4,-741.87],[-286.89,10.4,-736.89],[-286.92,10.4,-731.9],[-286.94,10.4,-726.92],[-286.97,10.4,-721.94],[-287.01,10.4,-716.95],[-287.99,10.4,-712.07],[-288.96,10.4,-707.18],[-289.0,10.39,-702.2],[-289.0,10.39,-697.22],[-289.0,10.38,-692.23],[-289.0,10.37,-687.25],[-289.0,10.37,-682.27],[-289.0,10.36,-677.28],[-289.0,10.35,-672.3],[-289.0,10.34,-667.32],[-289.0,10.34,-662.33],[-289.0,10.33,-657.35],[-289.0,10.32,-652.37],[-289.0,10.32,-647.38],[-289.0,10.31,-642.4],[-289.0,10.3,-637.41],[-289.56,10.3,-632.49],[-290.66,10.3,-627.63],[-290.91,10.3,-622.67],[-291.0,10.25,-617.68],[-290.92,10.25,-612.7],[-290.43,10.25,-607.77],[-289.0,10.25,-603.0]],"gates":[34,68,102,136,170,204,243],"lengthMeters":1211,"startHeading":-3.03986}],"racers":{"angel":{"habit":"brakes early, turns in tight and is first back on the power","lateralGrip":5.4,"topSpeed":20.0,"brake":3.4,"accel":4.8,"line":-0.5,"brakeEarly":4,"inside":0.5,"wide":0},"los":{"habit":"brakes late and hard, swings wide through every corner and is slow to straighten up","lateralGrip":4.8,"topSpeed":19.5,"brake":6.5,"accel":2.05,"line":4.0,"brakeEarly":0,"inside":0,"wide":2.2}}},"jobs":[{"id":"taxi-fares","label":"Taxi fares","type":"passengerFare","available":false,"vehicle":"taxi","minDistance":320,"maxDistance":850,"pace":8.5,"timeAllowance":25,"basePay":12,"perMetre":0.03,"timeBonus":0.5}],"props":{"hydrant":{"speed":5},"mailbox":{"speed":1.5},"fence":{"speed":6},"lamp":{"speed":10},"glass":{"speed":4},"sign":{"speed":1.1},"bin":{"speed":2}},"lighting":{"sunset":{"sun":[-0.78,0.2,0.28],"sunCol":[1.1,0.76,0.5],"zen":[0.36,0.38,0.6],"hor":[0.97,0.62,0.48],"fog":[0.79,0.6,0.55],"fogD":0.0016129032258064516,"sky":[0.56,0.57,0.68],"gnd":[0.3,0.25,0.21],"tint":[1.03,0.98,0.91],"night":0,"snow":0},"noon":{"sun":[0.35,0.86,0.22],"sunCol":[1.05,1,0.9],"zen":[0.36,0.56,0.84],"hor":[0.78,0.82,0.84],"fog":[0.74,0.78,0.8],"fogD":0.0014285714285714286,"sky":[0.62,0.7,0.82],"gnd":[0.38,0.34,0.28],"tint":[1,1,0.97],"night":0,"snow":0},"night":{"sun":[0.3,0.6,-0.45],"sunCol":[0.3,0.34,0.5],"zen":[0.03,0.05,0.12],"hor":[0.21,0.15,0.14],"fog":[0.19,0.14,0.14],"fogD":0.0019230769230769232,"sky":[0.33,0.33,0.47],"gnd":[0.42,0.24,0.1],"tint":[1.05,0.95,0.85],"night":1,"snow":0},"winter":{"sun":[-0.45,0.32,0.5],"sunCol":[0.85,0.86,0.92],"zen":[0.58,0.62,0.68],"hor":[0.84,0.86,0.88],"fog":[0.82,0.84,0.87],"fogD":0.002777777777777778,"sky":[0.75,0.78,0.84],"gnd":[0.55,0.55,0.58],"tint":[0.95,0.98,1.04],"night":0,"snow":1}},"heist":[{"id":"fulton_signal","colorName":"Brick red","hex":"#b64d42","pattern":"stripes","patternName":"signal stripes","shape":"square","name":"Fulton Signal"},{"id":"river_iron","colorName":"Steel blue","hex":"#66869d","pattern":"rivets","patternName":"rivet dots","shape":"circle","name":"River Iron"},{"id":"leonard_lanterns","colorName":"Brass gold","hex":"#d8b568","pattern":"lattice","patternName":"lantern lattice","shape":"diamond","name":"Leonard Lanterns"},{"id":"division_static","colorName":"Dusty violet","hex":"#a180b4","pattern":"static","patternName":"static zigzag","shape":"triangle","name":"Division Static"}],"home":{"x":-519.99,"z":2686.27,"name":"Polvo's house \u00b7 Sheridan"}};


;/* @street-part world.js */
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
    // Wired utility poles share the lamp artwork system. They never detach.
    // Ignore temporary knockdowns in older saves so the wires have supports.
    if(prop.variant==='upole'||prop.variant==='packwood')return false;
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
    if(foe&&distance<1.85&&member.cooldown===0){ops.swing?.(p,foe);member.pending={target:foe,time:.2};member.cooldown=1.2;}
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


;/* @street-part activities.js */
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


;/* @street-part fence-vault.js */
const GRFence = (() => {
  // Only skip the same fence line when the player's footprint straddles a panel joint.
  function same(a,b) {
    if(!a||!b)return false;
    if(a===b)return true;
    if(!a.fence || a.fence!==b.fence || Math.abs(Math.sin(a.h-b.h))>.075)return false;
    return Math.abs((b.x-a.x)*Math.cos(a.h)+(b.z-a.z)*Math.sin(a.h))<.20 &&
      Math.hypot(b.x-a.x,b.z-a.z)<a.hl+b.hl+.6;
  }
  // Project the measured shoe and hip envelope of Polvo's Vault clip onto the panel normal.
  // Local +Z is forward. The mesh measures -0.33..0.54m fore/aft and ±0.52m across.
  function fenceReach(p,fx,fz){
    const cosine=Math.min(1,Math.abs(fx*Math.cos(p.h)+fz*Math.sin(p.h)));
    if(cosine<.54)return null;
    const across=.55*Math.sqrt(1-cosine*cosine)/cosine,post=.065/cosine;
    return {front:.57+across+post,back:.37+across+post};
  }
  function plan(actor,groundAt,wall,propAt,headClear) {
    const fx=Math.sin(actor.h),fz=-Math.cos(actor.h),y=actor.y||0;
    let barrier=null,reach=null,entry=0,exit=0,d=0,ground=y;
    for(let j=0;j<=52;j++){
      d=j*.10;const x=actor.x+d*fx,z=actor.z+d*fz;
      ground=groundAt(x,z,y);
      if(ground==null||Math.abs(ground-y)>.55||wall(x,z,ground))return null;
      const p=propAt(x,z,ground);
      if(p){
        if(!barrier){
          if(!p.hurdle || j===0 || d>1.75 || p.top>2.04 || Math.abs((p.y??ground)-ground)>.55)return null;
          barrier=p;entry=d;
          if(p.fence){reach=fenceReach(p,fx,fz);if(!reach)return null;}
        }
        if(!same(p,barrier))return null;
        exit=d;
      }
      if(barrier&&d-exit>=Math.max(.83,(reach?.back||0)+.28))break;
    }
    if(!barrier||d-exit<.8||exit-entry>1.65)return null;
    // Sample the whole runner and the head's path before starting the animation.
    const apex=Math.min(.78,Math.max(.22,(entry+exit)*.5/d));
    const v={x:actor.x,y,z:actor.z,ex:actor.x+fx*d,ey:ground,ez:actor.z+fz*d,prop:barrier,
      lift:barrier.top+.15,age:0,apex,duration:.46+d*.074+barrier.top*.14,speed:Math.max(0,actor.v||0)};
    if(reach){
      v.takeoff=Math.max(0,(entry-.11-reach.front)/d);
      v.descent=Math.min(1,(exit+.11+reach.back)/d);
      v.crest=(barrier.y??ground)+barrier.top+.12;v.apex=.5;
      const gap=Math.abs((v.x-barrier.x)*Math.cos(barrier.h)+(v.z-barrier.z)*Math.sin(barrier.h))-barrier.hw;
      v.gather=Math.max(0,Math.min(1,(.92-gap)/.50));
      const left=v.takeoff/.32,middle=(v.descent-v.takeoff)/.36,right=(1-v.descent)/.32;
      v.enterRate=2*left*middle/(left+middle||1);v.leaveRate=2*middle*right/(middle+right||1);
    }
    const samples=Math.ceil(d/.065),half=reach?.55:.22;
    for(let j=0;j<=samples;j++){
      const t=j/samples,a=advance(v,t),x=v.x+(v.ex-v.x)*a,z=v.z+(v.ez-v.z)*a,base=y+(ground-y)*a;
      for(const side of [-half,0,half]){
        const xx=x-fz*side,zz=z+fx*side,other=propAt(xx,zz,base,barrier);
        if(wall(xx,zz,base)||(other&&!same(other,barrier))||(j===samples&&other))return null;
      }
      if(headClear&&!headClear(x,z,base,base+height(v,t)+1.72))return null;
    }
    return v;
  }
  function segment(a,b,da,db,t) {
    const eased=t*t*(3-2*t);
    return a+(b-a)*eased+t*(1-t)*((1-t)*da-t*db);
  }
  function advance(v,t){
    if(v.takeoff==null)return t;
    if(t<.32)return segment(0,v.takeoff,v.takeoff,v.enterRate*.32,t/.32);
    if(t>.68)return segment(v.descent,1,v.leaveRate*.32,1-v.descent,(t-.68)/.32);
    return segment(v.takeoff,v.descent,v.enterRate*.36,v.leaveRate*.36,(t-.32)/.36);
  }
  function height(v,t){
    if(v.takeoff!=null){
      if(t<=0||t>=1)return 0;
      const a=advance(v,t),base=v.y+(v.ey-v.y)*a;
      const phase=Math.min(1,t/.32,(1-t)/.32);
      return (v.crest-base)*Math.sin(phase*Math.PI*.5)+.035*Math.sin(t*Math.PI)**2;
    }
    const phase=t<v.apex?t/v.apex:(1-t)/(1-v.apex);
    return v.lift*Math.sin(Math.max(0,Math.min(1,phase))*Math.PI*.5);
  }
  // Overhead uses the same authored panels as the 3D neighborhood batches.
  function overhead(keys){
    const available=new Set(keys),tiles=new Map(),bins=new Map(),pending=new Map();
    let cx=Infinity,cz=Infinity;
    const bin=(x,z)=>Math.floor(x/20)+','+Math.floor(z/20);
    function remove(key,record){
      for(const [k,p] of record.refs){const a=bins.get(k);if(!a)continue;
        const i=a.indexOf(p);if(i>=0)a.splice(i,1);if(!a.length)bins.delete(k);}
      tiles.delete(key);
    }
    function load(tx,tz){
      const key=tx+'_'+tz;
      if(pending.has(key))return pending.get(key);
      if(!available.has(key)||tiles.has(key))return Promise.resolve();
      const task=fetchTile(tx,tz).finally(()=>pending.delete(key));
      pending.set(key,task);return task;
    }
    async function ensureAt(x,z,radius){
      const coords=[];
      for(let tx=Math.floor((x-radius)/1000);tx<=Math.floor((x+radius)/1000);tx++)
        for(let tz=Math.floor((z-radius)/1000);tz<=Math.floor((z+radius)/1000);tz++)coords.push([tx,tz]);
      await Promise.all(coords.map(([tx,tz])=>load(tx,tz)));
      return coords.every(([tx,tz])=>!available.has(tx+'_'+tz)||tiles.has(tx+'_'+tz));
    }
    async function fetchTile(tx,tz){
      const key=tx+'_'+tz;if(!available.has(key)||tiles.has(key))return;
      const tile={tx,tz,refs:[]};tiles.set(key,tile);
      try{
        const response=await fetch('aerial/fences/'+key+'.bin');if(!response.ok)throw Error();
        const a=new Int16Array(await response.arrayBuffer());if(tiles.get(key)!==tile)return;
        for(let i=0;i<a.length;i+=6){
          const sx=tx*1000+a[i]/10,sz=tz*1000+a[i+1]/10,dx=a[i+2]/10,dz=a[i+3]/10;
          const x=sx+dx/2,z=sz+dz/2,top=a[i+4]/100,id=a[i+5],fence=['chain','picket','privacy'][id];
          if(GRRooseveltRoads.fence(sx,sz,dx,dz)||window.GRDowntownDetail?.cutsSegment(sx,sz,sx+dx,sz+dz)||window.GRRooseveltRetirement.cutsSegment(sx,sz,sx+dx,sz+dz)||window.GRArenaRetire.cutsSegment(sx,sz,sx+dx,sz+dz)||window.GRMedicalClear.cutsSegment(sx,sz,sx+dx,sz+dz)||window.GRHallFactories?.clearHood("fence_"+fence,sx,sz,Math.atan2(-dz,dx),Math.hypot(dx,dz)))continue;
          const p={x,z,sx,sz,ex:sx+dx,ez:sz+dz,h:Math.atan2(dx,-dz),hl:Math.hypot(dx,dz)/2,hw:.14,
            fence,top,hurdle:top<=2.04,fx:0,fz:0};
          p.fx=Math.sin(p.h);p.fz=-Math.cos(p.h);
          const k=bin(x,z);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(p);tile.refs.push([k,p]);
        }
      }catch{if(tiles.get(key)===tile)tiles.delete(key);}
    }
    function stream(x,z){
      const i=Math.floor(x/200),j=Math.floor(z/200);if(i===cx&&j===cz)return;
      cx=i;cz=j;
      for(const [k,rec] of tiles)if(Math.abs(x-(rec.tx*1000+500))>1720||Math.abs(z-(rec.tz*1000+500))>1720)remove(k,rec);
      for(let tx=Math.floor((x-250)/1000);tx<=Math.floor((x+250)/1000);tx++)
        for(let tz=Math.floor((z-250)/1000);tz<=Math.floor((z+250)/1000);tz++)load(tx,tz);
    }
    function each(x,z,rx,rz,fn){
      for(let i=Math.floor((x-rx-7)/20);i<=Math.floor((x+rx+7)/20);i++)
        for(let j=Math.floor((z-rz-7)/20);j<=Math.floor((z+rz+7)/20);j++){
          const a=bins.get(i+','+j);if(a)for(const p of a){if(GRPropEffects.fenceHidden(p))continue;const v=fn(p);if(v)return v;}
        }
      return null;
    }
    function hit(x,z,r=0,skip=null){return each(x,z,r,r,p=>{
      if(p===skip)return;const dx=x-p.x,dz=z-p.z;
      if(Math.abs(dx*p.fx+dz*p.fz)<p.hl+r&&Math.abs(-dx*p.fz+dz*p.fx)<p.hw+r)return p;
    });}
    function draw(ctx,x,z,rx,rz){
      ctx.lineCap='round';
      ctx.strokeStyle='#555448';ctx.lineWidth=.27;ctx.beginPath();
      each(x,z,rx,rz,p=>{ctx.moveTo(p.sx,p.sz);ctx.lineTo(p.ex,p.ez);});ctx.stroke();
      ctx.lineWidth=.12;ctx.strokeStyle='#d5c9a7';ctx.beginPath();
      each(x,z,rx,rz,p=>{if(p.fence==='chain')return;ctx.moveTo(p.sx,p.sz-.13);ctx.lineTo(p.ex,p.ez-.13);});ctx.stroke();
    }
    return {stream,hit,draw,ensureAt};
  }
  return {plan,advance,height,same,overhead};
})();

