// A held stick describes one world-space course. Only manual pans steer that course.
// A fresh deflection uses the current view. This keeps an automatic U-turn from
// feeding back into movement and spiralling the player around the camera.
const GRFootCamera=(()=>{
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  function create(){
    let anchor,previous,rate,cooldown,rest;
    function clear(){anchor=null;previous=null}
    function reset(){clear();rate=0;cooldown=0;rest=0}
    reset();
    function aim(yaw,angle){
      if(anchor===null){anchor=yaw;rest=.085}
      else {
        const turn=Math.abs(wrap(angle-previous));
        if(turn>.55){anchor=yaw;rest=.085}
        else if(turn>.015){
          // Rolling the stick to the new forward position hands steering back gradually.
          const before=wrap(previous+anchor-yaw),after=wrap(angle+anchor-yaw);
          if(Math.abs(after)>Math.abs(before)||Math.abs(angle)<.14)
            anchor=wrap(anchor+wrap(yaw-anchor)*Math.min(1,turn/Math.max(.16,Math.abs(previous))));
        }
      }
      previous=angle;
      return wrap(anchor+angle);
    }
    function pan(change){if(anchor!==null)anchor=wrap(anchor+change);cooldown=1.35;rate=0}
    function step(yaw,facing,dt,moving,manual){
      dt=Math.min(.1,Math.max(dt,0));
      if(manual)pan(0);
      else cooldown=Math.max(0,cooldown-dt);
      rest=Math.max(0,rest-dt);
      if(manual||rest>0||cooldown>(moving?.92:0)){rate=0;return yaw}
      let error=wrap(facing-yaw);
      if(Math.abs(error)>3.07&&rate*error<0)error=Math.sign(rate)*(2*Math.PI-Math.abs(error));
      if(Math.abs(error)<.001){rate=0;return wrap(facing)}
      const cap=moving?3.85:2.85;
      const desired=Math.min(cap,Math.max(-cap,error*4.6));
      if(rate*desired<0)rate=0;
      rate+=(desired-rate)*(1-Math.exp(-dt*13));
      return wrap(yaw+Math.sign(error)*Math.min(Math.abs(error),Math.abs(rate)*dt));
    }
    return {reset,clear,aim,pan,step,get settling(){return cooldown<=0}};
  }
  return {create};
})();
