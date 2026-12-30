// A streamed-out tile must not be retained by a delayed map overlay image.
const GRRadarImages = (() => {
  const subscriptions = new WeakMap();
  function wait(tile, image, paint) {
    let pending = subscriptions.get(tile);
    if (!pending) { pending=new Set(); subscriptions.set(tile,pending); }
    function detach() {
      image.removeEventListener('load',success);
      image.removeEventListener('error',detach);
      pending.delete(detach);
      if (!pending.size) subscriptions.delete(tile);
    }
    function success() { detach(); paint(); }
    pending.add(detach);
    image.addEventListener('load',success);
    image.addEventListener('error',detach);
  }
  function release(tile) {
    const pending = subscriptions.get(tile);
    if (pending) for (const detach of pending) detach();
  }
  return { wait, release };
})();
globalThis.GRRadarImages = GRRadarImages;

;/* @street-part hall-roads.js */
globalThis.GRHallRoads=GRData.get('hall-roads');

;/* @street-part roosevelt-road-runtime.js */
globalThis.GRRooseveltRoads=(()=>{
  const data={"tiles":["t_-2_2.txt","t_-2_3.txt","t_-1_2.txt","t_-1_3.txt"],"names":["Hall Street school access","Hall St SW","Godfrey Ave SW","Grandville Ave SW","Clyde Park Ave SW","Chicago Dr SW","Century Ave SW","E Cres SW","E Svc Rd SW","Roosevelt Ave SW","Roy Ave SW","Ritzema Ct SW","Shamrock St SW","Liberty St SW","Olympia St SW","Stolpe St SW","Tulip St SW","Naylor St SW","Coate Ct SW","High St SW","Cordelia St SW","Vries St SW","Crofton St SW","Hogan St SW","Lynch St SW","London St SW","Griggs St SW","Van Raalte Dr SW","Van Raalte Ct SW","Roosevelt neighborhood grounds","Roosevelt local access"],"rules":{"oneWay":{"12088":1,"12089":1,"12090":1,"12091":-1,"12092":-1,"12093":1,"12094":1,"12095":1,"12096":-1,"12097":-1,"12098":-1,"12099":-1,"12104":1,"12105":-1,"12111":1,"12149":1,"12150":1,"12151":1,"12152":1,"12153":1,"12154":1,"12155":1,"12156":1,"12157":1,"12158":1,"12159":1,"12160":1,"12161":1,"12193":1,"12194":1},"laneOffsets":{"12088":0,"12089":0,"12090":0,"12091":0,"12092":0,"12093":0,"12094":0,"12095":0,"12096":0,"12097":0,"12098":0,"12099":0,"12104":0,"12105":0,"12111":0,"12149":0,"12150":0,"12151":0,"12152":0,"12153":0,"12154":0,"12155":0,"12156":0,"12157":0,"12158":0,"12159":0,"12160":0,"12161":0,"12193":0,"12194":0},"sharedNodes":[[-3238,4,25990],[-4400,4,28315],[-4415,4,28420],[-4841,8,31619],[-2570,4,24246],[-2738,4,25012]]},"edges":[[-939.9,2717.2,-933.2,2723.3,3.9],[-933.2,2723.3,-930.3,2732.2,3.9],[-930.3,2732.2,-936.0,2748.4,3.9],[-936.0,2748.4,-941.7,2758.3,3.9],[-941.7,2758.3,-948.3,2771.4,3.9],[-948.3,2771.4,-967.4,2796.2,3.9],[-967.4,2796.2,-970.0,2805.3,3.9],[-970.0,2805.3,-968.5,2812.4,3.9],[-968.5,2812.4,-965.6,2819.1,3.9],[-965.6,2819.1,-946.6,2823.2,3.9],[-946.6,2823.2,-938.5,2819.5,3.9],[-938.5,2819.5,-934.9,2813.2,3.9],[-934.9,2813.2,-918.7,2776.7,3.9],[-918.7,2776.7,-914.8,2764.1,3.9],[-914.8,2764.1,-905.5,2749.2,3.9],[-905.5,2749.2,-895.2,2738.3,3.9],[-895.2,2738.3,-879.7,2728.2,3.9],[-879.7,2728.2,-860.6,2719.9,3.9],[-860.6,2719.9,-842.0,2718.3,3.9],[-1700.0,2697.6,-1659.4,2698.1,8.5],[-1659.4,2698.1,-1540.2,2700.4,8.5],[-1540.2,2700.4,-1510.7,2701.4,8.5],[-1510.7,2701.4,-1502.5,2701.6,8.5],[-1502.5,2701.6,-1464.2,2702.7,8.5],[-1464.2,2702.7,-1307.5,2707.8,8.5],[-1307.5,2707.8,-1198.4,2711.0,8.5],[-1198.4,2711.0,-1186.2,2711.4,8.5],[-1186.2,2711.4,-1142.2,2712.2,8.5],[-1142.2,2712.2,-1109.8,2712.8,8.5],[-1109.8,2712.8,-1104.0,2712.9,8.5],[-1104.0,2712.9,-1098.5,2713.0,8.5],[-1098.5,2713.0,-978.7,2716.1,8.5],[-978.7,2716.1,-947.6,2717.0,8.5],[-947.6,2717.0,-939.9,2717.2,8.5],[-939.9,2717.2,-842.0,2718.3,8.5],[-842.0,2718.3,-836.0,2718.5,8.5],[-836.0,2718.5,-816.2,2719.4,8.5],[-816.2,2719.4,-761.8,2721.1,8.5],[-761.8,2721.1,-661.0,2723.0,8.5],[-661.0,2723.0,-657.2,2723.4,8.5],[-657.2,2723.4,-557.0,2725.0,8.5],[-978.7,2716.1,-987.7,2733.7,6.5],[-987.7,2733.7,-1077.2,2870.9,6.5],[-1077.2,2870.9,-1089.9,2890.9,6.5],[-1089.9,2890.9,-1097.4,2902.5,6.5],[-1097.4,2902.5,-1107.2,2917.4,6.5],[-1107.2,2917.4,-1151.0,2984.5,6.5],[-1151.0,2984.5,-1160.2,2997.1,6.5],[-1160.2,2997.1,-1206.9,3042.5,6.5],[-1206.9,3042.5,-1211.8,3048.9,6.5],[-1211.8,3048.9,-1217.5,3052.9,6.5],[-1217.5,3052.9,-1245.0,3072.2,6.5],[-1245.0,3072.2,-1340.1,3142.0,6.5],[-1340.1,3142.0,-1373.9,3166.1,6.5],[-1373.9,3166.1,-1395.6,3181.4,6.5],[-1395.6,3181.4,-1483.7,3245.0,6.5],[-1483.7,3245.0,-1525.6,3274.8,6.5],[-1525.6,3274.8,-1688.8,3392.9,6.5],[-761.8,2721.1,-805.8,2826.6,7.35],[-805.8,2826.6,-807.0,2829.6,7.35],[-807.0,2829.6,-825.1,2874.2,7.35],[-825.1,2874.2,-838.5,2908.4,7.35],[-838.5,2908.4,-844.7,2922.5,7.35],[-844.7,2922.5,-867.5,2979.0,7.35],[-867.5,2979.0,-874.1,2995.3,7.35],[-874.1,2995.3,-895.4,3045.5,7.35],[-895.4,3045.5,-904.4,3066.1,7.35],[-904.4,3066.1,-921.5,3107.1,7.35],[-921.5,3107.1,-929.2,3124.6,7.35],[-929.2,3124.6,-952.7,3180.3,7.35],[-952.7,3180.3,-960.6,3199.0,7.35],[-960.6,3199.0,-977.4,3239.1,7.35],[-977.4,3239.1,-983.2,3251.7,7.35],[-983.2,3251.7,-988.9,3262.3,7.35],[-988.9,3262.3,-1010.9,3281.3,7.35],[-1010.9,3281.3,-1046.2,3304.2,7.35],[-1046.2,3304.2,-1066.4,3315.8,7.35],[-1066.4,3315.8,-1069.4,3317.5,7.35],[-1069.4,3317.5,-1086.8,3325.6,7.35],[-1085.8,3363.9,-1084.0,3428.8,7.7],[-1084.0,3428.8,-1080.1,3530.2,7.7],[-1080.1,3530.2,-1078.2,3588.3,7.7],[-1078.2,3588.3,-1077.0,3627.2,7.7],[-1077.0,3627.2,-1074.4,3699.4,7.7],[-1074.4,3699.4,-1071.7,3766.3,7.7],[-1071.7,3766.3,-1071.3,3776.5,7.7],[-1085.8,3363.9,-1086.8,3325.6,7.5],[-1086.8,3325.6,-1109.0,3334.9,7.5],[-1109.0,3334.9,-1129.5,3343.9,7.5],[-1129.5,3343.9,-1152.9,3352.8,7.5],[-1152.9,3352.8,-1164.6,3358.0,7.5],[-1164.6,3358.0,-1187.0,3366.0,7.5],[-1187.0,3366.0,-1213.6,3374.6,7.5],[-1213.6,3374.6,-1228.6,3378.1,7.5],[-1228.6,3378.1,-1265.4,3384.8,7.5],[-1265.4,3384.8,-1295.2,3387.4,7.5],[-1295.2,3387.4,-1346.9,3388.9,7.5],[-1346.9,3388.9,-1400.4,3389.3,7.5],[-1400.4,3389.3,-1410.6,3389.7,7.5],[-1410.6,3389.7,-1421.6,3389.6,7.5],[-1421.6,3389.6,-1596.1,3391.3,7.5],[-1596.1,3391.3,-1688.8,3392.9,7.5],[-513.2,3124.3,-513.3,3124.7,5.35],[-513.3,3124.7,-537.5,3200.2,5.35],[-537.5,3200.2,-550.0,3238.6,5.35],[-550.0,3238.6,-560.2,3269.9,5.35],[-560.2,3269.9,-584.2,3345.3,5.35],[-584.2,3345.3,-603.6,3414.8,5.35],[-603.6,3414.8,-610.4,3439.2,5.35],[-610.4,3439.2,-630.1,3530.3,5.35],[-630.1,3530.3,-640.7,3591.8,5.35],[-640.7,3591.8,-644.1,3611.2,5.35],[-644.1,3611.2,-647.5,3636.7,5.35],[-647.5,3636.7,-654.8,3704.7,5.35],[-654.8,3704.7,-656.5,3721.7,5.35],[-656.5,3721.7,-663.0,3786.8,5.35],[-1540.2,2700.4,-1534.2,2773.5,4.35],[-1534.2,2773.5,-1523.9,2852.0,4.35],[-1523.9,2852.0,-1522.7,2871.8,4.35],[-1522.7,2871.8,-1526.5,2887.7,4.35],[-1526.5,2887.7,-1544.4,2949.5,4.35],[-1544.4,2949.5,-1558.3,2992.7,4.35],[-1558.3,2992.7,-1562.2,3000.0,4.35],[-1675.0,2917.8,-1608.2,2974.0,4.35],[-1608.2,2974.0,-1596.4,2983.0,4.35],[-1596.4,2983.0,-1574.6,2996.1,4.35],[-1574.6,2996.1,-1562.2,3000.0,4.35],[-988.9,3262.3,-985.8,3337.9,4.75],[-985.8,3337.9,-985.7,3380.2,4.75],[-985.7,3380.2,-988.7,3429.0,4.75],[-853.1,3339.5,-853.8,3433.2,5.15],[-825.1,2874.2,-977.6,2872.2,4.300000000000001],[-487.9,2821.2,-497.8,2829.0,4.85],[-497.8,2829.0,-501.5,2831.2,4.85],[-501.5,2831.2,-502.3,2831.7,4.85],[-502.3,2831.7,-507.3,2833.3,4.85],[-507.3,2833.3,-516.7,2833.7,4.85],[-516.7,2833.7,-609.6,2831.6,4.85],[-609.6,2831.6,-797.0,2826.8,4.85],[-797.0,2826.8,-805.8,2826.6,4.85],[-805.8,2826.6,-806.5,2826.6,4.85],[-806.5,2826.6,-892.1,2825.8,4.85],[-455.2,2915.5,-838.5,2908.4,5.050000000000001],[-844.7,2922.5,-1087.9,2917.9,5.050000000000001],[-1087.9,2917.9,-1097.1,2917.7,5.050000000000001],[-1097.1,2917.7,-1107.2,2917.4,5.050000000000001],[-727.7,2980.4,-867.5,2979.0,5.050000000000001],[-1160.2,2997.1,-1108.2,2996.1,5.050000000000001],[-1108.2,2996.1,-1099.2,2996.1,5.050000000000001],[-1099.2,2996.1,-1085.0,2996.0,5.050000000000001],[-1085.0,2996.0,-1079.7,2996.0,5.050000000000001],[-1079.7,2996.0,-874.1,2995.3,5.050000000000001],[-493.4,3052.5,-895.4,3045.5,4.95],[-904.4,3066.1,-1094.9,3063.5,4.75],[-513.3,3124.7,-562.0,3125.7,5.050000000000001],[-562.0,3125.7,-768.0,3121.0,5.050000000000001],[-768.0,3121.0,-846.8,3119.7,5.050000000000001],[-846.8,3119.7,-873.4,3118.0,5.050000000000001],[-873.4,3118.0,-895.6,3115.0,5.050000000000001],[-895.6,3115.0,-921.5,3107.1,5.050000000000001],[-929.2,3124.6,-1096.5,3120.4,4.75],[-537.5,3200.2,-636.7,3198.8,5.050000000000001],[-636.7,3198.8,-902.5,3194.0,5.050000000000001],[-902.5,3194.0,-922.2,3190.5,5.050000000000001],[-922.2,3190.5,-952.7,3180.3,5.050000000000001],[-560.2,3269.9,-697.1,3266.9,5.050000000000001],[-697.1,3266.9,-988.9,3262.3,5.050000000000001],[-584.2,3345.3,-853.1,3339.5,5.050000000000001],[-853.1,3339.5,-985.8,3337.9,5.050000000000001],[-610.4,3439.2,-853.8,3433.2,5.15],[-853.8,3433.2,-988.7,3429.0,5.15],[-988.7,3429.0,-1084.0,3428.8,5.15],[-630.1,3530.3,-1080.1,3530.2,5.050000000000001],[-647.5,3636.7,-1077.0,3627.2,5.050000000000001],[-654.8,3704.7,-1074.4,3699.4,5.050000000000001],[-663.0,3786.8,-844.6,3782.2,5.050000000000001],[-844.6,3782.2,-996.6,3778.4,5.050000000000001],[-996.6,3778.4,-1071.3,3776.5,5.050000000000001],[-1129.5,3343.9,-1133.3,3217.7,4.85],[-1133.3,3217.7,-1130.8,3210.7,4.85],[-1130.8,3210.7,-1109.5,3200.1,4.85],[-1109.5,3200.1,-1090.3,3198.5,4.85],[-1090.3,3198.5,-1067.5,3196.3,4.85],[-1067.5,3196.3,-960.6,3199.0,4.85],[-952.7,3180.3,-1081.5,3183.7,4.550000000000001],[-1081.5,3183.7,-1090.8,3182.7,4.550000000000001],[-1090.8,3182.7,-1104.1,3187.5,4.550000000000001],[-1087.9473684210527,3767.0,-1071.7,3766.3,4.75],[-997.0,3794.0,-996.6,3778.4,4.75],[-1099.421052631579,3589.0,-1078.2,3588.3,4.75],[-845.0,3797.846153846154,-844.6,3782.2,4.75],[-649.0,3722.4,-656.5,3721.7,4.75],[-947.0,2694.3333333333335,-947.6,2717.0,4.75],[-835.2,2699.0,-836.0,2718.5,4.75],[-595.7142857142857,3417.0,-603.6,3414.8,4.75],[-633.6666666666666,3593.0,-640.7,3591.8,4.75],[-542.55,3241.0,-550.0,3238.6,4.75]],"bounds":{"t_-2_2.txt":[[-2340.0,-12.0,1678.52],[-947.6,12.4,3357.08]],"t_-2_3.txt":[[-2014.36,-11.96,2960.0],[-990.0,13.12,4005.12]],"t_-1_2.txt":[[-1020.6,-0.08,1926.56],[28.2,12.36,3062.24]],"t_-1_3.txt":[[-1020.0,-11.92,2960.0],[39.6,14.48,4111.64]]}};
  Object.assign(globalThis.GRHallRoads.rules,data.rules);
  const bins=new Map();
  for(const edge of data.edges){
    const [ax,az,bx,bz,r]=edge;
    for(let x=Math.floor((Math.min(ax,bx)-r-12)/80);x<=Math.floor((Math.max(ax,bx)+r+12)/80);x++)
      for(let z=Math.floor((Math.min(az,bz)-r-12)/80);z<=Math.floor((Math.max(az,bz)+r+12)/80);z++){
        const k=x+','+z;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(edge);
      }
  }
  function reserved(x,z,padding=0){
    const bucket=bins.get(Math.floor(x/80)+','+Math.floor(z/80));if(!bucket)return false;
    for(const [ax,az,bx,bz,r] of bucket){
      const dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
      if((x-ax-t*dx)**2+(z-az-t*dz)**2<(r+padding)**2)return true;
    }
    return false;
  }
  function fence(x,z,dx,dz){
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/3));
    for(let j=0;j<=steps;j++)if(reserved(x+dx*j/steps,z+dz*j/steps,.4))return true;
    return false;
  }
  function hood(h,I,kit){
    const [ox,oz]=h.origin;if(ox< -1510||ox> -490||oz<2490||oz>3510)return;
    const runs=[];
    for(const [cell,id,start,count] of h.runs){
      const name=kit.kinds[id],shape=kit.coll[name];let first=start;
      for(let i=start;i<start+count;i++){
        const off=i*12,x=I[off],z=I[off+2],th=I[off+3],sx=I[off+4],sz=I[off+5];
        let omit=reserved(x,z,.6);
        if(!omit&&Array.isArray(shape)){
          const c=Math.cos(th),s=Math.sin(th);
          for(const u of [-1,0,1])for(const v of [-1,0,1]){
            const lx=(shape[0]+u*shape[2])*sx,lz=(shape[1]+v*shape[3])*sz;
            if(reserved(x+c*lx+s*lz,z-s*lx+c*lz,.5))omit=true;
          }
        }
        if(!omit&&(shape==='run'||name==='curb'||name==='tlawn'))omit=fence(x,z,Math.cos(th)*sx,-Math.sin(th)*sx);
        if(!omit)continue;
        if(first<i)runs.push([cell,id,first,i-first]);first=i+1;
      }
      if(first<start+count)runs.push([cell,id,first,start+count-first]);
    }
    h.runs=runs;
  }
  return {tiles:data.tiles,names:data.names,bounds:data.bounds,reserved,hood,fence};
})();


