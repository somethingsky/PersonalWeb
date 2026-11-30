const ridge = [
  [[0,.81],[.065,.71],[.11,.62],[.155,.72],[.21,.65],[.25,.72],[.32,.60],
   [.38,.70],[.43,.66],[.53,.76],[.62,.68],[.68,.72],[.75,.58],[.82,.68],
   [.87,.62],[.94,.73],[1,.66]],
  [[0,.76],[.08,.69],[.12,.76],[.19,.73],[.26,.83],[.34,.77],[.48,.84],
   [.63,.80],[.72,.84],[.81,.74],[.86,.78],[.93,.68],[1,.79]],
];

export function landscape(canvas) {
  const context = canvas.getContext('2d');
  const mountains = document.createElement('canvas');
  const terrain = mountains.getContext('2d');
  let width = 0, height = 0, ratio = 1;
  let seed = 145;
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 | 0) >>> 0) / 4294967296;
  const stars = Array.from({length: 520}, () => [random(), random() * .78, random(), random(), random()]);

  function resize() {
    const box = canvas.getBoundingClientRect();
    width = box.width;
    height = box.height;
    ratio = Math.min(devicePixelRatio, 1.5);
    canvas.width = mountains.width = Math.max(1, Math.round(width * ratio));
    canvas.height = mountains.height = Math.max(1, Math.round(height * ratio));
    terrain.setTransform(ratio,0,0,ratio,0,0);
    for (const [index, peaks] of ridge.entries()) {
      const profile = peaks.map(([x,y]) => [x * width, y * height]);
      const gradient = terrain.createLinearGradient(0,height*.56,0,height);
      gradient.addColorStop(0,index ? '#10335f' : '#254c86');
      gradient.addColorStop(1,'#05091a');
      terrain.fillStyle = gradient;
      terrain.beginPath();
      profile.forEach(([x,y]) => terrain.lineTo(x,y));
      terrain.lineTo(width,height);
      terrain.lineTo(0,height);
      terrain.fill();

      for (let i=1; i<profile.length-1; i++) {
        const [x,y] = profile[i];
        if (y >= Math.min(profile[i-1][1],profile[i+1][1])) continue;
        const [left,ly] = profile[i-1], [right,ry] = profile[i+1];
        const snow = terrain.createLinearGradient(0,y,0,y+height*.13);
        snow.addColorStop(0,index ? '#5186b6' : '#8fb6dd');
        snow.addColorStop(1,'#17376314');
        terrain.fillStyle = snow;
        terrain.beginPath();
        terrain.moveTo(x,y);
        terrain.lineTo(x+(right-x)*.53,y+(ry-y)*.53);
        terrain.lineTo(x+width*.008,y+height*.026);
        terrain.lineTo(x-width*.012,y+height*.04);
        terrain.lineTo(x+(left-x)*.58,y+(ly-y)*.58);
        terrain.fill();
      }
    }
  }

  function draw(time, flash=0) {
    context.setTransform(ratio,0,0,ratio,0,0);
    const sky = context.createLinearGradient(0,0,0,height);
    sky.addColorStop(0,'#030514');
    sky.addColorStop(.62,'#0d2245');
    sky.addColorStop(1,'#14213f');
    context.fillStyle = sky;
    context.fillRect(0,0,width,height);
    for (const [x,y,size,phase,frequency] of stars) {
      const pulse = .56+.44*Math.sin(time*(.32+frequency*2.4)+phase*24);
      context.fillStyle = 'rgba(200,231,255,' + (.10+size*.57*pulse) + ')';
      const diameter = .62+size*1.64;
      context.fillRect(x*width,y*height,diameter,diameter);
      if(size>.986){
        context.fillRect(x*width-2,y*height+.55,5,1);
        context.fillRect(x*width+.55,y*height-2,1,5);
      }
    }

    context.globalCompositeOperation = 'screen';
    const curtains = [
      {top:'55,68,223',edge:'54,105,255',altitude:.38,height:.23,phase:1.3,speed:.087},
      {top:'15,86,230',edge:'31,177,252',altitude:.39,height:.29,phase:.31,speed:.122},
      {top:'26,118,224',edge:'76,251,239',altitude:.43,height:.20,phase:-.31,speed:.15},
    ];
    for (const [band, layer] of curtains.entries()) {
      const columns = Math.min(225, Math.ceil(width/4));
      for(let i=0;i<=columns;i++){
        const x=i/columns, phase=layer.phase;
        const fold=.108*Math.sin(x*6.1+phase+time*layer.speed)+.040*Math.cos(x*11.7-phase-time*.16);
        const stream=.016*Math.sin(x*23+time*.27+phase)+.007*Math.cos(x*48-time*.35);
        const base=height*(layer.altitude+fold+stream-.14*x);
        const ripples=.5+.5*Math.sin(x*68+time*.86+phase*4)*Math.cos(x*157-time*.48);
        const intensity=(.12+.47*ripples)*(.65+.35*Math.sin(x*16-time*.27+band)**2);
        const top=base-height*layer.height*(.54+.46*ripples);
        const bottom=base+height*(.038+.013*Math.cos(x*19-time*.28));
        const beam=context.createLinearGradient(0,top,0,bottom);
        beam.addColorStop(0,'rgba('+layer.top+',0)');
        beam.addColorStop(.46,'rgba('+layer.top+','+intensity*.24+')');
        beam.addColorStop(.8,'rgba('+layer.edge+','+intensity*.74+')');
        beam.addColorStop(1,'rgba('+layer.edge+',0)');
        context.fillStyle=beam;
        context.fillRect(x*width,top,width/columns+.48,bottom-top);
      }
    }
    context.globalCompositeOperation = 'source-over';
    context.drawImage(mountains,0,0,width,height);
    context.globalCompositeOperation='screen';
    for (let index=0;index<3;index++){
      const x=width*(.17+index*.33+Math.sin(time*.11+index)*.045);
      context.save();
      context.translate(x,height*(.69+index%2*.08));
      context.scale(1,.15);
      const mist=context.createRadialGradient(0,0,0,0,0,width*.29);
      mist.addColorStop(0,'#518ac447');
      mist.addColorStop(.56,'#385e8c2b');
      mist.addColorStop(1,'#274b6d00');
      context.fillStyle=mist;
      context.fillRect(-width*.29,-width*.29,width*.58,width*.58);
      context.restore();
    }
    if(flash>.001){
      context.save();
      context.translate(width*.5,height*.80);
      context.scale(1,.41);
      const extent=Math.max(width*.31,height*.22);
      const flare=context.createRadialGradient(0,0,0,0,0,extent);
      flare.addColorStop(0,'rgba(255,202,124,'+flash*.60+')');
      flare.addColorStop(1,'rgba(255,176,73,0)');
      context.fillStyle=flare;
      context.fillRect(-extent,-extent,extent*2,extent*2);
      context.restore();
    }
    context.globalCompositeOperation='source-over';
  }
  return {resize, draw};
}
