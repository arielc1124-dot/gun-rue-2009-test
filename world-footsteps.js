// The fixture lookup remains synchronous. Prefetch the nine surrounding km squares
// before spawn, then refresh them on area changes in both views.
const GRFootPatches=Object.create(null);
globalThis.GRFootPatchStream=(()=>{
  const available=new Set(["-1_-1","-1_-2","-1_-3","-1_-4","-1_-5","-1_-6","-1_-7","-1_-8","-1_0","-1_1","-1_2","-1_3","-1_4","-1_5","-1_6","-2_-1","-2_-2","-2_-3","-2_-4","-2_-5","-2_-6","-2_-7","-2_-8","-2_0","-2_1","-2_2","-2_3","-2_4","-2_5","-2_6","-3_-1","-3_-2","-3_-3","-3_-4","-3_-5","-3_0","-3_1","-3_2","-4_-1","-4_-2","-4_-3","-4_-4","-4_0","-4_1","-4_2","-5_-1","-5_-2","-5_-3","-5_-4","-5_-5","-5_0","-5_1","-5_2","-6_-1","-6_-2","-6_-3","-6_-4","-6_-5","-6_0","-6_1","-6_2","0_-1","0_-2","0_-3","0_-4","0_-5","0_-6","0_-7","0_-8","0_0","0_1","0_2","0_3","0_4","0_5","0_6","1_-1","1_-2","1_-3","1_-4","1_-5","1_-6","1_-7","1_-8","1_0","1_1","1_2","1_3","1_4","1_5","1_6","2_-1","2_-2","2_-3","2_-4","2_-5","2_-6","2_-7","2_-8","2_0","2_1","2_2","2_3","2_4","2_5","2_6","3_-1","3_-2","3_-3","3_-4","3_-5","3_-6","3_-7","3_-8","3_0","3_1","3_2","3_3","3_4","3_5","3_6","4_-1","4_-2","4_-3","4_-4","4_-5","4_-6","4_-7","4_-8","4_1","4_2","4_3","4_4","4_5","4_6","5_-2","5_-3","5_-4","5_-5","5_-6","5_-7","5_-8"]),cache=new Map();
  let previous='',lastRequest=Promise.resolve(),retryAt=0;
  function request(x,z){
    const i=Math.floor(x/1000),j=Math.floor(z/1000),key=i+'_'+j;
    if(key===previous&&(!retryAt||performance.now()<retryAt))return lastRequest;
    previous=key;retryAt=0;const next=new Set();
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){const cell=a+'_'+b;if(available.has(cell))next.add(cell);}
    for(const [cell,item] of cache)if(!next.has(cell)){
      for(const k of item.keys)delete GRFootPatches[k];
      cache.delete(cell);
    }
    const all=[];
    for(const cell of next){
      let item=cache.get(cell);
      if(!item){
        item={keys:[],promise:null};cache.set(cell,item);
        item.promise=fetch('world/feet/'+cell+'.json').then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();}).then(data=>{
          if(cache.get(cell)!==item)return;
          item.keys=Object.keys(data);Object.assign(GRFootPatches,data);
        }).catch(()=>{
          if(cache.get(cell)===item){cache.delete(cell);retryAt=performance.now()+2500;}
        });
      }
      all.push(item.promise);
    }
    lastRequest=Promise.all(all);return lastRequest;
  }
  return {request};
})();
