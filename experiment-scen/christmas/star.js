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
  model.position.y = 8.68;
  model.rotation.set(-.055, -.29, -.045);

  return {
    model,
    draw(time, settled, flash, relight, turn, musicPulse) {
      model.rotation.y = -.29 + turn;
      const beat = THREE.MathUtils.smoothstep(musicPulse, .07, .37);
      halo.scale.setScalar(1.62 + .26 * settled + flash * .72 + relight * .68 + beat * 1.06);
      halo.material.opacity = Math.min(.83, .16 + .15 * settled + .027 * Math.sin(time * 1.5) + relight * .21 + beat * .37);
      material.emissiveIntensity = .065 + settled * .09 + flash * .27 + relight * .26 + beat * .67;
      rim.material.opacity = Math.min(1, .29 + .30 * settled + relight * .26 + beat * .35);
    },
  };
}