;/* @street-part street-tidy.js */
// Street tidy (v16.92, scripts/street_tidy_build.py): parked cars left out because they stood across a lane with no
// room at the curb, or on a freeway lane.
window.GRStreetTidy=(()=>{const drop=new Set(["-11307,-5255", "-1976,20786", "-1984,-20427", "-2891,20400", "-3143,1330", "-3143,20001", "-3879,27228", "-3970,34238", "-4243,28783", "-4308,-3790", "-4309,28960", "-4393,23759", "-850,19375", "1032,16175", "14148,-6446", "20708,-7163", "2915,13005", "2981,13005"]);
  return {dropped:(x,z)=>drop.has(Math.round(x*10)+','+Math.round(z*10))};})();


;/* @street-part roosevelt-park.js */
// The park's own mesh is already in the streamed GRP3 tile. These small tables
// join new foliage to the existing instanced crown draw when that tile is loaded.
window.GRRooseveltPark=(()=>{
  const data={"crowns":{"-2,3":{"skip":[],"add":[2701,25,-4099,63,49,60,2869,29,-3768,73,58,70,2671,24,-3778,58,48,55,2976,27,-3296,52,54,50,2836,27,-3305,58,54,55,2798,28,-4097,91,57,87,2751,31,-4231,56,62,54,2827,36,-4252,95,73,91,2866,28,-4052,70,56,67,2990,30,-3658,70,60,67,2663,37,-3529,79,74,76,2615,29,-3737,56,58,53,2931,26,-3481,60,51,57,3496,34,-3909,92,69,88,3293,33,-3938,51,67,49,3501,35,-4329,89,71,86,3441,35,-4473,84,72,80,3112,32,-4216,61,64,59,3414,24,-4412,58,47,56,3061,33,-4289,56,66,54,3588,25,-4566,94,51,90,3476,38,-4632,86,76,82,3579,32,-4217,63,64,61,3722,33,-3764,85,66,81,3898,37,-3954,76,76,73,3810,26,-4021,84,51,81,3515,32,-3514,79,64,76,3586,28,-3944,69,57,66,3837,28,-4125,75,56,72,3685,27,-3635,68,54,65,3866,39,-3840,73,80,70,3575,25,-4022,65,49,63,2845,26,-2872,82,52,78,3142,36,-3312,83,73,79,3174,31,-3457,91,62,87,3396,27,-3345,89,53,85,2932,38,-3256,76,77,73,2988,33,-2673,68,67,65,3405,30,-3249,55,60,53,3121,35,-2575,91,71,87,2908,35,-2993,82,70,79,3406,29,-2769,51,58,49,3277,28,-2232,51,56,49,3437,28,-1901,74,57,71,3331,25,-2177,67,49,64,3306,37,-1963,54,74,52,3458,35,-2038,75,72,72,3370,34,-1810,78,69,75,3290,24,-2080,80,48,77,3402,32,-1586,63,64,61,3285,26,-1818,68,52,65,3232,33,-1908,78,66,75,3154,35,-2017,61,70,59,2985,28,-2257,80,56,77,2902,35,-2357,82,70,79,2737,30,-2558,76,61,73,2653,27,-2657,71,54,68,3225,31,-1415,79,62,76,2992,30,-1730,60,60,58,2958,32,-1884,61,64,58,2730,29,-2148,70,58,67,2643,32,-2244,77,66,74,2476,33,-2443,79,67,76,2419,27,-2493,71,54,68,2313,28,-2569,66,55,63,2198,35,-2629,77,71,74,2090,27,-2702,60,54,58,1980,31,-2772,77,63,74,1882,26,-2861,70,53,67,1777,27,-2937,76,53,73,1664,30,-3002,59,61,56,1544,32,-3054,76,64,73,3392,-9,-1499,30,20,29,3363,-10,-1542,29,17,28,3353,-4,-1593,23,14,22,3241,-6,-1764,23,19,22,3209,-8,-1804,36,20,34,3171,-10,-1850,31,18,29,3155,-10,-1883,31,19,29,3155,-4,-1938,33,18,32,3131,-6,-1980,29,17,28,3110,-6,-2034,31,16,30,2968,-7,-2221,29,21,28,2935,-8,-2256,36,20,34,2899,-9,-2294,33,20,32,2869,-7,-2339,35,19,33,2846,-4,-2384,33,20,31,2711,-5,-2539,22,22,21,2674,-7,-2579,33,22,31,2642,-5,-2626,33,23,31,2577,-10,-2664,35,14,34,2540,-5,-2706,36,22,34,2497,-5,-2732,37,14,36,2455,-4,-2763,23,18,22,2412,-4,-2791,37,21,35,2367,-3,-2820,22,20,21,2317,-10,-2824,29,21,28,2278,-3,-2873,34,16,32,2222,-10,-2882,32,15,30,2182,-7,-2919,35,15,33,2141,-5,-2952,26,17,24,2094,-6,-2977,24,17,23,2060,-4,-3003,23,19,22,2001,-9,-3023,28,15,27,1963,-9,-3043,27,22,26,1915,-10,-3072,31,19,29,1872,-7,-3107,23,19,22,1828,-8,-3132,35,17,34,1785,-6,-3165,30,14,29,1739,-10,-3179,30,14,29,1706,-4,-3222,28,17,27,1657,-6,-3242,23,22,22,3281,-6,-1393,23,18,22,3257,-8,-1439,28,23,27,3235,-10,-1489,35,15,34,3210,-10,-1529,29,22,28,3080,-3,-1697,26,19,25,3072,-9,-1749,22,22,21,3029,-4,-1784,34,19,33,3015,-8,-1855,30,17,29,3001,-10,-1910,36,17,34,2966,-5,-1948,30,14,29,2963,-7,-1981,27,16,25,2840,-8,-2137,33,20,32,2807,-10,-2188,22,15,21,2771,-8,-2222,33,15,32,2728,-5,-2258,32,17,30,2710,-10,-2306,24,18,23,2577,-10,-2463,30,22,28,2536,-8,-2502,28,14,26,2507,-7,-2536,36,20,34,2479,-7,-2554,35,21,34,2437,-8,-2584,23,17,22,2390,-4,-2597,33,22,31,2347,-4,-2625,34,19,33,2310,-10,-2670,28,21,27,2257,-5,-2684,36,22,34,2211,-5,-2710,31,17,30,2173,-7,-2744,34,21,33,2117,-4,-2764,36,19,34,2077,-6,-2797,28,16,27,2037,-5,-2816,33,17,32,1986,-4,-2845,31,20,30,1948,-8,-2882,26,21,24,1902,-5,-2901,27,16,26,1855,-6,-2933,33,16,32,1818,-9,-2966,34,15,33,1771,-8,-2992,26,18,25,1721,-5,-3012,25,16,24,1680,-4,-3035,24,22,22,1639,-9,-3075,29,15,28,1597,-9,-3103,26,18,25,1557,-10,-3130,36,18,34]}},"hood":{"h_-2_3.txt":[[0,6],[7,2],[24,4],[37,1],[41,1],[101,1],[109,7],[133,5]]}};
  function foliage(geometry){
    for(const [key,record] of Object.entries(data.crowns)){
      const source=geometry.tiles[key]||[], out=[];
      const retired=new Set(record.skip);
      for(let i=0;i<source.length;i+=6)if(!retired.has(i/6))out.push(...source.slice(i,i+6));
      geometry.tiles[key]=out.concat(record.add);
    }
  }
  function hood(file,header){
    const spans=data.hood[file];if(!spans?.length)return;
    const runs=[];
    for(const [cell,kind,start,count] of header.runs){
      let next=start;
      for(const [lo,n] of spans){
        if(lo>=start+count)break;
        if(lo+n<=next)continue;
        if(lo>next)runs.push([cell,kind,next,lo-next]);
        next=Math.max(next,lo+n);
      }
      if(next<start+count)runs.push([cell,kind,next,start+count-next]);
    }
    header.runs=runs;
  }
  return {foliage,hood};
})();


;/* @street-part play-area.js */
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
      const near=!globalThis.GRLinks?.at(p.x,p.z,130)&&!globalThis.GRSpan?.near(p.x,p.z)&&edgeDistance(p.x,p.z,true)<=warningMetres;   // no road closes at the lake shore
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


;/* @street-part medical-map.js */
// Shared north-up images are baked once from the same campus footprints as the street meshes.
window.GRMedicalMap = (() => {
  const {box, start, roads} = {"start":{"n":"Medical Mile - Michigan St","x":715,"y":15.69,"z":-314,"h":1.606,"walk":true},"labels":[{"n":"Michigan St NE","x":858,"z":-321.9,"a":0.035},{"n":"Coit Ave NE","x":955.3,"z":-360,"a":-1.5},{"n":"Bostwick Ave NE","x":904.9,"z":-238,"a":-1.508},{"n":"College Ave NE","x":1393,"z":-246,"a":-1.55},{"n":"Monroe Ave NW","x":222,"z":-277,"a":-1.42},{"n":"Division Ave N","x":654,"z":-398,"a":-1.33},{"n":"Lafayette Ave NE","x":1164,"z":-384,"a":-1.55}],"box":[480,-550,1432,-128],"roads":[{"from":"Lafayette Avenue","to":"Coit Avenue NE","box":[935,-590,992,-330.5],"oldLabel":"Lafayette Ave"},{"from":"Prospect Avenue NE","to":"Lafayette Avenue NE","box":[1146,-590,1192,-317],"oldLabel":"Prospect Ave"},{"from":"Bridge Street and Michigan Street","to":"Michigan Street NE","box":[120,-430,1455,-283]}]};
  const [west, north, east, south] = box;
  const sheets = new Map();

  function intersects(x, z, X, Z) {
    return x < east && z < south && X > west && Z > north;
  }
  function sheet(detail) {
    if (!sheets.has(detail)) {
      const img = document.createElement('img');
      img.src = 'aerial/medical-' + (detail ? 'roofs' : 'radar') + '.png';
      sheets.set(detail, img);
    }
    return sheets.get(detail);
  }
  function drawAerial(ctx, x, z, radiusX, radiusZ) {
    if (!intersects(x-radiusX,z-radiusZ,x+radiusX,z+radiusZ)) return;
    const img = sheet(true);
    if (img.complete && img.naturalWidth) ctx.drawImage(img,west,north,east-west,south-north);
  }
  function drawRadar(tile, cellSize) {
    const g = tile.grid;
    if (!tile.radar || !intersects(g.x0,g.z0,g.x0+g.W*cellSize,g.z0+g.H*cellSize)) return;
    const img = sheet(false), canvas = tile.radar;
    function draw() {
      const ctx = canvas.getContext('2d',{willReadFrequently:true});
      ctx.save();ctx.imageSmoothingEnabled = false;
      ctx.setTransform(1/cellSize,0,0,1/cellSize,-g.x0/cellSize,-g.z0/cellSize);
      ctx.drawImage(img,west,north,east-west,south-north);
      ctx.restore();
    }
    if (img.complete && img.naturalWidth) draw();
    else if (!img.complete) GRRadarImages.wait(tile,img,draw);
  }
  function localName(x, z, original) {
    if (x<120 || x>1460 || z< -605 || z> -277) return original;
    for (const r of roads) {
      if (x>=r.box[0] && x<=r.box[2] && z>=r.box[1] && z<=r.box[3] && original===r.from) return r.to;
    }
    return original;
  }
  return {start,drawAerial,drawRadar,localName};
})();


