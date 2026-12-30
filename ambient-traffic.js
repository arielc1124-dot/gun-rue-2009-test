// Close road wheels share the original car draw. Hub data is supplied only on a rolling mesh's VAO.
globalThis.GRWheelMotion=(()=>{
  const prepared=new WeakMap(),tau=Math.PI*2;
  function roll(state,pose,radius){
    if(!pose||!(radius>0))return 0;
    const dx=pose.x-state.wheelX,dz=pose.z-state.wheelZ;
    let angle=state.wheelAngle||0;
    if(dx*dx+dz*dz<25)angle=(angle+(dx*Math.sin(pose.h)-dz*Math.cos(pose.h))/radius)%tau;
    state.wheelX=pose.x;state.wheelZ=pose.z;state.wheelAngle=angle;
    return angle;
  }
  function roadRig(md){
    const groups=Array.from({length:4},()=>({keys:new Set(),lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity]}));
    const src=md.pos;
    for(const face of md.wheelFaces||[]){
      const start=(Math.abs(face)-1)*9;
      for(let j=start;j<start+9;j+=3){
        const v=src.slice(j,j+3),i=(v[2]<0?2:0)+(v[0]>0?1:0),g=groups[i];
        g.keys.add(v.join(','));
        for(let k=0;k<3;k++){g.lo[k]=Math.min(g.lo[k],v[k]);g.hi[k]=Math.max(g.hi[k],v[k]);}
      }
    }
    if(groups.some(g=>!g.keys.size))return null;
    const owners=new Map(),hubs=groups.map((g,i)=>{
      for(const key of g.keys)owners.set(key,i);
      const center=g.lo.map((v,k)=>(v+g.hi[k])*.5);
      return {x:center[0],y:center[1],z:center[2],index:i,side:i%2?1:-1,
        outer:i%2?g.hi[0]:g.lo[0],r:(g.hi[1]-g.lo[1])*.5};
    });
    // Original close car construction subdivides each source triangle into four independent triangles.
    const ranges=[];
    for(let v=0;v<src.length;v+=9){
      const a=owners.get(src.slice(v,v+3).join(','));
      if(a===undefined||owners.get(src.slice(v+3,v+6).join(','))!==a||owners.get(src.slice(v+6,v+9).join(','))!==a)continue;
      ranges.push({first:v/9*12,end:(v/9+1)*12,hub:hubs[a]});
    }
    return {hubs,ranges};
  }
  function addHardware(g,h,style){
    const start=g.M.length,side=h.side,r=h.r,cy=h.y,cz=h.z;
    const diskMaterial=style==='work'?48:52,spokes=style==='classic'?5:style==='work'?6:5;
    // The two sides have separate seating angles. Physical angular velocity about local +X is identical.
    const seat=[.22,1.37,.73,2.14][h.index%4]+(style==='classic'?.28:0);
    const v=(radius,a,depth)=>[h.outer+side*depth,cy+radius*r*Math.cos(a+seat),cz+radius*r*Math.sin(a+seat)];
    function face(points,material){
      const first=g.M.length;if(side<0)points.reverse();
      for(const p of points){g.P.push(...p);g.M.push(material);g.U.push(0,0);g.O.push(0);}
      for(let i=1;i<points.length-1;i++)g.I.push(first,first+i,first+i+1);
    }
    // A recessed hub, polished lip and broad tapered spokes remain distinct at the chase camera's scale.
    const ring=style==='work'?.60:.66;
    // Leave the existing painted rotor, spoke recesses and tire visible between the raised pieces.
    for(let i=0;i<20;i++){
      const a=tau*i/20,b=tau*(i+1)/20;
      face([v(ring,a,.014),v(ring+.038,a,.022),v(ring+.038,b,.022),v(ring,b,.014)],diskMaterial);
    }
    for(let k=0;k<spokes;k++){
      const a=tau*k/spokes,edge=style==='work'?.082:.055;
      const root=v(.16,a-.085,.018),nub=v(.16,a+.085,.018);
      const tip=v(ring-.02,a+edge+.05,.018),outer=v(ring-.02,a-edge+.05,.018);
      const ridge=v(ring*.75,a+.037,.038);
      face([root,outer,ridge],diskMaterial);face([outer,tip,ridge],61);
      face([tip,nub,ridge],k===0?61:48);face([nub,root,ridge],diskMaterial);
    }
    // Small raised lug heads and a shallow hub retain the original finish on close inspection.
    const cap=[];for(let i=0;i<10;i++)cap.push(v(.105,tau*i/10,.032));face(cap,diskMaterial);
    for(let k=0;k<5;k++){
      const a=k*tau/5+.3,uy=.15*Math.cos(a+seat),uz=.15*Math.sin(a+seat),nut=[];
      for(let j=0;j<6;j++)nut.push([h.outer+side*.032,cy+r*(uy+.025*Math.cos(tau*j/6)),cz+r*(uz+.025*Math.sin(tau*j/6))]);
      face(nut,61);
    }
    // A visible rim balance weight and a small sidewall marking provide one asymmetric index per rotation.
    face([v(ring+.01,.33,.023),v(ring+.063,.33,.023),v(ring+.063,.76,.023),v(ring+.01,.76,.023)],61);
    face([v(.78,2.22,.008),v(.833,2.22,.008),v(.833,2.55,.008),v(.78,2.55,.008)],48);
    return {first:start,end:g.M.length,hub:h};
  }
  function prepare(original,rig,style){
    if(!rig)return original;
    const g={...original,P:original.P.slice(),M:original.M.slice(),U:original.U.slice(),O:original.O.slice(),I:original.I.slice()};
    const ranges=rig.ranges.slice();
    if(style!=='painted')for(const h of rig.hubs)ranges.push(addHardware(g,h,style));
    const axle=new Int16Array(g.M.length*4);
    for(const {first,end,hub:h} of ranges){
      const tuple=[Math.round(1000*h.x),Math.round(1000*h.y),Math.round(1000*h.z),20+h.index];
      for(let i=first;i<end;i++)axle.set(tuple,4*i);
    }
    g.wheelAxles=axle;return g;
  }
  function car(name,md,g){
    if(prepared.has(g))return prepared.get(g);
    // Polvo's sedan paints its own eight-spoke wheel (scripts/starter_car_bake.py); raised spokes on top of it clashed.
    const rig=roadRig(md),style=name==='fullsize'?'painted':name==='classic'?'classic':['van','truck','police','taxi'].includes(name)?'work':'alloy';
    const result=prepare(g,rig,style);prepared.set(g,result);return result;
  }
  function freight(g){
    const ranges=g.freightWheels||[];
    return prepare(g,{ranges,hubs:ranges.map(q=>q.hub)},'work');
  }
  // The signed center angle is the single-track angle used by the handling model.
  // Each front hub follows its own circle about the common instantaneous turn center.
  const dimensions={"wagon":[2.6396,0.71705,0.56],"sedan":[2.67415,0.7537,0.57],"hatch":[2.5838,0.70375,0.61],"van":[3.0274,0.8732,0.53],"cruiser":[2.9288,0.74725,0.55],"police":[2.9288,0.74725,0.57],"taxi":[2.9288,0.74725,0.57],"classic":[3.1658,0.73755,0.55],"truck":[2.82995,0.7866,0.51],"fullsize":[2.94,0.8,0.55],"ray93":[2.431,0.7275,0.6],"furbz95":[2.73,0.804,0.56],"angel95":[3.5945,0.847,0.5],"tcup93":[2.464,0.726,0.61],"swat04":[3.38,0.8915,0.5],"semi":[3.9,1.1,0.53]};
  function frontAngle(name,middle,right){
    const geometry=dimensions[name]||dimensions.sedan;
    const tan=Math.tan(middle),offset=(right?1:-1)*geometry[1]*tan/geometry[0];
    return Math.atan(tan/(1-offset));
  }
  function lock(name,speed){
    return (dimensions[name]||dimensions.sedan)[2]/(1+.026*Math.abs(speed||0));
  }
  function streetSteer(c,yaw,travel,dt){
    const dims=dimensions[c.model]||dimensions.sedan;
    const curvature=travel>.015?Math.atan(dims[0]*yaw/travel):0;
    const bound=lock(c.model,c.v),wanted=Math.max(-bound,Math.min(bound,curvature));
    c.frontTireYaw=(c.frontTireYaw||0)+(wanted-(c.frontTireYaw||0))*(1-Math.exp(-9*dt));
  }
  function overhead(ctx,c,angle,rear,hw,front,back,steer){
    const phase=[angle+.94,angle+.35,angle+rear+1.62,angle+rear+2.1];
    for(let i=0;i<4;i++){
      const side=i%2?1:-1,x=side*(hw-.045),z=i<2?-front*.60:back*.61;
      ctx.save();ctx.translate(x,z);
      if(i<2&&steer)ctx.rotate(frontAngle(c.model,steer,side>0));
      ctx.fillStyle='#242625';ctx.fillRect(-.089,-.29,.178,.58);
      ctx.fillStyle='#828581';ctx.fillRect(-.069,.21*Math.sin(phase[i])-.029,.138,.058);
      ctx.restore();
    }
  }
  const radius={"wagon":0.3302,"sedan":0.3335,"hatch":0.3333,"van":0.3773,"cruiser":0.3652,"police":0.3652,"taxi":0.3652,"classic":0.4551,"truck":0.4071,"fullsize":0.355,"ray93":0.2862,"furbz95":0.322,"angel95":0.388,"tcup93":0.2807,"swat04":0.4059};
  return {roll,roadRig,car,freight,overhead,radius,frontAngle,lock,streetSteer};
})();

