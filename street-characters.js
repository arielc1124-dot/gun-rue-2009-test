
;/* @street-part tree-canopies.js */
// Tree silhouettes and overhead footprints share the placements in the city and district meshes.
const GRTrees = (() => {
  const atlasPath='tex/tree-crowns.png';
  const tileKey=(x,z)=>x+','+z;
  let page=null, atlas=null;
  async function load(gl) {
    const [geometry,image]=await Promise.all([
      fetch('city3/canopies.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json();}),
      fetch(atlasPath).then(r=>{if(!r.ok)throw Error(r.status);return r.blob();}).then(blob=>createImageBitmap(blob))
    ]);
    const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    window.GRRooseveltPark?.foliage(geometry);window.GRBelknap?.canopies(geometry);window.GRDowntownDetail?.canopies(geometry);image.close();atlas=tex;page=geometry;
  }
  function bind(gl,loc) {
    gl.activeTexture(gl.TEXTURE10);gl.bindTexture(gl.TEXTURE_2D,atlas);gl.uniform1i(loc,10);gl.activeTexture(gl.TEXTURE0);
  }
  function groups(key) {return page?.tiles[key];}
  function prepareMesh(kind,vertices,indices) {
    if(!page || !['fixedCrown','maple','maple2','spruce','maple_lod','spruce_lod'].includes(kind))return null;
    const spruce=kind.startsWith('spruce'),fixed=kind==='fixedCrown',lod=kind.endsWith('_lod');
    const v=[],ix=[],reuse=new Map();
    // Keep the source bark and branch geometry. Only replace the opaque crown faces.
    for(let i=0;i<indices.length;i+=3) {
      if(vertices[indices[i]*9+6]!==37)continue;
      for(let k=0;k<3;k++) {
        const old=indices[i+k];let index=reuse.get(old);
        if(index===undefined){index=v.length/9;reuse.set(old,index);v.push(...vertices.subarray(old*9,old*9+9));}
        ix.push(index);
      }
    }
    const radius=fixed ? .5 : spruce ? 2.35 : 3.1,bottom=fixed?0:spruce?1.15:2.53,top=fixed?1:spruce?8.6:8.06;
    const region=spruce?2:kind==='maple2'?1:0;
    function quad(corners,layer) {
      const off=v.length/9,uv=[[0,1],[1,1],[1,0],[0,0]];
      for(let j=0;j<4;j++) {
        const u=((layer%2)+(.005+.990*uv[j][0]))*.5,vv=((layer>>1)+(.005+.990*uv[j][1]))*.5;
        v.push(...corners[j],u,vv,0,61,0,-1);
      }
      ix.push(off,off+1,off+2,off,off+2,off+3);
    }
    if(lod||spruce){
      const n=lod?2:3;
      for(let j=0;j<n;j++){
        const a=j*Math.PI/n,dx=radius*Math.cos(a),dz=radius*Math.sin(a);
        // Offset the boughs between planes and narrow the spruce leader.
        // Keep the two-plane distant version on the same profile.
        const w=spruce?.48+.06*j:1,lo=spruce?bottom+.18*j:bottom;
        const hi=spruce?top-.19*j:top;
        quad([[-dx,lo,-dz],[dx,lo,dz],[dx*w,hi,dz*w],[-dx*w,hi,-dz*w]],region);
      }
    }else{
      const H=top-bottom;
      for(let j=0;j<5;j++){
        const a=2.39996*j,dx=Math.cos(a)*radius,dz=Math.sin(a)*radius;
        const P=(u,h,r)=>[dx*u-dz*r,bottom+h*H,dz*u+dx*r];
        const low=[.072,.0,.137,.124,.018][j],high=[.91,.845,1.02,.91,.947][j],centre=j===4;
        const r=centre?-.02:.353,w=centre?.94:.743;
        const start=v.length/9,layer=(j+region)%2;
        for(let m=0;m<3;m++)for(let k=0;k<3;k++){
          const rim=k!==1,edge=m!==1;
          const spread=w*(edge?.86:1.);
          const h=low+(high-low)*m*.5+(rim?(1-m)*.062:0);
          const d=r+(rim?-.146:.052)+(edge?-.136:.13);
          v.push(...P((k-1)*spread,h,d),layer*.5+.005+k*.245,.495-m*.245,0,61,0,-1);
          if(k&&m){const i=start+m*3+k;ix.push(i-4,i-3,i,i-4,i,i-1)}
        }
      }
    }
    const y=bottom+(top-bottom)*(spruce?.31:.648),cap=spruce?radius*.77:radius;
    quad([[-cap,y,-cap],[cap,y,-cap],[cap,y,cap],[-cap,y,cap]],3);
    // Mask bit 1 enables the bark only on unsupported, fixed park trees.
    // Its foot uses a measured drop to ground rather than a canopy height.
    if(fixed){
      const n=5,start=v.length/9;
      for(let i=0;i<n;i++){
        const a=i*2*Math.PI/n,x=Math.cos(a),z=Math.sin(a);
        v.push(.063*x,-1,.063*z,x,0,z,37,1,-37);
        v.push(.037*x-.022,-.18,.037*z+.014,x,0,z,37,1,-37);
        v.push(.017*x+.032,.29,.017*z-.005,x,0,z,37,1,-37);
        for(let f=0;f<2;f++){
          const lo=start+i*3+f,hi=start+((i+1)%n)*3+f;
          ix.push(lo,lo+1,hi,hi,lo+1,hi+1);
        }
      }
      // Two tapered limbs start in the trunk itself, inside the middle ring.
      for(const [x,y,z] of [[.203,.26,.127],[-.169,.32,-.077]]){
        const tip=v.length/9;
        v.push(x,y,z,0,1,0,37,1,-37);
        for(let i=0;i<n;i++)ix.push(start+i*3+1,tip,start+((i+1)%n)*3+1);
      }
    }
    return {v:new Float32Array(v),ix:new Uint16Array(ix)};
  }
  function hash(x,z){const h=Math.sin(x*.472+z*.591)*4678.17;return h-Math.floor(h);}
  function fixed(tile,grid,chunk){
    const key=tile.meta.key.join(','),source=groups(key);if(!source)return;
    const pack=window.GRHallFactories,ox0=tile.origin[0],oz0=tile.origin[1];
    const g=pack?pack.filterRows(source,6,(x,z)=>!pack.replaced(ox0+x*.1,oz0+z*.1)&&!GRMedicalClear.replaced(ox0+x*.1,oz0+z*.1,2.2)&&!GRRooseveltRetirement.replaced(ox0+x*.1,oz0+z*.1,2.2)&&!GRRooseveltRoads.reserved(ox0+x*.1,oz0+z*.1,1)):source;
    const [ox,oz]=tile.origin,rows=new Float32Array(g.length*2);
    // Some baked lawns retained crowns after losing their source trunks.
    // Find the surviving bark once per tile, before instancing leaves.
    const trunks=new Set();
    const keyAt=(x,z)=>Math.floor(x)*65536+Math.floor(z);
    if(chunk&&grid){
      const {mat,pos}=chunk,s=chunk.hdr.scale;
      for(let i=0;i<mat.length;i++)if(mat[i]===37)trunks.add(keyAt(ox+pos[3*i]*s,oz+pos[3*i+2]*s));
    }
    function support(x,y,z){
      if(!grid||!chunk)return 0;
      const i=Math.floor((x-grid.x0)/2),j=Math.floor((z-grid.z0)/2);
      if(i<0||j<0||i>=grid.W||j>=grid.H)return 0;
      const cell=j*grid.W+i;
      if(grid.cls[cell]!==11)return 0;  // exclude roads, footways, water and buildings
      const k=keyAt(x,z);
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)if(trunks.has(k+a*65536+b))return 0;
      let drop=Infinity;
      for(let h=cell*5;h<cell*5+5;h++){
        const d=y-grid.L[h]/16;
        if(d>=0)drop=Math.min(drop,d);
      }
      if(drop<.38||drop>7.5)return 0;
      trunks.add(k);
      return drop+.16;
    }
    for(let i=0;i<g.length;i+=6) {
      const x=ox+g[i]*.1,z=oz+g[i+2]*.1,seed=hash(x,z);
      const y=g[i+1]*.1,drop=support(x,y,z);
      let px=x,pz=z;
      if(drop){
        // Grass cells on the edge of a park can straddle the paved walk.
        // Seat the root on the lawn side if the next cell is level turf.
        const i=Math.floor((x-grid.x0)/2),j=Math.floor((z-grid.z0)/2),cell=j*grid.W+i;
        if(i>1&&j>1&&i<grid.W-2&&j<grid.H-2)for(const step of [-1,1,-grid.W,grid.W]){
          if(grid.cls[cell+step*2]!==3||grid.cls[cell-step]!==11)continue;
          const a=(cell-step)*5;
          let level=false;
          for(let k=a;k<a+5;k++)if(Math.abs(y-drop+.16-grid.L[k]/16)<.12)level=true;
          if(!level)continue;
          if(Math.abs(step)===1)px-=Math.sign(step)*1.35;
          else pz-=Math.sign(step)*1.35;
          break;
        }
      }
      rows.set([px,y,pz,seed*6.283,g[i+3]*.1,g[i+5]*.1,g[i+4]*.1,8*Math.floor(seed*24000),0,0,drop,drop>0?1:0],i*2);
    }
    tile.fixedCrowns=rows;
    const lights=page.lights[key]||[];
    tile.treeStrings=[];
    for(let i=0;i<lights.length;i+=4)if(!pack?.replaced(ox+lights[i]*.1,oz+lights[i+2]*.1)&&!GRMedicalClear.replaced(ox+lights[i]*.1,oz+lights[i+2]*.1,2.2)&&!GRRooseveltRetirement.replaced(ox+lights[i]*.1,oz+lights[i+2]*.1,2.2)&&!GRRooseveltRoads.reserved(ox+lights[i]*.1,oz+lights[i+2]*.1,1))tile.treeStrings.push([ox+lights[i]*.1,lights[i+1]*.1,oz+lights[i+2]*.1,lights[i+3]*.1]);
  }
  function addPosts(key,origin,kinds,instances,runs) {
    const posts=page?.posts?.[key],kind=kinds.indexOf('plamp');if(!posts||kind<0)return instances;
    const out=new Float32Array(instances.length+posts.length*3);out.set(instances);
    for(let i=0;i<posts.length;i+=4){
      const b=instances.length+i*3;
      out.set([origin[0]+posts[i+1]*.1,posts[i+2]*.1,origin[1]+posts[i+3]*.1,0,1,1,1.17,0,0,0,1,0],b);
      if(!window.GRHallFactories?.replaced(origin[0]+posts[i+1]*.1,origin[1]+posts[i+3]*.1)&&!GRMedicalClear.replaced(origin[0]+posts[i+1]*.1,origin[1]+posts[i+3]*.1)&&!GRRooseveltRetirement.replaced(origin[0]+posts[i+1]*.1,origin[1]+posts[i+3]*.1)&&!GRRooseveltRoads.reserved(origin[0]+posts[i+1]*.1,origin[1]+posts[i+3]*.1,.5)) runs.push([posts[i],kind,b/12,1]);
    }
    return out;
  }
  function districtLights(tile,kinds) {
    if(!page)return;
    const {I,runs}=tile.hood,g=tile.grid,lights=tile.treeStrings||(tile.treeStrings=[]);
    for(const [,kind,first,count] of runs){
      if(kinds[kind]!=='maple' && kinds[kind]!=='maple2')continue;
      for(let i=first;i<first+count;i++){
        const b=i*12,h=8*I[b+6],x=I[b],z=I[b+2];
        if(h>9.05||hash(x,z)>.48)continue;
        const gx=Math.floor((x-g.x0)/2),gz=Math.floor((z-g.z0)/2);
        let street=false;
        for(let dz=-4;dz<=4&&!street;dz+=2)for(let dx=-4;dx<=4&&!street;dx+=2){
          const xx=gx+dx,zz=gz+dz;if(xx<0||xx>=g.W||zz<0||zz>=g.H)continue;
          const cls=g.cls[zz*g.W+xx];street=cls===3||cls===10;
        }
        if(street)lights.push([x,I[b+1],z,h]);
      }
    }
  }
  function glows(tiles,eye,night,glow) {
    if(night<=.30)return;
    const near=[];
    for(const t of tiles){
      if(!t.treeStrings||eye[0]<t.meta.min[0]-60||eye[0]>t.meta.max[0]+60||eye[2]<t.meta.min[2]-60||eye[2]>t.meta.max[2]+60)continue;
      for(const tree of t.treeStrings){
        const d=(tree[0]-eye[0])**2+(tree[2]-eye[2])**2;
        if(d<60**2)near.push({tree,d});
      }
    }
    near.sort((a,b)=>a.d-b.d);
    for(const {tree,d} of near.slice(0,4)){
      const [x,y,z,h]=tree,phase=hash(x,z)*6.283;
      for(let i=0;i<10;i++){
        const t=i/9,angle=phase+i*2.13,rad=.18+Math.max(0,t-.51)*h*.29;
        glow(x+Math.cos(angle)*rad,y+.85+t*Math.min(3.7,h*.5),z+Math.sin(angle)*rad,
          .22+Math.sqrt(d)*.0018,1,.71+(i%3)*.04,.38,night*.96);
      }
    }
  }
  let footprints=null,sprites=null;
  async function loadOverhead(){
    try{
      const img=new Image();img.src=atlasPath;
      const [buf]=await Promise.all([fetch('aerial/tree-crowns.bin').then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer();}),img.decode()]);
      const data=new DataView(buf),cells=new Map();
      for(let i=0;i+6<=data.byteLength;i+=6){
        const x=data.getInt16(i,true)*.25,z=data.getInt16(i+2,true)*.25;
        const key=tileKey(Math.floor(x/80),Math.floor(z/80));let a=cells.get(key);
        if(!a){a=[];cells.set(key,a);} a.push(i);
      }
      const pics=[];
      for(let i=0;i<8;i++){
        const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.translate(32,32);ctx.rotate((i%4)*Math.PI/2);
        ctx.drawImage(img,img.width/2,img.height/2,img.width/2,img.height/2,-32,-32,64,64);
        if(i>=4){ctx.globalCompositeOperation='source-atop';ctx.fillStyle='rgba(18,61,55,.40)';ctx.fillRect(-32,-32,64,64);}
        pics.push(canvas);
      }
      footprints={data,cells};sprites=pics;
    }catch(e){console.warn('Overhead crowns',e.message);}
  }
  function overhead(ctx,cx,cz,rx,rz) {
    if(!footprints)return;
    const {data,cells}=footprints;
    for(let gz=Math.floor((cz-rz-10)/80);gz<=Math.floor((cz+rz+10)/80);gz++)for(let gx=Math.floor((cx-rx-10)/80);gx<=Math.floor((cx+rx+10)/80);gx++){
      const bin=cells.get(tileKey(gx,gz));if(!bin)continue;
      for(const i of bin){
        const x=data.getInt16(i,true)*.25,z=data.getInt16(i+2,true)*.25,r=data.getUint8(i+4)/12;
        if(Math.abs(x-cx)>rx+r||Math.abs(z-cz)>rz+r||GRRooseveltRoads.reserved(x,z,.8)||GRRooseveltRetirement.replaced(x,z,r)||GRMedicalClear.replaced(x,z,r)||window.GRHallFactories?.replaced(x,z)||window.GRDowntownDetail?.replaced(x,z,r))continue;
        if(data.getUint8(i+5)===2) {
          if(GRPropEffects.loaded)continue;
          ctx.fillStyle='#504c44';ctx.fillRect(x-.19,z-.19,.38,.38);
          ctx.beginPath();ctx.ellipse(x-.12,z-.18,.43,.34,0,0,Math.PI*2);ctx.fillStyle='#c9c1a4';ctx.fill();
          continue;
        }
        const pic=sprites[(Math.abs((x*4)|0)%4)+4*data.getUint8(i+5)];
        ctx.drawImage(pic,x-r,z-r,r*2,r*2);
      }
    }
  }
  return {load,bind,groups,prepareMesh,fixed,addPosts,districtLights,glows,loadOverhead,overhead};
})();


