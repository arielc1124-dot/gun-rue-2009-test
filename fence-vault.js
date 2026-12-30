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
