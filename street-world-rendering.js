
;/* @street-part gang-models.js */
/* Compact in-world models for fictional neighborhood crews; no territory or combat rules. */
(() => {
  'use strict';
  let outfits=[], centres=[];
  const toBytes = s => Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  function toText(bytes) {
    let s=''; for(let i=0;i<bytes.length;i+=4096)s+=String.fromCharCode(...bytes.subarray(i,i+4096));
    return btoa(s);
  }
  function install(data, config) {
    if(config?.schema!==1 || config.outfits?.length!==8 || config.centres?.length!==4 || data.stride!==40) return false;
    const records=[], layers=[];
    for(const r of config.outfits){
      const src=data.outfits[r.base], old=data.layers.indexOf(r.inherit), layer=data.layers.length+records.length;
      if(!src || old<0 || layer>=254 || !data.clips[src.anim]?.Walk || !data.clips[src.anim]?.Idle) return false;
      const bytes=toBytes(src.verts), v=new DataView(bytes.buffer), [shirt,depth,pants,bulk]=r.body;
      const young=src.family==='young_man', topY=young?1.59:1.42, hip=young?1.02:.88, end=r.stride;
      for(let off=0;off<bytes.length;off+=end){
        const tex=v.getUint8(off+32), part=v.getUint8(off+33);
        if(tex===old)v.setUint8(off+32,layer);
        if(part!==0||tex===254)continue; // keep rig attachments and five shared skin tones unchanged
        const x=v.getFloat32(off,true),y=v.getFloat32(off+4,true),z=v.getFloat32(off+8,true);
        if(y>=hip&&y<topY){
          const envelope=Math.sin(Math.PI*Math.min(1,(y-hip)/(topY-hip)));
          const armScale=1-.62*Math.min(1,Math.max(0,(Math.abs(x)-.29)/.3));
          v.setFloat32(off,x*(1+shirt*envelope*armScale),true);
          v.setFloat32(off+8,z*(1+depth*envelope),true);
        }else if(y>.11&&y<hip){
          const envelope=Math.max(0,Math.sin(Math.PI*(y-.11)/(hip-.11))), anchor=(x<0?-1:1)*(young?.125:.108);
          v.setFloat32(off,x+(x-anchor)*pants*envelope,true);
          v.setFloat32(off+8,z*(1+bulk*envelope),true);
        }
      }
      records.push({...src,name:r.name,verts:toText(bytes),gang:r.crew,fit:r.label,mask:r.mask,toneOffset:r.toneOffset});
      layers.push(r.name);
    }
    const n=data.outfits.length;
    outfits=records.map((r,index)=>({outfit:n+index,mask:r.mask,toneOffset:r.toneOffset,crew:r.gang}));
    centres=config.centres;data.outfits.push(...records);data.layers.push(...layers);
    return true;
  }
  function choose(x,z,R) {
    let crew=-1, score=Infinity;
    centres.forEach(([cx,cz,r],i)=>{const d=Math.hypot(x-cx,z-cz)/r;if(d<1&&d<score){crew=i;score=d;}});
    if(crew<0||R()>.28) return null;
    return outfits[crew*2+(R()<.5?0:1)]||null;
  }
  window.GR2009Gang=Object.freeze({install,choose});
})();


