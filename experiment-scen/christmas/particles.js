import * as THREE from '/vendor/three/three.module.min.js';

const tau = Math.PI * 2;
const goldenAngle = 2.39996323;
const colors = (...values) => values.map(value => new THREE.Color(value));

function field({count, point, opacity = 1, reveal = 0, fall = 0, soft = 0, motion = 1, panorama = 0}) {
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
      motion:{value:motion}, panorama:{value:panorama}, viewportSpread:{value:1}, skyDim:{value:0},
      relight:{value:0}, garland:{value:0}, musicPulse:{value:0},
    },
    vertexShader:`
      attribute vec3 destination, tint;
      attribute float diameter, seed;
      uniform float time, morph, pixels, flash, opacity, reveal, fall;
      uniform float motion, panorama, viewportSpread, relight, garland, musicPulse, skyDim;
      varying vec3 hue;
      varying float glow, sparkle, defocus;
      void main() {
        float delay = (.08 + .12*motion)*seed + .13 * clamp(position.y / 8., 0., 1.);
        float t = smoothstep(delay, .62 + .37 * seed, morph);
        float turn = sin(t * 3.14159) * (.38 + seed * .62);
        vec3 distant = destination;
        distant.x *= mix(1., viewportSpread, panorama);
        float drift = time * (.11+seed*.18) * motion;
        distant.x += sin(drift + seed*32.) * (1.1 + panorama * 2.1);
        distant.z += cos(drift*.77 + seed*21.) * (.32+panorama*1.8);
        vec3 travel = distant - position;
        vec3 p = mix(position, distant, t);
        p.xz += vec2(-travel.z, travel.x) * turn * (seed - .36) * motion;
        p.y += turn * (seed * 3.8 - 1.1) * motion;
        float phase = seed * 31.416;
        p.y += t * cos(drift*.86+phase) * (.15+.58*seed);
        p.xz *= 1. + garland * .019 * sin(time*1.5 + phase);
        if (fall > 0.) {
          p.y = mod(position.y - time * fall * (.65 + .7*seed), 15.) - .9;
          p.x += (sin(time * (.39 + seed*.4) + phase)*.45 + .38*sin(time*.16+phase)) * sqrt(fall);
          p.z += cos(time*.31+phase)*.20;
          if (fall > .9) p.z += 1.05*sin(time*.57+phase);
        }
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(diameter * pixels * 21. / max(1., -mv.z), 1., 56.);
        float twinkle = .64 + .36 * sin(time*(.62 + 3.*seed) + phase);
        glow = opacity * mix(1., smoothstep(.15,.78,t), reveal) * twinkle;
        defocus = fall > .9 ? 1.-smoothstep(1.4,7.,-mv.z) : 0.;
        gl_PointSize = min(76.,gl_PointSize * (1. + defocus*.96));
        glow *= (1.-defocus*.55) * smoothstep(.3,2.,-mv.z);
        if (skyDim > .001) {
          vec2 screen = gl_Position.xy / max(.001, gl_Position.w);
          float upperSides = smoothstep(.16,.48,abs(screen.x)) * smoothstep(.04,.50,screen.y);
          glow *= 1. - skyDim * upperSides;
        }
        glow *= 1. + flash * t * (.3 + seed * 1.1);
        glow *= 1. + relight * (1.-t) * (.18+.6*garland);
        if (fall>0.) glow+=opacity*.65*(1.-smoothstep(.0,.1,abs(p.y)));
        if (fall==0.) glow+=opacity*relight*exp(-8.*abs(p.y-8.5+relight*8.));
        sparkle = step(.96,seed) * twinkle;
        hue = mix(tint, vec3(1., .74, .35), .21 * flash * t);
        if (garland > .5) {
          float trail = fract(time * .54 - position.y * .31);
          float comet = smoothstep(0., .038, trail) * exp(-11. * trail);
          float glint=pow(max(0.,cos(time*3.1-position.y*5.2)),32.)*step(.76,seed);
          gl_PointSize*=1.+1.62*glint;
          sparkle+=glint*1.55;
          glow *= .84 + comet * (3.3 + musicPulse * 2.3)+glint*1.3;
          sparkle += comet * .8;
          hue = mix(hue, vec3(1., .72, .27), min(1., comet * 1.8));
          gl_PointSize *= 1. + comet * .59;
        }
      }`,
    fragmentShader:`
      uniform float soft;
      varying vec3 hue;
      varying float glow, sparkle, defocus;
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
        light = mix(light, .32*exp(-2.*r*r)+.12*exp(-47.*(r-.52)*(r-.52)), defocus);
        crossLight *= 1.-defocus;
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
  const frost=colors('#c4eeff','#ebfaff','#99d7ff','#ffe9b4');
  const needleCount = compact ? 14700 : 21300;
  function treePoint(index, random, light) {
    const tier = index % 11;
    const height = light ? random() * .97 : (tier + .26 + random() * .61) / 11;
    const branch = Math.floor(index / 11) % 15;
    const tip = Math.pow(random(), .42);
    const angle = light ? random() * tau : branch * tau / 15 + tier * goldenAngle
      + (random()-.5)*(.045+.40*tip) + (tip-.3)*.12*Math.sin(branch*goldenAngle);
    const bough = .92 + .13*Math.sin(branch*goldenAngle + tier*.73);
    const radius = radiusAt(height) * (light ? 1.07 : (.13 + .87 * tip) * bough);
    const y = baseY + treeHeight * height - (light ? 0 : .55 * tip*tip * (1 - height) - .095*Math.sin(tip*3.14));
    const orbit = random() * tau;
    const extent = 2 + Math.sqrt(random()) * (compact ? 5.5 : 9);
    return {
      home:[Math.cos(angle)*radius,y,Math.sin(angle)*radius],
      away:[Math.cos(orbit)*extent,y*.75+.5+(random()-.46)*5,Math.sin(orbit)*extent*.88],
      tint:!light && tip>.88 && index%3===0 ? frost[index%4] : (light ? bulbs : foliage)[index % 6],
      size:light ? 3.8+random()*6 : 1.3+random()*2.85,
    };
  }
  const tree = field({count:needleCount,motion:.88,point:(index,random)=>treePoint(index,random,false)});
  const lights = field({count:compact?620:1020,motion:.57,point:(index,random)=>treePoint(index,random,true)});

  const dust = field({count:compact ? 4600 : 11300, opacity:.77, reveal:1, motion:1.34, panorama:1, point(index, random) {
    const height = random(), angle = index * goldenAngle;
    const homeRadius = radiusAt(height);
    const cloudRadius = Math.pow(random(),.54) * 16.5;
    const depth = (random()-.56) * 24;
    const arm = Math.sin(angle) * cloudRadius * .24;
    return {
      home:[Math.cos(angle)*homeRadius,baseY+height*treeHeight,Math.sin(angle)*homeRadius],
      away:[Math.cos(angle)*cloudRadius, -1.1+height*12.0+arm, depth],
      tint:starlight[index % starlight.length], size:1.15+Math.pow(random(),3)*5.4,
    };
  }});

  const haze = field({count:compact ? 274 : 590, opacity:.15, reveal:.95, soft:1, motion:.63, panorama:.6, point(index, random) {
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
    {count:compact?38:58, depth:10, range:4, size:13, fall:.94, opacity:.21, soft:1},
  ].map(layer => field({soft:.27,...layer,point(index,random) {
    const position = [(random()-.5)*36,random()*15,layer.depth+random()*layer.range];
    return {home:position,away:position,tint:starlight[index % 2],size:layer.size*(.55+random()*.9)};
  }}));

  const garland = field({count:compact?480:900,opacity:.9,motion:0,point(index,random){
    const height=random();
    const angle=height*tau*6.5;
    const radius=radiusAt(height)+.19;
    const position=[Math.cos(angle)*radius,baseY+treeHeight*height,Math.sin(angle)*radius];
    return {home:position,away:position,tint:starlight[index%starlight.length],size:2.0+random()*4.2};
  }});
  garland.material.uniforms.garland.value=1;
  return {tree, lights, dust, haze, snow, garland};
}
