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
  function blocks(x,z,r=.23){
    return stores.some(s=>{
      const dx=x-s.x,dz=z-s.z,c=Math.cos(s.a),si=Math.sin(s.a);
      return Math.abs(dx*c-dz*si)<s.w/2+r&&Math.abs(dx*si+dz*c)<s.depth/2+r;
    });
  }
  const panes={"eastown-1433":[{"p":{"id":"pane:eastown-1433:1482","kind":"glass","variant":"shop","x":3380.564112604686,"y":46.78,"base":46.78,"z":1300.8222703417882,"h":1.555796326794892,"hl":1.1849999999999898,"hw":0.09,"sill":0.6599999999999966,"top":2.6599999999999966},"offset":1482,"indices":[988,989,990,988,990,991]},{"p":{"id":"pane:eastown-1433:1782","kind":"glass","variant":"shop","x":3383.453787485782,"y":46.78,"base":46.78,"z":1300.7789219673948,"h":1.555796326794892,"hl":1.1849999999999898,"hw":0.09,"sill":0.6599999999999966,"top":2.6599999999999966},"offset":1782,"indices":[1188,1189,1190,1188,1190,1191]},{"p":{"id":"pane:eastown-1433:2082","kind":"glass","variant":"shop","x":3386.253472491688,"y":46.78,"base":46.78,"z":1300.736923542377,"h":1.555796326794892,"hl":1.1849999999999898,"hw":0.09,"sill":0.6599999999999966,"top":2.6599999999999966},"offset":2082,"indices":[1388,1389,1390,1388,1390,1391]},{"p":{"id":"pane:eastown-1433:2382","kind":"glass","variant":"shop","x":3389.133148497763,"y":46.78,"base":46.78,"z":1300.693725162359,"h":1.555796326794892,"hl":1.1849999999999898,"hw":0.09,"sill":0.6599999999999966,"top":2.6599999999999966},"offset":2382,"indices":[1588,1589,1590,1588,1590,1591]},{"p":{"id":"pane:eastown-1433:2574","kind":"glass","variant":"shop","x":3383.465556294429,"y":46.78,"base":46.78,"z":1300.8967586982685,"h":1.5557963267950752,"hl":0.4650000000002078,"hw":0.09,"sill":0.8500000000000014,"top":2.1899999999999977},"offset":2574,"indices":[1716,1717,1718,1716,1718,1719]}],"eastown-billys":[{"p":{"id":"pane:eastown-billys:1296","kind":"glass","variant":"shop","x":3393.1162609000385,"y":46.97,"base":46.97,"z":1301.0687793516174,"h":1.5557963267948978,"hl":1.1799999999999313,"hw":0.09,"sill":0.5700000000000003,"top":2.4299999999999997},"offset":1296,"indices":[864,865,866,864,866,867]},{"p":{"id":"pane:eastown-billys:1626","kind":"glass","variant":"shop","x":3395.87595040586,"y":46.97,"base":46.97,"z":1301.0273809041,"h":1.5557963267949182,"hl":1.1649999999999832,"hw":0.09,"sill":0.5700000000000003,"top":2.4299999999999997},"offset":1626,"indices":[1084,1085,1086,1084,1086,1087]},{"p":{"id":"pane:eastown-billys:1956","kind":"glass","variant":"shop","x":3398.545650036492,"y":46.97,"base":46.97,"z":1300.987332405958,"h":1.5557963267949242,"hl":1.1599999999999244,"hw":0.09,"sill":0.5700000000000003,"top":2.4299999999999997},"offset":1956,"indices":[1304,1305,1306,1304,1306,1307]},{"p":{"id":"pane:eastown-billys:2286","kind":"glass","variant":"shop","x":3401.2553451672084,"y":46.97,"base":46.97,"z":1300.9466839303159,"h":1.5557963267949453,"hl":1.144999999999976,"hw":0.09,"sill":0.5700000000000003,"top":2.4299999999999997},"offset":2286,"indices":[1524,1525,1526,1524,1526,1527]},{"p":{"id":"pane:eastown-billys:2616","kind":"glass","variant":"shop","x":3403.3051145465324,"y":46.97,"base":46.97,"z":1300.915935083428,"h":1.5557963267946961,"hl":0.5100000000000549,"hw":0.09,"sill":0.5700000000000003,"top":2.4299999999999997},"offset":2616,"indices":[1744,1745,1746,1744,1746,1747]},{"p":{"id":"pane:eastown-billys:2880","kind":"glass","variant":"shop","x":3398.5374960922845,"y":46.97,"base":46.97,"z":1301.1104685630928,"h":1.5557963267948307,"hl":0.4650000000002096,"hw":0.09,"sill":0.8500000000000014,"top":2.1899999999999977},"offset":2880,"indices":[1920,1921,1922,1920,1922,1923]}],"eastown-mckendree":[{"p":{"id":"pane:eastown-mckendree:1362","kind":"glass","variant":"shop","x":3408.265972156859,"y":47.14,"base":47.14,"z":1300.835280982845,"h":1.5557963267948354,"hl":1.0749999999998412,"hw":0.09,"sill":0.2700000000000031,"top":4.189999999999998},"offset":1362,"indices":[908,909,910,908,910,911]},{"p":{"id":"pane:eastown-mckendree:1512","kind":"glass","variant":"shop","x":3415.3489255311697,"y":47.14,"base":47.14,"z":1300.9790568408275,"h":1.5557963267948567,"hl":1.3650000000000497,"hw":0.09,"sill":0.35999999999999943,"top":2.780000000000001},"offset":1512,"indices":[1008,1009,1010,1008,1010,1011]}]};
  for(const store of stores)store.panes=panes[store.id];
  window.GREastown={place,stores,frontage,adverts,xz,palette,blocks};
})();