;/* @street-part prop-effects.js */
// Fixtures use the same city transforms in both renderers. The simulation owns damage and age.
const GRPropEffects = (() => {
  const variants=['hydrant','mailbox','plamp','blamp','hwlight'];
  // Timber poles remain part of the fixture registry. GRWorld rejects their break requests.
  const heights={hydrant:.86,mailbox:1.33,plamp:4.26,blamp:5.16,hwlight:11.38,upole:10.5,packpole:10,packwood:12,fence_chain:1.28,fence_priv:1.89,fence_picket:1.06};
  // v16.66: more of the roadside breaks. Signs, meters and bollards fold over at the base (kind sign); bins, newspaper
  // boxes, benches, bike racks and signal cabinets tip over and spill (kind bin). Utility poles stay standing.
  const signs={ssign:2.4,rsign:2.2,meter:1.3,bollard:.9};
  const bins={tcan:[.33,.33,.95,[.20,.30,.24]],pcan:[.33,.33,.95,[.22,.26,.22]],news:[.22,.4,1.1,[.16,.28,.52]],news2:[.22,.5,1.1,[.62,.16,.12]],
    bench:[.3,1.0,.85,[.48,.37,.26]],bikerack:[.32,.5,.9,[.36,.38,.36]],cabinet:[.4,.55,1.3,[.52,.54,.52]]};
  for(const k in signs)heights[k]=signs[k];
  for(const k in bins)heights[k]=bins[k][2];
  const panes=new Map(),fixtures=new Map(),contexts=new WeakMap();
  let loaded=false,glassRevision=-1,action=null;
  const state=()=>typeof GRWorld==='undefined'?null:GRWorld.props;
  const tileKey=(x,z)=>Math.floor(x/40)+','+Math.floor(z/40);
  // v16.97: the block fill's fences are the kit's own kinds (scripts/block_fill_build.py; `bf_` copies, mapped back to
  // the pieces they copied here, from v16.92 to v16.96). A broken fence's id and variant were the kit's then too.
  const kindFor=variant=>variant?.startsWith('fence_')?'fence':variant==='hydrant'||variant==='mailbox'?variant:variant in signs?'sign':variant in bins?'bin':variant in heights?'lamp':null;
  const idFor=(kind,x,z)=>kind+':'+Math.round(x*10)+':'+Math.round(z*10);
  function hoodRecord(c){
    if(!c?.fxVariant)return null;
    const v=c.fxVariant,i=c.fxIndex,b=i*12,I=c.tile.hood.I,kind=kindFor(v);
    return {id:idFor(v,I[b],I[b+2]),kind,variant:v,x:c.x,z:c.z,y:c.y,base:c.y,h:c.h||0,
      top:heights[v]*Math.abs(I[b+6]),hl:c.hl||c.r||.22,hw:c.hw||c.r||.22,tile:c.tile.meta.key.join(','),instance:i};
  }
  function fenceRecord(p){
    const v={chain:'fence_chain',picket:'fence_picket',privacy:'fence_priv'}[p.fence];
    return {id:idFor(v,p.sx,p.sz),kind:'fence',variant:v,x:p.x,z:p.z,y:0,base:0,h:p.h,hl:p.hl,hw:p.hw,top:p.top};
  }
  function fenceHidden(p){return state()?.broken(p.fxId||(p.fxId=fenceRecord(p).id));}
  function syncTile(t){
    const f=state(),h=t?.hood;
    if(!h||!f||h.fxRevision===f.revision)return;
    h.fxRevision=f.revision;h.fxHidden=null;h.fxOrder=null;
    const key=t.meta.key.join(',');
    f.eachBroken(p=>{
      if(p.tile===key&&Number.isInteger(p.instance))(h.fxHidden||(h.fxHidden=new Set())).add(p.instance);
    });
    if(h.fxHidden)h.fxOrder=[...h.fxHidden].sort((a,b)=>a-b);
  }
  function pushVisible(push,name,h,start,count){
    const hidden=h.fxOrder,end=start+count;
    if(!hidden||hidden[0]>=end||hidden[hidden.length-1]<start){push(name,h.I,start,count);return;}
    let first=start;
    for(const i of hidden){
      if(i<start)continue;
      if(i>=end)break;
      if(i>first)push(name,h.I,first,i-first);
      first=i+1;
    }
    if(first<end)push(name,h.I,first,end-first);
  }
  function hidden(c){
    if(c?.packPole)return !!state()?.broken(c.packPole.id);          // v16.92: a street pack's pole, once down
    if(!c?.fxVariant)return false;
    syncTile(c.tile);return !!c.tile.hood.fxHidden?.has(c.fxIndex);
  }
  function rememberCell(p){
    const k=tileKey(p.x,p.z);
    if(!fixtures.has(k))fixtures.set(k,[]);
    fixtures.get(k).push(p);
  }
  function nearFixtures(x,z,rx,rz,callback){
    for(let i=Math.floor((x-rx)/40);i<=Math.floor((x+rx)/40);i++)
      for(let j=Math.floor((z-rz)/40);j<=Math.floor((z+rz)/40);j++)
        for(const p of fixtures.get(i+','+j)||[])if(Math.abs(p.x-x)<=rx&&Math.abs(p.z-z)<=rz)callback(p);
  }
  async function loadOverhead(east){
    if(east)for(const store of east.stores)registerGlass(store,null,null);
    const response=await fetch('breakable-fixtures.bin');if(!response.ok)throw Error('Street furniture data is unavailable');
    const data=new DataView(await response.arrayBuffer());
    for(let i=0;i+14<=data.byteLength;i+=14){
      const variant=variants[data.getUint8(i)],kind=kindFor(variant);
      const x=data.getInt32(i+2,true)/20,z=data.getInt32(i+6,true)/20,y=data.getInt16(i+10,true)/50;
      if(GRRooseveltRoads.reserved(x,z,.5)||window.GRRooseveltRetirement.replaced(x,z,.5)||window.GRArenaRetire.replaced(x,z,.5)||window.GRMedicalClear.replaced(x,z,.5)||window.GRHallFactories?.clearHood(variant,x,z)||window.GRDowntownDetail?.replaced(x,z,.5)) continue;
      rememberCell({id:idFor(variant,x,z),kind,variant,x,y,base:y,z,h:data.getUint8(i+1)*Math.PI/128,
        top:heights[variant]*data.getUint16(i+12,true)/500,hl:kind==='mailbox'?.34:.23,hw:kind==='mailbox'?.31:.23});
    }
    loaded=true;
  }
  // Capture individual lower-floor facade quads and their index-buffer ranges.
  function describeGlass(store,g){
    const definitions=[];
    if(!store?.id?.startsWith('eastown-')||store.art==='street')return definitions;
    const {pos,idx,mat}=g;
    for(let k=0;k+5<idx.length;k+=3){
      const a=idx[k],b=idx[k+1],c=idx[k+2],d=idx[k+5];
      if(mat[a]!==34||idx[k+3]!==a||idx[k+4]!==c||d!==a+3||c!==a+2)continue;
      const x=i=>pos[i*3],y=i=>pos[i*3+1],z=i=>pos[i*3+2];
      const w=Math.hypot(x(b)-x(a),z(b)-z(a)),high=y(d)-y(a),sill=y(a)-store.y;
      if(w<.55||w>4.3||high<.7||high>4.5||sill<.1||sill>1.15||Math.abs(y(b)-y(a))>.01)continue;
      const cx=(x(a)+x(b))*.5,cz=(z(a)+z(b))*.5,h=Math.atan2(x(b)-x(a),z(a)-z(b));
      const p={id:'pane:'+store.id+':'+k,kind:'glass',variant:'shop',x:cx,y:store.y,base:store.y,z:cz,
        h,hl:w*.5,hw:.09,sill,top:sill+high};
      definitions.push({p,offset:k,indices:Array.from(idx.slice(k,k+6))});
      k+=3;
    }
    return definitions;
  }
  function registerGlass(store,g,mesh){
    const definitions=store?.panes||(g?describeGlass(store,g):[]);
    for(const {p,offset,indices} of definitions){
      let row=panes.get(p.id);
      if(!row){row={p,offset,indices:new Uint32Array(indices),mesh:null,missing:false};panes.set(p.id,row);}
      if(mesh&&mesh!==row.mesh){
        row.mesh=mesh;row.missing=false;
        if(typeof GRShopWindows!=='undefined')GRShopWindows.register(store,row.p);
      }
    }
    glassRevision=-1;
  }
  function releaseGlass(mesh){
    for(const row of panes.values())if(row.mesh===mesh){row.mesh=null;row.missing=false;}
  }
  function syncGlass(gl){
    const f=state();if(!f||f.revision===glassRevision)return;
    glassRevision=f.revision;
    for(const q of panes.values()){
      const missing=f.broken(q.p.id);
      if(!q.mesh||!!missing===q.missing)continue;
      q.missing=!!missing;
      gl.bindVertexArray(q.mesh.vao);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,q.mesh.bufs[2]);
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,q.offset*4,missing?new Uint32Array(6):q.indices);
    }
    gl.bindVertexArray(null);
  }
  function nearPane(x,z,y,range){
    const f=state();let best=null,min=range;
    for(const {p} of panes.values()){
      const dx=x-p.x,dz=z-p.z;
      if(Math.abs(dx)>range+p.hl||Math.abs(dz)>range+p.hl||y!=null&&Math.abs(y-p.y)>2.3||f?.broken(p.id))continue;
      const sn=Math.sin(p.h),cs=Math.cos(p.h), along=dx*sn-dz*cs,front=dx*cs+dz*sn;
      if(front<-.23)continue;
      const d=Math.hypot(Math.max(0,Math.abs(along)-p.hl),front);
      if(d<min){min=d;best=p;}
    }
    return best;
  }
  function furnitureHit(x,z,pad=0){
    let hit=null;const f=state();
    nearFixtures(x,z,1+pad,1+pad,p=>{if(!hit&&Math.hypot(p.x-x,p.z-z)<p.hw+pad&&!f?.broken(p.id))hit=p;});
    return hit;
  }
  function impact(c,x,z,y,speed,heading){
    const f=state();if(!f)return false;
    let p=record(c)||(c?.id&&Object.hasOwn(GRContent.props,c.kind)?c:null);
    if(!p)p=nearPane(x,z,y,.85);
    if(!p||Math.abs(speed)<GRContent.props[p.kind].speed||f.broken(p.id))return false;
    return f.break(p,speed<0?heading+Math.PI:heading);
  }
  // v16.92: a fence gives way to a car. Struck at its break speed or faster (GRContent.props.fence.speed), the piece
  // goes down and the car keeps most of its speed through it, as a parked car takes part of a blow (the drive's push
  // hook, street/vehicle_state_page.js); slower, it holds like a wall, as before. Returns what the car keeps going into
  // it and its change of speed (scripts/vehicle_handling_page.js), or null.
  // v16.92: poles too. A lamp post, a sign post struck at its break speed or faster goes down and the car
  // keeps 70% of its speed into it; it takes damage with the speed, up to a fifth of its 1000 at 45 m/s (100 mph), part
  // of it through the drive's own crash rule for the speed it lost (harm is the rest, for the page to apply).
  const GIVE_KEEP={fence:.8,lamp:.7,sign:.94,mailbox:.9,bin:.88,hydrant:.74};
  const crashPart=s=>s<4?0:Math.min(270,Math.pow(s-3.6,1.36)*2.4)*.55;
  function record(c){return c?.fxVariant?hoodRecord(c):c?.packPole?c.packPole:c?.fence&&Number.isFinite(c.sx)?fenceRecord(c):null;}
  function giveWay(hit,info,heading){
    const c=hit?.object,f=state();if(!f||!c||typeof c!=='object')return null;
    const p=record(c);
    if(!p||!(p.kind in GIVE_KEEP)||f.broken(p.id))return null;
    const v=-(info?.incoming||0);if(!(v>=(GRContent.props[p.kind]?.speed??Infinity)))return null;
    if(!f.break(p,heading))return null;
    const keep=GIVE_KEEP[p.kind],dv=v*(1-keep);
    const weight=({sign:12,mailbox:22,bin:29,fence:0})[p.kind]??200;
    const harm=Math.max(0,weight*Math.min(1,v/45)**1.4-crashPart(dv));
    return {keep:v*keep,dv,harm,kind:p.kind,id:p.id};
  }
  function glassAction(mount,getActor){
    const button=document.createElement('button');button.type='button';button.textContent='Break glass';button.title='Break nearby shop glass (B)';button.hidden=true;
    mount.append(button);
    action={button,getActor,current:null};
    function hit(){
      const a=getActor();if(!a||!state())return;
      const p=nearPane(a.x,a.z,a.y,2.05);if(!p)return;
      state().break(p,a.h);updateGlassAction();
    }
    button.onclick=hit;
    addEventListener('keydown',e=>{
      if(e.code==='KeyB'&&!e.repeat&&!button.hidden&&!e.target.closest?.('dialog,input,select,textarea')){
        e.preventDefault();hit();
      }
    });
  }
  function updateGlassAction(){
    if(!action)return;
    const a=action.getActor(),p=a&&nearPane(a.x,a.z,a.y,2.05);
    if((p?.id||null)===action.current)return;
    action.current=p?.id||null;action.button.hidden=!p;
  }
  function intact2D(ctx,cx,cz,rx,rz){
    const f=state();
    nearFixtures(cx,cz,rx,rz,p=>{
      if(f?.broken(p.id))return;
      ctx.save();ctx.translate(p.x,p.z);ctx.rotate(p.h);
      ctx.fillStyle='#292d32';ctx.fillRect(-.25,.08,.61,.38);
      if(p.kind==='hydrant'){
        ctx.fillStyle='#963d28';ctx.fillRect(-.35,-.13,.7,.26);
        ctx.fillStyle='#ca6b43';ctx.beginPath();ctx.arc(0,0,.23,0,Math.PI*2);ctx.fill();
      }else if(p.kind==='mailbox'){
        ctx.fillStyle='#3f5264';ctx.fillRect(-.32,-.28,.64,.56);
        ctx.fillStyle='#91a1a7';ctx.fillRect(-.28,-.24,.52,.09);
      }else{
        ctx.fillStyle='#7a7c76';ctx.fillRect(-.15,-.15,.3,.35);
        ctx.fillStyle='#c1b696';ctx.beginPath();ctx.ellipse(0,-.09,.32,.25,0,0,Math.PI*2);ctx.fill();
      }
      ctx.restore();
    });
  }
  // Triangle geometry is batched into one small stream, with a hard per-frame budget.
  const limit=64000*6;
  const geometry=new Float32Array(limit);let cursor=0;
  function triangle(a,b,c,color,shade=1){
    if(cursor+18>limit)return;
    for(const v of [a,b,c]){
      geometry[cursor++]=v[0];geometry[cursor++]=v[1];geometry[cursor++]=v[2];
      geometry[cursor++]=color[0]*shade;geometry[cursor++]=color[1]*shade;geometry[cursor++]=color[2]*shade;
    }
  }
  function prism(a,b,r,s,color,sides=6){
    const d=b.map((n,i)=>n-a[i]),len=Math.hypot(...d);if(len<.001)return;
    for(let i=0;i<3;i++)d[i]/=len;
    const planar=Math.hypot(d[0],d[2]);
    const u=planar>.001?[d[2]/planar,0,-d[0]/planar]:[1,0,0];
    const v=[d[1]*u[2],d[2]*u[0]-d[0]*u[2],-d[1]*u[0]];
    let p0,q0;
    for(let i=0;i<=sides;i++){
      const angle=(i%sides)*2*Math.PI/sides,c=Math.cos(angle),sn=Math.sin(angle);
      const off=u.map((n,j)=>n*c+v[j]*sn);
      const p=a.map((n,j)=>n+r*off[j]),q=b.map((n,j)=>n+s*off[j]);
      if(i){const brightness=.79+.21*Math.cos(angle-.7);
        triangle(p0,q0,p,color,brightness);triangle(q0,q,p,color,brightness);
        triangle(b,q,q0,color,1.08);
      }
      p0=p;q0=q;
    }
  }
  const steel=[.36,.38,.36],rust=[.62,.24,.14],navy=[.24,.32,.40],wood=[.48,.37,.26];
  function fragments(p,age,dir,count,color){
    for(let i=0;i<count;i++){
      const theta=dir+(i*2.071+1.1),r=.28+.10*(i%6),reach=.25+.12*(i%7);
      const t=Math.min(1,age/(.36+.09*(i%5)));
      const x=p.x+Math.sin(theta)*reach*(1+t),z=p.z+Math.cos(theta)*reach*(1+t);
      const y=p.y+.025+(1-t)*(p.kind==='glass'?p.sill+.45:.39)+t*(1-t)*2;
      triangle([x-r*.4,y,z-r*.25],[x+r*.72,y+.026,z],[x+r*.19,y+.03+(1-t)*r,z+r*.61],color,.8+.13*(i%3));
    }
  }
  function damaged(p,age,dir){
    const sn=Math.sin(dir),cs=-Math.cos(dir),loc=(forward,y,side=0)=>[p.x+sn*forward-cs*side,p.y+y,p.z+cs*forward+sn*side];
    const animation=Math.min(1,Math.max(0,age*2.3));
    if(p.kind==='hydrant'){
      prism(loc(0,.01),loc(0,.12),.23,.18,steel,8);
      const forward=.27+.48*animation, height=.18+.32*(1-animation);
      prism(loc(forward,height),loc(forward+.48,height+.09),.15,.17,rust);
      prism(loc(forward+.45,height+.08),loc(forward+.60,height+.10),.19,.11,rust);
      prism(loc(forward+.22,height,.15),loc(forward+.22,height+.03,-.21),.085,.09,steel);
      if(age<24){
        const force=Math.min(1,age*4,Math.max(0,(24-age)/3));
        const colors=[[.55,.81,.89],[.72,.90,.94],[.85,.95,.98]];
        for(let j=0;j<7;j++){
          const theta=j*2.4+.12*Math.sin(age+j),dx=Math.cos(theta),dz=Math.sin(theta),r=.19+.07*(j%3);
          let prev=[p.x+.035*dx,p.y+.14,p.z+.035*dz];
          for(let i=1;i<=4;i++){
            const t=i/5,rad=r*(t*2.4)**2+.035;
            const next=[p.x+dx*rad,p.y+.14+Math.sin(t*Math.PI)*force*(2.4+.12*(j%4)),p.z+dz*rad];
            prism(prev,next,.032*(1-t*.6),.03*(1-t*.65),colors[j%3],3);prev=next;
          }
        }
        for(let i=0;i<23;i++){
          const t=(age*(.76+(i%3)*.09)+i*.3819)%1,theta=i*2.4;
          const r=.03+t*t*(1.2+.17*(i%5)),y=.13+3.9*force*Math.sin(Math.PI*t)*(.64+(i%6)*.045);
          const x=p.x+r*Math.cos(theta),z=p.z+r*Math.sin(theta);
          triangle([x-.032,p.y+y,z],[x+.036,p.y+y-.065,z+.013],[x,p.y+y+.07,z+.025],colors[i%3]);
        }
      }
    }else if(p.kind==='lamp'){
      const size=Math.max(2,Math.min(12,p.top)),t=animation**1.6,ang=.08+t*1.04;
      const bend=loc(.09,size*.17),middle=loc(Math.sin(ang)*size*.32,size*.17+Math.cos(ang)*size*.32);
      const tip=loc(Math.sin(ang)*size*.32+Math.sin(ang+.25*t)*size*.51,middle[1]-p.y+Math.cos(ang+.25*t)*size*.51);
      const timber=p.variant==='upole'||p.variant==='packwood',c=timber?wood:steel,w=timber?1.7:1;      // v16.92: a utility pole falls as wood
      prism(loc(0,0),loc(.035,.24),.19*w,.15*w,c);
      prism(loc(.035,.24),bend,.09*w,.078*w,c);
      prism(bend,middle,.078*w,.068*w,c);prism(middle,tip,.068*w,.045*w,c);
      if(!timber)prism(tip,[tip[0]+sn*.35,tip[1]-.075,tip[2]+cs*.35],.18,.12,[.38,.40,.36]);
      fragments(p,age,dir,5,c);
    }else if(p.kind==='mailbox'){
      const a=animation*Math.PI*.49,u=Math.sin(a),v=Math.cos(a);
      const pt=(height,side,front)=>loc(.1+u*height+v*front,.16+v*height-u*front,side);
      prism(loc(0,.01),loc(0,.16),.09,.065,steel);
      for(const side of [-.2,.2])prism(pt(0,side,0),pt(.55,side,0),.047,.047,steel,4);
      const front=[pt(.55,-.31,.25),pt(.55,.31,.25),pt(1.12,.31,.25),pt(1.12,-.31,.25)];
      const back=[pt(.55,-.31,-.24),pt(.55,.31,-.24),pt(1.12,.31,-.24),pt(1.12,-.31,-.24)];
      for(let i=0;i<4;i++){const k=(i+1)%4;triangle(front[i],back[i],back[k],navy,.8);triangle(front[i],back[k],front[k],navy,.8);}
      triangle(...front.slice(0,3),navy);triangle(front[0],front[2],front[3],navy);
      triangle(...back.slice(0,3),navy);triangle(back[0],back[2],back[3],navy);
      fragments(p,age,dir,4,[.74,.70,.61]);
    }else if(p.kind==='sign'){
      const a=animation*Math.PI*.47,u=Math.sin(a),v=Math.cos(a),H=Math.max(.8,Math.min(3.9,p.top||2));
      const pt=(h,side=0)=>loc(.08+u*h,.06+v*h,side);
      prism(loc(0,0),loc(.03,.12),.06,.045,steel);
      prism(pt(.12),pt(H),.04,.034,steel);
      const plate=(h0,h1,w,color)=>{const q=[pt(h0,-w),pt(h0,w),pt(h1,w),pt(h1,-w)];
        triangle(q[0],q[1],q[2],color);triangle(q[0],q[2],q[3],color);triangle(q[2],q[1],q[0],color,.7);triangle(q[3],q[2],q[0],color,.7);};
      if(p.variant==='stop'){
        const octagon=(r,offset,col)=>{
          const at=i=>{const t=(i+.5)*Math.PI/4;return pt(H-.39+r*Math.cos(t)+offset,r*Math.sin(t));};
          for(let i=0;i<8;i++){
            const d=.052+offset;
            const lift=q=>[q[0]-sn*v*d,q[1]+u*d,q[2]-cs*v*d];
            const c=lift(pt(H-.39)),b=lift(at(i)),e=lift(at(i+1));
            triangle(c,b,e,col);triangle(e,b,c,col);
          }
        };
        octagon(.39,0,[.92,.90,.84]);octagon(.35,.006,[.75,.05,.04]);
      }else if(p.variant==='blade'||p.variant==='ssign'){
        plate(H-.51,H-.29,.71,[.035,.30,.18]);plate(H-.22,H,.57,[.035,.32,.20]);
      }
      else if(p.variant==='rsign')plate(H-.7,H,.24,[.86,.86,.82]);
      else if(p.variant==='meter')prism(pt(H-.28),pt(H),.09,.08,[.30,.32,.34]);
      fragments(p,age,dir,3,steel);
    }else if(p.kind==='bin'){
      const [hd,hw,H,color]=bins[p.variant]||bins.tcan,a=animation*Math.PI*.49,u=Math.sin(a),v=Math.cos(a);
      const pt=(height,side,front)=>loc(.1+u*height+v*front,.05+v*height-u*front,side);
      const lo=[pt(0,-hw,hd),pt(0,hw,hd),pt(0,hw,-hd),pt(0,-hw,-hd)],hi=[pt(H,-hw,hd),pt(H,hw,hd),pt(H,hw,-hd),pt(H,-hw,-hd)];
      for(let i=0;i<4;i++){const k=(i+1)%4,b=.72+.09*i;
        triangle(lo[i],lo[k],hi[k],color,b);triangle(lo[i],hi[k],hi[i],color,b);triangle(hi[k],lo[k],lo[i],color,b*.8);triangle(hi[i],hi[k],lo[i],color,b*.8);}
      triangle(hi[0],hi[1],hi[2],color,1.05);triangle(hi[0],hi[2],hi[3],color,1.05);triangle(hi[2],hi[1],hi[0],color,.6);triangle(hi[3],hi[2],hi[0],color,.6);
      fragments(p,age,dir,p.variant==='tcan'||p.variant==='pcan'?9:p.variant.startsWith('news')?7:3,p.variant==='bench'?wood:[.80,.78,.70]);
    }else if(p.kind==='fence'){
      const along=[Math.sin(p.h),-Math.cos(p.h)],n=[-along[1],along[0]];
      const sign=n[0]*sn+n[1]*cs<0?-1:1,len=Math.min(p.hl,9),top=Math.min(p.top,3.8);
      const t=animation*Math.PI*.477,place=(s,h)=>[p.x+along[0]*s+n[0]*h*sign*Math.sin(t),p.y+.09+h*Math.cos(t),p.z+along[1]*s+n[1]*h*sign*Math.sin(t)];
      const chain=p.variant==='fence_chain',color=chain?steel:wood;
      for(const s of [-len,len])prism(place(s,0),place(s,top),.042,.034,color,4);
      for(const y of [top*.18,top*.89])prism(place(-len,y),place(len,y),.05,.046,color,4);
      if(chain){
        for(let s=-len+.34;s<len-.1;s+=.65){prism(place(s,.13),place(Math.min(len,s+.53),top*.88),.018,.014,steel,3);prism(place(s,top*.88),place(Math.min(len,s+.53),.13),.018,.014,steel,3);}
      }else for(let s=-len+.13;s<len-.1;s+=(p.variant==='fence_priv'?.28:.45)){
        const wid=p.variant==='fence_priv'?.13:.083;const hi=top*(.88+.08*Math.cos(s*9));
        const a=place(s-wid,.1),b=place(s+wid,.1),c=place(s+wid,hi),d=place(s-wid,hi);
        triangle(a,b,c,wood,.88);triangle(a,c,d,wood);triangle(d,c,place(s,hi+.13),wood);
      }
    }else if(p.kind==='glass'){
      const n=[Math.cos(p.h),Math.sin(p.h)],s=[Math.sin(p.h),-Math.cos(p.h)];
      const at=(x,y,z)=>[p.x+s[0]*x+n[0]*z,p.y+y,p.z+s[1]*x+n[1]*z];
      const l=p.hl,b=p.sill,t=p.top,black=[.07,.095,.11],glass=[.42,.59,.62];
      const corners=[at(-l,b,.012),at(l,b,.012),at(l,t,.012),at(-l,t,.012)];
      if(typeof GRShopWindows==='undefined'||!GRShopWindows.has(p.id)){
        triangle(corners[0],corners[1],corners[2],black);triangle(corners[0],corners[2],corners[3],black);
      }
      for(let i=0;i<9;i++){
        const x=-l+i*2*l/9,k=2*l/9,h=.045+.16*((i*7)%5);
        triangle(at(x,t,.014),at(x+k,t,.014),at(x+.64*k,t-h,.014),glass,.83+.1*(i%3));
        if(i%2===0)triangle(at(x,b,.014),at(x+.72*k,b+.08+.05*(i%4),.014),at(x+k,b,.014),glass);
      }
      fragments(p,age,dir,13,[.53,.72,.76]);
    }
  }
  function program(gl){
    const vert='#version 300 es\nuniform highp sampler2D uGrLift; float grLiftAt(vec2 xz){if((abs(xz.x+3730.)<=672.&&(xz.y>=-2120.&&xz.y<=507.))||(abs(xz.x+3940.)<=832.&&(xz.y>=5212.4&&xz.y<=7510.))||((xz.x>=-330.&&xz.x<=2912.)&&abs(xz.y-7270.)<=832.))return 0.; ivec2 n=textureSize(uGrLift,0); if(n.x<2)return 0.; vec2 f=clamp((xz-vec2(-3120.0,-2360.0))*0.025,vec2(0.),vec2(n)-1.001); ivec2 i=ivec2(f); vec2 a=f-vec2(i); float h10=texelFetch(uGrLift,i+ivec2(1,0),0).r,h01=texelFetch(uGrLift,i+ivec2(0,1),0).r; if(a.x+a.y<1.){ float h00=texelFetch(uGrLift,i,0).r; return h00+(h10-h00)*a.x+(h01-h00)*a.y; } float h11=texelFetch(uGrLift,i+ivec2(1,1),0).r; return h11+(h01-h11)*(1.-a.x)+(h10-h11)*(1.-a.y); } vec4 grL(vec4 w){ float h=grLiftAt(w.xz); w.y+=h; return w; } layout(location=0) in vec3 pos;layout(location=1) in vec3 rgb;uniform mat4 vp;uniform float light;out vec3 col;void main(){gl_Position=vp*grL(vec4(pos,1.));col=rgb*light;}';
    const frag='#version 300 es\nprecision mediump float;in vec3 col;out vec4 outColor;void main(){outColor=vec4(col,1.);}';
    const pr=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
      const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(pr,s);gl.deleteShader(s);
    }
    gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));
    const vao=gl.createVertexArray(),vbo=gl.createBuffer();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
    gl.bufferData(gl.ARRAY_BUFFER,geometry.byteLength,gl.DYNAMIC_DRAW);
    for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);}
    const value={pr,vao,vbo,vp:gl.getUniformLocation(pr,'vp'),light:gl.getUniformLocation(pr,'light')};
    contexts.set(gl,value);return value;
  }
  function render3D(gl,vp,eye,night,previousProgram){
    cursor=0;state()?.near(eye[0],eye[2],125,(p,age,dir)=>damaged(p,Math.max(0,age),dir||0));
    if(!cursor)return;
    const dev=contexts.get(gl)||program(gl);
    gl.useProgram(dev.pr);gl.bindVertexArray(dev.vao);gl.bindBuffer(gl.ARRAY_BUFFER,dev.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,geometry,0,cursor);gl.uniformMatrix4fv(dev.vp,false,vp);
    gl.uniform1f(dev.light,1-.55*night);const cull=gl.isEnabled(gl.CULL_FACE);if(cull)gl.disable(gl.CULL_FACE);
    gl.drawArrays(gl.TRIANGLES,0,cursor/6);if(cull)gl.enable(gl.CULL_FACE);
    gl.bindVertexArray(null);gl.useProgram(previousProgram);
  }
  function render2D(ctx,cx,cz,rx,rz){
    intact2D(ctx,cx,cz,rx,rz);
    state()?.near(cx,cz,Math.hypot(rx,rz)+6,(p,age,dir)=>{
      if(Math.abs(p.x-cx)>rx+6||Math.abs(p.z-cz)>rz+6)return;
      cursor=0;damaged(p,Math.max(0,age),dir||0);
      let last=-1;
      for(let i=0;i<cursor;i+=18){
        const v=(Math.round(geometry[i+3]*240)<<16)|(Math.round(geometry[i+4]*240)<<8)|Math.round(geometry[i+5]*240);
        if(last!==v){ctx.fillStyle='#'+v.toString(16).padStart(6,'0');last=v;}
        ctx.beginPath();
        for(let j=0;j<18;j+=6){const x=geometry[i+j],z=geometry[i+j+2]-(geometry[i+j+1]-p.y)*.33;if(!j)ctx.moveTo(x,z);else ctx.lineTo(x,z);}
        ctx.closePath();ctx.fill();
      }
    });
  }
  return {hoodRecord,hidden,syncTile,pushVisible,fenceHidden,impact,giveWay,furnitureHit,nearPane,describeGlass,registerGlass,releaseGlass,syncGlass,
    loadOverhead,render3D,render2D,glassAction,updateGlassAction,get loaded(){return loaded;},isFixture:k=>!!kindFor(k)};
})();