;/* @street-part core-map.js */
// The street raster and topographic overlay retain their original survey registration.
window.GRCoreMap=(()=>{
  const {area,raster,marks,labels,infill,closures:closurePins}=GRData.get('paper-map'), polygon=area.outline;
  const xs=polygon.map(p=>p[0]),zs=polygon.map(p=>p[1]);
  const pad=185, left=-4960,right=Math.max(...xs)+pad,top=-2320,bottom=Math.max(...zs)+pad;
  const w=right-left,h=bottom-top,cx=(left+right)/2,cz=(top+bottom)/2;
  // The anchor is the exact commercial bay on the baked wall. 'p' is
  // the public approach, so a GPS destination never ends inside a building.
  const banks=[
    ['Fourth & Third Bank','4/3','South End','#142955','#93e280',14.1,.6875,1789.792,-.9998,.0223,8.6021,5.57],
    ['Huntley Bank','H','Michigan Street','#105035','#bbeb72',1379.5733,35,-284.7,-.0114,-.9999,9.3206,7.07],
    ['Pursuit Bank','P','Southwest','#103b78','#68c3ff',-835.8,.1875,2058.68,.9756,.2195,8.528,10.57],
    ['Lake Mitten Credit Union','LM','East Side','#075360','#ffd282',3210.04,42.5625,1860.23,-.801,.5987,9.588,8.57]
  ].map(([name,mark,branch,base,accent,x,y,z,dx,dz,w,depth],id)=>({
    name,id,mark,branch,base,accent,x,y,z,dx,dz,w,depth,kind:'bank',aliases:['bank','atm','cash',branch],
    p:[x-dz*depth,z+dx*depth]
  }));
  // Local u follows the storefront, v points toward the street. The approach
  // is in a clear pump lane. Keep site IDs stable for future side missions.
  const fuelBrands={
    speed:['Speedway','SPEEDY MART','#bb152e','#ffe14c','#ffffff',249],
    meijer:['Meijer','EXPRESS','#124993','#ec2637','#ffffff',251],
    shell:['Shell','FOOD MART','#ffcc12','#d82620','#8a1616',259],
    bp:['BP','SHOP','#00774b','#bada35','#ffffff',257],
    marathon:['Marathon','FOOD MART','#12377d','#df182d','#ffffff',255]
  };
  const fuelSites=[
    ['fuel-hall','speed','Hall St',-66,.1875,2683,0,1,24,.42],
    ['fuel-west','bp','West Side',-1363,.1875,1469,0,-1,24],
    ['fuel-north','shell','North End',165,.1875,-1767,0,1,18],
    ['fuel-park','marathon','Southwest',-1027,.1875,2215,0,1,22],
    ['fuel-south','meijer','South End',-355,.1875,1642,0,-1,24]
  ].map(([id,key,street,x,y,z,nx,nz,depth,roadY=0])=>({id,key,street,x,y,z,nx,nz,depth,roadY,fresh:true}));
  // Reference the district models directly, so moving a forecourt also moves
  // its bands, street price board, pumps, GPS pin and arrival point.
  const forecourts={
    'div-gas-6':'speed','div-gas-23':'marathon','cpk-gas-32':'shell','cpk-gas-54':'bp',
    'btn-gas-51':'speed','cdw-gas-7':'marathon','cdr-gas-5':'bp','cdr-gas-46':'shell',
    'bgm-gas-2':'bp','bgm-gas-10':'speed','a44-gas-12':'shell','a44-gas-20':'meijer',
    'c2w-gas-2':'speed','c28-gas-23':'marathon','c28-gas-33':'shell','c28-gas-67':'bp',
    'c28-gas-145':'meijer','c28-gas-158':'speed','c28-gas-180':'marathon',
    'c28-gas-189':'shell','c28-gas-204':'speed'
  };
  for(const district of ['division','28th-street','cedar-works','burlingame','clyde-park']){
    const places=GRData.get('places-'+district);
    for(const h of places.items){
      if(h.kind!=='gas'||!forecourts[h.id])continue;
      const {x,y,z,id,boxes,lights}=h,div=id.startsWith('div-');
      const side=div||boxes[0][2]>boxes[0][3];
      const nx=side?Math.sign(boxes[0][0]):0,nz=side?0:Math.sign(boxes[0][1]);
      const street=h.name.replace('Gas station on ','').replace(/^Division$/,'Division Ave');
      const branch=id==='c2w-gas-2'?'West 28th St':street==='28th St'?street+(x<0?' SW':' SE'):street;
      fuelSites.push({id,key:forecourts[id],street:branch,x,y,z,nx,nz,div,boxes,lights});
    }
  }
  const stations=fuelSites.map(s=>{
    const {nx,nz,x,y,z,boxes,div}=s;
    const world=(u,v,h=0)=>[x+nz*u+nx*v,y+h,z-nx*u+nz*v];
    const local=([a,b])=>[nz*a-nx*b,nx*a+nz*b];
    const pumps=s.fresh?[[-5.3,4.3],[5.3,4.3]]:boxes.slice(0,-1).map(local);
    const store=s.fresh?[0,-10.1]:local(boxes.at(-1));
    const lane=s.fresh?0:div?0:(pumps[0][0]+pumps[1][0])*.5;
    const [X,,Z]=world(lane,s.fresh?13.4:div?11.3:16.1);
    const [brand,shop,base,accent,ink,price]=fuelBrands[s.key];
    const name=brand+' · '+s.street;
    return {...s,brand,shop,base,accent,ink,price,name,kind:'fuel',p:[X,Z],h:Math.atan2(-nx,nz),
      aliases:['fuel','gas','gas station',brand,s.street],world,pumps,store,
      level:s.fresh?.12:boxes[0][4]-1.8};
  });
  // Use the same surveyed wall and walkway as the adjacent shop row.
  const armories=[
    ['River City Arms','Downtown South','#143b3d','#f7c35b',573.99,11.3125,1328.48,-.9987,.05,9.592,8.7],
    ['Westside Supply','West Side','#502427','#ffd39a',-1539.964,0.1875,1550.536,0.9999,0.0129,8.7127,8.7],
    ['North End Sports','North End','#1e314c','#c1deee',1393.16,36.5625,-839.63,0.9969,0.0791,8.3461,8.57],
    ['Eastown Arms','East Side','#47301f','#ffd06b',2990.06,40.6875,1442.8,.9954,-.0962,8.3186,5.07],
    ['Southside Supply','South End','#3a4429','#fde9bd',1090.92,11.375,2931.47,-.0098,1,8.1804,8.57],
    ['Division Outfitters','South Division','#29262e','#ffad54',773.5733,14.5,5766.6333,-0.0126,-0.9999,8.4673,11.7]
  ].map(([name,branch,base,accent,x,y,z,dx,dz,w,depth],index)=>{
    const approach=Math.min(depth,5.35);
    return {id:'gear'+index,name,branch,base,accent,x,y,z,dx,dz,w,depth,
      kind:'armory',aliases:['gun store','guns','ammo','armor',branch],
      p:[x-dz*approach,z+dx*approach]};
  });
  const partyStores=[
    ['Big Red Party Store','West Side','#9c2734','#ffdf86',-1811.75,23.375,-419.22,-0.0103,0.9999,9.7205,5.7,145],
    ['Blue Star Liquor','Southwest','#143d70','#87eaff',-86.17,0.25,3092.34,-0.01,0.9999,9.9605,8.57,155],
    ['Lucky Seven Liquor','Burton','#145047','#f4d56a',-1113.06,0.625,3782.13,-1,-0.0079,7.5602,6.07,125],
    ['Cherry Hill Spirits','Midtown','#5e2042','#ffbdbc',1705.67,32.8125,534.3,0.1477,0.989,8.5335,4.57,185],
    ['South End Party Store','Division','#402949','#ffac62',743.54,10.125,4574.4867,-0.0248,-0.9997,8.0691,7.7,135],
    ['East Side Party Store','East Side','#234046','#fdf181',2902.02,39.9375,962.7267,-0.9999,0.0113,8.2805,11.2,175]
  ].map(([name,branch,base,accent,x,y,z,dx,dz,w,depth,take],i)=>{
    const out=Math.min(5.35,depth);
    return {id:'party'+i,name,branch,base,accent,x,y,z,dx,dz,w,depth,take,
      p:[x-dz*out,z+dx*out],kind:'party',aliases:['party store','liquor',branch]};
  });
  // The street layer loads after the paper map. Keep food off the driving
  // radar and use the public approach for every map, never the building centre.
  let branches,foodPins=[];
  function food(){
    const sites=globalThis.GRFastFood?.sites||globalThis.GRFoodStops;
    if(sites&&sites!==branches){
      branches=sites;
      foodPins=sites.map(s=>({
        kind:'food',id:s.id,brand:s.brand,name:s.name+' · '+s.address,title:s.name,address:s.address,
        p:[s.x,s.z],y:s.y,aliases:['fast food','restaurant','takeout','eat',s.name.replaceAll('’',''),s.name.replaceAll('’',"'")]
      }));
      // Some storefronts on 28th are only 36 m from a gas station.
      // Record the direction away from the closest symbol once per site.
      const symbols=pins.concat(foodPins);
      for(const p of foodPins)for(const q of symbols){
        const dx=p.p[0]-q.p[0],dz=p.p[1]-q.p[1],d=Math.hypot(dx,dz);
        if(d&&(!p.near||d<p.near.d))p.near={kind:q.kind,d,dx:dx/d,dz:dz/d};
      }
    }
    return foodPins;
  }
  // One burger silhouette for the printed key, map and pause overlay.
  const patty=[[-1,-.31],[1,-.31],[1,-.04],[.1,-.04],[-.2,.12],[-.54,-.04],[-.98,-.04],[-.98,.17],[1,.17],[1,.45],[-1,.45]];
  const types={
    food:['Fast food','#ffac55',[[-1,-.31],[-.88,-.57],[-.62,-.79],[-.28,-.91],[.28,-.91],[.62,-.79],[.88,-.57],[1,-.31],[1,.46],[.92,.72],[.74,.84],[-.74,.84],[-.92,.72],[-1,.46]]],
    party:['Party store','#ed91ca',[[-.33,-1],[.33,-1],[.33,-.46],[.66,-.14],[.66,1],[-.66,1],[-.66,-.14],[-.33,-.46]]],
    armory:['Gun store','#94c7ff',[[-1,-.88],[1,-.88],[.86,.32],[0,1],[-.86,.32]]],
    fuel:['Gas station','#ffbf60',[[-1,1],[-1,.7],[-.85,.7],[-.85,-.9],[.33,-.9],[.33,.22],[.54,.22],[.54,-.61],[.33,-.77],[.58,-.96],[.94,-.59],[.94,.6],[.33,.6],[.33,.73],[.53,.73],[.53,1]]],
    bank:['Bank','#75e1cb',[[-1,-.42],[0,-1],[1,-.42],[.8,-.23],[.8,.7],[1,.7],[1,1],[-1,1],[-1,.7],[-.8,.7],[-.8,-.23]]],
    home:['Safehouse','#83cf95',[[-1,-.1],[0,-1],[1,-.1],[.72,-.1],[.72,.86],[-.72,.86],[-.72,-.1]]],
    hospital:['Hospital','#f5a6a4',[[-.33,-1],[.33,-1],[.33,-.33],[1,-.33],[1,.33],[.33,.33],[.33,1],[-.33,1],[-.33,.33],[-1,.33],[-1,-.33],[-.33,-.33]]],
    respray:['Respray','#e8a4d0',[[0,-1],[.94,0],[0,1],[-.94,0]]],
    race:['Race start','#f4d17b',[[-.8,1],[-.8,-1],[.88,-1],[.54,-.53],[.9,0],[-.54,0],[-.54,1]]],
    park:['Park entrance','#a3c993',[[0,-1],[.86,.35],[.34,.35],[.34,.92],[-.34,.92],[-.34,.35],[-.86,.35]]],
    closure:['Road closure','#ffae62',[[-.53,-.96],[.53,-.96],[.96,-.53],[.96,.53],[.53,.96],[-.53,.96],[-.96,.53],[-.96,-.53]]]
  };
  for(let i=closurePins.length-1;i>=0;i--){
    const [x,z]=closurePins[i].p;
    if(Math.hypot(x+2668.74,z-155.26)<2||Math.hypot(x+2952,z-6044.12)<2||Math.hypot(x-1601.41,z-6242)<2)closurePins.splice(i,1);
  }
  function closures(){return closurePins;}
  const priority={freeway:0,water:1,path:2,street:3};
  const rankedClosures=closurePins.slice().sort((a,b)=>(priority[a.type]??3)-(priority[b.type]??3));
  let previousScale=0,previousClosures=[];
  function displayClosures(scale){
    if(scale===previousScale)return previousClosures;
    const visible=[];
    const gap=(scale<.14?74:scale<.45?42:26)/scale;
    for(const pin of rankedClosures){
      if(!visible.some(p=>Math.hypot(p.p[0]-pin.p[0],p.p[1]-pin.p[1])<gap))visible.push(pin);
    }
    previousScale=scale;previousClosures=visible;return visible;
  }
  function inside(x,z){
    let result=false;
    for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
      const [a,b]=polygon[i],[c,d]=polygon[j];
      if((b>z)!==(d>z)&&x<a+(z-b)*(c-a)/(d-b))result=!result;
    }return result;
  }
  const pins=marks.filter(p=>inside(...p.p)).concat(banks,stations,armories,partyStores), streetLabels=labels.filter(p=>inside(p.x,p.z));
  let hasView=false;
  // v16.56: the map opens on the city (area.view); zoomed out it reaches the airport
  const V=area.view, vw=V?V[2]-V[0]+2*pad:w, vh=V?V[3]-V[1]+2*pad:h, vx=V?(V[0]+V[2])/2:cx, vz=V?(V[1]+V[3])/2:cz;
  const fitAll=(W,H)=>Math.min(W/w,H/h)*.97, fit=(W,H)=>Math.min(W/vw,H/vh)*.97;
  function clamp(view,W,H){
    view.s=Math.max(fitAll(W,H),view.s);const halfW=W/(2*view.s),halfH=H/(2*view.s);
    view.x=halfW*2>=w?cx:Math.max(left+halfW,Math.min(right-halfW,view.x));
    view.z=halfH*2>=h?cz:Math.max(top+halfH,Math.min(bottom-halfH,view.z));
    return view;
  }
  function reopen(view,W,H,player){
    if(!player)return clamp(view,W,H);
    const s=hasView?view.s:Math.max(fit(W,H),Math.min(W,H)/2950);
    hasView=true;
    return clamp({x:player.x,z:player.z,s},W,H);
  }
  function canvasPath(c,pts,X,Y){
    if(!pts.length)return;
    c.beginPath();c.moveTo(X(pts[0][0]),Y(pts[0][1]));
    for(let i=1;i<pts.length;i++)c.lineTo(X(pts[i][0]),Y(pts[i][1]));
    c.closePath();
  }
  function clip(c,X,Y){canvasPath(c,polygon,X,Y);c.clip();}
  function pin(c,p,x,z,r=6){
    const [label,color,shape]=types[p.kind];canvasPath(c,shape,u=>x+u*r,v=>z+v*r);
    c.fillStyle=color;c.strokeStyle='#282821';c.lineWidth=2;c.fill();c.stroke();
    if(p.kind==='food'){canvasPath(c,patty,u=>x+u*r,v=>z+v*r);c.fillStyle='#452417';c.fill();}
    if(p.kind==='party'){c.fillStyle='#492644';c.fillRect(x-.41*r,z+.16*r,.82*r,.38*r);}
    if(p.kind==='armory'){c.fillStyle='#142636';c.fillRect(x-.4*r,z-.42*r,.8*r,.35*r);}
    if(p.kind==='fuel'){c.fillStyle='#352f2b';c.fillRect(x-.63*r,z-.65*r,.74*r,.55*r);}
    if(p.kind==='bank'){c.fillStyle='#19353b';for(const i of [-.45,0,.45])c.fillRect(x+(i-.09)*r,z-.27*r,r*.18,r*.88);}
    if(p.kind==='closure'){c.fillStyle='#302821';c.fillRect(x-r*.55,z-1,r*1.1,2);}
  }
  function text(c,s,x,y,size,color){
    c.font='700 '+size+'px Arial,sans-serif';c.textAlign='center';c.textBaseline='middle';
    c.lineJoin='round';c.lineWidth=3;c.strokeStyle='#24261f';c.strokeText(s,x,y);
    c.fillStyle=color;c.fillText(s,x,y);
  }
  function named(c,d,x,z,small){
    const lines=small?d.name.split(' / '):[d.name];
    lines.forEach((line,i)=>text(c,line,x,z+(i-(lines.length-1)/2)*12,small?10:13,d.color||'#ede2c3'));
  }
  // The map filters live with the route.
  const shown=p=>globalThis.GRCityRoute?.shows?.(p.kind)??true;
  // Tap the symbol where it appears. Navigation always uses the real pin p.p.
  function mapPoint(p,s){
    const n=p.near;
    if(p.kind!=='food'||!n||!(s>0)||!shown(n))return p.p;
    const gap=Math.min(17,12+40*s)-n.d*s;
    if(gap<=0)return p.p;
    const shift=Math.min(12,n.kind==='food'?gap/2:gap)/s;
    return [p.p[0]+shift*n.dx,p.p[1]+shift*n.dz];
  }
  function foodSymbol(c,p,s,X,Y,r){
    const point=mapPoint(p,s),x=X(point[0]),y=Y(point[1]);
    if(point!==p.p){
      c.beginPath();c.moveTo(X(p.p[0]),Y(p.p[1]));c.lineTo(x,y);
      c.lineWidth=2;c.strokeStyle='#282821';c.stroke();
    }
    pin(c,p,x,y,r);
  }
  let rerender=null;
  function full(c,v,W,H){
    const X=x=>W/2+(x-v.x)*v.s,Y=z=>H/2+(z-v.z)*v.s;
    c.save();canvasPath(c,polygon,X,Y);c.strokeStyle='#e7c580';c.lineWidth=2;c.stroke();
    if(v.s<.43)for(const d of area.districts)named(c,d,X(d.center[0]),Y(d.center[1]),W<590);
    for(const p of [...pins,...displayClosures(v.s)].filter(shown)){const x=X(p.p[0]),y=Y(p.p[1]);pin(c,p,x,y);if(v.s>(p.kind==='fuel'?1.1:.48)&&p.kind!=='closure')text(c,p.name,x,y+15,11,'#f6eee0');}
    for(const p of food().filter(shown)){
      foodSymbol(c,p,v.s,X,Y,v.s>.1?8:5);
      if(v.s>.85)text(c,p.title,X(p.p[0]),Y(p.p[1])-17,11,'#ffe1a6');
    }
    // Keep the printed key above the existing bottom map controls and scale.
    if(W<=750||H<=500){c.restore();return;}
    const small=W<620, step=small?83:99, rows=Math.ceil(Object.keys(types).length/3),cols=3;
    const x0=12,y0=H-(small?101:82)-(rows-2)*16;
    c.fillStyle='rgba(27,30,25,.91)';c.fillRect(x0,y0,cols*step+4,rows*16+6);
    c.font='600 '+(small?10:11)+'px Arial,sans-serif';c.textAlign='left';c.textBaseline='middle';
    Object.entries(types).forEach(([kind,[label]],i)=>{
      const x=x0+9+(i%cols)*step,y=y0+11+Math.floor(i/cols)*16;
      pin(c,{kind},x,y,4.5);c.fillStyle='#f0ead8';c.fillText(label,x+9,y);
    });
    c.restore();
  }
  function edge(x,z,max){
    let best=max;
    for(let i=0;i<polygon.length;i++){
      const [ax,az]=polygon[i],[bx,bz]=polygon[(i+1)%polygon.length],dx=bx-ax,dz=bz-az;
      const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
      best=Math.min(best,Math.hypot(x-ax-t*dx,z-az-t*dz));
    }
    return best<max?best:null;
  }
  function radar(c,player,R,scale){
    if(edge(player.x,player.z,area.warningMetres+R/scale)===null)return;
    c.save();c.translate(R,R);c.rotate(-player.h);
    const X=x=>(x-player.x)*scale,Y=z=>(z-player.z)*scale;
    canvasPath(c,polygon,X,Y);c.strokeStyle='#201d19';c.lineWidth=5;c.stroke();c.strokeStyle='#ffd17b';c.lineWidth=2.5;c.stroke();
    for(const p of closures())if(Math.abs(X(p.p[0]))<=R&&Math.abs(Y(p.p[1]))<=R)pin(c,p,X(p.p[0]),Y(p.p[1]),5);
    c.restore();
  }
  const infills=infill.map(s=>({...s,b:[Math.min(...s.footprint.map(p=>p[0])),Math.min(...s.footprint.map(p=>p[1])),Math.max(...s.footprint.map(p=>p[0])),Math.max(...s.footprint.map(p=>p[1]))]}));
  function intersects(b,l,t,r,z){return l<b[2]&&t<b[3]&&r>b[0]&&z>b[1];}
  function canvasInfill(c,X,Y,region=null,detail=false){
    for(const it of infills){
      if(region&&!intersects(it.b,...region))continue;
      canvasPath(c,it.footprint,X,Y);c.fillStyle=detail?'rgb('+it.roof.join(',')+')':'#24262c';c.fill();
    }
  }
  function overhead(c,player,camera,rx,rz,zoom){
    const X=v=>v;canvasInfill(c,X,X,[camera.x-rx,camera.z-rz,camera.x+rx,camera.z+rz],true);
    const range=Math.max(rx,rz);
    if(edge(player.x,player.z,range+area.warningMetres)===null)return;
    c.save();canvasPath(c,polygon,X,X);c.strokeStyle='#ecc787';c.lineWidth=Math.max(1,2/zoom);c.stroke();
    for(const p of closures())if(Math.abs(p.p[0]-camera.x)<rx&&Math.abs(p.p[1]-camera.z)<rz)pin(c,p,p.p[0],p.p[1],5/zoom);
    c.restore();
  }
  function infillRadar(t,cell){
    const g=t.grid,span=[g.x0,g.z0,g.x0+g.W*cell,g.z0+g.H*cell];
    if(!t.radar||!infills.some(s=>intersects(s.b,...span)))return;
    const c=t.radar.getContext('2d');c.save();c.setTransform(1/cell,0,0,1/cell,-g.x0/cell,-g.z0/cell);
    canvasInfill(c,x=>x,z=>z,span);c.restore();
  }
  const svgNS='http://www.w3.org/2000/svg';
  function svg(name,attrs={}){
    const e=document.createElementNS(svgNS,name);
    for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));
    return e;
  }
  const foodDetail=()=>svg('polygon',{points:patty.map(p=>p.join(',')).join(' '),fill:'#452417'});
  function appendLabel(parent,name,x,z,size,color,angle=0){
    const e=svg('text',{x,y:z,'font-size':size,'font-weight':700,'font-family':'Arial,sans-serif','stroke-width':size*.23,
      'stroke-linejoin':'round',stroke:'#25291f',fill:color,'paint-order':'stroke','text-anchor':'middle','dominant-baseline':'middle'});
    if(angle)e.setAttribute('transform','rotate('+angle+' '+x+' '+z+')');
    e.textContent=name;parent.append(e);
  }
  function menu(viewport,layers,base,contours,controls){
    const el=(tag,cls)=>{const e=document.createElement(tag);e.className=cls;return e;};
    const stage=el('div','grCoreStage'),visible=el('div','grCoreVisible'),outside=el('img','grCoreOutside');
    outside.alt='';base.getAttribute('src')?outside.setAttribute('src',base.getAttribute('src')):outside.setAttribute('data-map-src',base.getAttribute('data-map-src'));outside.draggable=false;stage.style.cssText='position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);overflow:hidden;background:#282921;';
    visible.style.cssText='position:absolute;top:0;left:0;width:100%;height:100%;overflow:hidden;';
    visible.style.clipPath='polygon('+polygon.map(p=>(p[0]-left)*100/w+'% '+(p[1]-top)*100/h+'%').join(',')+')';
    for(const img of [base,contours,outside]){
      img.style.width=raster.w*raster.mpp*100/w+'%';img.style.height=raster.h*raster.mpp*100/h+'%';
      img.style.left=(raster.minX-left)*100/w+'%';img.style.top=(raster.minZ-top)*100/h+'%';img.style.objectFit='fill';
    }
    outside.style.opacity='.22';base.remove();contours.remove();visible.append(base,contours);stage.append(outside,visible);
    const vector=svg('svg',{viewBox:[left,top,w,h].join(' '),'aria-label':'Playable area, streets, districts and locations'});
    vector.style.cssText='position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;overflow:hidden;';
    const outline=svg('polygon',{points:polygon.map(p=>p.join(',')).join(' '),fill:'none',stroke:'#e7c580','stroke-width':1.5,'vector-effect':'non-scaling-stroke'});
    const drawings=svg('g');vector.append(outline,drawings);stage.append(vector);layers.append(stage);globalThis.GRCityRoute?.menu(stage,viewport,controls,[left,top,w,h],types);
    const legend=el('div','grCoreLegend');legend.setAttribute('aria-label','Map legend');
    legend.style.cssText='display:flex;flex-wrap:wrap;font:600 12px/1.35 Arial,sans-serif;margin:.45rem 0 .85rem;color:#f0e9d8';
    for(const [kind,[name,color,points]] of Object.entries(types)){
      const item=el('span','');item.style.cssText='display:inline-flex;align-items:center;margin:0 .7em .23em 0';
      const icon=svg('svg',{width:15,height:15,viewBox:'-1.25 -1.25 2.5 2.5','aria-hidden':true});
      icon.append(svg('polygon',{points:points.map(p=>p.join(',')).join(' '),fill:color,stroke:'#292920','stroke-width':.12}));
      if(kind==='food')icon.append(foodDetail());
      if(kind==='closure')icon.append(svg('path',{d:'M-.6 0H.6',stroke:'#28281e','stroke-width':.35}));
      const word=el('span','');word.style.marginLeft='.25em';word.textContent=name;item.append(icon,word);legend.append(item);
    }controls.append(legend);
    let level=1;
    function render(){
      const vw=viewport.clientWidth||360,vh=viewport.clientHeight||285;
      const fit=Math.min(vw/w,vh/h);stage.style.width=100*w*fit/vw+'%';stage.style.height=100*h*fit/vh+'%';
      const scale=fit*level, unit=1/scale,small=vw<550;
      drawings.textContent='';
      // Ground symbols are the same shapes as the gameplay collision map and radar.
      for(const it of infills){
        drawings.append(svg('polygon',{points:it.footprint.map(p=>p.join(',')).join(' '),fill:'#24262c'}));
      }
      if(level<4){
        for(const d of area.districts){
          const lines=small?d.name.split(' / '):[d.name];
          lines.forEach((line,i)=>appendLabel(drawings,line,d.center[0],d.center[1]+(i-(lines.length-1)/2)*11*unit,(small?10:12)*unit,d.color||'#f1e9d1'));
        }
      }else{
        const spacing=small?117:130,used=new Set();
        for(const road of streetLabels){
          if(road.minScale&&road.minScale>scale||Math.abs(road.x-cx)>w/2)continue;
          const cell=Math.floor((road.x-left)*scale/spacing)+','+Math.floor((road.z-top)*scale/34);
          if(used.has(cell))continue;used.add(cell);
          appendLabel(drawings,road.n,road.x,road.z,10*unit,'#f8ecda',(road.a||0)*180/Math.PI);
        }
      }
      for(const mark of [...pins,...(globalThis.GRCityRoute?.extraPins()||[]),...displayClosures(scale),...food()].filter(shown)){
        const point=mapPoint(mark,scale),[x,z]=point,unitR=(level===1?4:6)*unit*(mark.kind==='food'?1.3:1),[title,color,pts]=types[mark.kind];
        if(point!==mark.p)drawings.append(svg('line',{x1:mark.p[0],y1:mark.p[1],x2:x,y2:z,stroke:'#282821','stroke-width':2*unit}));
        const group=svg('g',{transform:'translate('+x+' '+z+') scale('+unitR+')'});
        const titleEl=svg('title');titleEl.textContent=mark.name||title;group.append(titleEl);
        group.append(svg('polygon',{points:pts.map(p=>p.join(',')).join(' '),stroke:'#282821','stroke-width':.24,fill:color}));
        if(mark.kind==='food')group.append(foodDetail());
        if(mark.kind==='armory')group.append(svg('path',{d:'M-.4 -.42H.4V-.07H-.4Z',fill:'#142636'}));
        if(mark.kind==='fuel')group.append(svg('path',{d:'M-.65 -.65H.1V-.1H-.65Z',fill:'#352f2b'}));
        if(mark.kind==='closure')group.append(svg('path',{d:'M-.6 0H.6',stroke:'#28281e','stroke-width':.32}));
        drawings.append(group);
        if(mark.kind==='food'){if(level>=4)appendLabel(drawings,mark.title,x,z-15*unit,10*unit,'#ffe1a6');}
        else if(level>=(mark.kind==='fuel'?6:4)&&mark.kind!=='closure')appendLabel(drawings,mark.name,x,z+13*unit,10*unit,'#fff2ce');
      }
    }
    rerender=render;
    if(typeof ResizeObserver==='function')new ResizeObserver(render).observe(viewport);
    else addEventListener('resize',render);
    return {zoom(q){level=q;render();}};
  }
  // v16.84: where a world point sits inside the pause map's zoom layer, in pixels. menu() centres the stage in the layer
  // and fits it to the viewport, then the layer is level times the viewport's size (scripts/topographic_menu_page.js).
  function menuPoint(x,z,vw,vh,level){const f=Math.min(vw/w,vh/h)*level;return [level*vw/2+(x-cx)*f,level*vh/2+(z-cz)*f];}
  return {pins,banks,stations,armories,partyStores,get food(){return food()},mapPoint,foodSymbol,fuelBrands,types,pin,streetLabels,fit,clamp,reopen,clip,full,radar,menu,inside,canvasInfill,infillRadar,overhead,menuPoint,redraw(){rerender?.();}};
})();

