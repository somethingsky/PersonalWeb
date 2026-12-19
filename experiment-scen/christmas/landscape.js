import {silence} from './music.js';

const ridges = [
  {
    points: [[0,.70],[.09,.62],[.137,.65],[.205,.57],[.25,.64],[.302,.59],[.39,.71],[.47,.65],
      [.53,.68],[.64,.60],[.695,.65],[.788,.53],[.848,.62],[.911,.57],[1,.68]],
    crest: '#49759d', base: '#193559', snow: '#92bcdf', shade: '#496c94',
  },
  {
    points: [[0,.76],[.073,.70],[.131,.58],[.176,.70],[.22,.64],[.266,.73],[.348,.60],[.397,.67],
      [.444,.65],[.53,.77],[.618,.73],[.683,.68],[.743,.55],[.791,.61],[.842,.72],[.927,.64],[1,.73]],
    crest: '#385c81', base: '#0a172c', snow: '#a5bfda', shade: '#35597e',
  },
  {
    points: [[0,.81],[.09,.75],[.146,.77],[.225,.71],[.283,.77],[.352,.74],[.41,.81],[.51,.86],
      [.60,.83],[.655,.76],[.703,.79],[.775,.74],[.83,.78],[.905,.69],[.943,.735],[1,.75]],
    crest: '#18324e', base: '#050d1f', snow: '#6285a5', shade: '#233e5c',
  },
];