;/* @street-part facade-ao.js */
// Offline-baked facade occlusion. A normalized byte per vertex, uploaded once
// per shared model; ordinary VAOs keep attribute 12 disabled (the neutral zero).
const GRFacadeAO=(()=>{
  let vertices=null,ranges=null,pending=null;
  async function load(){
    if(pending)return pending;
    pending=(async()=>{
      try{
        const reply=await fetch('city3/facade-ao.bin');
        if(!reply.ok)throw Error('HTTP '+reply.status);
        const packed=new Uint8Array(await reply.arrayBuffer());
        const raw=packed[0]===31?new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()):packed;
        if(String.fromCharCode(...raw.subarray(0,4))!=='GAO1')throw Error('Unknown bake format');
        const size=new DataView(raw.buffer,raw.byteOffset).getUint32(4,true);
        ranges=JSON.parse(new TextDecoder().decode(raw.subarray(8,8+size)));
        vertices=raw.subarray(8+size);
      }catch(error){console.warn('Facade ambient occlusion:',error.message);}
    })();return pending;
  }
  // parents: for a mesh that gained vertices after the bake (the terrain fit splits long edges), the
  // two ends of each split edge in the order the new vertices were added; each takes their average.
  function bind(gl,id,count,parents){
    const entry=ranges?.[id];
    if(!entry||entry[1]!==count||entry[0]+count>vertices.length)return null;
    let data=vertices.subarray(entry[0],entry[0]+count);
    if(parents&&parents.length){
      const all=new Uint8Array(count+parents.length/2);all.set(data);
      for(let i=0;i<parents.length;i+=2)all[count+i/2]=(all[parents[i]]+all[parents[i+1]]+1)>>1;
      data=all;
    }
    const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(12);gl.vertexAttribPointer(12,1,gl.UNSIGNED_BYTE,true,0,0);
    return buf;
  }
  return {load,bind};
})();


