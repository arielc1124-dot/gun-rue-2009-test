// The street owns one set of mutable game records for the life of the page.
// Respawn and save restoration update those records in place.
// Arm a single lighter reload when the browser loses the graphics context.
// This tab's settings and saves are untouched. F5 and the recovery button
// both use the flag, and opening the game later starts at the chosen quality.
const GRGraphicsRecovery = (() => {
  const key='gr2009.graphics.once';
  let active=false;
  try {
    const value=sessionStorage.getItem(key);
    if(value!==null){
      sessionStorage.removeItem(key);
      const age=Date.now()-Number(value);
      active=age>=0&&age<300000;
    }
  } catch {}
  function arm(){
    try { sessionStorage.setItem(key,String(Date.now()));return true; }
    catch { return false; }
  }
  return Object.freeze({active,arm});
})();
const GRRuntime = Object.freeze({
  graphicsRecovery: GRGraphicsRecovery,
  lowMemory: GRGraphicsRecovery.active || navigator.deviceMemory > 0 && navigator.deviceMemory <= 2,
  // A phone or tablet: touch first. It gets a lighter picture and 30 frames a second unless asked otherwise (v16.53).
  handheld: (() => { try { return /iPhone|iPad|iPod|Android/.test(navigator.userAgent || '') || (navigator.maxTouchPoints > 0 && typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches); } catch (e) { return false; } })(),
  car: {x: 0, y: 0, z: 0, h: Math.PI / 2, v: 0, steer: 0, pitch: 0, roll: 0, waiting: true},
  pedestrians: [],
  patrolCars: [],
  crime: {wanted: 0, cash: 250, lostT: 0, seenAt: null, seen: false, seenCheck: 0, bustT: 0, busted: 0, t: 0, lastRaise: -99, lastRam: -99,
            heli: null, msgT: 0, subT: 0, job: null, sprayCool: 0, spawnT: 0, cid: 0, pendingProp: null, near: null, hintT: 0, megT: 0}
});
globalThis.GRRuntime = GRRuntime;