;/* @street-part route-line.js */
// v50: the GPS line, on the same legal, graded lanes civilian traffic drives (GRLanes). One copy of this code runs on
// the page (GRCityRoute, GRCountyNav) and one in the route worker (nav-worker.js), so both draw the same line.
// A job is {legs: [{from, goal, zone}], direct}: the legs are planned in turn and joined; if any leg has no road, the
// direct leg is planned instead (the airport approach in GRCountyNav.job). `zone` allows a final approach in a lake district or marked lot,
// where the line may run the last stretch off the road to the door (the page knows the districts; the worker does not).
// route() and line() are generators that pause every `every` lanes searched; run() goes to the end at once.
globalThis.GRRouteLine=(()=>{
  function appendRoad(graph,list,r,dir,from,to){
    const add=d=>{const p=graph.at(r,d,dir),last=list[list.length-1];if(!last||Math.hypot(p.x-last[0],p.z-last[2])>.06)list.push([p.x,p.y,p.z]);};
    const prev=list.length;add(from);
    const joined=list.length>prev;
    if(dir>0){for(let i=1;i<r.cumulative.length-1;i++)if(r.cumulative[i]>from&&r.cumulative[i]<to)add(r.cumulative[i]);}
    else for(let i=r.cumulative.length-2;i>=1;i--)if(r.cumulative[i]<from&&r.cumulative[i]>to)add(r.cumulative[i]);
    add(to);return joined;
  }
  // At a junction the two lane offsets end on opposite sides of the same corner. A short connector can
  // send the line backwards, then forwards again. Trim only those lane joins, never points along a road.
  function joinCorner(pts,j){
    if(j<2||j+1>=pts.length)return;
    const a=pts[j-2],b=pts[j-1],c=pts[j],d=pts[j+1];
    const dx=c[0]-b[0],dz=c[2]-b[2],gap=Math.hypot(dx,dz);
    if(gap>6||gap<.06||Math.abs(c[1]-b[1])>.55)return;
    const ix=b[0]-a[0],iz=b[2]-a[2],ox=d[0]-c[0],oz=d[2]-c[2];
    const u=Math.hypot(ix,iz),v=Math.hypot(ox,oz);
    if(u<gap||v<gap||ix*ox+iz*oz<-.8*u*v)return;  // tight bend or a real reversal
    if(ix*dx+iz*dz>=-.2*u*gap&&ox*dx+oz*dz>=-.2*v*gap)return;
    pts.splice(j-1,2,[(b[0]+c[0])*.5,(b[1]+c[1])*.5,(b[2]+c[2])*.5]);
  }
  function* line(graph,from,goal,zone,every=Infinity){
    const start=graph.attach(from,92),dest=graph.attach(goal,110);
    if(!start||!dest)return [];
    if(start.r===dest.r&&Math.abs(start.d-dest.d)<.12&&Math.hypot(from.x-goal.x,from.z-goal.z)<105){
      return [[from.x,from.y??start.y,from.z],[goal.x,goal.y??dest.y,goal.z]];
    }
    const dirs=[start.dir];if(!start.r.oneWay)dirs.push(-start.dir);
    let best=null,score=Infinity;
    for(const dir of dirs){
      const startLane={...start,dir};
      const links=yield* graph.searchRoute(startLane,dest,Math.max(520,graph.roads.length*2),every);
      if(!links)continue;
      const lanes=[startLane,...links],pts=[];
      for(let i=0;i<lanes.length;i++){
        const {r,dir}=lanes[i];
        const j=pts.length;
        const joined=appendRoad(graph,pts,r,dir,i===0?start.d:dir>0?0:r.length,i===lanes.length-1?dest.d:dir>0?r.length:0);
        if(joined&&j&&pts.length>j+1)joinCorner(pts,j);
      }
      if(pts.length<2)continue;
      let length=dir===start.dir?0:12;
      for(let i=1;i<pts.length;i++)length+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][2]-pts[i-1][2]);
      if(length<score){best=pts;score=length;}
    }
    if(best){
      const p=best.at(-1),gap=Math.hypot(p[0]-goal.x,p[2]-goal.z);
      if(gap>11&&gap<=86&&zone)best.push([goal.x,goal.y??p[1],goal.z]);
    }
    return best||[];
  }
  function* route(graph,job,every=Infinity){
    const parts=[];
    for(const leg of job.legs){
      const pts=yield* line(graph,leg.from,leg.goal,leg.zone,every);
      if(!pts.length)break;
      parts.push(pts);
    }
    if(parts.length===job.legs.length)return parts.reduce((all,pts,i)=>i?all.concat(pts.slice(1)):pts,[]);
    return job.direct?yield* line(graph,job.direct.from,job.direct.goal,job.direct.zone,every):[];
  }
  const run=(graph,job)=>route(graph,job).next().value;
  // Points cross to and from the worker as one Float64Array (transferred, not copied).
  function pack(points){const a=new Float64Array(points.length*3);points.forEach((p,i)=>{a[3*i]=p[0];a[3*i+1]=p[1];a[3*i+2]=p[2];});return a;}
  function unpack(a){const out=[];for(let i=0;i+2<a.length;i+=3)out.push([a[i],a[i+1],a[i+2]]);return out;}
  return {appendRoad,line,route,run,pack,unpack};
})();


