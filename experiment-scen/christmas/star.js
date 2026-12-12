import * as THREE from '/vendor/three/three.module.min.js';
import {BLOOM_LAYER} from './optics.js';

export function createStar(texture) {
  const positions = [], colors = [], edges = [];
  const gold = [0xffd47a, 0xb97126, 0xffdf90, 0xd69b45].map(hex => new THREE.Color(hex));
  const pale = new THREE.Color(0xffe6a9);
  const bronze = new THREE.Color(0xbc792d);

  function face(a, b, c, color) {
    positions.push(...a, ...b, ...c);
    for (let vertex = 0; vertex < 3; vertex++) colors.push(color.r, color.g, color.b);
  }

  for (const sign of [1, -1]) {
    const belt = [], bevel = [];
    for (let index = 0; index < 10; index++) {
      const angle = Math.PI / 2 + index * Math.PI / 5;
      const radius = index % 2 === 0 ? .665 : .280;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      belt.push([x, y, sign * .046]);
      bevel.push([x * .82, y * .82, sign * (index % 2 === 0 ? .12 : .158)]);
    }
    const peak = [0, 0, sign * .345];
    function facet(a, b, c, color) {
      if (sign > 0) face(a, b, c, color);
      else face(a, c, b, color);
    }
    for (let index = 0; index < 10; index++) {
      const next = (index + 1) % 10;
      const edge = belt[index], nextEdge = belt[next];
      const inner = bevel[index], nextInner = bevel[next];
      facet(peak, inner, nextInner, gold[index % gold.length]);
      facet(edge, nextEdge, nextInner, pale);
      facet(edge, nextInner, inner, pale);
      edges.push(...edge, ...nextEdge);
      if (sign > 0) {
        const back = [edge[0], edge[1], -.046];
        const nextBack = [nextEdge[0], nextEdge[1], -.046];
        face(edge, back, nextBack, bronze);
        face(edge, nextBack, nextEdge, bronze);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .31, metalness: .32, emissive: 0xff8d37, emissiveIntensity: .16,
  });
  const star = new THREE.Mesh(geometry, material);

  const outline = new THREE.BufferGeometry();
  outline.setAttribute('position', new THREE.Float32BufferAttribute(edges, 3));
  const rim = new THREE.LineSegments(outline, new THREE.LineBasicMaterial({
    color: 0xffd99a, transparent: true, opacity: .62, depthWrite: false,
  }));
  rim.layers.enable(BLOOM_LAYER);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, color: 0xffb966, transparent: true, depthTest: false,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  const model = new THREE.Group().add(star, rim, halo);
  const wave = new THREE.Sprite(new THREE.SpriteMaterial({
    map:texture, color:0xffdc8d, transparent:true, depthTest:false, depthWrite:false,
    blending:THREE.AdditiveBlending,
  }));
  model.add(wave);
  const flare = new THREE.Sprite(wave.material.clone());
  flare.material.color.set(0xffefc5);
  model.add(flare);
  model.position.y = 8.68;
  model.rotation.order = 'YXZ';
  let phase = 0, facing = 0, rest = 0, wasTurning = false;

  return {
    model,
    draw(time, settled, flash, relight, yaw, musicPulse, delta, turning, relightAge) {
      // Spend most of each revolution showing the facets, quickly crossing the narrow edge.
      // Cancel parent yaw so that pausing or orbiting the tree never strands the star edge-on.
      const spinning = turning && (settled < .98 || relightAge > 2.7);
      if (spinning) {
        if (!wasTurning) phase = rest;
        phase += delta * .37;
        facing = THREE.MathUtils.damp(facing, phase - .36 * Math.sin(2*phase), 15, delta);
      } else {
        if (wasTurning) rest = Math.round(facing / Math.PI) * Math.PI;
        facing = THREE.MathUtils.damp(facing, rest, 8.2, delta);
      }
      wasTurning = spinning;
      model.rotation.set(-.055, facing - yaw, -.045);
      const bloom = THREE.MathUtils.clamp((relightAge - .12) / 1.12, 0, 1);
      wave.visible = bloom > 0 && bloom < 1;
      wave.scale.setScalar(1.7 + 4.1 * (1 - (1-bloom)**2));
      wave.material.opacity = .31 * Math.sin(Math.PI * bloom) * (1-bloom);
      const gleam = THREE.MathUtils.clamp((relightAge - .60)/1.4,0,1);
      flare.visible = gleam > 0 && gleam < 1;
      flare.scale.set(3.1 + 3.9 * gleam,.15 + .10 * gleam,1);
      flare.material.opacity = .40 * Math.sin(Math.PI * gleam)**2;
      const beat = THREE.MathUtils.smoothstep(musicPulse, .07, .37);
      halo.scale.setScalar(1.62 + .26 * settled + flash * .72 + relight * .68 + beat * 1.06);
      halo.material.opacity = Math.min(.83, .16 + .15 * settled + .027 * Math.sin(time * 1.5) + relight * .21 + beat * .37);
      material.emissiveIntensity = .065 + settled * .09 + flash * .27 + relight * .26 + beat * .67;
      rim.material.opacity = Math.min(1, .29 + .30 * settled + relight * .26 + beat * .35);
    },
  };
}