;/* @street-part contact-shadows.js */
// Soft underbody and foot contacts use the same multi-level terrain as collisions.
// Since v16.27 each planted shoe and each tyre also gets a small dark print of its own (mode 2).
// Instances fit their own local ground plane. Daylight cast shadows remain separate.
const GRContactShadows = (() => {
  const VS = `#version 300 es
uniform highp sampler2D uGrLift; float grLiftAt(vec2 xz){if((abs(xz.x+3730.)<=672.&&(xz.y>=-2120.&&xz.y<=507.))||(abs(xz.x+3940.)<=832.&&(xz.y>=5212.4&&xz.y<=7510.))||((xz.x>=-330.&&xz.x<=2912.)&&abs(xz.y-7270.)<=832.))return 0.; ivec2 n=textureSize(uGrLift,0); if(n.x<2)return 0.; vec2 f=clamp((xz-vec2(-3120.0,-2360.0))*0.025,vec2(0.),vec2(n)-1.001); ivec2 i=ivec2(f); vec2 a=f-vec2(i); float h10=texelFetch(uGrLift,i+ivec2(1,0),0).r,h01=texelFetch(uGrLift,i+ivec2(0,1),0).r; if(a.x+a.y<1.){ float h00=texelFetch(uGrLift,i,0).r; return h00+(h10-h00)*a.x+(h01-h00)*a.y; } float h11=texelFetch(uGrLift,i+ivec2(1,1),0).r; return h11+(h01-h11)*(1.-a.x)+(h10-h11)*(1.-a.y); } vec4 grL(vec4 w){ float h=grLiftAt(w.xz); w.y+=h; return w; }     layout(location=0) in vec4 center;
    layout(location=1) in vec4 shape;
    layout(location=2) in vec4 plane;
    layout(location=3) in vec2 corner;
    uniform mat4 uVP;
    out vec2 local;
    flat out float strength;
    flat out float vehicle;
    void main(){
      local=corner;
      vec2 delta=local.x*shape.x*vec2(shape.w,shape.z)+local.y*shape.y*vec2(shape.z,-shape.w);
      vec3 world=center.xyz+vec3(delta.x,dot(delta,plane.xy)+0.026,delta.y);
      gl_Position=uVP*grL(vec4(world,1.));strength=center.w;vehicle=plane.z;
    }`;
  const FS = `#version 300 es
    precision mediump float;
    in vec2 local; flat in float strength; flat in float vehicle;
    out vec4 o;
    void main(){
      if(vehicle<-.5){
        vec2 toe=(local-vec2(0.,.32))/vec2(.96,.63);
        vec2 heel=(local+vec2(0.,.65))/vec2(.79,.33);
        float edge=min(length(toe),length(heel));
        float print=1.-smoothstep(.80,1.,edge);
        float ridge=smoothstep(.10,.34,abs(sin((local.y+abs(local.x)*.23)*15.)));
        o=vec4(.20,.29,.36,print*strength*(.54+.46*ridge));return;
      }
      if(vehicle>1.5){
        // v16.27: the tight, dark print right under a planted shoe or a tyre. A dark core and a short soft edge.
        float r=length(local);
        o=vec4(.025,.027,.04,strength*(1.-smoothstep(.30,1.,r))*(1.-.35*smoothstep(0.,.45,r)));return;
      }
      vec2 a=abs(local);
      if(vehicle>.5){
        // Tight contact under the sills, broader ambient shadow past the
        // bumpers. Both terms use the existing terrain-aligned quad.
        float edge=sqrt(sqrt(dot(a*a,a*a)));
        float falloff=.56*(1.-smoothstep(.50,.83,edge))+.44*(1.-smoothstep(.62,1.,edge));
        o=vec4(.012,.015,.023,strength*falloff);return;
      }
      o=vec4(.035,.038,.055,strength*(1.-smoothstep(.38,1.,length(a))));
    }`;
  const data=new Float32Array(1024*12), surfaces=new WeakMap(), soles=new WeakMap(), wheels=new WeakMap(), rigs=new Map();
  const pitch=2, layers=5;
  let used=0, batch=null, photo=false;
  // v16.99: a patch is drawn out to 60 m from the camera (fading from 44 m). Photo mode keeps the old reach:
  // 112 m for vehicles and 85 m for people and animals. The frame sets this before it draws any patch and uses
  // the returned vehicle reach for its parked-tile gate.
  function reach(photoMode){photo=!!photoMode;return photo?112:60;}
  // v16.99: the six planes of the frame's view-projection, as viewPlanes in the page builds them (normals inwards).
  // A patch wholly outside them is skipped before its ground is looked up.
  const planes=new Float32Array(24);
  function frustum(vp){
    for(let i=0;i<3;i++)for(let k=0;k<4;k++){const w=vp[k*4+3],r=vp[k*4+i];planes[i*8+k]=w+r;planes[i*8+4+k]=w-r;}
    for(let i=0;i<6;i++){const l=Math.hypot(planes[i*4],planes[i*4+1],planes[i*4+2])||1;for(let k=0;k<4;k++)planes[i*4+k]/=l;}
  }
  // The Terrain stage draws these patches raised by GRTerrain.lift, so the test raises the point the same way.
  // Written as `< -r` so a degenerate matrix (all zeros, or NaN) culls nothing.
  function inView(x,y,z,r){
    y+=globalThis.GRTerrain?.lift(x,z)||0;
    for(let i=0;i<24;i+=4)if(planes[i]*x+planes[i+1]*y+planes[i+2]*z+planes[i+3]< -r)return false;
    return true;
  }

  function surface(actor,gridsAt){
    const {x,y,z}=actor, cache=surfaces.get(actor);
    // The satellite districts sit on level pads outside the city height grid.
    const link=globalThis.GRLinks?.at(x,z);
    if(link)return {x,z,ref:y,h:GRLinks.height(x,z)+(Math.abs(GRLinks.side(link,x,z))>4.76?.19:.054),sx:(GRLinks.height(x+1,z)-GRLinks.height(x-1,z))*.5,sz:(GRLinks.height(x,z+1)-GRLinks.height(x,z-1))*.5};
    if(globalThis.GRSpan?.on(x,z))return {x,z,ref:y,h:GRSpan.height(x)+(Math.abs(z-6950)>8.06?.102:.017),sx:(GRSpan.height(x+1)-GRSpan.height(x-1))*.5,sz:0};
    if(globalThis.GRLakes?.zone(x,z))return {x,z,ref:y,h:.014,sx:0,sz:0};
    if(cache&&Math.abs(x-cache.x)+Math.abs(z-cache.z)<.12&&Math.abs(y-cache.ref)<.12)return cache;
    let best=null,bestError=Infinity;
    gridsAt(x,z,g=>{
      // Samples lie at cell centres. Selecting height by the actor's level
      // prevents a bridge shadow landing on the road beneath it.
      const ux=(x-g.x0)/pitch-.5,uz=(z-g.z0)/pitch-.5;
      const i=Math.floor(ux),j=Math.floor(uz),u=ux-i,v=uz-j;
      if(i<0||j<0||i+1>=g.W||j+1>=g.H)return;
      const base=j*g.W+i;
      function height(cell){
        let bestHeight=null,delta=Infinity;
        for(let k=0;k<layers;k++){
          const raw=g.L[cell*layers+k];if(raw===-32768)continue;
          const h=raw/16,d=Math.abs(y-h);
          if(h<=y+.64&&d<delta){bestHeight=h;delta=d;}
        }
        return bestHeight;
      }
      const a=height(base),b=height(base+1),c=height(base+g.W),d=height(base+g.W+1);
      if([a,b,c,d].some(h=>h===null))return;
      if(Math.max(a,b,c,d)-Math.min(a,b,c,d)>1.4)return;
      const sx=((1-v)*(b-a)+v*(d-c))/pitch;
      const sz=((1-u)*(c-a)+u*(d-b))/pitch;
      const h=(1-v)*((1-u)*a+u*b)+v*((1-u)*c+u*d);
      const error=Math.abs(h-y);
      if(error<bestError){bestError=error;best={x,z,ref:y,h,sx,sz};}
    });
    if(best)surfaces.set(actor,best);
    return best;
  }

  function put(actor,heading,hw,hl,opacity,vehicle,eye,sample,near,pavement){
    if(!actor||used>=data.length/12)return;
    const dx=actor.x-eye[0],dy=actor.y-eye[1],dz=actor.z-eye[2],distance=Math.hypot(dx,dy,dz);
    const limit=near||(photo?(vehicle?112:85):60);
    if(distance>=limit)return;
    // Generous on purpose, so no patch at a screen edge blinks out: the ground under the actor lies between
    // 2.4 m below it and .64 m above it, the quad spreads to 1.28 times its size and tilts with a slope of up to
    // about 1, and the lift itself climbs about .15 m per metre across the quad.
    if(!inView(actor.x,actor.y-.9,actor.z,2.1*Math.hypot(hw,hl)+1.8))return;
    // The coarse collision grid can swallow half a vehicle's shadow
    // on a crest. Project close underbodies onto the visible asphalt,
    // sampling the two ends to follow changes in grade along the car.
    let terrain=null;
    if(vehicle===true&&distance<18&&pavement){
      const {x,y,z}=actor,deck=pavement(x,z,y,true);
      if(deck){
        const s=Math.sin(heading),c=Math.cos(heading),r=Math.max(.5,Math.min(2.6,hl));
        const rise=(deck.sx*s-deck.sz*c)*r;
        const nose=pavement(x+r*s,z-r*c,y+rise,true);
        const tail=pavement(x-r*s,z+r*c,y-rise,true);
        if(nose&&tail&&Math.abs(nose.h+tail.h-2*deck.h)<.24){
          const pitch=(nose.h-tail.h)/(2*r),bank=deck.sx*c+deck.sz*s;
          deck.h=Math.max(deck.h,(nose.h+tail.h)/2);
          deck.sx=pitch*s+bank*c;deck.sz=-pitch*c+bank*s;
        }
        terrain=deck;
      }
    }
    terrain=terrain||surface(actor,sample);
    if(!terrain)return;
    const h=terrain.h+(actor.x-terrain.x)*terrain.sx+(actor.z-terrain.z)*terrain.sz;
    const lift=Math.max(0,actor.y-h),fade=vehicle===2?Math.max(0,1-lift/.12)**2:Math.max(0,1-lift/(vehicle?2.4:1.7));
    if(fade<.04)return;
    const alpha=opacity*fade*Math.min(1,(limit-distance)/16);
    const spread=1+.28*(1-fade);
    const offset=used++*12;
    data.set([actor.x,h,actor.z,alpha,hw*spread,hl*spread,Math.sin(heading),Math.cos(heading),terrain.sx,terrain.sz,vehicle===2?2:vehicle?1:0,0],offset);
  }

  function flush(gl,vp,program,restore){
    if(!used)return;
    if(!batch){
      const shader=program(VS,FS),vao=gl.createVertexArray(),buf=gl.createBuffer();
      gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
      gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
      for(let n=0;n<3;n++){gl.enableVertexAttribArray(n);gl.vertexAttribPointer(n,4,gl.FLOAT,false,48,n*16);gl.vertexAttribDivisor(n,1);}
      const quad=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,quad);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
      gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,2,gl.FLOAT,false,0,0);
      batch={shader,vao,buf};
    }
    gl.useProgram(batch.shader.p);gl.uniformMatrix4fv(batch.shader.u.uVP,false,vp);
    gl.bindVertexArray(batch.vao);gl.bindBuffer(gl.ARRAY_BUFFER,batch.buf);gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,used*12);
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
    gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(-1,-1);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,used);
    gl.disable(gl.POLYGON_OFFSET_FILL);gl.disable(gl.BLEND);gl.depthMask(true);
    gl.bindVertexArray(null);gl.useProgram(restore);used=0;
  }

  function people(gl,vp,eye,night,order,sample,program,restore){
    frustum(vp);
    for(const p of order){
      const low=p.mode==='down'||p.mode==='dead'||p.mode==='up';
      // v16.27: with the soles known, the broad blob is lighter and narrower and each planted shoe gets a print of its own;
      // a lifted shoe's print fades out over 12 cm.
      const feet=!low&&p._soles;
      // an animal brings its own length and weight: this is the only shadow it has (scripts/animals_page.js)
      put(p,-p.a,(feet?.40:.50)*(p.ws||1),p.shadowLength||(low ? .92 : feet?.40:.48),(p.shadowOpacity||(feet?.24:.38))-(feet?.06:.09)*night,false,eye,sample);
      if(feet){
        // each print is a little wider and longer than the shoe, so a dark rim shows round it
        const pair=soles.get(p)||[{},{}];soles.set(p,pair);
        for(let i=0;i<2;i++){const q=pair[i],w=p._soles[i];q.x=w[0];q.y=w[1];q.z=w[2];put(q,-p.a,.085*(p.ws||1),.19*(p.ws||1),.78-.16*night,2,eye,sample,40);}
      }
    }
    flush(gl,vp,program,restore);
  }

  function cars(gl,vp,eye,night,hasSun,models,sample,program,restore,visit,pavement){
    if(!models)return;
    frustum(vp);
    visit((actor,name,castsSun)=>{
      const m=models[name];
      if(!actor||!m)return;
      // Full-size chassis also carry the extended funeral coachwork.
      const hw=(m.max[0]-m.min[0])*.72,hl=(m.max[2]-m.min[2])*(name==='fullsize'?.774:.69);
      // A modest underside term for parked/player meshes that already cast into
      // the near sun map; a stronger contact for traffic and police which do not.
      const alpha=hasSun&&castsSun ? .51 : .66-.08*night;
      put(actor,actor.h,hw,hl,alpha,true,eye,sample,null,pavement);
      // v16.27: a dark patch under each tyre where it meets the road. A wheel the suspension has lifted (GRSuspension) is
      // placed at its own height, so a tyre up on a kerb gets its print on the kerb.
      const rig=hubs(m);if(!rig||Math.hypot(actor.x-eye[0],actor.z-eye[2])>48)return;
      const four=wheels.get(actor)||[{},{},{},{}];wheels.set(actor,four);
      const c=Math.cos(actor.h),s=Math.sin(actor.h),lift=actor.susp?.lift;
      for(let i=0;i<4;i++){const h=rig[i],q=four[i];
        q.x=actor.x-c*h.x+s*h.z;q.z=actor.z-s*h.x-c*h.z;q.y=actor.y+(lift?lift[i]:0);
        put(q,actor.h,h.w,h.l,.72-.14*night,2,eye,sample,48);}
    });
    flush(gl,vp,program,restore);
  }
  // Wheel centres in model space (x right, z forward) and the size of each tyre's print, from GRWheelMotion's rig.
  function hubs(m){
    if(rigs.has(m))return rigs.get(m);
    let out=null;
    if(m.wheelFaces?.length&&globalThis.GRWheelMotion){const rig=GRWheelMotion.roadRig(m);
      if(rig)out=rig.hubs.map(h=>({x:h.x,z:h.z,w:.14,l:Math.max(.16,(h.r||.33)*.6)}));}
    rigs.set(m,out);return out;
  }
  function prints(gl,vp,eye,marks,clock,program,restore){
    frustum(vp);
    for(const mark of marks){
      if(Math.hypot(mark.x-eye[0],mark.z-eye[2])>50||!inView(mark.x,mark.y,mark.z,.5))continue;
      const fade=Math.min(1,(20-clock+mark.born)/6);
      data.set([mark.x,mark.y,mark.z,.65*fade,.080,.157,Math.sin(mark.h),Math.cos(mark.h),mark.sx,mark.sz,-1,0],used++*12);
    }
    flush(gl,vp,program,restore);
  }
  return {people,cars,prints,surface,reach};
})();


;/* @street-part shop-windows.js */
// Window-space display rooms for the authored Eastown storefronts. The existing
// glass indices, mullions, notices, collision boxes, and saved pane IDs stay in place.
const GRShopWindows=(()=>{
  const bays=new Map(),devices=new WeakMap();
  function register(store,p){
    const localX=(p.x-store.x)*Math.cos(store.a)-(p.z-store.z)*Math.sin(store.a);
    if(p.hl<.78||(store.art==='brick'&&Math.abs(localX+1.4)<.7)||(store.art==='billy'&&Math.abs(localX-.7)<.7))return;
    const style={brick:0,billy:1,wood:2}[store.art];
    if(style===undefined)return;
    // v50 (WS5): 1433's bays are the crew's shop once m12 is done (GRCrewShop): lit from inside at night.
    bays.set(p.id,{p,style,mirror:localX<0?-1:1,seed:(Math.floor(Math.abs(localX)*8)%9)/9,crew:store.id==='eastown-1433'});
  }
  const vertex=`#version 300 es
uniform highp sampler2D uGrLift; float grLiftAt(vec2 xz){if((abs(xz.x+3730.)<=672.&&(xz.y>=-2120.&&xz.y<=507.))||(abs(xz.x+3940.)<=832.&&(xz.y>=5212.4&&xz.y<=7510.))||((xz.x>=-330.&&xz.x<=2912.)&&abs(xz.y-7270.)<=832.))return 0.; ivec2 n=textureSize(uGrLift,0); if(n.x<2)return 0.; vec2 f=clamp((xz-vec2(-3120.0,-2360.0))*0.025,vec2(0.),vec2(n)-1.001); ivec2 i=ivec2(f); vec2 a=f-vec2(i); float h10=texelFetch(uGrLift,i+ivec2(1,0),0).r,h01=texelFetch(uGrLift,i+ivec2(0,1),0).r; if(a.x+a.y<1.){ float h00=texelFetch(uGrLift,i,0).r; return h00+(h10-h00)*a.x+(h01-h00)*a.y; } float h11=texelFetch(uGrLift,i+ivec2(1,1),0).r; return h11+(h01-h11)*(1.-a.x)+(h10-h11)*(1.-a.y); } vec4 grL(vec4 w){ float h=grLiftAt(w.xz); w.y+=h; return w; }     precision highp float;
    uniform mat4 uVP;uniform vec3 uOrigin;uniform vec2 uNormal,uSize;
    out vec2 local;
    void main(){
      vec2 corner=vec2((gl_VertexID==1||gl_VertexID==3)?1.:-1.,gl_VertexID>=2?1.:0.);
      local=corner*uSize;
      vec2 world=uOrigin.xz+vec2(uNormal.y,-uNormal.x)*local.x+uNormal*.006;
      gl_Position=uVP*grL(vec4(world.x,uOrigin.y+local.y,world.y,1.));
    }`;
  const fragment=`#version 300 es
    precision highp float;
    in vec2 local;
    layout(location=0) out vec4 shopColor;
    uniform vec3 uEye;
    uniform vec2 uSize,uVariant;
    uniform float uNight,uBroken,uLit;
    uniform int uStyle;
    float pane(vec2 point,vec2 at,vec2 extent){
      vec2 diff=abs(point-at)-extent;
      return 1.-smoothstep(-.007,.007,max(diff.x,diff.y));
    }
    void main(){
      vec2 uv=vec2(local.x/uSize.x,local.y/uSize.y);
      vec3 ray=normalize(vec3(local-uEye.xy,-uEye.z));
      vec2 shift=ray.xy/max(.13,ray.z)/uSize;
      float bar=float(uStyle==1),art=float(uStyle==2);
      vec2 wall=uv+shift*(1.12+.3*bar);
      wall.x*=uVariant.x;
      float rim=1.-pane(wall,vec2(0.,.5),vec2(.99,.49));
      float groove=smoothstep(.456,.49,abs(fract(wall.x*6.+wall.y*.11)-.5));
      vec3 wood=vec3(.41,.23,.14);
      vec3 shelf=mix(vec3(.37,.435,.41),wood,bar)*(1.-groove*.16-rim*.38);
      vec2 printAt=vec2(-.31,.62);
      shelf=mix(shelf,vec3(.16,.13,.09),pane(wall,printAt,vec2(.36,.223)));
      shelf=mix(shelf,vec3(.83,.72,.55),pane(wall,printAt,vec2(.319,.20)));
      shelf=mix(shelf,mix(vec3(.13,.32,.35),vec3(.63,.28,.11),bar),pane(wall,printAt,vec2(.27,.15)));
      vec2 counter=uv+shift*.57;
      counter.x*=uVariant.x;
      shelf=mix(shelf,wood*.73,pane(counter,vec2(0.,.1),vec2(.94,.10)));
      shelf=mix(shelf,vec3(.61,.41,.25),pane(counter,vec2(0.,.211),vec2(.97,.019)));
      vec2 jars=counter-vec2(-.56+uVariant.y*.11,.23);
      float n=floor(jars.x*4.);
      jars.x=fract(jars.x*4.)-.5;
      float jar=pane(jars,vec2(0.,.063),vec2(.29,.063))+pane(jars,vec2(0.,.156),vec2(.13,.03));
      shelf=mix(shelf,mix(vec3(.095,.29,.186),vec3(.66,.33,.09),mod(n,2.)),step(0.,n)*step(n,2.)*min(1.,jar));
      vec3 sun=mix(vec3(1.,.62,.29),vec3(.62,.83,1.),art);
      vec2 lx=counter-vec2(.54,.75);
      shelf*=.88-.61*uNight*(1.-.8*uLit);
      shelf+=sun*(.21+.25*uNight)*(1.+2.4*uLit*uNight)/(1.+27.*dot(lx,lx));
      shelf=mix(shelf,vec3(.096),pane(lx,vec2(0.,.17),vec2(.011,.16)));
      shelf=mix(shelf,sun,pane(lx,vec2(0.),vec2(.171,.052)));
      float glancing=1.-clamp(abs(ray.z),0.,1.);
      float glass=(1.-uBroken)*(.11+.39*glancing*glancing)*(1.-.73*uNight)*(1.-.5*uLit*uNight);
      vec3 sky=mix(vec3(.22,.27,.27),vec3(.58,.69,.74),smoothstep(-.16,.56,-ray.y+.20*sin(ray.x*5.+uVariant.y)));
      shopColor=vec4(mix(shelf,sky,glass),1.);
    }`;
  function draw(gl,vp,eye,night,compile,previous){
    let dev=devices.get(gl),active=false;const crewLit=typeof GRCrewShop!=='undefined'&&GRCrewShop.open()?1:0;
    for(const bay of bays.values()){
      const p=bay.p,dx=eye[0]-p.x,dz=eye[2]-p.z;
      if(dx*dx+dz*dz>125*125)continue;
      const nx=Math.cos(p.h),nz=Math.sin(p.h),outside=dx*nx+dz*nz;
      if(outside<.045)continue;
      if(!active){
        if(!dev){const shader=compile(vertex,fragment);dev={...shader,vao:gl.createVertexArray()};devices.set(gl,dev);}
        gl.useProgram(dev.p);gl.bindVertexArray(dev.vao);
        gl.uniformMatrix4fv(dev.u.uVP,false,vp);gl.uniform1f(dev.u.uNight,night);active=true;
      }
      const u=dev.u;
      gl.uniform3f(u.uOrigin,p.x,p.y+p.sill,p.z);gl.uniform2f(u.uNormal,nx,nz);
      gl.uniform2f(u.uSize,p.hl,p.top-p.sill);gl.uniform3f(u.uEye,dx*nz-dz*nx,eye[1]-p.y-p.sill,-outside);
      gl.uniform2f(u.uVariant,bay.mirror,bay.seed);gl.uniform1i(u.uStyle,bay.style);gl.uniform1f(u.uLit,bay.crew?crewLit:0);
      gl.uniform1f(u.uBroken,GRWorld.props.broken(p.id)?1:0);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    }
    if(active){gl.bindVertexArray(null);gl.useProgram(previous);}
  }
  return {register,draw,has:id=>bays.has(id)};
})();