;/* @street-part city-route.js */
// Route geometry is taken from the same legal, graded lanes used by civilian traffic.
globalThis.GRCityRoute=(()=>{
  let supply,actor,pois=()=>[],target=null,points=[],segment=0,lastCheck=-1,lastPlan=-1,lastX=Infinity,lastZ=Infinity;
  let status='Choose a destination or tap the map.',stage=null,overlay=null,pathNode=null,marker=null,current=null,ui=null,bounds=null;
  const memory=typeof GRFamilyMode!=='undefined'&&GRFamilyMode?'gr2009.family.waypoint':'gr2009.street-waypoint.1',ns='http://www.w3.org/2000/svg';
  const shape={station:['Police station','#a7c4ff',[[0,-1],[.88,-.65],[.72,.32],[0,1],[-.72,.32],[-.88,-.65]]],landmark:['Landmark','#c9cfeb',[[0,-1],[1,-.4],[.75,-.3],[.75,.8],[-.75,.8],[-.75,-.3],[-1,-.4]]],waypoint:['Waypoint','#70d8ed',[[-1,-.32],[-.65,-.87],[.65,-.87],[1,-.32],[0,1.12]]],
    job:['Job','#fad676',[[-1,-.5],[-.34,-.5],[-.34,-.89],[.34,-.89],[.34,-.5],[1,-.5],[1,.68],[-1,.68]]],
    shop:['Shop','#e3a2d4',[[-1,-.73],[1,-.73],[.78,.04],[.7,.87],[-.7,.87],[-.78,.04]]],
    property:['Property','#a9decd',[[0,-1],[1,-.1],[.75,-.1],[.75,.85],[-.75,.85],[-.75,-.1],[-1,-.1]]],
    // v16.88: where Polvo left his car (a car seen from above, nose up), and the crew's houses (two heads)
    mycar:['Your car','#ff9b52',[[-.5,-1],[.5,-1],[.62,-.55],[.62,.85],[.42,1],[-.42,1],[-.62,.85],[-.62,-.55]]],
    crew:['Crew','#ffd84d',[[-1,.9],[-1,.2],[-.55,-.15],[-.75,-.55],[-.45,-.95],[0,-.6],[.45,-.95],[.75,-.55],[.55,-.15],[1,.2],[1,.9]]]};
  let suffix=[], cachePins=[],pinTime=-Infinity,version=0,shownVersion=-1,shownSegment=-1;
  const mile=1609.344;
  // v16.88: map filters (update 14). Each pin kind belongs to one group; a hidden group leaves the maps (not the radar).
  const GROUPS={jobs:['job','race'],crew:['crew'],garages:['home','property','mycar'],food:['food'],landmarks:['bank','fuel','armory','party','landmark','park','hospital','station','shop','respray']};
  const filterKey='gr2009.mapFilter.1';
  let hidden=new Set();
  try{const saved=JSON.parse(localStorage.getItem(filterKey));if(Array.isArray(saved))hidden=new Set(saved.filter(g=>Object.hasOwn(GROUPS,g)));}catch{}
  function shows(kind){for(const g of hidden)if(GROUPS[g].includes(kind))return false;return true;}
  function setGroup(g,on){if(!Object.hasOwn(GROUPS,g))return;if(on)hidden.delete(g);else hidden.add(g);try{localStorage.setItem(filterKey,JSON.stringify([...hidden]));}catch{}pinTime=-Infinity;version++;}
  function configure(roads,player,dynamic){supply=roads;actor=player;pois=dynamic||pois;Object.assign(GRCoreMap.types,shape);pinTime=-Infinity;}
  function reset(){
    if(asked&&typeof GRCountyNav!=='undefined')GRCountyNav.cancel?.(asked);asked=0;
    target=null;points=[];suffix=[];segment=0;version++;status='Choose a destination or tap the map.';
    try{sessionStorage.removeItem(memory);}catch{}
    reflect();showTurn();
  }
  function extraPins(){
    const now=performance.now();if(now-pinTime<600)return cachePins;
    // v16.88: plus the places a player remembers (GRMapExtras, from the street page): entrances, crew houses, the car
    pinTime=now;cachePins=[...pois(),...(globalThis.GRMapExtras?.()||[])].filter(v=>v&&v.p?.every(Number.isFinite)&&GRCoreMap.inside(...v.p));return cachePins;
  }
  // v16.88 (update 13): search by what players remember. A pin matches on its name or its aliases ("Benny" finds the
  // axle works gate, "union" the hall), best first: a name starting with the words, then a word starting with them.
  function search(text){
    const q=String(text||'').toLowerCase().trim();if(!q)return [];
    const words=q.split(/\s+/),scored=[];
    for(const p of pins()){
      if(p.kind==='closure'||!p.name)continue;
      const name=p.name.toLowerCase(),hay=[name,...(p.aliases||[]).map(a=>a.toLowerCase())];
      if(!words.every(w=>hay.some(h=>h.includes(w))))continue;
      const score=name.startsWith(q)?0:hay.some(h=>h.split(/[\s·'’-]+/).some(t=>t.startsWith(words[0])))?1:2;
      scored.push([score,p.name.length,p]);
    }
    return scored.sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(s=>s[2]);
  }
  // v16.88 (update 11): the next turn on the route, read off its own line: where the heading changes by more than 35
  // degrees, and the street name just past it ("Right on Burlingame Ave · 300 ft"). A bend that keeps its name is not
  // a turn. With no turn left, the destination and its distance.
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  function along(i,offset){            // the route point `offset` metres after (or before, if negative) vertex i
    let k=i,left=Math.abs(offset);const step=offset>0?1:-1;
    while(left>0&&k+step>=0&&k+step<points.length){
      const a=points[k],b=points[k+step],l=Math.hypot(b[0]-a[0],b[2]-a[2]);
      if(l>=left){const t=left/l;return [a[0]+(b[0]-a[0])*t,a[2]+(b[2]-a[2])*t];}
      left-=l;k+=step;
    }
    return [points[k][0],points[k][2]];
  }
  const head=(a,b)=>Math.atan2(b[0]-a[0],-(b[1]-a[1]));
  // v16.89: tile names ("Wyoming streets", "South city blocks 00-05") are not street names; a turn with a street sign
  // (scripts/place_boards_page.js) takes the sign's name, so the line and the sign agree.
  const internal=/\b(blocks?|streets|grounds?|terrain|tile|pavement|apron|asphalt|roofs?|buildings?)\b/i;
  const streetName=(x,z)=>{if(GRLakes.zone(x,z))return '';const n=(typeof streetNear==='function'?streetNear(x,z):'')||'';return internal.test(n)?'':n;};
  function turnText(feet){return feet<528?Math.max(50,Math.round(feet/50)*50)+' ft':(feet/5280).toFixed(1)+' mi';}
  function remaining(){
    if(!target||points.length<2||segment>=points.length-1)return null;
    const p=points[segment];
    return Math.max(0,suffix[segment]-(current?Math.hypot(current.x-p[0],current.z-p[2]):0));
  }
  function distanceText(d){
    return d<160?turnText(d*3.28084):(d/mile).toFixed(d<mile?2:1)+' mi';
  }
  function nextTurn(){
    if(!target||points.length<2||segment>=points.length-1)return null;
    const pos=current||{x:points[segment][0],z:points[segment][2]};
    const here=remaining();
    const a=actor?.();
    if(a&&a.v>.4&&current&&current.d<12){
      const p=along(segment,suffix[segment]-here+22),dx=p[0]-pos.x,dz=p[1]-pos.z;
      const span=Math.hypot(dx,dz);
      if(span>9&&(dx*Math.sin(a.h)-dz*Math.cos(a.h))<-.77*span)
        return {dir:0,metres:here,street:'',text:'Turn around when clear'};
    }
    for(let i=segment+1;i<points.length-1;i++){
      const ahead=here-suffix[i];if(ahead>3200)break;if(ahead<4)continue;
      const before=along(i,-25),at=[points[i][0],points[i][2]],after=along(i,29);
      const turn=wrap(head(at,after)-head(before,at));
      if(Math.abs(turn)<.77)continue;
      if(i===points.length-2&&GRLakes.zone(target.x,target.z)&&GRLakes.entries.some(e=>e.name===target.name)){
        return {dir:0,metres:here,street:'',text:target.name+' · '+distanceText(here)};
      }
      const past=along(i,22),far=along(i,60),signs=globalThis.GRPlaceBoards?.streetFor;
      const next=GRCountyNav.street(...past,head(at,after))||signs?.(at[0],at[1],head(at,after))||streetName(past[0],past[1])||streetName(far[0],far[1]),was=GRCountyNav.street(...before,head(before,at))||signs?.(at[0],at[1],head(before,at))||streetName(before[0],before[1]);
      if(next&&next===was&&Math.abs(turn)<1.2)continue;            // the same street bending
      return {dir:Math.sign(turn),metres:ahead,street:next,text:(turn>0?'Right':'Left')+(next?' on '+next:'')+' · '+turnText(ahead*3.28084)};
    }
    return {dir:0,metres:here,street:'',text:target.name+' · '+distanceText(here)};
  }
  let turnEl=null,turnShown='';
  // The line sits just outside the radar: above it where the radar is at the bottom of the screen, below it on phones.
  function showTurn(){
    const radarEl=document.getElementById('radarWrap');if(!radarEl)return;
    if(!turnEl){
      turnEl=document.createElement('div');turnEl.id='routeTurn';turnEl.setAttribute('role','status');turnEl.hidden=true;
      turnEl.style.cssText='position:fixed;z-index:6;max-width:min(300px,70vw);padding:4px 9px 4px 8px;background:#141412e6;color:#f7edda;border-left:3px solid #73daed;font:700 14px/1.3 Arial,sans-serif;pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-shadow:0 2px 6px #0008';
      radarEl.after(turnEl);
    }
    const t=target&&points.length?nextTurn():null,text=t?(t.dir>0?'↱ ':t.dir<0?'↰ ':'')+t.text:'';
    // The phone already shows the destination on a straight run. Keep
    // every turn, U-turn and waypoint which isn't shown there.
    const phone=t?.dir===0&&text?document.getElementById('sixKey'):null;
    const duplicate=phone&&!phone.hidden&&target?.name&&text.startsWith(target.name+' · ')&&
      phone.textContent?.startsWith('616  •  '+target.name+' · ');
    const shown=duplicate?'':text;
    if(shown!==turnShown){turnShown=shown;turnEl.textContent=shown;turnEl.dataset.dir=t?String(t.dir):'';turnEl.hidden=!shown;}
    if(!shown)return;
    const r=radarEl.getBoundingClientRect?.(),H=innerHeight||0;
    if(r&&r.width){turnEl.style.left=r.left+'px';
      if(r.top>H/2){turnEl.style.top='';turnEl.style.bottom=(H-r.top+8)+'px';}else{turnEl.style.bottom='';turnEl.style.top=(r.bottom+8)+'px';}}
    turnEl.style.borderLeftColor=routeColour();
  }
  function pins(){return [...(globalThis.GRCountyNav?.pins()||[]),...GRCoreMap.pins,...(GRCoreMap.food||[]),...extraPins()];}
  // Keep values tied to the original array even with a separate food group.
  function addOptions(select,items){
    const food=document.createElement('optgroup');food.label='Fast food';
    for(const [i,p] of items.entries()){
      const option=new Option(p.name,String(i));
      if(p.kind==='food')food.append(option);else select.add(option);
    }
    if(food.children.length)select.insertBefore(food,select.options[1]||null);
  }
  function nearest(x,z,r,scale){
    let best=null,d=r;
    for(const p of pins()){
      if(!shows(p.kind))continue;
      const [px,pz]=GRCoreMap.mapPoint(p,scale),v=Math.hypot(px-x,pz-z);
      if(v<d){best=p;d=v;}
    }
    return best;
  }
  // One leg on the lanes (the line itself is GRRouteLine's, nav/route-line.js, shared with the route worker).
  function plan(graph,from,goal){return GRRouteLine.run(graph,{legs:[{from,goal,zone:!!globalThis.GRLakes?.zone(goal.x,goal.z)}],direct:null});}
  // v50 (WS2B): set() no longer plans. The pin, the guide's light column and a straight-line distance show at once;
  // the line follows a few frames later from the route worker (GRCountyNav.request). Only the newest request counts.
  let asked=0;
  const foodTarget=()=>!!target&&!!globalThis.GRCoreMap?.food?.some(s=>s.p[0]===target.x&&s.p[1]===target.z&&s.name===target.name);
  function set(x,z,name='',alt=null,approach=false){
    if(!Number.isFinite(x)||!Number.isFinite(z)||!GRCountyNav.access(x,z))return false;
    target={x,z,name:name||'Waypoint',y:Number.isFinite(alt)?alt:null};points=[];suffix=[];segment=0;current=null;version++;lastPlan=-Infinity;lastCheck=-Infinity;
    // Save slots and the August job return path carry only name and pose.
    // Recognize the exact restaurant pin, never a nearby hand-placed marker.
    if(approach||foodTarget())target.approach=true;
    try{sessionStorage.setItem(memory,JSON.stringify(target));}catch{}
    follow(performance.now(),true);reflect();return true;
  }
  function take(found){
    points=found;version++;suffix=Array(points.length).fill(0);
    for(let i=points.length-2;i>=0;i--)suffix[i]=suffix[i+1]+Math.hypot(points[i+1][0]-points[i][0],points[i+1][2]-points[i][2]);
    segment=0;current=null;
  }
  function ask(pos,graph,now){
    lastPlan=now;lastX=pos.x;lastZ=pos.z;
    if(typeof GRCountyNav.request!=='function'){take(GRCountyNav.planRoute(graph,pos,target));return;}
    if(asked)GRCountyNav.cancel(asked);
    const id=asked=GRCountyNav.request(pos,target,found=>{
      if(id!==asked||!target)return;      // a newer destination (or none) since: drop it
      asked=0;take(found);lastCheck=-Infinity;follow(performance.now());
    });
  }
  const setPin=p=>set(...p.p,p.name,p.y,p.kind==='food');
  function snapSet(x,z,r,scale){const p=nearest(x,z,r,scale);return p?setPin(p):set(x,z);}
  function project(pos,p,q){
    const dx=q[0]-p[0],dz=q[2]-p[2],t=Math.max(0,Math.min(1,((pos.x-p[0])*dx+(pos.z-p[2])*dz)/(dx*dx+dz*dz||1)));
    const x=p[0]+dx*t,z=p[2]+dz*t,y=p[1]+(q[1]-p[1])*t;
    return {x,z,d:Math.hypot(pos.x-x,pos.z-z)+(Number.isFinite(pos.y)?Math.max(0,Math.abs(pos.y-y)-2)*4:0)};
  }
  function follow(now,force=false){
    if(!target||!actor||(!force&&now-lastCheck<175))return;
    lastCheck=now;const pos=actor(),graph=supply?.();
    if(!pos||!graph){status='Waiting for road data…';reflect();return;}
    let distance=Infinity;
    const end=Math.min(points.length-1,segment+27);
    for(let i=segment;i<end;i++){const g=project(pos,points[i],points[i+1]);if(g.d<distance){distance=g.d;segment=i;current=g;}}
    const moved=Math.hypot(lastX-pos.x,lastZ-pos.z);
    if(force||!asked&&(!points.length?(lastPlan===-Infinity||moved>16):distance>20&&moved>10&&now-lastPlan>1400))ask(pos,graph,now);
    if(asked&&!points.length){
      // Planning: the pin and the distance as the crow flies until the road line arrives.
      const crow=Math.hypot(target.x-pos.x,target.z-pos.z);
      status=target.name+' · '+distanceText(crow)+' direct · finding the road…';
    }else if(points.length){
      const p=points[points.length-1];
      if(!force&&Math.hypot(pos.x-p[0],pos.z-p[2])<Math.min(15,8+Math.abs(pos.v||0)*.13)&&Math.abs((pos.y??p[1])-p[1])<3){reset();return;}
      status=target.name+' · '+distanceText(remaining()??0)+' by road';
    }else status=target.name+' · No connected road from here';
    reflect();showTurn();
  }
  function worldPath(draw,limit=Infinity){
    if(points.length<2)return;draw(current?.x??points[segment][0],current?.z??points[segment][2],true);
    for(let i=segment+1;i<points.length;i++){draw(points[i][0],points[i][2],false);if(suffix[segment]-suffix[i]>limit)break;}
  }
  function paint(c,X,Y,width,range=null){
    if(!target)return;
    if(points.length){
      c.beginPath();let old=null;
      worldPath((x,z,first)=>{
        if(first){old=[x,z];return;}
        if(!range||!(Math.max(x,old[0])<range[0]||Math.min(x,old[0])>range[2]||Math.max(z,old[1])<range[1]||Math.min(z,old[1])>range[3])){
          c.moveTo(X(old[0]),Y(old[1]));c.lineTo(X(x),Y(z));
        }old=[x,z];
      },range?(range[2]-range[0])*2:Infinity);
      c.lineJoin=c.lineCap='round';c.strokeStyle='#152a34';c.lineWidth=width+(range?4:2);c.stroke();c.strokeStyle=routeColour();c.lineWidth=width;c.stroke();
    }
    if(!range||(target.x>=range[0]&&target.x<=range[2]&&target.z>=range[1]&&target.z<=range[3]))GRCoreMap.pin(c,{kind:'waypoint'},X(target.x),Y(target.z),7);
  }
  function routeColour(){return typeof GRSession!=='undefined'&&GRSession.settings.colorRadar?'#ffdf57':'#73daed';}
  function radar(c,p,R,scale){
    const range=R/scale;follow(performance.now());c.save();c.translate(R,R);c.rotate(-p.h);c.beginPath();c.arc(0,0,R-4,0,Math.PI*2);c.clip();
    const X=x=>(x-p.x)*scale,Y=z=>(z-p.z)*scale;
    paint(c,X,Y,6,[p.x-range,p.z-range,p.x+range,p.z+range]);
    for(const group of [GRCoreMap.pins,extraPins()])for(const pin of group)if(Math.hypot(pin.p[0]-p.x,pin.p[1]-p.z)<range-8)GRCoreMap.pin(c,pin,X(pin.p[0]),Y(pin.p[1]),5);
    c.restore();
  }
  function overview(c,v,W,H){
    c.save();const X=x=>W/2+(x-v.x)*v.s,Y=z=>H/2+(z-v.z)*v.s;
    for(const p of extraPins())if(shows(p.kind))GRCoreMap.pin(c,p,X(p.p[0]),Y(p.p[1]),p.kind==='mycar'?7:5);
    paint(c,X,Y,3);c.restore();
  }
  function tap(element,callback){
    const down=new Map();let between=false;
    element.addEventListener('pointerdown',e=>{if(e.button>0)return;down.set(e.pointerId,{x:e.clientX,y:e.clientY});if(down.size>1)between=true;});
    element.addEventListener('pointercancel',e=>{down.delete(e.pointerId);if(!down.size)between=false;});
    element.addEventListener('pointerup',e=>{
      const d=down.get(e.pointerId);down.delete(e.pointerId);
      if(d&&!between&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<7)callback(e.clientX,e.clientY);
      if(!down.size)between=false;
    });
  }
  function reflect(){
    if(!ui||!ui.dialog.open||ui.panel.hidden)return;
    ui.clear.disabled=!target;if(ui.note.textContent!==status)ui.note.textContent=status;
    ui.back.hidden=!pins().some(p=>p.kind==='mycar');
    if(!stage||!overlay)return;
    if(version===shownVersion&&segment===shownSegment)return;shownVersion=version;shownSegment=segment;
    let path='';worldPath((x,z,start)=>path+=(start?'M':'L')+x.toFixed(1)+','+z.toFixed(1));
    if(path!==pathNode.getAttribute('d'))pathNode.setAttribute('d',path);
    pathNode.setAttribute('stroke',routeColour());
    marker.setAttribute('visibility',target?'visible':'hidden');if(target){marker.setAttribute('transform','translate('+target.x+' '+target.z+') scale(24)');}
  }
  function menu(stageElement,viewport,controls,region,types){
    stage=stageElement;bounds=region;Object.assign(types,shape);
    const make=(name,attrs)=>{const e=document.createElementNS(ns,name);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;};
    overlay=make('svg',{viewBox:region.join(' '),'aria-hidden':'true'});overlay.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    pathNode=make('path',{fill:'none','vector-effect':'non-scaling-stroke','stroke-width':3,'stroke-linejoin':'round'});
    marker=make('polygon',{points:shape.waypoint[2].map(p=>p.join(',')).join(' '),fill:'#78d9ef',stroke:'#20262c','stroke-width':2,'vector-effect':'non-scaling-stroke'});overlay.append(pathNode,marker);stage.append(overlay);
    const row=document.createElement('div'),select=document.createElement('select'),clear=document.createElement('button'),note=document.createElement('output');
    row.style.cssText='display:flex;flex-wrap:wrap;align-items:center;gap:.45rem;margin:.6rem 0';
    select.id='grRouteDestination';select.setAttribute('aria-label','Waypoint destination');select.add(new Option('Choose a destination…',''));
    const refresh=()=>{const items=pins().filter(p=>p.kind!=='closure');const opts=items.map(p=>p.name+'|'+p.p.join(',')).join('/');
      if(select.dataset.list!==opts){select.dataset.list=opts;select.replaceChildren(new Option('Choose a destination…',''));addOptions(select,items);}
      return items;};
    select.onfocus=refresh;select.onchange=()=>{const i=select.value,p=i===''?null:refresh()[Number(i)];if(p)setPin(p);};
    clear.type='button';clear.textContent='Clear waypoint';clear.onclick=reset;
    // v16.88: "Walk back to car" (update 15), shown while Polvo is on foot with his car somewhere else
    const back=document.createElement('button');back.type='button';back.id='grRouteCar';back.textContent='Walk back to car';back.hidden=true;
    back.onclick=()=>{const c=pins().find(p=>p.kind==='mycar');if(c)set(...c.p,'Your car',c.y);};
    // v16.88: search (update 13). Results are buttons; Enter takes the first.
    const find=document.createElement('input'),found=document.createElement('div');
    find.type='search';find.id='grRouteSearch';find.placeholder='Search: Benny, union, airport…';find.setAttribute('aria-label','Search places');find.autocomplete='off';
    find.style.cssText='flex:1 1 14em;min-height:34px;padding:4px 8px;font:500 14px Arial,sans-serif';
    found.id='grRouteResults';found.setAttribute('role','list');found.style.cssText='display:flex;flex-wrap:wrap;gap:.35rem;flex-basis:100%';
    let results=[];
    const choose=p=>{if(!p)return;setPin(p);find.value='';results=[];found.replaceChildren();};
    find.oninput=()=>{
      results=search(find.value).slice(0,6);found.replaceChildren();
      for(const p of results){const b=document.createElement('button');b.type='button';b.className='grRouteResult';b.setAttribute('role','listitem');
        b.textContent=p.name;b.title=(shape[p.kind]||GRCoreMap.types?.[p.kind]||[''])[0];b.onclick=()=>choose(p);found.append(b);}
      if(find.value.trim()&&!results.length){const none=document.createElement('span');none.className='grRouteNone';none.textContent='No place by that name.';found.append(none);}
    };
    find.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();choose(results[0]);}e.stopPropagation?.();};
    // v16.88: filters (update 14)
    const filters=document.createElement('fieldset');filters.id='grMapFilters';
    filters.style.cssText='display:flex;flex-wrap:wrap;gap:.2rem .9rem;flex-basis:100%;border:0;margin:0;padding:0;font:600 13px Arial,sans-serif';
    const legend=document.createElement('legend');legend.textContent='Show on map';legend.style.cssText='float:left;margin-right:.6rem';filters.append(legend);
    for(const [g,label] of [['jobs','Jobs'],['crew','Crew'],['garages','Garages'],['landmarks','Landmarks'],['food','Fast food']]){
      const lab=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.id='grMapFilter-'+g;box.checked=!hidden.has(g);
      box.onchange=()=>{setGroup(g,box.checked);GRCoreMap.redraw?.();};lab.append(box,' '+label);filters.append(lab);
    }
    note.setAttribute('aria-live','polite');note.style.flexBasis='100%';row.append(find,found,select,clear,back,note,filters);controls.append(row);ui={clear,note,back,dialog:document.getElementById('sessionPanel'),panel:document.getElementById('menu-page-map')};
    tap(stage,(x,y)=>{const r=stage.getBoundingClientRect();if(r.width&&r.height)snapSet(region[0]+(x-r.left)*region[2]/r.width,region[1]+(y-r.top)*region[3]/r.height,9*region[2]/r.width,r.width/region[2]);});
    refresh();
  }
  function shown(){if(!ui)return; for(const img of stage.querySelectorAll('[data-map-src]'))if(!img.getAttribute('src'))img.setAttribute('src',img.getAttribute('data-map-src'));reflect();}
  return {configure,shown,extraPins,plan,set,setPin,addOptions,clear:reset,snapSet,tap,radar,overview,menu,follow,search,shows,setGroup,nextTurn,groups:GROUPS,
    line(c,X,Z,width){c.save();paint(c,X,Z,width);c.restore()},get remaining(){return remaining();},distanceText,get status(){return status;},get hidden(){return [...hidden];},get target(){return target;},get foodTarget(){return foodTarget();},get path(){return points;},
    restore(){try{const d=JSON.parse(sessionStorage.getItem(memory));if(d)set(d.x,d.z,d.name,d.y,d.approach);}catch{}}};
})();


;/* @street-part city-life.js */
// Street-only driver and pedestrian responses. Timers use the simulation clock.
globalThis.GRCityLife=(()=>{
  const voices={timid:[2,233],normal:[3,185],assertive:[4,154]};
  const greetings={timid:['“Morning.”','“Excuse me.”'],normal:['“How’s it going?”','“What’s up?”'],assertive:['“Hey, Polvo!”','“Been a minute!”']};
  function voice(p){const v=voices[p.temper]||voices.normal;return [v[0],v[1]+p.id%27];}
  function greet(p){const lines=greetings[p.temper]||greetings.normal;return lines[p.id%lines.length];}
  function role(p){
    const n=p.id%10;
    if(n===0||n===5)return 'jogger';
    if(n===1||n===4||n===7)return 'commuter';
    if(n===2||n===8)return 'worker';
    return 'walker';
  }
  function routine(p,wardrobeRole){
    p.dailyRole=wardrobeRole||role(p);
    if(wardrobeRole==='jogger'||wardrobeRole==='worker')p.mask&=~(4|8|128);
    if(wardrobeRole==='bus rider')p.mask&=~(32|128);
    if(p.dailyRole==='jogger'&&p.m.clips.Run){p.gait='Run';p.clip='Run';p.pace*=.84;}
    if(p.dailyRole==='worker'&&p.m.clips.LeanWall)p.idles.push('LeanWall');
  }
  function preferred(p,list,random){
    if(!list.length)return null;
    const destinations=p.dailyRole==='bus rider'||p.dailyRole==='commuter'?['bus stop','bench']:
      p.dailyRole==='worker'?['shop entry','meters','meter']:p.dailyRole==='dog walker'?['psign','bikerack']:null;
    if(destinations&&random()<.76){const subset=list.filter(q=>destinations.includes(q[2]));if(subset.length)return subset[Math.floor(random()*subset.length)];}
    return list[Math.floor(random()*list.length)];
  }
  function stopClip(p,kind,random){
    if(kind==='bus stop')return p.m.clips.PhoneLook?'PhoneLook':'LookAround';
    if(kind==='shop entry'&&p.m.clips.LeanWall)return 'LeanWall';
    return p.idles[Math.floor(random()*p.idles.length)]||'Idle';
  }
  function heading(h){return ['northbound','eastbound','southbound','westbound'][(Math.round(h/(Math.PI/2))%4+4)%4];}
  function report(area,h,v){return (Math.abs(v)>1.1?', '+heading(h+(v<0?Math.PI:0)):'')+(area?' on '+area:'');}
  function corner(p,last,clock,walk){
    if(!last)return p;
    if(!p.search||p.search.seen!==last||clock>=p.search.until){
      const k=Math.floor(clock/5)+(p.id||0);let goal=last;
      for(let i=0;i<8;i++){
        const a=(k+i)*Math.PI/4,r=8+(k%4)*1.5;
        const x=last.x+Math.sin(a)*r,z=last.z+Math.cos(a)*r;
        if(walk(x,z,p.y)){goal={x,z};break;}
      }p.search={seen:last,until:clock+5+(p.id||0)%3,goal};
    }
    return p.search.goal;
  }
  function driver(c,player,red,siren,clock,ahead,side,horn){
    if(red||siren||Math.abs((player.y??c.y)-c.y)>2.4){c.obstructedAt=null;return;}
    const a=ahead(player.x,player.z),s=side(player.x,player.z);
    if(a<=0||a>11||Math.abs(s)>2.2||c.v>2.4){c.obstructedAt=null;return;}
    if(c.obstructedAt==null)c.obstructedAt=clock;
    if(c.id%3===1&&clock-c.obstructedAt>3.3&&clock>(c.protestUntil||0)){
      c.protestUntil=clock+14;c.hornAt=clock+10;horn(c,true);
    }
  }
  function trafficNotice(p,car,now,honk,gas){
    if(p.off||p.crew||p.fare||p.partner||!['walk','idle'].includes(p.mode)||Math.abs(p.y-car.y)>2.5||now<(p.trafficQuiet||0))return null;
    const d=Math.hypot(p.x-car.x,p.z-car.z);
    const horn=now-honk<.55&&d<17,rev=gas&&Math.abs(car.v)<2.8&&d<8;
    if(!horn&&!rev&&!(Math.abs(car.v)<.4&&d<5&&p.id%4===0))return null;
    p.trafficQuiet=now+(horn?7:13);
    return horn?(p.temper==='timid'?'Startle':'LookAround'):rev?'LookBehind':'LookAround';
  }
  function level(){
    const live=globalThis.GRStreetPulse?.live;if(!live)return .5;
    const k=(v,a,b)=>Math.max(0,Math.min(1,(v-a)/(b-a)));
    return +(k(live.cap,6,33)*.7+k(live.walkers??1,.49,1.38)*.3).toFixed(3);
  }
  return {routine,preferred,stopClip,voice,greet,heading,report,corner,driver,trafficNotice,get level(){return level()}};
})();


;/* @street-part downtown-detail.js */
// Rosa Parks Circle (2009) and the Grandville Ave brewery block: retired fixtures, place names,
// tree crowns, collision props and map sheets. The geometry is baked into city tile t_0_0.
window.GRDowntownDetail=(()=>{
  const data=GRData.get('downtown-clearance');
  function wrap(p){
    const xs=p.map(a=>a[0]),zs=p.map(a=>a[1]);
    return {p,left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...zs),bottom:Math.max(...zs)};
  }
  const clear=data.clear.map(wrap),walls=data.walls.map(wrap),solid=data.solid.map(wrap),open=data.open.map(wrap);
  const road=data.road.map(wrap),curbs=data.curbs.map(wrap);
  const places=data.places.map(p=>({...wrap(p.p),n:p.n}));
  const box=clear.concat(walls,road,curbs).reduce((b,a)=>[Math.min(b[0],a.left),Math.min(b[1],a.top),Math.max(b[2],a.right),Math.max(b[3],a.bottom)],[1e9,1e9,-1e9,-1e9]);
  function edge(poly,x,z){
    let best=Infinity;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const [ax,az]=poly[j],[bx,bz]=poly[i],dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz||1;
      const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/l));
      best=Math.min(best,Math.hypot(x-ax-t*dx,z-az-t*dz));
    }
    return best;
  }
  function contains(area,x,z,r=0){
    if(x<area.left-r||x>area.right+r||z<area.top-r||z>area.bottom+r)return false;
    const poly=area.p;let inside=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const a=poly[i],b=poly[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside;
    }
    return inside||(r>0&&edge(poly,x,z)<r);
  }
  const near=(x,z,r=0)=>x>box[0]-r&&x<box[2]+r&&z>box[1]-r&&z<box[3]+r;
  function replaced(x,z,r=0){
    if(!near(x,z,r))return false;
    for(const a of clear)if(contains(a,x,z,r))return true;
    for(const a of road)if(contains(a,x,z,r))return true;
    return false;
  }
  function blocks(x,z){
    if(!near(x,z,1))return false;
    for(const a of clear)if(contains(a,x,z,.8))return true;
    for(const a of solid)if(contains(a,x,z,.8))return true;
    for(const a of road)if(contains(a,x,z,.8))return true;
    return false;
  }
  function cutsSegment(x0,z0,x1,z1){
    const n=Math.max(1,Math.ceil(Math.hypot(x1-x0,z1-z0)/.5));
    for(let i=0;i<=n;i++)if(replaced(x0+(x1-x0)*i/n,z0+(z1-z0)*i/n))return true;
    return false;
  }
  // Neighbourhood kit: anything inside the new landforms goes; old wall fittings go with the old walls.
  const wallKinds=new Set(['bdoor','wall_ac','spout','spout_foot','fe_floor','fe_ladder','meters','crates','boxes','bags','bags2','pallets','grease','dumpster','cart','adecal']);
  const keepKinds=new Set(['curb','girder','pcap','hwlight']);
  // Long curb pieces that reach across a new street mouth, listed by position at build time.
  const kitDrop=new Set((data.kit||[]).map(p=>Math.round(p[0]*20)+','+Math.round(p[1]*20)));
  // The shipped tiles come with this already done (neighbourhoods.js, v16.98); it is here for a tool that bakes them
  // again. `kinds` is the kit's list of names: without it nothing is touched.
  function hood(file,hdr,I,kinds){
    if(!/^h_0_(0|-1)\.txt$/.test(file)||!I||!kinds?.length)return;
    // v16.97: the old walls' fittings are a tile's own instances. The block fill's dumpsters, carts and alley paving (the
    // tile's last part, from hdr.bfStart on) are the kit's own kinds now, and stay as they did as `bf_` copies.
    const runs=[],own=hdr.bfStart??hdr.n;
    for(const [cell,kind,start,count] of hdr.runs){
      const name=kinds[kind];let from=start;
      for(let i=start;i<start+count;i++){
        const x=I[i*12],z=I[i*12+2];
        const gone=near(x,z)&&((!keepKinds.has(name)&&(replaced(x,z)||(wallKinds.has(name)&&i<own&&walls.some(a=>contains(a,x,z)))))||
          road.some(a=>contains(a,x,z))||(name==='curb'&&(curbs.some(a=>contains(a,x,z))||kitDrop.has(Math.round(x*20)+','+Math.round(z*20)))));
        if(gone){if(i>from)runs.push([cell,kind,from,i-from]);from=i+1;}
      }
      if(from<start+count)runs.push([cell,kind,from,start+count-from]);
    }
    hdr.runs=runs;
  }
  function canopies(geometry){
    const key='0,0',src=geometry.tiles[key]||[],ox=500,oz=500,next=[];
    for(let i=0;i<src.length;i+=6){if(replaced(ox+src[i]*.1,oz+src[i+2]*.1))continue;for(let n=0;n<6;n++)next.push(src[i+n]);}
    for(const p of data.crowns)next.push(Math.round((p[0]-ox)*10),Math.round(p[1]*10),Math.round((p[2]-oz)*10),Math.round(p[3]*10),Math.round(p[4]*10),Math.round(p[5]*10));
    geometry.tiles[key]=next;
  }
  function place(x,z){
    if(!near(x,z,4))return '';
    for(const p of places)if(contains(p,x,z))return p.n;
    return '';
  }
  function walkable(x,z){
    if(!near(x,z))return null;
    for(const a of solid)if(contains(a,x,z))return false;
    for(const a of open)if(contains(a,x,z))return true;
    return null;
  }
  // Map sheets painted at build time over the radar, pause map and overhead view.
  // The overhead view uses the aerial palette; the pause map and radar their own lighter-street one.
  const sheets=data.sheets.map(s=>({...s,img:{}}));
  function image(s,kind){if(!s.img[kind]){const img=document.createElement('img');img.src=s[kind];s.img[kind]=img;}return s.img[kind];}
  function draw(ctx,s,kind,X,Y,w,h){const img=image(s,kind);if(img.complete&&img.naturalWidth)ctx.drawImage(img,X,Y,w,h);}
  function aerial(ctx,x,z,rx,rz){
    for(const s of sheets){const b=s.box;if(b[0]<x+rx&&b[2]>x-rx&&b[1]<z+rz&&b[3]>z-rz)draw(ctx,s,'src',b[0],b[1],b[2]-b[0],b[3]-b[1]);}
  }
  function radar(tile,cell){
    const g=tile.grid;if(!tile.radar)return;
    for(const s of sheets){
      const b=s.box;if(!(b[0]<g.x0+g.W*cell&&b[2]>g.x0&&b[1]<g.z0+g.H*cell&&b[3]>g.z0))continue;
      const img=image(s,'map'),c=tile.radar.getContext('2d');
      const paint=()=>draw(c,s,'map',(b[0]-g.x0)/cell,(b[1]-g.z0)/cell,(b[2]-b[0])/cell,(b[3]-b[1])/cell);
      if(img.complete&&img.naturalWidth)paint();else if(!img.complete&&globalThis.GRRadarImages)GRRadarImages.wait(tile,img,paint);
    }
  }
  function map(c,X,Y,s){for(const sh of sheets){const b=sh.box;draw(c,sh,'map',X(b[0]),Y(b[1]),(b[2]-b[0])*s,(b[3]-b[1])*s);}}
  return {replaced,blocks,cutsSegment,hood,canopies,place,walkable,aerial,radar,map,
    props:data.props,starts:data.starts,report:data.report};
})();


