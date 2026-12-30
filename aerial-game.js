(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const canvas = el('world'), ctx = canvas.getContext('2d',{alpha:false});
  const keys = new Set(), tiles = new Map(), vehicles = new Map();
  const player = {x:0,z:0,h:0,v:0,phase:0}, camera={x:0,z:0};
  let driveState=GRDrive.state(),traffic=null,fences=null,jump=null,jumpMessageUntil=0;
  function onFootClear(x,z){
    return allowed(x,z) && !GRPropEffects.furnitureHit(x,z,.17) && !fences?.hit(x,z,.17) && !traffic?.hit(x,z,null,.18);
  }
  function startJump(){
    if(!initial||driving||jump||window.GRInteriors?.isOpen())return;
    const parked=around(player.x,player.z,8,8);
    const wall=(x,z)=>!allowed(x,z)||traffic?.hit(x,z,null,.17)||mapDrivePoint(x,z,parked);
    jump=GRFence.plan(player,()=>0,wall,(x,z,y,skip)=>fences?.hit(x,z,0,skip));
    if(!jump)jumpMessageUntil=performance.now()+1350;
    updateHUD();
  }
  function updateJump(dt){
    const t=Math.min(1,(jump.age+=dt)/jump.duration);
    const progress=GRFence.advance(jump,t);
    const x=jump.x+(jump.ex-jump.x)*progress,z=jump.z+(jump.ez-jump.z)*progress;
    if(traffic?.hit(x,z,null,.2)){player.x=jump.x;player.z=jump.z;player.v=0;jump=null;return;}
    player.x=x;player.z=z;
    if(t===1){player.v=jump.speed;jump=null;}
  }
  const streetFurniture=new Map();
  let fittings=[], futureProperties=[], scrap=[], hitAt=-Infinity;
  const paints=['#9d4134','#c1b17d','#597582','#d0c8b7','#5c6765','#774c46','#596e4e'];
  let locations, terrain, mask, coverage, start, ownCar, driving=null, last=0, width=0, height=0, zoom=2.4, hudClock=0, initial=false;
  const mapImg = new Image(), east = window.GREastown;
  const portrait = el('polvoPortrait');
  const portraitCtx = portrait.getContext('2d');
  const portraitAtlas = new Image();
  const portraitActor = {id:0,mode:'player',clip:'Idle'};
  let lastPortraitFrame = -1;
  portraitAtlas.onload = () => { if (portraitCtx) portrait.hidden = false; };
  portraitAtlas.src = 'city3/polvo_expression_strip.png';
  function updatePortrait(now, dt) {
    if (portrait.hidden) return;
    portraitActor.clip = !driving && Math.abs(player.v)>4.4 ? 'Flee' : 'Idle';
    const weights = GRFaces.sample(portraitActor, now/1000, dt);
    const mouth = Math.round(Math.min(1, (weights & 63)/(63*.42))*6);
    const eyelids = Math.round(((weights >> 6) & 63)/63*5);
    const frame = eyelids*7+mouth;
    if (frame===lastPortraitFrame) return;
    const {width,height} = portrait;
    portraitCtx.clearRect(0,0,width,height);
    portraitCtx.drawImage(portraitAtlas,mouth*width,eyelids*height,width,height,0,0,width,height);
    lastPortraitFrame = frame;
  }
  const indoorEntry=el('indoorEntry');
  let indoorNear=null;
  function visitInterior(){
    updateIndoor();
    if(!indoorNear||!window.GRInteriors?.open(indoorNear.interior))return false;
    keys.clear();player.v=0;indoorEntry.hidden=true;return true;
  }
  function updateIndoor(){
    indoorNear=!driving&&[...futureProperties,...(window.GRHouseExteriors?.publicEntries||[])].find(p=>p.interior&&window.GRInteriors?.has(p.interior)&&Math.hypot(player.x-p.entry[0],player.z-p.entry[1])<(p.radius||14));
    indoorEntry.hidden=!indoorNear;
    if(indoorNear)indoorEntry.textContent='Enter '+indoorNear.name;
  }
  indoorEntry.onclick=visitInterior;
  function image(url) { return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Map image unavailable'));img.src=url;}); }
  async function json(url) {const response=await fetch(url);if(!response.ok)throw new Error('Map data unavailable');return response.json();}
  const gridKey=(x,z,size)=>Math.floor(x/size)+','+Math.floor(z/size);
  function allowed(x,z) {
    if(!GRPlayArea.contains(x,z))return false;
    if(GRCoreEdges.blocked(x,z))return false;
    const belknap=GRBelknap.walkable(x,z);if(belknap!==null)return belknap;
    const downtown=GRDowntownDetail.walkable(x,z);if(downtown!==null)return downtown;
    if(window.GRRooseveltBlocks.occupied(x,z))return false;
    if(window.GRPewCampus.occupied(x,z)||window.GRArenaDistrict.occupied(x,z)||window.GRMedicalMile.occupied(x,z)||!coverage.has(gridKey(x,z,1000))||east?.blocks(x,z))return false;
    if(window.GRPewClear.replaced(x,z))return true;
    const mx=Math.floor((x-locations.minX)/locations.mpp), mz=Math.floor((z-locations.minZ)/locations.mpp);
    if(mx<0||mz<0||mx>=terrain.width||mz>=terrain.height)return false;
    const i=(mz*terrain.width+mx)*4, r=mask[i],g=mask[i+1],b=mask[i+2];
    return !((r===47&&g===88&&b===126)||(r===36&&g===38&&b===44)||(r===24&&g===25&&b===29)||(r===123&&g===124&&b===125)||(r===87&&g===146&&b===153));
  }
  function clearSpot(x,z) {
    if(allowed(x,z))return {x,z};
    for(let r=1;r<=32;r+=1.4)for(let a=0;a<Math.PI*2;a+=.45){const xx=x+r*Math.sin(a),zz=z+r*Math.cos(a);if(allowed(xx,zz))return {x:xx,z:zz};}
    return {x,z};
  }
  function mapDrivePoint(x,z,nearby){
    if(!allowed(x,z))return true;
    for(const c of nearby){
      const dx=x-c.x,dz=z-c.z,sn=Math.sin(c.h),cs=Math.cos(c.h);
      if(Math.abs(dx*sn-dz*cs)<c.hl && Math.abs(dx*cs+dz*sn)<c.hw)return c;
    }
    return null;
  }
  function starterCar(spot,h){
    const spec=fleetLayout.sedan,hl=(spec[3]+spec[4])*.5-.13,hw=spec[5]-.11;
    const nearby=around(spot.x,spot.z,49,49),point=(x,z)=>mapDrivePoint(x,z,nearby);
    const sn=Math.sin(h),cs=Math.cos(h);
    // Prefer the original spot alongside Polvo. Check the car and a short
    // pull-away path against the real map before accepting an alternate spot.
    for(const radius of [3.5,5.4,2.3,7,10,14,20,28,38]){
      for(let i=0;i<12;i++){
        const a=h+i*Math.PI/6,x=spot.x+Math.cos(a)*radius,z=spot.z+Math.sin(a)*radius;
        const blocked=[0,1.5,3,4.5,6].some(d=>GRDrive.bodyProbe(x+sn*d,z-cs*d,h,hl,hw,point));
        if(blocked)continue;
        if(radius>6){
          const offset=hw+1.05;
          const side=[-1,1].find(side=>!point(x+side*cs*offset,z+side*sn*offset));
          if(!side)continue;
          player.x=camera.x=x+side*cs*offset;player.z=camera.z=z+side*sn*offset;
        }
        return {x,z,h,col:0,model:'sedan',origin:null};
      }
    }
    return null;
  }
  const changedMapCars=new Set();
  function fileCar(c) {
    if(!Object.hasOwn(c,'origin')){
      c.origin=GRSession.pose(c);c.fromMap=true;
    }else changedMapCars.add(c);
    const spec=fleetLayout[c.model]||fleetLayout.sedan;
    c.hl=(spec[3]+spec[4])*.5-.13;c.hw=Math.max(.65,spec[5]-.11);
    const key=gridKey(c.x,c.z,80);if(!vehicles.has(key))vehicles.set(key,[]);
    vehicles.get(key).push(c);c.bucket=key;
  }
  function unfile(c) {
    const list=vehicles.get(c.bucket);if(!list)return;
    const i=list.indexOf(c);
    if(i!==-1){
      list.splice(i,1);c.bucket=null;
      if(c.fromMap)changedMapCars.add(c);else changedMapCars.delete(c);
    }
  }
  function around(x,z,rx,rz) {
    const result=[];for(let i=Math.floor((x-rx)/80);i<=Math.floor((x+rx)/80);i++)
      for(let j=Math.floor((z-rz)/80);j<=Math.floor((z+rz)/80);j++){const a=vehicles.get(i+','+j);if(a)result.push(...a);}
    return result;
  }
  function nearest() {
    let best=traffic?.entry({x:player.x,z:player.z})||null,distance=best?Math.hypot(best.x-player.x,best.z-player.z):7.5;
    for(const c of around(player.x,player.z,9,9)){const d=Math.hypot(c.x-player.x,c.z-player.z);if(d<distance&&(c.hp??1000)>0){best=c;distance=d;}}
    return best;
  }
  const fleeingDrivers=[];
  function useCar() {
    if(jump)return;
    if(driving){
      const c=driving;if(GRDrive.speed(player,driveState)>2.4)return;
      Object.assign(c,{x:player.x,z:player.z,h:player.h});fileCar(c);driving=null;
      for(const side of [-1,1]){const xx=c.x+side*Math.cos(c.h)*2,zz=c.z+side*Math.sin(c.h)*2;if(allowed(xx,zz)){player.x=xx;player.z=zz;break;}}
    }else{
      let c=nearest();if(!c)return;
      if(traffic?.remove(c)){
        const side=Math.cos(c.h),sz=Math.sin(c.h);
        fleeingDrivers.push({x:c.x-side*1.45,z:c.z-sz*1.45,dx:-side,dz:-sz,age:0});
        // The driver leaves the actual vehicle. Its HP, deformation and lost trim stay attached.
        c.origin=null;fileCar(c);
      }
      unfile(c);lastUsedCar=driving=c;Object.assign(player,{x:c.x,z:c.z,h:c.h});
    }
    driveState=GRDrive.state();player.v=0;updateHUD();canvas.focus({preventScroll:true});
  }
  function reset(i) {
    GRWorld.race.cancel();lastUsedCar=null;fleeingDrivers.length=0;jump=null;jumpMessageUntil=0;traffic?.reset();
    driveState=GRDrive.state();
    if(driving&&driving!==ownCar){Object.assign(driving,{x:player.x,z:player.z,h:player.h});fileCar(driving);}
    if(ownCar)unfile(ownCar);scrap=[];hitAt=-Infinity;driving=null;start=locations.starts[i];const spot=clearSpot(start.x,start.z);fences?.stream(spot.x,spot.z);
    Object.assign(player,spot,{h:start.h,v:0,phase:0});Object.assign(camera,spot);
    ownCar=start.walk?null:starterCar(spot,start.h);if(ownCar)fileCar(ownCar);updateHUD();canvas.focus({preventScroll:true});
  }
  const carHealthHUD=GRVehicleHealth.mount(el('vehicleHealth'));
  function updateHUD(){
    carHealthHUD.update(driving?(driving.hp??1000):null,false);
    el('vehicleHealth').closest('.status')?.classList.toggle('withVehicleHealth',!!driving);
    GRPropEffects.updateGlassAction();
    const stop=driving?'Driving':'On foot';const mph=(driving?GRDrive.speed(player,driveState):Math.abs(player.v))*2.237;
    el('speed').textContent=driving?stop+' · '+Math.round(mph)+' MPH':stop+(Math.abs(player.v)>4?' · Sprinting':'');
    const name=start?.n||'Grand Rapids';let text=name.split(' (')[0];if(Math.hypot(player.x-start.x,player.z-start.z)>130){
      let near=null,best=250;for(const road of locations.labels){if(/pavement|approach|seam|connector|carriageway/i.test(road.n))continue;const d=Math.hypot(player.x-road.x,player.z-road.z);if(d<best){best=d;near=road.n;}}
      text=near||'Grand Rapids';
    }
    const property=futureProperties.find(p=>Math.hypot(player.x-p.x,player.z-p.z)<=15);
    if(!property&&east&&Math.hypot(player.x-east.place.x,player.z-east.place.z)<63)text=east.place.name;
    el('location').textContent=property?property.name+' · Future property':text;el('enter').textContent=driving?'Exit car':'Enter car';el('enter').disabled=driving?GRDrive.speed(player,driveState)>2.4:!nearest();
    el('jumpFence').hidden=!!driving;
    if(jump)el('speed').textContent='Vaulting';
    else if(!driving&&performance.now()<jumpMessageUntil)el('speed').textContent='Face a nearby fence with room to land';
    el('pace').textContent=driving?'Handbrake':'Sprint';
    el('hintText').textContent=GRBindings.describe(driving?'W / ↑ gas · S / ↓ brake, hold for reverse · Space handbrake · F exit':'WASD or arrows to move · Q jump fence · Shift sprint · F enter car');updateIndoor();
    if(driving&&driving.hp<995)el('speed').textContent+=' · '+(driving.hp<=0?'Wrecked':driving.hp<235?'Engine damaged':'Bodywork damaged');
  }
  function resize(){width=innerWidth;height=innerHeight;const limit=GRSession.settings.quality==="low"?1:GRSession.settings.quality==="high"?2.5:1.75;const d=Math.min(devicePixelRatio||1,limit);canvas.width=Math.round(width*d);canvas.height=Math.round(height*d);ctx.setTransform(d,0,0,d,0,0);}
  function requestTile(tx,tz) {
    const k=tx+','+tz;if(!coverage.has(k))return null;
    let tile=tiles.get(k);if(!tile){tile={img:new Image(),ok:false,last:performance.now()};tiles.set(k,tile);tile.img.onload=()=>{tile.ok=true};tile.img.onerror=()=>{tile.failed=true};tile.img.src='aerial/'+tx+'_'+tz+'.webp';}tile.last=performance.now();return tile;
  }
  function drawMap(){
    const left=camera.x-width/(2*zoom),top=camera.z-height/(2*zoom);
    ctx.save();ctx.translate(width/2,height/2);ctx.scale(zoom,zoom);ctx.translate(-camera.x,-camera.z);
    ctx.fillStyle='#687b62';ctx.fillRect(left,top,width/zoom,height/zoom);
    ctx.drawImage(mapImg,locations.minX,locations.minZ,mapImg.width*locations.mpp,mapImg.height*locations.mpp);
    for(let x=Math.floor(left/1000);x<=Math.floor((left+width/zoom)/1000);x++)
      for(let z=Math.floor(top/1000);z<=Math.floor((top+height/zoom)/1000);z++){const t=requestTile(x,z);if(t?.ok)ctx.drawImage(t.img,x*1000,z*1000,1000.1,1000.1);}
    const rx=width/(2*zoom)+8, rz=height/(2*zoom)+8;
    GRCoreEdges.draw(ctx,camera.x,camera.z,rx,rz);
    GRMedicalMap.drawAerial(ctx,camera.x,camera.z,rx,rz); GRDowntownPlaces.aerial(ctx,camera.x,camera.z,rx,rz);GRRooseveltMap.aerial(ctx,camera.x,camera.z,rx,rz);GRCoreMap.overhead(ctx,player,camera,rx,rz,zoom);
    for(let i=Math.floor((camera.x-rx)/80);i<=Math.floor((camera.x+rx)/80);i++)
      for(let j=Math.floor((camera.z-rz)/80);j<=Math.floor((camera.z+rz)/80);j++)
        for(const [x,,z,h,kind] of streetFurniture.get(i+','+j)||[]) if(Math.abs(x-camera.x)<rx&&Math.abs(z-camera.z)<rz){
      if(kind==='cover'){
        ellipse(x,z,.35,.35,'#52514c');ellipse(x,z,.20,.20,'#333733');
      }else{
        ellipse(x+.17,z+.17,.21,.18,'#262d26a0');ellipse(x,z,.12,.12,'#a19d87');
      }
    }
    if(camera.x>2020&&camera.x<2380&&Math.abs(camera.z-1315)<105){
      ctx.save();ctx.strokeStyle='#83574a';ctx.globalAlpha=.64;ctx.lineWidth=17;
      ctx.beginPath();ctx.moveTo(2065,1310.5);ctx.lineTo(2330,1317.8);ctx.stroke();ctx.restore();
    }
    tireTrails.draw2D(ctx,camera.x,camera.z,rx,rz,!!daylight.sample().snow);
    mapSteps.drawMap(ctx,mapTick);
    GRDowntownDetail.aerial(ctx,camera.x,camera.z,rx,rz); GRTrees.overhead(ctx,camera.x,camera.z,rx,rz); GRBelknap.aerial(ctx,camera.x,camera.z,rx,rz);
    fences?.draw(ctx,camera.x,camera.z,rx,rz);
    drawEastown(rx,rz);GRPropEffects.render2D(ctx,camera.x,camera.z,rx,rz);
    for(const h of window.GRHouseExteriors?.houses||[])if(Math.abs(h.x-camera.x)<rx&&Math.abs(h.z-camera.z)<rz){
      ctx.save();ctx.translate(h.x,h.z);ctx.rotate(-h.a);
      const x=-h.w/2,z=-h.depth/2;
      ctx.fillStyle='#20232577';ctx.fillRect(x+.65,z+.80,h.w+.55,h.depth+.50);
      ctx.fillStyle=h.roof;ctx.fillRect(x-.35,z-.30,h.w+.70,h.depth+.60);
      ctx.fillStyle=h.brick?'#777a72':'#424a50';ctx.fillRect(x+.05,z+.06,h.w*.48,h.depth-.12);
      ctx.fillStyle=h.brick?'#c0bbaa':'#343539';ctx.fillRect(h.brick?-3.8:-h.w*.52,h.depth/2-.03,h.brick?5.1:h.w*1.04,h.brick?1.65:.78);
      ctx.strokeStyle='#202728';ctx.lineWidth=.13;ctx.strokeRect(x-.35,z-.32,h.w+.70,h.depth+.60);ctx.restore();
    }
    for(const m of window.GRHouseExteriors?.publicEntries||[])if(Math.abs(m.entry[0]-camera.x)<rx&&Math.abs(m.entry[1]-camera.z)<rz)ellipse(m.entry[0],m.entry[1],1.15,1.15,'#9bf1de');
    for(const p of futureProperties) if(Math.abs(p.x-camera.x)<rx && Math.abs(p.z-camera.z)<rz){
      ctx.save();ctx.translate(p.x,p.z);ctx.fillStyle='#183e37';ctx.strokeStyle='#9bf1de';ctx.lineWidth=.26;
      ctx.beginPath();ctx.moveTo(-1.24,.94);ctx.lineTo(-1.24,-.22);ctx.lineTo(0,-1.53);ctx.lineTo(1.24,-.22);ctx.lineTo(1.24,.94);
      ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle='#9bf1de';ctx.fillRect(-.24,.17,.48,.66);ctx.restore();
    }
    for(const p of fleeingDrivers){
      ctx.save();ctx.translate(p.x,p.z);ctx.rotate(Math.atan2(p.dx,-p.dz));
      const stride=Math.sin(p.age*12)*.20;
      ellipse(-.22,stride,.18,.35,'#30343a');ellipse(.22,-stride,.18,.35,'#30343a');
      ellipse(0,0,.48,.24,'#747c6c');ellipse(0,-.12,.26,.27,'#855f47');ctx.restore();
    }
    for(const b of scrap){
      ctx.save();ctx.translate(b.x,b.z);ctx.rotate(b.h);ctx.fillStyle='#252628';ctx.fillRect(-.67,-.11,1.34,.22);ctx.restore();
    }
    for(const c of around(camera.x,camera.z,width/(2*zoom)+8,height/(2*zoom)+8))drawCar(c, c===ownCar&&!driving);
    if(traffic)for(const c of traffic.cars)if(Math.abs(c.x-camera.x)<rx&&Math.abs(c.z-camera.z)<rz)drawCar(c,false);
    GRActivities.drawCourse(ctx,camera.x,camera.z,Math.hypot(rx,rz));
    const rival=GRWorld.race.rival();if(rival)drawCar(rival,false);
    drawMapCrew(rx,rz);
    if(driving)drawCar({...driving,x:player.x,z:player.z,h:player.h},true);else drawPed();
    tireTrails.smoke2D(ctx);
    ctx.restore();
    if(tiles.size>12){const age=performance.now()-8000;for(const [key,t] of tiles)if(t.last<age)tiles.delete(key);}
  }
  function drawEastown(rx,rz){
    if(!east||Math.abs(camera.x-east.place.x)>rx+55||Math.abs(camera.z-east.place.z)>rz+35)return;
    ctx.save();
    const brick=ctx.createLinearGradient(3357,0,3436,0);
    brick.addColorStop(0,'#8d514100');brick.addColorStop(.14,'#8d514179');
    brick.addColorStop(.86,'#8d514179');brick.addColorStop(1,'#8d514100');
    ctx.fillStyle=brick;ctx.fillRect(3357,1307,79,20.2);
    ctx.fillStyle='#777366';ctx.fillRect(3365,1281.4,59,23.9);
    ctx.fillStyle='#b1a394';ctx.fillRect(3364,1300.2,62,5.2);
    ctx.strokeStyle='#877b70';ctx.lineWidth=.11;
    for(let x=3364;x<3426;x+=1.84){ctx.beginPath();ctx.moveTo(x,1300.26);ctx.lineTo(x,1305.17);ctx.stroke();}
    for(const s of east.stores){
      ctx.save();ctx.translate(s.x,s.z);ctx.rotate(-s.a);
      const z=-s.depth/2,w=s.w;
      ctx.fillStyle='#242726';ctx.fillRect(-w/2+.38,z+.62,w+.43,s.depth+.43);
      ctx.fillStyle=s.roof;ctx.fillRect(-w/2,z,w,s.depth);
      ctx.strokeStyle='#333631';ctx.lineWidth=.18;ctx.strokeRect(-w/2+.4,z+.4,w-.8,s.depth-.8);
      for(const [x,y] of [[-2.1,-2.9],[1.45,2.45]]){ctx.fillStyle='#827c6e';ctx.fillRect(x-.72,y-.80,1.44,1.60);}
      const f=-z;
      ctx.fillStyle=s.art==='wood'?'#846339':s.art==='billy'?'#ded8be':'#815241';
      ctx.fillRect(-w/2,f-.30,w,.82);
      if(s.art==='wood'){
        ctx.beginPath();ctx.moveTo(-5,f);ctx.lineTo(2.9,f+1.34);ctx.lineTo(6,f+.20);ctx.closePath();ctx.fill();
        ctx.strokeStyle='#b18c51';for(let i=0;i<12;i++){
          ctx.beginPath();ctx.moveTo(2.9,f+1.28);ctx.lineTo(-5.3+i*.95,f-.26);ctx.stroke();
        }
      }else if(s.art==='billy'){
        ctx.fillStyle='#1d3441';ctx.fillRect(-2.7,f-.25,5.4,.72);ctx.fillRect(3.65,f,.24,1.6);
      }
      ctx.restore();
    }
    for(const x of [3366.4,3380.4,3400.6,3417.9])ellipse(x,1304.8,.43,.34,'#e4cca5');
    for(const x of [3387.8,3389.05,3390.3]){
      ctx.strokeStyle='#394e43';ctx.lineWidth=.14;ctx.strokeRect(x-.11,1302.6,.22,.72);
    }
    for(const x of [3372.0,3420.35])ellipse(x,1304.25,.75,.71,'#53744a');
    ctx.restore();
  }
  function ellipse(x,y,rx,ry,fill){ctx.fillStyle=fill;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();}
  function bodyPath(w,a,b){
    ctx.beginPath();ctx.moveTo(-w*.77,-a);ctx.lineTo(w*.77,-a);ctx.lineTo(w,-a+.36);
    ctx.lineTo(w,b-.26);ctx.lineTo(w*.77,b);ctx.lineTo(-w*.77,b);ctx.lineTo(-w,b-.26);ctx.lineTo(-w,-a+.36);ctx.closePath();
  }
  // Atlas cells are orthographic renders of the actual 3D paint variants, at 21 px/m.
  // Intact cars use one blit. The second bank and four trim masks are used after damage.
  const fleetLayout = {"wagon":[0,4,60,2.29,2.3,0.92],"sedan":[4,3,64,2.41,2.45,1.04],"hatch":[7,3,68,2.12,2.08,0.95],"van":[10,4,72,2.35,2.35,1.22],"cruiser":[14,3,76,2.76,2.7,1.0],"police":[17,1,80,2.76,2.7,1.0],"taxi":[18,1,84,2.72,2.7,1.0],"wreck":[19,1,88,2.39,2.35,0.89],"classic":[20,6,92,2.16,2.16,0.87],"truck":[26,4,96,2.33,2.79,1.14]};
  const fleetImage = new Image();
  let fleetReady=false;
  fleetImage.onload=()=>{fleetReady=fleetImage.naturalWidth===640 && fleetImage.naturalHeight===1280;};
  fleetImage.src='aerial/vehicles.png';
  // The crew's cars (v16.57) have no overhead picture: a similar car stands in.
  fleetLayout.ray93=fleetLayout.sedan;fleetLayout.furbz95=fleetLayout.cruiser;fleetLayout.angel95=fleetLayout.van;fleetLayout.tcup93=fleetLayout.hatch;
  const starterSprites=new Image();let starterReady=false;
  starterSprites.onload=()=>{starterReady=starterSprites.naturalWidth===256&&starterSprites.naturalHeight===256;};
  starterSprites.src='aerial/starter-cars.png';

  function drawAerialWheels(c,active,hw,front,back){
    const playerCar=active&&driving;
    if(!playerCar&&!(zoom>2.7&&c.r))return;
    const radius=GRWheelMotion.radius[c.model]||.33;
    const phase=GRWheelMotion.roll(playerCar?driving:c,c,radius);
    const slip=playerCar?(driveState.rearSlipTravel||0)/radius:0;
    const angle=playerCar?driveState.steering*GRWheelMotion.lock(c.model,player.v):c.frontTireYaw||0;
    GRWheelMotion.overhead(ctx,c,phase,slip,hw,front,back,angle);
  }
  function drawFleetCar(c,active,spec){
    const [first,variants,parts,front,back,hw]=spec;
    const paint=first+(c.col%variants),nose=c.nose||0,tail=c.tail||0,missing=c.missing||0;
    const f=front-nose*.46,b=back-tail*.40;
    ctx.save();ctx.translate(c.x,c.z);ctx.rotate(c.h);
    ctx.fillStyle='#19232270';ctx.beginPath();ctx.roundRect(-hw+.12,-f+.18,hw*2,f+b,.32);ctx.fill();
    if(c.hp<=0)ctx.filter='grayscale(.9) brightness(.50)';
    function sprite(index){
      const starter=starterReady&&!missing&&index===paint&&(index===14||index===4);
      const sheet=starter?starterSprites:fleetImage,scale=starter?2:1;
      const x=starter?(index===14?0:128):(index%10)*64,y=starter?0:Math.floor(index/10)*128;
      if(!nose&&!tail){ctx.drawImage(sheet,x,y,64*scale,128*scale,-32/21,-64/21,64/21,128/21);return;}
      // Crumple the two ends independently; keep the roof, doors and cabin at full size.
      const bonnet=Math.round(64-(front-.88)*21),boot=Math.round(64+(back-.85)*21);
      const dz=nose*.46,rz=tail*.40;
      ctx.drawImage(sheet,x,y,64*scale,bonnet*scale,-32/21,-64/21+dz,64/21,bonnet/21-dz);
      ctx.drawImage(sheet,x,y+bonnet*scale,64*scale,(boot-bonnet)*scale,-32/21,(bonnet-64)/21,64/21,(boot-bonnet)/21);
      ctx.drawImage(sheet,x,y+boot*scale,64*scale,(128-boot)*scale,-32/21,(boot-64)/21,64/21,(128-boot)/21-rz);
    }
    if(!missing)sprite(paint);
    else{
      sprite(30+paint);
      for(let i=0;i<4;i++)if(!(missing&(1<<i)))sprite(parts+i);
    }
    if(c.hp<=0)ctx.filter='none';
    drawAerialWheels(c,active,hw,front,back);
    if(active&&driving&&c.hp!==0&&!(missing&2)&&driveState.brakeLights){
      ctx.fillStyle='#ff6752';
      for(const side of [-1,1])ctx.fillRect(side*hw*.60-.16,b-.22,.32,.13);
    }
    if(active){
      ctx.strokeStyle='#efd39b';ctx.lineWidth=.12;
      ctx.strokeRect(-hw-.16,-f-.21,(hw+.16)*2,f+b+.42);
    }
    ctx.restore();
  }
  function drawCar(c,active){
    if(c.freight){GRFreight.overhead(ctx,c);return;}
    const spec=fleetLayout[c.model];
    if(fleetReady&&spec){drawFleetCar(c,active,spec);return;}
    ctx.save();ctx.translate(c.x,c.z);ctx.rotate(c.h);
    const L=/truck|van|wagon/.test(c.model)?2.55:/hatch/.test(c.model)?2.02:2.3;
    const n=c.nose||0,t=c.tail||0,f=L-n*.46,b=L-t*.40,paint=c.hp<=0?'#474640':paints[c.col%paints.length];
    ctx.fillStyle='#28333488';ctx.beginPath();ctx.roundRect(-1,-f+.21,2.27,f+b+.15,.30);ctx.fill();
    if(active&&driving||zoom>2.7&&c.r)drawAerialWheels(c,active,1.05,L,L);
    else {ctx.fillStyle='#242a29';for(const y of [-L*.60,L*.64])for(const x of [-1.08,.87])ctx.fillRect(x,y-.31,.23,.65);}
    bodyPath(.99,f,b);ctx.fillStyle=paint;ctx.fill();ctx.strokeStyle='#2e3130';ctx.lineWidth=.08;ctx.stroke();
    if(zoom>2.7){
      const shine=ctx.createLinearGradient(-.95,0,.88,0);shine.addColorStop(0,'#0004');shine.addColorStop(.50,'#fff2');shine.addColorStop(1,'#0004');
      bodyPath(.99,f,b);ctx.fillStyle=shine;ctx.fill();
    }
    ctx.fillStyle='#303d42';ctx.beginPath();ctx.roundRect(-.76,-1.15,1.52,2.42,.17);ctx.fill();
    ctx.fillStyle=paint;ctx.beginPath();ctx.roundRect(-.64,-.54,1.28,1.18,.14);ctx.fill();
    ctx.fillStyle='#adbeb8';ctx.fillRect(-.66,-1.07,1.32,.09);
    ctx.fillStyle='#7b979a';ctx.fillRect(-.60,.82,1.20,.12);
    for(const x of [-.99,.96]){
      if(!((x<0?4:8)&(c.missing||0))){ctx.fillStyle='#282d31';ctx.fillRect(x-.09,-.87,.18,.28);}
      ctx.fillStyle='#1f222585';ctx.fillRect(x,-.14,.034,.54);
    }
    if(!(c.missing&1)){
      ctx.fillStyle='#414039';ctx.fillRect(-.70,-f+.06,1.40,.15);ctx.fillStyle='#ebdfbb';
      ctx.fillRect(-.85,-f+.18,.42,.16);ctx.fillRect(.43,-f+.18,.42,.16);
    }
    if(!(c.missing&2)){
      ctx.fillStyle='#35393d';ctx.fillRect(-.73,b-.20,1.46,.14);ctx.fillStyle='#ba5548';ctx.fillRect(-.86,b-.33,.38,.16);ctx.fillRect(.48,b-.33,.38,.16);
      ctx.fillStyle='#d5c8a9';ctx.fillRect(-.21,b-.22,.42,.11);
    }
    if(n>.16||t>.16){ctx.strokeStyle='#18181b';ctx.lineWidth=.11;for(const [d,y] of [[n,-f+.48],[t,b-.49]])if(d>.16){ctx.beginPath();ctx.moveTo(-.73,y);ctx.lineTo(-.11,y+d*.19);ctx.lineTo(.22,y-d*.24);ctx.lineTo(.71,y+.07);ctx.stroke();}}
    if(active){ctx.strokeStyle='#f0d28c';ctx.lineWidth=.13;ctx.strokeRect(-1.21,-f-.27,2.42,f+b+.54);}ctx.restore();
  }
  function bump(c,v,rear=false,share=1){
    const speed=Math.abs(v);if(speed<4||c.hp===0)return;
    if(c.fromMap||c.bucket!=null)changedMapCars.add(c);
    c.hp=Math.max(0,(c.hp??1000)-share*Math.min(270,Math.pow(speed-3.6,1.36)*2.4));
    if(speed<8)return;
    const k=rear?'tail':'nose',id=rear?2:1;c[k]=Math.min(1.2,(c[k]||0)+(speed-7)*.044);
    if((c[k]>.86||speed>=29)&& !(c.missing&id)){
      c.missing=(c.missing||0)|id;
      const d=rear?-1:1, fx=Math.sin(c.h)*d, fz=-Math.cos(c.h)*d;
      scrap.push({x:c.x+fx*2.1,z:c.z+fz*2.1,vx:fx*3.3,vz:fz*3.3,h:c.h,life:9});
      if(scrap.length>16)scrap.shift();
    }
  }
  const tireTrails=GRTireTrails.create();
  function driveOnMap(dt,turn) {
    const nearby=around(player.x,player.z,10,10);
    const point=(x,z)=>mapDrivePoint(x,z,nearby) || GRPropEffects.furnitureHit(x,z) || fences?.hit(x,z) || traffic?.hit(x,z);
    const probe=(x,z,h)=>GRDrive.bodyProbe(x,z,h,driving.hl,driving.hw,point);
    const impact=(hit,speed)=>{
      GRPropEffects.impact(hit.object,hit.x,hit.z,null,speed,player.h);
      const now=performance.now();
      if(now-hitAt<=225 || Math.abs(speed)<4)return;
      hitAt=now;Object.assign(driving,{x:player.x,z:player.z,h:player.h});
      const rear=hit.index===2 || hit.index===3 || hit.index===7;
      bump(driving,speed,rear,.55);   // the player's own car takes 55%, as in the street view (v16.21)
      if(hit.object?.model){
        const other=hit.object;
        const local=(hit.x-other.x)*Math.sin(other.h)-(hit.z-other.z)*Math.cos(other.h);
        bump(other,speed*.79,local<0);
      }
    };
    const hp=driving.hp??1000,power=hp<=0?0:hp<430?.55+.45*hp/430:1;
    const px=Math.floor((player.x-locations.minX)/locations.mpp);
    const pz=Math.floor((player.z-locations.minZ)/locations.mpp);
    const i=(pz*terrain.width+px)*4;
    const grass=(mask[i]===84&&mask[i+1]===108&&mask[i+2]===60)||(mask[i]===108&&mask[i+1]===130&&mask[i+2]===97);
    const input={gas:keys.has('up'),brake:keys.has('down'),hand:keys.has('fast'),turn};
    globalThis.GRController?.drive(input);
    const snow=!!daylight.sample().snow,grip=(grass?.72:1)*(snow?.68:1);
    GRDrive.advance(player,driveState,driving.model,input,dt,power,grip,probe,impact);
    tireTrails.sample(player,driveState,GRDrive.profile(driving.model).wheelbase,driving.hw,
      snow?'snow':grass?'grass':'road',dt,()=>0);
  }
  const mapPatches=GRFootsteps.fixtures(GRFootPatches), mapSteps=GRFootsteps.track();
  let mapEffects=null,mapOutput=null,mapRoad=null,mapScuffs=0;
  function enableMapEffects(){
    if(!SND.on||GRSession.paused||document.hidden)return;
    const AudioEngine=window.AudioContext||window.webkitAudioContext;if(!AudioEngine)return;
    if(!mapEffects){
      try{mapEffects=new AudioEngine();mapOutput=mapEffects.createGain();mapOutput.gain.value=GRSession.settings.effects/160;mapOutput.connect(mapEffects.destination);
        mapRoad=GRRoadAudio.create(mapEffects,mapOutput);}
      catch{return;}
    }
    if(mapEffects.state==='suspended')mapEffects.resume().catch(()=>{});
  }
  for(const event of ['pointerdown','keydown'])addEventListener(event,enableMapEffects);
  function mapSoundSettings(settings){
    if(!mapOutput)return;
    mapOutput.gain.setTargetAtTime(SND.on?settings.effects/160:0,mapEffects.currentTime,.035);
    mapRoad?.volume(settings.vehicleVolume);
    if(!SND.on||settings.effects<=0)mapRoad?.silence();
  }
  el('sndBtn').addEventListener('click',()=>queueMicrotask(()=>{
    if(SND.on)enableMapEffects();mapSoundSettings(GRSession.settings);
  }));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)mapRoad?.silence();});
  addEventListener('pagehide',event=>{
    if(event.persisted)mapRoad?.silence();else{mapRoad?.dispose();mapRoad=null;}
  });
  function mapRoadAudio(dt,weatherGrip){
    if(!mapRoad)return;
    if(!SND.on||document.hidden||GRSession.settings.effects<=0){mapRoad.silence();return;}
    const hp=driving?.hp??1000,power=hp<=0?0:hp>=430?1:.55+.45*hp/430;
    const pedals={gas:keys.has('up'),brake:keys.has('down')};globalThis.GRController?.drive(pedals);
    mapRoad.update(dt,player,traffic?.cars||[],weatherGrip,driving&&power>0?driveState:null,
      driving?.model||'sedan',power,pedals.gas,pedals.brake,keys.has('fast'),GRSession.settings.vehicleVolume,driving);
  }
  function mapContact(event,point,side,speed,heading){
    const ix=Math.floor((point.x-locations.minX)/locations.mpp),iz=Math.floor((point.z-locations.minZ)/locations.mpp);
    if(ix<0||iz<0||ix>=terrain.width||iz>=terrain.height)return;
    const i=(iz*terrain.width+ix)*4;
    const surface=GRFootsteps.ground(GRFootsteps.palette(mask[i],mask[i+1],mask[i+2]),daylight.sample().snow,mapPatches(point.x,null,point.z));
    if(event==='strike'&&surface==='snow')mapSteps.plant(point,side,heading,mapTick,{h:0,sx:0,sz:0});
    const scuff=event==='off';
    if(scuff&&(speed>2.2||++mapScuffs%9!==0||surface==='puddle'||surface==='metal'))return;
    if(!SND.on||!mapEffects||!mapOutput||GRSession.settings.effects<=0||document.hidden)return;
    GRFootsteps.sound(mapEffects,mapOutput,surface,side,speed,scuff);
  }
  function drawPed(){
    const lift=jump?GRFence.height(jump,Math.min(1,jump.age/jump.duration)):0;
    if(jump)ellipse(player.x+.22,player.z+.18,.68,.83,'#26332672');
    ctx.save();ctx.translate(player.x,player.z-lift*.67);ctx.rotate(player.h);
    ctx.scale(1.2+lift*.10,1.2+lift*.10);const stride=Math.abs(player.v)>.25?Math.sin(player.phase):0;
    ellipse(.25,.39,.67,.89,'#27312d80');
    ellipse(-.24,.30-stride*.35,.18,.38,'#222e33');ellipse(.24,.30+stride*.35,.18,.38,'#222e33');
    ellipse(-.55,-stride*.35,.16,.31,'#ba835e');ellipse(.55,stride*.35,.16,.31,'#ba835e');
    ellipse(0,.05,.57,.39,'#455247');ctx.fillStyle='#979479';ctx.fillRect(-.42,-.09,.84,.1);
    ellipse(0,-.12,.32,.34,'#aa7453');ellipse(0,-.03,.31,.26,'#342a25');
    ctx.restore();
    ctx.save();ctx.translate(player.x,player.z);ctx.strokeStyle='#f7d587';ctx.lineWidth=1.5/zoom;ctx.beginPath();ctx.arc(0,0,1.9,0,Math.PI*2);ctx.stroke();ctx.rotate(player.h);ctx.fillStyle='#f7d587';ctx.beginPath();ctx.moveTo(0,-2.8);ctx.lineTo(.48,-2.03);ctx.lineTo(-.48,-2.03);ctx.fill();ctx.restore();
  }
  const daylight=GRDaylight.create(GRContent.lighting);
  const clockEl=document.createElement('time');clockEl.setAttribute('aria-label','City time');
  document.querySelector('header')?.append(clockEl);clockEl.style.cssText='color:#ebd9ae;font:600 12px system-ui';
  let mapTick=0,mapStreamDue=0,displayMinute=-1;
  function simulate(dt) {
    GRFootPatchStream.request(player.x,player.z);
    tireTrails.advance(dt);mapTick+=dt;const light=daylight.advance(dt),minute=Math.floor(daylight.hour*60);
    if(minute!==displayMinute){displayMinute=minute;clockEl.textContent=daylight.label();
      canvas.style.filter='brightness('+(1-light.night*.40)+') saturate('+(1-light.night*.23)+')';}
    if(mapTick>mapStreamDue){mapStreamDue=mapTick+1;GRNav.stream(player.x,player.z);}
    const forward=(keys.has('up')?1:0)-(keys.has('down')?1:0);
    const turn=(keys.has('right')?1:0)-(keys.has('left')?1:0);
    const px=player.x,pz=player.z;fences?.stream(px,pz);
    traffic?.update(dt,player,(x,z,y,h)=>!!mapDrivePoint(x,z,around(x,z,5,5)) || !!fences?.hit(x,z,.6));
    for(let i=fleeingDrivers.length-1;i>=0;i--){
      const p=fleeingDrivers[i];p.age+=dt;
      if(p.age>8){fleeingDrivers.splice(i,1);continue;}
      const x=p.x+p.dx*2.9*dt,z=p.z+p.dz*2.9*dt;
      if(GRPlayArea.contains(x,z)&&allowed(x,z)&&!fences?.hit(x,z,.1)){p.x=x;p.z=z;}
    }
    const countdown=GRWorld.race.current?.count>0,grounded=!driving&&!jump&&!countdown;
    if(countdown){player.v=0;driveState=GRDrive.state();}
    else if(jump)updateJump(dt);
    else if(driving)driveOnMap(dt,turn);
    else{
      const target=forward*(keys.has('fast')?5.8:keys.has('slow')?1.45:3.4);
      player.v+=Math.sign(target-player.v)*Math.min(Math.abs(target-player.v),14*dt);
      player.h+=turn*dt*2.6;
      const dx=Math.sin(player.h)*player.v*dt,dz=-Math.cos(player.h)*player.v*dt;
      const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.65));
      for(let i=0;i<steps;i++){
        if(onFootClear(player.x+dx/steps,player.z))player.x+=dx/steps;
        if(onFootClear(player.x,player.z+dz/steps))player.z+=dz/steps;
      }
      if(Math.hypot(dx,dz)>.01 && Math.hypot(player.x-px,player.z-pz)<.001)player.v=0;
    }
    for(const b of scrap){b.life-=dt;b.x+=b.vx*dt;b.z+=b.vz*dt;b.h+=(Math.abs(b.vx)+Math.abs(b.vz))*.6*dt;const drag=Math.exp(-3.8*dt);b.vx*=drag;b.vz*=drag;}
    scrap=scrap.filter(b=>b.life>0);
    mapRoadAudio(dt,light.snow?.68:1);
    mapSteps.advance(mapTick,light.snow);
    if(grounded)GRFootsteps.advanceSprite(mapContact,player,px,pz,dt);
    GRWorld.advance(dt,player,!!driving,'overhead');stepMapCrew(dt);GRActivities.hud(player);
    const follow=1-Math.exp(-6*dt);camera.x+=(player.x-camera.x)*follow;camera.z+=(player.z-camera.z)*follow;
    const desired=driving?Math.max(2.6,4.8-Math.abs(player.v)*.06):5.5;zoom+=(desired-zoom)*(1-Math.exp(-2*dt));
  }
    let mapCrew=[];
  function placeMapCrew(){
    const home=GRContent.home,st=locations.starts.find(s=>s.n.includes('Sheridan'))||locations.starts[0];
    const dx=Math.sin(st.h),dz=-Math.cos(st.h),side=(st.x-home.x)*(-dz)+(st.z-home.z)*dx<0?-1:1;
    mapCrew=GRContent.crew.map(crew=>{
      const spot=clearSpot(home.x-dz*side*crew.u+dx*crew.v,home.z+dx*side*crew.u+dz*crew.v);
      return {...spot,y:0,crew,homeX:spot.x,homeZ:spot.z,a:0,want:0,phase:0};
    });
  }
  const mapCrewOps={
    stand:(x,z)=>onFootClear(x,z)?0:null,
    seats:()=>GRContent.vehicles[driving?.model]?.passengers??0,
    step(p,x,z,v,dt){
      if(Math.hypot(x-p.x,z-p.z)>3){
        if(!p.routeAt||p.routeAt<mapTick||Math.hypot(x-p.routeX,z-p.routeZ)>5){
          p.route=GRNav.route({x:p.x,z:p.z},{x,z},{snap:3,limit:500});p.routeStep=0;
          p.routeAt=mapTick+1.7+(p.crew.u%1);p.routeX=x;p.routeZ=z;
        }
        while(p.route&&p.routeStep<p.route.length){
          const q=p.route[p.routeStep];if(Math.hypot(p.x-q.x,p.z-q.z)>1.2){x=q.x;z=q.z;break;}p.routeStep++;
        }
      }
      const d=Math.hypot(x-p.x,z-p.z);if(!d)return;
      const head=Math.atan2(x-p.x,z-p.z),step=Math.min(d,v*dt);
      for(const da of [0,.56,-.56,1.05,-1.05,1.57,-1.57]){
        const a=head+da,xx=p.x+Math.sin(a)*step,zz=p.z+Math.cos(a)*step;
        if(onFootClear(xx,zz)&&!mapDrivePoint(xx,zz,around(xx,zz,3,3))){p.x=xx;p.z=zz;p.want=a;p.phase+=step*3;break;}
      }
    },
    animate(p,clip){p.clip=clip;}
  };
  function stepMapCrew(dt){
    for(const p of mapCrew){
      if(GRWorld.crewStep(p,player,!!driving,dt,mapCrewOps))continue;
      p.riding=false;
      if(Math.hypot(p.x-p.homeX,p.z-p.homeZ)>1){mapCrewOps.step(p,p.homeX,p.homeZ,2.3,dt);p.a=p.want;}
      else {p.clip='Idle';p.a=Math.atan2(player.x-p.x,player.z-p.z);}
    }
  }
  const mapWorld={
    actor:()=>player,onFoot:()=>!driving,members:()=>mapCrew,
    release(key){const p=mapCrew.find(p=>p.crew.key===key);if(p)p.riding=false;},
    async recover(poses,valid){
      if(!initial||!driving||!fences||!GRPropEffects.loaded)return null;
      // Include all candidate poses and adjacent streamed fence cells.
      if(!await fences.ensureAt(poses[0].x,poses[0].z,32)||!valid())return null;
      const rival=GRWorld.race.rival(),vehicle=driving;
      for(const p of poses){
        const nearby=around(p.x,p.z,10,10);
        const point=(x,z)=>mapDrivePoint(x,z,nearby)||GRPropEffects.furnitureHit(x,z)||fences.hit(x,z)||traffic?.hit(x,z);
        if((rival&&Math.hypot(rival.x-p.x,rival.z-p.z)<vehicle.hl+rival.hl+.5)||point(p.x,p.z)||GRDrive.bodyProbe(p.x,p.z,p.h,vehicle.hl,vehicle.hw,point))continue;
        if(vehicle.hp===0)Object.assign(vehicle,{hp:1000,nose:0,tail:0,missing:0});
        Object.assign(player,{x:p.x,z:p.z,h:p.h,v:0});Object.assign(vehicle,{x:p.x,z:p.z,h:p.h,v:0});
        Object.assign(camera,{x:p.x,z:p.z});driveState=GRDrive.state();jump=null;keys.clear();fences.stream(p.x,p.z);updateHUD();
        return p;
      }
      return null;
    },
    stage(target){
      if(!initial)return false;
      if(!driving){
        const parked=nearest();
        if(parked&&!traffic?.cars.includes(parked)){unfile(parked);driving=lastUsedCar=parked;}
        else{driving=lastUsedCar={...target,model:'sedan',col:1,hp:1000,origin:null};fileCar(driving);unfile(driving);}
      }
      if(driving.hp===0){fileCar(driving);driving=lastUsedCar={...target,model:'sedan',col:1,hp:1000,origin:null};fileCar(driving);unfile(driving);}
      Object.assign(player,{x:target.x,z:target.z,h:target.h,v:0});camera.x=player.x;camera.z=player.z;
      driveState=GRDrive.state();jump=null;traffic?.reset();fences?.stream(player.x,player.z);updateHUD();return true;
    }
  };
  function drawMapCrew(rx,rz){
    const crewLabels=[];
    for(const p of mapCrew){
      if(p.riding||Math.abs(camera.x-p.x)>rx||Math.abs(camera.z-p.z)>rz)continue;
      const stride=p.clip==='Idle'?0:Math.sin(p.phase)*.3;
      ctx.save();ctx.translate(p.x,p.z);ctx.rotate(Math.PI-p.a);
      ellipse(-.2,stride,.18,.36,'#323532');ellipse(.2,-stride,.18,.36,'#262929');
      ellipse(0,.03,.53,.3,p.crew.color||'#606b61');ellipse(0,-.11,.26,.25,'#9e725a');ctx.restore();
      if(GRWorld.roster.has(p.crew.key)||Math.hypot(p.x-player.x,p.z-player.z)<11){
        ctx.save();ctx.translate(p.x,p.z);ctx.scale(1/zoom,1/zoom);ctx.font='bold 10px system-ui';ctx.textAlign='center';ctx.lineWidth=3;ctx.strokeStyle='#202925';
        // Friends standing together get their names stacked instead of printed over one another.
        const half=ctx.measureText(p.crew.name).width/2+3,sx=p.x*zoom,sz=p.z*zoom;let lift=-8;
        for(let tries=0;tries<8&&crewLabels.some(l=>Math.abs(l[0]-sx)<l[2]+half&&Math.abs(l[1]-(sz+lift))<11);tries++)lift-=11;
        crewLabels.push([sx,sz+lift,half]);
        ctx.strokeText(p.crew.name,0,lift);ctx.fillStyle='#ffe2a5';ctx.fillText(p.crew.name,0,lift);ctx.restore();
      }
    }
  }

  // Session adapter
  const travelStats={foot:0,drive:0};
  let lastUsedCar=null, streetCarry=null;
  function packVehicle(c){
    if(!c)return null;
    return {model:c.model,col:c.col,pose:GRSession.pose(driving===c?player:c),origin:c.origin||null,
      hp:c.hp??1000,missing:c.missing||0,nose:c.nose||0,tail:c.tail||0};
  }
  function parkedDamage(){
    const current=driving||lastUsedCar||ownCar, records=[];
    for(const c of changedMapCars)if(c.bucket!=null&&c!==current&&c.hp<1000)records.push(packVehicle(c));
    return records;
  }
  function validOverheadCar(c){
    if(!c||!Object.hasOwn(fleetLayout,c.model)||!GRSession.validPose(c.pose)||c.origin&&!GRSession.validPose(c.origin))return false;
    return Number.isInteger(c.col)&&c.col>=0&&Number.isFinite(c.hp)&&c.hp>=0&&c.hp<=1000&&
      Number.isInteger(c.missing??0)&&(c.missing??0)>=0&&(c.missing??0)<=15&&
      [c.nose??0,c.tail??0].every(v=>Number.isFinite(v)&&v>=0&&v<=1.2);
  }
  function overheadValid(s){
    const c=s?.car;
    return !!s&&GRSession.validPose(s.pose)&&typeof s.driving==='boolean'&&s.stats&&
      [s.stats.foot,s.stats.drive].every(x=>Number.isFinite(x)&&x>=0)&&
      (!s.driving||!!c)&&(!c||validOverheadCar(c))&&
      (s.parkedDamage===undefined||Array.isArray(s.parkedDamage)&&s.parkedDamage.every(validOverheadCar));
  }
  function fromStreet(s){
    // The overhead view has no picture of Polvo's own sedan; it is drawn and driven as the cruiser here.
    const c=s.car?.name==='fullsize'?{...s.car,name:'cruiser'}:s.car,d=c?.damage,twoWheels=c?.name==='motorbike'||c?.name==='bmx';
    if(!GRSession.validPose(s.pose)||typeof s.foot!=='boolean'||!c||(!twoWheels&&!Object.hasOwn(fleetLayout,c.name))||
       !d||!Array.isArray(d.panel)||d.panel.length!==4||!d.panel.every(Number.isFinite)||
       !Number.isFinite(s.cash)||!Number.isFinite(s.hp)||!Number.isInteger(s.stars)||s.stars<0||s.stars>5||
       !s.weapon||!s.stats||![s.stats.foot,s.stats.drive].every(n=>Number.isFinite(n)&&n>=0))throw Error('Invalid street checkpoint.');
    const {fallback,...carry}=s, layout=fleetLayout[c.name];
    return {pose:s.pose,driving:!twoWheels&&!s.foot,stats:{foot:s.stats.foot,drive:s.stats.drive},world:s.world,daylight:s.daylight,start:0,
      streetCarry:carry,parkedDamage:fallback?.parkedDamage||[],
      car:twoWheels?null:{model:c.name,col:Math.max(0,Math.min(layout[1]-1,(s.paintIndex??0))),pose:s.foot&&c.parked?c.parked:s.pose,
           origin:c.origin||null,hp:d.hp,missing:d.missing||0,nose:Math.max(0,Math.min(1.2,d.panel[0])),tail:Math.max(0,Math.min(1.2,d.panel[1]))}};
  }
  function resetParkedBaseline(){
    // Remove the current session's changed and added vehicles before applying a checkpoint.
    // Original map cars are reused at their authored locations with pristine bodywork.
    for(const c of changedMapCars)unfile(c);
    for(const c of changedMapCars)if(c.fromMap){
      Object.assign(c,c.origin,{hp:1000,missing:0,nose:0,tail:0});fileCar(c);
    }
    changedMapCars.clear();
  }
  function restoreParkedCar(v){
    const o=v.origin;
    let c;
    if(o){
      c=around(o.x,o.z,2,2).find(p=>p.fromMap&&p.model===v.model&&p.col===v.col&&Math.hypot(p.x-o.x,p.z-o.z)<.12&&
        Math.abs(Math.atan2(Math.sin(p.h-o.h),Math.cos(p.h-o.h)))<.02);
      if(c)unfile(c);
    }
    if(!c)c={model:v.model,col:v.col,origin:o||null};
    Object.assign(c,v.pose,{hp:v.hp,missing:v.missing??0,nose:v.nose??0,tail:v.tail??0});
    fileCar(c);return c;
  }
  let overheadStartNames=[];
  function restoreOverhead(s){
    s={...s,pose:GRPlayArea.safePose(s.pose),car:s.car?{...s.car,pose:GRPlayArea.safePose(s.car.pose)}:null,
       parkedDamage:s.parkedDamage?.filter(c=>GRPlayArea.contains(c.pose.x,c.pose.z))};
    streetCarry=s.streetCarry||null;daylight.restore(s.daylight);displayMinute=-1;placeMapCrew();GRWorld.restore(s.world);
    if(ownCar)unfile(ownCar);
    resetParkedBaseline();
    start=locations.starts[GRPlayArea.startIndex(locations.starts,s.startName||overheadStartNames[s.start],s.pose)];el('places').value=String(locations.starts.indexOf(start));
    ownCar=lastUsedCar=driving=null;
    for(const v of s.parkedDamage||[])restoreParkedCar(v);
    if(s.car){
      const c=restoreParkedCar(s.car);ownCar=lastUsedCar=c;
      if(s.driving){unfile(c);driving=c;}
    }
    Object.assign(player,{x:s.pose.x,z:s.pose.z,h:s.pose.h,v:0});Object.assign(camera,{x:player.x,z:player.z});
    Object.assign(travelStats,s.stats);driveState=GRDrive.state();jump=null;traffic?.reset();
    fences?.stream(player.x,player.z);updateHUD();
  }
  function startOverheadSession(){
    GRSession.attach({view:'overhead',world:mapWorld,daylight,driving:()=>!!driving,mount:document.querySelector('.tools'),music:el('musicVolume'),
      ready:()=>initial,escape:()=>!window.GRInteriors?.isOpen()&&el('radioPanel').hidden,
      settings:s=>{resize();mapSoundSettings(s);},
      pause:paused=>{keys.clear();if(paused){mapRoad?.silence();radioAudio.pause();}else playMusic();},
      summary:()=>GRSession.distanceLabel(travelStats.drive)+' driven · '+GRSession.distanceLabel(travelStats.foot)+' on foot',
      convert:fromStreet,valid:overheadValid,restore:restoreOverhead,snapshot:()=>{
        if(jump)throw Error('Land before saving.');
        return {streetCarry,daylight:daylight.snapshot(),world:GRWorld.snapshot(),pose:GRSession.pose(player),start:locations.starts.indexOf(start),startName:start.n,driving:!!driving,
          car:packVehicle(driving||lastUsedCar||ownCar),parkedDamage:parkedDamage(),stats:{...travelStats}};
      }});
  }

  const checkWorldEdge=GRPlayArea.guard();
  function frame(now){if(GRSession.paused||window.GRInteriors?.isOpen())mapRoad?.silence();if(GRSession.paused){last=now;requestAnimationFrame(frame);return;}if(window.GRInteriors?.isOpen()){last=now;requestAnimationFrame(frame);return;}const dt=Math.min((now-last)/1000||.016,.065);last=now;if(!document.hidden){const x=player.x,z=player.z;simulate(dt);checkWorldEdge(player,now,p=>{
      Object.assign(player,p);Object.assign(camera,{x:p.x,z:p.z});if(driving)Object.assign(driving,p);
      jump=null;driveState=GRDrive.state();
    });const distance=Math.hypot(player.x-x,player.z-z);if(distance<8)travelStats[driving?"drive":"foot"]+=distance;drawMap();updatePortrait(now,dt);hudClock+=dt;if(hudClock>.16){updateHUD();hudClock=0;}}requestAnimationFrame(frame);}
  const bindings={KeyW:'up',ArrowUp:'up',KeyS:'down',ArrowDown:'down',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',ShiftLeft:'fast',ShiftRight:'fast',Space:'fast',AltLeft:'slow'};
  addEventListener('keydown',e=>{if(e.target.closest?.('#radioPanel,select')||!initial)return;if(e.code==='KeyQ'&&!e.repeat){startJump();e.preventDefault();}if(bindings[e.code]){keys.add(bindings[e.code]);e.preventDefault();}if(e.code==='KeyE'&&!e.repeat&&visitInterior())e.preventDefault();if(e.code==='KeyF'&&!e.repeat)useCar();});
  addEventListener('keyup',e=>{keys.delete(bindings[e.code]);});addEventListener('blur',()=>keys.clear());document.addEventListener('visibilitychange',()=>keys.clear());
  for(const b of document.querySelectorAll('[data-key]')){
    const release=()=>{keys.delete(b.dataset.key);b.classList.remove('held');};
    b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(b.dataset.key);b.classList.add('held');});b.addEventListener('lostpointercapture',release);b.addEventListener('pointercancel',release);b.addEventListener('pointerup',release);
  }
  el('jumpFence').onclick=startJump;
  el('enter').onclick=()=>{if(initial)useCar();};el('places').onchange=e=>reset(+e.target.value);addEventListener('resize',resize);resize();
  (async()=>{
    await GRBakedWorld.init(undefined,false);
    GRTrees.loadOverhead();
    GRPropEffects.loadOverhead(east).catch(e=>console.warn(e.message));
    GRPropEffects.glassAction(document.querySelector('.tools'),()=>initial&&!driving&&!GRSession.paused&&!window.GRInteriors?.isOpen()?{x:player.x,z:player.z,h:player.h}:null);
    const [info,img,parked,curb,properties]=await Promise.all([json('aerial/locations.json'),image('city3/mapfull.png'),json('city3/parked.json'),json('city3/curbside.json').catch(()=>({cars:[],details:[]})),json('city3/properties.json').catch(()=>[])]);
    json('aerial/fences/tiles.json').then(list=>{fences=GRFence.overhead(list);fences.stream(player.x,player.z);}).catch(console.warn);
    Promise.all([json('core-traffic.json'),json('city3/controls.json')]).then(([roads,controls])=>GRTraffic.load(roads,controls)).then(fleet=>{traffic=fleet;}).catch(console.warn);
    futureProperties=properties;
    for(const p of properties)info.starts.push({n:p.name+' · Future property',x:p.visit[0],z:p.visit[2],h:p.heading});
    if(east){const p=east.place;info.starts.push({n:p.name,x:p.visit[0],z:p.visit[2],h:p.heading,walk:true});}
    fittings=curb.details.filter(p=>!GRBelknap.parkFitting(p[0],p[2])&&!GRDowntownDetail.blocks(p[0],p[2])&&!window.GRHallFactories.replaced(p[0],p[2])&&!GRMedicalClear.replaced(p[0],p[2],.45)&&!GRRooseveltRetirement.replaced(p[0],p[2],.45)&&!GRRooseveltRoads.reserved(p[0],p[2],.5));const excluded=new Set(curb.exclude||[]);parked.cars=parked.cars.filter((_,i)=>!excluded.has(i));parked.cars.push(...curb.cars);parked.cars=parked.cars.filter(row=>parked.models[row[4]]!=='classic');parked.cars=parked.cars.filter(p=>!GRBelknap.parkFitting(p[0],p[2])&&!GRStreetTidy.dropped(p[0],p[2])&&!GRDowntownDetail.blocks(p[0],p[2])&&!window.GRHallFactories.replaced(p[0],p[2],1.5)&&!GRMedicalClear.replaced(p[0],p[2],2.6)&&!GRRooseveltRetirement.replaced(p[0],p[2],2.6)&&!GRRooseveltRoads.reserved(p[0],p[2],.5));
    locations=info;coverage=new Set(info.tiles.filter(p=>GRPlayArea.hasTile(...p)).map(a=>a.join(',')));terrain=img;mapImg.src=img.src;await mapImg.decode();
    const tmp=document.createElement('canvas');tmp.width=img.width;tmp.height=img.height;const g=tmp.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0);mask=g.getImageData(0,0,tmp.width,tmp.height).data;
    for(const [x,,z,h,model,color] of parked.cars)if(GRPlayArea.contains(x,z))fileCar({x,z,h,col:color,model:parked.models[model]});
    for(const row of fittings){
      const cell=gridKey(row[0],row[2],80);
      if(!streetFurniture.has(cell))streetFurniture.set(cell,[]);
      streetFurniture.get(cell).push(row);
    }
    info.starts.push({"n":"Hall St & US\u2011131","x":-433,"z":2730.5,"h":1.588,"walk":false});
    info.starts.push(GRMedicalMap.start);
    info.starts.push(GRRooseveltMap.start);
    info.starts.push(...GRDowntownPlaces.starts);
    info.starts.push(GRBelknap.start);
    info.starts.push(...GRDowntownDetail.starts);
    overheadStartNames=info.starts.map(p=>p.n);info.starts=info.starts.filter(p=>GRPlayArea.contains(p.x,p.z));
    info.starts.forEach((s,i)=>el('places').add(new Option(s.n,i)));placeMapCrew();const first=GRPlayArea.arrival(info.starts,0,location.search);el("places").value=String(first);reset(first);await GRFootPatchStream.request(player.x,player.z);initial=true;el('loading').hidden=true;startOverheadSession();requestAnimationFrame(frame);
  })().catch(err=>{el('loading').textContent='The map could not load. Tap to retry.';el('loading').onclick=()=>location.reload();console.error(err);});
})();
