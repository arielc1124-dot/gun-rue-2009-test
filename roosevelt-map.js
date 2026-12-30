// Load map tiles only near the corrected public streets, park and residential parcels.
window.GRRooseveltMap = (() => {
  const {start, tiles} = {"start":{"n":"Roosevelt Park - Godfrey Ave","x":-1180,"y":0.2,"z":3040,"h":2.423,"walk":true},"tiles":[{"id":"-2_2","box":[-1714.0,2403.7,-1000.0,2999.7]},{"id":"-2_3","box":[-1706.0,2999.7,-1000.0,3940.7]},{"id":"-1_2","box":[-1000.0,2571.7,-251.0,2999.7]},{"id":"-1_3","box":[-1000.0,2999.7,-78.0,3999.7]},{"id":"-1_4","box":[-652.0,3999.7,-299.0,4059.7]}]};
  const sheets = new Map();
  const intersects = (b,x,z,X,Z)=>x<b[2]&&z<b[3]&&X>b[0]&&Z>b[1];
  function sheet(row,kind) {
    const key=row.id+'/'+kind;
    if(!sheets.has(key)){
      const image=document.createElement('img');
      image.src='aerial/roosevelt/'+row.id+'-'+kind+'.png';
      sheets.set(key,image);
    }
    return sheets.get(key);
  }
  function paint(ctx,image,b){
    ctx.drawImage(image,b[0],b[1],b[2]-b[0],b[3]-b[1]);
  }
  function aerial(ctx,x,z,rx,rz){
    for(const row of tiles){
      if(!intersects(row.box,x-rx,z-rz,x+rx,z+rz))continue;
      const image=sheet(row,'roofs');
      if(image.complete&&image.naturalWidth)paint(ctx,image,row.box);
    }
  }
  function radar(tile,cell){
    const g=tile.grid;
    for(const row of tiles){
      if(!tile.radar||!intersects(row.box,g.x0,g.z0,g.x0+g.W*cell,g.z0+g.H*cell))continue;
      const image=sheet(row,'radar'),canvas=tile.radar;
      function draw(){
        const ctx=canvas.getContext('2d');
        ctx.save();ctx.imageSmoothingEnabled=false;
        ctx.setTransform(1/cell,0,0,1/cell,-g.x0/cell,-g.z0/cell);
        paint(ctx,image,row.box);
        ctx.restore();
      }
      if(image.complete&&image.naturalWidth)draw();
      else if(!image.complete)GRRadarImages.wait(tile,image,draw);
    }
  }
  return {start,aerial,radar};
})();
