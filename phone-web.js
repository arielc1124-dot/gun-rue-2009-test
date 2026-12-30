(()=>{
 document.addEventListener('click',e=>{
   if(e.target.closest?.('[data-act=title]')&&confirm('Return to the main menu? Unsaved progress will be lost.'))location.assign('./');
 },true);
 if(!document.getElementById('gl'))return;
 if(navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches){
   const hint=document.createElement('div');
   hint.id='orientationHint';hint.role='status';
   hint.textContent='Turn sideways for wider controls';
   document.body.append(hint);
   let first=true;
   const media=matchMedia('(orientation:portrait)');
   const show=()=>{
     hint.hidden=!media.matches;clearTimeout(show.timer);
     if(media.matches)show.timer=setTimeout(()=>hint.hidden=true,first?6500:3500);
     first=false;
   }
   media.addEventListener('change',show);show();
   document.addEventListener('visibilitychange',()=>{if(document.hidden)document.querySelectorAll('.pad .on').forEach(b=>b.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true})))});
 }
})();