;/* @street-part face-motion.js */
// Rest-space landmarks, in metres. The clothing, hair and eyewear use separate materials.
const GRFaces = (() => {
  const rigs = {
    office_worker: [1.5665, 1.5060, .0302, .022], young_man: [1.7395, 1.6721, .0326, .022],
    laura: [1.6643,1.5968,.035,.030], vivek: [1.685,1.610,.037,.035], polvo: [1.6802, 1.6174, .0372, .031], angel: [1.6872, 1.6128, .0395, .034],
    los: [1.6709, 1.5988, .0372, .028], furbz: [1.6756, 1.6128, .0395, .025],
    juan: [1.6802, 1.6128, .0395, .026], ray: [1.6849, 1.6244, .0395, .025],
    't-cup': [1.6686, 1.6012, .0395, .029]
  };
  function profile(family,layers) {
    const points=rigs[family];
    if(!points)return {points:[0,0,0,0],skin:-1};
    const atlas=family==='office_worker'||family==='young_man'?254:layers.indexOf(family==='polvo'?'polvo_47':family==='vivek'?'vivek_face':family+'_0');
    return {points,skin:atlas};
  }

  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
  const noise=x=>{const n=Math.sin(x*57.237+19.83)*17634.43;return n-Math.floor(n);};
  function blinkAt(t,seed) {
    // One blink per irregular window. The closing phase is faster than the reopening.
    const cycle=4.1+noise(seed+3)*1.6, time=t+noise(seed+31)*cycle;
    const block=Math.floor(time/cycle), pos=time-block*cycle-.35-noise(seed+block*.93)*(cycle-1.35);
    const lid=age=>age<0||age>.185?0:age<.064?ease(age/.064):1-ease((age-.064)/.121);
    return Math.max(lid(pos),noise(seed+block+10)>.88?lid(pos-.255):0);
  }
  // One quick blink: closing is faster than reopening.
  const pulse=age=>age<0||age>.185?0:age<.064?ease(age/.064):1-ease((age-.064)/.121);
  // v16.39 (improvement list item 7): short reactions the cast can be told apart by. A grin waits until the face is
  // actually drawn (a friend riding in the car is not), within a time limit.
  function react(p,kind,now,{amount=1,open=0,seconds=4,delay=0,limit=40}={}){
    if(!p)return;
    p.faceReact={kind,amount,open,seconds,delay,start:null,end:null,expires:now+limit};
  }
  // At the end of a race the friends riding along react: Angel grins whatever the result, the others smile at a
  // win or a personal best.
  let lastFinish=null;
  function finish(result,crew,now){
    if(!result){lastFinish=null;return;}
    if(result===lastFinish)return;
    lastFinish=result;
    const won=/^1st place|Personal best/.test(result.text||'');
    crew.forEach((p,i)=>{
      const angel=p?.m?.fam==='angel'||p?.crew?.key==='angel';
      if(angel)react(p,'grin',now,{amount:1,open:.13,seconds:5.5,delay:.2});
      else if(won)react(p,'grin',now,{amount:.55,open:0,seconds:3.4,delay:.45+.2*i});
    });
  }
  // Polvo looks at someone he is about to pass, a quick turn of the head that comes back before he draws level.
  // Returns the head turn for this frame (radians, + toward his left).
  function passGlance(p,now,speed,groups){
    if(p.passGlance&&now-p.passGlance.start>1.05)p.passGlance=null;
    if(!p.passGlance&&speed>1.1&&now>=(p.passScan||0)&&now-(p.passLast??-9)>1.8){
      p.passScan=now+.12;
      const sn=Math.sin(p.a),cs=Math.cos(p.a),reach=2.2+1.1*Math.min(speed,7);
      const seen=p.passSeen??=new Map();let best=null,nearest=Infinity;
      for(const group of groups)for(const o of group||[]){
        if(!o||o===p||o.riding||o.gone||o.mode==='dead')continue;
        const dx=o.x-p.x,dz=o.z-p.z,ahead=dx*sn+dz*cs,side=dx*cs-dz*sn;
        if(ahead<1||ahead>reach||Math.abs(side)<.35||Math.abs(side)>2.6||Math.abs((o.y||0)-(p.y||0))>1.6)continue;
        if((seen.get(o)??-99)>now-6||ahead>=nearest)continue;
        nearest=ahead;best=o;
      }
      if(best){
        if(seen.size>48)for(const [o,t] of seen)if(t<now-6)seen.delete(o);
        seen.set(best,now);p.passGlance={o:best,start:now};p.passLast=now;p.faceBlinkAt=now+.03;
      }
    }
    const g=p.passGlance;if(!g)return 0;
    const t=now-g.start,envelope=ease(t/.16)*(1-ease((t-.55)/.32));
    const raw=Math.atan2(g.o.x-p.x,g.o.z-p.z)-p.a,angle=Math.atan2(Math.sin(raw),Math.cos(raw));
    return envelope*Math.max(-.8,Math.min(.8,angle));
  }
  function voice(p,now,durations,shapes) {
    if(!p)return;
    let end=.02;
    p.faceBeats=durations.map((len,i)=>{const beat={start:end,len,round:shapes[i]};end+=len+.03;return beat;});
    p.faceStart=now;p.faceEnd=now+end;
  }
  function line(p,text,ms,warm=false) {
    if(!p)return;
    const now=performance.now()/1000;
    if(warm)p.faceWarm=now+Math.min(3.2,ms/1000);
    if(now<(p.faceEnd||0))return;
    const words=text.replace(/^[^:]{1,24}:\s*/,'').trim().split(/\s+/);
    const beats=[];let end=.04;
    for(let i=0;i<words.length;i++){
      const word=words[i],count=Math.max(1,Math.min(3,(word.toLowerCase().match(/[aeiouy]+/g)||[]).length));
      for(let j=0;j<count;j++){const len=.105+.055*noise(p.id+i*.73+j);beats.push({start:end,len,round:/[ou]/i.test(word)?.82:.24});end+=len+.025;}
      end+=/[.!?,;:]$/.test(word)?.17:.045;
    }
    const scale=Math.min(1,(ms/1000-.08)/Math.max(.1,end));
    for(const beat of beats){beat.start*=scale;beat.len*=scale;}
    p.faceStart=now;p.faceBeats=beats;p.faceEnd=now+end*scale;
  }
  function sample(p,now,dt,distance=0) {
    if(distance>=28||p.mode==='dead')return 0;
    const id=p.id||0,seed=id+1;
    const clip=p.clip, idle=clip==='Talk'||clip==='PhoneCall', hurt=clip==='Hit'||clip==='Startle';
    // A startle starts with a blink. Los blinks twice and sets his jaw: mouth shut, brow down, for over a second.
    if(clip!==p._faceClip){if(hurt&&p._faceClip!=='Hit'&&p._faceClip!=='Startle')p.faceStartle=now;p._faceClip=clip;}
    const startled=now-(p.faceStartle??-99),steel=p.m?.fam==='los'&&startled>=0&&startled<1.45;
    let jaw=0,round=0;
    if(now<(p.faceEnd||0) && (p.mode!=='chat' || p.lineI===0)){
      const t=now-p.faceStart;
      for(const b of p.faceBeats){const f=(t-b.start)/b.len;if(f<0)break;if(f<=1){jaw=Math.sin(Math.PI*Math.pow(f,.82))*.88;round=b.round;break;}}
    } else if(idle && p.mode!=='chat') {
      const t=now+noise(seed)*19;
      const phrase=ease((Math.sin(t*1.87)+.24)*3);
      jaw=phrase*.49*Math.pow(.5+.5*Math.sin(t*19+Math.sin(t*4.7)),1.5);
      round=.46+.28*Math.sin(t*9.8);
    }
    const run=clip==='Flee'||clip==='Run'&&p.mode==='flee';
    const effort=p.faceEffort||0;
    p.faceEffort=effort+((run?1:0)-effort)*(1-Math.exp(-(run?3.8:1.9)*Math.max(0,dt)));
    const breath=p.faceEffort*(.20+.15*Math.sin(4.7*now+seed));
    jaw=Math.max(jaw,breath,hurt&&!steel?.27:0);
    if(steel&&now>=(p.faceEnd||0))jaw=0;
    // v16.40 (item 10): breathing hard after a fight, each friend on his own rhythm.
    const winded=globalThis.GRAfterAction?.breath(p,now);if(winded)jaw=Math.max(jaw,winded.amount*(.1+.12*(.5+.5*winded.cycle)));
    let grin=0;const r=p.faceReact;
    if(r){
      if(r.start==null){if(now>r.expires)p.faceReact=null;else{r.start=now+r.delay;r.end=r.start+r.seconds;}}
      if(p.faceReact&&r.start!=null){
        if(now>r.end)p.faceReact=null;
        else if(now>=r.start){grin=r.amount*ease((now-r.start)/.3)*(1-ease((now-r.end+.7)/.7));jaw=Math.max(jaw,r.open*grin/r.amount);}
      }
    }
    const warm=now<(p.faceWarm||0)||clip==='Wave'?.56:clip==='Listen'||clip==='Nod'?.18:0;
    let brow=warm-(hurt?.8:clip==='Guard'?.56:run?.32:0);
    if(steel)brow=Math.min(brow,-.72*(1-ease((startled-1.0)/.45)));
    else if(grin>0&&!hurt)brow=Math.max(brow,grin);
    const k=1-Math.exp(-11*Math.max(0,dt));p.faceMood=(p.faceMood||0)+(brow-(p.faceMood||0))*k;
    const fade=1-ease((distance-9)/19), value=x=>Math.round(clamp(x)*63);
    const lid=Math.max(blinkAt(now,seed),pulse(startled),steel?pulse(startled-.27):0,pulse(now-(p.faceBlinkAt??-9)));
    return value(jaw*fade)+64*value(lid*fade)+4096*value(round)+262144*(32+Math.round(31*p.faceMood*fade));
  }
  return Object.freeze({profile,voice,line,sample,blinkAt,react,finish,passGlance});
})();


