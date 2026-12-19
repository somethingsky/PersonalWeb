// Continuous cursive strokes in pen order, with separate crossbars and dot.
const strokes=[
'M4 64 Q20 82 43 28 C54 0 52 22 38 65 Q56 36 73 17 C82 9 50 77 73 64 Q79 60 84 52',
'M76 61 C104 48 88 39 80 56 S91 71 104 49 L97 66 Q109 42 115 49 Q114 59 127 48 L119 66 Q134 42 137 49 Q137 58 148 48 C130 76 152 68 164 47 C159 59 145 98 135 89 C125 80 160 69 182 55',
'M236 31 C261 -2 212 9 199 43 C186 80 223 66 233 51 C247 36 261 3 245 25 L224 66 C251 31 226 78 253 61 L264 48 L254 66 C275 35 264 61 282 48 C263 79 291 63 302 45 C286 48 309 62 286 66 Q304 68 323 27 C298 78 319 66 333 48',
'M333 48 L325 66 C339 43 348 41 337 65 C355 40 359 44 352 56 Q345 76 367 52',
'M381 48 C376 39 352 63 361 66 Q367 70 381 47 C367 75 389 64 400 45 C386 48 408 64 383 66 Q407 67 430 46',
'M282 38 l1 -1','M299 43 Q321 39 333 40'
];
const ease=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
const gold='#ffda91';
export function ink(){
  const dots=[];
  for(const d of strokes){
    const path=document.createElementNS('http://www.w3.org/2000/svg','path');
    path.setAttribute('d',d);
    const length=path.getTotalLength();
    for(let i=0;i<length;i+=.62){
      const p=path.getPointAtLength(i);
      dots.push([p.x,p.y,i===0]);
    }
  }
  return dots;
}
function motes(canvas,step){
  const {width:w,height:h}=canvas;
  const image=canvas.getContext('2d').getImageData(0,0,w,h).data;
  const out=[];
  for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){
    if(image[4*(y*w+x)+3]>72)out.push([x/w,y/h,Math.random(),Math.random()]);
  }
  return out;
}
function lamp(c,x,y,r){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'#fff');g.addColorStop(.13,'#fff2b2');g.addColorStop(.3,'#ffc56277');g.addColorStop(1,'#f9ae4100');
  c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
}
const wishes=['愿你在漫长的冬夜里，','也有一盏为你亮着的灯。'];
export function dedication(ui,script){
  const canvas=ui.querySelector('canvas'), c=canvas.getContext('2d');
  const name=ui.querySelector('bdi').textContent.replace(/，$/,'');

  const card=document.createElement('canvas'), pen=card.getContext('2d');
  let w,h,x,y,size,s,ox,oy,portrait,letters,shards,dirty=true;
  document.fonts.ready.then(()=>{dirty=true});
  function compose(t){
    pen.clearRect(0,0,w,h);
    pen.textAlign='center';pen.textBaseline='middle';
    pen.fillStyle=gold;
    pen.font='500 '+size*.59+'px KaiTi, STKaiti, "Noto Serif SC", serif';
    pen.globalAlpha=ease((t-9.67)/.46);
    pen.fillText('致 '+name,x,y,Math.min(w*(portrait?.85:.35),size*7));
    for(let i=0;i<4;i++){
      const a=ease((t-10.04-i*.21)/.45);
      pen.globalAlpha=a;
      pen.font=size+'px "Ma Shan Zheng", KaiTi, serif';
      pen.fillStyle='#fff3d1';
      pen.shadowColor=gold;pen.shadowBlur=18*Math.exp(-((t-10.51-i*.21)**2)*18);
      pen.fillText('圣诞快乐'[i],x+(i-1.5)*size*1.09,y+size*(1.21+.18*(1-a)));
    }
    pen.shadowBlur=0;
    pen.font=size*.36+'px "Noto Serif SC", serif';
    for(let i=0;i<wishes.length;i++){
      pen.globalAlpha=ease((t-11.25-i*.56)/.72);
      pen.fillText(wishes[i],x,y+size*(2.38+i*.62));
    }
    pen.globalAlpha=1;
  }
  function resize(){
    dirty=false;
    w=ui.clientWidth;h=ui.clientHeight;
    const dpi=Math.min(devicePixelRatio,2.5);
    canvas.width=w*dpi;canvas.height=h*dpi;c.setTransform(dpi,0,0,dpi,0,0);
    portrait=w/h<1.12;
    x=w*(portrait?.5:.78);y=h*(portrait?.69:.338);
    size=portrait?Math.min(.155*w,.073*h):Math.min(.068*w,.12*h);
    s=Math.min(w*.86/434,h*.29/96);
    ox=w*.5-217*s;oy=h*.5-50*s;
    card.width=w;card.height=h;
    compose(10.05);
    letters=motes(card,1);
    compose(13);
    shards=motes(card,Math.max(2,Math.floor(size/24)));
  }
  function write(age){
    c.save();
    c.globalAlpha=1-ease((age-4.45)/.55);
    c.translate(ox,oy);c.scale(s,s);
    const p=Math.max(0,Math.min(1,(age-.88)/2.88));
    const n=Math.floor(p*(script.length-1));
    c.strokeStyle='#fff0c8';c.lineCap='round';c.lineJoin='round';c.shadowColor='#ffb841';c.shadowBlur=8;
    c.beginPath();
    for(let i=0;i<=n;i++){
      const [a,b,move]=script[i];
      if(move)c.moveTo(a,b);else c.lineTo(a,b);
    }
    c.lineWidth=1.85;c.stroke();
    c.shadowBlur=0;c.strokeStyle='#ffdb91';c.lineWidth=2.75;c.beginPath();
    for(let i=1;i<=n;i++){
      const [a,b,move]=script[i],prev=script[i-1];
      if(!move && b>prev[1]+.37){c.moveTo(prev[0],prev[1]);c.lineTo(a,b)}
    }
    c.stroke();
    if(age<4.04){
      const approach=ease((age-.32)/.56);
      const [a,b]=script[n];
      c.globalAlpha=ease(age/.31)*(1-ease((age-3.76)/.28));
      lamp(c,a*approach+(1-approach)*216,50+(b-50)*approach-52*Math.sin(approach*Math.PI),16+10*(1-approach));
      c.fillStyle=gold;
      for(let i=1;i<62 && i<n;i++){
        const [xx,yy]=script[n-i];
        c.globalAlpha=(1-i/62)*(ease(age/.31)*(1-ease((age-3.76)/.28)));
        c.fillRect(xx+Math.sin(i*7)*i*.15,yy+i*.26,1.4,1.4);
      }
    }
    c.restore();
  }
  return (t,still,age)=>{
    const writing=!still && age<5 && t<1;
    if(!writing && (t<7.8 || t>=16.2)){canvas.hidden=true;return}
    canvas.hidden=false;
    if(dirty||ui.clientWidth!==w||ui.clientHeight!==h)resize();
    c.clearRect(0,0,w,h);
    if(writing){write(age);return}
    const tx=w*(portrait?.5:.34),ty=h*(portrait?.30:.48);
    const fade=ease((t-14.02)/.85);
    c.globalAlpha=ease((t-7.8)/.85)*(1-fade);
    const shade=c.createRadialGradient(x,y+size*1.4,0,x,y+size*1.4,size*3.2);
    shade.addColorStop(0,'#02081be0');shade.addColorStop(1,'#02081b00');
    c.fillStyle=shade;c.fillRect(0,0,w,h);
    compose(t);
    c.globalAlpha=1-fade;
    c.drawImage(card,0,0);
    if(!still && ((t>8.76&&t<10.3)||t>13.9)){
      const gather=t<11;
      const dust=gather?letters:shards;
      const stride=Math.max(1,Math.ceil(dust.length/3600));
      c.fillStyle=gold;
      for(let i=0;i<dust.length;i+=stride){
        const [a,b,u,v]=dust[i];
        const k=gather?(t-8.76-u*.31)/.93:(t-13.9-a*.42-u*.24)/1.45;
        if(k<=0||k>=1)continue;
        const q=ease(gather?k:1-k),arc=Math.sin(q*Math.PI);
        c.globalAlpha= Math.min(1,Math.min(k,1-k)*9)*(.35+.65*v);
        const dx=tx+(v-.5)*size*3, dy=ty+(u-.5)*size*4;
        c.fillRect(dx+(a*w-dx)*q+arc*size*Math.cos(v*18),dy+(b*h-dy)*q-arc*size*(.5+u),1+v,1+v);
      }
    }
    c.globalAlpha=1;
  };
}

