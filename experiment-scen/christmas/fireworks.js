import * as THREE from '/vendor/three/three.module.min.js';

// One shared ribbon strip per spark. Its samples follow the head back in time,
// so a falling ember leaves a curved tail even when the frame rate changes.
const vertexShader = `
  attribute vec3 bearing, variation;
  uniform sampler2D skyline;
  uniform vec2 viewport, center;
  uniform vec3 primary, secondary;
  uniform float age, rise, radius, launchX, style, roll, presence;
  varying vec2 ribbon, skyUV;
  varying vec3 color;
  varying float intensity, ember;

  vec2 flight(float t, vec3 velocity, float drag, float fall, float wind) {
    vec3 p = velocity * ((1. - exp(-drag * t)) / drag);
    p.xy += vec2(wind, -fall) * t * t;
    return p.xy / (1. - .11 * p.z);
  }

  void main() {
    float aspect = viewport.x;
    float pixel = viewport.y;
    float tail = max(0., position.y);
    bool comet = variation.x < 0.;
    bool willow = style == 1.;
    bool ring = style == 2.;
    float seed = abs(variation.x);
    bool second = style<2.5 && !comet && !ring && variation.z > .79;
    float burn = (willow ? 1.85 : 1.28) + .58 * variation.y + .18*seed;
    if (second) burn = 1.12 + .40*seed;
    float t = age - rise - .045 * seed;
    if (second) t -= .42;
    ribbon = position.xy;
    if ((comet && age > rise) || (!comet && (t <= 0. || t >= burn))) {
      gl_Position = vec4(2., 2., 0., 1.);
      return;
    }
    vec2 head, ahead;
    float halfWidth;
    if (comet) {
      float k = clamp((age - tail * .27) / rise, 0., 1.);
      vec2 offset = vec2((launchX - center.x) * aspect,
                         texture2D(skyline, vec2(launchX, .5)).r - .012 - center.y);
      vec2 bend = vec2(.014 * sign(center.x - launchX), 0.);
      head = offset * pow(1. - k, 1.55) + bend * sin(k * 3.14159);
      ahead = -offset * 1.55 * pow(max(.006, 1. - k), .55) + bend * 3.14159 * cos(k * 3.14159);
      halfWidth = 2.15 * pixel;
      color = mix(primary, vec3(1., .87, .63), .84 - .42 * tail);
      intensity = smoothstep(0., .11, age) * (1. - .35 * tail);
      ember = 0.;
    } else {
      vec3 direction = bearing;
      bool inner = variation.z < .20;
      if (ring) {
        float a = variation.y * 6.28319;
        direction = vec3(cos(a), sin(a) * (inner ? .86 : .49), sin(a) * .77);
      } else if (willow) {
        direction.y = direction.y * .72 + .32;
      }
      if (style>2.5) {
        float a=variation.y*6.283185;
        if(style<3.5){
          float x=sin(a);
          direction=vec3(x*x*x,(13.*cos(a)-5.*cos(2.*a)-2.*cos(3.*a)-cos(4.*a))/16.,0.);
        }else{
          float k=variation.y*10.;
          float edge=floor(k);
          float b=1.5708+edge*.6283185;
          float r=mod(edge,2.)<.5?1.:.46;
          direction=vec3(mix(vec2(cos(b),sin(b))*r,vec2(cos(b+.6283185),sin(b+.6283185))*(1.46-r),fract(k)),0.);
        }
      }
      direction.xy = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * direction.xy;
      float speed = (ring ? 1.78 : 1.48 + .49 * seed) * (inner ? .54 : second ? .86 : 1.);
      if(style>2.5) speed=1.83+.06*seed;
      float drag = willow ? 1.52 : 1.30;
      float fall = (willow ? .35 : ring ? .13 : .22) + .07*seed;
      float lengthOfTail = min(t, (willow ? .68 : .34) * (.73 + .45 * seed));
      float when = max(0., t - tail * lengthOfTail);
      vec3 velocity = direction * speed;
      float wind = .048 + .021 * seed;
      float size = min(radius, aspect * .185);
      head = flight(when, velocity, drag, fall, wind) * size;
      ahead = flight(when + .012, velocity, drag, fall, wind) * size - head;
      if (second) head += vec2(.09,.12)*size;
      halfWidth = (1.18 + .85 * seed + .68 * exp(-7. * tail)) * pixel;
      float life = t / burn;
      float glitter = .55 + .45 * sin(t * (11. + 9. * seed) + seed * 64.);
      intensity = smoothstep(0., .075, t) * (1. - smoothstep(.52, 1., life));
      intensity *= mix(1., glitter, smoothstep(.34, .83, life));
      color = mix(primary, secondary, inner || second ? .95 : .33 * variation.z);
      color = mix(color, vec3(1., .87, .64), .53 * exp(-5.2 * t));
      ember = smoothstep(.24, .88, life) * (.3 + .7 * seed);
      color = mix(color,vec3(1.,.48,.13),.75*ember);
      intensity += .12*ember*(1.-smoothstep(.80,1.,life));
    }
    vec2 tangent = ahead / max(length(ahead), .000001);
    vec2 normal = vec2(-tangent.y, tangent.x);
    head += (normal * position.x * (1. - .53 * tail) + tangent * max(0., -position.y) * 8.) * halfWidth;
    skyUV = center + vec2(head.x / aspect, head.y);
    gl_Position = vec4(skyUV * 2. - 1., 0., 1.);
    intensity *= presence;
  }`;

