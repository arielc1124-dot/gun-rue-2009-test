// Tree silhouettes and overhead footprints share the placements in the city and district meshes.
const GRTrees = (() => {
  const atlasPath='tex/tree-crowns-soft.png';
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
    const wings=lod?2:3;
    for(let j=0;j<wings;j++){
      const a=j*Math.PI/wings,dx=radius*Math.cos(a),dz=radius*Math.sin(a);
      quad([[-dx,bottom,-dz],[dx,bottom,dz],[dx,top,dz],[-dx,top,-dz]],region);
    }
    const y=bottom+(top-bottom)*.54;
    quad([[-radius,y,-radius],[radius,y,-radius],[radius,y,radius],[-radius,y,radius]],3);
    return {v:new Float32Array(v),ix:new Uint16Array(ix)};
  }
  function hash(x,z){const h=Math.sin(x*.472+z*.591)*4678.17;return h-Math.floor(h);}
  function fixed(tile){
    const key=tile.meta.key.join(','),source=groups(key);if(!source)return;
    const pack=window.GRHallFactories,ox0=tile.origin[0],oz0=tile.origin[1];
    const g=pack?pack.filterRows(source,6,(x,z)=>!pack.replaced(ox0+x*.1,oz0+z*.1)&&!GRMedicalClear.replaced(ox0+x*.1,oz0+z*.1,2.2)&&!GRRooseveltRetirement.replaced(ox0+x*.1,oz0+z*.1,2.2)&&!GRRooseveltRoads.reserved(ox0+x*.1,oz0+z*.1,1)):source;
    const [ox,oz]=tile.origin,rows=new Float32Array(g.length*2);
    for(let i=0;i<g.length;i+=6) {
      const x=ox+g[i]*.1,z=oz+g[i+2]*.1,seed=hash(x,z);
      rows.set([x,g[i+1]*.1,z,seed*6.283,g[i+3]*.1,g[i+5]*.1,g[i+4]*.1,8*Math.floor(seed*24000),0,0,0,0],i*2);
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
        const ctx=canvas.getContext('2d');ctx.translate(32,32);ctx.rotate((i%4)*Math.PI/2);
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
