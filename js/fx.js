// Light beams, particles, rain and skid marks.
import * as THREE from 'three';

// Volumetric light cone: a soft additive beam that fades along its length and at its silhouette.
// Geometry is a unit cone with the apex at the origin pointing down -Y.
export function coneMaterial(color, intensity, fall) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color }, uInt: { value: intensity }, uFall: { value: fall }, uFog: { value: 0.0042 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying float vT; varying vec3 vN; varying vec3 vV;
      void main(){ mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
        m = m * instanceMatrix;
        #endif
        vec4 wp = m * vec4(position, 1.0); vT = -position.y;
        vN = mat3(m) * vec3(position.x, 0.35, position.z); vV = cameraPosition - wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uInt, uFall, uFog; varying float vT; varying vec3 vN; varying vec3 vV;
      void main(){ float d = length(vV);
        float e = abs(dot(normalize(vN), vV / max(d, 0.001))); e = e * e;
        float a = e * pow(clamp(1.0 - vT, 0.0, 1.0), uFall) * smoothstep(0.0, 0.05, vT) * uInt;
        a *= smoothstep(1.5, 8.0, d) * exp(-uFog * uFog * d * d);
        gl_FragColor = vec4(uColor * a, 1.0); }`,
  });
}
// Glossy materials under strong lights can overflow the HDR buffer, which bloom then smears. Cap them.
export function capHDR(mat) {
  mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = min(gl_FragColor.rgb, vec3(24.0));'); };
  return mat;
}
export const coneGeo = () => new THREE.ConeGeometry(1, 1, 20, 1, true).translate(0, -0.5, 0);

const ST = 16;
export class Particles {
  constructor(max, additive, tex) {
    this.max = max; this.n = 0; this.d = new Float32Array(max * ST);
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: tex }, uScale: { value: 600 } },
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute vec4 aCol; attribute float aSize; uniform float uScale; varying vec4 vCol;
        void main(){ vCol = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(aSize * uScale / max(0.1, -mv.z), 380.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uTex; varying vec4 vCol;
        void main(){ float a = texture2D(uTex, gl_PointCoord).a; gl_FragColor = vec4(vCol.rgb, vCol.a * a); }`,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.layers.set(1); this.points.renderOrder = additive ? 6 : 5;
    g.setDrawRange(0, 0);
  }
  emit(x, y, z, vx, vy, vz, life, size, grow, r, g, b, a, grav, drag) {
    if (this.n >= this.max) return;
    const d = this.d, o = this.n++ * ST;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = life; d[o + 7] = life;
    d[o + 8] = size; d[o + 9] = grow; d[o + 10] = r; d[o + 11] = g; d[o + 12] = b; d[o + 13] = a; d[o + 14] = grav; d[o + 15] = drag;
  }
  update(dt) {
    const d = this.d, P = this.geo.attributes.position.array, C = this.geo.attributes.aCol.array, S = this.geo.attributes.aSize.array;
    for (let i = 0; i < this.n;) {
      const o = i * ST; d[o + 6] -= dt;
      if (d[o + 6] <= 0) { this.n--; d.copyWithin(o, this.n * ST, this.n * ST + ST); continue; }
      const k = Math.max(0, 1 - d[o + 15] * dt);
      d[o + 4] -= d[o + 14] * dt; d[o + 3] *= k; d[o + 4] *= k; d[o + 5] *= k;
      d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt;
      if (d[o + 14] > 0 && d[o + 1] < 0.04 && d[o + 4] < 0) { d[o + 1] = 0.04; d[o + 4] *= -0.45; d[o + 3] *= 0.7; d[o + 5] *= 0.7; }
      d[o + 8] += d[o + 9] * dt;
      const f = d[o + 6] / d[o + 7];
      P[i * 3] = d[o]; P[i * 3 + 1] = d[o + 1]; P[i * 3 + 2] = d[o + 2];
      C[i * 4] = d[o + 10]; C[i * 4 + 1] = d[o + 11]; C[i * 4 + 2] = d[o + 12]; C[i * 4 + 3] = d[o + 13] * Math.min(1, f * 2.2) * Math.min(1, (1 - f) * 12);
      S[i] = d[o + 8];
      i++;
    }
    const a = this.geo.attributes; a.position.needsUpdate = a.aCol.needsUpdate = a.aSize.needsUpdate = true;
    this.geo.setDrawRange(0, this.n);
  }
  clear() { this.n = 0; this.geo.setDrawRange(0, 0); }
}