// The tractor follows its road graph. Its trailer's fixed rear axle follows the physical hitch.
// Local +Z points forward in street meshes; world heading zero points towards negative Z.
globalThis.GRFreight=(()=>{
  const hitchBack=1.88, axleBack=9.25, centerBack=5.13, halfLength=5.63, halfWidth=1.23;
  function update(c,travel){
    const t=c.freight,hx=c.x-hitchBack*Math.sin(c.h),hz=c.z+hitchBack*Math.cos(c.h);
    const hy=c.y+hitchBack*Math.sin(c.pitch||0);
    if(!Number.isFinite(t.axleX)){
      t.axleX=hx-axleBack*Math.sin(c.h);t.axleZ=hz+axleBack*Math.cos(c.h);
      t.axleY=hy+axleBack*Math.sin(c.pitch||0);
    }
    const h=Math.atan2(hx-t.axleX,t.axleZ-hz),sx=Math.sin(h),cz=Math.cos(h);
    t.axleX=hx-axleBack*sx;t.axleZ=hz+axleBack*cz;
    t.axleY+=(hy-t.axleY)*(1-Math.exp(-travel/axleBack));
    t.h=h;t.pitch=Math.atan2(t.axleY-hy,axleBack);
    t.x=hx-centerBack*sx;t.z=hz+centerBack*cz;t.y=hy+(t.axleY-hy)*centerBack/axleBack;
  }
  function hit(t,x,z,y,pad){
    const dx=x-t.x,dz=z-t.z;
    if(Math.abs(dx)>halfLength+pad+1||Math.abs(dz)>halfLength+pad+1)return false;
    const s=Math.sin(t.h),c=Math.cos(t.h),forward=dx*s-dz*c;
    return Math.abs(forward)<=halfLength+pad&&Math.abs(dx*c+dz*s)<=halfWidth+pad&&
      (y==null||Math.abs(y-(t.y-forward*Math.sin(t.pitch)))<2.1);
  }
  function attach(c){c.hl=3.05;c.hw=1.14;c.freight={};update(c,0);}
  function mesh(kind){
    const g={P:[],M:[],U:[],O:[],I:[],parts:[]};
    const paint=56,glass=57,tire=58,head=59,tail=60,bright=61,steel=48,dark=49,alloy=52;
    function face(points,m){
      const k=g.M.length;
      for(const p of points){g.P.push(...p);g.M.push(m);g.U.push(0,0);g.O.push(0);}
      for(let i=1;i<points.length-1;i++)g.I.push(k,k+i,k+i+1);
    }
    function box(x,y,z,w,height,length,m){
      const a=w/2,b=height/2,d=length/2;
      const p=[[-a,-b,-d],[a,-b,-d],[a,-b,d],[-a,-b,d],[-a,b,-d],[a,b,-d],[a,b,d],[-a,b,d]].map(v=>[v[0]+x,v[1]+y,v[2]+z]);
      for(const f of [[0,1,2,3],[7,6,5,4],[1,0,4,5],[3,2,6,7],[0,3,7,4],[2,1,5,6]])face(f.map(i=>p[i]),m);
    }
    function wheel(s,z,r){
      const first=g.M.length;
      const x=s*1.10,poly=[];
      for(let i=0;i<12;i++){const a=s*i*Math.PI/6;poly.push([r*Math.cos(a),r*Math.sin(a)]);}
      const ring=(d,p)=>[x+s*d,r+p[0],z+p[1]];
      for(let i=0;i<12;i++){
        const a=poly[i],b=poly[(i+1)%12];
        face([ring(-.12,a),ring(-.12,b),ring(.12,b),ring(.12,a)],tire);
      }
      face(poly.map(p=>ring(.12,p)),tire);
      face(poly.map(p=>ring(.124,[p[0]*.56,p[1]*.56])),bright);
      (g.freightWheels||(g.freightWheels=[])).push({first,end:g.M.length,hub:{
        x,y:r,z,r,outer:x+s*.125,side:s,index:(z<0?2:0)+(s>0?1:0)}});
    }
    if(kind==='tractor'){
      box(0,.73,-.15,1.55,.31,5.68,dark);box(0,1.16,-1.87,1.42,.19,1.23,steel);
      box(0,1.46,1.88,1.76,.79,1.75,paint);box(0,1.25,2.81,2.25,.28,.21,bright);
      box(0,1.58,2.773,.91,.60,.06,dark);
      for(let i=0;i<5;i++)box(0,1.36+i*.102,2.812,.85,.037,.019,bright);
      box(0,1.86,.33,2.18,1.77,1.56,paint);box(0,2.90,-.14,2.04,.43,1.05,paint);
      face([[-.97,1.94,1.120],[.97,1.94,1.120],[.89,2.64,1.120],[-.89,2.64,1.120]],glass);
      box(0,2.29,1.132,.038,.68,.025,steel);
      for(const s of [-1,1]){
        box(s*1.097,2.33,.51,.025,.59,.90,glass);box(s*1.14,1.0,.45,.20,.14,1.1,bright);
        box(s*.825,1.66,2.776,.31,.17,.056,head);box(s*1.19,2.30,1.0,.14,.27,.13,steel);
        box(s*.97,2.01,-.60,.12,1.78,.13,bright);box(s*.76,.87,-2.84,.32,.16,.07,tail);
        for(const z of [1.96,-1.08,-2.24])wheel(s,z,.46);
      }
    }else{
      box(0,.92,0,1.50,.25,11.1,dark);box(0,2.48,0,2.42,2.63,11.23,alloy);
      box(0,3.82,0,2.46,.09,11.26,bright);box(0,1.16,0,2.46,.12,11.26,bright);
      for(const s of [-1,1]){
        box(s*1.10,.84,2.75,.15,.55,.19,steel);
        for(let i=0;i<9;i++)box(s*1.217,2.49,-4.85+i*1.20,.018,2.47,.037,steel);
        for(let i=0;i<6;i++)box(s*1.238,1.18,-4.86+i*1.85,.018,.074,.76,tail);
        for(const z of [-3.45,-4.65])wheel(s,z,.46);
        box(s*.59,2.48,-5.631,1.14,2.48,.040,alloy);box(s*.43,2.47,-5.66,.043,2.45,.039,bright);
        box(s*.92,1.02,-5.63,.30,.16,.07,tail);
      }
      box(0,.54,-5.54,2.12,.15,.19,steel);
    }
    return g;
  }
  function overhead(ctx,c){
    function part(p,render){ctx.save();ctx.translate(p.x,p.z);ctx.rotate(p.h);render();ctx.restore();}
    function box(col,x,y,w,h){ctx.fillStyle=col;ctx.fillRect(x,y,w,h);}
    part(c,()=>{box('#333837',-.79,-2.87,1.58,5.73);for(const y of [-1.98,1.09,2.24])box('#20201f',-1.22,y-.35,2.44,.70);
      box('#953b3e',-.92,-2.8,1.84,2.13);box('#84373a',-1.10,-1.07,2.20,1.94);box('#3e5058',-.95,-1.07,1.90,.54);
      box('#b4b6af',-1.11,-2.90,2.22,.15);box('#b45b52',-.94,-.37,1.88,.75);});
    part(c.freight,()=>{box('#5c6260',-1.23,-5.63,2.46,11.26);box('#bbbbaf',-1.14,-5.54,2.28,11.07);
      for(let i=0;i<7;i++)box('#a0a39d',-1.10,-4.50+i*1.50,2.20,.04);
      box('#ab4941',-.95,5.47,.29,.12);box('#ab4941',.66,5.47,.29,.12);});
  }
  return {attach,update,hit,mesh,overhead};
})();