;/* @street-part property-places.js */
/* Original low-poly architecture. Listing photos and Michigan NAIP inform design; no reference images ship. */
(() => {
  const d = {id:'diamond-51', kind:'bg', x:2445.65,y:35.74,z:367.65, a:1.5707963, w:9.1, depth:11.4, door:0, front:5.7, brick:false, roof:'#353f49',
    boxes:[[0,0,4.55,5.7,6.25]]};
  const w = {id:'wealthy-840', kind:'bg', x:2222.95,y:30.40,z:1343.90, a:3.1415927, w:8.9, depth:11.2, door:.35, front:7.15, brick:true, roof:'#525853',
    boxes:[[0,0,4.45,5.60,8.0],[-1.06,6.05,2.55,1.23,.66],[3.09,5.96,1.37,.65,3.3]]};
  const houses=[d,w];
  const publicEntries=[{name:'Ford Museum',interior:'ford-lobby',entry:[-176.5,-64.9],y:.45,radius:8.5},
    // v16.76: the union hall's front doors on Burlingame Ave SW (content/missions/union-hall.json). Its ground height is
    // read where the player stands, since the terrain lift moves it from the modelled 10.2 m.
    {name:'Union Hall',interior:'union-hall',entry:[-2645.25,5603.3],radius:5.5,get y(){const g=typeof groundAt==='function'?groundAt(-2645.25,5603.3,1e4):null;return g??10.28;}}];
  const XZ=(p,x,z)=>[p.x+x*Math.cos(p.a)+z*Math.sin(p.a),p.z-x*Math.sin(p.a)+z*Math.cos(p.a)];
  window.GRHouseExteriors={houses,xz:XZ,publicEntries};
})();

/* Eastown on Wealthy: original, low-poly meshes referenced to storefront photos
   and OSM frontage. No reference photographs or shop logos are game textures. */
(() => {
  'use strict';
  const place={name:"Eastown · Billy’s Lounge",x:3398,z:1304,visit:[3398,46.89,1304.6],heading:0};
  const stores=[
    {id:'eastown-1433',art:'brick',x:3384.7,y:46.78,z:1289.85,a:.015,w:12.55,depth:21.6,roof:'#5e5149',boxes:[[0,0,6.275,10.8,7.25]]},
    {id:'eastown-billys',art:'billy',x:3397.7,y:46.97,z:1291.95,a:.015,w:13.15,depth:17.8,roof:'#424a4e',boxes:[[0,0,6.575,8.9,5.65]]},
    {id:'eastown-mckendree',art:'wood',x:3410.95,y:47.14,z:1291.75,a:.015,w:13.15,depth:17.8,roof:'#55595a',boxes:[[0,0,6.575,8.9,5.9]]},
  ];
  const frontage={id:'eastown-sidewalk',art:'street',x:3395,y:46.77,z:1303.15,a:.015,w:0,depth:0,boxes:[]};
  const xz=(p,x,z)=>[p.x+x*Math.cos(p.a)+z*Math.sin(p.a),p.z-x*Math.sin(p.a)+z*Math.cos(p.a)];
  const br=10, walls=11, mortar=7, roof=18, wood=16, honey=28, shadow=31,
    dark=30, burg=29, jade=35, elm=14, glass=34, warm=59,
    pave=3, stone=6, white=13, cream=58, navy=57, signWhite=56,
    teal=62, rust=63, steel=37, cleanWood=55, globe=48;
  // Slots are local to these draw calls. Textures are reused only where they look natural.
  const palette={
    10:[.62,.29,.19,'brick'],11:[.84,.83,.74,'brick'],7:[.53,.47,.40,'concrete'],
    18:[.31,.30,.29,'shingles'],16:[.35,.205,.11,'clapboard'],28:[.55,.33,.16,'clapboard'],
    31:[.12,.088,.072],30:[.086,.105,.107],29:[.268,.105,.095],35:[.20,.35,.17],14:[.13,.24,.12],
    34:[.22,.30,.33,null,1],59:[.74,.51,.257,null,1],3:[.67,.58,.50,'walk'],6:[.64,.56,.48,'concrete'],
    13:[.82,.80,.69],58:[.75,.72,.58],57:[.09,.145,.20],56:[.92,.85,.67],
    62:[.27,.55,.49],63:[.58,.27,.17],37:[.16,.21,.19],55:[.40,.255,.13,'clapboard'],48:[.86,.73,.48],
  };
  const adverts=[{x:-15.2,text:'NIGHT OWL',lamp:[.36,.90,.79]},
    {x:20.4,text:'RADIO CITY',lamp:[1,.54,.29]}];
  // v50 (WS5): the sidewalk's standing fixtures, measured off the baked frontage in its own frame ([x0, x1, z0, z1, top],
  // x along the front, z out of it, top over frontage.y): the lamp posts, the NIGHT OWL and RADIO CITY boards, the
  // planters, the trash can. v49 gave them no collision and v50 adds none (the street keeps its feel); a mission
  // two-shot will not look through them. fixtures(a, b) lists those the segment a-b (world x, z) crosses as
  // [t0, t1, top]: the part of the segment over each (0-1) and its world top.
  const FIXTURES=[[-31.54,-30.82,-.15,.59,1.40],[-28.82,-28.38,1.46,1.90,3.86],[-23.41,-22.54,.65,1.55,1.54],
    [-16.25,-14.15,-1.66,-1.42,2.33],[-14.82,-14.38,1.46,1.90,4.05],[5.38,5.82,1.46,1.90,4.31],[9.16,9.88,.43,1.13,1.12],
    [19.35,21.45,-1.66,-1.42,2.80],[22.68,23.12,1.46,1.90,4.53],[24.56,26.14,.31,1.89,2.17],[27.39,28.25,-.22,.66,2.17]];
  function fixtures(ax,az,bx,bz){
    const f=frontage,c=Math.cos(f.a),s=Math.sin(f.a),out=[];
    if(Math.min(Math.hypot(ax-f.x,az-f.z),Math.hypot(bx-f.x,bz-f.z))>60)return out;
    const u0=(ax-f.x)*c-(az-f.z)*s,v0=(ax-f.x)*s+(az-f.z)*c,du=(bx-f.x)*c-(bz-f.z)*s-u0,dv=(bx-f.x)*s+(bz-f.z)*c-v0;
    for(const [x0,x1,z0,z1,top] of FIXTURES){
      let t0=0,t1=1,hit=true;
      for(const [p,q] of [[-du,u0-x0],[du,x1-u0],[-dv,v0-z0],[dv,z1-v0]]){
        if(p===0){if(q<0){hit=false;break;}continue;}
        const k=q/p;if(p<0){if(k>t1){hit=false;break;}if(k>t0)t0=k;}else{if(k<t0){hit=false;break;}if(k<t1)t1=k;}
      }
      if(hit)out.push([t0,t1,f.y+top]);
    }
    return out;
  }
  function blocks(x,z,r=.23){
    return stores.some(s=>{
      const dx=x-s.x,dz=z-s.z,c=Math.cos(s.a),si=Math.sin(s.a);
      return Math.abs(dx*c-dz*si)<s.w/2+r&&Math.abs(dx*si+dz*c)<s.depth/2+r;
    });
  }
  const panes={"eastown-1433":[{"p":{"id":"pane:eastown-1433:1482","kind":"glass","variant":"shop","x":3380.564112604686,"y":46.78,"base":46.78,"z":1300.8222703417882,"h":1.555796326794892,"hl":1.1849999999999898,"hw":0.09,"sill":0.6599999999999966,"top":2.6599999999999966},"offset":1482,"indices":[988,989,990,988,990,991]},{"p":{"id":"pane:eastown-1433:1782","kind":"glass","variant":"shop","x":3383.453787485782,"y":46.78,"base":46.78,"z":1300.7789219673948,"h":1.555796326794892,"hl":1.1849999999999898,"hw":0.09,"sill":0.6599999999999966,"top":2.6599999999999966},"offset":1782,"indices":[1188,1189,1190,1188,1190,1191]},{"p":{"id":"pane:eastown-1433:2082","kind":"glass","variant":"shop","x":3386.253472491688,"y":46.78,"base":46.78,"z":1300.736923542377,"h":1.555796326794892,"hl":1.1849999999999898,"hw":0.09,"sill":0.6599999999999966,"top":2.6599999999999966},"offset":2082,"indices":[1388,1389,1390,1388,1390,1391]},{"p":{"id":"pane:eastown-1433:2382","kind":"glass","variant":"shop","x":3389.133148497763,"y":46.78,"base":46.78,"z":1300.693725162359,"h":1.555796326794892,"hl":1.1849999999999898,"hw":0.09,"sill":0.6599999999999966,"top":2.6599999999999966},"offset":2382,"indices":[1588,1589,1590,1588,1590,1591]},{"p":{"id":"pane:eastown-1433:2574","kind":"glass","variant":"shop","x":3383.465556294429,"y":46.78,"base":46.78,"z":1300.8967586982685,"h":1.5557963267950752,"hl":0.4650000000002078,"hw":0.09,"sill":0.8500000000000014,"top":2.1899999999999977},"offset":2574,"indices":[1716,1717,1718,1716,1718,1719]}],"eastown-billys":[{"p":{"id":"pane:eastown-billys:1296","kind":"glass","variant":"shop","x":3393.1162609000385,"y":46.97,"base":46.97,"z":1301.0687793516174,"h":1.5557963267948978,"hl":1.1799999999999313,"hw":0.09,"sill":0.5700000000000003,"top":2.4299999999999997},"offset":1296,"indices":[864,865,866,864,866,867]},{"p":{"id":"pane:eastown-billys:1626","kind":"glass","variant":"shop","x":3395.87595040586,"y":46.97,"base":46.97,"z":1301.0273809041,"h":1.5557963267949182,"hl":1.1649999999999832,"hw":0.09,"sill":0.5700000000000003,"top":2.4299999999999997},"offset":1626,"indices":[1084,1085,1086,1084,1086,1087]},{"p":{"id":"pane:eastown-billys:1956","kind":"glass","variant":"shop","x":3398.545650036492,"y":46.97,"base":46.97,"z":1300.987332405958,"h":1.5557963267949242,"hl":1.1599999999999244,"hw":0.09,"sill":0.5700000000000003,"top":2.4299999999999997},"offset":1956,"indices":[1304,1305,1306,1304,1306,1307]},{"p":{"id":"pane:eastown-billys:2286","kind":"glass","variant":"shop","x":3401.2553451672084,"y":46.97,"base":46.97,"z":1300.9466839303159,"h":1.5557963267949453,"hl":1.144999999999976,"hw":0.09,"sill":0.5700000000000003,"top":2.4299999999999997},"offset":2286,"indices":[1524,1525,1526,1524,1526,1527]},{"p":{"id":"pane:eastown-billys:2616","kind":"glass","variant":"shop","x":3403.3051145465324,"y":46.97,"base":46.97,"z":1300.915935083428,"h":1.5557963267946961,"hl":0.5100000000000549,"hw":0.09,"sill":0.5700000000000003,"top":2.4299999999999997},"offset":2616,"indices":[1744,1745,1746,1744,1746,1747]},{"p":{"id":"pane:eastown-billys:2880","kind":"glass","variant":"shop","x":3398.5374960922845,"y":46.97,"base":46.97,"z":1301.1104685630928,"h":1.5557963267948307,"hl":0.4650000000002096,"hw":0.09,"sill":0.8500000000000014,"top":2.1899999999999977},"offset":2880,"indices":[1920,1921,1922,1920,1922,1923]}],"eastown-mckendree":[{"p":{"id":"pane:eastown-mckendree:1362","kind":"glass","variant":"shop","x":3408.265972156859,"y":47.14,"base":47.14,"z":1300.835280982845,"h":1.5557963267948354,"hl":1.0749999999998412,"hw":0.09,"sill":0.2700000000000031,"top":4.189999999999998},"offset":1362,"indices":[908,909,910,908,910,911]},{"p":{"id":"pane:eastown-mckendree:1512","kind":"glass","variant":"shop","x":3415.3489255311697,"y":47.14,"base":47.14,"z":1300.9790568408275,"h":1.5557963267948567,"hl":1.3650000000000497,"hw":0.09,"sill":0.35999999999999943,"top":2.780000000000001},"offset":1512,"indices":[1008,1009,1010,1008,1010,1011]}]};
  for(const store of stores)store.panes=panes[store.id];
  window.GREastown={place,stores,frontage,adverts,xz,palette,blocks,fixtures};
})();