;/* @street-part shot-motion.js */
// Additive model-space poses. Each character samples its own shot times from the game clock.
// v16.40 (improvement list item 9): the kick goes through the shoulders. The hands, both shoulders and the held prop
// now share one pulse: the gun-side shoulder is driven back (the chest turns a few degrees, the head holds on the
// target) while the hands climb, and all of it settles together. The prop is still placed from the final hand pose.
const GRShotMotion = (() => {
  const profiles = {
    pistol:  {lift: .29, retreat: .025, lean: .047, twist: .055, peak: .032, settle: .23},
    ak:      {lift: .13, retreat: .028, lean: .048, twist: .050, peak: .026, settle: .16},
    shotgun: {lift: .27, retreat: .047, lean: .115, twist: .110, peak: .045, settle: .34},
    sniper:  {lift: .20, retreat: .044, lean: .095, twist: .090, peak: .040, settle: .30}
  };

  function bind(model, officer) {
    const joints = model.joints;
    const bothArms = officer
      ? ['LeftShoulder','LeftUpperArm','LeftLowerArm','LeftHand','LeftFingers','LeftThumb',
         'RightShoulder','RightUpperArm','RightLowerArm','RightHand','RightFingers','RightThumb']
      : ['Clavicle.L','UpperArm.L','Forearm.L','Hand.L','Clavicle.R','UpperArm.R','Forearm.R','Hand.R'];
    const torso = officer ? ['Spine','Chest','UpperChest','Neck','Head','Jaw'] : ['Spine','Chest','Neck','Head'];
    const head = officer ? ['Head','Jaw'] : ['Head'];
    return {
      rest: model.bind, spine: joints.Spine, shoulder: joints[officer ? 'RightUpperArm' : 'UpperArm.R'],
      chest: joints.Chest, neck: joints.Neck, head: head.map(name => joints[name]),
      // What turns when the gun-side shoulder is driven back: everything above the spine.
      twist: torso.slice(1).concat(bothArms).map(name => joints[name]),
      upper: torso.concat(bothArms).map(name => joints[name]),
      grip: (officer ? bothArms.slice(6) : bothArms).map(name => joints[name])
    };
  }

  function fire(actor, weapon, now) {
    const profile = profiles[weapon];
    if (!actor || !profile) return;
    if (actor.shotMotion?.profile !== profile) actor.shotMotion = {profile, times: []};
    const times = actor.shotMotion.times;
    while (times.length && now - times[0] >= profile.settle) times.shift();
    times.push(now);
    if (times.length > 4) times.shift();
  }

  function pulse(age, peak, settle, onset) {
    if (age < 0 || age >= settle) return 0;
    if (age < peak) {
      const t = 1 - age / peak;
      return 1 - (1 - onset) * t * t;
    }
    const t = (age - peak) / (settle - peak);
    return (1 - t) * (1 - t) * (1 + 2 * t);
  }

  // The rigs face +Z. Pitch around a posed joint, in the same space as the baked skin matrices.
  // All bones in a group receive one rigid transform so the grip stays together.
  function tilt(rows, rig, group, pivot, pitch, retreat) {
    const n = pivot * 12, b = rig.rest[pivot];
    const y = rows[n+4]*b[0] + rows[n+5]*b[1] + rows[n+6]*b[2] + rows[n+7];
    const z = rows[n+8]*b[0] + rows[n+9]*b[1] + rows[n+10]*b[2] + rows[n+11];
    const c = Math.cos(pitch), s = Math.sin(pitch);
    const dy = y - c*y - s*z, dz = z + s*y - c*z - retreat;
    for (const joint of group) {
      const start = joint * 12;
      for (let k = 0; k < 4; k++) {
        const i = start + 4 + k, j = i + 4, a = rows[i], b = rows[j];
        rows[i] = c*a + s*b;
        rows[j] = c*b - s*a;
      }
      rows[start+7] += dy;
      rows[start+11] += dz;
    }
  }

  // Turn a group about the vertical through a posed joint (+ turns the model's +z toward its +x, its left).
  function turn(rows, rig, group, pivot, angle) {
    if (!angle) return;
    const n = pivot * 12, b = rig.rest[pivot];
    const x = rows[n]*b[0] + rows[n+1]*b[1] + rows[n+2]*b[2] + rows[n+3];
    const z = rows[n+8]*b[0] + rows[n+9]*b[1] + rows[n+10]*b[2] + rows[n+11];
    const c = Math.cos(angle), s = Math.sin(angle);
    const dx = x - c*x - s*z, dz = z + s*x - c*z;
    for (const joint of group) {
      const start = joint * 12;
      for (let k = 0; k < 4; k++) {
        const i = start + k, j = i + 8, a = rows[i], b2 = rows[j];
        rows[i] = c*a + s*b2;
        rows[j] = c*b2 - s*a;
      }
      rows[start+3] += dx;
      rows[start+11] += dz;
    }
  }

  function apply(actor, rows, rig, now) {
    const state = actor.shotMotion;
    if (!state) return;
    const p = state.profile, times = state.times;
    if (now - times[times.length-1] >= p.settle) { actor.shotMotion = null; return; }
    // One pulse for the hands, the shoulders and the prop; the lean back follows a beat later and settles with them.
    let kick = 0, chest = 0;
    for (const time of times) {
      const age = now - time;
      kick += pulse(age, p.peak, p.settle, .35);
      chest += pulse(age, p.peak * 1.35, p.settle, 0);
    }
    kick = Math.min(kick, 1.45);
    chest = Math.min(chest, 1.45);
    tilt(rows, rig, rig.upper, rig.spine, p.lean * chest, 0);
    if (rig.twist && p.twist) {
      // The gun (right) shoulder goes back: the chest turns toward the right, the head turns back to stay on target.
      turn(rows, rig, rig.twist, rig.chest, -p.twist * kick);
      turn(rows, rig, rig.head, rig.neck, p.twist * kick * .9);
    }
    tilt(rows, rig, rig.grip, rig.shoulder, p.lift * kick, p.retreat * kick);
  }

  return {bind, fire, apply};
})();


