// One in-game minute per second of unpaused play. The manual presets also set the clock.
const GRDaylight=(()=>{
  const anchors=[[0,'night'],[4.5,'night'],[6.4,'dawn'],[9,'noon'],[15,'noon'],[18.3,'sunset'],[20.4,'dusk'],[22,'night'],[24,'night']];
  const starts={sunset:18.3,noon:12,night:0,winter:13};
  function create(presets){
    let hour=starts.sunset,live=true,winter=false,selected='sunset',cached=null,minute=-1;
    const dawn={...presets.sunset,hor:[.89,.69,.60],zen:[.39,.49,.69],sunCol:[1,.83,.71],tint:[1,.98,.97]};
    const dusk={...presets.night,hor:[.45,.30,.38],zen:[.12,.16,.32],night:.68,sky:[.38,.37,.49],fog:[.39,.32,.40],sunCol:[.54,.40,.48]};
    const modes={...presets,dawn,dusk};
    function select(key){if(Object.hasOwn(starts,key)){hour=starts[key];selected=key;winter=key==='winter';minute=-1;}}
    function sample(){
      const m=Math.floor(hour*60+1e-8)%1440;if(cached&&minute===m)return cached;minute=m;
      const i=anchors.findIndex(v=>v[0]>hour),[t,a]=anchors[i-1],[end,b]=anchors[i];
      let f=(hour-t)/(end-t);f=f*f*(3-2*f);const mix=(u,v,k)=>u+(v-u)*k;
      const scene={};for(const key of Object.keys(presets.noon)){
        const u=modes[a][key],v=modes[b][key];
        scene[key]=Array.isArray(u)?u.map((n,j)=>mix(n,v[j],f)):mix(u,v,f);
      }
      const angle=(hour-6)*Math.PI/12;
      scene.sun=[Math.cos(angle)*.92,Math.max(.10,Math.sin(angle))*(winter?.56:1),.27];
      if(winter){
        const flat=(1-scene.night)*.8;
        for(const k of ['zen','hor','sky','gnd','fog','sunCol','tint'])scene[k]=scene[k].map((n,j)=>mix(n,presets.winter[k][j],flat));
        scene.fogD=mix(scene.fogD,presets.winter.fogD,flat);scene.snow=1;
      }
      cached=scene;return scene;
    }
    return {select,sample,advance(dt){if(live)hour=(hour+Math.max(0,dt)/60)%24;return sample();},get hour(){return hour;},
      get live(){return live;},set live(v){live=!!v;minute=-1;},get selected(){return selected;},
      label(){const m=Math.floor(hour*60+1e-8)%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');},
      snapshot(){return {hour,winter,live,selected};},
      restore(s){if(!s||!Number.isFinite(s.hour)||!Object.hasOwn(starts,s.selected))return;select(s.selected);hour=((s.hour%24)+24)%24;winter=!!s.winter;live=s.live!==false;minute=-1;}
    };
  }
  return {create};
})();
