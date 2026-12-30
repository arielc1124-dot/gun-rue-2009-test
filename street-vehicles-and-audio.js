
;/* @street-part ambient-traffic.js */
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
    const diskMaterial=style==='work'?48:52,spokes=({work:8,tour:9,truck:6,gt:5,rs:7})[style]||5;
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
      const a=tau*k/spokes,edge=({work:.145,truck:.157,gt:.106,rs:.092})[style]||.088;
      const root=v(.134,a-.289,.018),nub=v(.134,a+.289,.018);
      const tip=v(ring-.02,a+edge+.05,.018),outer=v(ring-.02,a-edge+.05,.018);
      const ridge=v(ring*.75,a+.037,.038);
      face([root,outer,ridge],diskMaterial);face([outer,tip,ridge],61);
      face([tip,nub,ridge],style==='gt'||style==='truck'?61:48);face([nub,root,ridge],diskMaterial);
    }
    // Small raised lug heads and a shallow hub retain the original finish on close inspection.
    const cap=[];for(let i=0;i<10;i++)cap.push(v(.178,tau*i/10,.032));face(cap,diskMaterial);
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
    const rig=roadRig(md),style=name==='fullsize'?'painted':name==='classic'?'classic':['van','truck','police','taxi','pickup'].includes(name)?'work':({trail:'truck',estate:'tour',coupe:'gt',compact:'rs',breeze:'tour',sunset:'gt'})[name]||'alloy';
    const result=prepare(g,rig,style);prepared.set(g,result);return result;
  }
  function freight(g){
    const ranges=g.freightWheels||[];
    return prepare(g,{ranges,hubs:ranges.map(q=>q.hub)},'work');
  }
  // The signed center angle is the single-track angle used by the handling model.
  // Each front hub follows its own circle about the common instantaneous turn center.
  const dimensions={"coupe":[2.59,0.806,0.622],"pickup":[3.22,0.906,0.542],"trail":[2.88,0.876,0.559],"estate":[2.75,0.791,0.574],"compact":[2.47,0.7575000000000001,0.63],"sunset":[2.882,0.86,0.56],"breeze":[3.042,0.853,0.545],"wagon":[2.6396,0.71705,0.56],"sedan":[2.67415,0.7537,0.57],"hatch":[2.5838,0.70375,0.61],"van":[3.0274,0.8732,0.53],"cruiser":[2.9288,0.74725,0.55],"police":[2.9288,0.74725,0.57],"taxi":[2.9288,0.74725,0.57],"classic":[3.1658,0.73755,0.55],"truck":[2.82995,0.7866,0.51],"fullsize":[2.94,0.8,0.55],"ray93":[2.431,0.7275,0.6],"furbz95":[2.73,0.804,0.56],"angel95":[3.5945,0.847,0.5],"tcup93":[2.464,0.726,0.61],"swat04":[3.38,0.8915,0.5],"semi":[3.9,1.1,0.53]};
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
  const radius={"coupe":0.331,"pickup":0.406,"trail":0.397,"estate":0.339,"compact":0.323,"sunset":0.361,"breeze":0.363,"wagon":0.3302,"sedan":0.3335,"hatch":0.3333,"van":0.3773,"cruiser":0.3652,"police":0.3652,"taxi":0.3652,"classic":0.4551,"truck":0.4071,"fullsize":0.355,"ray93":0.2862,"furbz95":0.322,"angel95":0.388,"tcup93":0.2807,"swat04":0.4059};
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
  function fitAirportLane(p,id){
    if(id<12265||id>12271||typeof groundAt!=='function')return p;
    const height=groundAt(p.x,p.z,p.y);
    if(height!==null&&Math.abs(height-p.y)<1.12)p.y=height;
    if(id===12266||id===12265){
      const dx=Math.sin(p.h)*2.1,dz=-Math.cos(p.h)*2.1;
      const front=groundAt(p.x+dx,p.z+dz,p.y),back=groundAt(p.x-dx,p.z-dz,p.y);
      if(front!==null&&back!==null&&Math.abs(front-back)<.45){
        p.slope=(front-back)/4.2;
        p.y=p.y*.52+(front+back)*.24;
      }
    }
    return p;
  }
  function fleet(graph,random){
    const cars=[],unseenSince=new WeakMap();
    let tick=0,spawnT=0,sweepT=0,id=0,near=[],lastX=1e9,lastZ=1e9;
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
    function add(anchor,blocked,events){
      const slots=cars.length,hasFast=near.some(a=>a.r.fast),fast=hasFast && cars.filter(c=>c.r.fast).length<5;
      for(let tries=0;tries<36;tries++){
        const a=near[Math.floor(random()*near.length)];if(!a)return;
        const bridge=a.r.id===13144,link=a.r.id>=13201&&a.r.id<=13225;
        if(link&&cars.filter(c=>c.r.id>=13201&&c.r.id<=13225).length>=3)continue;
        if(bridge&&cars.filter(c=>c.r.id===13144).length>=6)continue;
        if(tries<26&&!!a.r.fast!==fast)continue;
        const dir=a.r.oneWay||(random()<.5?-1:1),dist=clamp(a.d+(random()-.5)*12,2,a.r.length-2);
        const pose=fitAirportLane(sample(a.r,dist,dir),a.r.id),gap=Math.hypot(anchor.x-pose.x,anchor.z-pose.z);
        if(gap<(link?83:bridge?(slots<3?72:115):a.r.fast?79:slots<3?24:42)||gap>205||hit(pose.x,pose.z,pose.y,8)||hit(pose.x,pose.z,null,3)||blocked(pose.x,pose.z,pose.y,pose.h))continue;
        if(gap<130&&events?.seen?.(pose.x,pose.y,pose.z))continue;
        const moving=Math.abs(anchor.v||0)>6,behind=((pose.x-anchor.x)*Math.sin(anchor.h||0)-(pose.z-anchor.z)*Math.cos(anchor.h||0))*Math.sign(anchor.v||1);
        const across=Math.abs((pose.x-anchor.x)*Math.cos(anchor.h||0)+(pose.z-anchor.z)*Math.sin(anchor.h||0));
        if(moving&&tries<24&&(behind<-30||tries<14&&behind<70&&across>45)&&random()<.7)continue;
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
        const airportRun=bridge||pose.z>6490&&pose.z<7400&&pose.x>4100&&pose.x<6200;
        const model=freight?'truck':service?'van':airportRun&&random()<.27?'breeze':(globalThis.GRCoreAI?.model(models,pose.x,pose.z,random)??models[Math.floor(random()*models.length)]),v=link?11+random()*3:bridge?14+random()*6:a.r.fast?22+random()*6:11+random()*4.6;
        const c={...pose,id:++id,r:a.r,d:dist,dir,model,col:Math.floor(random()*4),hl:({coupe:2.24,pickup:2.67,trail:2.43,estate:2.37,compact:1.95,sunset:2.488,breeze:2.516})[model]||2.35,hw:({coupe:.92,pickup:1.02,trail:.99,estate:.91,compact:.87,sunset:.974,breeze:.967})[model]||.96,
          cruise:v,v:v*.82,braking:false,wait:0,think:0,limit:v,wheel:0,stopped:false,offset:0,nextOffset:0,hornAt:0,passUntil:0,holdLane:false,obstacle:false,delayed:0,complained:false,pass:null,retryPass:0};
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
    // Probe the body at both sides of a possible detour, including the pull-out
    // and merge. No changing lanes through parked cars, walls or people.
    function passage(c,a,b,from,to,anchor,blocked,events){
      const carsNear=[anchor,...cars];
      if(events.locals)for(const q of events.locals)if(!q.asleep&&!q.taken)carsNear.push(q);
      if(events.stationary)carsNear.push(events.stationary);
      const walkers=events.walkers?.(c)||[];
      const steps=Math.ceil(Math.max(Math.abs(b-a),Math.abs(to-from))/.85)||1;
      for(let k=1;k<=steps;k++){
        const f=a+(b-a)*k/steps,offset=from+(to-from)*k/steps;
        const p=events.point?events.point(f,offset):sample(c.r,c.d+c.dir*f,c.dir,offset+(c.lane||0)),rx=Math.cos(p.h),rz=Math.sin(p.h);
        for(const w of [-c.hw,0,c.hw]){
          if(blocked(p.x+w*rx,p.z+w*rz,p.y,p.h)||events.edge?.(p.x+w*rx,p.z+w*rz,p.y))return false;
        }
        for(const o of carsNear){
          if(o===c||Math.abs(o.y-p.y)>2.3)continue;
          const dx=o.x-p.x,dz=o.z-p.z;
          if(Math.abs(dx)>16||Math.abs(dz)>16)continue;
          const human=o===anchor&&events.foot,dim=o===anchor||o===events.stationary?events.dimensions:o;
          const angle=(o.h??p.h)-p.h,s=Math.abs(Math.sin(angle)),t=Math.abs(Math.cos(angle));
          const l=human?.42:dim?.hl||2.5,w=human?.42:dim?.hw||1.05;
          if(Math.abs(dx*rx+dz*rz)<c.hw+.25+w*t+l*s&&Math.abs(dx*rz-dz*rx)<c.hl+.25+l*t+w*s)return false;
        }
        for(const o of walkers)if(Math.abs(p.y-o.y)<2.2&&Math.hypot(p.x-o.x,p.z-o.z)<2.15)return false;
      }
      return true;
    }
    function pass(c,anchor,blocked,events,dt,gap){
      if(!events?.angry||c.mission||c.freight||c.stopped||c.hp===0)return;
      const waiting=!c.holdLane&&Math.abs(c.v)<.25&&(gap<2.3||c.obstacle);
      c.delayed=waiting?(c.delayed||0)+dt:0;
      if(c.pass){
        const m=c.pass;
        m.left-=Math.max(0,c.v)*dt;
        if(c.holdLane){c.nextOffset=c.offset;return;}
        if(m.left<=0&&tick>=m.check){
          m.check=tick+.3;
          if(passage(c,0,3,c.offset,0,anchor,blocked,events))m.returning=true;
        }
        c.nextOffset=m.returning?0:m.side;
        if(m.returning&&Math.abs(c.offset)<.08){c.pass=null;c.think=0;}
        return;
      }
      if(!waiting){c.complained=false;return;}
      if(c.delayed+1e-8<6)return;
      if(!c.complained){
        c.complained=true;
        if(Math.hypot(c.x-anchor.x,c.z-anchor.z)<40){events.angry(c);c.hornAt=tick+11;}
      }
      if(tick<(c.retryPass||0))return;
      c.retryPass=tick+.65;
      if(!events.point&&(c.dir>0?c.r.length-c.d:c.d)<16)return;
      for(const side of [-3.65,3.65,-4.65,4.65]){
        if(!passage(c,0,0,c.offset,side,anchor,blocked,events)||
           !passage(c,0,14,side,side,anchor,blocked,events))continue;
        c.pass={side,left:13,check:0};c.nextOffset=side;c.think=0;break;
      }
    }
    function limit(c,anchor,blocked,time,events){
      c.obstacle=false;
      const sn=Math.sin(c.h),cs=Math.cos(c.h);
      const cruise=c.r.id>=13201&&c.r.id<=13225?c.cruise:c.r.id===13144?Math.max(14,c.cruise):c.r.fast?Math.max(17,c.cruise):Math.min(c.cruise,15.6);
      const factor=events?.flow?.pace??1;
      let target=Math.min(cruise*(c.r.fast?Math.max(.86,factor):factor),graph.closureLimit(c.r,c.dir,c.d));
      const ahead=(x,z)=>sn*(x-c.x)-cs*(z-c.z),side=(x,z)=>cs*(x-c.x)+sn*(z-c.z);
      let leader=null,redSignal=false,retreat=0;
      // Far enough ahead to stop from this speed: at freeway speed 31 m is not enough to stop for
      // someone standing in the lane.
      const reach=Math.max(31,c.v*c.v/(2*4.4)+14);
      const junction=c.dir>0?c.r.length-c.d:c.d;
      const end=!c.r.fast&&junction<20&&c.plan&&c.r.ends?.[c.dir>0?1:0];
      // A very short connector is the middle of an offset intersection,
      // with no room for a vehicle to stop between the two junction nodes.
      const link=end&&graph.turns(c.r,c.dir).find(l=>l.r!==c.r&&l.r.length<=5&&graph.turns(l.r,l.dir).length>1);
      const across=link&&link.r.ends[link.dir>0?1:0];
      for(const p of events?.walkers?.(c)||[]){
        if(Math.abs(c.y-p.y)>2.2)continue;
        const a=ahead(p.x,p.z),s=Math.abs(side(p.x,p.z));
        if(a>0&&a<4.8&&s<1.75)c.obstacle=true;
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
        // A turn can cross another lane even when the two approaching cars
        // are parallel. Hold back from the shared end of the two roads.
        let shared=false;
        if(end&&other!==anchor&&other.r!==c.r&&other.r?.ends&&!other.stopped&&!other.holdLane&&
            !(c.plan.turn==='straight'&&other.plan?.turn==='straight'&&Math.cos(c.h-other.h)<-.94)){
          const entry=other.dir>0?0:1;
          const behind=entry?other.r.length-other.d:other.d,remaining=other.r.length-behind;
          const rank=Math.floor(remaining)-Math.floor(junction);
          const from=other.r.ends[entry],to=other.r.ends[1-entry];
          shared=to===end||to===across;
          if((link&&other.r===link.r)||((from===end||from===across)&&behind<4.5)||
              (shared&&remaining<15&&(rank<0||!rank&&other.id<c.id))){
            target=Math.min(target,Math.sqrt(Math.max(0,10*(junction-6.8))));
          }
        }
        const lateral=side(other.x,other.z);
        let a=ahead(other.x,other.z),s=Math.abs(lateral);
        // Two cars arriving together should not both get their noses into the
        // junction. Give the nearer one room to clear it. Stable IDs break ties.
        if(!(link&&shared)&&other!==anchor&&a>0&&a<reach&&s<22&&other.v>.25){
          const cross=Math.sin(other.h-c.h);
          if(Math.abs(cross)>.55){
            const theirs=-lateral/cross,ours=a+theirs*Math.cos(other.h-c.h);
            if(theirs>0&&theirs<22&&ours>3.8&&ours<reach&&
                (ours>theirs+.45||Math.abs(ours-theirs)<=.45&&c.id>other.id)&&
                theirs/other.v<ours/Math.max(3,c.v)+1.15){
              target=Math.min(target,Math.sqrt(Math.max(0,10*(ours-5.3))));
            }
          }
        }
        if(other.freight){
          const rear=ahead(other.freight.x,other.freight.z)-5.63,across=Math.abs(side(other.freight.x,other.freight.z));
          if(a>0&&across<2.5&&rear<a){a=Math.max(.1,rear);s=across;}
        }
        if(a>0 && a<reach && s<(other===anchor?2.35:1.97)){
          if(a<7.1)c.obstacle=true;
          // Make room: the player is driving at this car's nose, or the car in front is already backing up.
          if(a<10.5&&(other===anchor?events?.pressing?.(c):other.v<-.3||c.giveWayT>0&&other.mission))retreat=Math.max(retreat,2.8+Math.min(3.7,Math.abs(other.v||0)));
          target=Math.min(target,Math.sqrt(Math.max(0,2*3.6*(a-(other===anchor?6.1:6.65)))));
          if(other!==anchor&&a<24&&other.v<c.cruise*.76)leader=other;
        }
      }
      if(!c.r.fast){
        const intersection=c.dir>0?c.r.length-c.d:c.d;
        const turning=c.planR!==c.r||c.planDir!==c.dir||c.plan?.turn!=='straight';
        if(intersection<(turning?9:14))target=Math.min(target,turning?5:Math.sqrt(64+6*intersection));
        if(c.r.id===13144||c.r.id>=13201&&c.r.id<=13225||c.r.id===12268){
          target=Math.min(target,Math.sqrt(25+7.9*Math.max(0,intersection-9)));
        }
        const stop=Math.min(graph.speedLimit(c,time,32),c.r.id>=13144?(events?.district?.(c)??Infinity):Infinity);
        if(Number.isFinite(stop)){target=Math.min(target,stop);redSignal=stop<cruise;}
      }
      // v50 (WS5): a mission's convoy car stuck nose to nose with this one asks it to give way (giveWayT), as a siren does.
      const siren=c.giveWayT>0||events?.sirens?.some(p=>p.chase&&!p.empty&&!p.wreck&&Math.abs(p.y-c.y)<2.3&&Math.hypot(p.x-c.x,p.z-c.z)<36);
      if(c.r.narrow){c.nextOffset=0;if(siren)target=Math.min(target,8);}
      else if(siren){c.nextOffset=c.r.fast?1.0:.8;target=Math.min(target,c.r.fast?8:2);}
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
      c.holdLane=redSignal||siren||retreat>0;
      if(c.pass){
        c.nextOffset=c.holdLane?c.offset:c.pass.returning?0:c.pass.side;
        target=Math.min(target,5.5);
      }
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
        if(blocked(p.x,p.z,p.y,p.h)){if(f<4)c.obstacle=true;target=Math.min(target,f<4?0:3);break;}
      }
      return target;
    }
    // Project the other vehicle onto the driver's axes, accounting for a car parked diagonally.
    function clearance(c,p,dim,walking){
      const dx=p.x-c.x,dz=p.z-c.z;
      if(Math.abs(dx)>108||Math.abs(dz)>108||Math.abs(c.y-p.y)>2.45)return Infinity;
      const sn=Math.sin(c.h),cs=Math.cos(c.h),a=dx*sn-dz*cs;
      if(a<=0||a>18+c.v*c.v/6.8)return Infinity;
      const offset=Math.abs(dx*cs+dz*sn);
      if(offset>4.32)return Infinity;
      if(walking)return offset<c.hw+.54?a-c.hl-.38:Infinity;
      const h=p.h??0,s=Math.abs(Math.sin(h-c.h)),f=Math.abs(Math.cos(h-c.h));
      const half=dim?.hl||2.52,width=dim?.hw||1.04;
      return offset>c.hw+.15+half*s+width*f?Infinity:a-c.hl-half*f-width*s;
    }

    // Signed separation along the four axes of two oriented car bodies.
    // The driver's periodic look-ahead cannot see all crossing and reversing
    // traffic, especially while turning off a short road link.
    function separation(c,x,z,h,o){
      const dx=o.x-x,dz=o.z-z,s=Math.sin(h),f=Math.cos(h),u=Math.sin(o.h),g=Math.cos(o.h);
      const cross=Math.abs(s*g-f*u),along=Math.abs(f*g+s*u);
      return Math.max(
        Math.abs(dx*s-dz*f)-c.hl-o.hl*along-o.hw*cross,
        Math.abs(dx*f+dz*s)-c.hw-o.hw*along-o.hl*cross,
        Math.abs(dx*u-dz*g)-o.hl-c.hl*along-c.hw*cross,
        Math.abs(dx*g+dz*u)-o.hw-c.hw*along-c.hl*cross
      );
    }
    function occupied(c,x,z,h){
      for(const o of cars){
        if(o===c||Math.abs(o.x-x)>7||Math.abs(o.z-z)>7||Math.abs(o.y-c.y)>2.2)continue;
        const gap=separation(c,x,z,h,o);
        if(gap>=.04)continue;
        // A car displaced by a crash can still pull away from contact.
        const was=separation(c,c.x,c.z,c.h,o);
        if(gap>was+1e-6)continue;
        if(gap>=was-1e-6&&(x-o.x)**2+(z-o.z)**2>(c.x-o.x)**2+(c.z-o.z)**2)continue;
        return o;
      }
      return false;
    }

    function update(dt,anchor,blocked=()=>false,clock=null,events=null){
      if(!dt||!Number.isFinite(anchor.x))return;
      tick+=dt;spawnT-=dt;
      const returning=globalThis.GRMissions?.returning;
      if(Math.hypot(anchor.x-lastX,anchor.z-lastZ)>32){
        lastX=anchor.x;lastZ=anchor.z;near=gridNear(graph.spawns,anchor.x,anchor.z,210)
          .filter(a=>Math.hypot(a.x-anchor.x,a.z-anchor.z)<209);
      }
      for(let i=cars.length-1;i>=0;i--){
        const c=cars[i],distance=Math.hypot(c.x-anchor.x,c.z-anchor.z);
        if(!(c.mission&&globalThis.GRMissions?.active)&&(distance>240 || (c.stopped||c.wait>9)&&distance>48)){cars.splice(i,1);continue;}
        // Recycle a long-stalled civilian out of sight, well outside the
        // player's reach. Never remove a red-light queue or an active incident.
        if(c.wait>10&&distance>14&&!c.holdLane&&!c.mission&&!c.freight&&!c.knock&&!c.doorHold&&
            !c.driverOut&&c.hp!==0&&events?.seen&&!events.seen(c.x,c.y,c.z)){
          if(!unseenSince.has(c))unseenSince.set(c,tick);
          else if(tick-unseenSince.get(c)>2){cars.splice(i,1);continue;}
        }else unseenSince.delete(c);
        // A car knocked off its line by a crash moves itself until it is back in a lane (GRShove.knocked).
        if(c.mission&&events?.mission?.(c,dt))continue;if(c.knock&&events?.knock){events.knock(c,dt);continue;}
        if(c.doorHold){c.braking=true;continue;}
        c.think-=dt;if(c.giveWayT>0)c.giveWayT-=dt;
        if(c.think<=0){fit(c,events);c.limit=c.stopped||c.hp===0?0:limit(c,anchor,blocked,clock??tick,events);c.think=.13+(c.id%5)*.012;}
        // v16.88 (update 16): a driver signals before slowing for a turn or changing lanes. The way on at the end of
        // this road is picked 35 m before it and kept for the junction, so the blinker starts before the car slows
        // (9 m out) and stays on 1.2 s into the new road. On the freeway it shows the side a pass pulls out to.
        if(!c.r.fast&&!c.freight&&(c.planR!==c.r||c.planDir!==c.dir)&&(c.dir>0?c.r.length-c.d:c.d)<35){c.plan=choose(c);c.planR=c.r;c.planDir=c.dir;}
        const way=c.planR===c.r&&c.planDir===c.dir?c.plan?.turn:null;
        if(way==='left'||way==='right'||way==='reverse'){c.signal=way==='right'?1:-1;c.signalHold=1.2;}
        else if((c.r.fast||c.pass)&&Math.abs(c.nextOffset-c.offset)>.3){c.signal=c.nextOffset<c.offset?-1:1;c.signalHold=.5;}
        else if((c.signalHold=(c.signalHold||0)-dt)<=0)c.signal=0;
        const v=c.v;
        let desiredSpeed=c.limit;
        if(v>=0&&desiredSpeed>=0){
          const near=clearance(c,anchor,events?.dimensions,events?.foot);
          const parked=events?.stationary;
          const gap=parked?Math.min(near,clearance(c,parked,events.dimensions,false)):near;
          pass(c,anchor,blocked,events,dt,gap);
          if(gap<Infinity)desiredSpeed=Math.min(desiredSpeed,Math.sqrt(Math.max(0,7.3*(gap-2.12))));
          c.v+=clamp(desiredSpeed-v,-(gap<2.12+v*v/12?9.8:6.8)*dt,2.5*dt);
          // The camera may just have jumped to a parked vehicle. Never simulate running through it.
          if(gap<.40+c.v*dt)c.v=Math.min(c.v,Math.max(0,(gap-.40)/dt));
        }else c.v+=clamp(desiredSpeed-v,-6.8*dt,2.5*dt);
        // A vehicle turning across the checkpoint may be sideways or
        // reversing. Keep stopping room even outside the forward cone.
        if(returning&&!c.mission&&distance<38&&Math.abs(c.y-anchor.y)<2.45){
          const room=Math.max(0,distance-(c.freight?19:6.5));
          const limit=Math.min(room/(1.25*dt),Math.sqrt(12*room));
          c.v=clamp(c.v,-limit,limit);
        }
        c.braking=c.v<v-.01||desiredSpeed<.2||c.v===0;
        const oldRoad=c.r,oldDir=c.dir,oldD=c.d,oldLane=c.lane,oldOffset=c.offset,oldPassAngle=c.passAngle,oldStop=c.stopped;
        const advance=c.v*dt;let next=c.d+c.dir*advance;
        // Carry unused travel through the short links at junctions.
        if(advance<0){next=clamp(next,0,c.r.length);if(next===0||next===c.r.length)c.v=0;}    // backing up stays on this stretch of road
        for(let n=0;n<8&&(next<0||next>c.r.length);n++){
          const excess=next<0?-next:next-c.r.length,link=n===0&&c.planR===c.r&&c.planDir===c.dir?c.plan:choose(c);
          if(!link){next=clamp(next,0,c.r.length);c.stopped=true;c.limit=c.v=0;break;}
          c.r=link.r;c.dir=link.dir;next=c.dir>0?excess:c.r.length-excess;
        }
        c.d=clamp(next,0,c.r.length);
        let lateral=clamp(c.nextOffset-c.offset,-1.3*dt,1.3*dt);
        if(c.pass&&lateral&&!passage(c,0,0,c.offset,c.offset+lateral,anchor,blocked,events))lateral=0;
        c.offset+=lateral;
        // Steer into the gap and let the wheels roll during a low-speed pull-out.
        if((lateral&&c.pass)||c.passAngle){
          const steer=c.pass&&lateral?Math.sign(lateral)*(.53/(1+Math.abs(c.v)*.22)):0;
          c.passAngle=(c.passAngle||0)+clamp(steer-(c.passAngle||0),-dt*1.2,dt*1.2);
        }
        c.lane=(c.lane||0)+clamp(shiftOf(c)-(c.lane||0),-2.2*dt,2.2*dt);
        const desired=fitAirportLane(sample(c.r,c.d,c.dir,c.offset+c.lane),c.r.id);
        const dx=desired.x-c.x,dz=desired.z-c.z;
        // Keep cornering continuous through both ends of a road link.
        const gap=Math.hypot(dx,dz),w=gap>.001?Math.min(1,(Math.abs(advance)*1.25+(c.pass?Math.abs(lateral):0))/gap):0;
        const dh=Math.atan2(Math.sin(desired.h-c.h),Math.cos(desired.h-c.h)),yaw=clamp(dh,-dt*2.8,dt*2.8);
        const contact=(w||yaw)&&occupied(c,c.x+dx*w,c.z+dz*w,c.h+yaw);
        if(contact){
          // Keep lane progress with the vehicle so that clearing the junction
          // never sends a waiting car diagonally across the next block.
          c.r=oldRoad;c.dir=oldDir;c.d=oldD;c.lane=oldLane;c.offset=oldOffset;c.passAngle=oldPassAngle;c.stopped=oldStop;
          // Preserve the civilian reaction to a real high-speed contact.
          if(!contact.knock&&globalThis.GRRoadTemper&&Math.abs(c.v)+Math.abs(contact.v)>=4){
            const vx=c.v*Math.sin(c.h)-contact.v*Math.sin(contact.h);
            const vz=contact.v*Math.cos(contact.h)-c.v*Math.cos(c.h),rx=contact.x-c.x,rz=contact.z-c.z;
            const closing=(vx*rx+vz*rz)/Math.max(.1,Math.hypot(rx,rz));
            if(closing>=4)globalThis.GRRoadTemper.crash(c,contact,closing,cars);
          }
          c.v=0;c.braking=true;c.obstacle=true;c.wait+=dt;
          continue;
        }
        c.x+=dx*w;c.z+=dz*w;c.y+=(desired.y-c.y)*Math.min(1,dt*12);
        c.h+=yaw;GRWheelMotion.streetSteer(c,yaw,advance,dt);
        if(c.r.id===12266||c.r.id===12265)c.pitch=(c.pitch||0)+(Math.atan(desired.slope)-(c.pitch||0))*Math.min(1,dt*13);
        else c.pitch=Math.atan(desired.slope);   // positive lifts the nose (vdMatrix); this was negated before v16.26
        c.wheel=(c.wheel+(c.pass?Math.hypot(advance,lateral):advance)/.32)%(Math.PI*2);
        if(c.freight)GRFreight.update(c,advance);
        c.wait=Math.abs(c.v)<.2?c.wait+dt:0;
      }
      if((sweepT-=dt)<=0){
        sweepT=.5;
        for(let i=cars.length-1;i>0;i--)for(let j=0;j<i;j++){
          const a=cars[i],b=cars[j];
          if(a.knock||b.knock||a.mission||b.mission||a.freight||b.freight||Math.abs(a.y-b.y)>2.2||Math.abs(a.x-b.x)>2.4||Math.abs(a.z-b.z)>2.4)continue;
          const gone=a.id>b.id?a:b;
          if(!events?.seen?.(gone.x,gone.y,gone.z)||Math.hypot(gone.x-anchor.x,gone.z-anchor.z)>220){cars.splice(cars.indexOf(gone),1);break;}
        }
      }
      const fleetCap=events?.flow?.cap??(events?.rush?16:12);
      if(spawnT<=0&&cars.length<fleetCap){
        for(let n=0;n<(cars.length<3?3:fleetCap-cars.length>8?2:1)&&cars.length<fleetCap;n++)add(anchor,blocked,events);
        spawnT=events?.flow?.delay??.36;
      }
    }
    function entry(actor,preferred){
      let best=null,distance=3.7;
      for(const c of cars){
        if(c.noEntry||c.freight||c.v>5.7||c.hp===0||actor.y!=null&&Math.abs(c.y-actor.y)>1.25)continue;
        const doorX=c.x-Math.cos(c.h)*1.15,doorZ=c.z-Math.sin(c.h)*1.15;
        const d=Math.hypot(actor.x-doorX,actor.z-doorZ);
        if(c===preferred&&d<3.7)return c;
        if(d<distance){distance=d;best=c;}
      }
      return best;
    }
    function remove(c){const i=cars.indexOf(c);if(i<0)return false;cars.splice(i,1);return true;}
    // The district grid uses straight, signed axes instead of road splines.
    // Share the same timer, gap probes, signals and merge checks.
    function districtPass(c,dt,anchor,blocked,events){
      const cs=Math.cos(c.h),sn=Math.sin(c.h);
      c.offset??=0;
      events.point=(f,o)=>({x:c.x+sn*f+cs*(o-c.offset),z:c.z-cs*f+sn*(o-c.offset),h:c.h,y:c.y||0});
      pass(c,anchor,blocked,events,dt,Infinity);
      if(!c.pass)return;
      const side=clamp(c.nextOffset-c.offset,-1.3*dt,1.3*dt);
      if(side&&passage(c,0,0,c.offset,c.offset+side,anchor,blocked,events)){
        c.x+=cs*side;c.z+=sn*side;c.offset+=side;
      }
      c.signal=Math.sign(side);
    }
    return {cars,lanes:graph,hit,reset,update,entry,remove,shifts,districtPass};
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


;/* @street-part tire-trails.js */
// Trails follow the slipping tyres' contact patches in world coordinates.
// Bikes use the inline wheel centres and tyre half-width from the model.
const GRTireTrails=(()=>{
  const capacity=640,lifetime=90;
  function create(){
    const marks=new Array(capacity),smoke=[];
    let first=0,count=0,time=0,smokeCredit=0,sprayCredit=0,nextWheel=0,gpu=null;
    const lastBy={rear:null,front:null};
    function advance(dt){
      time+=dt;
      while(count&&time-marks[first].time>=lifetime){first=(first+1)%capacity;count--;}
      while(smoke.length&&time-smoke[0].time>=1.6)smoke.shift();
    }
    function add(a,b,alpha,snow,phase,halfWidth){
      if(count===capacity){first=(first+1)%capacity;count--;}
      marks[(first+count++)%capacity]={a,b,alpha,snow,phase,time,halfWidth};
    }
    function each(snow,visit){
      for(let i=0;i<count;i++){
        const m=marks[(first+i)%capacity];
        if(m.snow!==snow)continue;
        const alpha=m.alpha*Math.min(1,(lifetime-time+m.time)/12);
        visit(m,alpha);
      }
    }
    // The wheels' contact points in world x, z. The car's frame has +x to its left and +z forward. With opts.hubs
    // (the street, v16.31: the model's four wheel centres, front pair first, right before left) the marks start
    // under the wheels themselves; without it (the overhead view) the rear pair sits half a wheelbase back.
    function contacts(car,axle,hw,opts,which){
      const sn=Math.sin(car.h),cs=Math.cos(car.h),h=opts?.hubs;
      if(opts?.bike){
        const z=opts.bike[which];
        return [[car.x+sn*z,car.z-cs*z]];
      }
      const local=h?(which==='rear'?[h[3],h[2]]:[h[1],h[0]]):[[hw*.82,-axle*.5],[-hw*.82,-axle*.5]];
      return local.map(([lx,lz])=>[car.x-cs*lx+sn*lz,car.z-sn*lx-cs*lz]);
    }
    // Lay a segment per wheel every .36 m while it slips.
    function lay(key,state,slip,snow,wet,xz,height,halfWidth){
      const L=lastBy[key],a=xz[0],b=xz[xz.length-1];
      const mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2,d=L?Math.hypot(mx-L.x,mz-L.z):0;
      const fresh=!L||L.state!==state||L.snow!==snow||L.halfWidth!==halfWidth||d>5||time-L.seen>.20;
      if(fresh||d>=.36){
        const points=xz.map(([x,z])=>{const y=height(x,z);return Number.isFinite(y)?[x,y,z]:null;});
        if(points.some(p=>!p)){lastBy[key]=null;return null;}
        const continuous=!fresh&&points.every((p,i)=>Math.abs(p[1]-L.points[i][1])<1.1);
        // Rubber shows less on a wet road.
        if(continuous)for(let i=0;i<points.length;i++)add(L.points[i],points[i],(snow?.55:.18+.50*slip)*(1-.45*wet),snow,L.phase,halfWidth);
        lastBy[key]={state,snow,points,x:mx,z:mz,halfWidth,phase:continuous?(L.phase+d)%20:0,seen:time,patch:continuous&&L.patch};
      }else L.seen=time;
      return lastBy[key];
    }
    // opts (street): {hubs, bike, wet: 0..1, frontDrive}. Which wheels mark: the rear when the handbrake locks it or it
    // slides in a drift; all four when hard braking locks them; the driven pair in a burnout. Smoke rises from the
    // slipping wheels and a burnout throws it back off the tyre; on a wet road they throw short spray instead.
    function sample(car,state,axle,hw,surface,dt,height,emit,opts){
      const snow=surface==='snow',wet=snow?0:Math.min(1,opts?.wet||0),burn=state.burnout||0,front=!!opts?.frontDrive;
      const rearSlip=Math.max(state.rearSlip??state.tireSlip,front?0:burn),frontSlip=opts?Math.max(state.frontSlip||0,front?burn:0):0;
      if(surface==='grass'){lastBy.rear=lastBy.front=null;smokeCredit=0;return;}
      const halfWidth=opts?.bike?.width;
      const rear=snow||rearSlip>=.18?lay('rear',state,rearSlip,snow,wet,contacts(car,axle,hw,opts,'rear'),height,halfWidth):(lastBy.rear=null);
      // A locked bike leaves a single track. Do not paint over it with the front tyre.
      const fore=!snow&&frontSlip>=.18&&!(opts?.bike&&rear)?lay('front',state,frontSlip,false,wet,contacts(car,axle,hw,opts,'front'),height,halfWidth):(lastBy.front=null);
      const driven=front?fore:rear;
      const sn=Math.sin(car.h),cs=Math.cos(car.h),speed=Math.abs(car.v);
      if(driven){
        if(speed>1)driven.patch=false;
        if(!snow&&burn>.35&&speed<.5&&!driven.patch){
          for(const p of driven.points)add([p[0]-.21*sn,p[1],p[2]+.21*cs],[p[0]+.21*sn,p[1],p[2]-.21*cs],.73*(1-.45*wet),false,0,halfWidth);
          driven.patch=true;
        }
      }
      // Spray from the rear tyres when driving fast through the wet, slipping or not.
      if(wet>.3&&emit&&rear===null&&speed>7){
        sprayCredit=Math.min(3,sprayCredit+dt*(speed-7)*2.4*wet);
        const xz=contacts(car,axle,hw,opts,'rear');
        while(sprayCredit>=1){sprayCredit--;const side=nextWheel++%2,[x,z]=xz[side%xz.length],y=height(x,z);
          if(Number.isFinite(y))spray(emit,x,y,z,sn,cs,side?1:-1,speed,.7);}
      }
      const slip=Math.max(rear?rearSlip:0,fore?frontSlip:0);
      // v50 (WS6): in snow a slipping tyre throws a white plume of powder instead of smoke.
      if(snow&&slip>=.30&&emit&&rear){
        smokeCredit=Math.min(2,smokeCredit+dt*12*slip);
        while(smokeCredit>=1){smokeCredit--;const side=nextWheel++%2,p=rear.points[side%rear.points.length],out=side?1:-1;
          emit({x:p[0],y:p[1]+.06,z:p[2],vx:cs*out*.35-sn*.6,vy:.5,vz:sn*out*.35+cs*.6,drag:.3,life:.95,s0:.3,s1:1.25,snow:1,
            c0:[.93,.95,.98,.34+.12*slip],c1:[.95,.96,1,0]});}
        return;
      }
      if(snow||slip<.30){smokeCredit=0;return;}
      smokeCredit=Math.min(2,smokeCredit+dt*16*slip);
      const from=(fore&&(!rear||frontSlip>rearSlip))?fore:rear;
      while(smokeCredit>=1){
        smokeCredit--;const side=nextWheel++%2,p=from.points[side%from.points.length],out=side?1:-1;
        if(wet>.35&&emit){for(const q of from.points)spray(emit,q[0],q[1],q[2],sn,cs,from.points.length===1?out:q===from.points[1]?1:-1,Math.max(speed,5*burn),1);continue;}
        const spread=.24+.20*Math.sin(nextWheel*2.4),back=from===driven?1.1*burn:0;
        const vx=cs*out*spread+.23-sn*back,vz=sn*out*spread+.14+cs*back;
        if(emit)emit({x:p[0],y:p[1]+.17,z:p[2],vx,vy:.73,vz,drag:.16,life:1.6,s0:.42,s1:1.70,
          c0:[.72,.72,.70,.30+.14*slip],c1:[.73,.74,.75,0]});
        else {if(smoke.length===32)smoke.shift();smoke.push({x:p[0],z:p[2],vx,vz,time});}
      }
    }
    // A short burst of droplets thrown back and up off a tyre.
    function spray(emit,x,y,z,sn,cs,out,speed,amount){
      const back=1.8+.22*speed,lift=1+.6*Math.random(),wide=(.25+.5*Math.random())*out;
      emit({x,y:y+.12,z,vx:-sn*back+cs*wide,vy:lift,vz:cs*back+sn*wide,g:-9.8,drag:.8,life:.36+.14*Math.random(),
        s0:.12,s1:.55,c0:[.86,.9,.94,.42*amount],c1:[.88,.92,.95,0]});
    }
    function draw2D(ctx,x,z,rx,rz,snow){
      if(!count)return;
      ctx.save();ctx.lineCap='butt';ctx.strokeStyle=snow?'#42525d':'#16191c';
      each(snow,(m,a)=>{
        if(Math.abs(m.b[0]-x)>rx+3||Math.abs(m.b[2]-z)>rz+3)return;
        ctx.lineWidth=m.halfWidth?m.halfWidth*2:.25;
        ctx.globalAlpha=a;ctx.beginPath();ctx.moveTo(m.a[0],m.a[2]);ctx.lineTo(m.b[0],m.b[2]);ctx.stroke();
      });ctx.restore();
    }
    function smoke2D(ctx){
      if(!smoke.length)return;
      ctx.save();ctx.fillStyle='#d6d6d0';
      for(const p of smoke){const age=time-p.time,f=age/1.6;ctx.globalAlpha=.36*(1-f);
        ctx.beginPath();ctx.arc(p.x+p.vx*age,p.z+(p.vz-.23)*age,.24+.65*f,0,Math.PI*2);ctx.fill();}
      ctx.restore();
    }
    function draw3D(gl,compile,vp,eye,snow,restore){
      if(!count)return;
      if(!gpu){
        const shader=compile(GRTireTrails.vertex,GRTireTrails.fragment),vao=gl.createVertexArray(),buf=gl.createBuffer();
        const data=new Float32Array(capacity*10);
        gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
        for(let i=0;i<3;i++){
          gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===2?4:3,gl.FLOAT,false,40,i*12);gl.vertexAttribDivisor(i,1);
        }
        gl.bindVertexArray(null);gpu={shader,vao,buf,data};
      }
      const {shader,vao,buf,data}=gpu;
      let n=0;
      each(snow,(m,alpha)=>{
        if(Math.abs(m.b[0]-eye[0])>125||Math.abs(m.b[2]-eye[2])>125)return;
        const offset=n++*10;data.set(m.a,offset);data.set(m.b,offset+3);
        data[offset+6]=alpha;data[offset+7]=m.snow?1:0;data[offset+8]=m.phase;data[offset+9]=m.halfWidth??.14;
      });
      if(!n)return;
      gl.useProgram(shader.p);gl.uniformMatrix4fv(shader.u.uVP,false,vp);
      gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,n*10);
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
      const cull=gl.isEnabled(gl.CULL_FACE);if(cull)gl.disable(gl.CULL_FACE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n);
      if(cull)gl.enable(gl.CULL_FACE);
      gl.depthMask(true);gl.disable(gl.BLEND);gl.bindVertexArray(null);gl.useProgram(restore);
    }
    return {oil(x,y,z,s,c,r){add([x-s*r,y,z+c*r],[x+s*r,y,z-c*r],.82,false,0);},advance,sample,draw2D,smoke2D,draw3D,each,get count(){return count;}};
  }
  const vertex=`#version 300 es
uniform highp sampler2D uGrLift; float grLiftAt(vec2 xz){if((abs(xz.x+3730.)<=672.&&(xz.y>=-2120.&&xz.y<=507.))||(abs(xz.x+3940.)<=832.&&(xz.y>=5212.4&&xz.y<=7510.))||((xz.x>=-330.&&xz.x<=2912.)&&abs(xz.y-7270.)<=832.))return 0.; ivec2 n=textureSize(uGrLift,0); if(n.x<2)return 0.; vec2 f=clamp((xz-vec2(-3120.0,-2360.0))*0.025,vec2(0.),vec2(n)-1.001); ivec2 i=ivec2(f); vec2 a=f-vec2(i); float h10=texelFetch(uGrLift,i+ivec2(1,0),0).r,h01=texelFetch(uGrLift,i+ivec2(0,1),0).r; if(a.x+a.y<1.){ float h00=texelFetch(uGrLift,i,0).r; return h00+(h10-h00)*a.x+(h01-h00)*a.y; } float h11=texelFetch(uGrLift,i+ivec2(1,1),0).r; return h11+(h01-h11)*(1.-a.x)+(h10-h11)*(1.-a.y); } vec4 grL(vec4 w){ float h=grLiftAt(w.xz); w.y+=h; return w; }     layout(location=0) in vec3 aStart;
    layout(location=1) in vec3 aEnd;
    layout(location=2) in vec4 aStyle;
    uniform mat4 uVP; out vec2 local; flat out vec2 style;
    void main(){
      float along=float(gl_VertexID>>1),side=float(gl_VertexID&1)*2.-1.;
      vec2 delta=aEnd.xz-aStart.xz;
      vec2 across=vec2(-delta.y,delta.x)/max(length(delta),.001);
      vec3 p=mix(aStart,aEnd,along);p.xz+=across*side*aStyle.w;p.y+=.025;
      gl_Position=uVP*grL(vec4(p,1.));gl_Position.z-=.00011*gl_Position.w;
      local=vec2(side,aStyle.z+along*length(delta));style=aStyle.xy;
    }`;
  const fragment=`#version 300 es
    precision mediump float; in vec2 local;flat in vec2 style;out vec4 o;
    void main(){
      float edge=1.-smoothstep(.73,1.,abs(local.x));
      float tread=.88+.12*cos((local.y+abs(local.x)*.06)*31.416);
      vec3 color=mix(vec3(.055,.061,.065),vec3(.27,.32,.36),style.y);
      o=vec4(color,style.x*edge*tread);
    }`;
  return {create,vertex,fragment,capacity,lifetime};
})();