;/* @street-part officer-pose.js */
// Cosmetic retarget of the game's two authored pistol poses to the street officer's T-pose rig.
const GROfficerPose = (() => {
  // Each side has a shoulder-to-elbow and an elbow-to-wrist direction. Mount
  // offsets are in units of source arm reach so the two skeletons can differ.
  const reference = {"ready":{"arms":[[[-0.085163,-0.976881,-0.196088],[0.172697,-0.732092,0.658951]],[[-0.000611,-0.99884,0.048139],[-0.037984,-0.997394,0.06133]]],"forward":[0.000152,-0.750656,0.660693],"up":[4.7e-05,0.660693,0.750656],"offset":[1.2e-05,-0.122452,0.013645]},"aim":{"arms":[[[0.256327,-0.009188,0.966546],[0.468949,0.432023,0.770353]],[[-0.25454,-0.250734,0.933992],[-0.540336,0.342497,0.768591]]],"forward":[0.000152,9e-06,1.0],"up":[4.7e-05,1.0,-9e-06],"offset":[1.2e-05,-0.070672,0.100962]}};
  const add=(a,b)=>a.map((v,i)=>v+b[i]);
  const sub=(a,b)=>a.map((v,i)=>v-b[i]);
  const mul=(a,k)=>a.map(v=>v*k);
  const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=v=>mul(v,1/(Math.hypot(...v)||1));
  const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  const clamp=v=>Math.max(-1,Math.min(1,v));

  function turn(a,b) {
    const d=clamp(dot(a,b)),c=cross(a,b);
    if(d<-.9999) {
      const axis=unit(cross(a,Math.abs(a[1])<.8?[0,1,0]:[1,0,0]));
      return v=>sub(mul(axis,2*dot(axis,v)),v);
    }
    return v=>{const q=cross(c,v);return add(add(v,q),mul(cross(c,q),1/(1+d)));};
  }
  function arc(a,b,w) {
    if(w>=.99999)return b;
    const d=clamp(dot(a,b));
    if(d>.9999)return unit(mix(a,b,w));
    const angle=Math.acos(d);
    const tangent=d<-.9999?unit(cross(a,Math.abs(a[1])<.8?[0,1,0]:[1,0,0])):unit(sub(b,mul(a,d)));
    return add(mul(a,Math.cos(angle*w)),mul(tangent,Math.sin(angle*w)));
  }

  function guide(rows,rig,side,aim,amount) {
    if(amount<.001)return;
    const a=rig.arms[side],point=j=>GRGrip.posed(rows,rig,j);
    const S=point(a.shoulder),E=point(a.elbow),H=point(a.wrist);
    const upper=sub(E,S),fore=sub(H,E);
    if(Math.hypot(...upper)<.001 || Math.hypot(...fore)<.001)return;
    const direction=(i,v)=>arc(unit(v),arc(reference.ready.arms[side][i],reference.aim.arms[side][i],aim),amount);
    const u=mul(direction(0,upper),Math.hypot(...upper)),f=mul(direction(1,fore),Math.hypot(...fore));
    const e=add(S,u),h=add(e,f);
    GRGrip.pointBone(rows,a.shoulder,S,S,upper,u);
    GRGrip.pointBone(rows,a.elbow,E,e,fore,f);
    for(const j of [a.wrist,...a.children])GRGrip.pointBone(rows,j,H,h,fore,f);
  }

  // Pose the arms before the recoil and grip passes. Individual spring weights
  // let running, raising, and lowering the prop share one continuing base clip.
  function apply(p,rows,rig,dt,present,aim) {
    let state=p.officerPose;
    if(!state && !present)return;
    if(!state)state=p.officerPose={amount:0,aim:0};
    if(!present && (p.weapon!=='gun'||p.mode==='down'||p.mode==='dead'||p.mode==='up')) {
      state.amount=state.aim=0;return;
    }
    const approach=(a,b,s)=>a+(b-a)*(1-Math.exp(-s*Math.max(0,dt)));
    state.amount=approach(state.amount,present?1:0,present?14:21);
    state.aim=approach(state.aim,aim&&present?1:0,12);
    if(state.amount<.001)return;
    guide(rows,rig,0,state.aim,state.amount);
    guide(rows,rig,1,state.aim,state.aim*state.amount);
  }

  // Rebuild the cosmetic prop frame from the arm after its recoil pass.
  function frame(p,rows,rig) {
    const state=p.officerPose;
    if(!state||state.amount<.001)return null;
    const a=rig.arms[0],E=GRGrip.posed(rows,rig,a.elbow),H=GRGrip.posed(rows,rig,a.wrist);
    const refFore=arc(reference.ready.arms[0][1],reference.aim.arms[0][1],state.aim);
    const rotate=turn(refFore,unit(sub(H,E)));
    const f=unit(rotate(arc(reference.ready.forward,reference.aim.forward,state.aim)));
    const up=rotate(arc(reference.ready.up,reference.aim.up,state.aim));
    const z=unit(cross(f,up)),y=cross(z,f);
    const rest=rig.rest,reach=Math.hypot(...sub(rest[a.shoulder],rest[a.elbow]))+Math.hypot(...sub(rest[a.wrist],rest[a.elbow]));
    const offset=mul(mix(reference.ready.offset,reference.aim.offset,state.aim),reach);
    return [...f,0,...y,0,...z,0,...add(H,rotate(offset)),1];
  }
  return {apply,frame};
})();


