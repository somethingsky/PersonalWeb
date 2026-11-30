import * as THREE from '/vendor/three/three.module.min.js';

const tau = Math.PI * 2;
const goldenAngle = 2.39996323;
const colors = (...values) => values.map(value => new THREE.Color(value));

function field({count, point, opacity = 1, reveal = 0, fall = 0, soft = 0}) {
  const positions = [], destinations = [], tints = [], sizes = [], seeds = [];
  let seed = 96271 + count;
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 | 0) >>> 0) / 4294967296;
  for (let index = 0; index < count; index++) {
    const {home, away, tint, size} = point(index, random);
    positions.push(...home);
    destinations.push(...away);
    tints.push(tint.r, tint.g, tint.b);
    sizes.push(size);
    seeds.push(random());
  }

  const geometry = new THREE.BufferGeometry();
  for (const [name, data, width] of [
    ['position',positions,3], ['destination',destinations,3], ['tint',tints,3], ['diameter',sizes,1], ['seed',seeds,1],
  ]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(data, width));
  const result = new THREE.Points(geometry, new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    uniforms:{
      time:{value:0}, morph:{value:0}, pixels:{value:1}, flash:{value:0},
      opacity:{value:opacity}, reveal:{value:reveal}, fall:{value:fall}, soft:{value:soft},
    },
    vertexShader:`
      attribute vec3 destination, tint;
      attribute float diameter, seed;
      uniform float time, morph, pixels, flash, opacity, reveal, fall;
      varying vec3 hue;
      varying float glow, sparkle;
      void main() {
        float delay = .32 * seed + .09 * clamp(position.y / 8., 0., 1.);
        float t = smoothstep(delay, .69 + .30 * seed, morph);
        float turn = sin(t * 3.14159) * (.46 + seed * .50);
        vec3 travel = destination - position;
        vec3 p = mix(position, destination, t);
        p.xz += vec2(-travel.z, travel.x) * turn * (seed - .42);
        p.y += turn * (seed * 2.9 - .8);
        float phase = seed * 31.416;
        p += t * vec3(sin(time*.64+phase), cos(time*.49+phase), sin(time*.36+phase)) * (.18 + .65*seed);
        if (fall > 0.) {
          p.y = mod(position.y - time * fall * (.65 + .7*seed), 15.) - .9;
          p.x += (sin(time * (.39 + seed*.4) + phase)*.45 + .38*sin(time*.16+phase)) * sqrt(fall);
          p.z += cos(time*.31+phase)*.20;
        }
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(diameter * pixels * 21. / max(1., -mv.z), 1., 56.);
        float twinkle = .64 + .36 * sin(time*(.62 + 3.*seed) + phase);
        glow = opacity * mix(1., smoothstep(.15,.78,t), reveal) * twinkle;
        glow *= 1. + flash * t * (.3 + seed * 1.1);
        sparkle = step(.96,seed) * twinkle;
        hue = mix(tint, vec3(1., .74, .35), .21 * flash * t);
      }`,
    fragmentShader:`
      uniform float soft;
      varying vec3 hue;
      varying float glow, sparkle;
      void main() {
        vec2 p = abs(gl_PointCoord-.5)*2.;
        float r = length(p);
        float edge = 1.-smoothstep(.63,1.,r);
        float aa = clamp(fwidth(r)*.5, .025, .25);
        float core = 1.-smoothstep(.24-aa,.24+aa,r);
        float inner = exp(-13.*r*r);
        float halo = exp(-3.7*r*r);
        float crossLight = (exp(-p.x * 23.) + exp(-p.y * 23.)) * edge * sparkle * .20;
        float light = mix(.78*core+.25*inner+.16*halo, .74*halo, soft);
        gl_FragColor = vec4(hue, min(1., glow * (light*edge+crossLight)));
        #include <colorspace_fragment>
      }`,
  }));
  result.frustumCulled = false;
  return result;
}

export function createParticleLayers(compact, radiusAt, baseY, treeHeight) {
  const foliage = colors('#185966','#207478','#369e93','#6dbba1','#76d9ed','#a5e5ff');
  const bulbs = colors('#ff4b67','#ffce6b','#59d6ff','#e9f8ff','#bc8eff','#9cffc9');
  const starlight = colors('#b7e6ff','#ecf7ff','#4c97ff','#7ae8fa','#ffe0a0','#ffba6f');
  const needleCount = compact ? 9200 : 17800;
  const tree = field({count:needleCount + (compact ? 620 : 1020), point(index, random) {
    const light = index >= needleCount;
    const tier = index % 23;
    const height = light ? random() * .97 : (tier + random() * .74) / 23;
    const angle = light ? random() * tau : (Math.floor(index / 23) % 15) * tau / 15 + tier * goldenAngle + (random()-.5)*(.12+random()*.75);
    const tip = Math.pow(random(), .42);
    const radius = radiusAt(height) * (light ? 1.06 : .15 + .85 * tip);
    const y = baseY + treeHeight * height - (light ? 0 : .30 * tip * (1 - height));
    const orbit = random() * tau;
    const extent = 2 + Math.sqrt(random()) * (compact ? 5.5 : 9);
    return {
      home:[Math.cos(angle)*radius,y,Math.sin(angle)*radius],
      away:[Math.cos(orbit)*extent,y*.75+.5+(random()-.46)*5,Math.sin(orbit)*extent*.88],
      tint:(light ? bulbs : foliage)[index % 6],
      size:light ? 3.8+random()*6 : 1.3+random()*2.85,
    };
  }});

  const dust = field({count:compact ? 3700 : 8900, opacity:.74, reveal:1, point(index, random) {
    const height = random(), angle = index * goldenAngle;
    const homeRadius = radiusAt(height);
    const cloudRadius = Math.pow(random(),.59) * (compact ? 10 : 15.5);
    const depth = (random()-.47) * (compact ? 15 : 22);
    const arm = Math.sin(angle) * cloudRadius * .24;
    return {
      home:[Math.cos(angle)*homeRadius,baseY+height*treeHeight,Math.sin(angle)*homeRadius],
      away:[Math.cos(angle)*cloudRadius, .1+height*9.2+arm, depth],
      tint:starlight[index % starlight.length], size:1.15+Math.pow(random(),3)*5.4,
    };
  }});

  const haze = field({count:compact ? 310 : 670, opacity:.16, reveal:.9, soft:1, point(index, random) {
    const angle = index*goldenAngle, height = random();
    const radius = radiusAt(height);
    const distance = Math.sqrt(random()) * (compact ? 7 : 11);
    return {
      home:[Math.cos(angle)*radius,.25+height*treeHeight,Math.sin(angle)*radius],
      away:[Math.cos(angle)*distance,.7+height*8.6,Math.sin(angle)*distance*.85],
      tint:starlight[index % starlight.length], size:11+random()*30,
    };
  }});

  const snow = [
    {count:compact?120:250, depth:-12, range:11, size:1.8, fall:.25, opacity:.42},
    {count:compact?92:190, depth:-2, range:10, size:2.8, fall:.55, opacity:.62},
    {count:compact?37:80, depth:7, range:6, size:5.0, fall:1.12, opacity:.60},
  ].map(layer => field({...layer,soft:.27,point(index,random) {
    const position = [(random()-.5)*36,random()*15,layer.depth+random()*layer.range];
    return {home:position,away:position,tint:starlight[index % 2],size:layer.size*(.55+random()*.9)};
  }}));
  return {tree, dust, haze, snow};
}
