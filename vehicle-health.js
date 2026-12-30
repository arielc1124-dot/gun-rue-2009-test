// Damage records use 0..1000 HP. The meter observes them without changing them.
// v16.48 (improvement list item 47): the meter is for when damage matters. It stays out of the way while the car is
// whole and steady, shows for 5 s whenever the car is hit (and 2.5 s when it is repaired, 3 s on getting into a car
// that is already damaged), and stays up while the car is below a quarter. A hit flashes the frame and shows the part
// of the bar it took away, which then drains. On a narrow phone the label shortens and the percentage gets bigger.
const GRVehicleHealth=(()=>{
  const SHOW=5000,REPAIR=2500,ENTER=3000,HOLD=150,DRAIN=700,FLASH=450,LOW=25;
  function mount(root,now=()=>performance.now()){
    const label=root.querySelector('#vehicleHealthLabel');
    const number=root.querySelector('#vehicleHealthValue');
    const fill=root.querySelector('#vehicleHealthFill');
    const loss=root.querySelector('#vehicleHealthLoss');
    let target=null,until=0,previous=-1,kind='',subject=undefined,lastHp=NaN,lastPercent=-1;
    let showUntil=0,lossFrom=0,lossTo=0,lossAt=-1e9,hitAt=-1e9,lossShown=-1,flash='';
    const hp=value=>typeof value==='number'?value:value?.hp;
    const toPercent=value=>value<=0?0:Math.max(1,Math.min(100,Math.round(value/10)));
    function clear(){target=null;until=0;}
    function hide(){if(!root.hidden)root.hidden=true;subject=undefined;lastHp=NaN;lastPercent=-1;showUntil=0;}
    function lossNow(t){
      if(t-lossAt>=HOLD+DRAIN)return 0;
      return (lossFrom-lossTo)*(1-Math.max(0,Math.min(1,(t-lossAt-HOLD)/DRAIN)));
    }
    function update(vehicle,showTarget=true){
      const t=now(),active=hp(vehicle);
      if(Number.isFinite(active)||!showTarget||t>=until)clear();
      const own=Number.isFinite(active),value=own?active:hp(target);
      if(!Number.isFinite(value)){hide();return;}
      const caption=own?'Vehicle health':'Target vehicle',short=own?'Car':'Target';
      const percent=toPercent(value);
      // What is being watched: the car itself (or the meter's own kind when it is only a number) or the target.
      const who=own?(typeof vehicle==='object'?vehicle:'own'):target;
      if(who!==subject){
        subject=who;lossAt=-1e9;hitAt=-1e9;
        showUntil=own?(percent<100?t+ENTER:0):Infinity;
      }else if(value<lastHp-.5){
        // A hit: the bar loses what it took, from wherever the last loss still showed.
        const shown=lastPercent+lossNow(t);
        lossFrom=Math.max(shown,lastPercent);lossTo=percent;lossAt=t;hitAt=t;
        if(own)showUntil=t+SHOW;
      }else if(value>lastHp+.5){if(own)showUntil=Math.max(showUntil,t+REPAIR);lossAt=-1e9;}
      lastHp=value;lastPercent=percent;
      if(own&&t>=showUntil&&percent>LOW){if(!root.hidden)root.hidden=true;return;}
      if(kind!==caption){
        label.textContent=caption;if(label.dataset)label.dataset.short=short;root.setAttribute('aria-label',caption);kind=caption;
      }
      if(previous!==percent){
        number.textContent=percent+'%';root.setAttribute('aria-valuenow',String(percent));
        root.setAttribute('aria-valuetext',percent+'%');
        root.dataset.band=percent<=LOW?'low':percent<=55?'worn':'good';
        fill.style.width=percent+'%';previous=percent;
      }
      const drop=Math.round(lossNow(t)*10)/10;
      if(loss&&drop!==lossShown){loss.style.left=percent+'%';loss.style.width=drop+'%';lossShown=drop;}
      const lit=t-hitAt<FLASH?'1':'';
      if(lit!==flash){root.dataset.hit=lit;flash=lit;}
      if(root.hidden)root.hidden=false;
    }
    return {update,clear,hit(record){
      if(!record||!Number.isFinite(hp(record)))return;
      target=record;until=now()+2200;
    }};
  }
  return {mount};
})();
