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
      people:[{id:'steward',name:'the steward',x:8.15,z:3.9,look:[1,1],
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
    ['tool','Alpine Tool & Die','Machine floor','Time office','tile','Marlene','Check the rack by the clock. I left you the last good die.'],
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
      walls,props,people:[{id,name:who,x:6.29,z:7.53,line,look:[-1,1],colors:{legs:'#323444',shoes:'#342f28',coat:index%2?'#365467':'#924f39',panel:'#d9c496',arms:'#957463',hands:'#c69d71',skin:'#bf8c67',hair:'#302529',back:'#653e30',cap:'#353c45'}}]};
  }
  // v16.85: api.onTalk(roomId, personId) returns a conversation: {lines:[[who,text],…], ask:{yes:{label,lines,act},
  // no:{…}}}. The interior shows it a line at a time (E, Enter or Next), then the two answers (Y or N, or a tap).
  const p={x:0,z:0,walk:0,dir:[0,1],room:''}, keys=new Set(), api={open,close,isOpen:()=>!!current,has:id=>Object.hasOwn(rooms,id),onClose:null,onTalk:null,
    talking:()=>!!talk,talk:()=>startTalk(),advance:()=>advance(),answer:id=>answer(id),near:()=>nearPerson()?.id||null,
    walkTo:(x,z)=>{if(current&&!collides(current,x,z)){p.x=x;p.z=z;return true;}return false;}};
  let talk=null, prompt=null, panel=null;
  let current=null, stage, canvas, ctx, heading, place, raf=0, before=0, savedFocus, inId='', view={w:0,h:0,dpr:1,s:1,ox:0,oy:0}, lastAnnounced='';
  const mats={
    brown:['#795c45','#9b785a','#ae8b6c'],oak:['#6c5139','#866044','#a67d53'],walnut:['#513f32','#644a3b','#88664a'],indigo:['#3f4e60','#55647a','#768398'],
    maroon:['#55383a','#704a4c','#936267'],cream:['#8b8475','#bfb4a2','#e0d4b9'],bone:['#857760','#b1a18c','#cbbba2'],sage:['#58635a','#6b7d68','#93a08b'],
    fern:['#4c4a36','#65745a','#79896b'],navy:['#3b454e','#60717a','#748791'],plain:['#665149','#826758','#9b8269'],pattern:['#785b50','#9d7964','#ba9b81']
  };
  function project(x,z,y=0) {
    const {ox,oy,s}=view;return [ox+(x-z)*s,oy+(x+z)*s*.49-y*s*.82];
  }
  function poly(points,fill,stroke) {
    ctx.beginPath();
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.6;ctx.stroke();}
  }
  function shape(x,z,w,d,y,fill,stroke) {poly([project(x,z,y),project(x+w,z,y),project(x+w,z+d,y),project(x,z+d,y)],fill,stroke);}
  function cuboid(x,z,w,d,y,h,m,outline=null) {
    const a=project(x,z,y+h),b=project(x+w,z,y+h),c=project(x+w,z+d,y+h),e=project(x,z+d,y+h);
    poly([b,project(x+w,z,y),project(x+w,z+d,y),c],m[0],outline);
    poly([e,c,project(x+w,z+d,y),project(x,z+d,y)],m[1],outline);
    poly([a,b,c,e],m[2],outline);
  }
  function line(a,b,co) {
    ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineWidth=Math.max(.65,view.s*.017);ctx.strokeStyle=co;ctx.stroke();
  }
  const shade=(hex,k)=>{
    const n=parseInt(hex.slice(1),16);
    const r=((n>>16)&255)+k,g=((n>>8)&255)+k,b=(n&255)+k;
    return 'rgb('+[r,g,b].map(v=>Math.max(0,Math.min(255,v))).join(',')+')';
  };
  function floor(o) {
    const c=color[o.f], wood=o.f==='oak', st=wood?.43:o.f==='carpet'?1.85:.87;
    if(wood){
      for(let iz=0;iz<Math.ceil(o.d/st);iz++){
        const zz=o.z+iz*st,dd=Math.min(st,o.d-iz*st),shift=(iz%2)*.83;
        for(let ix=-1;ix<Math.ceil(o.w/1.63);ix++){
          const a=Math.max(0,ix*1.63+shift), b=Math.min(o.w,(ix+1)*1.63+shift);
          if(b<=a)continue;
          shape(o.x+a,zz,b-a,dd,0,shade(c,((ix*41+iz*37)%15)-5),'#45332955');
          if(b-a>.7)line(project(o.x+a+.14,zz+dd*.73),project(o.x+b-.17,zz+dd*.72),'#dfb68535');
        }
      }
    }else for(let ix=0;ix<Math.ceil(o.w/st);ix++)for(let iz=0;iz<Math.ceil(o.d/st);iz++){
      const ww=Math.min(st,o.w-ix*st),dd=Math.min(st,o.d-iz*st),x=o.x+ix*st,z=o.z+iz*st;
      shape(x,z,ww,dd,0,shade(c,((ix*47+iz*29)%13)-5),o.f==='carpet'?'#584d4e33':'#514e4b69');
      if(o.f==='marble'&&ww>.5&&dd>.5)line(project(x+.13,z+dd*.69),project(x+ww*.83,z+dd*.31),'#f1e4cc6e');
    }
  }
  function wall(o) {
    const [x,z,w,d,h,col]=o,c=color[col],m=[shade(c,-27),shade(c,-15),shade(c,8)];
    cuboid(x,z,w,d,0,h,m);
    // dark sill and subtle wall panels.
    cuboid(x,z,w+.013,d+.013,0,.085,[shade(c,-45),shade(c,-37),shade(c,-27)]);
    if(h>2 && w>2){
      const panel=col==='navy'?['#393f43','#617b84','#9db1ad']:['#57484b','#739395','#a3b5a6'], scale=col==='navy'?1.22:1;
      for(let i=1.5;i<w-1;i+=3.02){
        cuboid(x+i,z+d-.020,.88*scale,.06,.54,1.23,panel);
        for(let j=0;j<2;j++)cuboid(x+i+.39*scale*j+.05,z+d+.042,.29*scale,.016,.65,1.00,['#66838e','#73898e','#a1abaa']);
        cuboid(x+i-.07,z+d+.04,1.01*scale,.14,.54,.07,m);
      }
    }
  }
  const flat=(x,z,r,c)=>{const [a,b]=project(x,z);ctx.beginPath();ctx.ellipse(a,b,view.s*r,view.s*r*.43,0,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();};
  function furniture(o) {
    const {kind,x,z,w,d,h,palette}=o, m=mats[palette], C=(a,b,c,e,y,k,mm)=>cuboid(x+a,z+b,c,e,y,k,mm||m);
    const black=['#252729','#323334','#555a58'];
    if(kind==='rug'){
      shape(x,z,w,d,.012,m[0]);shape(x+.07,z+.08,w-.14,d-.16,.014,m[1]);shape(x+.14,z+.15,w-.28,d-.30,.016,m[2]);
      if(palette==='pattern')for(let i=.33;i<w-.18;i+=.32)shape(x+i,z+.21,.10,d-.42,.021,m[0]);return;
    }
    flat(x+w*.56,z+d*.57,Math.min(w,d)*.6,'#12121228');
    switch(kind){
      case 'sofa':
        C(0,0,w,d,.06,.32);
        C(0,0,w,d*.32,.26,h-.26);
        C(0,d*.23,.22,d*.77,.24,.32);C(w-.22,d*.23,.22,d*.77,.24,.32);
        for(let i=0;i<2;i++)C(.25+i*(w-.49)/2,d*.25,(w-.53)/2,d*.64,.36,.105,m.map(v=>shade(v,8)));
        C(.30,.35,.26,.22,.46,.11,mats.cream);C(w-.57,.33,.26,.22,.46,.095,mats.bone);break;
      case 'table':case 'coffee':case 'desk':
        for(const a of [.035,w-.10])for(const b of [.035,d-.10])C(a,b,.065,.065,0,h-.04);
        C(0,0,w,d,h-.09,.095);
        if(kind==='desk'){
          C(.12,.095,.38,.21,h+.008,.21,black);C(.13,.28,.30,.13,h,.035,mats.navy);
          if(inId.startsWith('lake-')){
            C(.63,.068,.62,.36,h,.49,mats.bone);C(.68,.432,.52,.021,h+.067,.366,['#253035','#336774','#4e8282']);
            for(let j=0;j<4;j++)C(.734,.457,.29+.068*(j%2),.011,h+.13+j*.066,.014,mats.cream);
            C(.66,.49,.53,.156,h,.047,mats.cream);C(1.42,.39,.11,.19,h,.058,black);
            C(1.438,.44,.075,.098,h+.057,.01,mats.indigo);
          }
        }
        if(kind==='coffee')C(w*.44,d*.34,.25,.18,h+.01,.038,mats.indigo);
        if(kind==='table'){C(w*.44,d*.34,.27,.22,h+.01,.038,mats.bone);C(w*.47,d*.39,.18,.11,h+.048,.12,mats.fern);}break;
      case 'television':
        C(0,0,w,d,.03,.32);
        C(w*.26,.06,w*.51,d*.78,.35,h-.33,black);
        C(w*.29,d*.84,w*.44,.016,.42,h-.45,['#22282b','#35454b','#5b6d6a']);break;
      case 'lamp':C(.07,.07,w-.14,d-.14,.05,.08,mats.walnut);C(w/2-.022,d/2-.022,.05,.05,.12,h-.38,mats.walnut);C(0,0,w,d,h-.28,.29,m);break;
      case 'tabletop':C(0,0,w,d,0,h);break;
      case 'plant':
        C(.055,.04,w-.11,d-.08,0,.3,mats.maroon);
        for(let j=0;j<6;j++)C((j%3)*w*.27,.04+Math.floor(j/3)*d*.39,w*.42,d*.45,.30,h*(.44+j%3*.08),m.map(v=>shade(v,(j%3-1)*12)));break;
      case 'chair':
        for(const a of [.02,w-.08])for(const b of [.02,d-.08])C(a,b,.06,.06,0,.42);
        C(0,0,w,d,.40,.08,m);
        C(.05,.01,w-.10,.09,.47,h-.47,m);break;
      case 'counter':
        C(0,0,w,d,0,h-.08);
        for(let j=.13;j<w-.24;j+=.71)C(j,d,.50,.015,.17,.58,m.map(v=>shade(v,-9)));
        C(-.02,-.012,w+.04,d+.045,h-.09,.10,mats.bone);
        C(w*.56,d*.29,w*.19,d*.47,h+.008,.026,black);C(w*.65,d*.29,.018,.03,h+.02,.115,mats.navy);break;
      case 'range':
        C(0,0,w,d,0,h);
        C(.10,d,.49,.023,.64,.10,black);
        for(let a of [.16,.44])for(let b of [.11,.39])C(a,b,.117,.13,h+.006,.026,black);break;
      case 'fridge':
        C(0,0,w,d,0,h);C(0,d,w,.020,h*.66,.03,black);C(.09,d,.018,.032,h*.40,.21,black);break;
      case 'bed':
        C(0,0,w,d,.04,.25,mats.walnut);C(0,0,w,.12,.18,.59,mats.walnut);
        C(.035,.10,w-.07,d-.14,.30,h-.30,mats.cream);
        C(.048,d*.31,w-.096,d*.66,h+.005,.055,m);C(.08,.19,w*.38,.42,h,.073,mats.bone);C(w*.54,.19,w*.38,.42,h,.073,mats.cream);break;
      case 'dresser':
        C(0,0,w,d,0,h);for(let i=0;i<3;i++){C(.06,d,w-.12,.016,h*(.16+i*.24),h*.19,m);C(w*.38,d+.02,w*.20,.025,h*(.24+i*.24),.039,mats.bone);}break;
      case 'bath':
        C(0,0,w,d,0,h);C(.10,.13,w-.20,d-.24,h+.007,.022,mats.navy);
        C(.34,.057,.025,.066,h+.01,.14,black);break;
      case 'vanity':
        C(0,0,w,d,0,h);C(.12,.1,w-.24,d-.21,h+.01,.035,mats.cream);break;
      case 'bench':
        for(let a of [.07,w-.19])C(a,.05,.13,d-.1,0,h-.04,mats.navy);C(0,0,w,d,h-.11,.12);break;
      case 'case':
        if(inId==='lake-market'||inId==='lake-mall'){
          const vinyl=inId==='lake-mall',packs=[mats.cream,mats.indigo,mats.maroon,mats.fern,mats.sage,mats.oak];
          C(0,0,w,d,.01,.19,m);C(.04,.06,w-.08,.09,.17,h-.22,m);
          for(let shelf=0;shelf<3;shelf++){
            const y=.21+shelf*.409;
            C(0,0,w,d,y,.072,m);
            for(let j=0;j<6;j++){
              const tint=packs[(j*5+shelf+Math.floor(x))%6],k=.215+((j+shelf)%3)*.039;
              C(.045+j*.135,d-.23,.11,.21,y+.077,k,tint);
              C(.05+j*.135,d-.012,.088,.022,y+.135,.048,mats.cream);
            }
              for(let j=0;j<6&&.38+j*.26<d;j++){
                C(w-.18,.16+j*.26,.168,.2,y+.072,vinyl?.32:.23,packs[(2*j+shelf)%6]);
              C(w-.01,.19+j*.26,.021,.12,y+.17,.06,mats.cream);
            }
          }
          C(0,.03,w,d-.02,h-.085,.09,m);break;
        }
        C(0,0,w,d,0,.64,mats.walnut);C(.03,.03,w-.06,d-.06,.64,h-.64,m);
        C(w*.20,.15,w*.31,.18,h+.012,.040,mats.cream);C(w*.58,.14,w*.24,.29,h+.017,.04,mats.maroon);break;
      default:C(0,0,w,d,0,h);
    }
  }
  // Polvo's colours. v16.85: the same retro figure draws the people who wait in a room (room.people).
  const POLVO={legs:'#292a34',shoes:'#a6ad9f',coat:'#37323b',panel:'#4a525f',arms:'#273139',hands:'#b88b6f',skin:'#bb8969',back:'#75554d',hair:'#302a2a',cap:'#65636b'};
  function figure(fx,fz,walkPhase,dir,c) {
    const s=view.s,[x,y]=project(fx,fz);
    flat(fx+.07,fz+.05,.205,'#17171860');
    ctx.save();ctx.translate(Math.floor(x),Math.floor(y));ctx.scale(s,s);
    // Retro silhouette with stepped feet, jacket panels and sparse warm highlights.
    const walk=Math.sin(walkPhase)*.08, face=dir[0]+dir[1]>.12;
    ctx.fillStyle=c.legs;ctx.fillRect(-.133,-.64,.118,.55+walk);ctx.fillRect(.015,-.64,.118,.55-walk);
    ctx.fillStyle=c.shoes;ctx.fillRect(-.145,-.095+walk,.135,.065);ctx.fillRect(.014,-.095-walk,.135,.065);
    ctx.fillStyle=c.coat;ctx.fillRect(-.19,-1.08,.38,.46);ctx.fillStyle=c.panel;ctx.fillRect(-.16,-1.065,.32,.38);
    ctx.fillStyle=c.arms;ctx.fillRect(-.24,-1.02,.069,.26+walk);ctx.fillRect(.17,-1.03,.068,.24-walk);
    ctx.fillStyle=c.hands;ctx.fillRect(-.23,-.775+walk,.05,.075);ctx.fillRect(.18,-.797-walk,.051,.073);
    ctx.fillStyle=face?c.skin:c.back;ctx.fillRect(-.104,-1.30,.207,.224);
    ctx.fillStyle=c.hair;ctx.fillRect(-.105,-1.325,.21,.061);ctx.fillRect(-.117,-1.291,.030,.148);
    ctx.fillStyle=c.cap;ctx.fillRect(-.12,-1.324,.24,.043);
    if(face){ctx.fillStyle='#4d3933';ctx.fillRect(-.054,-1.23,.025,.018);ctx.fillRect(.033,-1.23,.024,.018);ctx.fillStyle='#d6a4851f';ctx.fillRect(.044,-1.205,.036,.099);ctx.fillStyle='#89917d';ctx.fillRect(-.078,-1.049,.156,.045);}
    ctx.restore();
  }
  function character() {figure(p.x,p.z,p.walk,p.dir,POLVO);}
  // The nearest person Polvo can talk to, within arm's reach of a conversation.
  const TALK_REACH=1.75;
  function nearPerson(){
    let best=null,d=TALK_REACH;
    for(const o of current?.people||[]){const k=Math.hypot(p.x-o.x,p.z-o.z);if(k<d){best=o;d=k;}}
    return best;
  }
  function fit() {
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,window.devicePixelRatio||1);
    if(!w||!h)return;
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
    const {minX,minZ,maxX,maxZ}=bounds(current);
    const narrow=w<680, roomW=maxX-minX+maxZ-minZ;
    const s=Math.min(w/(roomW+(narrow?1.55:5.3)),h/((roomW*.49)+(narrow?5.9:5.3)));
    const lineX=(minX+maxX-minZ-maxZ)/2;
    const lineY=.49*(minX+maxX+minZ+maxZ)/2-.84;
    view={w,h,dpr,s,ox:w*.5-lineX*s,oy:h*(narrow?.468:.51)-lineY*s};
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
  function paint() {
    if(!view.s||!view.w||!view.h)return;
    ctx.setTransform(view.dpr,0,0,view.dpr,0,0);const {w,h}=view;
    const bg=ctx.createRadialGradient(w/2,h*.46,h*.10,w/2,h*.46,Math.max(w,h)*.75);
    bg.addColorStop(0,current.ext);bg.addColorStop(1,'#121719');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
    const r=bounds(current);shape(r.minX-.16,r.minZ-.11,r.maxX-r.minX+.36,r.maxZ-r.minZ+.33,-.10,'#121513');
    for(const o of current.rooms)floor(o);
    const [ex,ez]=current.spawn;flat(ex,ez+.48,.30,'#e9be7430');
    const [gx,gy]=project(ex,ez+.48,.04);
    ctx.fillStyle='#f5d296';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold '+Math.max(8,view.s*.28)+'px system-ui';ctx.fillText('EXIT',gx,gy);
    const back=current.walls.filter(w=>w[4]>2);
    for(const wallRec of back)wall(wallRec);
    for(const o of current.props.filter(o=>o.kind==='rug'))furniture(o);
    const drawables=current.props.filter(o=>o.kind!=='rug').map(o=>({depth:o.x+o.z+(o.w+o.d)*.58,draw:()=>furniture(o)}));
    for(const o of current.walls.filter(w=>w[4]<=2)) {
      // Subdivide long low walls so objects remain correctly occluded near door jambs.
      const [x,z,w,d,h,col]=o,n=Math.ceil(Math.max(w,d)/.53);
      for(let i=0;i<n;i++){const a=w>d?[x+i*w/n,z,w/n,d,h,col]:[x,z+i*d/n,w,d/n,h,col];drawables.push({depth:a[0]+a[1]+(a[2]+a[3])*.53,draw:()=>wall(a)});}
    }
    for(const o of current.people||[])drawables.push({depth:o.x+o.z,draw:()=>figure(o.x,o.z,0,o.look,o.colors)});
    drawables.push({depth:p.x+p.z,draw:character});drawables.sort((a,b)=>a.depth-b.depth);
    for(const o of drawables)o.draw();
  }
  const bindings={KeyW:'up',ArrowUp:'up',KeyA:'left',ArrowLeft:'left',KeyS:'down',ArrowDown:'down',KeyD:'right',ArrowRight:'right'};
  function frame(t) {
    if(!current)return;
    const dt=Math.min(.05,(t-before)/1000||.016);before=t;
    const lr=Number(keys.has('right'))-Number(keys.has('left')),ud=Number(keys.has('down'))-Number(keys.has('up'));
    let redraw=false;
    if((lr||ud)&&!talk){
      const l=Math.hypot(lr,ud)*Math.SQRT2,dx=(lr+ud)/l,dz=(ud-lr)/l,velocity=2.24;
      const x=p.x+dx*velocity*dt,z=p.z+dz*velocity*dt;
      let moved=false;
      if(x!==p.x&&!collides(current,x,p.z)){p.x=x;moved=true;}
      if(z!==p.z&&!collides(current,p.x,z)){p.z=z;moved=true;}
      if(moved){p.walk=(p.walk+dt*15)%6.283;p.dir=[dx,dz];redraw=true;}
    }else if(p.walk){p.walk=0;redraw=true;}
    const here=locationAt(current,p.x,p.z)?.name||'Interior';
    if(here!==lastAnnounced){lastAnnounced=here;place.textContent=here;}
    updatePrompt();
    if(redraw)paint();raf=requestAnimationFrame(frame);
  }
  function resize(){if(current){fit();paint();}}
  // ---- v16.85: talking to someone in the room
  function updatePrompt(){
    if(!prompt)return;
    const o=talk?null:nearPerson();
    prompt.hidden=!o;
    if(o&&prompt.dataset.who!==o.id){prompt.dataset.who=o.id;prompt.querySelector('span').textContent='E: talk to '+o.name;}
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
    stage.setAttribute('aria-label','Walkable building interior');
    const style=document.createElement('style');style.textContent=`
    dialog.gri{box-sizing:border-box;position:fixed;inset:0;width:100%;height:100%;height:100dvh;max-width:none;max-height:none;min-width:0;min-height:0;margin:0;padding:0;border:0;overflow:hidden;background:#182022;color:#f3e3c7;font:15px/1.35 system-ui,sans-serif;touch-action:none}
    dialog.gri:not([open]){display:none} .gri::backdrop{background:#121619}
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
    stage.innerHTML='<canvas aria-label="Indoor floor and character"></canvas><div class="gri-top"><div class="gri-title"><small></small><h2></h2><span></span></div><button class="gri-exit" type="button" aria-label="Exit to street">Exit to street</button></div><div class="gri-room"><strong aria-live="polite"></strong><span>WASD or arrows to move · Esc to exit</span></div><div class="gri-pad" aria-label="Indoor touch controls"><button type="button" data-go="up" aria-label="Move up">▲</button><button type="button" data-go="left" aria-label="Move left">◀</button><button type="button" data-go="down" aria-label="Move down">▼</button><button type="button" data-go="right" aria-label="Move right">▶</button></div>';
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
    window.addEventListener('keydown',e=>key(e,true),true);window.addEventListener('keyup',e=>key(e,false),true);
    window.addEventListener('resize',resize);window.addEventListener('blur',()=>keys.clear());document.addEventListener('visibilitychange',()=>keys.clear());
  }
  function open(id) {
    if(!api.has(id)||current)return false;
    if(!stage)mount();
    current=rooms[id];inId=id;savedFocus=document.activeElement;keys.clear();lastAnnounced='';before=0;
    Object.assign(p,{x:current.spawn[0],z:current.spawn[1],dir:[-1,-1],walk:0});
    heading.querySelector('small').textContent=current.tag;heading.querySelector('h2').textContent=current.name;heading.querySelector('span').textContent=current.label;
    stage.showModal();stage.querySelector('.gri-exit').focus({preventScroll:true});fit();paint();
    raf=requestAnimationFrame(frame);return true;
  }
  function close() {
    if(!current)return false;
    const id=inId;talk=null;if(panel)panel.hidden=true;if(prompt)prompt.hidden=true;
    current=null;inId='';keys.clear();cancelAnimationFrame(raf);
    for(const b of stage.querySelectorAll('.held'))b.classList.remove('held');
    stage.close();if(savedFocus?.isConnected)savedFocus.focus({preventScroll:true});
    if(typeof api.onClose==='function')api.onClose(id);
    return true;
  }
  // Node test support, not exposed to the browser.
  if(typeof module==='object'&&module.exports)module.exports={rooms,collides,locationAt};
  else window.GRInteriors=api;
})();