const fragmentShader = `
  uniform sampler2D skyline;
  varying vec2 ribbon, skyUV;
  varying vec3 color;
  varying float intensity, ember;
  void main() {
    float ridge = texture2D(skyline, vec2(skyUV.x, .5)).r;
    float visibleSky = smoothstep(ridge - .001, ridge + .0025, skyUV.y);
    float tail = max(ribbon.y, 0.);
    float width = length(vec2(ribbon.x, min(ribbon.y, 0.) * 8.));
    float filament = exp(-7. * width * width);
    float halo = .34 * (1. - smoothstep(.15, 1., width));
    float ripple = cos(tail * 17.);
    float flecks = mix(1., .44 + .56 * ripple * ripple, ember);
    float alpha = intensity * visibleSky * (filament + halo) * (1. - tail) * flecks;
    vec3 tint = mix(color, vec3(1., .97, .88), .44 * filament * exp(-14. * tail));
    gl_FragColor = vec4(tint, clamp(alpha, 0., 1.));
    #include <colorspace_fragment>
  }`;

function makeRibbons(count, steps) {
  const position = [], indices = [], bearing = [], variation = [];
  for (let i = -1; i <= steps; i++) {
    const t = i < 0 ? -.125 : i / steps;
    const first = position.length / 3;
    position.push(-1, t, 0, 1, t, 0);
    if (i < steps) indices.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
  }
  // The extra instance is the ascending comet. All others share its burst center.
  bearing.push(0, 1, 0);
  variation.push(-1, 0, 0);
  for (let i = 0; i < count; i++) {
    const y = 1 - 2 * (i + .5) / count;
    const ringRadius = Math.sqrt(1 - y * y);
    const angle = i * 2.39996323;
    bearing.push(Math.cos(angle) * ringRadius, y, Math.sin(angle) * ringRadius);
    variation.push(Math.random(), (i + .5) / count, Math.random());
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('bearing', new THREE.InstancedBufferAttribute(new Float32Array(bearing), 3));
  geometry.setAttribute('variation', new THREE.InstancedBufferAttribute(new Float32Array(variation), 3));
  geometry.instanceCount = count + 1;
  return geometry;
}

// Color on the outside, contrasting pistil inside, sRGB for reflected light.
const shells = [
  {style: 3, primary: 0xff86a6, secondary: 0xffdeb2, reflection:'255,154,178'},
  {style: 4, primary: 0xffdc89, secondary: 0xfffbcd, reflection:'255,229,171'},
  {style: 0, primary: 0xff7797, secondary: 0xffce78, reflection: '255,164,155'},
  {style: 1, primary: 0xffb753, secondary: 0xffe6a3, reflection: '255,199,120'},
  {style: 2, primary: 0x54e2ef, secondary: 0xff93cd, reflection: '129,221,237'},
  {style: 0, primary: 0x8ba4ff, secondary: 0xffd6a3, reflection: '157,181,255'},
];

export function createFireworks(compact, horizon) {
  const group = new THREE.Group();
  const geometry = makeRibbons(compact ? 88 : 106, compact ? 9 : 12);
  const skyline = new THREE.DataTexture(horizon, horizon.length, 1, THREE.RedFormat);
  skyline.minFilter = skyline.magFilter = THREE.LinearFilter;
  const viewport = {value: new THREE.Vector2(1, 1)};
  const presence = {value: 1};
  const bursts = Array.from({length: 3}, () => {
    const uniforms = {
      skyline: {value: skyline}, viewport, presence, center: {value: new THREE.Vector2()},
      primary: {value: new THREE.Color()}, secondary: {value: new THREE.Color()},
      age: {value: 0}, rise: {value: 0}, radius: {value: 0}, launchX: {value: 0},
      style: {value: 0}, roll: {value: 0},
    };
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      uniforms, vertexShader, fragmentShader, transparent: true, side: THREE.DoubleSide,
      forceSinglePass: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    group.add(mesh);
    return {mesh, uniforms, center: uniforms.center.value, light: 0, reflection: ''};
  });
  group.visible = false;
  let count = 0, sinceLaunch = 0, interval = 0;

  function launch(burst, rhythm, ceremony=0) {
    const u = burst.uniforms;
    const design = shells[ceremony ? (ceremony===1 ? 3 : 0) : count % shells.length];
    const right = count % 2 === 0;
    const inset = (viewport.value.x < .8 ? .19 : right ? .21 : .25) + Math.random() * .07;
    burst.center.set(right ? 1 - inset : inset, (right ? .75 : .635) + Math.random() * .07);
    if (ceremony) burst.center.set(ceremony===1?.17:.78,ceremony===1?.74:.81);
    u.launchX.value = burst.center.x + (right ? -.052 : .052);
    u.style.value = design.style;
    u.roll.value = (Math.random() - .5) * (design.style === 2 ? 1.10 : .42);
    u.primary.value.setHex(design.primary);
    u.secondary.value.setHex(design.secondary);
    u.age.value = 0;
    u.rise.value = .79 + Math.random() * .21;
    u.radius.value = .117 + Math.random() * .031 + .026 * rhythm.bass;
    burst.reflection = design.reflection;
    burst.mesh.visible = true;
    if (!ceremony) count++;
    sinceLaunch = 0;
    interval = 1.39 + Math.random() * .56;
  }

  let salvo=0;
  return {
    group, bursts,
    resize(width, height) {
      viewport.value.set(width / height, 1 / height);
      skyline.needsUpdate = true;
    },
    update(delta, fullyOpen, rhythm, viewingPhoto, ceremony=0) {
      const active = fullyOpen && rhythm.playing;
      const show=ceremony>6.24 && ceremony<11.55;
      if (!active && !show) {
        if (group.visible) {
          for (const burst of bursts) {
            burst.mesh.visible = false;
            burst.light = 0;
          }
          group.visible = false;
        }
        return;
      }
      presence.value = THREE.MathUtils.damp(presence.value, viewingPhoto ? .58 : 1, 4, delta);
      sinceLaunch += delta;
      let available;
      for (const burst of bursts) {
        const u = burst.uniforms;
        if (burst.mesh.visible) {
          u.age.value += delta;
          const t = u.age.value - u.rise.value;
          burst.light = t < 0 ? 0 : (1 - Math.exp(-23 * t)) * Math.exp(-2.95 * t) * presence.value;
          if (t >= (u.style.value === 1 ? 2.67 : 2.12)) {
            burst.mesh.visible = false;
            burst.light = 0;
          }
        }
        if (!burst.mesh.visible && !available) available = burst;
      }
      // Leave a breathing space between accents. Quiet passages still get an answer.
      const accent = rhythm.pulse > .14 || sinceLaunch >= interval + .60;
      if(show){
        if(available && (salvo===0 || (salvo===1 && ceremony>7.34))) launch(available,rhythm,++salvo);
        group.visible=true;
        return;
      }
      if (available && (!group.visible || (sinceLaunch >= interval && accent))) launch(available, rhythm);
      group.visible = true;
    },
  };
}
