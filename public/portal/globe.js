import {land} from './land.js';

const tau=2*Math.PI;
const rad=Math.PI/180;
const clamp=(val,low,high)=>Math.max(low,Math.min(val,high));
function globePoint(lon,lat,r=1) {
  const z=Math.cos(lat*rad)*r;
  return [Math.sin(lon*rad)*z,Math.sin(lat*rad)*r,Math.cos(lon*rad)*z];
}

// The latitude table contains only land. Compensate for the shorter parallels
// to keep the spacing at the poles close to that along the equator.
function makeGeometry(compact) {
  const continents=[], mesh=[], routes=[], hubs=[], stars=[];
  const paths=[], neurons=[], connections=[];
  for (let r=0;r<land.length;r+=compact ? 2 : 1) {
    const lat=r-83.65;
    const step=(compact?1.75:1.05)/Math.cos(lat*rad);
    const spans=land[r];
    for(let i=0;i<spans.length;i+=2) {
      const offset=(r%4)*step*.25;
      const first=Math.ceil((spans[i]/10-offset)/step)*step+offset;
      for(let lon=first;lon<=spans[i+1]/10;lon+=step) continents.push(...globePoint(lon,lat));
    }
  }
  function trace(list,fn,samples) {
    let prev=fn(0);
    for(let i=1;i<=samples;i++) {
      const next=fn(i/samples);
      list.push(...prev,...next);
      prev=next;
    }
  }
  for(let lon=0;lon<360;lon+=20) trace(mesh,p=>globePoint(lon,180*p-90,.996),60);
  for(let lat=-75;lat<=75;lat+=15) trace(mesh,p=>globePoint(p*360,lat,.996),96);
  const cities=[[121,31],[139,35],[114,22],[103,1],[77,28],[55,25],[2,49],[-122,37],
    [151,-34],[37,56],[30,31],[-74,41],[18,-34],[127,37],[-46,-23],[116,40],[-1,51]];
  for (const city of cities) hubs.push(...globePoint(...city,1.014));
  for (const [from,to] of [[0,1],[0,4],[0,7],[0,8],[2,5],[2,3],[3,8],[4,9],[4,10],[5,6],
    [5,12],[6,11],[7,11],[7,13],[8,13],[9,15],[10,16],[11,14],[12,14],[13,15],[15,16],[1,2]]) {
    const a=globePoint(...cities[from]),b=globePoint(...cities[to]);
    const lift=Math.hypot(...a.map((v,i)=>v-b[i]))*.165+.04;
    const curve=t=>{
      const xyz=a.map((v,i)=>v+(b[i]-v)*t);
      const scale=(1.015+lift*Math.sin(t*Math.PI))/Math.hypot(...xyz);
      return xyz.map(v=>v*scale);
    };
    trace(routes,curve,56);
    paths.push(Array.from({length:161},(_,i)=>curve(i/160)));
  }
  // Fibonacci nodes form a second, hollow network with radial filaments.
  const N=compact?135:208;
  for (let i=0;i<N;i++) {
    const xyz=globePoint(i*137.507,Math.asin((i+.5)*2/N-1)/rad,.91+.15*Math.sin(i*17.361));
    neurons.push(...xyz);
    if(i%4===0) connections.push(...xyz,0,0,0);
    for(let j=0;j<i;j++) {
      const offset=3*j;
      if ((xyz[0]-neurons[offset])**2+(xyz[1]-neurons[offset+1])**2+
          (xyz[2]-neurons[offset+2])**2 < (compact?.16:.106)) {
        connections.push(...xyz,neurons[offset],neurons[offset+1],neurons[offset+2]);
      }
    }
  }
  for(let i=0;i<360;i++) {
    const a=i*2.399963, r=1.1+(i%31)/48;
    stars.push(Math.cos(a)*r*1.3,Math.sin(a)*r*.77,Math.sin(1.8*i)*.5);
  }
  const rings=[];
  for(const [radius,angle,k] of [[1.52,.33,.23],[1.34,-.47,.39],[1.072,.66,.82]]) {
    trace(rings,p=>{
      const x=radius*Math.cos(tau*p),y=k*radius*Math.sin(tau*p);
      return [x*Math.cos(angle)-y*Math.sin(angle),x*Math.sin(angle)+y*Math.cos(angle),radius*Math.sin(tau*p)*Math.sqrt(1-k*k)];
    },158);
  }
  return {continents,mesh,paths,hubs,routes,neurons,connections,rings,stars};
}

