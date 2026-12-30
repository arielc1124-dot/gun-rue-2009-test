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
    const key=models[h.id];
    if(!key)throw Error('Missing baked model '+h.id);
    return demand(key).data?.get(h.id);
  }
  function dynamic(pack,h,upload){
    const g=geometry(h);if(!g||uploads>=2)return null;
    uploads++;return upload(pack,h,g);
  }
  function register(pack,h){if(!models[h.id])return false;fixed.push({pack,h,draw:null});return true;}
  function fixedDraw(upload,release){
    const list=[];
    for(const item of fixed){
      const {h,pack}=item,d=Math.hypot(h.x-focusX,h.z-focusZ),range=h.drawRange??850;
      if(d>range+165){if(item.draw){if(h.panes)GRPropEffects.releaseGlass(item.draw.mesh);if(typeof GRPackPoles!=='undefined')GRPackPoles.release(item.draw.mesh);release(item.draw.mesh);item.draw=null;}continue;}
      if(!item.draw&&d<range+76)item.draw=dynamic(pack,h,upload);
      if(item.draw)list.push(item.draw);
    }
    return list;
  }
  async function warm(x,z,upload){
    begin(x,z);
    const local=fixed.filter(({h})=>Math.hypot(h.x-x,h.z-z)<(h.drawRange??850)+76);
    await Promise.all(local.map(({h})=>demand(models[h.id]).promise));
    for(const it of local){const g=geometry(it.h);if(g)it.draw=upload(it.pack,it.h,g);}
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
    const cells=W*H,planes=new Float32Array(buf,o,cells*4),d=new Float32Array(cells*4);
    for(let c=0,k=0;c<cells;c++,k+=4){d[k]=planes[c];d[k+1]=planes[cells+c];d[k+2]=planes[2*cells+c];d[k+3]=planes[3*cells+c];}
    return {W,H,x0,z0,d};
  }
  async function surface(file){
    return binary('world/city/'+file.replace(/\.txt$/,'.bin.gz'));
  }
  return {init,surface,grid,heights,begin,dynamic,register,fixedDraw,warm};
})();
