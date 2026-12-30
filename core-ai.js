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
    industrial:{truck:7,van:5,wagon:2}, downtown:{taxi:5,sedan:4,hatch:2},
    west:{hatch:4,wagon:3,sedan:2}, southwest:{classic:4,truck:3,cruiser:2},
    midtown:{sedan:4,hatch:2,classic:2}, eastown:{hatch:4,wagon:3,classic:2},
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
    if(zone==='downtown')return night?.45:lunch?1:.82;
    const day=dayDensity[zone]??.52;
    return night?day*.55:Math.min(.83,day+(lunch?.07:0));
  }
  return {model,outfit,density};
})();
