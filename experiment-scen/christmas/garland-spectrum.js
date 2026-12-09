import * as THREE from '/vendor/three/three.module.min.js';
import {bandCount, silence} from './music.js';

const vertexShader = `
  attribute vec3 anchor;
  attribute float along;
  uniform float bands[${bandCount}];
  uniform float time, presence, pulse;
  varying vec2 barUV;
  varying float hue, intensity;

  void main() {
    float band = along * float(${bandCount - 1});
    int lower = int(floor(band));
    int upper = min(lower + 1, ${bandCount - 1});
    float energy = mix(bands[lower], bands[upper], fract(band)) * mix(1., 1.7, along);
    intensity = smoothstep(.025, .28, energy) * presence;

    float contour = .84 + .16 * sin(along * 127. - time * 2.2);
    float taper = 1. - .32 * smoothstep(.76, 1., along);
    float rise = (.035 + (.72 + .17 * pulse) * smoothstep(.03, .90, energy)) * contour * taper;
    vec4 point = modelViewMatrix * vec4(anchor, 1.);
    vec3 up = normalize(mat3(modelViewMatrix) * vec3(0., 1., 0.));
    point.xyz += up * (position.y * rise * presence);
    point.x += position.x * .12;
    gl_Position = projectionMatrix * point;

    hue = fract(along * 1.36 + time * .024);
    barUV = uv;
  }`;

const fragmentShader = `
  varying vec2 barUV;
  varying float hue, intensity;

  void main() {
    float side = abs(barUV.x - .5);
    float core = 1. - smoothstep(.14, .36, side);
    float halo = (1. - smoothstep(.21, .5, side)) * .26;
    float cap = smoothstep(0., .16, barUV.y) * (1. - smoothstep(.86, 1., barUV.y));
    vec3 wheel = clamp(abs(fract(hue + vec3(0., .667, .333)) * 6. - 3.) - 1., 0., 1.);
    vec3 color = mix(wheel * wheel, vec3(1.), .10 + .20 * barUV.y);
    gl_FragColor = vec4(color, intensity * cap * (.84 * core + halo));
    #include <colorspace_fragment>
  }`;

export function createGarlandSpectrum(curve, compact) {
  const count = compact ? 146 : 232;
  const plane = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(plane.index);
  geometry.setAttribute('position', plane.attributes.position);
  geometry.setAttribute('uv', plane.attributes.uv);
  const anchors = new Float32Array(count * 3);
  const locations = new Float32Array(count);
  const point = new THREE.Vector3();
  for (let index = 0; index < count; index++) {
    const along = index / (count - 1);
    curve.getPointAt(.007 + along * .977, point);
    anchors[index * 3] = point.x * 1.016;
    anchors[index * 3 + 1] = point.y + .02;
    anchors[index * 3 + 2] = point.z * 1.016;
    locations[index] = along;
  }
  geometry.setAttribute('anchor', new THREE.InstancedBufferAttribute(anchors, 3));
  geometry.setAttribute('along', new THREE.InstancedBufferAttribute(locations, 1));
  geometry.instanceCount = count;

  const uniforms = {time: {value: 0}, presence: {value: 0}, pulse: {value: 0}, bands: {value: silence.bands}};
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  mesh.frustumCulled = false;
  mesh.visible = false;

  return {
    mesh,
    draw(time, delta, rhythm, fullyOpen) {
      mesh.visible = fullyOpen && rhythm.playing;
      if (!mesh.visible) {
        uniforms.presence.value = 0;
        return;
      }
      uniforms.time.value = time;
      uniforms.pulse.value = rhythm.pulse;
      uniforms.bands.value = rhythm.bands;
      uniforms.presence.value = THREE.MathUtils.damp(uniforms.presence.value, 1, 7, delta);
    },
  };
}
