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

  function draw(time, flash=0, gpuAurora=false) {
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

    if (!gpuAurora) {
      const aurora = context.createLinearGradient(0,height*.16,width,height*.48);
      aurora.addColorStop(0,'#154e9600');
      aurora.addColorStop(.48,'#20629246');
      aurora.addColorStop(1,'#10358400');
      context.fillStyle = aurora;
      context.fillRect(0,0,width,height*.65);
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