export function skyWriting(label){
  const glyph=document.createElement('canvas');
  glyph.width=720;glyph.height=120;
  const ctx=glyph.getContext('2d');
  ctx.textAlign='center';ctx.font='96px "Ma Shan Zheng", KaiTi, serif';
  ctx.fillText(label,360,94,690);
  const dots=motes(glyph,3);
  const display=document.createElement('canvas');
  display.className='sky-writing';
  document.querySelector('.winter').append(display);
  const c=display.getContext('2d');
  display.width=1440;display.height=360;
  const animation=display.animate([{opacity:0},{opacity:1,offset:.22},{opacity:1,offset:.68},{opacity:0}],3000);
  function draw(){
    const t=animation.currentTime/3000;
    c.clearRect(0,0,1440,360);
    for(const [x,y,u,v] of dots){
      const a=ease(t/.36), b=ease((t-.65)/.35);
      c.fillStyle=u>.35?'#ffe3a6':'#d5fcff';
      c.globalAlpha=.55+.45*Math.sin(u*61+t*24);
      c.fillRect(720+(x-.5)*1350*a+b*(u-.5)*470,330+(y*220-275)*a+b*v*125,3+v*2,3+v*2);
    }
    if(animation.playState==='finished')display.remove();else requestAnimationFrame(draw);
  }
  draw();
}
