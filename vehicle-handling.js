// Player driving model shared by the street camera and the overhead renderer.
// Speeds are metres per second, wheelbase is metres, angles are radians.
const GRDrive = (() => {
  const models=GRContent.vehicles;
  const profile = name => models[name] || models.sedan;
  const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
  const approach = (a,b,rate,dt) => a+(b-a)*(1-Math.exp(-rate*dt));
  const slow = (v,amount) => Math.sign(v)*Math.max(0,Math.abs(v)-amount);
  // Hills (v16.30): the caller sets s.grade, the sine of the road's climb along the car's heading (positive uphill),
  // and gravity pulls along it. A stopped car with no pedal held stays put, as one in gear would.
  const GRAVITY=9.81;
  // Handbrake slides (v16.30): the handbrake loosens the rear (s.rear). While it is loose the car pivots at a rate that
  // does not depend on speed, so the same pull turns the car the same amount at 25 or 45 mph. Let go and the rear grips
  // again over about half a second; steer against the slide and it grips faster and the rotation stops.
  const HANDBRAKE_DRAG=3.0,PIVOT=2.0,PIVOT_SHARE=.7,REAR_RETURN=1.6,REAR_CATCH=4,CATCH_HOLD=2.5,SLIDE_INERTIA=.45;
  // Steering by speed (v16.32): parking and city turns keep the whole lock. From 36 mph (CITY) to 50 mph (FREEWAY) the
  // lock narrows until a full turn asks for HEADROOM times what the tyres can give and no more: on US-131 half the stick
  // turns the car about half as hard, and a nudge or a tap of a key turns it a little instead of straight to the limit.
  // Past CITY the wheel also winds on more slowly (letting go is as quick as ever), so a flick at speed is smoothed
  // out. A handbrake slide gets the whole lock back.
  const HEADROOM=2,CITY=16,FREEWAY=22,BUILD_SLOW=.003;
  function state() {
    return {side:0, yaw:0, steering:0, hand:0, gear:1, shift:0, brakeLights:false,
      forwardAccel:0, lateralAccel:0, burnout:0, tireSlip:0, rearSlipTravel:0, rear:0, grade:0, brakeLock:0, rearSlip:0, frontSlip:0};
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
    // Hard braking at speed locks the wheels of an old car without ABS (v16.31: tyre marks from all four).
    const pedal=Math.max(Number(input.gas),Number(input.brake)),lock=serviceBrake&&!standing&&pedal>.9&&Math.abs(car.v)>4;
    s.brakeLock=approach(s.brakeLock||0,lock?clamp((Math.abs(car.v)-4)/9,0,1):0,lock?7:12,dt);
    s.brakeLights=!!(serviceBrake || input.hand || (input.brake && Math.abs(car.v)<.1));
    if(serviceBrake) {
      car.v=slow(car.v,p.braking*grip*dt*Math.max(Number(input.gas),Number(input.brake)));
      if(changingGear && !both && car.v===0) {
        s.shift+=dt;
        if(s.shift>=.24){s.gear=direction;s.shift=0;}
      } else s.shift=0;
    } else {
      s.shift=0;
      if(request && power>0) {
        const limit=(request>0?p.top:Math.min(9,p.top*.24))*power;
        const shove=p.acceleration*(request>0?1:.62)*power*(1-.77*s.hand);
        const available=clamp(1-(Math.abs(car.v)/Math.max(.01,limit))**1.65,0,1);
        car.v+=request*Math.min(shove*available,7.9*grip)*dt;
      }
    }
    const v=Math.abs(car.v);
    const resistance=.38+.020*v+.00072*v*v+(1-grip)*1.25;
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
      if(!hit)hit={object,index:i,x:xx,z:zz,mask:0};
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
    car.v=wx*sn-wz*cs;s.side=wx*cs+wz*sn;s.yaw*=push?.75:.40;
    const jolt=push?+push.dv||0:-incoming;
    if(jolt>1)impact(hit,jolt*sign,-incoming);
  }

  function advance(car,s,name,input,dt,power,grip,probe,impact) {
    if(!(dt>0))return;
    s.surfaceGrip=grip;
    const p=profile(name),count=Math.ceil(dt*60),t=dt/count;
    for(let i=0;i<count;i++){
      const before=car.v,v=Math.abs(before);
      s.hand=approach(s.hand,input.hand?1:0,input.hand?10:5,t);
      const catching=!input.hand&&input.turn!==0&&input.turn*s.yaw<0;
      s.rear=input.hand?approach(s.rear||0,1,10,t):Math.max(0,(s.rear||0)-t*(catching?REAR_CATCH:REAR_RETURN)*(.35+(s.rear||0)));
      drivePedals(car,s,p,input,power,grip,t);
      const returning=input.turn===0 || s.steering*input.turn<0;
      const winding=!returning&&Math.abs(input.turn)>Math.abs(s.steering);
      s.steering=approach(s.steering,input.turn,p.response*(returning?1.65:winding?1/(1+BUILD_SLOW*Math.max(0,v-CITY)**2):1)/(1+.017*v),t);
      const slide=s.rear*clamp((v-2.5)/5,0,1),room=HEADROOM*(1+clamp((FREEWAY-v)/(FREEWAY-CITY),0,1));
      const whole=p.lock/(1+.026*v),grips=Math.atan(room*p.cornerGrip*grip/Math.max(3.5,v)*p.wheelbase/Math.max(.5,v));
      const lock=whole>grips?grips+(whole-grips)*slide:whole, bicycle=car.v*Math.tan(s.steering*lock)/p.wheelbase;
      const maxYaw=p.cornerGrip*grip*(1+slide*p.slide*.85)/Math.max(3.5,v);
      const grippy=maxYaw*Math.tanh(bicycle*(1+.42*slide)/maxYaw);
      const pivot=Math.sign(bicycle)*Math.max(Math.abs(grippy),PIVOT*p.slide/1.12*grip*Math.min(1,Math.abs(input.turn)+Math.abs(s.steering)));
      let target=grippy+(pivot-grippy)*slide*PIVOT_SHARE;
      if(catching)target*=1-Math.min(1,s.rear*CATCH_HOLD);
      s.yaw=approach(s.yaw,target,p.response*(returning?1.22:1)*(1-SLIDE_INERTIA*slide),t);
      const delta=s.yaw*t*clamp(v/.8,0,1),h=car.h+delta;
      const cs=Math.cos(delta),sn=Math.sin(delta),oldSide=s.side;
      s.side=oldSide*cs-car.v*sn;
      car.v=car.v*cs+oldSide*sn;
      // In a turn, momentum still points toward the old heading. Tires pull it
      // back into line, more slowly while the handbrake unloads the rear axle.
      const recovery=(8.5+4/(1+v))*(1-.82*slide)*grip/p.slide;
      s.side*=Math.exp(-recovery*t);
      if(input.gas===input.brake && Math.abs(car.v)<.025 && Math.abs(s.side)<.025){car.v=0;s.side=0;}
      // A locked axle skids even in a straight line. During a slide rear lateral
      // speed also includes yaw about the centre of the car.
      const rearSide=Math.abs(s.side-s.yaw*p.wheelbase*.50);
      const rubber=Math.max(s.hand*clamp((v-2)/11,0,1),clamp((rearSide-1.65)/5.5,0,1));
      s.tireSlip=Math.max(s.burnout,rubber);
      // Which wheels slip: the rear locks under the handbrake and slides in a drift; all four lock under hard
      // braking. Burnouts spin the driven pair; GRTireTrails knows which that is.
      s.rearSlip=Math.max(rubber,s.brakeLock);s.frontSlip=s.brakeLock;
      // Accumulated rear travel relative to the freely rolling front axle, metres.
      s.rearSlipTravel+=(s.burnout*8.5-s.hand*car.v)*t;
      const f=Math.sin(h),c=Math.cos(h);
      travel(car,s,h,car.v*f+s.side*c,-car.v*c+s.side*f,t,probe,impact);
      s.forwardAccel=approach(s.forwardAccel,clamp((car.v-before)/t,-16,10),7,t);
      s.lateralAccel=approach(s.lateralAccel,clamp((oldSide*cs-before*sn)*(Math.exp(-recovery*t)-1)/t,-16,16),7,t);
    }
  }
  return Object.freeze({state,profile,speed,bodyProbe,advance});
})();
