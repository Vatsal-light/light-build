// Render pipeline: planar reflection for the wet road, HDR scene, bloom, then one final pass
// that does camera motion blur from the depth buffer, tone mapping, vignette and film grain.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export class Post {
  constructor(renderer, U) {
    this.r = renderer; this.U = U;
    this.vp = new THREE.Matrix4(); this.prev = new THREE.Matrix4(); this.first = true;
    this.reflCam = new THREE.PerspectiveCamera(); this.reflCam.layers.set(0);
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: null }, tDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uPrev: { value: new THREE.Matrix4() },
        uBlur: { value: 0 }, uFocus: { value: new THREE.Vector2(0.5, 0.4) }, uAspect: { value: 1 }, uTime: { value: 0 }, uFlash: { value: 0 }, uExposure: { value: 1.15 },
      },
      depthTest: false, depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D tColor, tDepth; uniform mat4 uInv, uPrev; uniform float uBlur, uAspect, uTime, uFlash, uExposure; uniform vec2 uFocus; varying vec2 vUv;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
        void main(){
          vec2 vel = vec2(0.0);
          if (uBlur > 0.0) {
            float d = texture2D(tDepth, vUv).x;
            vec4 ndc = vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
            vec4 wp = uInv * ndc; wp /= wp.w;
            vec4 pp = uPrev * vec4(wp.xyz, 1.0);
            if (pp.w > 0.0) vel = (ndc.xy - pp.xy / pp.w) * 0.5 * uBlur;
            vec2 q = vUv - uFocus; q.x *= uAspect;
            vel *= smoothstep(0.09, 0.34, length(q));
            float l = length(vel); if (l > 0.035) vel *= 0.035 / l;
          }
          float j = hash(gl_FragCoord.xy + uTime);
          vec3 col = vec3(0.0);
          for (int i = 0; i < 9; i++) col += texture2D(tColor, vUv + vel * ((float(i) + j) / 9.0 - 0.5)).rgb;
          col /= 9.0;
          vec2 c = vUv - 0.5; float r2 = dot(c, c);
          col.r = mix(col.r, texture2D(tColor, vUv + c * 0.003).r, 0.6);
          col.b = mix(col.b, texture2D(tColor, vUv - c * 0.003).b, 0.6);
          col = aces(col * uExposure);
          col *= 1.0 - r2 * 0.75;
          col = mix(col, vec3(0.9, 0.05, 0.03), uFlash * smoothstep(0.05, 0.5, r2));
          col = pow(col, vec3(1.0 / 2.2)) + (j - 0.5) * 0.018;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.fsq = new FullScreenQuad(this.mat);
  }
  build(w, h, q) {
    if (this.rt) { this.rt.dispose(); this.bloom.dispose(); if (this.refl) this.refl.dispose(); }
    this.w = w; this.h = h; this.q = q;
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: q.msaa, depthTexture: new THREE.DepthTexture(w, h) });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.6, 0.55, 1.0);
    this.refl = q.reflect ? new THREE.WebGLRenderTarget(w >> 1, h >> 1, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }) : null;
    this.U.tReflect.value = this.refl ? this.refl.texture : this.black;
    this.U.uWet.value = this.refl ? 1 : 0;
    this.U.uRes.value.set(w, h);
    this.mat.uniforms.uAspect.value = w / h;
    this.first = true;
  }
  render(scene, camera, lookAt, dt, time, flash, focus) {
    const r = this.r, u = this.mat.uniforms;
    r.shadowMap.needsUpdate = true;
    if (this.refl) {
      const c = this.reflCam;
      c.fov = camera.fov; c.aspect = camera.aspect; c.near = camera.near; c.far = camera.far; c.updateProjectionMatrix();
      c.position.set(camera.position.x, -camera.position.y, camera.position.z); c.up.set(0, 1, 0); c.lookAt(lookAt.x, -lookAt.y, lookAt.z);
      r.setRenderTarget(this.refl); r.clear(); r.render(scene, c);
    }
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, camera);
    this.bloom.render(r, null, this.rt, dt, false);
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (this.first) { this.prev.copy(this.vp); this.first = false; }
    u.tColor.value = this.rt.texture; u.tDepth.value = this.rt.depthTexture;
    u.uInv.value.copy(this.vp).invert(); u.uPrev.value.copy(this.prev);
    u.uBlur.value = this.q.blur ? Math.min(1.4, 0.75 * (1 / 60) / Math.max(dt, 1 / 240)) : 0;
    u.uTime.value = time % 100; u.uFlash.value = flash; u.uFocus.value.copy(focus);
    r.setRenderTarget(null); this.fsq.render(r);
    this.prev.copy(this.vp);
  }
}
