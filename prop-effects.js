// Fixtures use the same city transforms in both renderers. The simulation owns damage and age.
const GRPropEffects = (() => {
  const variants=['hydrant','mailbox','plamp','blamp','hwlight'];
  // v16.92: wooden utility poles go down too (kind lamp), and the street packs' own poles (packpole, scripts/pack_poles_page.js)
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
  // v16.92: poles too. A lamp post, a utility pole, a sign post struck at its break speed or faster goes down and the car
  // keeps 70% of its speed into it; it takes damage with the speed, up to a fifth of its 1000 at 45 m/s (100 mph), part
  // of it through the drive's own crash rule for the speed it lost (harm is the rest, for the page to apply).
  const GIVE_KEEP={fence:.8,lamp:.7,sign:.82};
  const crashPart=s=>s<4?0:Math.min(270,Math.pow(s-3.6,1.36)*2.4)*.55;
  function record(c){return c?.fxVariant?hoodRecord(c):c?.packPole?c.packPole:c?.fence&&Number.isFinite(c.sx)?fenceRecord(c):null;}
  function giveWay(hit,info,heading){
    const c=hit?.object,f=state();if(!f||!c||typeof c!=='object')return null;
    const p=record(c);
    if(!p||!(p.kind in GIVE_KEEP)||f.broken(p.id))return null;
    const v=-(info?.incoming||0);if(!(v>=(GRContent.props[p.kind]?.speed??Infinity)))return null;
    if(!f.break(p,heading))return null;
    const keep=GIVE_KEEP[p.kind],dv=v*(1-keep),harm=p.kind==='fence'?0:Math.max(0,200*Math.min(1,v/45)**1.4-crashPart(dv));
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
      const a=animation*Math.PI*.47,u=Math.sin(a),v=Math.cos(a),H=Math.max(.8,Math.min(3,p.top||2));
      const pt=(h,side=0)=>loc(.08+u*h,.06+v*h,side);
      prism(loc(0,0),loc(.03,.12),.06,.045,steel);
      prism(pt(.12),pt(H),.04,.034,steel);
      const plate=(h0,h1,w,color)=>{const q=[pt(h0,-w),pt(h0,w),pt(h1,w),pt(h1,-w)];
        triangle(q[0],q[1],q[2],color);triangle(q[0],q[2],q[3],color);triangle(q[2],q[1],q[0],color,.7);triangle(q[3],q[2],q[0],color,.7);};
      if(p.variant==='ssign')plate(H-.62,H,.31,[.70,.10,.08]);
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
    const vert='#version 300 es\nuniform highp sampler2D uGrLift; float grLiftAt(vec2 xz){ ivec2 n=textureSize(uGrLift,0); if(n.x<2)return 0.; vec2 f=clamp((xz-vec2(-3120.0,-2360.0))*0.025,vec2(0.),vec2(n)-1.001); ivec2 i=ivec2(f); vec2 a=f-vec2(i); float h10=texelFetch(uGrLift,i+ivec2(1,0),0).r,h01=texelFetch(uGrLift,i+ivec2(0,1),0).r; if(a.x+a.y<1.){ float h00=texelFetch(uGrLift,i,0).r; return h00+(h10-h00)*a.x+(h01-h00)*a.y; } float h11=texelFetch(uGrLift,i+ivec2(1,1),0).r; return h11+(h01-h11)*(1.-a.x)+(h10-h11)*(1.-a.y); } vec4 grL(vec4 w){ float h=grLiftAt(w.xz); w.y+=h; return w; } layout(location=0) in vec3 pos;layout(location=1) in vec3 rgb;uniform mat4 vp;uniform float light;out vec3 col;void main(){gl_Position=vp*grL(vec4(pos,1.));col=rgb*light;}';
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