;/* @street-part belknap.js */
// One transparent map sheet covers these local ballfields, steps and city blocks.
window.GRBelknap=(()=>{
  const data={"box":[650,-1590,1290,-880],"clear":[[[1146.99,-1167.8],[1146.93,-1196.06],[1141.64,-1208.58],[1130.98,-1215.27],[1069.79,-1218.03],[1031.93,-1220.55],[1010.77,-1211.07],[993.41,-1187.52],[965.25,-1151.29],[900.2,-1154.69],[922.37,-1241.68],[937.39,-1300.66],[970.45,-1355.36],[1002.75,-1479.29],[1046.58,-1477.0],[1058.38,-1523.3],[1186.94,-1516.4],[1213.22,-1514.93],[1216.82,-1512.77],[1258.08,-1400.44],[1265.48,-1383.91],[1253.59,-1340.55],[1232.96,-1265.3],[1223.4,-1266.1],[1195.74,-1165.24]],[[986.88,-1418.28],[998.53,-1416.4],[1034.44,-1354.22],[1030.51,-1351.57],[1026.41,-1349.19],[1022.16,-1347.07],[1017.78,-1345.24],[1013.3,-1343.7],[1008.72,-1342.45],[1004.07,-1341.51],[999.37,-1340.88],[994.63,-1340.55],[989.89,-1340.53],[985.16,-1340.82],[980.45,-1341.43],[975.79,-1342.33],[971.21,-1343.55],[966.71,-1345.05],[962.32,-1346.85],[958.06,-1348.94],[953.94,-1351.29],[949.98,-1353.92],[946.21,-1356.79],[942.63,-1359.91],[939.26,-1363.25],[936.12,-1366.8],[933.22,-1370.56]],[[1114.69,-1431.79],[1126.43,-1432.97],[1177.13,-1382.11],[1174.01,-1378.54],[1170.66,-1375.18],[1167.1,-1372.04],[1163.34,-1369.15],[1159.4,-1366.5],[1155.29,-1364.12],[1151.04,-1362.02],[1146.66,-1360.19],[1142.17,-1358.66],[1137.59,-1357.42],[1132.94,-1356.49],[1128.24,-1355.86],[1123.5,-1355.54],[1118.76,-1355.53],[1114.03,-1355.84],[1109.32,-1356.45],[1104.67,-1357.36],[1100.08,-1358.58],[1095.59,-1360.1],[1091.2,-1361.91],[1086.94,-1364.0],[1082.83,-1366.36],[1078.88,-1368.99],[1075.11,-1371.87]],[[1071.53,-1308.79],[1074.53,-1233.85],[1158.47,-1237.21],[1155.47,-1312.15]],[[1118.22,-1549.68],[1119.81,-1496.7],[1173.78,-1498.32],[1172.19,-1551.3]],[[681.76,-1411.63],[691.53,-1342.32],[720.24,-1346.37],[710.47,-1415.68]],[[795.5,-912.2],[795.5,-907.8],[838.5,-907.8],[838.5,-912.2]],[[1043.28,-1137.82],[1045.96,-1148.7],[1037.52,-1150.78],[1034.84,-1139.9]],[[1072.4,-1179.87],[1072.89,-1191.76],[1063.8,-1192.13],[1063.31,-1180.24]],[[1036.39,-1164.53],[1047.58,-1164.97],[1047.21,-1174.47],[1036.02,-1174.03]],[[1141.3,-1180.07],[1141.79,-1191.96],[1133.1,-1192.33],[1132.61,-1180.44]],[[1187.04,-1179.4],[1175.84,-1179.5],[1175.76,-1170.4],[1186.96,-1170.3]],[[1226.56,-1178.16],[1227.88,-1189.98],[1218.44,-1191.04],[1217.12,-1179.22]],[[1256.76,-1182.08],[1257.33,-1193.27],[1248.64,-1193.72],[1248.07,-1182.53]],[[1217.09,-1119.6],[1228.99,-1119.7],[1228.91,-1128.8],[1217.01,-1128.7]]],"buildings":[[[1118.22,-1549.68],[1119.81,-1496.7],[1173.78,-1498.32],[1172.19,-1551.3]],[[681.76,-1411.63],[691.53,-1342.32],[720.24,-1346.37],[710.47,-1415.68]],[[1043.28,-1137.82],[1045.96,-1148.7],[1037.52,-1150.78],[1034.84,-1139.9]],[[1072.4,-1179.87],[1072.89,-1191.76],[1063.8,-1192.13],[1063.31,-1180.24]],[[1036.39,-1164.53],[1047.58,-1164.97],[1047.21,-1174.47],[1036.02,-1174.03]],[[1141.3,-1180.07],[1141.79,-1191.96],[1133.1,-1192.33],[1132.61,-1180.44]],[[1187.04,-1179.4],[1175.84,-1179.5],[1175.76,-1170.4],[1186.96,-1170.3]],[[1226.56,-1178.16],[1227.88,-1189.98],[1218.44,-1191.04],[1217.12,-1179.22]],[[1256.76,-1182.08],[1257.33,-1193.27],[1248.64,-1193.72],[1248.07,-1182.53]],[[1217.09,-1119.6],[1228.99,-1119.7],[1228.91,-1128.8],[1217.01,-1128.7]]],"start":{"x":996.3,"y":29.03,"z":-1449.8,"h":3.05,"walk":true,"n":"Belknap Park - Ball Fields"},"sports":[[[986.88,-1418.28],[998.53,-1416.4],[1034.44,-1354.22],[1030.51,-1351.57],[1026.41,-1349.19],[1022.16,-1347.07],[1017.78,-1345.24],[1013.3,-1343.7],[1008.72,-1342.45],[1004.07,-1341.51],[999.37,-1340.88],[994.63,-1340.55],[989.89,-1340.53],[985.16,-1340.82],[980.45,-1341.43],[975.79,-1342.33],[971.21,-1343.55],[966.71,-1345.05],[962.32,-1346.85],[958.06,-1348.94],[953.94,-1351.29],[949.98,-1353.92],[946.21,-1356.79],[942.63,-1359.91],[939.26,-1363.25],[936.12,-1366.8],[933.22,-1370.56]],[[1114.69,-1431.79],[1126.43,-1432.97],[1177.13,-1382.11],[1174.01,-1378.54],[1170.66,-1375.18],[1167.1,-1372.04],[1163.34,-1369.15],[1159.4,-1366.5],[1155.29,-1364.12],[1151.04,-1362.02],[1146.66,-1360.19],[1142.17,-1358.66],[1137.59,-1357.42],[1132.94,-1356.49],[1128.24,-1355.86],[1123.5,-1355.54],[1118.76,-1355.53],[1114.03,-1355.84],[1109.32,-1356.45],[1104.67,-1357.36],[1100.08,-1358.58],[1095.59,-1360.1],[1091.2,-1361.91],[1086.94,-1364.0],[1082.83,-1366.36],[1078.88,-1368.99],[1075.11,-1371.87]],[[1071.53,-1308.79],[1074.53,-1233.85],[1158.47,-1237.21],[1155.47,-1312.15]]],"crowns":[[985.81,34.22,-1216.15,7.24,7.035,7.059],[1183.3,38.27,-1309.25,5.52,4.623,5.382],[1225.52,39.02,-1374.77,5.36,6.834,5.226],[1236.46,38.18,-1374.96,6.78,4.958,6.6105],[1154.96,37.89,-1316.38,6.04,4.69,5.889],[1168.39,38.03,-1272.45,7.98,4.087,7.7805],[1057.92,36.59,-1284.16,6.88,6.164,6.708],[962.11,32.4,-1182.99,7.08,5.829,6.903],[1118.97,37.22,-1328.28,5.84,4.824000000000001,5.694],[1092.9,35.76,-1426.92,7.2,5.695,7.02],[1165.43,37.44,-1405.67,5.26,5.628000000000001,5.1285],[1083.99,35.41,-1428.31,5.48,5.494,5.343],[1155.67,37.47,-1423.65,6.02,6.633000000000001,5.8694999999999995],[933.31,30.59,-1247.99,5.8,5.829,5.654999999999999],[1182.29,34.97,-1494.65,5.26,4.288,5.1285],[953.92,31.73,-1213.46,7.2,5.4270000000000005,7.02],[1044.62,36.06,-1227.23,5.24,6.03,5.109],[1017.82,35.5,-1314.13,5.7,6.901000000000001,5.5575],[1226.5,37.38,-1423.88,5.96,5.159000000000001,5.811],[978.69,33.3,-1194.32,6.4,5.896000000000001,6.24],[1186.61,39.4,-1271.16,5.8,6.298000000000001,5.654999999999999],[1185.62,38.69,-1225.21,5.24,4.757,5.109],[1172.63,38.95,-1320.87,5.4,6.432,5.265000000000001],[1214.35,38.82,-1319.76,7.76,5.226,7.566],[1179.0,37.06,-1421.96,6.04,5.159000000000001,5.889],[1038.44,34.31,-1430.18,6.14,6.097,5.9864999999999995],[936.88,30.36,-1236.74,6.66,4.824000000000001,6.4935],[1057.7,36.76,-1322.57,6.3,6.834,6.1425],[1001,34.5,-1444,4.9,10.184,4.7775],[1010.5,34.78,-1444,4.22,9.715,4.1145],[1020.0,35.79,-1444,3.72,11.055000000000001,3.6270000000000002],[1029.5,35.1,-1444,4.52,8.978000000000002,4.406999999999999],[1039.0,36.76,-1444,4.82,11.658,4.6995000000000005],[1078,36.43,-1444,3.94,8.509,3.8415],[1087.5,38.33,-1444,3.88,11.926000000000002,3.783],[1097.0,36.88,-1444,4.78,8.509,4.6605],[1106.5,38.66,-1444,4.6,11.725000000000001,4.484999999999999],[1135.0,37.82,-1444,4.9,8.911000000000001,4.7775],[1144.5,39.39,-1444,4.32,11.725000000000001,4.212],[1154.0,37.96,-1444,3.7,8.509,3.6075],[1163.5,39.76,-1444,4.44,11.926000000000002,4.329000000000001],[1173.0,38.2,-1444,4.86,8.509,4.7385],[1182.5,39.86,-1444,4.02,11.658,3.9194999999999993],[1192.0,38.66,-1444,3.82,8.978000000000002,3.7245],[1224,39.79,-1446,4.72,10.988,4.601999999999999],[1224,39.38,-1436.5,4.68,9.782,4.563],[1224,41.03,-1408.0,4.88,11.926000000000002,4.758],[1224,39.54,-1398.5,4.4,8.576,4.29],[1224,41.16,-1389.0,3.7,11.591000000000001,3.6075],[1062,38.81,-1221.2,3.76,10.586,3.666],[1072,38.5,-1221.2,4.64,9.38,4.524],[1082,39.77,-1221.2,4.74,11.39,4.6215],[1092,38.74,-1221.2,3.84,8.71,3.7439999999999998],[1102,40.54,-1221.2,3.98,11.859,3.8805],[1132,40.35,-1221.2,3.72,10.117,3.6270000000000002],[1142,40.87,-1221.2,4.26,10.72,4.153499999999999],[1152,40.35,-1221.2,4.9,9.246,4.7775],[1162,41.6,-1221.2,4.18,11.457000000000003,4.0755],[1172,40.38,-1221.2,3.74,8.643,3.6465],[1192,40.98,-1221.2,4.8,9.179,4.68]],"labels":[{"n":"Belknap Park","x":1073,"z":-1403},{"n":"Division steps","x":816,"z":-910},{"n":"Belknap Ice Arena","x":1146,"z":-1524},{"n":"Monroe North","x":701,"z":-1379}],"hood":{"h_0_-2.txt":[[6465,2],[6470,1],[6482,1],[6492,7],[6501,4],[6507,2],[6588,3],[6594,3],[6599,1],[6602,3],[6607,1],[6662,1],[6678,1],[6697,2],[6715,1],[7262,1],[7264,1],[7266,1],[7268,1],[7273,2],[7282,8],[7292,1],[7309,1],[7311,4],[7318,1],[7354,2],[7366,1],[7369,3],[7400,2],[7466,2],[7469,2],[7477,3],[7481,1],[7494,2],[7500,2],[7513,2],[8415,1],[8421,1],[8425,1],[8432,1],[8434,7],[8453,5],[8638,1],[8645,2],[8684,1],[9178,1],[9184,8],[9193,1],[9197,18],[9224,1],[9238,20],[9261,29],[9309,7],[9340,1],[9347,28],[9382,9],[9399,7],[9409,3],[9414,1],[9418,7],[9426,3],[9430,5],[9437,11],[9454,12],[9470,5],[9476,1],[9535,1],[9538,1],[10956,1],[10961,1],[10964,1],[10975,3],[10979,3],[10990,3],[10994,8],[11003,22],[11026,4],[11032,2],[11039,1],[11041,1],[11043,1],[11046,2],[11055,2],[11060,14],[11093,1],[11116,3],[11122,1],[11128,1],[11156,1],[11158,3],[11162,15],[11187,2],[11199,11],[13227,1],[13229,1],[13322,1],[13328,4],[13333,2],[13336,1],[13338,1],[13430,1]],"h_0_-1.txt":[[1220,3],[1231,3],[1239,3],[1251,2],[1257,2],[1267,1],[1273,1]],"h_1_-2.txt":[[8362,2],[8367,2],[8375,1],[8382,1],[8386,2],[8411,1],[8437,5],[8493,8],[8576,4],[8581,2],[8584,4],[8593,1],[8600,1],[8627,2],[8644,1],[8650,1],[8654,2],[8660,1],[8686,1],[8697,1],[8699,1],[8707,1],[8785,1],[8795,1],[8802,1],[8806,1],[8818,1],[8822,2],[8838,5],[8863,6],[8871,12],[8887,2],[8947,1],[9003,1],[9007,6],[9014,7],[9031,2],[9048,2],[9055,2],[9061,1],[9065,1],[9067,4],[9075,1],[9077,2],[9083,4],[9089,3],[9104,2],[9118,1],[9122,3],[10582,21],[10605,9],[10616,29],[10649,15],[10666,2],[10669,6],[10676,160],[10838,35],[10924,9],[10934,16],[10951,60],[11016,68],[11087,45],[11136,28],[11166,30],[11198,10],[11209,11],[11221,8],[11286,3],[11290,5],[11316,1],[11343,1],[11525,1],[11528,1],[11548,1],[13021,309],[13400,62],[13467,1],[13469,193],[13663,15],[13679,8],[13688,18],[13707,15],[13773,7],[13786,1],[13789,1],[13839,2],[13873,6],[13909,1],[13979,1],[13993,1],[14019,1],[16001,5],[16009,3],[16014,1],[16016,2],[16020,1],[16023,1],[16029,2],[16037,11],[16071,1],[16077,15],[16094,2],[16099,2],[16145,23],[16169,13],[16192,4],[16225,3],[16238,2],[16243,2],[16256,3],[16261,1],[16266,3],[16277,3],[16282,1],[16289,6],[16297,1],[16301,6],[16313,10],[16327,2],[16330,3],[16339,1],[16404,1],[16411,1],[16413,3],[16417,3],[16421,1],[16423,2],[16426,2],[16429,1],[16431,2],[16436,1],[16443,6],[16458,2],[16481,2],[16498,3],[16504,36],[16571,1],[16573,3],[16579,34],[16635,7],[16644,3],[16651,5],[16662,7],[16674,4],[16684,1],[16688,3],[16692,1],[16701,1],[16703,1],[16707,4],[16715,2],[16726,2],[16729,2],[16736,2],[16788,1],[16790,1],[16795,1],[19388,1],[22485,1],[22489,1],[22497,1],[22505,1],[22512,1],[22516,1],[22598,25],[22624,16],[22738,39],[22783,1],[22786,1],[22891,2],[22894,2],[22899,3],[22904,1],[22906,2],[22910,1],[22912,1],[22915,2],[22918,2],[22922,1],[22924,2],[22927,2],[22935,1],[23078,1]]},"lights":[[978.74,47.11,-1418.69],[1006.38,48.59,-1414.22],[954.72,46.12,-1393.93],[1021.39,49.75,-1383.17],[952.69,46.63,-1350.3],[1009.59,49.71,-1341.12],[1106.72,51.34,-1430.08],[1134.58,51.8,-1432.88],[1089.87,51.55,-1399.98],[1157.07,52.7,-1406.73],[1099.13,52.32,-1357.31],[1156.48,53.29,-1363.06]],"pools":[[988.7,30.4,-1392.56],[1123.07,34.41,-1407.4]]},box=data.box;
  let atlas=null;
  function image(){if(!atlas){atlas=document.createElement('img');atlas.src='aerial/belknap.png';}return atlas;}
  function visible(x,z,X,Z){return x<box[2]&&X>box[0]&&z<box[3]&&Z>box[1];}
  function draw(ctx,X,Y,sx,sz){const img=image();if(img.complete&&img.naturalWidth)ctx.drawImage(img,X,Y,sx,sz);}
  function aerial(ctx,x,z,rx,rz){if(visible(x-rx,z-rz,x+rx,z+rz))draw(ctx,box[0],box[1],box[2]-box[0],box[3]-box[1]);}
  function radar(tile,cell){
    const g=tile.grid;if(!tile.radar||!visible(g.x0,g.z0,g.x0+g.W*cell,g.z0+g.H*cell))return;
    const img=image(),c=tile.radar.getContext('2d');
    function paint(){draw(c,(box[0]-g.x0)/cell,(box[1]-g.z0)/cell,(box[2]-box[0])/cell,(box[3]-box[1])/cell);}
    if(img.complete&&img.naturalWidth)paint();else if(!img.complete)GRRadarImages.wait(tile,img,paint);
  }
  function map(c,X,Y,s){draw(c,X(box[0]),Y(box[1]),(box[2]-box[0])*s,(box[3]-box[1])*s);}
  function wrap(p){const xs=p.map(a=>a[0]),zs=p.map(a=>a[1]);return {p,left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...zs),bottom:Math.max(...zs)};}
  const clear=data.clear.map(wrap),walls=data.buildings.map(wrap),sports=data.sports.map(wrap);
  function contains(area,x,z){
    if(x<area.left||x>area.right||z<area.top||z>area.bottom)return false;
    const poly=area.p;let inside=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const a=poly[i],b=poly[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside;
    }
    return inside;
  }
  function parkFitting(x,z){
    if(x<920||x>1190||z< -1440||z> -1215)return false;
    for(const a of sports)if(contains(a,x,z))return true;
    return false;
  }
  function walkable(x,z){
    if(x<box[0]||x>box[2]||z<box[1]||z>box[3])return null;
    for(const a of walls)if(contains(a,x,z))return false;
    for(const a of clear)if(contains(a,x,z))return true;
    return null;
  }
  function hood(file,hdr){
    const spans=data.hood[file];if(!spans)return;const runs=[];
    for(const [c,k,start,n] of hdr.runs){
      let j=start;
      for(const [lo,len] of spans){
        if(lo>=start+n)break;
        if(lo+len<=j)continue;
        if(lo>j)runs.push([c,k,j,lo-j]);
        j=Math.max(j,lo+len);
      }
      if(j<start+n)runs.push([c,k,j,start+n-j]);
    }
    hdr.runs=runs;
  }
  function canopies(geometry){
    for(const key of ['0,-1','0,-2','1,-1','1,-2']){
      const src=geometry.tiles[key]||[];
      const [kx,kz]=key.split(',').map(Number),ox=kx*1000+500,oz=kz*1000+500;
      const next=[];
      for(let i=0;i<src.length;i+=6){if(walkable(ox+src[i]*.1,oz+src[i+2]*.1)!==null)continue;
        for(let n=0;n<6;n++)next.push(src[i+n]);}
      for(const p of data.crowns){
        if(Math.floor(p[0]/1000)!==kx||Math.floor(p[2]/1000)!==kz)continue;
        next.push(Math.round((p[0]-ox)*10),Math.round(p[1]*10),Math.round((p[2]-oz)*10),
          Math.round(p[3]*10),Math.round(p[4]*10),Math.round(p[5]*10));
      }
      if(next.length||src.length)geometry.tiles[key]=next;
    }
  }
  // v16.47 (improvement list item 37): the field lights at night. Twelve lamp banks that carry across the north end,
  // and a wide pale pool on each infield for anyone close by.
  function glows(eye,night,glow){
    if(night<.3)return;
    for(const [x,y,z] of data.lights){
      const d=Math.hypot(x-eye[0],z-eye[2]);if(d>1400)continue;
      glow(x,y,z,d<250?3.4:5.0,1,.97,.86,night);
    }
    for(const [x,y,z] of data.pools)if(Math.hypot(x-eye[0],z-eye[2])<420)glow(x,y+.25,z,36,1,.97,.86,.22*night,3);
  }
  return {map,radar,aerial,walkable,parkFitting,canopies,hood,start:data.start,glows,lights:data.lights,pools:data.pools};
})();


