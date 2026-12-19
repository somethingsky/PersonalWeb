import {dedication,ink} from './dedication.js';
import {stardust} from './stardust.js';
import * as THREE from '/vendor/three/three.module.min.js';
import {BLOOM_LAYER} from './optics.js';

// Use the tube's arc-length UVs for the cut, but travel at a steady vertical pace.
export function flight({tree, decorations, star, fields, snow, garland, photos, glow, optics, reduced, stage, onFinish, starCue}) {
  const ui = document.querySelector('#arrival');
  const greeting = ui.querySelector('#salutation');
  const skip = ui.querySelector('#skip-flight');
  const ribbon = decorations.ribbon;
  const tubes = ribbon.children.slice(0,3);
  const path = tubes[0].geometry.parameters.path;
  const lengths = path.getLengths(440);
  const fades = fields.map(field => [field,field.material.uniforms.opacity.value]);
  const extras = tree.children.filter(m => m !== ribbon && m !== star.model && !fields.includes(m));
  const materials = new Map();
  for (const mesh of extras) {
    const mat = mesh.material;
    if (!materials.has(mat)) materials.set(mat,{alpha:mat.opacity,transparent:mat.transparent});
  }
  const spark = new THREE.Sprite(new THREE.SpriteMaterial({
    map:glow,color:0xffda91,depthWrite:false,blending:THREE.AdditiveBlending
  }));
  const heart = new THREE.Sprite(new THREE.SpriteMaterial({map:glow,depthWrite:false}));
  heart.scale.setScalar(.24);
  spark.add(heart);
  spark.layers.enable(BLOOM_LAYER);
  const count=320;
  const positions = new THREE.BufferAttribute(new Float32Array(count*3),3);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',positions);
  const trail=new THREE.Points(geometry,new THREE.PointsMaterial({
    color:0xffe8b4,size:.055,map:glow,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending
  }));
  trail.frustumCulled=false;
  const strokes=ink();
  const dust=stardust(tree,strokes);
  tree.add(spark,trail);
  const point=new THREE.Vector3(), look=new THREE.Vector3();
  const smooth=THREE.MathUtils.smootherstep;
  let sounded=false;
  let age=0, finished=false;
  skip.onclick=()=>{ finished=true; };
  skip.hidden=false;
  skip.focus({preventScroll:true});
  greeting.hidden=false;
  const drawMessage=dedication(greeting,strokes);
  const frame=(delta,camera,distance,narrow)=>{
    age+=delta;
    const still=reduced.matches;
    const t=finished?18:still?(age<4?13:18):Math.max(0,age-6.22);
    frame.ceremony=still?0:t;
    if (!sounded && t>=5.65) {
      sounded=true;
      starCue();
    }
    const climb=smooth(t,.8,5.65);
    const pull=smooth(t,5.54,7.18);
    dust.draw(age,still?12:t,climb,camera.aspect);
    const awaken=smooth(t,15.05,17.44);
    const light=smooth(t,5.27,5.98);
    drawMessage(t,still,age);
    const sky=smooth(t,5.6,8.3)*.52+awaken*.48;
    stage.parentElement.style.setProperty('--dawn',sky);
    optics.aurora.value=sky;
    const index=climb*440, lo=Math.floor(index);
    const length=THREE.MathUtils.lerp(lengths[lo],lengths[Math.min(440,lo+1)],index-lo);
    for (const tube of tubes) {
      const g=tube.geometry;
      g.setDrawRange(0,Math.floor(g.index.count*length/lengths[440]/6)*6);
    }
    path.getPoint(climb,spark.position);
    spark.position.y+=.53*smooth(t,5.05,5.64);
    spark.scale.setScalar((.72+.14*Math.sin(t*8)+2.8*smooth(t,5.1,5.64))*smooth(t,0,.52)*(1-smooth(t,5.7,6.56)));
    trail.material.opacity=smooth(t,.32,.68)*(1-smooth(t,5.4,6.1));
    for(let i=0;i<count && t<6.1;i++){
      const u=i/count, a=i*2.4+t*3;
      path.getPoint(Math.max(0,climb-u*u*.068),point);
      const r=u*(.23+1.36*(1-smooth(t,.38,1.37)));
      positions.setXYZ(i,point.x+r*Math.cos(a),point.y+r*Math.sin(a),point.z+r*Math.cos(a*1.7));
    }
    positions.needsUpdate=true;
    star.model.scale.setScalar(light*(1+.16*Math.sin(light*Math.PI)));
    if(t>5.27 && t<7.4) {
      const flare=Math.sin(Math.PI*smooth(t,5.27,6.65));
      star.draw(t,1,flare,flare,0,0,0,false,t-5.27);
    }
    // Ease away from the moving tip before the tight upper turns.
    const follow=1-.84*smooth(t,.88,2.38);
    const arc=(1-pull)*(.76-climb*1.65);
    const range=THREE.MathUtils.lerp((narrow?9.8:7.6)-climb*2.6,distance,pull);
    look.copy(spark.position);
    look.x*=follow;
    look.z*=follow*.38;
    look.lerp(point.set(0,narrow?4.86:4.22,0),pull);
    camera.position.set(look.x+range*Math.sin(arc),look.y+(1-pull)*.92+pull*(5.65-look.y),look.z+range*Math.cos(arc));
    const lift=smooth(age,5.76,7.04);
    look.x*=lift;
    look.z*=lift;
    look.y=THREE.MathUtils.lerp(1.35,look.y,lift);
    camera.position.lerp(point.set(0,3.45,narrow?11:7.8),1-lift);
    const space=pull*(1-smooth(t,15,17.9));
    const tall=camera.aspect<1.12;
    const shift=tall?0:distance*.324/camera.projectionMatrix.elements[0];
    const retreat=tall?Math.max(distance,9.32*camera.projectionMatrix.elements[5]):distance*1.015;
    camera.position.x+=shift*space;
    look.x+=shift*space;
    camera.position.z+=(retreat-distance)*space;
    const raise=tall?(narrow?3.24:2.6):.19;
    look.y-=raise*space;
    camera.position.y-=raise*space;
    camera.lookAt(look);
    for (const [field,alpha] of fades) {
      const factor=snow.includes(field)?smooth(t,15.85,17.98):field===garland?light:smooth(t,5.82,7.28);
      field.material.uniforms.opacity.value=alpha*factor;
      field.material.uniforms.relight.value=Math.max(0,Math.min(1,(t-5.7)/1.6))*(1-smooth(t,7.3,7.88));
    }
    for(const [mat,base] of materials){
      const soft=base.transparent || awaken<1;
      if(mat.transparent!==soft){ mat.transparent=soft; mat.needsUpdate=true; }
      if(!base.transparent) mat.opacity=base.alpha*awaken;
      else mat.opacity*=awaken;
    }
    for(const mesh of extras) mesh.visible=awaken>0 && mesh!==decorations.ripple;
    photos.reveal(smooth(t,15.5,17.6));
    if(t<18) return false;
    dust.dispose();
    tree.remove(spark,trail);
    geometry.dispose();
    for(const obj of [spark,heart,trail]) obj.material.dispose();
    ui.remove();
    stage.inert=false;
    stage.parentElement.style.removeProperty('--dawn');
    onFinish();
    stage.focus({preventScroll:true});
    return true;
  };
  return frame;
}