function webgl(THREE,canvas,geo,compact) {
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  const scene=new THREE.Scene();
  const cam=new THREE.OrthographicCamera(-1,1,1,-1,.01,40);
  cam.position.z=5;
  const root=new THREE.Group(),earth=new THREE.Group(),brain=new THREE.Group(),orbit=new THREE.Group();
  scene.add(root,orbit);
  root.add(earth,brain);
  const colorSets=[];
  const response={value:new THREE.Vector3()};
  let scale=1;
  const shapes=(parent,points,dark,light,opacity,size)=>{
    const geom=new THREE.BufferGeometry();
    geom.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    const params={color:dark,transparent:true,opacity,depthWrite:false};
    let obj;
    if (size) {
      const mat = new THREE.PointsMaterial({...params,size,sizeAttenuation:false});
      mat.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_particle_fragment>',
          'float r = length(gl_PointCoord - vec2(0.5)); diffuseColor.a *= 1.0 - smoothstep(0.25, 0.5, r);');
      };
      obj=new THREE.Points(geom,mat);
    } else obj=new THREE.LineSegments(geom,new THREE.LineBasicMaterial(params));
    if (parent===brain) {
      // Offset linked vertices in view space so the node, glow and lines remain
      // joined while a nearby pointer gently pushes the network aside.
      const compile=obj.material.onBeforeCompile;
      obj.material.customProgramCacheKey=()=>size?'signal-nodes':'signal-connections';
      obj.material.onBeforeCompile=shader=>{
        compile(shader);
        shader.uniforms.signalPointer=response;
        shader.vertexShader='uniform vec3 signalPointer;\n'+shader.vertexShader.replace(
          '#include <project_vertex>',
          `#include <project_vertex>
           vec2 offsetFromCursor = mvPosition.xy - signalPointer.xy;
           float falloff = exp(-dot(offsetFromCursor,offsetFromCursor)*8.0);
           mvPosition.xy += .58*offsetFromCursor*falloff*signalPointer.z;
           gl_Position = projectionMatrix * mvPosition;`);
      };
    }
    colorSets.push([obj.material,dark,light,size]);
    parent.add(obj);
    return obj;
  };
  function sphere(parent,radius,core=false) {
    const material=new THREE.ShaderMaterial({
      uniforms:{light:{value:0},core:{value:core?1:0},pulse:{value:0}},
      vertexShader:`varying vec3 viewN;
        void main(){
          viewN=normalize(normalMatrix*normal);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`varying vec3 viewN;
        uniform float light, core, pulse;
        void main(){
          vec3 n=normalize(viewN);
          float edge=pow(1.-max(n.z,0.),2.4);
          float day=.5+.5*dot(n,normalize(vec3(-.7,1.,.6)));
          vec3 sea=mix(vec3(.002,.009,.025),vec3(.005,.064,.125),day);
          vec3 ice=mix(vec3(.46,.81,.94),vec3(.89,.97,1.),day);
          vec3 color=mix(sea,ice,light)+vec3(.01,.44,.62)*edge;
          vec3 energy=vec3(.033,.22,.76)*(.75+.25*pulse)+vec3(.39,.83,1.)*pow(n.z,2.0);
          gl_FragColor=vec4(mix(color,energy,core),1.);
          #include <colorspace_fragment>
        }`,
    });
    const body=new THREE.Mesh(new THREE.SphereGeometry(radius,64,40),material);
    parent.add(body);
    return body;
  }
  const world=sphere(earth,.989),core=sphere(brain,.234,true);
  shapes(earth,geo.mesh,'#6ce5fa','#16768c',.14);
  shapes(earth,geo.continents,'#6eeafa','#05718c',.88,compact?2.15:2.25);
  shapes(earth,geo.routes,'#68d9ff','#05819a',.52);
  shapes(earth,geo.hubs,'#e3ff9b','#388b30',.99,5.8);
  shapes(earth,geo.hubs,'#dcff82','#539c26',.2,14);
  const moving=shapes(earth,new Float32Array(geo.paths.length*3),'#fffbd2','#127542',1,4);
  moving.frustumCulled=false;
  shapes(brain,geo.neurons,'#73edff','#066889',1,4);
  shapes(brain,geo.neurons,'#478dff','#1551e6',.17,13);
  shapes(brain,geo.connections,'#6ba3ff','#2669ad',.36);
  const pulse=shapes(brain,new Float32Array(3*30),'#9bffdc','#3478eb',1,4);
  pulse.frustumCulled=false;
  shapes(orbit,geo.rings,'#64e3ff','#19799c',.44);
  shapes(orbit,geo.stars,'#80c7ff','#14649e',.45,1.65);
  function resize(width,height,dpr) {
    const aspect=width/height;
    const range=Math.max(1.26,1.48/aspect);
    cam.left=-range*aspect;
    cam.right=range*aspect;
    cam.top=range;cam.bottom=-range;
    cam.updateProjectionMatrix();
    scale=clamp(height/355,.65,1.35);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width,height,false);
    for(const [mat,,,size] of colorSets) if(size) mat.size=size*scale;
  }
  function theme(light) {
    for(const [mat,dark,day] of colorSets) mat.color.set(light ? day : dark);
    world.material.uniforms.light.value=Number(light);
  }
  function draw({mode,x,y,t,hover,pointerX,pointerY}) {
    const network=mode==='network';
    earth.visible=!network;
    brain.visible=network;
    root.rotation.set(x,y,0,'YXZ');
    orbit.rotation.z=Math.sin(t*.16)*.085;
    if (network) {
      response.value.set(pointerX*cam.right,pointerY*cam.top,hover);
      const energy=(1+Math.sin(t*2.3))*.5;
      core.scale.setScalar(1+energy*.12+hover*.26);
      core.material.uniforms.pulse.value=energy;
      const attribute=pulse.geometry.attributes.position;
      for(let i=0;i<30;i++) {
        const phase=(t*.32+i*.618)%1;
        const offset=i*12;
        const r=.25+.77*phase;
        for (let axis=0;axis<3;axis++) attribute.array[3*i+axis]=geo.neurons[offset+axis]*r;
      }
      attribute.needsUpdate=true;
    } else {
      const attribute=moving.geometry.attributes.position;
      geo.paths.forEach((path,i)=>attribute.array.set(path[Math.floor(((t*(.17+.03*(i%5))+i*.619)%1)*160)],i*3));
      attribute.needsUpdate=true;
    }
    renderer.render(scene,cam);
  }
  return {draw,resize,theme};
}

// Paint the same 3D scene while the GPU modules are in transit. This renderer
// also stays available when WebGL2 is missing or the GPU context is lost.
function canvasGlobe(canvas,geo) {
  const ctx=canvas.getContext('2d');
  let w,h,r,light;
  function resize(width,height,dpr) {
    canvas.width=width*dpr;canvas.height=height*dpr;
    w=width;h=height;r=Math.min(w/2.96,h/2.52);
    ctx.setTransform(dpr,0,0,dpr,width*dpr/2,height*dpr/2);
  }
  function draw({x,y,t,mode,hover,pointerX,pointerY}) {
    ctx.clearRect(-w/2,-h/2,w,h);
    const cy=Math.cos(y),sy=Math.sin(y),cx=Math.cos(x),sx=Math.sin(x);
    const network=mode==='network';
    const glow=ctx.createRadialGradient(0,0,0,0,0,r*1.1);
    glow.addColorStop(0,network?'#75eeff':light?'#b2eafa':'#122e49');
    glow.addColorStop(.845,network?'#527afa13':light?'#eefbff':'#16496c');
    glow.addColorStop(.902,network?'#527afa0c':light?'#8ac7db':'#2b9abb');
    glow.addColorStop(.91,network?'#527afa09':light?'#8ac7db50':'#36c4ed30');
    glow.addColorStop(1,'transparent');
    ctx.fillStyle=glow;
    ctx.fillRect(-w/2,-h/2,w,h);
    function project(points,lines,color,size) {
      ctx.beginPath();
      let pen=false;
      for(let i=0;i<points.length;i+=3) {
        if (lines && i%6===0) pen=false;
        const a=points[i],b=points[i+1],c=points[i+2];
        // Match the WebGL camera's YXZ rotation to avoid a jump on upgrade.
        const rotated=b*sx+c*cx;
        const z=rotated*cy-a*sy;
        if (!network && z<0 && (a*a+b*b+c*c-z*z)<.978) continue;
        let X=(a*cy+rotated*sy)*r,Y=(c*sx-b*cx)*r;
        if (network && hover>.01) {
          const dx=X-pointerX*w*.5, dy=Y+pointerY*h*.5;
          const shift=.58*Math.exp(-8*(dx*dx+dy*dy)/(r*r))*hover;
          X+=dx*shift; Y+=dy*shift;
        }
        if (!lines) ctx.rect(X-size/2,Y-size/2,size,size);
        else if(pen) ctx.lineTo(X,Y);
        else {ctx.moveTo(X,Y);pen=true;}
      }
      if (lines) {ctx.strokeStyle=color;ctx.lineWidth=size;ctx.stroke();}
      else {ctx.fillStyle=color;ctx.fill();}
    }
    const c=light?'#056d89':'#6ceaf8';
    project(network?geo.connections:geo.mesh,true,c+'42',.7);
    project(network?geo.neurons:geo.continents,false,c,network?3:clamp(r/95,1,1.9));
    if (!network) {
      project(geo.routes,true,c+'bf',1);
      project(geo.hubs,false,light?'#1c852f':'#e1ff8d',4);
      geo.paths.forEach((p,i)=>project(p[Math.floor(((t*(.17+.03*(i%5))+i*.619)%1)*160)],false,c,3));
    } else {
      ctx.fillStyle='#64d8ff';
      ctx.beginPath();ctx.arc(0,0,r*(.18+.05*hover+.03*Math.sin(t*2.3)),0,tau);ctx.fill();
    }
    for (const angle of [.35,-.58]) {
      ctx.beginPath();
      ctx.ellipse(0,0,r*1.44,r*.43,angle+Math.sin(t*.16)*.085,0,tau);
      ctx.strokeStyle=c+'85';ctx.stroke();
    }
  }
  return {resize,theme:isLight=>{light=isLight;},draw};
}

export function initGlobe() {
  const canvas=document.getElementById('signal-canvas');
  const sky=document.getElementById('sky');
  const toggle=document.getElementById('scene-switch');
  const pause=document.getElementById('scene-pause');
  const compact=matchMedia('(max-width:760px)').matches;
  const reduce=matchMedia('(prefers-reduced-motion:reduce)');
  const geo=makeGeometry(compact);
  const state={mode:'earth',x:.34,y:-1.84,hover:0,t:0,pointerX:0,pointerY:0};
  const preview=canvas.cloneNode(false);
  preview.id='signal-projection';
  canvas.before(preview);
  const fallback=canvasGlobe(preview,geo);
  let engine=fallback;
  let frame=0,last=0,visible=true,paused=reduce.matches;
  let drag=null,angleX=.34,angleY=-1.84,v=0,px=0,py=0,hover=0;
  try {
    if (localStorage.getItem('signal:scene')==='network') state.mode='network';
    if (localStorage.getItem('signal:paused')==='1') paused=true;
  } catch {}
  function draw(ms) {
    frame=0;
    if (document.hidden || !visible) return;
    const dt=clamp((ms-last)/1000,0,.06);
    if (!paused && !drag && dt<.032) {frame=requestAnimationFrame(draw);return;}
    last=ms;
    if (!paused) {
      state.t+=dt;
      if (!drag) {
        angleY+=dt*(.105+v);
        v*=Math.exp(-dt*4.4);
      }
    }
    const k=paused ? 1 : 1-Math.exp(-dt*(drag?18:6));
    state.x+=(angleX+py-state.x)*k;
    state.y+=(angleY+px-state.y)*k;
    state.hover+=(hover-state.hover)*k;
    engine.draw(state);
    if (!paused) frame=requestAnimationFrame(draw);
  }
  function sync() {
    cancelAnimationFrame(frame);
    if (visible && !document.hidden) frame=requestAnimationFrame(draw);
  }
  function resize() {
    const rect=sky.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    engine.resize(rect.width,rect.height,Math.min(devicePixelRatio||1,compact?1.7:2));
    sync();
    return true;
  }
  function activate(next) {
    engine=next;
    engine.theme(document.documentElement.dataset.theme==='light');
    if (resize()) engine.draw(state);
    sky.classList.toggle('accelerated',engine!==fallback);
  }
  async function accelerate() {
    if (!window.WebGL2RenderingContext || navigator.connection?.saveData) return;
    try {
      // The module also imports core. Start both requests in the same turn.
      const [THREE]=await Promise.all([
        import('/vendor/three/three.module.min.js'),import('/vendor/three/three.core.min.js'),
      ]);
      if (!canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})) return;
      const gpu=webgl(THREE,canvas,geo,compact);
      canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();activate(fallback);});
      canvas.addEventListener('webglcontextrestored',()=>activate(gpu));
      activate(gpu);
    } catch { activate(fallback); }
  }
  function appearance() {
    engine.theme(document.documentElement.dataset.theme==='light');
    const net=state.mode==='network';
    sky.classList.toggle('network',net);
    toggle.textContent=(net?'神经网络':'粒子地球')+' ⇄';
    toggle.setAttribute('aria-label',net?'切换到粒子地球':'切换到神经网络');
    pause.textContent=paused?'▶':'Ⅱ';
    pause.setAttribute('aria-label',paused?'播放动画':'暂停动画');
    sync();
  }
  toggle.addEventListener('click',()=>{
    state.mode=state.mode==='earth'?'network':'earth';
    try {localStorage.setItem('signal:scene',state.mode);} catch {}
    appearance();
  });
  pause.addEventListener('click',()=>{
    paused=!paused;
    if (paused) px=py=hover=0;
    try {localStorage.setItem('signal:paused',paused?'1':'0');} catch {}
    appearance();
  });
  reduce.addEventListener('change',()=>{paused=reduce.matches;appearance();});
  canvas.addEventListener('pointerdown',e=>{
    if (!e.isPrimary || e.button!==0) return;
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,id:e.pointerId};
    px=py=v=hover=0;
  });
  canvas.addEventListener('pointermove',e=>{
    if (!e.isPrimary) return;
    if (drag && e.pointerId===drag.id) {
      const delta=e.clientX-drag.x;
      angleY+=delta*.011;
      angleX=clamp(angleX+(e.clientY-drag.y)*.008,-1.3,1.3);
      v=clamp(delta*.055,-1.1,1.1);
      drag.x=e.clientX;drag.y=e.clientY;
      sync();
    } else if (!paused && e.pointerType==='mouse') {
      state.pointerX=e.offsetX/canvas.clientWidth*2-1;
      state.pointerY=1-e.offsetY/canvas.clientHeight*2;
      px=(e.offsetX/canvas.clientWidth-.5)*.27;
      py=(e.offsetY/canvas.clientHeight-.5)*.2;
      hover=1;
    }
  });
  canvas.addEventListener('pointerleave',()=>{px=py=hover=0;});
  canvas.addEventListener('lostpointercapture',()=>{drag=null;});
  new ResizeObserver(resize).observe(sky);
  new IntersectionObserver(entries=>{
    visible=entries[0].isIntersecting;
    sync();
  }).observe(sky);
  document.addEventListener('signal:theme',appearance);
  document.addEventListener('visibilitychange',sync);
  appearance();
  if (resize()) engine.draw(state);
  accelerate();
}
