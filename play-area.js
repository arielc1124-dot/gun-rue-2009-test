// All positions are game metres. Only perimeter cells need exact polygon tests.
window.GRPlayArea=(()=>{
  const {outline,districts,warningMetres,safetyMargin,roadReturns,tiles,shore=[]}={"units":"metres, game X east and Z south","outline":[[-2560,1900],[-2642,1390],[-3110,1110],[-3085,770],[-2935,740],[-2780,688],[-2690,690],[-2660,-520],[-1890,-1520],[-480,-1940],[1180,-1920],[2270,-1670],[2960,-1100],[3410,-260],[3580,750],[3600,1590],[3100,2350],[2262,3140],[2262,5940],[4126,5940],[4126,5760],[9300,5760],[9300,10050],[4126,10050],[4126,6250],[1960,6250],[-1240,6250],[-1240,6700],[-2960,6700],[-2960,3540],[-2740,3540],[-2740,3390],[-1990,3390],[-1920,3433],[-1890,3430],[-2180,2650]],"districts":[{"id":"downtown","name":"Downtown","center":[400,390],"color":"#af966c"},{"id":"southwest","name":"Southwest","center":[-580,2650],"color":"#ad7e66"},{"id":"west","name":"West Side","center":[-1160,-655],"color":"#a79377"},{"id":"midtown","name":"Midtown / Heritage Hill","center":[1840,120],"color":"#ac8c91"},{"id":"eastown","name":"Eastown","center":[3110,1320],"color":"#8d9fb8"},{"id":"creston","name":"Creston / North End","center":[1230,-1500],"color":"#a8ad81"},{"id":"industrial","name":"Burton\u2013Division","center":[410,4010],"color":"#998b7f"},{"id":"zoo","name":"John Ball","center":[-2110,920],"color":"#81a48a"},{"id":"southeast","name":"28th Street","center":[3200,6095],"color":"#9a8c78","infill":false},{"id":"airport","name":"Ford Airport","center":[5800,7005],"color":"#8b9aa6","infill":false},{"id":"wyoming","name":"Wyoming","center":[-900,5200],"color":"#a08f72","infill":false}],"warningMetres":100,"safetyMargin":8,"view":[-2700,-1940,3600,4590],"roadReturns":[[-2598.0,23.4,725.55,1.81577],[3222.0,40.85,-458.0,-1.76819],[3327.0,42.2,-331.0,-1.5708],[-2445.0,32.3,-689.1,1.58746],[-2382.0,30.9,-784.85,1.88954],[-2403.0,32.25,-667.5,2.1045],[-2499.0,33.75,-559.0,1.5708],[-2293.9,0.0,2177.8,1.74648],[-1929.0,18.25,-1357.65,1.84303],[3035.0,38.55,2245.0,-1.5708],[3025.0,38.05,2315.0,-0.0],[2170.0,21.35,3771.0,-1.5708],[2133.0,21.1,3740.0,3.14159],[2958.0,37.35,-896.0,-2.9442],[-1949.0,19.05,-1314.0,2.2143],[556.0,15.15,6172.0,-0.1974],[557.0,15.3,6210.0,-0.0],[-1872.0,17.6,-1338.35,1.76131],[2188.0,25.05,3062.0,-0.1974],[2501.0,34.95,-1387.0,-3.14159],[2500.0,35.2,-1344.0,-2.9997],[2598.0,35.5,-1351.0,-1.5708],[2663.1,35.35,-1229.0,-3.12909],[2411.0,34.05,-1479.0,-1.5708],[-2534.0,5.6,1586.0,1.76819],[-2568.0,5.6,1584.0,1.76819],[2179.0,23.25,5949.0,-1.5708],[2218.0,23.1,5815.0,-1.5708],[2361.0,24.65,5994.0,3.14159],[-1107.0,4.85,-1670.0,3.14159],[2295.0,26.65,2996.0,0.0],[2294.0,26.95,2952.0,-0.1974],[3500.0,47.25,1579.0,-1.5708],[3543.0,47.65,1596.0,-0.0],[3556.0,48.35,1447.0,-1.5708],[-1823.0,15.4,-1468.0,3.14159],[3231.0,30.95,6001.0,3.14159],[3405.0,32.25,6002.0,3.14159],[3579.0,33.55,6003.0,3.14159],[3700.0,34.4,6010.0,2.9442],[3704.0,34.65,6189.0,-0.16515],[3927.0,35.95,6004.0,3.14159],[3929.0,36.0,6075.0,3.14159],[2172.0,21.05,3893.0,-1.5708],[1948.0,22.25,6176.0,-0.1974],[4101.0,37.15,6005.0,3.14159],[4103.0,37.2,6076.0,3.14159],[-103.0,0.0,-1833.0,-3.14159],[39.0,0.0,-1874.0,3.14159],[2134.0,20.25,4507.0,-1.5708],[2150.0,20.5,4716.0,-0.1974],[2184.0,20.7,4507.0,-1.5708],[2139.0,20.25,4384.9,-1.55413],[2182.0,20.65,4385.0,-1.5708],[2174.0,20.65,4635.0,-1.5708],[2260.0,24.3,6129.0,-0.16515],[2261.0,24.5,6211.0,-0.0],[2535.0,25.8,5996.0,-3.14159],[-2555.0,34.9,146.9,1.5608],[-2587.0,35.1,149.1,1.55413],[3125.0,39.9,-585.0,-1.5708],[3098.0,39.75,-584.0,-1.76819],[2644.0,27.05,6180.0,-0.1974],[2883.0,28.35,5999.0,-3.14159],[-2613.0,35.85,7.0,1.5708],[3166.0,30.8,6183.0,-0.16515],[-492.0,0.0,-1883.0,1.5708],[-548.0,0.0,-1846.0,-2.9442],[2137.0,20.7,3912.0,3.14159],[3514.0,33.3,6185.0,-0.16515],[2206.0,21.8,5279.0,-1.5708],[2199.0,21.5,5151.0,-1.5708],[-662.0,12.85,6168.0,-0.1974],[383.0,14.75,6210.0,0.0],[382.0,14.55,6172.0,-0.1974],[2950.0,36.95,2379.0,-1.5708],[2875.0,35.8,2460.0,-0.0],[1079.0,17.45,6211.0,0.0],[1078.0,17.3,6174.0,-0.1974],[2709.0,27.1,5997.0,3.14159],[3057.0,29.65,6000.0,3.14159],[2415.0,28.55,2913.0,-1.5708],[-2398.0,0.0,2045.1,1.58508],[-1010.0,12.55,6166.0,-0.1974],[2216.0,22.75,5681.0,-1.5708],[2736.0,35.45,-1222.0,-1.76819],[2827.0,35.2,-1112.0,3.14159],[-851.0,12.8,6192.0,-0.0],[2663.0,34.75,-1189.0,3.14159],[34.0,13.75,6172.0,-0.1974],[2158.0,23.75,3215.0,-1.5708],[2198.0,24.15,3218.0,-1.76819],[741.0,15.85,6185.0,-0.0],[904.0,16.5,6174.0,-0.1974],[905.0,16.65,6211.0,-0.0],[1426.0,19.1,6176.0,-0.1974],[1427.0,19.25,6213.0,-0.0],[2122.0,23.4,6178.0,-0.1974],[2992.0,29.5,6181.0,-0.16515],[3465.0,46.2,1712.0,-1.73595],[3365.0,44.95,1713.0,-1.5708],[-2584.0,34.75,-451.0,1.73844],[2138.0,20.45,4765.0,-1.5708],[-2576.65,33.0,286.35,1.33626],[1359.0,23.3,-1793.0,3.14159],[861.0,4.9,-1860.0,3.14159],[677.65,0.2,-1880.0,-2.90879],[633.4,0.1,-1854.0,-2.99715],[2129.0,20.6,3931.0,-1.5708],[-2016.0,21.55,-1174.0,1.3734],[-2056.0,22.1,-1173.0,1.5708],[2175.0,20.85,4017.0,-1.5708],[2212.0,22.4,5547.0,-1.5708],[2150.0,23.35,3280.0,-1.3734],[191.0,0.0,-1818.0,3.14159],[1191.1,20.5,-1845.65,-2.63176],[-251.0,0.0,-1827.0,3.14159],[2174.0,23.55,3281.0,-1.5708],[-399.0,0.0,-1846.0,3.14159],[-697.0,0.4,-1826.0,3.14159],[2210.0,22.05,5413.0,-1.5708],[-2581.0,34.0,-283.0,1.5708],[-2555.0,32.45,312.9,1.5583],[3045.0,38.5,-837.0,-1.5708],[1600.0,20.1,6176.0,-0.1974],[3068.0,39.8,-711.0,-1.5708],[2790.0,34.65,2513.0,-1.5708],[2704.0,33.35,2596.0,-0.1974],[-2146.0,24.8,-1038.0,1.3734],[2897.0,35.95,-1093.0,-1.5708],[2827.0,35.7,-1074.0,3.14159],[2140.9,20.4,4134.0,-0.02],[2470.0,26.0,6180.0,-0.1974],[3364.0,44.25,1845.0,-1.5708],[2128.0,22.3,3421.0,-0.0555],[2165.0,22.2,3525.0,-1.5708],[2131.0,21.65,3586.0,3.14159],[2190.0,20.9,4765.0,-1.5708],[3273.5,42.9,1910.75,-0.63903],[3226.0,41.3,-331.0,-1.5708],[2127.1,37.3,-1634.0,-3.12731],[2175.0,37.95,-1645.0,3.14159],[1548.9,28.2,-1763.0,-3.13159],[1519.1,28.6,-1735.0,3.13896],[1661.0,32.15,-1773.0,-1.5708],[1677.0,32.95,-1740.0,3.14159],[1244.0,24.0,-1770.0,-1.76819],[1357.0,24.7,-1749.0,3.14159],[2976.0,36.6,-963.0,-1.5708],[2892.0,36.4,-963.0,-1.5708],[-2187.0,25.35,-1037.0,1.5708],[-668.0,0.35,-1751.0,1.5708],[-809.0,1.5,-1743.0,3.14159],[-852.0,1.9,-1751.0,1.5708],[2158.0,21.05,5076.0,-0.1974],[-969.0,3.2,-1715.0,3.14159],[-2564.0,33.75,-284.0,1.3734],[-2620.0,25.4,640.0,1.3734],[-2612.0,29.05,479.0,1.5708],[-2602.0,34.65,-139.0,1.5708],[2641.0,32.45,2647.0,-1.5708],[2510.0,30.35,2781.0,-1.5708],[-1109.0,5.15,-1608.0,3.14159],[-2559.0,28.6,476.9,1.55413],[-2407.1,0.0,2006.1,1.9146],[2163.0,22.6,3439.0,-1.5708],[2177.0,20.7,4139.0,-1.5708],[2142.9,20.3,4254.0,-0.01428],[2168.0,20.55,4261.0,-1.5708],[-1245.1,6.45,-1671.0,-3.12493],[-1381.0,8.65,-1588.0,3.14159],[-1247.0,6.8,-1620.0,3.14159],[-1541.1,10.85,-1568.0,3.12731],[3222.0,41.95,1977.0,-1.5708],[2193.0,21.05,4893.0,-1.5708],[2156.0,20.9,4986.0,-0.1974],[-2437.2,0.0,1997.2,1.83705],[-2293.0,28.2,-917.0,1.5708],[3531.0,48.25,1315.0,-1.5708],[3200.0,40.95,2109.0,-1.5708],[2338.0,34.25,-1529.0,-2.97644],[2173.0,35.65,-1587.0,3.14159],[2005.0,36.65,-1626.0,-1.73595],[1833.0,35.6,-1693.0,-3.14159],[-2555.0,34.85,-141.9,1.52851],[3474.0,47.6,1315.0,-1.5708],[-2598.9,35.9,-2.0,2.87655],[-2600.0,12.25,1349.0,0.08314],[-2573.0,9.9,1449.0,1.5708],[2196.0,21.3,5021.0,-1.5708],[-2554.0,9.35,1450.0,1.76819],[-1665.0,13.1,-1493.0,3.14159],[-1822.0,15.2,-1486.0,-2.9442],[-2381.0,30.55,-815.0,1.76819],[-2290.1,29.55,-789.9,1.83248],[-2346.1,0.0,2168.0,1.73752],[2289.0,33.85,-1479.0,-1.5708],[3494.0,47.6,1447.0,-1.5708],[2123.0,36.3,-1613.0,-3.1166],[-2539.0,35.7,0.9,1.5608],[-1744.0,14.1,-1452.0,1.76819]],"tiles":["-4,0","-4,1","-4,2","-4,5","-3,-2","-3,-1","-3,0","-3,1","-3,2","-3,3","-3,4","-3,5","-3,6","-2,-2","-2,-1","-2,0","-2,1","-2,2","-2,3","-2,4","-2,5","-2,6","-1,-3","-1,-2","-1,-1","-1,0","-1,1","-1,2","-1,3","-1,4","-1,5","-1,6","0,-3","0,-2","0,-1","0,0","0,1","0,2","0,3","0,4","0,5","0,6","1,-3","1,-2","1,-1","1,0","1,1","1,2","1,3","1,4","1,5","1,6","2,-2","2,-1","2,0","2,1","2,2","2,3","2,4","2,5","2,6","3,-2","3,-1","3,0","3,1","3,2","3,5","3,6","4,5","4,6","4,7","4,8","4,9","4,10","5,5","5,6","5,7","5,8","5,9","5,10","6,5","6,6","6,7","6,8","6,9","6,10","7,5","7,6","7,7","7,8","7,9","7,10","8,5","8,6","8,7","8,8","8,9","8,10","9,5","9,6","9,7","9,8","9,9","9,10"],"shore":[31,32,33,34,35]};
  const coast=new Set(shore);
  const tileSet=new Set(tiles),grid=new Map(),size=128;
  const seg=outline.map(([x,z],i)=>{
    const [a,b]=outline[(i+1)%outline.length],dx=a-x,dz=b-z;
    return {x,z,dx,dz,len:dx*dx+dz*dz};
  });
  function exact(x,z){
    let inside=false;
    for(const s of seg)if((s.z>z)!==(s.z+s.dz>z)&&x<s.x+s.dx*(z-s.z)/s.dz)inside=!inside;
    return inside;
  }
  function edgeDistance(x,z,skipShore=false){
    let best=Infinity;
    for(let i=0;i<seg.length;i++){const s=seg[i];if(skipShore&&coast.has(i))continue;
      const u=Math.max(0,Math.min(1,((x-s.x)*s.dx+(z-s.z)*s.dz)/s.len));
      const a=x-s.x-u*s.dx,b=z-s.z-u*s.dz;
      best=Math.min(best,a*a+b*b);
    }
    return Math.sqrt(best);
  }
  function cellAt(x,z){
    const i=Math.floor(x/size),j=Math.floor(z/size);
    // A player's location can be imported from a much larger, previous world.
    if(Math.abs(i)>100||Math.abs(j)>100)return -1;
    const k=(i+100)*256+j+100;let flag=grid.get(k);
    if(flag===undefined){
      const cx=(i+.5)*size,cz=(j+.5)*size;
      flag=edgeDistance(cx,cz)>size*.708?(exact(cx,cz)?1:-1):0;
      grid.set(k,flag);
    }
    return flag;
  }
  function contains(x,z){
    if(!Number.isFinite(x)||!Number.isFinite(z))return false;
    const cell=cellAt(x,z);return cell===1||cell===0&&exact(x,z);
  }
  function district(x,z){
    let nearest=districts[0],best=Infinity;
    for(const d of districts){
      const dx=x-d.center[0],dz=z-d.center[1],distance=dx*dx+dz*dz;
      if(distance<best){best=distance;nearest=d;}
    }
    return nearest;
  }
  function roadPose(x,z){
    let chosen=roadReturns[0],best=Infinity;
    for(const point of roadReturns){
      const dx=point[0]-x,dz=point[2]-z,q=dx*dx+dz*dz;
      if(q<best){best=q;chosen=point;}
    }
    return {x:chosen[0],y:chosen[1],z:chosen[2],h:chosen[3],v:0};
  }
  function safePose(p){
    return !p||contains(p.x,p.z)?p:{...p,...roadPose(p.x,p.z)};
  }
  function arrival(starts,fallback,search){
    if(!search)return fallback;
    const name=new URLSearchParams(search).get('place');
    if(!name)return fallback;
    const index=starts.findIndex(p=>(p.name||p.n||'').toLowerCase().split(' - ')[0]===name.toLowerCase());
    return index>=0?index:fallback;
  }
  function startIndex(starts,name,pose){
    const saved=starts.findIndex(p=>(p.name||p.n)===name);
    if(saved>=0)return saved;
    let nearest=0,best=Infinity;
    starts.forEach((p,i)=>{
      const x=p.pos?p.pos[0]:p.x,z=p.pos?p.pos[2]:p.z,d=(x-pose.x)**2+(z-pose.z)**2;
      if(d<best){best=d;nearest=i;}
    });
    return nearest;
  }
  function notice(){
    const box=document.createElement('div');box.className='world-edge-notice';box.hidden=true;
    box.textContent='Road closed ahead';document.body.append(box);
    const veil=document.createElement('div');veil.className='world-edge-fade';veil.hidden=true;document.body.append(veil);
    return {box,veil};
  }
  function guard(){
    let ui=null,checkX=Infinity,checkZ=Infinity,moving=false,fadeUntil=-1;
    return (p,now,recover)=>{
      if(!Number.isFinite(p.x)||!Number.isFinite(p.z))return;
      if(fadeUntil>=0&&now>=fadeUntil){ui.veil.hidden=true;fadeUntil=-1;}
      if(!contains(p.x,p.z)){
        if(!ui)ui=notice();
        ui.veil.hidden=false;fadeUntil=now+380;
        recover(roadPose(p.x,p.z));checkX=Infinity;
      }
      if((p.x-checkX)**2+(p.z-checkZ)**2<9)return;
      checkX=p.x;checkZ=p.z;
      const near=edgeDistance(p.x,p.z,true)<=warningMetres;   // no road closes at the lake shore
      if(near!==moving){if(!ui)ui=notice();ui.box.hidden=!near;moving=near;}
    };
  }
  // Grid cells beyond the outline never supply a floor or navigable water layer.
  function maskGrid(g,cs,nlay){
    if(!g||!g.W)return;
    const west=g.x0,north=g.z0,east=west+g.W*cs,south=north+g.H*cs;
    const cx=(west+east)/2,cz=(north+south)/2;
    if(contains(cx,cz)&&edgeDistance(cx,cz)>Math.hypot(east-west,south-north)/2+cs)return;
    for(let j=0;j<g.H;j++){
      const z=north+(j+.5)*cs,events=[];
      for(const s of seg)if((s.z>z)!==(s.z+s.dz>z))events.push(s.x+(z-s.z)*s.dx/s.dz);
      events.sort((a,b)=>a-b);
      let cursor=0;
      for(let n=0;n<=events.length;n+=2){
        const stop=n<events.length?Math.max(0,Math.min(g.W,Math.ceil((events[n]-west)/cs-.5))):g.W;
        if(stop>cursor){const a=j*g.W+cursor,b=j*g.W+stop;g.L.fill(-32768,a*nlay,b*nlay);g.water.fill(0,a,b);}
        if(n+1<events.length)cursor=Math.max(0,Math.min(g.W,Math.ceil((events[n+1]-west)/cs-.5)));
      }
    }
  }
  // Cull only triangles whose complete bounds lie beyond the outer scenery strip.
  // Faces crossing the boundary remain available for seamless terrain and tall structures.
  function trim(ch){
    const indices=ch.idx,verts=ch.pos,s=ch.hdr.scale,[ox,oz]=ch.hdr.origin;
    const pad=85;
    let k=0;
    for(let j=0;j<indices.length;j+=3){
      const a=indices[j]*3,b=indices[j+1]*3,c=indices[j+2]*3;
      const ax=verts[a],bx=verts[b],cx=verts[c],az=verts[a+2],bz=verts[b+2],cz=verts[c+2];
      const loX=Math.min(ax,bx,cx),hiX=Math.max(ax,bx,cx),loZ=Math.min(az,bz,cz),hiZ=Math.max(az,bz,cz);
      const x=(loX+hiX)*.5*s+ox,z=(loZ+hiZ)*.5*s+oz;
      if(!contains(x,z)&&edgeDistance(x,z)>Math.hypot(hiX-loX,hiZ-loZ)*s*.5+pad)continue;
      indices[k++]=indices[j];indices[k++]=indices[j+1];indices[k++]=indices[j+2];
    }
    ch.idx=indices.subarray(0,k);
  }
  return {outline,districts,warningMetres,safetyMargin,contains,edgeDistance,district,roadPose,safePose,arrival,startIndex,guard,maskGrid,trim,hasTile:(i,j)=>tileSet.has(i+','+j)};
})();
