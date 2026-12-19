import * as THREE from '/vendor/three/three.module.min.js';

const quadVertex = `
  varying vec2 screenUV;
  void main() {
    screenUV = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;

const auroraFragment = `
  uniform float time, aspect, dawn;
  uniform vec4 rhythm;
  varying vec2 screenUV;

  vec3 curtain(vec2 p, float phase, float height, vec3 tint) {
    float x = (p.x - .5) * clamp(aspect, .65, 1.7) + .5;
    float phaseTime = time * (.095 + phase * .019);
    float fold = .073*sin(x*5.7+phase+phaseTime)
               + .045*sin(x*10.3-phase-phaseTime*.84)
               + .028*sin(x*16.+phaseTime*.67)-.095*(x-.5);
    fold += (.016*rhythm.y+.024*rhythm.w)*sin(x*12.-time*.86+phase);
    float y = p.y - (.54 + fold - phase*.035);
    // Skew the fine filaments with the folds, with a slower countercurrent above the hem.
    float silk = x + y*(.095+.064*sin(phaseTime+x*6.)) + .009*sin(x*29.+phase+time*.32);
    float warp = 3.1*sin(silk*18.+phaseTime*1.4) + 1.8*cos(silk*35.-time*.31);
    float strands = .49+.25*sin(silk*104.+warp+time*.52+phase*15.)
                        +.17*sin(silk*193.-warp-time*.38+phase*11.)
                        +.09*cos(silk*418.+warp+time*.72);
    y += .007*sin(22.*silk+warp*.43+time*.29);
    float heightMotion = height * (.74+.26*sin(x*9.2-phase+time*.2)+.31*rhythm.x+.13*rhythm.w);
    float sheet = smoothstep(-.022,.015,y) * (1.-smoothstep(.02,heightMotion,y));
    float crest = exp(-abs(y-.012)*65.) * (.29+.17*rhythm.z+.25*rhythm.w);
    float drift = .63+.37*sin(x*16.5+phase+time*.40);
    vec3 edgeTint = mix(tint, vec3(.095,.64,.73), .26*rhythm.z);
    vec3 veil = mix(tint, tint.bgr*vec3(.38,.72,2.1), .29*smoothstep(.015,.20,y));
    return veil * sheet*(.24+.89*strands)*drift + edgeTint * crest * (.70+.52*strands);
  }

  void main() {
    if (screenUV.y < .38) discard;
    vec3 light = curtain(screenUV, -.83,.25,vec3(.11,.09,.52))
               + curtain(screenUV, .16,.32,vec3(.024,.24,.62))
               + curtain(screenUV, 1.06,.22,vec3(.025,.46,.49));
    light += curtain(screenUV,.55,.34,vec3(.29,.085,.43))*(.16+.14*sin(time*.31));
    light *= smoothstep(.39,.51,screenUV.y) * (1.-smoothstep(.77,.98,screenUV.y));
    light *= 1.0 + .34*rhythm.x + .48*rhythm.w;
    float opacity = max(light.r,max(light.g,light.b));
    gl_FragColor = vec4(light / max(.001,opacity), min(.73,opacity*.74)*dawn);
    #include <colorspace_fragment>
  }`;

const blurFragment = `
  uniform sampler2D source;
  uniform vec2 stepSize;
  varying vec2 screenUV;
  vec4 tap(float weight, float offset) {
    return texture2D(source, screenUV + stepSize * offset) * weight;
  }
  void main() {
    gl_FragColor = tap(.227027,0.) + tap(.316216,1.384615) + tap(.316216,-1.384615)
                                   + tap(.070270,3.230769) + tap(.070270,-3.230769);
  }`;

const bloomFragment = `
  uniform sampler2D source;
  uniform float strength;
  varying vec2 screenUV;
  void main() {
    vec3 glow = texture2D(source, screenUV).rgb;
    float luminance = max(glow.r,max(glow.g,glow.b));
    if (luminance < .001) discard;
    gl_FragColor = vec4(glow / luminance, min(.38,luminance * strength));
    #include <colorspace_fragment>
  }`;

// Only lights explicitly added to this layer are sampled for Bloom.
export const BLOOM_LAYER = 1;
export const FOCUS_LAYER = 2;

// Sample the moving world separately. The travelling cards are drawn at native
// device resolution after this pass so even the edge lettering stays sharp.
const depthFragment = `
  uniform sampler2D source;
  uniform vec2 radius;
  uniform float focus;
  varying vec2 screenUV;
  void main() {
    vec4 light = texture2D(source, screenUV) * .20;
    for (int i=0; i<8; i++) {
      float angle = float(i) * 2.39996;
      vec2 offset = radius * sqrt(float(i)+.5) * vec2(cos(angle), sin(angle));
      light += .10 * texture2D(source, screenUV + offset);
    }
    #ifdef DISPLAY_CAPTURE
    // The mobile framebuffer already contains premultiplied display colours.
    gl_FragColor = vec4(light.rgb * (1.-.17*focus),light.a);
    #else
    // Transparent additive stars must stay premultiplied after display conversion.
    gl_FragColor = vec4(light.rgb / max(.001,light.a),light.a);
    #include <colorspace_fragment>
    gl_FragColor.rgb *= light.a * (1.-.17*focus);
    #endif
  }`;

export function createOptics(renderer, fireworks, meteors, mobile) {
  const screenCamera = new THREE.Camera();
  const geometry = new THREE.PlaneGeometry(2,2);
  function pass(fragmentShader, uniforms, transparent = false) {
    const material = new THREE.ShaderMaterial({
      vertexShader:quadVertex, fragmentShader, uniforms, transparent,
      depthWrite:false, depthTest:false,
    });
    const mesh = new THREE.Mesh(geometry,material);
    mesh.frustumCulled = false;
    return new THREE.Scene().add(mesh);
  }

  const emit = new THREE.WebGLRenderTarget(1,1);
  const blur = new THREE.WebGLRenderTarget(1,1,{depthBuffer:false});
  const glow = new THREE.WebGLRenderTarget(1,1,{depthBuffer:false});
  const skyUniforms = {dawn:{value:1},time:{value:0}, aspect:{value:1}, rhythm:{value:new THREE.Vector4()}};
  const blurUniforms = {source:{value:emit.texture}, stepSize:{value:new THREE.Vector2()}};
  const glowUniforms = {source:{value:glow.texture}, strength:{value:0.82}};
  const skyPass = pass(auroraFragment,skyUniforms,true);
  skyPass.add(fireworks, meteors);
  const blurPass = pass(blurFragment,blurUniforms);
  const glowPass = pass(bloomFragment,glowUniforms,true);
  const background = mobile ? null : new THREE.WebGLRenderTarget(1,1);
  let capture;
  const depth = {source:{value:background?.texture}, radius:{value:new THREE.Vector2()}, focus:{value:0}};
  const depthPass = pass(depthFragment,depth);
  if (mobile) depthPass.children[0].material.defines.DISPLAY_CAPTURE = 1;
  let cssWidth=1, cssHeight=1;
  renderer.autoClear = false;

  return {
    aurora:skyUniforms.dawn,
    resize(width, height, compact) {
      skyUniforms.aspect.value = width / Math.max(1,height);
      const longest = Math.max(1,width,height);
      cssWidth = Math.max(1,width);
      cssHeight = Math.max(1,height);
      const plane = Math.min(1, (compact ? 920 : 1650) / longest);
      background?.setSize(Math.max(1,Math.round(width*plane)),Math.max(1,Math.round(height*plane)));
      if (mobile && capture) {
        capture.dispose();
        capture = depth.source.value = null;
      }
      const scale = Math.min(compact ? .25 : .44, (compact ? 245 : 475) / longest);
      const w = Math.max(1,Math.round(width*scale)), h = Math.max(1,Math.round(height*scale));
      for (const target of [emit,blur,glow]) target.setSize(w,h);
    },
    render(scene, camera, time, rhythm, focus) {
      const mainLayers = camera.layers.mask;
      camera.layers.set(BLOOM_LAYER);
      renderer.setRenderTarget(emit);
      renderer.clear();
      renderer.render(scene,camera);
      camera.layers.mask = mainLayers;

      blurUniforms.source.value = emit.texture;
      blurUniforms.stepSize.value.set(1.28/emit.width,0);
      renderer.setRenderTarget(blur);
      renderer.render(blurPass,screenCamera);
      blurUniforms.source.value = blur.texture;
      blurUniforms.stepSize.value.set(0,1.28/emit.height);
      renderer.setRenderTarget(glow);
      renderer.render(blurPass,screenCamera);

      renderer.setRenderTarget(focus > 0 ? background : null);
      renderer.clear();
      skyUniforms.time.value = time;
      skyUniforms.rhythm.value.set(rhythm.bass, rhythm.mids, rhythm.treble, rhythm.pulse);
      renderer.render(skyPass,screenCamera);
      renderer.render(glowPass,screenCamera);
      renderer.render(scene,camera);
      if (focus > 0) {
        if (mobile) {
          if (!capture) {
            capture = new THREE.FramebufferTexture(renderer.domElement.width,renderer.domElement.height);
            capture.minFilter = capture.magFilter = THREE.LinearFilter;
            depth.source.value = capture;
          }
          renderer.copyFramebufferToTexture(capture);
        }
        renderer.setRenderTarget(null);
        renderer.clear();
        depth.focus.value = focus;
        depth.radius.value.set(focus * 1.18/cssWidth,focus * 1.18/cssHeight);
        renderer.render(depthPass,screenCamera);
      }
      // Flying portraits still use their own layer when the background is sharp.
      if (focus > 0 || (mobile && scene.children.some(child=>child.layers.isEnabled(FOCUS_LAYER)))) {
        if (!focus) renderer.clearDepth();
        camera.layers.set(FOCUS_LAYER);
        renderer.render(scene,camera);
        camera.layers.mask = mainLayers;
      }
    },
  };
}