;/* @street-part vehicle-handling.js */
// Player driving model shared by the street camera and the overhead renderer.
// Speeds are metres per second, wheelbase is metres, angles are radians.
const GRDrive = (() => {
  const models=GRContent.vehicles;
  // Use the same taller forward ratios for the gearbox, engine sound and wheels.
  // Keep the original data for reverse, bikes, the wreck and autonomous traffic.
  const streetModels=Object.create(null);
  for(const [name,p] of Object.entries(models)){
    if(name==='bmx'||name==='motorbike'||name==='wreck'){streetModels[name]=p;continue;}
    streetModels[name]={...p,baseTop:p.top,top:p.top*1.12};
  }
  const profile = name => streetModels[name] || streetModels.sedan;
  const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
  const approach = (a,b,rate,dt) => a+(b-a)*(1-Math.exp(-rate*dt));
  const slow = (v,amount) => Math.sign(v)*Math.max(0,Math.abs(v)-amount);
  // Hills (v16.30): the caller sets s.grade, the sine of the road's climb along the car's heading (positive uphill),
  // and gravity pulls along it. A stopped car with no pedal held stays put, as one in gear would.
  const GRAVITY=9.81;
  // Handbrake slides (v16.30): the handbrake loosens the rear (s.rear). While it is loose the car pivots at a rate that
  // does not depend on speed, so the same pull turns the car the same amount at 25 or 45 mph. Let go and the rear grips
  // again over about half a second; steer against the slide and it grips faster and the rotation stops.
  const HANDBRAKE_DRAG=2.68,PIVOT=2.19,PIVOT_SHARE=.74,REAR_RETURN=2.0,REAR_CATCH=5.4,CATCH_HOLD=2.1,SLIDE_INERTIA=.34;
  // Steering by speed (v16.32): parking and city turns keep the whole lock. From 36 mph (CITY) to 50 mph (FREEWAY) the
  // lock narrows until a full turn asks for HEADROOM times what the tyres can give and no more: on US-131 half the stick
  // turns the car about half as hard, and a nudge or a tap of a key turns it a little instead of straight to the limit.
  // Past CITY the wheel also winds on more slowly (letting go is as quick as ever), so a flick at speed is smoothed
  // out. A handbrake slide gets the whole lock back.
  const HEADROOM=1.68,CITY=14,FREEWAY=23,BUILD_SLOW=.00155;
  // Slides (v49). Once the rear is loose the car is steered by its slip angle (beta, between the nose and the travel):
  // the tyres turn the travel toward the nose at what sliding rubber gives (DRIFT_GRIP of the cornering grip), and the
  // body turns so that beta approaches an aim set by the pedals and the wheel. Throttle aims wider and keeps the slide
  // alive; steering into it aims wider still but uses the slide up sooner; a moderate counter-steer balances it and
  // holds it; letting go of the throttle aims at nothing, and the car straightens over about half a second without a
  // snap. Rubber sliding sideways scrubs speed (SCRUB of the grip, by the sine of beta) and the driven wheels mostly
  // spin (DRIFT_THRUST is the share of the push that still drives the car on); locked by the handbrake, they scrub
  // LOCKED more.
  let FIT={brake:1,drift:0};   // v50 (WS4): fitted Motor Works parts for this step
  const DRIFT_FROM=7,DRIFT_OUT=3.5,DRIFT_GRIP=.7,SCRUB=.55,LOCKED=.6,DRIFT_THRUST=.5,BITE=.14,BETA_RATE=3.2,DRIFT_RESPONSE=9,MAX_SPIN=3.4;
  const HAND_ANGLE=.62,HAND_INTO=.5,SWING=1.6,HELD_SWING=1.5,HELD_AFTER=.3,MOST_TURN=2.8,HAND_SPIN=2,SPIN_UNTIL=2.5,SLIDE_ANGLE=.48,INTO_ANGLE=.18,COUNTER_ANGLE=.2,BALANCE=.45,HOLD_DECAY=.36,HOLD_FADE=1.6,LIFT_ANGLE=.2;
  // Each vehicle: the driven axle (1 rear, 0 front, .5 all four), how readily the rear lets go, how long a slide carries.
  // Bikes do not slide this way.
  const CHARACTER={
    hatch:[0,.8,.85],compact:[0,.85,.9],estate:[0,.9,.95],breeze:[0,.85,.9],
    sedan:[1,1,1],ray93:[1,.95,.95],tcup93:[1,.95,1],furbz95:[1,1.05,1.05],wagon:[1,1,1],taxi:[1,1,1],
    cruiser:[1,1.05,1.05],fullsize:[1,1.05,1.05],police:[1,1.05,1.1],angel95:[1,.9,.9],
    classic:[1,1.15,1.1],sunset:[1,1.2,1.15],coupe:[1,1.15,1.15],pickup:[1,1.1,1],
    trail:[.5,.95,.95],swat04:[.5,.8,.85],van:[1,.8,.85],truck:[1,.7,.8],wreck:[1,.9,.8]
  };
  const character=name=>CHARACTER[name]||(models[name]?null:CHARACTER.sedan);
  // v50 (WS6): four kinds of car on top of CHARACTER. power: how readily full gas alone breaks the rear loose (0 never;
  // below 0.5 only in the wet or with Drift parts); flick, lift: how far a weight flick on the brakes or a lift mid-corner
  // swings the rear; angle: a power slide's width; squat, dive, roll: body motion (GRSuspension, the roll); smoke: how
  // much a slide throws; grip: everyday grip; snow: grip on snow and gravel. Low-speed lock and small steering corrections keep the original curve.
  const CLASS={
    fwd:   {kind:'fwd',   power:0,  flick:.55,lift:.34,angle:1,   squat:.9, dive:1,  roll:.95,smoke:.9, grip:1.04,snow:1},
    rwd:   {kind:'rwd',   power:.45,flick:.8, lift:.16,angle:1,   squat:1.1,dive:1,  roll:1,  smoke:1,  grip:1,   snow:1},
    muscle:{kind:'muscle',power:1,  flick:1,  lift:.16,angle:1.12,squat:1.6,dive:1.1,roll:1.25,smoke:1.45,grip:.98,snow:1},
    truck: {kind:'truck', power:.25,flick:.45,lift:.1, angle:.9,  squat:1.2,dive:1.5,roll:1.15,smoke:1,  grip:.97,snow:1},
    awd:   {kind:'awd',   power:0,  flick:.4, lift:.08,angle:.9,  squat:1.1,dive:1.3,roll:1.1, smoke:.9, grip:1,   snow:1.18}};
  const KIND={hatch:'fwd',compact:'fwd',breeze:'fwd',estate:'fwd',sedan:'rwd',police:'rwd',cruiser:'rwd',ray93:'rwd',tcup93:'rwd',
    furbz95:'rwd',wagon:'rwd',taxi:'rwd',wreck:'rwd',sunset:'muscle',classic:'muscle',coupe:'muscle',fullsize:'muscle',
    pickup:'truck',van:'truck',truck:'truck',angel95:'truck',trail:'awd',swat04:'awd'};
  const NEUTRAL={kind:'',power:0,flick:0,lift:0,angle:1,squat:1,dive:1,roll:1,smoke:1,grip:1,snow:1};
  const feel=name=>{const ch=character(name);if(!ch)return NEUTRAL;return CLASS[KIND[name]]||CLASS[ch[0]===0?'fwd':ch[0]<1?'awd':'rwd'];};
  // Throttle oversteer (v50): POWER_RATE is how fast full gas builds the slide (hold) on the most eager car, POWER_FULL the
  // hold at which it is a whole slide; past POWER_TOP the tyres hold. A flick or a lift works from FLICK_FROM to FLICK_TOP
  // after a turn that loaded the car (FLICK_LOAD m/s^2 for FLICK_WINDOW s). Gearbox: the engine voice's change points.
  const POWER_RATE=1.15,POWER_FULL=.55,POWER_TOP=30,POWER_LOAD=5.2,FLICK_FROM=14,FLICK_TOP=31,FLICK_LOAD=4.6,FLICK_WINDOW=.7,FLICK_HOLD=.9,LIFT_HOLD=.8,LIFT_REAR=1.52;
  const CAPS=[.208,.356,.546,.783,1.05],SHIFT_DIP=.45,SHIFT_TIME=.14;
  // 0 on a dry road; 1 in the wettest rain (grip .70) or deep snow (.66).
  const wetOf=grip=>clamp((.97-grip)/.27,0,1);
  function eager(K,grip,power){
    if(!K.power)return 0;
    return clamp((K.power*(1+1.6*wetOf(grip))*(1+.9*FIT.drift)*clamp(power,.5,1.6)-.5)*2,0,2.5);
  }
  // The gearbox, at the points the engine's voice changes gear (GRVehicleAudio): an upshift on the gas dips the push for
  // a moment (s.shiftT) and counts (s.shifts) for the view, the exhaust and the pad.
  function gearbox(car,s,p,input,t){
    const v=Math.abs(car.v),gas=+input.gas||0,g=s.gearN||0;
    s.shiftT=Math.max(0,(s.shiftT||0)-t);
    if(car.v<-.25){s.gearN=0;s.geared=1;return;}
    // A car taken over already moving (a fresh state) finds its gear quietly, as the engine's voice does.
    if(!s.geared){s.geared=1;let n=0;while(n<CAPS.length-1&&v>p.top*CAPS[n]*.82)n++;s.gearN=n;return;}
    if(g<CAPS.length-1&&v>p.top*CAPS[g]*(.74+.19*gas)){s.gearN=g+1;if(gas>.5){s.shiftT=SHIFT_TIME;s.shifts=(s.shifts||0)+1;}}
    else if(g>0&&v<p.top*CAPS[g-1]*(.54+.065*gas))s.gearN=g-1;
  }
  function state() {
    return {side:0, yaw:0, steering:0, hand:0, gear:1, shift:0, brakeLights:false,
      forwardAccel:0, lateralAccel:0, burnout:0, tireSlip:0, rearSlipTravel:0, rear:0, grade:0, brakeLock:0, rearSlip:0, frontSlip:0,
      drift:0, hold:0, beta:0, dir:0, held:0,
      // v50 (WS6): the gearbox, and what a power slide, a flick or a lift keeps between steps
      gearN:0, geared:0, shiftT:0, shifts:0, power:0, loadT:0, loadDir:0, kickT:0, gasT:9};
  }
  function speed(car,s) { return Math.hypot(car.v,s.side); }

  function drivePedals(car,s,p,input,power,grip,dt) {
    const request=Number(input.gas)-Number(input.brake);
    const direction=Math.sign(request),both=input.gas>.04 && input.brake>.04;
    const opposesMotion=request*car.v < -.01;
    const changingGear=direction!==0 && direction!==s.gear;
    // Brake torque holds the body; the driven axle spins up independently.
    const standing=both && Math.abs(car.v)<1.15 && Math.abs(s.side)<.8 && power>0;
    s.burnout=approach(s.burnout,standing?power*Math.min(input.gas,input.brake):0,standing?4.5:7,dt);
    const serviceBrake=both || opposesMotion || changingGear;
    const forward=p.baseTop&&car.v>=0;
    // Hard braking at speed locks the wheels of an old car without ABS (v16.31: tyre marks from all four).
    const pedal=Math.max(Number(input.gas),Number(input.brake)),lock=serviceBrake&&!standing&&pedal>.9&&Math.abs(car.v)>4;
    s.brakeLock=approach(s.brakeLock||0,lock?clamp((Math.abs(car.v)-4)/9,0,1):0,lock?7:12,dt);
    s.brakeLights=!!(serviceBrake || input.hand || (input.brake && Math.abs(car.v)<.1));
    if(serviceBrake) {
      const braking=1.086+(forward?.095*clamp((car.v-5)/15,0,1):0);
      car.v=slow(car.v,p.braking*braking*grip*FIT.brake*dt*Math.max(Number(input.gas),Number(input.brake)));
      if(changingGear && !both && car.v===0) {
        s.shift+=dt;
        if(s.shift>=.156){s.gear=direction;s.shift=0;}
      } else s.shift=0;
    } else {
      s.shift=0;
      if(request && power>0) {
        const limit=(request>0?p.top:Math.min(9,(p.baseTop||p.top)*.24))*power;
        // Most of the extra pull comes on as the car straightens and the driver
        // commits to the throttle. Preserve low-speed feathering and slide balance.
        const traction=forward&&request>0?request*(1-s.hand)*(1-s.drift)*(1-.85*Math.abs(s.steering)):0;
        const roll=clamp(car.v/16,0,1);
        const boost=(1.03+.14/(1+Math.abs(car.v)*.17))*(1+traction*(.15+.09*roll));
        const shove=p.acceleration*(request>0?boost:.74)*power*(1-.77*s.hand)*(1-(1-DRIFT_THRUST)*(s.drift||0))*(1-SHIFT_DIP*(s.shiftT||0)/SHIFT_TIME);
        const available=clamp(1-(Math.abs(car.v)/Math.max(.01,limit))**1.65,0,1);
        car.v+=request*Math.min(shove*available,(9.5+1.05*traction)*grip)*dt;
      }
    }
    const v=Math.abs(car.v);
    // Street tires, springs and Overdrive together can push grip above 1.4.
    // A coasting car still loses a little speed in either direction.
    const resistance=Math.max(.03,.38+.020*v+.00072*v*v+(1-grip)*1.25);
    car.v=slow(car.v,(resistance+s.hand*HANDBRAKE_DRAG*grip)*dt);
    if(s.grade)car.v-=GRAVITY*s.grade*dt;
  }

  // Each corner is checked at the proposed heading, including sideways travel.
  // Indices 0..6 match the 3D damage model. Index 7 is the rear centre.
  // v16.92: the quarter points across the front and back too (8-11), so a pole or a sign post met between a corner and
  // the middle is struck, not slipped past (scripts/vehicle_damage.js VD_PTS has the same points)
  const footprint=[[1,1],[1,-1],[-1,1],[-1,-1],[1,0],[0,1],[0,-1],[-1,0],[1,.5],[1,-.5],[-1,.5],[-1,-.5]];
  function bodyProbe(x,z,h,hl,hw,point) {
    const sin=Math.sin(h),cos=Math.cos(h);
    let hit=null;
    for(let i=0;i<footprint.length;i++){
      const f=footprint[i][0]*hl+(i===4?.10:0), r=footprint[i][1]*hw;
      const xx=x+sin*f+cos*r,zz=z-cos*f+sin*r,object=point(xx,zz);
      if(!object)continue;
      // v16.92: the quarter points (8-11) are for thin posts; a car, a wall or a box is met by the first eight, as before
      if(i>=8&&object.kind!=='pole')continue;
      if(!hit)hit={object,index:i,x:xx,z:zz,mask:0,halfWidth:hw};
      hit.mask|=1<<i;
    }
    return hit;
  }

  // dx, dz: how far the struck point moved this step. The face it came in through is the one it was
  // outside of before the step; judging by depth alone picks a side face when a fast car's corner sinks
  // deeper into an end than the corner overlaps the side, and the car then stops dead on the spot.
  function objectNormal(hit,dx=0,dz=0) {
    const o=hit.object;
    if(typeof o!=='object')return null;
    const x=hit.x-o.x,z=hit.z-o.z;
    if(o.kind==='pole'){const len=Math.hypot(x,z);return len>.001?[x/len,z/len]:null;}
    if(!(o.hl>0 && o.hw>0))return null;
    const sn=Math.sin(o.h),cs=Math.cos(o.h), f=x*sn-z*cs, r=x*cs+z*sn;
    const end=a=>[Math.sign(a)*sn,-Math.sign(a)*cs],side=a=>[Math.sign(a)*cs,Math.sign(a)*sn];
    if(dx||dz){
      const fo=(x-dx)*sn-(z-dz)*cs,ro=(x-dx)*cs+(z-dz)*sn,outF=Math.abs(fo)-o.hl,outR=Math.abs(ro)-o.hw;
      if(outF>0||outR>0)return outF>=outR?end(fo):side(ro);
    }
    return o.hl-Math.abs(f)<o.hw-Math.abs(r)?end(f):side(r);
  }

  function travel(car,s,h,vx,vz,dt,probe,impact) {
    let dx=vx*dt,dz=vz*dt;
    if(Math.abs(dx)+Math.abs(dz)<1e-7 && Math.abs(h-car.h)<1e-7)return;
    // v16.92: a step longer than 0.35 m is checked along its way, in parts of 0.35 m at most, so a fast car meets a pole
    // or a post where it first reaches it, as a short step would, rather than passing it between two frames or landing
    // beyond its middle (where the push would point the wrong way). The driving itself is stepped as before.
    const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.35));
    let hit=null;
    for(let k=1;k<=n&&!hit;k++){
      const f=k/n,hf=car.h+(h-car.h)*f,got=probe(car.x+dx*f,car.z+dz*f,hf);if(!got)continue;
      if(n>1){const g=(k-1)/n;car.x+=dx*g;car.z+=dz*g;car.h+=(h-car.h)*g;dx/=n;dz/=n;dt/=n;h=hf;}
      hit=got;
    }
    const x=car.x+dx,z=car.z+dz;
    if(!hit){car.x=x;car.z=z;car.h=h;return;}
    const previous=probe(car.x,car.z,car.h);
    // Cars originally placed partly in scenery must be able to back out.
    if(previous && previous.object===hit.object && !(hit.mask&~previous.mask) &&
       dx*(car.x-previous.x)+dz*(car.z-previous.z)>0){
      car.x=x;car.z=z;car.h=h;return;
    }
    let normal=objectNormal(hit,dx,dz);
    // A thin pole between two samples contacts the flat bumper, not a rounded
    // corner at each sample. Keep a real glancing normal outside the bumper.
    const post=hit.object;
    if(post?.utility||post?.packPole||post?.fxVariant&&!post.fence){
      const sn=Math.sin(h),cs=Math.cos(h),px=post.x-x,pz=post.z-z;
      const face=Math.sign(px*sn-pz*cs);
      if(Math.abs(px*cs+pz*sn)<=hit.halfWidth && face*(dx*sn-dz*cs)>0 && hit.index!==5 && hit.index!==6)
        normal=[-face*sn,face*cs];
    }
    if(!normal){
      const freeX=Math.abs(dx)>.00001 && !probe(x,car.z,car.h);
      const freeZ=Math.abs(dz)>.00001 && !probe(car.x,z,car.h);
      if(freeX && (!freeZ || Math.abs(dx)>=Math.abs(dz)))normal=[0,-Math.sign(dz)];
      else if(freeZ)normal=[-Math.sign(dx),0];
      else {const length=Math.hypot(vx,vz)||1;normal=[-vx/length,-vz/length];}
    }
    const [nx,nz]=normal;
    const incoming=Math.min(0,vx*nx+vz*nz);
    // Something that can move (a parked car) takes part of the blow and moves off; the car keeps the rest
    // of its speed into it. impact.push is optional: without it everything is a wall, as before.
    const push=impact&&typeof impact.push==='function'&&incoming<-.3?impact.push(hit,{nx,nz,incoming,dt}):null;
    const keep=push?clamp(+push.keep||0,0,-incoming):0;
    let tx=vx-incoming*nx,tz=vz-incoming*nz;
    if(probe(car.x+tx*dt,car.z+tz*dt,car.h)){tx=0;tz=0;}
    else {car.x+=tx*dt;car.z+=tz*dt;}
    // A glancing blow on a wall, rail or parked car turns the vehicle along it, as a barrier deflects
    // a real one, instead of leaving the nose pressed in and the speed scrubbed away.
    const along=Math.hypot(tx,tz);
    if(objectNormal(hit) && along>.8 && -incoming<along*1.2){
      const want=Math.atan2(tx,-tz)+(car.v<0?Math.PI:0);
      const off=Math.atan2(Math.sin(want-car.h),Math.cos(want-car.h));
      const turn=clamp(off,-3.4*dt,3.4*dt);
      if(Math.abs(off)<.9 && !probe(car.x,car.z,car.h+turn))car.h+=turn;
    }
    const bounce=!push&&incoming < -3 ? -.12*incoming : 0;
    const retention=Math.exp(-.50*dt)*(1+.12*incoming/Math.max(1,Math.hypot(vx,vz)));
    const wx=tx*retention+nx*(bounce-keep),wz=tz*retention+nz*(bounce-keep);
    const sn=Math.sin(car.h),cs=Math.cos(car.h),sign=Math.sign(car.v)||1;
    car.v=wx*sn-wz*cs;s.side=wx*cs+wz*sn;s.yaw*=push?.75:.40;s.hold=(s.hold||0)*(push?.7:.3);
    const jolt=push?+push.dv||0:-incoming;
    if(jolt>1)impact(hit,jolt*sign,push&&['sign','mailbox','bin'].includes(push.kind)?jolt:-incoming);
  }

  // Weight (v49): how much more (or less) the tyres turn the car for the load the pedals put on each end.
  const LOAD_TURN=.09,FRONT_PUSH=.08,REAR_ROTATE=.04;
  function balance(ch,s){
    const load=clamp(-s.forwardAccel/9,-1,1);
    return load>0?1+LOAD_TURN*load:1-(REAR_ROTATE*ch[0]-FRONT_PUSH*(1-ch[0]))*load;
  }
  // Starts, holds and ends a slide; returns the yaw rate it asks for, or null when there is none.
  function slideAim(car,s,p,ch,input,grip,t,K,power){
    const travel=Math.hypot(car.v,s.side),beta=travel>.5?Math.atan2(-s.side,car.v):0;
    const gas=+input.gas||0,steer=Math.abs(input.turn),brake=+input.brake||0,w=wetOf(grip);
    s.beta=beta;s.held=input.hand?(s.held||0)+t:0;
    const fit=FIT.drift;
    // v50 (WS6): weight. A hard turn loads the car (s.loadT remembers which way). Then, from 14 to 31 m/s and off the
    // handbrake: turning hard the other way on the brakes swings the rear the new way (a Scandinavian flick, s.rear
    // unloading it for a moment); lifting off while still turned in lets it step out a little (most on a front-driver).
    // Rain and snow (w) need less load and swing it further.
    // During a reversal the rack and the lateral load lag behind the input.
    // Keep the previous turn's load until all three agree on the new direction.
    const loaded=s.steering*input.turn>=0&&s.steering*s.lateralAccel>0&&
      Math.abs(s.lateralAccel)>FLICK_LOAD*(1-.3*w)&&Math.abs(s.steering)>.55;
    if(loaded){s.loadDir=Math.sign(s.steering);s.loadT=FLICK_WINDOW;}else s.loadT=Math.max(0,(s.loadT||0)-t);
    s.kickT=Math.max(0,(s.kickT||0)-t);s.gasT=gas>.5?0:(s.gasT??9)+t;
    if(K.flick&&!input.hand&&(s.drift||0)<.3&&!(s.kickT>0)&&car.v>FLICK_FROM&&car.v<FLICK_TOP){
      if(s.loadT>0&&input.turn*s.loadDir<-.6&&brake>.3){
        s.dir=Math.sign(input.turn);s.hold=Math.max(s.hold||0,FLICK_HOLD*K.flick*(1+.35*w));s.power=1;s.kickT=1.2;s.rear=Math.max(s.rear||0,.6*K.flick);
      }else if(loaded&&gas<.1&&s.gasT<.15&&input.turn*s.loadDir>.6){
        // the weight comes off the rear: it turns in tighter for a moment (s.rear), and steps out a little
        s.dir=s.loadDir;s.hold=Math.max(s.hold||0,LIFT_HOLD*K.lift*(1+.35*w));s.power=1;s.kickT=1.2;s.rear=Math.max(s.rear||0,LIFT_REAR*K.lift*(1+.35*w));
      }
    }
    // v50 (WS6): throttle oversteer. Full gas and a hard turn on a car the gas can break loose (eager: a muscle car on a
    // dry road; other rear-drivers in the wet or with Drift parts) builds the slide up gradually, not all at once. Past
    // POWER_TOP the tyres hold. It starts only in a real corner (the car already pulling POWER_LOAD m/s^2 sideways), so
    // a quick lane change on the gas stays calm. Steering against a slide already going keeps it alive; it does not build it.
    let building=false;
    const e=K.power&&!input.hand?eager(K,grip,power):0,gasFrom=.85-.12*w,steerFrom=.75-.22*w;
    const cornering=Math.abs(s.lateralAccel||0)>POWER_LOAD*(1-.35*w)&&Math.sign(s.lateralAccel||0)===Math.sign(input.turn);
    if(e>0&&gas>gasFrom&&steer>steerFrom&&((s.drift||0)<.05&&cornering||s.power&&(s.drift||0)>=.05&&input.turn*s.dir>0)){
      const pace=clamp((car.v-DRIFT_FROM*(1-.3*fit))/5,0,1)*clamp((POWER_TOP-car.v)/8,0,1);
      const r=POWER_RATE*e*pace*clamp((gas-gasFrom)/(1-gasFrom),.3,1)*clamp((steer-steerFrom)/.15,0,1);
      if(r>0){if(!s.power&&(s.drift||0)<.05)s.dir=Math.sign(input.turn);s.power=1;s.hold=Math.min(1,(s.hold||0)+r*t);building=true;}
    }
    if(input.hand&&car.v>DRIFT_FROM*(1-.3*fit)&&steer>.15){if(s.drift<.05)s.dir=Math.sign(input.turn);s.hold=1;s.power=0;}
    const on=s.hold>.04&&travel>DRIFT_OUT&&(input.hand?steer>.15||s.drift>.5:Math.abs(beta)>.06||building||s.kickT>0);
    // A handbrake slide is whole at once; one the gas or the weight began grows with its hold.
    s.drift=approach(s.drift||0,on?(s.power&&!input.hand?clamp(s.hold/POWER_FULL,0,1):1):0,on?14:7,t);
    if(s.drift<.002){s.drift=0;if(!building&&!(s.kickT>0)){s.hold=0;s.power=0;}return null;}
    // During the first tenth of a second of a flick the rear is still moving
    // across from the previous turn. Keep the direction the driver asked for.
    const sg=s.kickT>1.1&&s.dir&&!input.hand?s.dir:Math.abs(beta)>.05?Math.sign(beta):s.dir||Math.sign(input.turn)||1;s.dir=sg;
    const into=Math.max(0,input.turn*sg),counter=Math.max(0,-input.turn*sg);
    // On the gas the slide is aimed and kept; for its first 0.6 s a flick or a lift is too, brakes or not (v50).
    const pushing=gas>.1&&!input.brake||s.kickT>.6;
    if(!input.hand){
      const balance=gas*clamp(1-Math.abs(counter-BALANCE)/BALANCE,0,1);
      // v50 (WS6): on a wet or snowy road a slide takes longer to gather back (up to 45 % longer).
      s.hold=Math.max(0,s.hold-t*(pushing?HOLD_DECAY*(1-.92*balance)/(ch[2]*(1+fit)):HOLD_FADE)*(1-.31*w));
    }
    // Held, and the slower the car goes, the handbrake swings the tail further round: a U-turn ends facing back.
    const aim=input.hand?Math.min(MOST_TURN,HAND_ANGLE+HAND_INTO*into*(1+SWING*clamp((14-travel)/7,0,1)+HELD_SWING*Math.max(0,s.held-HELD_AFTER))):
      s.hold*(pushing?(SLIDE_ANGLE+INTO_ANGLE*into-COUNTER_ANGLE*counter)*(.9+.1*ch[1])*(s.power?K.angle:1):LIFT_ANGLE);
    const bite=Math.min(1,Math.abs(beta)/BITE),slideGrip=DRIFT_GRIP*p.cornerGrip*grip;
    let want=Math.sign(beta)*slideGrip*bite/Math.max(4,travel)+BETA_RATE*(sg*aim-beta);
    // The locked rear swings round at least this fast while the handbrake is held, as v48's pivot did.
    if(input.hand&&Math.abs(beta)<SPIN_UNTIL)want=sg*Math.max(sg*want,HAND_SPIN*into*grip*p.slide/1.12);
    return clamp(want,-MAX_SPIN,MAX_SPIN);
  }
  // A sliding car's travel turns toward its nose as far as the rubber allows and loses the speed the rubber scrubs;
  // d blends this with the gripping car's, where the sideways part simply dies away.
  function slideTravel(car,s,p,grip,recovery,d,t){
    const sideGrip=s.side*Math.exp(-recovery*t),v=car.v;
    const travel=Math.hypot(car.v,s.side),beta=Math.atan2(-s.side,car.v);
    const slideGrip=DRIFT_GRIP*p.cornerGrip*grip,bite=Math.min(1,Math.abs(beta)/BITE);
    const turned=beta-Math.sign(beta)*Math.min(Math.abs(beta),slideGrip*bite/Math.max(4,travel)*t);
    const left=Math.max(0,travel-(SCRUB+LOCKED*s.hand)*slideGrip*Math.abs(Math.sin(beta))*t);
    car.v=v+(left*Math.cos(turned)-v)*d;
    s.side=sideGrip+(-left*Math.sin(turned)-sideGrip)*d;
  }
  // od: Vivek's Overdrive, 0 to 1. Off the handbrake a slide straightens at once (v50).
  // fitted (v50): Motor Works parts beyond power and grip: brake (stronger brakes) and drift (Drift spec springs and
  // the drift diff, 0 to 1: a slide starts at a lower speed and holds longer on the gas).
  function advance(car,s,name,input,dt,power,grip,probe,impact,focus=0,od=0,fitted=null) {
    if(!(dt>0))return;
    s.surfaceGrip=grip;FIT={brake:fitted?.brake||1,drift:fitted?.drift||0};
    const p=profile(name),ch=character(name),K=feel(name);
    // Sample weight transfer at the Focus rate through a hard turn. Around a
    // brake flick the steering can cross the load threshold within one 60 Hz step.
    const turning=ch&&(input.gas||input.brake)&&car.v>FLICK_FROM&&car.v<FLICK_TOP&&
      (Math.abs(input.turn)>.35||Math.abs(s.steering)>.35);
    const count=Math.ceil(dt*((focus||turning)?120:60)),t=dt/count;
    for(let i=0;i<count;i++){
      const before=car.v,v=Math.abs(before);
      s.hand=approach(s.hand,input.hand?1:0,input.hand?10:5,t);
      const catching=!input.hand&&input.turn!==0&&input.turn*s.yaw<0;
      s.rear=input.hand?approach(s.rear||0,1,10,t):Math.max(0,(s.rear||0)-t*(catching?REAR_CATCH:REAR_RETURN)*(.35+(s.rear||0)));
      const want=ch?slideAim(car,s,p,ch,input,grip,t,K,power):null;
      if(ch)gearbox(car,s,p,input,t);
      drivePedals(car,s,p,input,power,grip,t);
      const returning=input.turn===0 || s.steering*input.turn<0;
      // Ease the first third of stick travel at speed, retain full lock in tight turns.
      const finesse=clamp((v-6)/18,0,1)*(1-s.hand);
      // A firm input on a fast road should not fight both the rack and the tyre limit.
      // Fade in the extra response outside centre. Keep parking, bikes and slides unchanged.
      const road=ch&&before>CITY&&!input.hand?clamp((v-CITY)/12,0,1)**2*Math.max(0,1-s.rear)*(1-(s.drift||0))*(1-focus):0;
      const press=clamp((Math.abs(input.turn)-.20)/.6,0,1);
      const bend=road*press*press*(3-2*press);
      const request=input.turn*(1-(.32-.16*bend)*finesse*(1-Math.abs(input.turn)));
      const winding=!returning&&Math.abs(request)>Math.abs(s.steering);
      const wheel=clamp((Math.abs(s.steering)-.16)/.64,0,1);
      const load=road*wheel*wheel*(3-2*wheel);
      const build=(1+.15*bend)/(1+BUILD_SLOW*(1-.62*bend)*Math.max(0,v-CITY)**2);
      const release=input.turn===0?1+.18*road:1;
      const response=p.response*1.36*(returning?(catching?2.5:2.11)*(1+.44*load)*release:winding?build:1)/(1+.017*v);
      const unwind=returning||!winding;
      s.steering=approach(s.steering,request,response+focus*(unwind?51:17),t);
      const slide=s.rear*clamp((v-2.5)/5,0,1),room=HEADROOM*(1+clamp((FREEWAY-v)/(FREEWAY-CITY),0,1));
      // Use actual wheel travel so grip settles with the wheel after release.
      const corner=p.cornerGrip*(1+.28*load);
      const whole=p.lock/(1+.026*v),grips=Math.atan(room*corner*grip/Math.max(3.5,v)*p.wheelbase/Math.max(.5,v));
      const lock=whole>grips?grips+(whole-grips)*slide:whole, bicycle=car.v*Math.tan(s.steering*lock)/p.wheelbase;
      const maxYaw=corner*grip*(1+slide*p.slide*.85)/Math.max(3.5,v)*(ch&&(input.gas||input.brake)?balance(ch,s):1);
      const grippy=maxYaw*Math.tanh(bicycle*(1+.42*slide)/maxYaw);
      const pivot=Math.sign(bicycle)*Math.max(Math.abs(grippy),PIVOT*p.slide/1.12*grip*Math.min(1,Math.abs(input.turn)+Math.abs(s.steering)));
      let target=grippy+(pivot-grippy)*slide*PIVOT_SHARE;
      if(catching)target*=1-Math.min(1,s.rear*CATCH_HOLD);
      const d=s.drift||0,settle=p.response*(returning?1.75:1.22)*(1-SLIDE_INERTIA*slide)*release;
      if(want!==null&&d>0)target+=(want-target)*d;
      s.yaw=approach(s.yaw,target,settle+(DRIFT_RESPONSE-settle)*d,t);
      // Vivek's Focus. Keep the inner stick gentle, then smoothly turn into a
      // tight arc. Wheelbase limits parking turns, yaw rate limits fast ones.
      // Keep s.yaw as ordinary tire response so the extra spin never persists.
      let assist=0;
      if(focus>0){
        const reach=clamp((Math.abs(s.steering)-.17)/.83,0,1);
        const weight=reach*reach*(3-2*reach);
        const maxRate=3.85+.65*clamp((v-22)/20,0,1)+.90*slide;
        const curve=Math.min(Math.abs(car.v)/(2+.59*p.wheelbase),maxRate);
        const limit=curve*(.75+.25*clamp(grip,0,1));
        assist=focus*weight*(Math.sign(car.v*s.steering)*limit-s.yaw);
      }
      // Guide most of the velocity along the arc. Let the rear step out a bit
      // with the handbrake. All displacement still goes through travel().
      const yaw=s.yaw+assist,rolling=clamp(Math.max(v,d*Math.hypot(car.v,s.side))/.8,0,1);
      const h=car.h+yaw*t*rolling,slip=(s.yaw+assist*(.08+.15*slide))*t*rolling;
      const cs=Math.cos(slip),sn=Math.sin(slip),oldSide=s.side;
      s.side=oldSide*cs-car.v*sn;
      car.v=car.v*cs+oldSide*sn;
      // In a turn, momentum still points toward the old heading. Tires pull it
      // back into line, more slowly while the handbrake unloads the rear axle.
      // Match lateral recovery to the stronger front grip. Otherwise ordinary
      // cornering can leave enough slip to flip the next braking drift.
      const recovery=(10.65+3/(1+v))*(1-.866*slide)*grip/p.slide*(1+.32*load)+focus*(8-5*slide);
      if(d>0)slideTravel(car,s,p,grip,recovery,d,t);
      else s.side*=Math.exp(-recovery*t);
      if(od>0&&!input.hand){s.side*=Math.exp(-5*od*t);s.hold=Math.max(0,(s.hold||0)-6*od*t);}
      if(input.gas===input.brake && Math.abs(car.v)<.025 && Math.abs(s.side)<.025){car.v=0;s.side=0;}
      // A locked axle skids even in a straight line. During a slide rear lateral
      // speed also includes yaw about the centre of the car.
      const rearSide=Math.abs(s.side-yaw*p.wheelbase*.50);
      const rubber=Math.max(s.hand*clamp((v-2)/11,0,1),clamp((rearSide-1.65)/5.5,0,1));
      s.tireSlip=Math.max(s.burnout,rubber,d*clamp(Math.abs(s.beta)/.3,0,1));
      // Which wheels slip: the rear locks under the handbrake and slides in a drift; all four lock under hard
      // braking. Burnouts spin the driven pair; GRTireTrails knows which that is.
      s.rearSlip=Math.max(rubber,s.brakeLock,d*clamp(Math.abs(s.beta)/.3,0,1));s.frontSlip=s.brakeLock;
      // Accumulated rear travel relative to the freely rolling front axle, metres.
      s.rearSlipTravel+=(s.burnout*8.5-s.hand*car.v)*t;
      const f=Math.sin(h),c=Math.cos(h);
      travel(car,s,h,car.v*f+s.side*c,-car.v*c+s.side*f,t,probe,impact);
      s.forwardAccel=approach(s.forwardAccel,clamp((car.v-before)/t,-16,10),7,t);
      s.lateralAccel=approach(s.lateralAccel,clamp((oldSide*cs-before*sn)*(Math.exp(-recovery*t)-1)/t,-16,16),7,t);
    }
  }
  return Object.freeze({state,profile,speed,bodyProbe,advance,feel,wetOf,CLASS,KIND,CAPS});
})();


