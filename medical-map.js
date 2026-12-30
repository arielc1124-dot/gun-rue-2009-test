// Shared north-up images are baked once from the same campus footprints as the street meshes.
window.GRMedicalMap = (() => {
  const {box, start, roads} = {"start":{"n":"Medical Mile - Michigan St","x":715,"y":15.69,"z":-314,"h":1.606,"walk":true},"labels":[{"n":"Michigan St NE","x":858,"z":-321.9,"a":0.035},{"n":"Coit Ave NE","x":955.3,"z":-360,"a":-1.5},{"n":"Bostwick Ave NE","x":904.9,"z":-238,"a":-1.508},{"n":"College Ave NE","x":1393,"z":-246,"a":-1.55},{"n":"Monroe Ave NW","x":222,"z":-277,"a":-1.42},{"n":"Division Ave N","x":654,"z":-398,"a":-1.33},{"n":"Lafayette Ave NE","x":1164,"z":-384,"a":-1.55}],"box":[480,-550,1432,-128],"roads":[{"from":"Lafayette Avenue","to":"Coit Avenue NE","box":[935,-590,992,-330.5],"oldLabel":"Lafayette Ave"},{"from":"Prospect Avenue NE","to":"Lafayette Avenue NE","box":[1146,-590,1192,-317],"oldLabel":"Prospect Ave"},{"from":"Bridge Street and Michigan Street","to":"Michigan Street NE","box":[120,-430,1455,-283]}]};
  const [west, north, east, south] = box;
  const sheets = new Map();

  function intersects(x, z, X, Z) {
    return x < east && z < south && X > west && Z > north;
  }
  function sheet(detail) {
    if (!sheets.has(detail)) {
      const img = document.createElement('img');
      img.src = 'aerial/medical-' + (detail ? 'roofs' : 'radar') + '.png';
      sheets.set(detail, img);
    }
    return sheets.get(detail);
  }
  function drawAerial(ctx, x, z, radiusX, radiusZ) {
    if (!intersects(x-radiusX,z-radiusZ,x+radiusX,z+radiusZ)) return;
    const img = sheet(true);
    if (img.complete && img.naturalWidth) ctx.drawImage(img,west,north,east-west,south-north);
  }
  function drawRadar(tile, cellSize) {
    const g = tile.grid;
    if (!tile.radar || !intersects(g.x0,g.z0,g.x0+g.W*cellSize,g.z0+g.H*cellSize)) return;
    const img = sheet(false), canvas = tile.radar;
    function draw() {
      const ctx = canvas.getContext('2d');
      ctx.save();ctx.imageSmoothingEnabled = false;
      ctx.setTransform(1/cellSize,0,0,1/cellSize,-g.x0/cellSize,-g.z0/cellSize);
      ctx.drawImage(img,west,north,east-west,south-north);
      ctx.restore();
    }
    if (img.complete && img.naturalWidth) draw();
    else if (!img.complete) GRRadarImages.wait(tile,img,draw);
  }
  function localName(x, z, original) {
    if (x<120 || x>1460 || z< -605 || z> -277) return original;
    for (const r of roads) {
      if (x>=r.box[0] && x<=r.box[2] && z>=r.box[1] && z<=r.box[3] && original===r.from) return r.to;
    }
    return original;
  }
  return {start,drawAerial,drawRadar,localName};
})();