;/* @street-part roosevelt-map.js */
// Load map tiles only near the corrected public streets, park and residential parcels.
window.GRRooseveltMap = (() => {
  const {start, tiles} = {"start":{"n":"Roosevelt Park - Godfrey Ave","x":-1180,"y":0.2,"z":3040,"h":2.423,"walk":true},"tiles":[{"id":"-2_2","box":[-1714.0,2403.7,-1000.0,2999.7]},{"id":"-2_3","box":[-1706.0,2999.7,-1000.0,3940.7]},{"id":"-1_2","box":[-1000.0,2571.7,-251.0,2999.7]},{"id":"-1_3","box":[-1000.0,2999.7,-78.0,3999.7]},{"id":"-1_4","box":[-652.0,3999.7,-299.0,4059.7]}]};
  const sheets = new Map();
  const intersects = (b,x,z,X,Z)=>x<b[2]&&z<b[3]&&X>b[0]&&Z>b[1];
  function sheet(row,kind) {
    const key=row.id+'/'+kind;
    if(!sheets.has(key)){
      const image=document.createElement('img');
      image.src='aerial/roosevelt/'+row.id+'-'+kind+'.png';
      sheets.set(key,image);
    }
    return sheets.get(key);
  }
  function paint(ctx,image,b){
    ctx.drawImage(image,b[0],b[1],b[2]-b[0],b[3]-b[1]);
  }
  function aerial(ctx,x,z,rx,rz){
    for(const row of tiles){
      if(!intersects(row.box,x-rx,z-rz,x+rx,z+rz))continue;
      const image=sheet(row,'roofs');
      if(image.complete&&image.naturalWidth)paint(ctx,image,row.box);
    }
  }
  function radar(tile,cell){
    const g=tile.grid;
    for(const row of tiles){
      if(!tile.radar||!intersects(row.box,g.x0,g.z0,g.x0+g.W*cell,g.z0+g.H*cell))continue;
      const image=sheet(row,'radar'),canvas=tile.radar;
      function draw(){
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        ctx.save();ctx.imageSmoothingEnabled=false;
        ctx.setTransform(1/cell,0,0,1/cell,-g.x0/cell,-g.z0/cell);
        paint(ctx,image,row.box);
        ctx.restore();
      }
      if(image.complete&&image.naturalWidth)draw();
      else if(!image.complete)GRRadarImages.wait(tile,image,draw);
    }
  }
  return {start,aerial,radar};
})();