// Road centerlines are sampled from this map's asphalt triangles in decimeters.
// Keep surface streets and overpasses in separate graphs, including their deck elevation.
const GRTraffic = (() => {
  const cell = (x,z) => Math.floor(x/96)+','+Math.floor(z/96);
  const models=Object.keys(GRContent.vehicles).filter(key=>GRContent.vehicles[key].traffic);
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function gridNear(map,x,z,r){
    const result=[];
    for(let i=Math.floor((x-r)/96);i<=Math.floor((x+r)/96);i++)
      for(let j=Math.floor((z-r)/96);j<=Math.floor((z+r)/96);j++){
        const entries=map.get(i+','+j);if(entries)result.push(...entries);
      }
    return result;
  }
  const sample=GRLanes.at;
  function fleet(graph,random){
    const cars=[];
    let tick=0,spawnT=0,id=0,near=[],lastX=1e9,lastZ=1e9;
    function hit(x,z,y,pad=0){
      for(const c of cars){
        if(c.freight&&GRFreight.hit(c.freight,x,z,y,pad))return c;
        if(y!=null&&Math.abs(c.y-y)>2.1)continue;
        const dx=x-c.x,dz=z-c.z;
        if(Math.abs(dx)>4+pad||Math.abs(dz)>4+pad)continue;
        const sn=Math.sin(c.h),cs=Math.cos(c.h);
        if(Math.abs(sn*dx-cs*dz)<c.hl+pad&&Math.abs(cs*dx+sn*dz)<c.hw+pad)return c;
      }
      return null;
    }
    function reset(){cars.length=0;lastX=1e9;spawnT=0;}
    function add(anchor,blocked){
      const slots=cars.length,hasFast=near.some(a=>a.r.fast),fast=hasFast && cars.filter(c=>c.r.fast).length<5;
      for(let tries=0;tries<36;tries++){
        const a=near[Math.floor(random()*near.length)];if(!a)return;
        if(tries<26&&!!a.r.fast!==fast)continue;
        const dir=a.r.oneWay||(random()<.5?-1:1),dist=clamp(a.d+(random()-.5)*12,2,a.r.length-2);
        const pose=sample(a.r,dist,dir),gap=Math.hypot(anchor.x-pose.x,anchor.z-pose.z);
        if(gap<(slots<3?20:42)||gap>158||hit(pose.x,pose.z,pose.y,8)||blocked(pose.x,pose.z,pose.y,pose.h))continue;
        const rigs=cars.reduce((n,c)=>n+(c.freight?1:0),0),back=dir>0?dist:a.r.length-dist;
        let freight=!!(a.r.fast&&back>14&&rigs<2&&(rigs===0||random()<.18));
        if(freight){
          // Only allocate a long vehicle when its entire initial footprint is on this deck.
          for(const d of [5,10,14]){
            const tail=sample(a.r,dist-dir*d,dir),x=pose.x-Math.sin(pose.h)*d,z=pose.z+Math.cos(pose.h)*d;
            if(Math.hypot(x-tail.x,z-tail.z)>1.45||Math.hypot(anchor.x-x,anchor.z-z)<10||
               hit(x,z,tail.y,3)||blocked(x,z,tail.y,pose.h)){freight=false;break;}
          }
        }
        const downtown=globalThis.GRPlayArea?.district?.(pose.x,pose.z)?.id==='downtown';
        const service=!a.r.fast&&downtown&&models.includes('van')&&random()<.24;
        const model=freight?'truck':service?'van':(globalThis.GRCoreAI?.model(models,pose.x,pose.z,random)??models[Math.floor(random()*models.length)]),v=a.r.fast?17+random()*8:5.6+random()*4;
        const c={...pose,id:++id,r:a.r,d:dist,dir,model,col:Math.floor(random()*4),hl:2.35,hw:.96,
          cruise:v,v:v*.82,braking:false,wait:0,think:0,limit:v,wheel:0,stopped:false,offset:0,nextOffset:0,hornAt:0,passUntil:0};
        if(freight)GRFreight.attach(c);
        else{
          c.roofPaint=c.id%7===0?2:c.id%5===0?1:0;
          c.odometer=((Math.imul(c.id,2654435761)>>>0)%16500);
        }
        cars.push(c);
        return;
      }
    }
    // Freeway lanes are placed a fixed distance from the road's centre line, which on a narrow ramp or a
    // tapering deck can be at or past the edge. Each stretch of lane (40 m) learns how far to move over so
    // that there is road under both sides of a car; every car there then follows it.
    const shifts=new Map(),shiftKey=c=>c.r.id*4096+Math.floor(c.d/40),shiftOf=c=>{
      if(!c.r.fast)return 0;
      // Move over for whichever is tighter: here, or where the car will be in about half a second.
      const here=shifts.get(shiftKey(c))||0,next=shifts.get(c.r.id*4096+Math.floor(clamp(c.d+c.dir*14,0,c.r.length)/40))||0;
      return Math.abs(next)>Math.abs(here)?next:here;};
    function fit(c,events){
      if(!c.r.fast||!events?.edge)return;
      // This stretch and the one the car reaches in about a second, so it is over before the road narrows.
      for(const ahead of [5,24]){
        const d=clamp(c.d+c.dir*ahead,0,c.r.length),key=c.r.id*4096+Math.floor(d/40);
        let cur=shifts.get(key)||0;
        for(let n=0;n<9;n++){
          const q=sample(c.r,d,c.dir,cur),rx=Math.cos(q.h),rz=Math.sin(q.h);
          const right=events.edge(q.x+rx*1.5,q.z+rz*1.5,q.y),left=events.edge(q.x-rx*1.5,q.z-rz*1.5,q.y);
          if(right&&!left)cur=Math.max(-4.5,cur-.5);else if(left&&!right)cur=Math.min(4.5,cur+.5);else break;
        }
        if(cur)shifts.set(key,cur);
      }
    }
    function choose(c){
      const old=c.r,fx=Math.sin(c.h),fz=-Math.cos(c.h);
      let best=null,score=-Infinity;
      for(const link of graph.turns(old,c.dir)){
        if(c.freight&&(!link.r.fast||link.turn==='reverse'||link.alignment<.72))continue;
        if(link.turn==='reverse')return link;
        if(link.r===old)continue;
        const at=sample(link.r,link.dir>0?0:link.r.length,link.dir);
        const cosine=fx*Math.sin(at.h)-fz*Math.cos(at.h);
        const grade=Math.abs(at.y-c.y);
        if(cosine<-.75||grade>1.4)continue;
        const rank=cosine*.95+random()*1.05+(link.r.length<6?-.15:0)-(link.closes?4:0);
        if(rank>score){best=link;score=rank;}
      }
      return best;
    }
    function limit(c,anchor,blocked,time,events){
      const sn=Math.sin(c.h),cs=Math.cos(c.h);
      const cruise=c.r.fast?Math.max(17,c.cruise):Math.min(c.cruise,10.3);
      let target=Math.min(cruise,graph.closureLimit(c.r,c.dir,c.d));
      const ahead=(x,z)=>sn*(x-c.x)-cs*(z-c.z),side=(x,z)=>cs*(x-c.x)+sn*(z-c.z);
      let leader=null,redSignal=false,retreat=0;
      // Far enough ahead to stop from this speed: at freeway speed 31 m is not enough to stop for
      // someone standing in the lane.
      const reach=Math.max(31,c.v*c.v/(2*4.6)+12);
      for(const p of events?.walkers?.(c)||[]){
        if(Math.abs(c.y-p.y)>2.2)continue;
        const a=ahead(p.x,p.z),s=Math.abs(side(p.x,p.z));
        if(a>0&&a<reach&&s<1.75)target=Math.min(target,Math.sqrt(Math.max(0,2*4.6*(a-4.6))));
      }
      // On a bend the straight-ahead test below does not see the player stopped in this lane until it is too
      // late to stop: also look along the lane itself.
      // (The first sample within 2.9 m of the player is about 3 m short of them, so this stops as far back as
      // the straight-ahead rule does: about six to eight metres between centres.)
      if(anchor.y==null||Math.abs(c.y-anchor.y)<=6)for(let f=5;f<reach+6;f+=2){
        const q=sample(c.r,c.d+c.dir*f,c.dir,c.offset+(c.lane||0));
        if(Math.abs(q.y-(anchor.y??q.y))<2.4&&Math.hypot(q.x-anchor.x,q.z-anchor.z)<2.9){
          target=Math.min(target,Math.sqrt(Math.max(0,2*4.6*(f-3.2))));break;}
      }
      for(const other of [anchor,...cars]){
        if(other===c||other.y!=null&&Math.abs(c.y-other.y)>2.4)continue;
        let a=ahead(other.x,other.z),s=Math.abs(side(other.x,other.z));
        if(other.freight){
          const rear=ahead(other.freight.x,other.freight.z)-5.63,across=Math.abs(side(other.freight.x,other.freight.z));
          if(a>0&&across<2.5&&rear<a){a=Math.max(.1,rear);s=across;}
        }
        if(a>0 && a<(other===anchor?reach:31) && s<(other===anchor?2.35:1.97)){
          // Make room: the player is driving at this car's nose, or the car in front is already backing up.
          if(a<10.5&&(other===anchor?events?.pressing?.(c):other.v<-.3))retreat=Math.max(retreat,2.8+Math.min(3.7,Math.abs(other.v||0)));
          target=Math.min(target,Math.sqrt(Math.max(0,2*4.6*(a-(other===anchor?5.9:6.3)))));
          if(other!==anchor&&a<24&&other.v<c.cruise*.76)leader=other;
        }
      }
      if(!c.r.fast){
        const intersection=c.dir>0?c.r.length-c.d:c.d;
        if(intersection<9)target=Math.min(target,5);
        const stop=graph.speedLimit(c,time,32);
        if(Number.isFinite(stop)){target=Math.min(target,stop);redSignal=true;}
      }
      const siren=events?.sirens?.some(p=>p.chase&&!p.empty&&!p.wreck&&Math.abs(p.y-c.y)<2.3&&Math.hypot(p.x-c.x,p.z-c.z)<36);
      if(siren){c.nextOffset=c.r.fast?1.0:.8;target=Math.min(target,c.r.fast?8:2);}
      else if(c.r.fast){
        if(!c.freight&&leader&&Math.abs(c.offset)<.35&&tick>c.passUntil){
          const occupied=cars.some(o=>o!==c&&Math.abs(o.y-c.y)<2.2&&Math.abs(ahead(o.x,o.z))<16&&side(o.x,o.z)<-1.3&&side(o.x,o.z)>-4.4);
          // Only pull out where there is road to pull out onto.
          const out=sample(c.r,c.d+c.dir*10,c.dir,-2.45+(c.lane||0)),ox=Math.cos(out.h),oz=Math.sin(out.h);
          if(!occupied&&!(events?.edge&&(events.edge(out.x-ox*1.3,out.z-oz*1.3,out.y)||events.edge(out.x,out.z,out.y))))c.passUntil=tick+5.5;
        }
        const alongside=cars.some(o=>o!==c&&Math.abs(o.y-c.y)<2.2&&Math.abs(ahead(o.x,o.z))<8&&side(o.x,o.z)>1.3&&side(o.x,o.z)<4.4);
        c.nextOffset=(tick<c.passUntil||c.offset<-1.4&&alongside)?-2.45:0;
      }else c.nextOffset=0;
      if(c.wait>2.6&&!redSignal&&!siren&&tick>c.hornAt&&Math.hypot(c.x-anchor.x,c.z-anchor.z)<34){
        events?.horn?.(c);c.hornAt=tick+12+c.id%9;
      }
      if(retreat&&!c.freight){
        // Back along the lane unless something is right behind. A queue unwinds car by car.
        const behind=sample(c.r,c.d-c.dir*4.2,c.dir,c.offset),room=c.dir>0?c.d:c.r.length-c.d;
        const tail=cars.some(o=>o!==c&&Math.abs(o.y-c.y)<2.4&&ahead(o.x,o.z)<0&&ahead(o.x,o.z)>-7.2&&Math.abs(side(o.x,o.z))<1.97);
        if(room>.6&&!tail&&!blocked(behind.x,behind.z,behind.y,behind.h))return -retreat;
        return 0;
      }
      events?.driver?.(c,anchor,redSignal,siren,tick,ahead,side,events.horn);
      const range=Math.min(17,4+c.v*.7);
      for(const f of [3.3,range]){
        const p=sample(c.r,c.d+c.dir*f,c.dir,c.nextOffset+(c.lane||0));
        if(blocked(p.x,p.z,p.y,p.h)){target=Math.min(target,f<4?0:3);break;}
      }
      return target;
    }
    function update(dt,anchor,blocked=()=>false,clock=null,events=null){
      if(!dt||!Number.isFinite(anchor.x))return;
      tick+=dt;spawnT-=dt;
      if(Math.hypot(anchor.x-lastX,anchor.z-lastZ)>32){
        lastX=anchor.x;lastZ=anchor.z;near=gridNear(graph.spawns,anchor.x,anchor.z,165)
          .filter(a=>Math.hypot(a.x-anchor.x,a.z-anchor.z)<164);
      }
      for(let i=cars.length-1;i>=0;i--){
        const c=cars[i],distance=Math.hypot(c.x-anchor.x,c.z-anchor.z);
        if(distance>214 || (c.stopped||c.wait>9)&&distance>48){cars.splice(i,1);continue;}
        // A car knocked off its line by a crash moves itself until it is back in a lane (GRShove.knocked).
        if(c.knock&&events?.knock){events.knock(c,dt);continue;}
        if(c.doorHold){c.braking=true;continue;}
        c.think-=dt;
        if(c.think<=0){fit(c,events);c.limit=c.stopped||c.hp===0?0:limit(c,anchor,blocked,clock??tick,events);c.think=.13+(c.id%5)*.012;}
        // v16.88 (update 16): a driver signals before slowing for a turn or changing lanes. The way on at the end of
        // this road is picked 35 m before it and kept for the junction, so the blinker starts before the car slows
        // (9 m out) and stays on 1.2 s into the new road. On the freeway it shows the side a pass pulls out to.
        if(!c.r.fast&&!c.freight&&(c.planR!==c.r||c.planDir!==c.dir)&&(c.dir>0?c.r.length-c.d:c.d)<35){c.plan=choose(c);c.planR=c.r;c.planDir=c.dir;}
        const way=c.planR===c.r&&c.planDir===c.dir?c.plan?.turn:null;
        if(way==='left'||way==='right'||way==='reverse'){c.signal=way==='right'?1:-1;c.signalHold=1.2;}
        else if(c.r.fast&&Math.abs(c.nextOffset-c.offset)>.3){c.signal=c.nextOffset<c.offset?-1:1;c.signalHold=.5;}
        else if((c.signalHold=(c.signalHold||0)-dt)<=0)c.signal=0;
        const v=c.v; c.v+=clamp(c.limit-c.v,-6.8*dt,2.5*dt);
        c.braking=c.v<v-.01||c.limit<.2;
        const advance=c.v*dt;let next=c.d+c.dir*advance;
        // Carry unused travel through the short links at junctions.
        if(advance<0){next=clamp(next,0,c.r.length);if(next===0||next===c.r.length)c.v=0;}    // backing up stays on this stretch of road
        for(let n=0;n<8&&(next<0||next>c.r.length);n++){
          const excess=next<0?-next:next-c.r.length,link=n===0&&c.planR===c.r&&c.planDir===c.dir?c.plan:choose(c);
          if(!link){next=clamp(next,0,c.r.length);c.stopped=true;c.limit=c.v=0;break;}
          c.r=link.r;c.dir=link.dir;next=c.dir>0?excess:c.r.length-excess;
        }
        c.d=clamp(next,0,c.r.length);
        c.offset+=clamp(c.nextOffset-c.offset,-1.3*dt,1.3*dt);
        c.lane=(c.lane||0)+clamp(shiftOf(c)-(c.lane||0),-2.2*dt,2.2*dt);
        const desired=sample(c.r,c.d,c.dir,c.offset+c.lane);
        const dx=desired.x-c.x,dz=desired.z-c.z;
        // Keep cornering continuous through both ends of a road link.
        const gap=Math.hypot(dx,dz),w=gap>.001?Math.min(1,Math.abs(advance)*1.25/gap):0;
        c.x+=dx*w;c.z+=dz*w;c.y+=(desired.y-c.y)*Math.min(1,dt*12);
        const dh=Math.atan2(Math.sin(desired.h-c.h),Math.cos(desired.h-c.h));const yaw=clamp(dh,-dt*2.8,dt*2.8);c.h+=yaw;GRWheelMotion.streetSteer(c,yaw,advance,dt);
        c.pitch=Math.atan(desired.slope);   // positive lifts the nose (vdMatrix); this was negated before v16.26
        c.wheel=(c.wheel+advance/.32)%(Math.PI*2);
        if(c.freight)GRFreight.update(c,advance);
        c.wait=Math.abs(c.v)<.2?c.wait+dt:0;
      }
      const fleetCap=events?.rush?16:12;
      if(spawnT<=0&&cars.length<fleetCap){
        for(let n=0;n<(cars.length<3?3:1)&&cars.length<fleetCap;n++)add(anchor,blocked);
        spawnT=.36;
      }
    }
    function entry(actor,preferred){
      let best=null,distance=3.7;
      for(const c of cars){
        if(c.freight||c.v>5.7||c.hp===0||actor.y!=null&&Math.abs(c.y-actor.y)>1.25)continue;
        const doorX=c.x-Math.cos(c.h)*1.15,doorZ=c.z-Math.sin(c.h)*1.15;
        const d=Math.hypot(actor.x-doorX,actor.z-doorZ);
        if(c===preferred&&d<3.7)return c;
        if(d<distance){distance=d;best=c;}
      }
      return best;
    }
    function remove(c){const i=cars.indexOf(c);if(i<0)return false;cars.splice(i,1);return true;}
    return {cars,lanes:graph,hit,reset,update,entry,remove,shifts};
  }
  function create(rows,controls,random=Math.random){
    const dataset=Array.isArray(rows)?{rows}:rows;
    const graph=GRLanes.roadIndex(controls,dataset.rules||globalThis.GRHallRoads?.rules||{});dataset.rows.forEach((row,i)=>graph.index(row,dataset.ids?.[i]??i));return fleet(graph,random);
  }
  async function load(rows,controls){
    const dataset=Array.isArray(rows)?{rows}:rows;
    const graph=GRLanes.roadIndex(controls,dataset.rules||globalThis.GRHallRoads?.rules||{});
    let until=performance.now()+3;
    for(let i=0;i<dataset.rows.length;i++){
      graph.index(dataset.rows[i],dataset.ids?.[i]??i);
      if((i&63)===63&&performance.now()>until){
        await new Promise(resolve=>setTimeout(resolve,0));until=performance.now()+3;
      }
    }
    return fleet(graph,Math.random);
  }
  return {create,load};
})();