;/* @street-part vehicle-audio.js */
// Original engine and tire voices. All samples are made at the game's AudioContext rate.
// The player's car and audible traffic can share the native-rate buffer bank per context.
const GRVehicleAudio = (() => {
  const fleet={
    coupe:['six',830,6250,45,1.17], pickup:['eight',610,4800,37,1.12],
    estate:['six',710,5300,40,1], trail:['eight',640,4550,38,1.06], compact:['four',850,6500,40,.94],
    sunset:['eight',710,5590,42,1.27], breeze:['six',690,5260,39,.97],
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
  // v50 (WS6): an exhaust pop on a hard upshift: a low thump falling 150 to 55 Hz with a short lowpassed crackle.
  function exhaustPop(ctx){
    const sr=ctx.sampleRate||44100,n=Math.ceil(.11*sr),buffer=ctx.createBuffer(1,n,sr),data=buffer.getChannelData(0),rand=generator(48611);
    let phase=0,low=0;const a=1-Math.exp(-tau*1400/sr);
    for(let i=0;i<n;i++){const u=i/n,hz=150-95*u;phase+=tau*hz/sr;low+=a*(rand()-low);
      data[i]=(.62*Math.sin(phase)+.5*low*(u<.35?1:0))*smooth(0,.03,u)*Math.exp(-6.5*u);}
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
    const value=kind==='chain'?bicycleLoop(ctx,part==='load'):key==='pass'?roadWash(ctx):key==='pop'?exhaustPop(ctx):part?engineBuffer(ctx,kind,part==='load'):rubberBuffer(ctx,kind);
    if(bank.size>=24)bank.delete(bank.keys().next().value);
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
      // v50 (WS6): the player's car changes gear with GRDrive's gearbox (u.gearIndex), so the dip in the push, the view's
      // kick and the pad's tick land on the note; traffic keeps its own. A hard upshift on a muscle car or a tuned engine pops.
      if(Number.isInteger(u.gearIndex)&&!reversing){
        if(u.gearIndex>gear){shift=1;if(u.pop&&gas>.8&&!u.traffic)shot('pop',launchMix*.5,t);}else if(u.gearIndex<gear)shift=.48;
        gear=clamp(u.gearIndex,0,caps.length-1);
      }else{
      if(first&&speed>2&&!reversing){while(gear<caps.length-1&&speed>top*caps[gear]*.82)gear++;}
      if(reversing){gear=0;shift=0;}
      else if(gear<caps.length-1&&speed>top*caps[gear]*(.74+.19*drive)){gear++;shift=1;}
      else if(gear>0&&speed<top*caps[gear-1]*(.54+.065*drive)){gear--;shift=.48;}
      }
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
      // The wide-open intake used to cover the radio and first impact.
      // Leave idle and coasting intact, easing back only the sustained pull.
      const pullMix=engineMix*(1-.27*clamp(load));
      body.amp.gain.setTargetAtTime(pullMix*bodyLevel*(.135+.155*rev+.05*load+(character?character.idle*(1-rev):0))*(1-.15*shift)*(1-.8*cough),t,cough>.05?.012:.035);
      intake.amp.gain.setTargetAtTime(pullMix*(1-.11*clamp(load))*(character?character.open:1)*(.025+.40*load+.12*rev+.16*burn+(character?character.growl*(1-rev):0))*(1-.52*shift)*(1-.85*cough),t,cough>.05?.012:.027);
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


;/* @street-part traffic-audio.js */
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


;/* @street-part road-audio.js */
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
      places?.update(dt,listener,onFoot,globalThis.GRState?.daylight?.hour??12,globalThis.GRPlaceLife?.arena?.state);
      if(!level){stopEngines();return;}
      alive=true;
      traffic.update(dt,cars,listener,{grip:weatherGrip,onFoot});
      const nextOwner=driver?vehicle:null;
      if(owner&&owner!==nextOwner)player.silence();
      owner=nextOwner;
      if(!driver)return;
      player.update(dt,{active:power>0,model:name,speed:listener.v,gas,brake,hand,cough:vehicle?.cough||0,
        direction:driver.gear,top:GRDrive.profile(name).top,power,accel:driver.forwardAccel,
        slip:driver.tireSlip,burnout:driver.burnout,grip:driver.surfaceGrip??weatherGrip,gearIndex:driver.gearN,
        pop:GRDrive.feel(name).kind==='muscle'||(vehicle?.motor||0)>0});
    }
    function silence(){surroundings.stop();places?.silence();stopEngines();}
    function dispose(){silence();surroundings.dispose();places?.dispose();player.dispose();traffic.dispose();trim.disconnect();}
    return {update,silence,dispose,volume,places};
  }
  return {create};
})();