;/* @street-part weapon-grip.js */
// Grip sockets live in prop space; all fitting is cosmetic and takes place in model space.
const GRGrip = (() => {
  const sockets = {
    pistol:  {rear:[-.025,-.002,.029], front:[-.027,-.020,-.033]},
    ak:      {rear:[-.021,-.020,.020], front:[.264,.045,0]},
    shotgun: {rear:[-.057,.003,.022], front:[.255,-.006,0]},
    sniper:  {rear:[-.075,-.009,.020], front:[.202,.007,0]},
    rpg:     {rear:[-.013,.002,.024], front:[.168,.006,-.024], vertical:true},
    flame:   {rear:[-.013,.001,.024], front:[.518,.006,-.021], vertical:true}
  };
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const plus=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const minus=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const scale=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>scale(a,1/(Math.hypot(...a)||1));
  const mix=(a,b,t)=>plus(a,scale(minus(b,a),t));
  const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x));
  function basis(x,y) {
    x=Math.hypot(...x)>.00001 ? unit(x) : [1,0,0];
    let side=cross(x,y);
    if(Math.hypot(...side)<.00001)side=cross(x,Math.abs(x[1])<.8?[0,1,0]:[0,0,1]);
    const z=unit(side);
    return [x,cross(z,x),z];
  }
  function rotate(axes,v) {return plus(plus(scale(axes[0],v[0]),scale(axes[1],v[1])),scale(axes[2],v[2]));}
  function xyz(row,i,p) {
    return [0,4,8].map(k=>row[i+k]*p[0]+row[i+k+1]*p[1]+row[i+k+2]*p[2]+row[i+k+3]);
  }
  function bind(model,officer) {
    const arms = ['R','L'].map((side,index)=>{
      const left=index===1,sgn=left?-1:1,j=model.joints,sideName=left?'Left':'Right';
      const wrist=j[officer?sideName+'Hand':'Hand.'+side];
      const distal=officer?[-sgn,0,0]:[0,-1,0], thumb=officer?[0,0,-1]:[0,0,1];
      const inward=officer?[0,1,0]:[sgn,0,0];
      const palm=plus(model.bind[wrist],plus(scale(distal,officer ? .057 : .060),plus(scale(inward,officer ? -.010 : -.014),scale(thumb,.006))));
      return {shoulder:j[officer?sideName+'UpperArm':'UpperArm.'+side],elbow:j[officer?sideName+'LowerArm':'Forearm.'+side],
        wrist,children:officer?[j[sideName+'Fingers'],j[sideName+'Thumb']]:[],distal,thumb,inward,palm};
    });
    return {arms,rest:model.bind,officer};
  }

  // Build a small blend shape from the original skin, preserving its silhouette, color and UVs.
  function shape(buffer,stride,rig) {
    const data=new DataView(buffer),count=buffer.byteLength/stride,result=new Float32Array(count*7);
    const lookup=new Map();
    rig.arms.forEach((arm,index)=>[arm.wrist,...arm.children].forEach(j=>lookup.set(j,index)));
    for (let i=0;i<count;i++) {
      const v=i*stride,index=lookup.get(data.getUint8(v+24));
      const part=data.getUint8(v+33);
      if(index===undefined||(part!==0&&part!==9))continue;
      const a=rig.arms[index],wrist=rig.rest[a.wrist];
      const pos=[0,4,8].map(k=>data.getFloat32(v+k,true));
      const normal=[12,13,14].map(k=>data.getInt8(v+k)/127),rel=minus(pos,wrist);
      const along=dot(rel,a.distal),across=dot(rel,a.thumb),depth=dot(rel,a.inward);
      const thumb=clamp((across-.031)/.023)*clamp((.125-along)/.028);
      // Leave a little more reach on the upper finger of the holding hand.
      const indexFinger=index===0?clamp((across-.020)/.016)*(1-thumb):0;
      const hinge=(rig.officer ? .062 : .075)-thumb*.028+indexFinger*.010,run=along-hinge;
      if(run<=0)continue;
      const radius=.025+thumb*.015+indexFinger*.009,angle=Math.min(run/radius,2.72-thumb*1.65-indexFinger*.92),tail=run-radius*angle;
      const c=Math.cos(angle),s=Math.sin(angle),mid=rig.officer ? -.010 : -.014,offset=depth-mid;
      const delta=plus(scale(a.distal,radius*s+tail*c-offset*s-run),scale(a.inward,radius*(1-c)+tail*s+offset*(c-1)));
      const nd=dot(normal,a.distal),ni=dot(normal,a.inward);
      const normDelta=plus(scale(a.distal,nd*(c-1)-ni*s),scale(a.inward,nd*s+ni*(c-1)));
      result.set([...delta,index===0?1:-1,...normDelta],i*7);
    }
    return result;
  }

  function posed(rows,rig,j){return xyz(rows,j*12,rig.rest[j]);}
  function frame(axes,origin){return [...axes[0],0,...axes[1],0,...axes[2],0,...origin,1];}
  function propFrame(rows,rig,offset) {
    const a=rig.arms[0],i=a.wrist*12;
    if(rig.officer) {
      const hand=posed(rows,rig,a.wrist),forward=unit(minus(hand,posed(rows,rig,a.elbow)));
      const up=Math.abs(forward[1])>.96?[0,0,1]:[0,1,0];
      return frame(basis(forward,up),plus(hand,scale(forward,.067)));
    }
    const rot=v=>[0,4,8].map(k=>dot([rows[i+k],rows[i+k+1],rows[i+k+2]],v));
    return frame(basis(rot(offset.slice(0,3)),rot(offset.slice(4,7))),xyz(rows,i,offset.slice(12,15)));
  }

  // Rotate a baked skin matrix about its joint, then put the joint at the solved location.
  function pointBone(rows,j,from,to,oldVector,newVector) {
    const u=unit(oldVector),v=unit(newVector),axis=cross(u,v),c=clamp(dot(u,v),-1,1);
    const flip=c<-.9999,perp=flip?unit(cross(u,Math.abs(u[1])<.8?[0,1,0]:[1,0,0])):null;
    function turn(x) {
      if(flip)return minus(scale(perp,2*dot(perp,x)),x);
      const b=cross(axis,x);return plus(plus(x,b),scale(cross(axis,b),1/(1+c)));
    }
    const off=j*12;
    for(let k=0;k<4;k++) {
      let x=[rows[off+k],rows[off+4+k],rows[off+8+k]];
      x=k===3?plus(to,turn(minus(x,from))):turn(x);
      rows[off+k]=x[0];rows[off+4+k]=x[1];rows[off+8+k]=x[2];
    }
  }

  function prepare(rows,rig,a,M,socket,fingers,thumb,blend) {
    const axes=[M.slice(0,3),M.slice(4,7),M.slice(8,11)],base=M.slice(12,15);
    const desired=basis(rotate(axes,fingers),rotate(axes,thumb)),rest=basis(a.distal,a.thumb);
    const orient=v=>rotate(desired,rest.map(axis=>dot(axis,v)));
    const S=posed(rows,rig,a.shoulder),E=posed(rows,rig,a.elbow),H=posed(rows,rig,a.wrist);
    const targetPalm=plus(base,rotate(axes,socket));
    const goal=minus(targetPalm,orient(minus(a.palm,rig.rest[a.wrist])));
    const radius=Math.hypot(...minus(E,S))+Math.hypot(...minus(H,E))-.003;
    return {a,S,E,H,goal,orient,blend,radius,targetPalm};
  }

  function fit(rows,rig,arm,shift) {
    const {a,S,E,H,orient,blend}=arm,goal=plus(arm.goal,shift);
    const reach=minus(mix(H,goal,blend),S),axis=unit(reach);
    const upper=minus(E,S),lower=minus(H,E),l1=Math.hypot(...upper),l2=Math.hypot(...lower);
    if(l1<.001||l2<.001)return;
    const span=clamp(Math.hypot(...reach),Math.abs(l1-l2)+.0001,l1+l2-.0001);
    const along=(l1*l1-l2*l2+span*span)/(2*span),bend=Math.sqrt(Math.max(0,l1*l1-along*along));
    let pole=minus(upper,scale(axis,dot(axis,upper)));
    if(Math.hypot(...pole)<.0005) {
      const hint=[a===rig.arms[0]?-.7:.7,-1,0];pole=minus(hint,scale(axis,dot(hint,axis)));
    }
    const elbow=plus(S,plus(scale(axis,along),scale(unit(pole),bend))),wrist=plus(S,scale(axis,span));
    pointBone(rows,a.shoulder,S,S,upper,minus(elbow,S));
    pointBone(rows,a.elbow,E,elbow,lower,minus(wrist,elbow));
    const cols=[[1,0,0],[0,1,0],[0,0,1]].map(orient);
    // Blend orientation around the wrist, keeping it connected throughout ready/aim transitions.
    const n=a.wrist*12;
    const basisAtWrist=basis(mix([rows[n],rows[n+4],rows[n+8]],cols[0],blend),mix([rows[n+1],rows[n+5],rows[n+9]],cols[1],blend));
    const t=minus(wrist,rotate(basisAtWrist,rig.rest[a.wrist]));
    const skin=[0,1,2].flatMap(k=>[basisAtWrist[0][k],basisAtWrist[1][k],basisAtWrist[2][k],t[k]]);
    rows.set(skin,n);
    for(const j of a.children){const n=j*12;for(let i=0;i<12;i++)rows[n+i]+=(skin[i]-rows[n+i])*blend;}
  }

  function pose(rows,rig,weapon,offset,main,support,posedMount=null) {
    const socket=sockets[weapon];
    if(!socket)return null;
    const matrix=posedMount || (rig.officer&&offset?offset:propFrame(rows,rig,offset));
    const hands=[prepare(rows,rig,rig.arms[0],matrix,socket.rear,[.94,-.32,-.08],[.30,.95,0],main)];
    if(support>.001) {
      const sideGrip=weapon==='pistol'||socket.vertical;
      hands.push(prepare(rows,rig,rig.arms[1],matrix,socket.front,sideGrip?[.93,-.26,.22]:[.18,.16,.97],
        sideGrip?[.28,.96,0]:[.98,.10,-.18],support));
    }
    // Bring the prop into reach as a unit before solving either elbow. Both contacts
    // stay on the same moving surface even when a long prop starts too far forward.
    let shift=[0,0,0];
    for(let pass=0;pass<8;pass++) {
      let hadLimit=false;
      for(const h of hands) {
        const v=minus(plus(h.goal,shift),h.S),length=Math.hypot(...v);
        if(length<=h.radius+.00005)continue;
        shift=plus(shift,scale(v,(h.radius-length)/length*h.blend));
        hadLimit=true;
      }
      if(!hadLimit)break;
    }
    for(let i=0;i<3;i++)matrix[12+i]+=shift[i];
    fit(rows,rig,hands[0],shift);
    // The prop rides in the main palm (v16.28). While the hand is only partly on (raising, lowering, the first frames of
    // a draw) the prop moves the rest of the way to the palm instead of floating beside it; the support hand then
    // reaches for the prop where it really is.
    const m=hands[0];
    if(m.blend<.999){
      const d=minus(xyz(rows,m.a.wrist*12,m.a.palm),plus(m.targetPalm,shift));
      for(let i=0;i<3;i++)matrix[12+i]+=d[i];
      if(hands[1])hands[1].goal=plus(hands[1].goal,d);
    }
    if(hands[1])fit(rows,rig,hands[1],shift);
    return matrix;
  }
  return {bind,shape,pose,posed,pointBone};
})();


