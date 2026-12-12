import * as THREE from '/vendor/three/three.module.min.js';

// A single GPU point field, projected on the far sky. Each trail sheds its own gold dust.
export function createMeteors(compact) {
  const count = compact ? 164 : 240;
  const lanes = [
    [.91, .97, .58, 0], [.44, .95, .42, .26], [1.05, .78, .48, .53],
    [.71, 1.03, .48, .83], [.32, .84, .33, 1.16], [.87, .91, .49, 1.46], [.6, .98, .54, 1.86],
  ];
  const samples = [], origins = [];
  for (const lane of lanes) {
    for (let i=0; i<count; i++) {
      samples.push(i/count, (i*.618034)%1, (i*.754878)%1);
      origins.push(...lane);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(samples, 3));
  geometry.setAttribute('lane', new THREE.Float32BufferAttribute(origins, 4));
  const uniforms = {age:{value:5}, aspect:{value:1}, pixels:{value:1}};
  const field = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms, depthTest:false, depthWrite:false, transparent:true, blending:THREE.AdditiveBlending,
    vertexShader:`
      attribute vec4 lane;
      uniform float age, aspect, pixels;
      varying vec3 tint;
      varying float alpha, head;
      void main(){
        float t = age - lane.w;
        head = 1. - step(.001, position.x);
        float dust = step(.54, position.x);
        float delay = mix(.47 * position.x, position.y * .83, dust);
        float k = clamp((t - delay) / .91, 0., 1.);
        vec2 direction = vec2(-min(.85, .63 / aspect), -.49);
        vec2 pos = lane.xy + direction * (k + k*k*.19) * (lane.z * 1.44);
        pos.y -= k*k*.038;
        pos += dust * delay * vec2((position.z-.5)*.10/aspect, (position.x-.87)*.24 - .07*delay);
        gl_Position = vec4(pos * 2. - 1., 0., 1.);
        gl_PointSize = (mix(4.2, 1.7, smoothstep(0.,.25,delay)) + 15.*head + dust*position.z*2.) * pixels;
        tint = mix(vec3(.52,.83,1.),vec3(1.,.63,.21),dust);
        alpha = smoothstep(0.,.12,k) * (1.-smoothstep(.68,1.,k)) * smoothstep(.42,.54,pos.y);
        alpha *= mix(1.-smoothstep(.01,.25,delay), .25+.52*position.z, dust);
      }`,
    fragmentShader:`
      varying vec3 tint;
      varying float alpha, head;
      void main(){
        vec2 uv=abs(gl_PointCoord-.5)*2.;
        float r = dot(uv,uv);
        float glint = exp(-4.*r) + head * (exp(-26.*uv.x)+exp(-26.*uv.y)) * (1.-smoothstep(.0,1.,r));
        gl_FragColor=vec4(tint,min(1.,glint*alpha));
        #include <colorspace_fragment>
      }`,
  }));
  field.frustumCulled = false;
  field.renderOrder = 2;
  field.visible = false;
  return {
    field,
    start() {
      if (field.visible) return;
      uniforms.age.value = 0;
      field.visible = true;
    },
    update(delta, aspect, pixels, reduced) {
      if (!field.visible) return;
      uniforms.age.value += delta;
      uniforms.aspect.value = aspect;
      uniforms.pixels.value = pixels;
      field.visible = !reduced && uniforms.age.value < 3.64;
    },
  };
}
