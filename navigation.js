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
