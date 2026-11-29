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
  const stars = Array.from({length: 440}, () => [random(), random() * .75, random(), random()]);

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

  function draw(time) {
    context.setTransform(ratio,0,0,ratio,0,0);
    const sky = context.createLinearGradient(0,0,0,height);
    sky.addColorStop(0,'#030514');
    sky.addColorStop(.62,'#0d2245');
    sky.addColorStop(1,'#14213f');
    context.fillStyle = sky;
    context.fillRect(0,0,width,height);
    for (const [x,y,size,phase] of stars) {
      context.fillStyle = 'rgba(180,222,255,' + (.18+.55*size+.11*Math.sin(time*1.3+phase*20)) + ')';
      context.fillRect(x*width,y*height, .75+size*1.55,.75+size*1.55);
    }

    context.globalCompositeOperation = 'screen';
    for (let band=0; band<3; band++) {
      const rgb = ['29,149,255','38,220,231','77,105,255'][band];
      const wave = x => height*(.34+band*.055 + .095*Math.sin(x*5.6+band*.57+time*.19)
        + .05*Math.cos(x*11-time*.29) - .105*x);
      const glow = context.createLinearGradient(0,height*.13,0,height*.64);
      glow.addColorStop(0,'rgba('+rgb+',0)');
      glow.addColorStop(.55,'rgba('+rgb+',.24)');
      glow.addColorStop(1,'rgba('+rgb+',0)');
      context.fillStyle = glow;
      context.beginPath();
      for (let i=0;i<=48;i++) context.lineTo(i*width/48,wave(i/48)-height*.13);
      for (let i=48;i>=0;i--) context.lineTo(i*width/48,wave(i/48)+height*.025);
      context.fill();
      const columns = Math.min(180, Math.ceil(width/5));
      for(let i=0;i<=columns;i++){
        const x=i/columns, base=wave(x);
        const shimmer=.5+.5*Math.sin(x*71+time*.7+band*2)*Math.cos(x*169-time*.44);
        const top=base-height*(.045+.095*shimmer);
        const curtain=context.createLinearGradient(0,top,0,base+3);
        curtain.addColorStop(0,'rgba('+rgb+',0)');
        curtain.addColorStop(.88,'rgba('+rgb+','+(.07+.20*shimmer)+')');
        curtain.addColorStop(1,'rgba('+rgb+',0)');
        context.fillStyle=curtain;
        context.fillRect(x*width,top,width/columns+1,base-top+3);
      }
    }
    context.globalCompositeOperation = 'source-over';
    context.drawImage(mountains,0,0,width,height);
  }
  return {resize, draw};
}