export function landscape(canvas) {
  const context = canvas.getContext('2d');
  const plate = document.createElement('canvas');
  const terrain = plate.getContext('2d');
  let width = 0, height = 0, ratio = 1;
  let contours = [], ice = [];
  let mountains = new Path2D();
  const horizon = new Uint8Array(256);
  let seed = 145;
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 | 0) >>> 0) / 4294967296;
  const stars = Array.from({length: 410}, () => [random(), random() * .67, random(), random()]);

  function paintSky() {
    const sky = terrain.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#030517');
    sky.addColorStop(.48, '#0a1834');
    sky.addColorStop(.72, '#1a3557');
    sky.addColorStop(1, '#111f3d');
    terrain.fillStyle = sky;
    terrain.fillRect(0, 0, width, height);
    for (const [x, y, size] of stars) {
      terrain.fillStyle = `rgba(200,231,255,${.07 + size * .24})`;
      terrain.fillRect(x * width, y * height, .60 + size * 1.2, .60 + size * 1.2);
    }
  }

  // Break a snow cap into overlapping, wind-carved spurs, then cut finer
  // gullies into each face. Only the cached mountain plate pays this cost.
  function paintPeak([x, y], [left, ly], [right, ry], layer, index) {
    const drop = height * (.098 + .014 * (index % 4));
    const prevailingWind = Math.min(x-left,right-x) * (.14 + random()*.14);
    const gradient = terrain.createLinearGradient(x,y,x,y+drop*1.25);
    gradient.addColorStop(0, layer.snow);
    gradient.addColorStop(.33, layer.snow+'92');
    gradient.addColorStop(1, layer.snow+'00');
    const shadow = terrain.createLinearGradient(x,y,x,y+drop);
    shadow.addColorStop(0,layer.shade+'bb');
    shadow.addColorStop(1,layer.base+'00');
    for (const sign of [1,-1]) {
      const run = sign===1 ? right-x : x-left;
      const rise = sign===1 ? ry-y : ly-y;
      const segments = Math.round(Math.min(79,Math.max(26,run*.52)));
      for (let i=segments;i>=0;i--) {
        const u = i/segments;
        const side = run * u;
        const startX = x + sign * side;
        const startY = y + u*rise - .012*height;
        const len = drop * (.78+random()*.50) * (1-.52*u);
        const flow = sign*run*(.14+.38*u) + prevailingWind;
        const reach = (run/segments) * (1.25+random()*2.2);
        const band = Math.sin(23*u+index) + Math.sin(8*u+index*1.7);
        const lit = (sign===-1 ? .63 : .31) + band * .19;
        const isSnow = random() < lit;
        terrain.fillStyle = isSnow ? gradient : shadow;
        terrain.globalAlpha = (.32+random()*.53) * (1-u*.70);
        terrain.beginPath();
        terrain.moveTo(startX,startY);
        for (let step=1; step<=8; step++) {
          const t=step/8;
          const bend = Math.sin(t*8+index+u*5) * .068 * run;
          terrain.lineTo(startX + t*flow + bend*t + (random()-.5)*reach,startY+len*t);
        }
        terrain.lineTo(startX + flow*.45 + sign*reach*.9,startY+len*.44);
        terrain.lineTo(startX + sign*reach,startY);
        terrain.closePath();
        terrain.fill();
      }
    }
    terrain.globalAlpha = 1;
  }

  function paintRidge(layer, layerIndex) {
    // Crop a wider landscape on phones so peaks retain their proportions.
    const span = Math.max(width, height * .89);
    const left = (width - span) / 2;
    const profile = layer.points.map(([x, y]) => [left + x * span, y * height]);
    const trace = new Path2D();
    trace.moveTo(...profile[0]);
    let [lastX, lastY] = profile[0];
    function edgeTo(x, y) {
      // Sample the very same jagged edges used by the painting for GPU sky occlusion.
      const columns = horizon.length;
      const first = Math.max(0, Math.ceil(lastX / width * columns - .5));
      const last = Math.min(columns - 1, Math.floor(x / width * columns - .5));
      for (let column = first; column <= last; column++) {
        const t = ((column + .5) * width / columns - lastX) / (x - lastX);
        const altitude = 1 - (lastY + (y - lastY) * t) / height;
        horizon[column] = Math.max(horizon[column], Math.round(altitude * 255));
      }
      trace.lineTo(x, y);
      lastX = x;
      lastY = y;
    }
    function crag(px,py,x,y,roughness,depth) {
      if (x-px < 2 || depth > 7) { edgeTo(x,y); return; }
      const f = .38 + random()*.24;
      const mx = px + (x-px)*f;
      const my = py + (y-py)*f + (random()-.5)*roughness;
      crag(px,py,mx,my,roughness*.61,depth+1);
      crag(mx,my,x,y,roughness*.61,depth+1);
    }
    for (let index = 1; index < profile.length; index++) {
      const [x, y] = profile[index];
      const [px, py] = profile[index-1];
      crag(px,py,x,y,Math.min(height*.027, (x-px)*.29),0);
    }
    const silhouette = new Path2D(trace);
    silhouette.lineTo(left + span, height);
    silhouette.lineTo(left, height);
    silhouette.closePath();
    mountains.addPath(silhouette);
    const fill = terrain.createLinearGradient(0, height * .52, 0, height * .98);
    fill.addColorStop(0, layer.crest);
    fill.addColorStop(.93, layer.base);
    terrain.fillStyle = fill;
    terrain.fill(silhouette);

    terrain.save();
    terrain.clip(silhouette);
    for (let index = 1; index < profile.length - 1; index++) {
      const peak = profile[index];
      if (peak[1] >= Math.min(profile[index - 1][1], profile[index + 1][1])) continue;
      paintPeak(peak, profile[index - 1], profile[index + 1], layer, index);
      if (layerIndex === 0 || peak[0] < 0 || peak[0] > width) continue;
      for (let particle = 0; particle < 7; particle++) {
        ice.push([peak[0] + (random() - .5) * span * .033, peak[1] + (random() - .3) * height * .029,
          random(), (random() - .5) * span * .028]);
      }
    }
    terrain.restore();
    terrain.lineWidth = .65;
    terrain.strokeStyle = layer.snow + '57';
    terrain.stroke(trace);
    if (layerIndex < 2) {
      const y = height*(.65+layerIndex*.097);
      const fog = terrain.createLinearGradient(0,y-height*.125,0,y+height*.08);
      fog.addColorStop(0,'#87c7f800');
      fog.addColorStop(.63,layerIndex ? '#669fce38' : '#85c8ff54');
      fog.addColorStop(1,'#6296c000');
      terrain.fillStyle = fog;
      terrain.fillRect(0,y-height*.125,width,height*.205);
    }
    contours.push({trace, silhouette});
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    width = Math.max(1, box.width);
    height = Math.max(1, box.height);
    ratio = Math.min(devicePixelRatio || 1, 1.5, Math.max(1, Math.sqrt(3_800_000 / (width * height))));
    canvas.width = plate.width = Math.max(1, Math.round(width * ratio));
    canvas.height = plate.height = Math.max(1, Math.round(height * ratio));
    terrain.setTransform(ratio, 0, 0, ratio, 0, 0);
    contours = [];
    ice = [];
    mountains = new Path2D();
    horizon.fill(0);
    seed = 15219;
    paintSky();
    ridges.forEach(paintRidge);
    // Stagger the distant treelines, leaving a lower saddle behind the gifts.
    for(let layer=0;layer<2;layer++){
      terrain.fillStyle=layer?'#061127ed':'#102744ca';
      for(let x=0;x<width;x+=2+random()*5){
        const edge=Math.abs(x/width-.5)*2;
        const y=height*(.826+.027*layer-.058*edge+.008*Math.cos(x*.026));
        const size=height*(.019+.094*random())*(.24+edge*.8);
        terrain.beginPath();
        for(let b=0;b<5;b++){
          const top=y-size+b*size*.15, radius=size*(.041+.027*b);
          terrain.moveTo(x,top);
          terrain.lineTo(x-radius,top+size*.4);
          terrain.lineTo(x+radius,top+size*.4);
          terrain.closePath();
        }
        terrain.fill();
      }
    }
  }

  function paintMist(time, rhythm) {
    for (let index = 0; index < 8; index++) {
      const x = width * (.01 + index * .145 + Math.sin(time * (.058+.009*index) + index) * .128);
      const depth = height * (.671 + index % 2 * .108 + Math.sin(index+time*.17)*.014 - rhythm.mids * .014);
      const reach = Math.max(width * .24, height * .24);
      context.save();
      context.translate(x, depth);
      context.rotate(.034*Math.sin(index*3+time*.073));
      context.scale(1, .095 + (index%3)*.026 + rhythm.bass * .022);
      const mist = context.createRadialGradient(0, 0, 0, 0, 0, reach);
      mist.addColorStop(0, `rgba(91,166,221,${.17 + rhythm.bass * .16 + rhythm.pulse * .10})`);
      mist.addColorStop(.55, 'rgba(57,114,161,.12)');
      mist.addColorStop(1, 'rgba(42,86,127,0)');
      context.fillStyle = mist;
      context.fillRect(-reach, -reach, reach * 2, reach * 2);
      context.restore();
    }
  }

  function paintIce(time, rhythm) {
    const glow = .095 + rhythm.bass * .23 + rhythm.mids * .12 + rhythm.pulse * .29;
    const range = width * (.14 + rhythm.bass * .26);
    for (const [index, {trace, silhouette}] of contours.entries()) {
      const center = width * (.5 + Math.sin(time * .116 + index * 2.2) * .42);
      // A much wider, softer reflection of the moving auroral curtain.
      context.save();
      context.clip(silhouette);
      const tint = context.createRadialGradient(center,height*.59,0,center,height*.59,height*.21);
      tint.addColorStop(0, 'rgba(66,221,210,'+ glow*.74 +')');
      tint.addColorStop(.6, 'rgba(77,130,246,'+ glow*.28 +')');
      tint.addColorStop(1, 'rgba(61,85,228,0)');
      context.fillStyle = tint;
      context.fillRect(0,height*.46,width,height*.34);
      context.restore();
      const beam = context.createLinearGradient(center - range, 0, center + range, 0);
      beam.addColorStop(0, 'rgba(101,200,255,0)');
      beam.addColorStop(.32, `rgba(69,171,255,${glow * .59})`);
      beam.addColorStop(.60, `rgba(147,240,255,${glow})`);
      beam.addColorStop(.75, `rgba(121,246,224,${glow * .63})`);
      beam.addColorStop(1, 'rgba(93,229,231,0)');
      context.strokeStyle = beam;
      context.lineJoin = 'round';
      context.save();
      context.clip(silhouette);
      context.globalAlpha = .43;
      context.lineWidth = height * (.012 + rhythm.pulse * .017);
      context.stroke(trace);
      context.restore();
      context.lineWidth = 1.05 + rhythm.treble * .75;
      context.stroke(trace);
    }
    if (!rhythm.playing) return;
    for (const [x, y, offset, drift] of ice) {
      const age = (time * .24 + offset) % 1;
      const sx = x + drift * age;
      const sy = y - age * height * (.053 + rhythm.treble * .036);
      const size = .8 + offset * 1.5 + rhythm.pulse;
      const alpha = Math.sin(age * Math.PI) * (rhythm.treble * .72 + rhythm.pulse * .36);
      context.fillStyle = `rgba(172,235,255,${alpha})`;
      context.fillRect(sx, sy, size, size);
    }
  }

  function paintFirelight(bursts, time) {
    for (const {center, light, reflection} of bursts) {
      if (light < .012) continue;
      const x = center.x * width, y = (1 - center.y) * height;
      const reach = Math.min(height * .20, width * .25);
      const air = context.createRadialGradient(x, y, 0, x, y, reach);
      air.addColorStop(0, `rgba(${reflection},${light * .41})`);
      air.addColorStop(.19, `rgba(${reflection},${light * .23})`);
      air.addColorStop(1, `rgba(${reflection},0)`);
      context.fillStyle = air;
      context.fillRect(x - reach, y - reach, reach * 2, reach * 2);

      const ridgeY = (1 - horizon[Math.floor(center.x * horizon.length)] / 255) * height;
      const reachX = reach * 1.42;
      context.save();
      context.clip(mountains);
      context.translate(x, ridgeY);
      context.scale(1, .50);
      const snowlight = context.createRadialGradient(0, 0, 0, 0, 0, reachX);
      snowlight.addColorStop(0, `rgba(${reflection},${light * .34})`);
      snowlight.addColorStop(1, `rgba(${reflection},0)`);
      context.fillStyle = snowlight;
      context.fillRect(-reachX, -reachX, reachX * 2, reachX * 2);
      context.restore();

      context.save();
      context.translate(width*.5+(x-width*.5)*.87, height*.846);
      context.scale(.86,.30);
      const reflectionLight = context.createRadialGradient(0,0,0,0,0,reach);
      reflectionLight.addColorStop(0,`rgba(${reflection},${light*.34})`);
      reflectionLight.addColorStop(1,`rgba(${reflection},0)`);
      context.fillStyle = reflectionLight;
      context.fillRect(-reach,-reach,reach*2,reach*2);
      // A broken, foreshortened trail on the snow underneath the moving burst.
      context.fillStyle = 'rgb(' + reflection + ')';
      for (let line=0;line<15;line++) {
        const v = line/15;
        const drift = Math.sin(line*23.7 + time*.93);
        const span = reach*(.05+.15*Math.cos(line*91.3)**2)*(1-.63*v);
        context.globalAlpha = light*(.30-.2*v);
        context.fillRect(drift*reach*.15-span*.5, reach*(v*1.34-.19), span, 1.8+v*3);
      }
      context.restore();
    }
  }

  function draw(time, flash = 0, gpuAurora = false, rhythm = silence, bursts = null) {
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.drawImage(plate, 0, 0, width, height);
    for (let index = 0; index < stars.length; index += 3) {
      const [x, y, size, phase] = stars[index];
      if (y > .51) continue;
      const pulse = .5 + .5 * Math.sin(time * (.38 + size * 1.8) + phase * 24);
      context.fillStyle = `rgba(209,238,255,${size * pulse * .54})`;
      context.fillRect(x * width, y * height, .7 + size * 1.65, .7 + size * 1.65);
    }

    context.globalCompositeOperation = 'screen';
    if (!gpuAurora) {
      const aurora = context.createLinearGradient(0, height * .12, 0, height * .56);
      aurora.addColorStop(0, '#154e9600');
      aurora.addColorStop(.55, '#20629246');
      aurora.addColorStop(1, '#10358400');
      context.fillStyle = aurora;
      context.fillRect(0, 0, width, height * .56);
    }
    paintMist(time, rhythm);
    for(let i=0;i<2;i++){
      const age=(time+i*10.4)%19;
      if(age>1.25) continue;
      const x=width*(.7-i*.36)-age*height*.29, y=height*(.07+age*.13);
      const beam=context.createLinearGradient(x,y,x+height*.14,y-height*.063);
      beam.addColorStop(0,'rgba(214,243,255,'+Math.sin(age*2.51)*.85+')');
      beam.addColorStop(1,'#aae1ff00');
      context.strokeStyle=beam;context.lineWidth=1.25;
      context.beginPath();context.moveTo(x,y);context.lineTo(x+height*.14,y-height*.063);context.stroke();
    }
    paintIce(time, rhythm);
    if (bursts) paintFirelight(bursts,time);
    if (flash > .001) {
      context.save();
      context.translate(width * .5, height * .80);
      context.scale(1, .41);
      const extent = Math.max(width * .31, height * .22);
      const flare = context.createRadialGradient(0, 0, 0, 0, 0, extent);
      flare.addColorStop(0, `rgba(255,202,124,${flash * .60})`);
      flare.addColorStop(1, 'rgba(255,176,73,0)');
      context.fillStyle = flare;
      context.fillRect(-extent, -extent, extent * 2, extent * 2);
      context.restore();
    }
    context.globalCompositeOperation = 'source-over';
  }
  return {resize, draw, horizon};
}
