import * as THREE from '/vendor/three/three.module.min.js';

// Three interlaced orbits flatten into a rotating disk. Some grains wind up
// the ribbon, while a separate shell stays dormant until the musical cue.
export function stardust(tree) {
  const compact=matchMedia('(pointer: coarse)').matches || innerWidth<700;
  const count=compact?11500:24000;
  const seeds=new Float32Array(count*3);
  for(let i=0;i<seeds.length;i++) seeds[i]=Math.random();
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(seeds,3));
  const uniforms={clock:{value:0},phase:{value:0},height:{value:0},
    dpi:{value:Math.min(devicePixelRatio||1,2.4)}};
  const material=new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`
      uniform float clock, phase, height, dpi;
      varying vec3 color;
      varying float alpha, gem;
      const float tau=6.2831853;
      void main(){
        float u=position.x, v=position.y, w=position.z;
        float a=u*tau+clock*.92;
        float j=fract(w*186.3);
        gem=step(.988,j);
        float twinkle=.68+.32*sin(clock*(2.+3.*v)+w*93.);
        color=mix(vec3(.38,.78,1.),vec3(1.,.76,.34),step(.44,v));
        float open=smoothstep(.18,1.,clock);
        float disk=smoothstep(.94,2.28,clock);
        float ring=floor(v*3.);
        float r=1.4+.15*ring+.08*(j-.5);
        vec3 p=vec3(cos(a)*r,sin(a)*r,0.);
        float tilt=ring*1.047+clock*.6;
        p=vec3(p.x*cos(tilt),p.y,p.x*sin(tilt));
        p.y+=1.44;
        p=mix(vec3(0.,1.44,0.),p,open);
        float radius=.26+3.94*pow(w,.68);
        float orbit=a+3.5*radius-clock*(.52+radius*.05);
        vec3 floorPos=vec3(radius*cos(orbit),.09+.11*j,radius*sin(orbit));
        p=mix(p,floorPos,disk);
        alpha=smoothstep(0.,.52,clock)*mix(.24,.48,twinkle)*(1.-smoothstep(7.,10.4,phase));
        if(v<.48){
          float h=min(height,v/.48);
          float angle=6.5*tau*h+.12*(j-.5);
          float width=3.35*pow(1.-h,1.06)+.26+.16*(w-.5);
          vec3 band=vec3(cos(angle)*width,.35+7.8*h+.14*(j-.5),sin(angle)*width);
          float rise=smoothstep(0.,.06,height-v/.48+.05)*smoothstep(.1,.95,phase);
          p=mix(p,band,rise);
          color=mix(color,vec3(1.,.91,.77),rise);
          alpha*=mix(1.,1.6,rise);
        }else if(v>.81){
          float z=(v-.81)/.095-1.;
          float radial=sqrt(max(0.,1.-z*z));
          float dt=max(0.,phase-5.65);
          vec3 dir=vec3(radial*cos(u*tau),z,radial*sin(u*tau));
          p=vec3(0.,8.68-.48*dt*dt,0.)+dir*(1.-exp(-1.46*dt))*(2.+w*11.);
          alpha=twinkle*smoothstep(0.,.12,dt)*(1.-smoothstep(.6,3.5,dt));
        }
        vec4 view=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp((1.65+j*1.45+gem*7.)*dpi*10./max(1.,-view.z),1.,24.);
      }`,
    fragmentShader:`
      varying vec3 color;
      varying float alpha, gem;
      void main(){
        vec2 p=abs(gl_PointCoord*2.-1.);
        float d=length(p);
        float rays=gem*exp(-min(p.x,p.y)*19.)*max(0.,1.-d);
        gl_FragColor=vec4(color,alpha*(exp(-dot(p,p)*(5.+gem*20.))+rays));
      }`
  });
  const stars=new THREE.Points(geometry,material);
  stars.frustumCulled=false;
  tree.add(stars);
  return {
    draw(age,t,climb){
      uniforms.clock.value=age;
      uniforms.phase.value=t;
      uniforms.height.value=climb;
      stars.visible=t<10.4;
    },
    dispose(){
      tree.remove(stars);
      geometry.dispose();
      material.dispose();
    },
  };
}