// Rain: short streaks in a box that wraps around the camera, animated entirely in the vertex shader.
export class Rain {
  constructor(count) {
    const p = new Float32Array(count * 6), e = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const x = Math.random() * 46, y = Math.random() * 26, z = Math.random() * 46;
      p.set([x, y, z, x, y, z], i * 6); e[i * 2] = 0; e[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(e, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uStreak: { value: new THREE.Vector3(0, 0.9, 0) } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aEnd; uniform float uTime; uniform vec3 uCam, uStreak; varying float vA;
        void main(){ const vec3 B = vec3(46.0, 26.0, 46.0); vec3 p = position;
          p.y -= uTime * (22.0 + 8.0 * fract(position.x * 7.31)); p.x += uTime * 3.0;
          p = mod(p - uCam, B) - B * 0.5 + uCam; p += aEnd * uStreak;
          vec4 mv = viewMatrix * vec4(p, 1.0); vA = (1.0 - aEnd * 0.8) * smoothstep(23.0, 12.0, -mv.z) * smoothstep(0.5, 3.0, -mv.z);
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(vec3(0.55, 0.68, 0.9) * 0.22 * vA, 1.0); }`,
    });
    this.mesh = new THREE.LineSegments(g, this.mat); this.mesh.frustumCulled = false; this.mesh.layers.set(1); this.mesh.renderOrder = 7;
    this.count = count;
  }
  setCount(n) { this.mesh.geometry.setDrawRange(0, Math.min(n, this.count) * 2); this.mesh.visible = n > 0; }
  update(time, cam, vel) { const u = this.mat.uniforms; u.uTime.value = time; u.uCam.value.copy(cam); u.uStreak.value.set(-vel.x * 0.016 - 0.06, 0.5, -vel.z * 0.016); }
}

// Skid marks: a ring buffer of dark quads laid on the road.
export class Skids {
  constructor(max) {
    this.max = max; this.k = 0;
    const g = this.geo = new THREE.BufferGeometry(), idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 12), 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < max; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.layers.set(1); this.mesh.renderOrder = 1;
    this.last = new Map();
  }
  // key identifies one wheel; pass on=false to break the trail.
  mark(key, on, x, y, z, sx, sz) {
    const prev = this.last.get(key);
    if (!on) { if (prev) this.last.delete(key); return; }
    const w = 0.13, cur = [x + sx * w, y, z + sz * w, x - sx * w, y, z - sz * w];
    if (prev) {
      if (Math.hypot(x - prev[6], z - prev[7]) < 0.35) return;
      const a = this.geo.attributes.position.array, o = (this.k++ % this.max) * 12;
      a[o] = prev[0]; a[o + 1] = prev[1]; a[o + 2] = prev[2]; a[o + 3] = prev[3]; a[o + 4] = prev[4]; a[o + 5] = prev[5];
      a[o + 6] = cur[0]; a[o + 7] = cur[1]; a[o + 8] = cur[2]; a[o + 9] = cur[3]; a[o + 10] = cur[4]; a[o + 11] = cur[5];
      this.geo.attributes.position.needsUpdate = true;
    }
    cur.push(x, z); this.last.set(key, cur);
  }
  clear() { this.geo.attributes.position.array.fill(0); this.geo.attributes.position.needsUpdate = true; this.last.clear(); this.k = 0; }
}
