import * as THREE from 'three';

/**
 * Water thrown up by the tyres on a wet road: a rooster tail of droplets behind each wheel and a
 * lingering mist, simulated on the CPU (ballistic, with drag) and drawn as soft round points.
 */
export class Spray {
  readonly points: THREE.Points;
  private pos: Float32Array; private vel: Float32Array; private life: Float32Array; private age: Float32Array; private size: Float32Array;
  private next = 0; private acc = 0;
  constructor(private max: number) {
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.age = new Float32Array(max).fill(1); this.size = new Float32Array(max);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aAge', new THREE.BufferAttribute(this.age, 1).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true, uniforms: { ...THREE.UniformsLib.fog, uScale: { value: 600 }, uCol: { value: new THREE.Color('#c9d3da') } },
      vertexShader: /* glsl */ `attribute float aAge,aSize;varying float vA,aS;
        #include <fog_pars_vertex>
        uniform float uScale;void main(){vA=aAge;aS=aSize;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;gl_PointSize=aAge>=1.?0.:aSize*(1.+aAge*2.2)*uScale/max(-mvPosition.z,.5);
        #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `varying float vA,aS;uniform vec3 uCol;
        #include <fog_pars_fragment>
        void main(){vec2 p=gl_PointCoord-.5;float r=dot(p,p)*4.;if(r>1.)discard;gl_FragColor=vec4(uCol,(1.-r)*(1.-vA)*(1.-vA)*(aS>.3?.14:.5));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
        }`,
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 5;
  }
  /** wheels: world-space tyre contact points; fwd: bus forward unit vector; v: speed (m/s); wet 0..1. */
  update(dt: number, wheels: THREE.Vector3[], fwd: THREE.Vector3, v: number, wet: number, groundY: number, light: number): void {
    const rate = wet > 0.12 ? Math.min(1, (v - 1.5) / 14) * wet * this.max * 0.9 : 0;
    (this.points.material as THREE.ShaderMaterial).uniforms.uCol!.value.setRGB(0.62, 0.68, 0.73).multiplyScalar(0.35 + light * 0.75);
    this.acc += rate > 0 ? rate * dt : 0;
    const side = new THREE.Vector3(-fwd.z, 0, fwd.x);
    while (this.acc >= 1 && wheels.length) {
      this.acc -= 1; const i = this.next, w = wheels[(Math.random() * wheels.length) | 0]!, mist = Math.random() < 0.18, sgn = Math.sign(side.dot(w.clone().sub(wheels[0]!))) || (Math.random() < 0.5 ? -1 : 1);
      this.next = (this.next + 1) % this.max;
      const back = -(0.25 + Math.random() * 0.35) * v, up = mist ? 0.6 + Math.random() * 1.2 : 1.4 + Math.random() * 2.6 * Math.min(1, v / 14), out = (0.3 + Math.random() * 1.4) * sgn;
      // Carried along at a fraction of the bus speed, thrown back and up off the tread.
      const vx = fwd.x * (v + back) + side.x * out, vz = fwd.z * (v + back) + side.z * out;
      this.pos.set([w.x - fwd.x * 0.55 + (Math.random() - 0.5) * 0.3, w.y + 0.05, w.z - fwd.z * 0.55 + (Math.random() - 0.5) * 0.3], i * 3);
      this.vel.set([vx, up, vz], i * 3); this.age[i] = 0; this.life[i] = mist ? 1.1 + Math.random() * 0.9 : 0.45 + Math.random() * 0.45; this.size[i] = mist ? 0.35 + Math.random() * 0.35 : 0.05 + Math.random() * 0.07;
    }
    let live = 0;
    for (let i = 0; i < this.max; i++) {
      if (this.age[i]! >= 1) continue; live++;
      const k = i * 3, drag = Math.exp(-dt * (this.size[i]! > 0.3 ? 2.6 : 0.9));
      this.vel[k] = this.vel[k]! * drag; this.vel[k + 2] = this.vel[k + 2]! * drag; this.vel[k + 1] = this.vel[k + 1]! - (this.size[i]! > 0.3 ? 1.2 : 9.8) * dt;
      this.pos[k] = this.pos[k]! + this.vel[k]! * dt; this.pos[k + 1] = Math.max(groundY, this.pos[k + 1]! + this.vel[k + 1]! * dt); this.pos[k + 2] = this.pos[k + 2]! + this.vel[k + 2]! * dt;
      this.age[i] = Math.min(1, this.age[i]! + dt / this.life[i]!); if (this.pos[k + 1]! <= groundY && this.vel[k + 1]! < 0 && this.size[i]! < 0.3) this.age[i] = 1;
    }
    this.points.visible = live > 0;
    const g = this.points.geometry; g.attributes.position!.needsUpdate = true; g.attributes.aAge!.needsUpdate = true; g.attributes.aSize!.needsUpdate = true;
  }
  /** Removes all droplets at once (world swap). */
  clear(): void { this.age.fill(1); this.points.visible = false; }
  dispose(): void { this.points.geometry.dispose(); (this.points.material as THREE.Material).dispose(); this.points.removeFromParent(); }
}