;/* @street-part interiors.js */
/* Original period-inspired indoor playtest layouts; not surveys of actual sites. */
(() => {
  'use strict';
  const color={oak:'#936c4b',tile:'#8f9390',blue:'#516168',carpet:'#74605a',green:'#586969',marble:'#aca69a',cream:'#dbc4a3',navy:'#747b7c',red:'#9d7970',sage:'#82876c',bone:'#bcb09f'};
  const room=(name,x,z,w,d,f)=>({name,x,z,w,d,f});
  function prop(kind,x,z,w,d,h,palette){return {kind,x,z,w,d,h,palette};}
  const rooms={
    'house-1':{
      name:'Diamond cottage',tag:'DIAMOND / INTERIOR STUDY',label:'Original playable layout · not a survey', ext:'#232c29', spawn:[3,8.4],
      rooms:[room('Living room',.4,3.2,5.05,5.9,'oak'),room('Dining nook',.4,.4,5.05,2.8,'oak'),room('Hall',5.45,3.2,1.5,5.9,'oak'),room('Kitchen',5.45,.4,5.4,2.8,'tile'),room('Bedroom',6.95,3.2,3.9,3.1,'carpet'),room('Bath',6.95,6.3,3.9,2.8,'blue')],
      walls:[[.40,.4,10.45,.15,2.7,'cream'],[.4,.4,.15,8.7,2.65,'cream'],[10.70,.4,.15,8.7,.43,'cream'],[.4,8.95,1.95,.15,.40,'cream'],[3.65,8.95,7.2,.15,.40,'cream'],[5.37,.4,.15,3.08,.58,'red'],[5.37,4.65,.15,4.32,.58,'red'],
        [6.88,3.20,.15,.48,.54,'cream'],[6.88,4.85,.15,2.02,.54,'cream'],[6.88,7.95,.15,1.10,.54,'cream'],[6.94,6.21,3.82,.15,.58,'blue'],[6.9,3.15,3.8,.15,.60,'sage']],
      props:[prop('sofa',1.0,5.08,2.12,.81,.82,'brown'),prop('coffee',2.15,6.37,1.36,.65,.43,'oak'),prop('television',.68,7.55,1.42,.50,.66,'walnut'),
        prop('rug',1.08,5.85,2.89,1.39,.02,'plain'),prop('lamp',.70,4.22,.33,.33,1.37,'cream'),prop('plant',4.56,8.18,.43,.43,.69,'fern'),
        prop('table',1.45,1.33,2.05,1.02,.76,'walnut'),prop('chair',1.98,2.46,.51,.48,.93,'walnut'),prop('chair',3.08,2.46,.52,.48,.93,'walnut'),
        prop('counter',5.75,.65,4.7,.58,1.0,'sage'),prop('range',9.79,1.35,.7,.69,.99,'cream'),prop('fridge',9.86,2.24,.71,.73,1.60,'cream'),
        prop('bed',8.84,3.56,1.48,2.20,.62,'indigo'),prop('dresser',7.23,5.48,1.26,.58,.91,'oak'),
        prop('bath',9.82,6.71,.65,1.66,.79,'cream'),prop('vanity',7.58,6.57,1.03,.49,.93,'bone'),prop('plant',4.70,.71,.29,.30,.63,'fern')]
    },
    'house-2':{
      name:'Wealthy duplex',tag:'WEALTHY / INTERIOR STUDY',label:'Original playable layout · not a survey', ext:'#242833',spawn:[2.58,8.45],
      rooms:[room('Front sitting room',.4,4.05,4.67,5.05,'oak'),room('Dining room',.4,.4,4.67,3.65,'oak'),room('Central hall',5.07,.4,1.48,8.7,'tile'),room('Back kitchen',6.55,.4,4.38,3.62,'tile'),room('Study',6.55,4.02,4.38,2.41,'green'),room('Bedroom',6.55,6.43,4.38,2.67,'carpet')],
      walls:[[.40,.4,10.54,.15,2.7,'navy'],[.4,.4,.15,8.72,2.65,'navy'],[10.79,.4,.15,8.72,.43,'navy'],[.4,8.97,1.57,.15,.40,'navy'],[3.23,8.97,7.7,.15,.40,'navy'],
        [5,.4,.15,1.56,.55,'navy'],[5,3.36,.15,2.09,.55,'navy'],[5,6.93,.15,2.11,.55,'navy'],
        [6.48,.4,.15,1.59,.53,'navy'],[6.48,3.30,.15,1.54,.53,'navy'],[6.48,5.92,.15,1.26,.53,'navy'],[6.48,8.42,.15,.54,.53,'navy'],[6.56,3.94,4.25,.15,.57,'red'],[6.56,6.35,4.25,.15,.58,'sage']],
      props:[prop('sofa',.75,5.08,2.1,.81,.83,'indigo'),prop('coffee',1.55,6.39,1.44,.72,.46,'walnut'),prop('television',.74,7.73,1.31,.55,.76,'walnut'),prop('rug',.97,5.96,2.44,1.52,.02,'pattern'),
        prop('lamp',3.51,5.33,.32,.31,1.46,'cream'),prop('plant',4.23,8.16,.50,.50,.82,'fern'),
        prop('table',1.11,1.44,2.52,1.2,.78,'walnut'),prop('chair',1.36,2.75,.56,.48,.94,'walnut'),prop('chair',3.02,2.75,.56,.48,.94,'walnut'),prop('dresser',4.23,.63,.52,1.59,1.30,'oak'),
        prop('counter',6.98,.66,3.65,.64,.99,'bone'),prop('range',9.86,1.63,.68,.70,1.00,'cream'),prop('fridge',9.93,2.68,.69,.70,1.57,'cream'),
        prop('desk',8.76,4.42,1.52,.65,.83,'oak'),prop('chair',8.70,5.24,.50,.47,.92,'walnut'),prop('plant',10.06,5.64,.43,.44,.74,'fern'),
        prop('bed',8.71,6.72,1.44,2.0,.68,'maroon'),prop('dresser',7.01,8.42,.56,.44,.87,'walnut')]
    },
    // v16.76: the union hall on Burlingame Ave SW, where the "Shift change" mission starts. An original layout for the
    // game, not a survey: a meeting hall with rows of folding chairs, the steward's table and a lectern, a coffee
    // counter, the office and the kitchen at the back.
    'union-hall':{
      name:'Union Hall',tag:'BURLINGAME / UNION HALL',label:'Original playable layout · not a survey',ext:'#262321',spawn:[7.2,10.5],
      rooms:[room('Meeting hall',.45,3.6,13.6,7.6,'tile'),room('Office',.45,.45,4.4,3.15,'carpet'),room('Back hall',4.85,.45,3.9,3.15,'tile'),room('Kitchen',8.75,.45,5.3,3.15,'tile')],
      walls:[[.45,.45,13.75,.15,2.9,'bone'],[.45,.45,.15,10.9,2.8,'bone'],[14.05,.45,.15,10.9,.50,'bone'],
        [.45,11.2,5.9,.15,.45,'bone'],[8.15,11.2,6.05,.15,.45,'bone'],
        [.6,3.5,2.3,.15,.62,'red'],[3.9,3.5,.95,.15,.62,'red'],[4.78,.45,.15,3.2,.62,'red'],[8.68,.45,.15,3.2,.62,'red'],[8.83,3.5,1.6,.15,.62,'red'],[11.9,3.5,2.15,.15,.62,'red']],
      props:[prop('desk',5.9,4.15,2.6,.8,.82,'walnut'),prop('case',6.75,3.75,.9,.42,1.18,'oak'),prop('chair',6.2,4.95,.5,.47,.92,'walnut'),prop('chair',7.6,4.95,.5,.47,.92,'walnut'),
        ...[0,1,2,3].flatMap(r=>[1.6,2.5,3.4,4.3,9.4,10.3,11.2,12.1].map(x=>prop('chair',x,6.2+r*1.05,.48,.46,.88,'navy'))),
        prop('table',.75,4.15,1.75,.8,.78,'bone'),prop('coffee',1.0,4.3,.55,.45,.42,'walnut'),prop('table',11.0,4.15,2.5,.8,.78,'bone'),
        prop('plant',13.3,10.4,.5,.5,.9,'fern'),prop('plant',.85,10.4,.5,.5,.9,'fern'),prop('bench',2.3,10.45,2.3,.5,.5,'oak'),prop('bench',9.8,10.45,2.3,.5,.5,'oak'),
        prop('desk',1.0,.85,1.7,.7,.82,'oak'),prop('chair',1.55,1.7,.5,.47,.92,'walnut'),prop('case',3.3,.75,1.2,.45,1.6,'oak'),prop('dresser',.75,2.6,.9,.5,1.1,'oak'),
        prop('counter',9.1,.7,4.6,.6,1.0,'bone'),prop('range',12.9,1.5,.7,.68,.99,'cream'),prop('fridge',9.15,1.6,.72,.72,1.7,'cream'),prop('vanity',5.3,.75,1.0,.48,.93,'bone')],
      // v16.85: the steward waits behind the table. Talking to him offers "Shift change" (scripts/union_mission_page.js).
      people:[{id:'steward',name:'Steward',line:'Coffee is fresh. Pull up a chair if you need a minute.',x:8.15,z:3.9,look:[1,1],
        colors:{legs:'#2f3036',shoes:'#4a3a2e',coat:'#5b4636',panel:'#7a6450',arms:'#4c3a2d',hands:'#9c6f55',skin:'#a7765a',back:'#6a4c3f',hair:'#8d8a84',cap:'#8d8a84'}}]
    },
    'ford-lobby':{
      name:'Ford Museum',tag:'RIVERFRONT / LOBBY STUDY',label:'Original playable lobby · inspired by the museum',ext:'#222d31',spawn:[7.5,10.6],
      rooms:[room('Glass lobby',.45,4.55,14,6.71,'marble'),room('West exhibit',.45,.45,5.28,4.10,'blue'),room('Gallery hall',5.73,.45,3.49,4.10,'marble'),room('East exhibit',9.22,.45,5.23,4.10,'blue')],
      walls:[[.45,.45,14,.15,2.95,'navy'],[.45,.45,.15,10.8,2.8,'navy'],[14.3,.45,.15,10.8,.50,'navy'],
      [.45,11.11,6.10,.15,.45,'navy'],[8.47,11.11,5.98,.15,.45,'navy'],[5.62,.45,.15,3.65,.68,'bone'],[9.15,.45,.15,3.65,.68,'bone'],[.62,4.42,2.32,.15,.61,'bone'],[3.99,4.42,1.65,.15,.61,'bone'],[9.25,4.42,1.54,.15,.61,'bone'],[12.08,4.42,2.19,.15,.61,'bone']],
      props:[prop('desk',.96,6.4,2.03,.82,.93,'walnut'),prop('plant',1.18,10.25,.62,.62,1.03,'fern'),prop('plant',13.10,10.25,.62,.62,1.03,'fern'),
      prop('bench',2.44,7.69,2.75,.58,.54,'walnut'),prop('bench',9.52,7.69,2.75,.58,.54,'walnut'),prop('case',2.15,1.18,2.59,.62,1.16,'navy'),prop('case',10.17,1.18,2.62,.62,1.16,'navy'),
      prop('case',1.40,2.90,1.20,.47,.98,'navy'),prop('case',12.01,2.90,1.17,.47,.98,'navy'),prop('table',6.79,2.07,1.26,.60,.82,'walnut')]
    }
  };
  rooms['diamond-51']=rooms['house-1'];rooms['wealthy-840']=rooms['house-2'];
  const localRooms=[
    ['tool','Alpine Tool & Die','Machine floor','Time office','tile','Marlene','They used to run these machines day and night. You could hear them all the way down Alpine.'],
    ['diner','Mill Creek diner','Lunch counter','Kitchen','oak','Cal','Pie’s on the house for third shift. You look close enough.'],
    ['cottage','Orchard Lane','Living room','Bedroom','oak','Jeanie','Leave the porch light on. The boys are still out back.'],
    ['mall','Rivertown gallery','Concourse','Record shop','marble','Cass','Local tapes are a dollar. Half the bands work in the food court.'],
    ['cinema','Late Show cinema','Screen two','Projection booth','carpet','Ritchie','The midnight print has a splice in the chase. You didn’t hear it from me.'],
    ['duplex','Maple Court','Front room','Kitchen','green','Gene','I hauled every stick of furniture up those stairs by myself.'],
    ['market','Night Owl Market','Grocery aisle','Checkout','tile','Jo','Coffee’s fresh. The donuts are from the first shift.'],
    ['office','East Belt dispatch','Loading office','Dispatch','blue','Alma','They rerouted a whole load of chairs. The fax is still warm.'],
    ['flat','Pine Ridge','Family room','Study','oak','Miguel','My sister still burns a CD every time she comes home.']
  ];
  for(const [index,[id,name,front,back,floor,who,line]] of localRooms.entries()){
    const props=[],add=(...args)=>props.push(prop(...args));
    const walls=[[.4,.4,12.1,.16,2.65,'cream'],[.4,.4,.16,9.6,2.65,'cream'],[12.38,.4,.12,9.6,.45,'cream'],
      [.4,9.96,4.3,.15,.46,'cream'],[6.3,9.96,6.2,.15,.46,'cream'],[7.34,.4,.16,2.25,.88,'sage'],[7.34,4.4,.16,1.25,.88,'sage']];
    add('plant',.94,8.9,.55,.55,.95,'fern');add('plant',11.35,8.9,.55,.55,.95,'fern');
    if(index%3===2){
      add('rug',1.25,3.9,4.7,3.4,.035,'pattern');add('sofa',1.4,3.29,3,.9,.85,index===5?'maroon':'indigo');
      add('coffee',2.19,5,1.62,.74,.53,'walnut');add('television',1.9,7.22,1.4,.6,1.08,'brown');add('lamp',1.02,2.3,.44,.44,1.42,'cream');
      add('case',1.3,.82,4.43,.61,1.6,'oak');add('dresser',10.1,7.12,1.6,.72,1.1,'walnut');
      if(index===2){add('bed',9.74,1.3,1.96,2.76,.7,'maroon');add('lamp',8.9,1.6,.4,.4,.8,'cream');}
      if(index===5){add('fridge',11,1.3,.85,.98,1.91,'bone');add('range',9.8,1.3,.93,.92,.98,'cream');}
      if(index===8){add('desk',9.1,1.6,2.35,.8,.9,'oak');add('chair',9.6,2.78,.62,.64,.98,'navy');add('case',10.9,4,.61,2.13,1.8,'walnut');}
    }else if(index===1){
      for(let z=1.3;z<8;z+=2.7){
        add('table',1.76,z,1.8,1,.83,'bone');add('bench',.91,z,.63,1,.84,'maroon');add('chair',3.78,z,.62,.58,.81,'maroon');
      }
      add('counter',7.99,4.6,3.91,.71,1.1,'oak');add('fridge',11,1.25,.9,.92,1.9,'cream');add('range',9.45,1.25,.86,.91,.9,'bone');
    }else if(index===4){
      for(let z=3;z<8;z+=1.28)for(const x of [1.4,2.36,3.32,6.11,8.13,9.09,10.05])add('chair',x,z,.75,.74,.96,'maroon');
      add('television',1.14,.7,5.74,.58,2.4,'navy');add('desk',8.54,.95,2.5,.86,.95,'oak');
    }else if(index===0||index===7){
      for(let j=0;j<3;j++){
        add(index?'desk':'counter',1.37,1.19+j*2.58,2.7,1,1,index?'oak':'navy');
        add(index?'chair':'range',1.57,2.31+j*2.58,.72,.77,.91,index?'navy':'sage');
      }
      add('desk',9.2,1.45,2,.85,.88,'brown');add('case',8.54,5.13,3.16,.6,1.67,'navy');add('bench',8.2,8.75,2.5,.5,.6,'brown');
    }else{
      for(let j=0;j<3;j++)for(let i=0;i<2;i++)add('case',1.1+j*2.23,1+i*2.27,.91,2,1.44,j===1?'walnut':'oak');
      for(let j=0;j<3;j++)add(index===6?'fridge':'case',8.32+j*1.26,.87,1.12,1,1.89,'navy');
      add('counter',8.65,4.91,3,.94,1.12,'maroon');add('bench',1.8,7.55,2.19,.82,.6,'oak');
    }
    rooms['lake-'+id]={name,tag:['WALKER','GRANDVILLE','KENTWOOD'][Math.floor(index/3)]+'  /  2009',label:'Walk up and press E to talk',spawn:[5.52,9.28],ext:'#29393a',
      rooms:[room(front,.4,.4,6.98,9.6,floor),room(back,7.38,.4,5.12,5.2,index%3?'oak':'tile'),room('Lobby',7.38,5.6,5.12,4.4,floor)],
      walls,props,people:[{id,name:who,x:index===4?5.28:6.29,z:index===4?6.12:7.53,line,look:[-1,1],colors:{legs:'#323444',shoes:'#342f28',coat:index%2?'#365467':'#924f39',panel:'#d9c496',arms:'#957463',hands:'#c69d71',skin:'#bf8c67',hair:'#302529',back:'#653e30',cap:'#353c45'}}]};
  }
  // v16.85: api.onTalk(roomId, personId) returns a conversation: {lines:[[who,text],…], ask:{yes:{label,lines,act},
  // no:{…}}}. The interior shows it a line at a time (E, Enter or Next), then the two answers (Y or N, or a tap).
  const p={x:0,z:0,walk:0,dir:[0,1],room:''}, keys=new Set(), api={open,close,isOpen:()=>!!current,has:id=>Object.hasOwn(rooms,id),onClose:null,onTalk:null,
    talking:()=>!!talk,talk:()=>startTalk(),advance:()=>advance(),answer:id=>answer(id),near:()=>nearPerson()?.id||null,
    position:()=>current?{x:p.x,z:p.z,yaw,room:inId,speed:p.speed}:null,walkTo:(x,z)=>{if(current&&!collides(current,x,z)){p.x=x;p.z=z;return true;}return false;}};
  let talk=null, prompt=null, panel=null;
  let current=null, stage, canvas, ctx, heading, place, raf=0, before=0, savedFocus, inId='', view={w:0,h:0,dpr:1,s:1,ox:0,oy:0}, lastAnnounced='';
  const TALK_REACH=1.75;
  function nearPerson(){
    let best=null,d=TALK_REACH;
    for(const o of current?.people||[]){const k=Math.hypot(p.x-o.x,p.z-o.z);if(k<d){best=o;d=k;}}
    return best;
  }
  function bounds(d) {
    const a=d.rooms;return {minX:Math.min(...a.map(r=>r.x)),minZ:Math.min(...a.map(r=>r.z)),maxX:Math.max(...a.map(r=>r.x+r.w)),maxZ:Math.max(...a.map(r=>r.z+r.d))};
  }
  function locationAt(d,x,z) {return d.rooms.find(r=>x>=r.x&&x<=r.x+r.w&&z>=r.z&&z<=r.z+r.d)||null;}
  const radius=.18;
  function collides(d,x,z) {
    if(!locationAt(d,x,z))return true;
    const hit=(a,b,w,h)=>x>a-radius&&x<a+w+radius&&z>b-radius&&z<b+h+radius;
    if(d.walls.some(([a,b,w,h])=>hit(a,b,w,h)))return true;
    if((d.people||[]).some(o=>hit(o.x-.2,o.z-.2,.4,.4)))return true;
    return d.props.some(o=>o.h>.12&&hit(o.x,o.z,o.w,o.d));
  }
  const roomFollow=GRFootCamera.create();
  let yaw=0,pitch=0,drag=null,boxBounds=null,camKeys=new Set();
  function viewControls(){
    stage.addEventListener('pointerdown',e=>{
      if(e.target!==stage&&e.target!==canvas)return;
      drag={x:e.clientX,y:e.clientY,id:e.pointerId};
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove',e=>{
      if(!drag||e.pointerId!==drag.id||talk)return;
      roomFollow.pan((e.clientX-drag.x)*.007);yaw+=(e.clientX-drag.x)*.007;
      pitch=Math.max(-.48,Math.min(.47,pitch-(e.clientY-drag.y)*.003));
      drag.x=e.clientX;drag.y=e.clientY;
    });
    for(const name of ['pointercancel','lostpointercapture','pointerup'])stage.addEventListener(name,e=>{if(e.pointerId===drag?.id)drag=null});
    window.addEventListener('blur',()=>{drag=null;camKeys.clear();keys.clear();p.vx=p.vz=0});
    window.addEventListener('keydown',e=>{if(current&&!talk&&['KeyQ','KeyR','ShiftLeft','ShiftRight'].includes(e.code)){e.preventDefault();camKeys.add(e.code)}},true);
    window.addEventListener('keyup',e=>camKeys.delete(e.code),true);
  }
  function paint(dt=1/60){
    GRRoomView.draw(current,boxBounds,p,yaw,pitch,dt,talk)
  }
  const bindings={KeyW:'up',ArrowUp:'up',KeyA:'left',ArrowLeft:'left',KeyS:'down',ArrowDown:'down',KeyD:'right',ArrowRight:'right'};
  // Feed the existing follow camera and collision loop. Keep the street controls idle inside.
  const padMove={x:0,y:0},padLook={x:0,y:0};
  let jog=false,roomPad=false;
  function padClear(){
    padMove.x=padMove.y=padLook.x=padLook.y=0;jog=false;
  }
  function roomMode(on){
    padClear();
    if(!current||roomPad===on)return;
    roomPad=on;
    if(on){drag=null;camKeys.clear();keys.clear()}
    prompt.dataset.who='';
    const note=stage.querySelector('.gri-room span');
    note.textContent=on?'Left stick move  ·  Right stick look  ·  B / ○ exit':'WASD walk  /  Shift jog  /  Drag or Q and R to look  /  Esc exit';
    const labels=on?['A','←','→','A']:['E','Y','N','E'];
    stage.querySelectorAll('.gri-prompt kbd,.gri-talk kbd').forEach((b,i)=>b.textContent=labels[i]);
  }
  function roomInput(mask,edge,cmd,x,y,rx,ry,dead){
    if(!current)return false;
    roomMode(true);
    padClear();
    const back=edge&514,select=edge&1;
    const tools=stage.querySelector('.houseTools'),till=tools?.querySelector('section:not([hidden])'),pc=document.getElementById('millTerm');
    if(pc?.open||till){
      if(back){if(pc?.open)pc.close();else tools.firstElementChild.click();return true}
      const container=pc?.open?pc:till;
      const d=cmd&20480?-1:cmd&40960?1:0;
      if(!select&&!d)return false;
      const choices=Array.from(container.querySelectorAll('button')).filter(b=>!b.disabled&&b.getClientRects().length);
      const active=document.activeElement;
      const next=d?GRPadNav.step(choices,active,d):choices.includes(active)?active:choices[0];
      if(next){
        next.focus({preventScroll:true});next.scrollIntoView({block:'nearest',inline:'nearest'});
        if(!d&&select&&next===active){next.click();return !(pc?.open||tools?.querySelector('section:not([hidden])'))}
      }
      return false
    }
    if(talk){
      if(back){endTalk();return true}
      if(edge&16384)answer('yes');
      else if(edge&32768)answer('no');
      else if(select)advance();
      return !talk;
    }
    if(back){if(current.shop&&GRStores.terminal)GRStores.key('Escape');else close();return true}
    if((edge&4)&&tools){
      tools.firstElementChild.click();
      tools.querySelector('section:not([hidden]) button')?.focus({preventScroll:true});
      return true
    }
    if(current.shop){
      if(select||edge&4){GRStores.key(select?'KeyE':'KeyH');return true;}
    }else if(select&&startTalk())return true;
    GRPadNav.stick(x,y,dead,padMove);GRPadNav.stick(rx,ry,dead,padLook);
    if(mask&61440){
      padMove.x=Number(!!(mask&32768))-Number(!!(mask&16384));
      padMove.y=Number(!!(mask&8192))-Number(!!(mask&4096));
    }
    jog=!!(mask&1);
    return false
  }
  api.padInput=roomInput;
  api.padOff=()=>roomMode(false);


  function frame(t){
    if(globalThis.GRReloadGraphics||!current)return;
    const dt=Math.min(.06,(t-before)/1000||.016);before=t;
    if((current.shop&&GRStores.terminal)||document.getElementById('millTerm')?.open){
      keys.clear();camKeys.clear();p.vx=p.vz=p.speed=0;drag=null;
      raf=requestAnimationFrame(frame);return
    }
    const orbit=dt*2.27*(Number(camKeys.has('KeyR'))-Number(camKeys.has('KeyQ'))+padLook.x);
    if(!talk&&padLook.y)pitch=Math.max(-.48,Math.min(.47,pitch-padLook.y*dt*1.4));
    if(!talk&&orbit){roomFollow.pan(orbit);yaw+=orbit}
    const lr=Number(keys.has('right'))-Number(keys.has('left'))+padMove.x,fw=Number(keys.has('up'))-Number(keys.has('down'))-padMove.y;
    p.moving=false;p.step=0;
    if(talk&&talk.who){
      roomFollow.reset();p.vx=p.vz=p.speed=0;camKeys.clear();
      const x=talk.who.x-p.x,z=talk.who.z-p.z;
      const a=Math.atan2(x,-z);
      yaw+=Math.atan2(Math.sin(a-yaw),Math.cos(a-yaw))*(1-Math.exp(-dt*7));
      p.dir=[x,z];
    }else{
      if(!lr&&!fw)roomFollow.clear();
      const direction=(lr||fw)?roomFollow.aim(yaw,Math.atan2(lr,fw)):0;
      const dx=lr||fw?Math.sin(direction):0,dz=lr||fw?-Math.cos(direction):0;
      const pace=(jog||camKeys.has('ShiftLeft')||camKeys.has('ShiftRight')?3.41:1.59)*Math.min(1,Math.hypot(lr,fw));
      const steps=Math.max(1,Math.ceil(dt*60)),h=dt/steps;
      const rate=1-Math.exp(-h*(lr||fw?15.7:22));
      for(let i=0;i<steps;i++){
        p.vx+=(dx*pace-p.vx)*rate;p.vz+=(dz*pace-p.vz)*rate;
        if(Math.abs(p.vx)+Math.abs(p.vz)<.028){p.vx=p.vz=0;break}
        const a=p.x,b=p.z;
        if(!collides(current,a+p.vx*h,b))p.x+=p.vx*h;else p.vx=0;
        if(!collides(current,p.x,b+p.vz*h))p.z+=p.vz*h;else p.vz=0;
        p.step+=Math.hypot(p.x-a,p.z-b);
      }
      p.speed=p.step/Math.max(dt,.001);
      p.moving=p.speed>.115;
      if(lr||fw)p.dir=[dx,dz];
      yaw=roomFollow.step(yaw,Math.atan2(p.dir[0],-p.dir[1]),dt,p.moving,!!drag||!!orbit||!!padLook.y);
      if(roomFollow.settling)pitch*=Math.exp(-3.3*dt);
    }
    const here=locationAt(current,p.x,p.z)?.name||'Interior';
    if(here!==lastAnnounced){lastAnnounced=here;place.textContent=here}
    if(current.shop)GRStores.frame(document.hidden?0:dt);
    updatePrompt();paint(dt);raf=requestAnimationFrame(frame);
  }
  function resize(){if(current)GRRoomView.size()}


  // ---- v16.85: talking to someone in the room
  function updatePrompt(){
    if(!prompt)return;
    if(current?.shop){prompt.hidden=true;return;}
    const o=talk?null:nearPerson();
    prompt.hidden=!o;
    if(o&&prompt.dataset.who!==o.id){prompt.dataset.who=o.id;prompt.querySelector('span').textContent=(roomPad?'A / ×: talk to ':'E: talk to ')+o.name;}
  }
  function startTalk(){
    const o=nearPerson();if(!current||talk||!o)return false;
    const conv=o.line?{lines:[[o.name,o.line]]}:typeof api.onTalk==='function'?api.onTalk(inId,o.id):null;
    talk={who:o,lines:(conv?.lines||[[o.name,'…']]).slice(),i:0,ask:conv?.ask||null,answered:null};
    keys.clear();updatePrompt();showTalk();return true;
  }
  function showTalk(){
    if(!talk){panel.hidden=true;return;}
    panel.hidden=false;
    // The question is the last line: its answers show with it (v16.87; before, a Next press repeated it first).
    const asking=!!talk.ask&&!talk.answered&&talk.i>=talk.lines.length-1;
    const [who,text]=talk.lines[Math.min(talk.i,talk.lines.length-1)];
    panel.querySelector('strong').textContent=who.replace(/^the /,'The ');
    panel.querySelector('p').textContent=text;
    panel.querySelector('.gri-next').hidden=asking;
    for(const id of ['yes','no']){
      const b=panel.querySelector('[data-answer='+id+']'),a=talk.ask?.[id];
      b.hidden=!asking||!a;if(a)b.querySelector('span').textContent=a.label;
    }
    (asking?panel.querySelector('[data-answer=yes]'):panel.querySelector('.gri-next')).focus({preventScroll:true});
  }
  function advance(){
    if(!talk)return false;
    if(talk.ask&&!talk.answered&&talk.i>=talk.lines.length-1)return false; // waiting for an answer
    talk.i++;
    if(talk.i>=talk.lines.length)endTalk();else showTalk();
    return true;
  }
  function answer(id){
    if(!talk||talk.answered||talk.i<talk.lines.length-1||!talk.ask?.[id])return false;
    const a=talk.ask[id];talk.answered=id;
    if(typeof a.act==='function')a.act();
    talk.lines.push(...(a.lines||[]));talk.i++;
    if(talk.i>=talk.lines.length)endTalk();else showTalk();
    return true;
  }
  function endTalk(){talk=null;if(panel)panel.hidden=true;stage?.querySelector('.gri-exit')?.focus({preventScroll:true});updatePrompt();}
  // Enter or Space on a focused button press that button natively.
  const onButton=()=>document.activeElement?.tagName==='BUTTON'&&typeof stage.contains==='function'&&stage.contains(document.activeElement);
  function talkKey(e,down,native){
    if(!down||e.repeat)return true;
    if(e.code==='Escape'){endTalk();return true;}
    if(e.code==='KeyY')answer('yes');
    else if(e.code==='KeyN')answer('no');
    else if(e.code==='KeyE'||((e.code==='Enter'||e.code==='Space')&&!native))advance();
    return true;
  }
  function key(e,down){
    if(!current)return;
    if(current.shop){
      if(GRStores.terminal&&e.code!=='Escape'){e.stopImmediatePropagation();return;}
      if(['Escape','KeyE','KeyF','KeyH'].includes(e.code)){
        e.preventDefault();e.stopImmediatePropagation();
        if(down&&!e.repeat){keys.clear();GRStores.key(e.code);}
        return;
      }
    }
    const pc=document.getElementById('millTerm');
    if(pc?.open){
      keys.clear();camKeys.clear();
      if(e.code==='Escape'&&down){e.preventDefault();pc.close()}
      if(!['Tab','Enter','Space'].includes(e.code))e.stopImmediatePropagation();
      return
    }
    if(talk){
      // Everything except a native button press stays in the conversation.
      const native=(e.code==='Enter'||e.code==='Space')&&onButton();
      if(!native)e.preventDefault();
      talkKey(e,down,native);if(!native)e.stopImmediatePropagation();return;
    }
    if(e.code==='KeyE'&&down&&!e.repeat&&nearPerson()){e.preventDefault();e.stopImmediatePropagation();startTalk();return;}
    if(e.code==='Escape'&&down){e.preventDefault();e.stopImmediatePropagation();close();return;}
    if((e.code==='KeyE'||e.code==='KeyF')&&down&&!e.repeat&&Math.hypot(p.x-current.spawn[0],p.z-current.spawn[1])<1.17){e.preventDefault();e.stopImmediatePropagation();close();return;}
    if(e.code==='Tab')return;
    if(bindings[e.code]){e.preventDefault();if(down)keys.add(bindings[e.code]);else keys.delete(bindings[e.code]);}
    // Prevent exterior camera, weapons, vehicle, and radio shortcuts while inside.
    // Leave activation of the focused native button available to keyboard users.
    if(!((e.code==='Enter'||e.code==='Space')&&stage.contains(document.activeElement)&&document.activeElement.tagName==='BUTTON'))e.stopImmediatePropagation();
  }
  function mount() {
    stage=document.createElement('dialog');stage.className='gri';
    stage.setAttribute('aria-label','Walkable building interior');stage.tabIndex=-1;
    const style=document.createElement('style');style.textContent=`
    dialog.gri{box-sizing:border-box;position:fixed;inset:0;width:100%;height:100%;height:100dvh;max-width:none;max-height:none;min-width:0;min-height:0;margin:0;padding:0;border:0;overflow:hidden;background:#182022;color:#f3e3c7;font:15px/1.35 system-ui,sans-serif;touch-action:none}
    
    dialog.gri:not([open]){display:none} dialog.gri[open],dialog.gri::backdrop{background:transparent}
    body.inBuilding> :not(#gl):not(.gri):not(#grGraphicsLost){visibility:hidden!important}
    body.inBuilding #gl{display:block;visibility:visible!important}
    dialog.gri canvas{display:none}
    dialog.gri .gri-room{padding:9px 15px;background:#0a121acc;color:#f5eddc;border-radius:5px}
    .gri:has(.gri-talk:not([hidden]),.gri-prompt:not([hidden])) .gri-room{display:none}
    .gri[open] .gri-talk,.gri[open] .gri-prompt{bottom:max(20px,env(safe-area-inset-bottom))}
    @media(pointer:coarse),(max-width:700px){.gri[open] .gri-talk,.gri[open] .gri-prompt{bottom:126px}}
    .gri:focus{outline:0}
    
    .gri canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
    .gri-top{position:absolute;top:max(13px,env(safe-area-inset-top));left:max(13px,env(safe-area-inset-left));right:max(13px,env(safe-area-inset-right));display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
    .gri-title{min-width:0;border-left:3px solid #ddb679;padding:9px 11px;background:#171a1bdc;box-shadow:0 4px 15px #0005}
    .gri-title h2{font-size:clamp(16px,3vw,25px);margin:2px 0;font-weight:700;line-height:1.12;letter-spacing:.015em}
    .gri-title small{color:#e7c58e;text-transform:uppercase;letter-spacing:.1em;font:700 10px system-ui,sans-serif;display:block}.gri-title span{color:#a9aaa0;font-size:12px}
    .gri button{min-width:44px;min-height:44px;border:1px solid #807464;border-radius:7px;background:#232626ed;color:#f2dfbd;font:700 13px system-ui,sans-serif;padding:0 11px}
    .gri button:focus-visible{outline:2px solid #efcd98;outline-offset:2px}
    .gri-room{position:absolute;left:50%;bottom:max(17px,env(safe-area-inset-bottom));transform:translateX(-50%);text-align:center;white-space:nowrap;color:#d7c7ac;font-size:12px;pointer-events:none}
    .gri-room strong{font-size:15px;display:block;color:#f6d799;letter-spacing:.07em}.gri-pad{display:none}
    .gri-prompt{position:absolute;left:50%;bottom:max(64px,calc(env(safe-area-inset-bottom) + 64px));transform:translateX(-50%);display:flex;align-items:center;gap:9px;padding:5px 6px 5px 12px;background:#171a1be8;border-left:3px solid #ddb679;font:700 14px system-ui,sans-serif}
    .gri-talk{position:absolute;left:50%;bottom:max(64px,calc(env(safe-area-inset-bottom) + 64px));transform:translateX(-50%);width:min(560px,92vw);box-sizing:border-box;padding:11px 13px;background:#171a1bf2;border-left:3px solid #ddb679;box-shadow:0 4px 15px #0006}
    .gri-talk strong{display:block;color:#f6d799;font-size:13px;letter-spacing:.04em}.gri-talk p{margin:4px 0 9px;font-size:16px;line-height:1.4}
    .gri-talk .gri-answers{display:flex;flex-wrap:wrap;gap:7px;justify-content:flex-end}.gri-talk kbd,.gri-prompt kbd{margin-left:6px;color:#e7c58e;font:700 11px system-ui,sans-serif}
    .gri-prompt[hidden],.gri-talk[hidden],.gri-talk [hidden]{display:none}
    @media(pointer:coarse){.gri-talk kbd,.gri-prompt kbd{display:none}}
    @media(pointer:coarse),(max-width:700px){.gri-room{bottom:max(19px,env(safe-area-inset-bottom));left:auto;right:14px;transform:none;text-align:right}.gri-room span{display:none}.gri-pad{position:absolute;left:max(14px,env(safe-area-inset-left));bottom:max(14px,env(safe-area-inset-bottom));display:grid;grid-template-columns:repeat(3,45px);grid-template-rows:repeat(2,45px);gap:5px;touch-action:none}.gri button[data-go]{background:#202528e9}.gri button.held{background:#77613f}.gri-pad [data-go=up]{grid-column:2}}
    `;document.head.appendChild(style);
    stage.innerHTML='<canvas aria-label="Indoor floor and character"></canvas><div class="gri-top"><div class="gri-title"><small></small><h2></h2><span></span></div><button class="gri-exit" type="button" aria-label="Exit to street">Exit to street</button></div><div class="gri-room"><strong aria-live="polite"></strong><span>WASD walk · Shift jog &nbsp; / &nbsp; Drag or Q and R to look &nbsp; / &nbsp; Esc exit</span></div><div class="gri-pad" aria-label="Indoor touch controls"><button type="button" data-go="up" aria-label="Move up">▲</button><button type="button" data-go="left" aria-label="Move left">◀</button><button type="button" data-go="down" aria-label="Move down">▼</button><button type="button" data-go="right" aria-label="Move right">▶</button></div>';
    // v16.85: a talk prompt near someone, and the conversation box.
    prompt=document.createElement('div');prompt.className='gri-prompt';prompt.hidden=true;prompt.setAttribute('role','status');
    prompt.innerHTML='<span></span><button type="button" class="gri-talk-btn">Talk<kbd>E</kbd></button>';
    panel=document.createElement('div');panel.className='gri-talk';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Conversation');
    panel.innerHTML='<strong></strong><p aria-live="polite"></p><div class="gri-answers"><button type="button" data-answer="yes"><span></span><kbd>Y</kbd></button><button type="button" data-answer="no"><span></span><kbd>N</kbd></button><button type="button" class="gri-next">Next<kbd>E</kbd></button></div>';
    stage.append(prompt,panel);
    prompt.querySelector('button').addEventListener('click',startTalk);
    panel.querySelector('.gri-next').addEventListener('click',advance);
    for(const b of panel.querySelectorAll('[data-answer]'))b.addEventListener('click',()=>answer(b.dataset.answer));
    document.body.appendChild(stage);canvas=stage.querySelector('canvas');ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw new Error('Interior renderer unavailable');
    heading=stage.querySelector('.gri-title');place=stage.querySelector('.gri-room strong');
    stage.querySelector('.gri-exit').addEventListener('click',close);
    stage.addEventListener('cancel',e=>{e.preventDefault();close();});
    for(const b of stage.querySelectorAll('[data-go]')){
      const action=b.dataset.go;
      b.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();try{b.setPointerCapture(e.pointerId);}catch(_){ }keys.add(action);b.classList.add('held');});
      for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,e=>{e.stopPropagation();keys.delete(action);b.classList.remove('held');});
      b.addEventListener('keydown',e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();keys.add(action);}});
      b.addEventListener('keyup',e=>{if(e.code==='Space'||e.code==='Enter')keys.delete(action);});
    }
    viewControls();window.addEventListener('keydown',e=>key(e,true),true);window.addEventListener('keyup',e=>key(e,false),true);
    window.addEventListener('resize',resize);window.addEventListener('blur',()=>keys.clear());document.addEventListener('visibilitychange',()=>keys.clear());
  }
  api.shop=d=>open('store-'+d.shop.id,d);
  function open(id,shop=null) {
    if((!shop&&!api.has(id))||current)return false;
    if(!stage)mount();
    const themed=()=>globalThis.GRRapids?.estate?.room(id,rooms[id])||rooms[id];
    current=shop||themed();inId=id;savedFocus=document.activeElement;keys.clear();lastAnnounced='';before=0;
    Object.assign(p,{x:current.spawn[0],z:current.spawn[1],dir:[-1,-1],walk:0});
    heading.querySelector('small').textContent=current.tag;heading.querySelector('h2').textContent=current.name;heading.querySelector('span').textContent=current.label;

    boxBounds=bounds(current);roomFollow.reset();yaw=0;pitch=0;drag=null;camKeys.clear();p.vx=p.vz=p.step=p.speed=0;p.moving=false;p.dir=[0,-1];
    heading.querySelector('small').textContent=current.tag.split('/')[0].trim();
    heading.querySelector('span').hidden=true;
    try{
      if(!shop)globalThis.GRRapids?.estate?.furnish(id,stage,()=>{
        current=themed();boxBounds=bounds(current);GRRoomView.init(current,boxBounds,p);paint()
      });
      GRRoomView.init(current,boxBounds,p);stage.showModal();stage.focus({preventScroll:true});
      if(shop)GRStores.mount(stage,p);
      paint()}
    catch(err){console.error(err);current=null;inId='';GRRoomView.leave();if(stage.open)stage.close();return false}
    
    raf=requestAnimationFrame(frame);return true;
  }
  function close() {
    if(!current)return false;
    roomMode(false);
    const id=inId,shop=current.shop;talk=null;if(panel)panel.hidden=true;if(prompt)prompt.hidden=true;
    current=null;inId='';keys.clear();cancelAnimationFrame(raf);
    for(const b of stage.querySelectorAll('.held'))b.classList.remove('held');
    document.getElementById('millTerm')?.close();stage.querySelector('.houseTools')?.remove();GRRoomView.leave();camKeys.clear();stage.close();if(savedFocus?.isConnected)savedFocus.focus({preventScroll:true});
    if(shop)GRStores.leave(stage);else if(typeof api.onClose==='function')api.onClose(id);
    return true;
  }
  // Node test support, not exposed to the browser.
  if(typeof module==='object'&&module.exports)module.exports={rooms,collides,locationAt};
  else window.GRInteriors=api;
})();

