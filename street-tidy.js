// Street tidy (v16.92, scripts/street_tidy_build.py): parked cars left out because they stood across a lane with no
// room at the curb, or on a freeway lane.
window.GRStreetTidy=(()=>{const drop=new Set(["-11307,-5255", "-1976,20786", "-1984,-20427", "-2891,20400", "-3143,1330", "-3143,20001", "-3879,27228", "-3970,34238", "-4243,28783", "-4308,-3790", "-4309,28960", "-4393,23759", "-850,19375", "1032,16175", "14148,-6446", "20708,-7163", "2915,13005", "2981,13005"]);
  return {dropped:(x,z)=>drop.has(Math.round(x*10)+','+Math.round(z*10))};})();
