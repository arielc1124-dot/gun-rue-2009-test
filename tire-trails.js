// Paired trails follow the player's slipping tyres' contact patches in world coordinates (v16.31: the front pair
// too, from the street's own wheel centres; spray instead of smoke on a wet road).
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
    function add(a,b,alpha,snow,phase){
      if(count===capacity){first=(first+1)%capacity;count--;}
      marks[(first+count++)%capacity]={a,b,alpha,snow,phase,time};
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
      const local=h?(which==='rear'?[h[3],h[2]]:[h[1],h[0]]):[[hw*.82,-axle*.5],[-hw*.82,-axle*.5]];
      return local.map(([lx,lz])=>[car.x-cs*lx+sn*lz,car.z-sn*lx-cs*lz]);
    }
    // One axle's pair of marks: lay a segment per wheel every .36 m while it slips.
    function lay(key,car,state,slip,snow,wet,xz,height){
      const L=lastBy[key];
      const mx=(xz[0][0]+xz[1][0])/2,mz=(xz[0][1]+xz[1][1])/2,d=L?Math.hypot(mx-L.x,mz-L.z):0;
      const fresh=!L||L.state!==state||L.snow!==snow||d>5||time-L.seen>.20;
      if(fresh||d>=.36){
        const points=xz.map(([x,z])=>{const y=height(x,z);return Number.isFinite(y)?[x,y,z]:null;});
        if(points.some(p=>!p)){lastBy[key]=null;return null;}
        const continuous=!fresh&&points.every((p,i)=>Math.abs(p[1]-L.points[i][1])<1.1);
        // Rubber shows less on a wet road.
        if(continuous)for(let i=0;i<2;i++)add(L.points[i],points[i],(snow?.55:.18+.50*slip)*(1-.45*wet),snow,L.phase);
        lastBy[key]={state,snow,points,x:mx,z:mz,phase:continuous?(L.phase+d)%20:0,seen:time,patch:continuous&&L.patch};
      }else L.seen=time;
      return lastBy[key];
    }
    // opts (street): {hubs, wet: 0..1, frontDrive}. Which wheels mark: the rear when the handbrake locks it or it
    // slides in a drift; all four when hard braking locks them; the driven pair in a burnout. Smoke rises from the
    // slipping wheels and a burnout throws it back off the tyre; on a wet road they throw short spray instead.
    function sample(car,state,axle,hw,surface,dt,height,emit,opts){
      const snow=surface==='snow',wet=snow?0:Math.min(1,opts?.wet||0),burn=state.burnout||0,front=!!opts?.frontDrive;
      const rearSlip=Math.max(state.rearSlip??state.tireSlip,front?0:burn),frontSlip=opts?Math.max(state.frontSlip||0,front?burn:0):0;
      if(surface==='grass'){lastBy.rear=lastBy.front=null;smokeCredit=0;return;}
      const rear=snow||rearSlip>=.18?lay('rear',car,state,rearSlip,snow,wet,contacts(car,axle,hw,opts,'rear'),height):(lastBy.rear=null);
      const fore=!snow&&frontSlip>=.18?lay('front',car,state,frontSlip,false,wet,contacts(car,axle,hw,opts,'front'),height):(lastBy.front=null);
      const driven=front?fore:rear;
      const sn=Math.sin(car.h),cs=Math.cos(car.h),speed=Math.abs(car.v);
      if(driven){
        if(speed>1)driven.patch=false;
        if(!snow&&burn>.35&&speed<.5&&!driven.patch){
          for(const p of driven.points)add([p[0]-.21*sn,p[1],p[2]+.21*cs],[p[0]+.21*sn,p[1],p[2]-.21*cs],.73*(1-.45*wet),false,0);
          driven.patch=true;
        }
      }
      // Spray from the rear tyres when driving fast through the wet, slipping or not.
      if(wet>.3&&emit&&rear===null&&speed>7){
        sprayCredit=Math.min(3,sprayCredit+dt*(speed-7)*2.4*wet);
        const xz=contacts(car,axle,hw,opts,'rear');
        while(sprayCredit>=1){sprayCredit--;const side=nextWheel++%2,[x,z]=xz[side],y=height(x,z);
          if(Number.isFinite(y))spray(emit,x,y,z,sn,cs,side?1:-1,speed,.7);}
      }
      const slip=Math.max(rear?rearSlip:0,fore?frontSlip:0);
      if(snow||slip<.30){smokeCredit=0;return;}
      smokeCredit=Math.min(2,smokeCredit+dt*16*slip);
      const from=(fore&&(!rear||frontSlip>rearSlip))?fore:rear;
      while(smokeCredit>=1){
        smokeCredit--;const side=nextWheel++%2,p=from.points[side],out=side?1:-1;
        if(wet>.35&&emit){for(const q of from.points)spray(emit,q[0],q[1],q[2],sn,cs,q===from.points[1]?1:-1,Math.max(speed,5*burn),1);continue;}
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
      ctx.save();ctx.lineWidth=.25;ctx.lineCap='butt';ctx.strokeStyle=snow?'#42525d':'#16191c';
      each(snow,(m,a)=>{
        if(Math.abs(m.b[0]-x)>rx+3||Math.abs(m.b[2]-z)>rz+3)return;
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
        const data=new Float32Array(capacity*9);
        gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
        for(let i=0;i<3;i++){
          gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12);gl.vertexAttribDivisor(i,1);
        }
        gl.bindVertexArray(null);gpu={shader,vao,buf,data};
      }
      const {shader,vao,buf,data}=gpu;
      let n=0;
      each(snow,(m,alpha)=>{
        if(Math.abs(m.b[0]-eye[0])>125||Math.abs(m.b[2]-eye[2])>125)return;
        const offset=n++*9;data.set(m.a,offset);data.set(m.b,offset+3);
        data[offset+6]=alpha;data[offset+7]=m.snow?1:0;data[offset+8]=m.phase;
      });
      if(!n)return;
      gl.useProgram(shader.p);gl.uniformMatrix4fv(shader.u.uVP,false,vp);
      gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,n*9);
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
      const cull=gl.isEnabled(gl.CULL_FACE);if(cull)gl.disable(gl.CULL_FACE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n);
      if(cull)gl.enable(gl.CULL_FACE);
      gl.depthMask(true);gl.disable(gl.BLEND);gl.bindVertexArray(null);gl.useProgram(restore);
    }
    return {oil(x,y,z,s,c,r){add([x-s*r,y,z+c*r],[x+s*r,y,z-c*r],.82,false,0);},advance,sample,draw2D,smoke2D,draw3D,each,get count(){return count;}};
  }
  const vertex=`#version 300 es
uniform highp sampler2D uGrLift; float grLiftAt(vec2 xz){ ivec2 n=textureSize(uGrLift,0); if(n.x<2)return 0.; vec2 f=clamp((xz-vec2(-3120.0,-2360.0))*0.025,vec2(0.),vec2(n)-1.001); ivec2 i=ivec2(f); vec2 a=f-vec2(i); float h10=texelFetch(uGrLift,i+ivec2(1,0),0).r,h01=texelFetch(uGrLift,i+ivec2(0,1),0).r; if(a.x+a.y<1.){ float h00=texelFetch(uGrLift,i,0).r; return h00+(h10-h00)*a.x+(h01-h00)*a.y; } float h11=texelFetch(uGrLift,i+ivec2(1,1),0).r; return h11+(h01-h11)*(1.-a.x)+(h10-h11)*(1.-a.y); } vec4 grL(vec4 w){ float h=grLiftAt(w.xz); w.y+=h; return w; }     layout(location=0) in vec3 aStart;
    layout(location=1) in vec3 aEnd;
    layout(location=2) in vec3 aStyle;
    uniform mat4 uVP; out vec2 local; flat out vec2 style;
    void main(){
      float along=float(gl_VertexID>>1),side=float(gl_VertexID&1)*2.-1.;
      vec2 delta=aEnd.xz-aStart.xz;
      vec2 across=vec2(-delta.y,delta.x)/max(length(delta),.001);
      vec3 p=mix(aStart,aEnd,along);p.xz+=across*side*.14;p.y+=.025;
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
