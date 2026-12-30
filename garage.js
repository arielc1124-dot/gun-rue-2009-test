// Load on demand. Reuse the game's own triangle soup and layer numbers.
(()=>{
 const $=id=>document.getElementById(id),dialog=$('studio'),canvas=$('spinCar');
 const catalog=[
   ['fullsize',"Polvo’s sedan",'1993  /  Sedan',[30]],
   ['coupe','Sable GT','1998  /  Sport coupe',[32,35,33]],
   ['sunset','Sunset 400','1972  /  Muscle',[33,35,36,32]],
   ['compact','Comet RS','2006  /  Hot hatch',[36,32,33]],
   ['trail','Northline 4x4','2003  /  SUV',[35,37,32]],
   ['pickup','Forge 150','2004  /  Pickup',[33,34,36]],
   ['estate','Fenwick LX','2001  /  Estate',[37,34,36]],
   ['breeze','Breeze SE','2005  /  V6',[34,37,32,36]]
 ];
 const colors={30:['Onyx','15181e'],32:['Lake','174951'],33:['Cherry','8c3025'],34:['Silver','a3afb0'],35:['Carbon','212531'],36:['Sand','e0cba2'],37:['Indigo','374b75']};
 const key='gr2009.garage.24';
 let saved=null;
 try{saved=JSON.parse(localStorage.getItem(key))}catch{}
 let index=0,layer=30,render=null,loading=false,angle=1.02,drag=null,frame,last=0,cool=0;
 function restore(){
   index=Math.max(0,catalog.findIndex(row=>row[0]===saved?.name));
   const paints=catalog[index][3];
   layer=paints.includes(saved?.layer)?saved.layer:paints[0];
   $('skyMode').value=saved?.sky||'default';
   if(!$('skyMode').value)$('skyMode').value='default';
   $('garageChoice').textContent=catalog[index][1]+'  ›';
 }
 restore();
 window.GRLoadout=params=>{
   if(!saved)return;
   params.set('vehicle',saved.name);params.set('paint',saved.layer);
   if(saved.sky!=='default')params.set('sky',saved.sky);
 };
 function choose(){
   const [,model,era,paints]=catalog[index];
   $('modelTag').textContent=model;$('yearTag').textContent=era;
   $('lotNumber').textContent='0'+(index+1)+' / 08';
   $('colorName').textContent=colors[layer][0];$('paints').replaceChildren();
   paints.forEach(id=>{
     const b=document.createElement('button');b.style.backgroundColor='#'+colors[id][1];
     b.title=colors[id][0];b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',id===layer);
     b.onclick=()=>{layer=id;choose();$('paints').querySelector('[aria-pressed=true]').focus({preventScroll:true})};
     $('paints').append(b);
   });
   render?.(catalog[index][0],layer,angle);
 }
 function move(n){
   index=(index+catalog.length+n)%catalog.length;layer=catalog[index][3][0];angle=1.02;cool=performance.now()+900;choose();
 }
 $('prevCar').onclick=()=>move(-1);$('nextCar').onclick=()=>move(1);
 $('dismiss').onclick=()=>dialog.close();
 $('equip').onclick=()=>{
   saved={name:catalog[index][0],layer,sky:$('skyMode').value};
   try{localStorage.setItem(key,JSON.stringify(saved))}catch{}
   restore();dialog.close();
 };
 dialog.onkeydown=e=>{
   if(e.target.tagName==='SELECT')return;
   if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();move(e.key==='ArrowRight'?1:-1)}
 };
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,angle]};
 canvas.onpointermove=e=>{if(drag){angle=drag[1]+(e.clientX-drag[0])*.016;render?.(catalog[index][0],layer,angle)}};
 canvas.onlostpointercapture=()=>{drag=null;cool=performance.now()+2400};
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 function tick(t){
   if(!dialog.open)return;
   frame=requestAnimationFrame(tick);
   if(t-last<32)return;
   if(!drag&&!reduced.matches&&cool<t){angle+=Math.min(75,t-last)*.00031;render?.(catalog[index][0],layer,angle)}
   last=t;
 }
 $('garage').onclick=async()=>{
   restore();dialog.showModal();angle=1.02;cool=performance.now()+1300;choose();
   frame=requestAnimationFrame(tick);
   if(render||loading)return;
   loading=true;
   try{
     const response=await fetch('city3/cars.json.dat');
     const bytes=new Uint8Array(await response.arrayBuffer());
     const payload=bytes[0]===31&&bytes[1]===139?new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')):bytes;
     const {models}=await new Response(payload).json();
     const pic=await createImageBitmap(await (await fetch('tex/finish-onyx-1024.webp')).blob());
     render=preview(models,pic);pic.close();$('spinHint').textContent='Drag to rotate';
     if(dialog.open)choose();
   }catch(err){$('spinHint').textContent='Preview unavailable · Selection still works';console.warn('Garage preview',err)}
   finally{loading=false}
 };
 dialog.onclose=()=>{drag=null;cancelAnimationFrame(frame)};
 new ResizeObserver(()=>{if(dialog.open)render?.(catalog[index][0],layer,angle)}).observe(canvas);
 function preview(models,pic){
   const g=canvas.getContext('webgl2',{antialias:true,alpha:true});
   if(!g)throw Error('WebGL2 required');
   const program=g.createProgram();
   const shader=(type,source)=>{
     const s=g.createShader(type);g.shaderSource(s,'#version 300 es\n'+source);g.compileShader(s);
     if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));
     g.attachShader(program,s);
   };
   shader(g.VERTEX_SHADER,`
   layout(location=0) in vec3 p;
   layout(location=1) in vec2 st;
   uniform vec4 turn;
   uniform float scale;
   out vec3 v;
   out vec2 uv;
   void main(){
     vec3 a=vec3(turn.x*p.x-turn.y*p.z,p.y-turn.w,turn.y*p.x+turn.x*p.z);
     v=vec3(a.x,.96*a.y-.28*a.z,.28*a.y+.96*a.z);
     uv=st;
     float inv=1.-v.z*.078;
     gl_Position=vec4(v.x*scale/turn.z,v.y*scale-.08*inv,-v.z*.19,inv);
   }`);
   shader(g.FRAGMENT_SHADER,`
   precision highp float;
   in vec2 uv;
   in vec3 v;
   uniform vec3 paint;
   uniform bool own;
   uniform sampler2D sheet;
   out vec4 frag;
   const vec3 parts[12]=vec3[](vec3(0),vec3(.16,.17,.19),vec3(.19,.3,.34),vec3(.075),vec3(.39),vec3(.76),vec3(.75,.05,.07),vec3(.97,.56,.2),vec3(1,.95,.82),vec3(.88),vec3(.12),vec3(.93));
   void main(){
     int k=clamp(int(uv.x*16.),0,11);
     vec4 texel=texture(sheet,uv);
     vec3 col=own?texel.rgb:(k==0?paint:parts[k]);
     float gloss=own?texel.a:(k==2?.74:k==0?.58:k==5?.65:.08);
     vec3 n=normalize(cross(dFdx(v),dFdy(v)));
     vec3 eye=normalize(vec3(0,0,12.8)-v);
     if(dot(n,eye)<0.)n=-n;
     vec3 ray=reflect(-eye,n);
     float key=max(0.,dot(n,normalize(vec3(-.6,1.,.44))));
     vec3 sky=mix(vec3(.15,.17,.21),vec3(.68,.84,1.),smoothstep(-.28,.39,ray.y));
     sky+=vec3(.88,.55,.28)*pow(max(0.,1.-abs(ray.y-.19)),16.);
     vec3 c=col*(.69+.72*key+.17*n.y)+gloss*sky*(.22+.53*pow(1.-max(0.,dot(n,eye)),3.));
     c+=gloss*.54*smoothstep(.946,.957,ray.y)*(1.-smoothstep(.966,.98,ray.y));
     c+=.18*vec3(1.,.64,.32)*pow(max(0.,n.x),4.);
     frag=vec4(c,1.);
   }`);
   g.linkProgram(program);
   if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(program));
   g.useProgram(program);g.enable(g.DEPTH_TEST);g.bindTexture(g.TEXTURE_2D,g.createTexture());
   g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,pic);g.generateMipmap(g.TEXTURE_2D);
   const buffers=[g.createBuffer(),g.createBuffer()];
   const [turn,scale,paint,own]=['turn','scale','paint','own'].map(k=>g.getUniformLocation(program,k));
   let active='';
   return (name,id,yaw)=>{
     const m=models[name],w=Math.round(canvas.clientWidth*Math.min(2,devicePixelRatio)),h=Math.round(canvas.clientHeight*Math.min(2,devicePixelRatio));
     if(!w||!h)return;
     if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;g.viewport(0,0,w,h)}
     if(active!==name){
       if(id!==30&&!m.rims)addWheels(m);
       [m.pos,m.uv].forEach((a,i)=>{
         g.bindBuffer(g.ARRAY_BUFFER,buffers[i]);g.bufferData(g.ARRAY_BUFFER,new Float32Array(a),g.STATIC_DRAW);
         g.vertexAttribPointer(i,3-i,g.FLOAT,false,0,0);g.enableVertexAttribArray(i);
       });
       active=name;
     }
     g.uniform4f(turn,Math.cos(yaw),Math.sin(yaw),w/h,m.max[1]*.49);
     g.uniform1f(scale,Math.min(.438,1.37*w/h/(m.max[2]-m.min[2])));
     g.uniform3fv(paint,colors[id][1].match(/../g).map(v=>parseInt(v,16)/255));g.uniform1i(own,id===30);
     g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);g.drawArrays(g.TRIANGLES,0,m.pos.length/3);
   };
 }
 // Use the bounds of each wheel in the source mesh for its five-spoke rim.
 function addWheels(m){
   const wheels=Array.from({length:4},()=>({lo:[10,10,10],hi:[-10,-10,-10]}));
   for(const face of m.wheelFaces||[]){
     const first=(Math.abs(face)-1)*9;
     for(let t=first;t<first+9;t+=3){
       const v=m.pos.slice(t,t+3),wheel=wheels[(v[0]>0?1:0)+(v[2]<0?2:0)];
       for(let a=0;a<3;a++){wheel.lo[a]=Math.min(wheel.lo[a],v[a]);wheel.hi[a]=Math.max(wheel.hi[a],v[a])}
     }
   }
   wheels.forEach(({lo,hi},j)=>{
     if(hi[1]<=lo[1])return;
     const sign=j%2?1:-1,edge=sign>0?hi[0]:lo[0],r=(hi[1]-lo[1])*.5;
     function at(a,d,out){return [edge+sign*out,(lo[1]+hi[1])*.5+Math.cos(a)*r*d,(lo[2]+hi[2])*.5+Math.sin(a)*r*d]}
     function tri(a,b,c){
       m.pos.push(...a,...b,...c);
       for(let i=0;i<3;i++)m.uv.push(5.5/16,.5);
     }
     for(let k=0;k<30;k++){
       const a=k*Math.PI/15,b=(k+1)*Math.PI/15;
       tri(at(a,.64,.018),at(b,.64,.018),at(b,.52,.01));
       tri(at(a,.64,.018),at(b,.52,.01),at(a,.52,.01));
       tri(at(a,.21,.024),at(b,.21,.024),at(0,0,.034));
       if(k%6===0){
         tri(at(a,.53,.016),at(b,.53,.016),at(b,.15,.027));
         tri(at(a,.53,.016),at(b,.15,.027),at(a,.15,.027));
       }
     }
   });
   m.rims=true;
 }
})();