;/* @street-part handset-model.js */
// Original pocket handset. It shares the pedestrian texture array, bone palette and draw call.
globalThis.GRHandsetModel = (() => {
  const add=(a,b)=>a.map((v,i)=>v+b[i]);
  const sub=(a,b)=>a.map((v,i)=>v-b[i]);
  const scale=(a,s)=>a.map(v=>v*s);
  const mix=(a,b,w)=>add(a,scale(sub(b,a),w));
  const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=v=>scale(v,1/(Math.hypot(...v)||1));
  const right=[.29136,-.05880,.92243], up=[-.22373,-.96670,-.00981], front=[.85225,-.21051,-.28464];
  const polvoMount={joint:12,center:[-.32647,.86916,.01317],right,up,front};
  function mountPoint(m,x,y,z) {
    return add(m.center,add(scale(m.right,x),add(scale(m.up,y),scale(m.front,z))));
  }
  polvoMount.speaker=mountPoint(polvoMount,0,.050,.008);
  // The other six retargeted cast meshes share an A-pose. Their hand is narrower than Polvo's.
  const castMount={joint:12,center:[-.307,.8715,.0135],right:[.297,-.065,.938],
    up:[-.228,-.966,-.006],front:[.9,-.216,-.30]};

  function texture(size) {
    const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
    const c=canvas.getContext('2d',{willReadFrequently:true});c.scale(size/256,size/256);
    function panel(x,y,w,h,r,color) {
      c.fillStyle=color;c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);
      c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.fill();
    }
    c.fillStyle='#262d34';c.fillRect(0,0,256,256);
    panel(9,11,108,234,13,'#313a43');
    panel(13,15,100,115,11,'#111b23');
    panel(50,22,26,4,2,'#8d969d');
    panel(21,37,84,77,5,'#677682');
    const glass=c.createLinearGradient(21,39,94,106);
    glass.addColorStop(0,'#9bd1cc');glass.addColorStop(.55,'#518991');glass.addColorStop(1,'#2a526f');
    panel(24,40,78,71,3,glass);
    c.fillStyle='#e3f3d6';for(let i=0;i<4;i++)c.fillRect(28+i*4,50-i*2,2,3+i*2);
    c.strokeStyle='#e3f3d6';c.strokeRect(86.5,45.5,10,5);c.fillRect(88,47,6,2);
    c.textAlign='center';c.fillStyle='#eff5da';c.font='bold 17px sans-serif';c.fillText('09:41',63,79);
    c.font='7px sans-serif';c.fillText('Connected',63,94);
    panel(44,126,38,26,8,'#a9b0b3');panel(48,129,30,20,6,'#46505b');
    panel(55,132,16,14,5,'#8d9aa1');
    panel(19,132,21,14,5,'#273039');panel(85,132,21,14,5,'#273039');
    panel(24,137,11,3,1,'#8fc693');panel(90,137,11,3,1,'#ce897f');
    const chars='123456789*0#';
    for(let row=0;row<4;row++)for(let col=0;col<3;col++){
      const x=17+col*31,y=158+row*18;
      panel(x,y,28,14,5,'#56616a');panel(x+1,y+1,26,11,4,'#414a54');
      c.fillStyle='#eeeeea';c.font='bold 8px sans-serif';c.fillText(chars[row*3+col],x+14,y+9);
    }
    panel(137,11,110,234,12,'#323b45');panel(141,63,102,174,9,'#414952');
    for(let y=68;y<228;y+=4){c.fillStyle='rgba(12,18,23,.14)';c.fillRect(146,y,92,1);}
    panel(150,25,27,23,5,'#859198');panel(153,28,21,17,4,'#1d252d');
    c.fillStyle='#55738b';c.beginPath();c.arc(163.5,36.5,5,0,2*Math.PI);c.fill();
    c.fillStyle='#29343c';for(let k=0;k<3;k++)c.fillRect(193,34+k*4,27,2);
    return canvas;
  }

  // A tapered, rounded shell has separate front and battery cover art with a bright metal seam.
  const outline=[[-.0185,.059],[.0185,.059],[.025,.054],[.027,.047],[.027,-.047],
    [.025,-.054],[.0185,-.059],[-.0185,-.059],[-.025,-.054],[-.027,-.047],[-.027,.047],[-.025,.054]];
  function makeShell() {
    const vertices=[],indices=[];
    function vertex(point,normal,uv,color,paint=false) {
      vertices.push({point,normal,uv,color,paint});return vertices.length-1;
    }
    for(const [sign,cx] of [[1,63],[-1,192]]) {
      const v=(x,y)=>vertex([x*.94,y*.97,sign*.008],[0,0,sign],
        [(cx+sign*x/.027*54)/256,(128-y/.059*117)/256],[255,255,255],true);
      const center=v(0,0),rim=outline.map(([x,y])=>v(x,y));
      for(let i=0;i<rim.length;i++){
        const j=(i+1)%rim.length;
        indices.push(center,sign>0?rim[j]:rim[i],sign>0?rim[i]:rim[j]);
      }
    }
    const bands=[[-.008,.94,.97],[-.0055,1,1],[-.0008,1,1],[.0015,1,1],[.0055,1,1],[.008,.94,.97]];
    const colors=[[68,78,86],[43,49,55],[173,180,181],[57,65,71],[137,148,151]];
    for(let b=0;b<bands.length-1;b++)for(let i=0;i<outline.length;i++){
      const j=(i+1)%outline.length,pts=bands.slice(b,b+2).flatMap(([z,sx,sy])=>
        [outline[i],outline[j]].map(([x,y])=>[x*sx,y*sy,z]));
      const n=unit(cross(sub(pts[2],pts[0]),sub(pts[1],pts[0])));
      const a=pts.map(p=>vertex(p,n,[0,0],colors[b]));
      indices.push(a[0],a[2],a[1],a[1],a[2],a[3]);
    }
    return {vertices,indices};
  }
  const shell=makeShell();
  function attach(outfit,vb,ib,stride,layer) {
    const previous=new Uint16Array(ib.buffer,ib.byteOffset,ib.byteLength/2);
    const n=vb.byteLength/stride;
    // Some pedestrian packs shipped a simple cuboid on joint 25. Its palm anchor
    // fits both civilian rigs, including the differently sized office workers.
    let min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity],joint=0;
    const src=new DataView(vb.buffer,vb.byteOffset,vb.byteLength);
    for(let i=0;i<vb.length;i+=stride)if(vb[i+33]===6){
      joint=vb[i+24];
      for(let a=0;a<3;a++){
        const v=src.getFloat32(i+a*4,true); min[a]=Math.min(min[a],v);max[a]=Math.max(max[a],v);
      }
    }
    let mount;
    if(joint) mount={joint,center:mix(min,max,.5),right:[0,0,1],up:[-1,0,0],front:[0,-1,0]};
    else if(outfit.anim==='polvo')mount=polvoMount;
    else if(['angel','los','furbz','juan','ray','t-cup'].includes(outfit.anim))mount=castMount;
    if(!mount || stride!==40 || n+shell.vertices.length>65535)return {vertices:vb,indices:previous,extra:0};
    const vertices=new Uint8Array(vb.length+shell.vertices.length*stride);
    vertices.set(vb);
    const view=new DataView(vertices.buffer);
    const rim=[mount.right,mount.up,mount.front];
    shell.vertices.forEach(({point,normal,uv,color,paint},i)=>{
      const k=(n+i)*stride,p=mountPoint(mount,...point);
      const norm=unit([0,1,2].map(axis=>normal.reduce((s,v,d)=>s+v*rim[d][axis],0)));
      for(let a=0;a<3;a++){view.setFloat32(k+4*a,p[a],true);view.setInt8(k+12+a,Math.round(norm[a]*127));}
      view.setFloat32(k+16,uv[0],true);view.setFloat32(k+20,uv[1],true);
      vertices[k+24]=mount.joint;vertices[k+28]=255;vertices[k+32]=paint?layer:255;
      vertices[k+33]=6;vertices.set([...color,255],k+36);
    });
    const indices=new Uint16Array(previous.length+shell.indices.length);
    let used=0;
    for(let i=0;i<previous.length;i+=3)if(!joint||vb[previous[i]*stride+33]!==6){
      indices[used++]=previous[i];indices[used++]=previous[i+1];indices[used++]=previous[i+2];
    }
    for(const i of shell.indices)indices[used++]=n+i;
    return {vertices,indices:indices.subarray(0,used),extra:shell.vertices.length};
  }

  const clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
  function vector(m,v){return [0,4,8].map(i=>m[i]*v[0]+m[i+1]*v[1]+m[i+2]*v[2]);}
  function point(m,v){return add(vector(m,v),[m[3],m[7],m[11]]);}
  function column(m,i){return [m[i],m[4+i],m[8+i]];}
  function putColumn(m,i,v){for(let j=0;j<3;j++)m[j*4+i]=v[j];}
  function inverse(m){
    const a=column(m,0),b=column(m,1),c=column(m,2), determinant=dot(a,cross(b,c));
    if(Math.abs(determinant)<1e-6)return null;
    const t=column(m,3);
    return [cross(b,c),cross(c,a),cross(a,b)].flatMap(r=>{
      const row=scale(r,1/determinant);return [...row,-dot(row,t)];
    });
  }
  function compose(a,b){
    const m=new Float32Array(12);
    for(let i=0;i<3;i++)putColumn(m,i,vector(a,column(b,i)));
    putColumn(m,3,point(a,column(b,3)));return m;
  }
  // Quaternions keep the handset rigid through the near half-turn from a relaxed wrist.
  function rotation(m){
    const x=unit(column(m,0)),z=unit(cross(x,column(m,1))),y=cross(z,x);
    const diag=[x[0],y[1],z[2]],trace=diag[0]+diag[1]+diag[2],r=[x,y,z];
    if(trace>0){
      const s=Math.sqrt(1+trace)*2;
      return [(y[2]-z[1])/s,(z[0]-x[2])/s,(x[1]-y[0])/s,s*.25];
    }
    const i=diag.indexOf(Math.max(...diag)),j=(i+1)%3,k=(i+2)%3;
    const s=Math.sqrt(1+diag[i]-diag[j]-diag[k])*2,q=[0,0,0,0];
    q[i]=s*.25;q[j]=(r[j][i]+r[i][j])/s;q[k]=(r[k][i]+r[i][k])/s;q[3]=(r[j][k]-r[k][j])/s;
    return q;
  }
  function rotate(q,v){
    const u=q.slice(0,3),t=scale(cross(u,v),2);
    return add(v,add(scale(t,q[3]),cross(u,t)));
  }
  function wristBlend(base,target,w){
    if(w>=1)return target;
    const a=rotation(base),b=rotation(target);
    const q=unit(mix(a,dot(a,b)<0?scale(b,-1):b,w));
    const out=new Float32Array(12);
    const invA=[-a[0],-a[1],-a[2],a[3]],invB=[-b[0],-b[1],-b[2],b[3]];
    for(let j=0;j<3;j++){
      const stretch=mix(rotate(invA,column(base,j)),rotate(invB,column(target,j)),w);
      putColumn(out,j,rotate(q,stretch));
    }
    return out;
  }

  let reference;
  const arm=[10,11,12], rest=[
    [-.191,1.453,-.010],[-.275,1.209,-.022],[-.317,.980,.022]
  ];
  function overlay(rows,clip,clock,w,sample,pointBone){
    if(!(w>0)||!clip)return;
    if(!reference||reference.length!==rows.length)reference=new Float32Array(rows.length);
    sample(reference,clip,clock);
    const bone=(r,j)=>r.subarray(j*12,j*12+12);
    const inverseHead=inverse(bone(reference,4));
    if(!inverseHead)return;
    const follow=compose(bone(rows,4),inverseHead);
    const original=arm.map(j=>bone(rows,j)),target=arm.map(j=>compose(follow,bone(reference,j)));
    const [shoulder,elbow,wrist]=original.map((m,i)=>point(m,rest[i]));
    const targetElbow=point(target[1],rest[1]),targetWrist=point(target[2],rest[2]);
    const arc=Math.sin(Math.PI*w);
    const desired=add(mix(wrist,targetWrist,w),[-.065*arc,0,.11*arc]);
    const toward=sub(desired,shoulder),axis=unit(toward);
    const upper=sub(elbow,shoulder),lower=sub(wrist,elbow);
    const l1=Math.hypot(...upper),l2=Math.hypot(...lower);
    if(l1<.001||l2<.001)return;
    const d=clamp(Math.hypot(...toward),Math.abs(l1-l2)+.0001,l1+l2-.0001);
    const along=(d*d+l1*l1-l2*l2)/(2*d),height=Math.sqrt(Math.max(0,l1*l1-along*along));
    let hint=sub(add(mix(elbow,targetElbow,w),[-.09*arc,0,-.035*arc]),shoulder);
    hint=sub(hint,scale(axis,dot(hint,axis)));
    if(Math.hypot(...hint)<.0001)hint=cross(axis,Math.abs(axis[2])<.9?[0,0,1]:[0,1,0]);
    const e=add(shoulder,add(scale(axis,along),scale(unit(hint),height))),h=add(shoulder,scale(axis,d));
    pointBone(rows,10,shoulder,shoulder,upper,sub(e,shoulder));
    pointBone(rows,11,elbow,e,lower,sub(h,e));
    const wristFrame=wristBlend(original[2],target[2],w);
    putColumn(wristFrame,3,sub(h,vector(wristFrame,rest[2])));
    rows.set(wristFrame,12*12);
  }
  return Object.freeze({attach,texture,overlay,polvoMount});
})();