;/* @street-part district-places.js */
// These small, fitted roof sheets are drawn only when Pew or the arena is visible.
window.GRDowntownPlaces=(()=>{
  const data=GRData.get('start-points');
  const css=c=>'rgb('+c.join(',')+')';
  function outline(ctx,p){ctx.beginPath();ctx.moveTo(...p[0]);for(let i=1;i<p.length;i++)ctx.lineTo(...p[i]);ctx.closePath();}
  function sheet(parcel,detail){
    if(!parcel.sheets)parcel.sheets={};
    const level=detail?'roof':'radar';if(parcel.sheets[level])return parcel.sheets[level];
    const [x,z,X,Z]=parcel.bounds,m=detail?2:1;
    const img=document.createElement('canvas');img.width=Math.ceil((X-x)*m);img.height=Math.ceil((Z-z)*m);
    const ctx=img.getContext('2d',{willReadFrequently:true});ctx.setTransform(m,0,0,m,-x*m,-z*m);
    for(const s of parcel.shapes){
      outline(ctx,s.p);
      ctx.fillStyle=detail?css(s.c||(s.k==='ground'?[138,134,118]:[122,117,106])):
        s.k==='roof'?'#24262c':s.k==='water'?'#2f587e':'#7a756a';
      ctx.fill();
      if(!detail||s.k!=='roof')continue;
      ctx.save();ctx.clip();ctx.lineWidth=.9;ctx.strokeStyle='#454749';ctx.stroke();
      const xx=s.p.map(v=>v[0]),zz=s.p.map(v=>v[1]),left=Math.min(...xx),right=Math.max(...xx),top=Math.min(...zz),bottom=Math.max(...zz);
      if(s.id==='van-andel-arena'){
        const cx=(left+right)/2,cz=(top+bottom)/2;
        ctx.save();ctx.translate(cx,cz);ctx.rotate(.1742);
        ctx.fillStyle='#a3a4a2';ctx.beginPath();ctx.ellipse(0,0,46,62,0,0,Math.PI*2);ctx.fill();
        ctx.lineWidth=1.5;ctx.strokeStyle='#7e8383';for(let i=-50;i<=50;i+=9){ctx.beginPath();ctx.moveTo(-43,i);ctx.lineTo(43,i);ctx.stroke();}
        ctx.restore();
      }else if(s.id==='pew-tower'){
        ctx.fillStyle='#9a9e98';ctx.fillRect((left+right)/2-2.1,(top+bottom)/2-2.1,4.2,4.2);
      }else{
        ctx.strokeStyle='#71645c';ctx.lineWidth=1.5;ctx.strokeRect(left+2,top+2,right-left-4,bottom-top-4);
        const w=Math.min(7,(right-left)*.19),d=Math.min(4,(bottom-top)*.16);
        ctx.fillStyle='#8c9090';ctx.fillRect(left+5,top+5,w,d);ctx.fillRect(left+7+w,top+5,w*.8,d);
      }
      ctx.restore();
    }
    return parcel.sheets[level]=img;
  }
  function paint(ctx,left,top,right,bottom,detail){
    for(const p of data.parcels){
      const [x,z,X,Z]=p.bounds;if(left>X||right<x||top>Z||bottom<z)continue;
      ctx.drawImage(sheet(p,detail),x,z,X-x,Z-z);
    }
  }
  function aerial(ctx,x,z,rx,rz){
    paint(ctx,x-rx,z-rz,x+rx,z+rz,true);
    if(rx>320||!data.parcels.some(p=>p.bounds[0]<x+rx&&p.bounds[2]>x-rx&&p.bounds[1]<z+rz&&p.bounds[3]>z-rz))return;
    ctx.save();ctx.font='bold 4px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.lineWidth=.65;ctx.strokeStyle='#383633';ctx.fillStyle='#f4ecd8';
    for(const label of data.labels){
      if(Math.abs(label.x-x)>rx||Math.abs(label.z-z)>rz)continue;
      const name=label.n.replace('Richard M. ','').replace('Beckering Family ','');
      ctx.strokeText(name,label.x,label.z);ctx.fillText(name,label.x,label.z);
    }
    ctx.restore();
  }
  function radar(t,cell){
    if(!t.radar)return;const g=t.grid,ctx=t.radar.getContext('2d',{willReadFrequently:true});
    ctx.save();ctx.setTransform(1/cell,0,0,1/cell,-g.x0/cell,-g.z0/cell);
    paint(ctx,g.x0,g.z0,g.x0+g.W*cell,g.z0+g.H*cell,false);ctx.restore();
  }
  return {starts:data.starts,labels:data.labels,parcels:data.parcels,aerial,radar};
})();


;/* @street-part core-ai.js */
// District weights select from the actual loaded car and outfit packs at spawn time.
window.GRCoreAI=(()=>{
  const looks={
    downtown:{cardigan:4,cherry_coat:3,courier:2},
    industrial:{field_vest:5,denim_shirt:4,courier:2},
    west:{varsity:4,denim_shirt:3,courier:2},
    southwest:{denim_shirt:3,cherry_coat:2,varsity:2},
    midtown:{cardigan:3,cherry_coat:3},
    eastown:{courier:3,varsity:2,denim_shirt:2},
    creston:{denim_shirt:3,field_vest:2},
    zoo:{field_vest:3,varsity:3}
  };
  const cars={
    industrial:{pickup:5,truck:7,van:5,wagon:2}, downtown:{coupe:3,trail:2,taxi:5,sedan:4,hatch:2},
    west:{hatch:4,wagon:3,sedan:2,breeze:3}, southwest:{sunset:3,pickup:4,truck:3,cruiser:2},
    midtown:{sedan:4,hatch:2,estate:2,compact:2}, eastown:{hatch:4,wagon:3,estate:2,compact:2},
    creston:{wagon:4,truck:2,sedan:2}, zoo:{wagon:4,van:3,hatch:2}
  };
  const dayDensity={industrial:.42,west:.67,southwest:.54,midtown:.67,eastown:.67,creston:.51,zoo:.57};
  const identity=n=>n;
  function choose(items,weights,name,random){
    let sum=0;
    for(const item of items)sum+=weights?.[name(item)]??1;
    let draw=random()*sum;
    for(const item of items){draw-=weights?.[name(item)]??1;if(draw<0)return item;}
    return items[items.length-1];
  }
  function id(x,z){return GRPlayArea.district(x,z).id;}
  function model(items,x,z,random){return choose(items,cars[id(x,z)],identity,random);}
  function outfit(pool,rigs,x,z,random){return choose(pool,looks[id(x,z)],i=>rigs[i].name,random);}
  function density(x,z,hour,night){
    const zone=id(x,z),lunch=hour>=11&&hour<14;
    if(zone==='downtown')return night?.5:lunch?1.15:.95;
    if(!night&&hour>=9&&hour<21&&(Math.abs(z-6080)<460||Math.hypot(x-3381,z-1317)<420))return lunch?1.05:.92;
    const day=dayDensity[zone]??.52;
    return night?day*.55:Math.min(.83,day+(lunch?.07:0));
  }
  return {model,outfit,density};
})();

