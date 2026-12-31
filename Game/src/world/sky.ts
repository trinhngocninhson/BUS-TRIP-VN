import * as THREE from 'three';
import type { Weather } from '../../../Shared/contracts/index.ts';
import { clamp, lerp, smooth } from './noise.ts';
import { wind } from './materials.ts';

/** Analytic sky dome with two moving cloud layers, sun, moon and stars; drives sun light, fog and image-based lighting. */
export class Sky {
  readonly group = new THREE.Group();
  readonly sun = new THREE.DirectionalLight('#fff', 3);
  readonly hemi = new THREE.HemisphereLight('#cfe3ff', '#5b5a3f', 0.6);
  readonly fog = new THREE.FogExp2('#bcd', 0.0012);
  private dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private rain: THREE.LineSegments;
  private env: THREE.WebGLRenderTarget | null = null;
  private key = ''; private cloud = 0.4; private wet = 0; private haze = 1;
  night = 0; indoor = 0;
  /** Direction to the sun (even below the horizon), its colour, and how strongly it should cast light shafts. */
  readonly sunDir = new THREE.Vector3(0, 1, 0); readonly sunCol = new THREE.Color(); rays = 0; dusk = 0;
  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, shadowSize: number) {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      uniforms: { uSun: { value: new THREE.Vector3(0, 1, 0) }, uTime: wind.uTime, uCloud: { value: 0.4 }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uNight: { value: 0 }, uDisc: { value: 1 }, uDusk: { value: 0 } },
      vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: /* glsl */ `varying vec3 vD;uniform vec3 uSun,uZen,uHor,uSunC;uniform float uTime,uCloud,uNight,uDisc,uDusk;
      float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
      void main(){vec3 d=normalize(vD);float y=max(d.y,0.);float mu=max(dot(d,uSun),0.);
        vec3 c=mix(uHor,uZen,pow(y,.48));c+=uSunC*(pow(mu,6.)*.12+pow(mu,48.)*.22)*(1.-uCloud*.6);
        c+=uSunC*smoothstep(.99955,.9998,mu)*18.*uDisc*(1.-uNight);
        {float hz=pow(1.-y,5.),az=max(dot(normalize(d.xz+1e-4),normalize(uSun.xz+1e-4)),0.);
         c+=uSunC*uDusk*(1.-uCloud*.5)*(pow(mu,3.)*.55+pow(mu,28.)*1.6+hz*(.35+1.2*pow(az,4.)));
         c+=vec3(.42,.27,.36)*uDusk*(1.-uCloud*.6)*smoothstep(.0,.06,d.y)*smoothstep(.3,.08,d.y)*pow(max(-dot(normalize(d.xz+1e-4),normalize(uSun.xz+1e-4)),0.),2.);}
        if(uNight>.02){vec2 g=d.xz/(d.y+.4)*130.;float s=step(.9965,h(floor(g)))*smoothstep(.5,.1,length(fract(g)-.5));c+=s*uNight*y*.9;float m=dot(d,normalize(vec3(-.4,.55,-.7)));c+=vec3(.8,.85,1.)*smoothstep(.9996,.9998,m)*uNight*1.6;}
        if(d.y>.01){vec2 p=d.xz/(d.y+.09);vec2 w=vec2(uTime*.006,uTime*.0025);
          float lo=mix(.72,.18,uCloud);float a=fb(p*.9+w*1.4),cv=smoothstep(lo,lo+.32,a);float a2=fb((p+uSun.xz*.22)*.9+w*1.4);
          float lit=clamp(1.-(a2-lo)*1.5,.25,1.);vec3 cc=mix(uHor*.62,uHor*.55+uSunC*.75,lit);cc=mix(cc,uHor*.72,smoothstep(.6,1.,uCloud)*.7);cc+=uSunC*pow(mu,12.)*.3*(1.-cv);cc+=uSunC*uDusk*(.35+pow(mu,4.)*1.4)*(1.-lit*.5);
          float hi=smoothstep(.45,.95,fb(p*vec2(.35,1.1)+w*.5+9.))*.35;float fade=smoothstep(.01,.16,d.y);
          c=mix(c,uHor+uSunC*.25,hi*fade*(1.-uCloud*.7));c=mix(c,cc,cv*fade);}
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
    this.dome.frustumCulled = false; this.dome.renderOrder = -1000;
    const s = this.sun; s.castShadow = shadowSize > 0; s.shadow.mapSize.setScalar(shadowSize || 512); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.05; s.shadow.camera.near = 1; s.shadow.camera.far = 420;
    const N = 5000, p = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) { const x = Math.random() * 40 - 20, y = Math.random() * 20, z = Math.random() * 40 - 20; p.set([x, y, z, x, y + 0.5, z], i * 6); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: wind.uTime, uOff: { value: new THREE.Vector3() }, uWind: wind.uWind },
      vertexShader: 'uniform float uTime,uWind;uniform vec3 uOff;void main(){vec3 p=position;p.x-=uOff.x;p.z-=uOff.z;p.x=mod(p.x+20.,40.)-20.;p.z=mod(p.z+20.,40.)-20.;float top=mod(position.y-uTime*16.,20.);p.y=top-8.;p.x+=p.y*uWind*.15;gl_Position=projectionMatrix*viewMatrix*vec4(p+uOff,1.);}',
      fragmentShader: 'void main(){gl_FragColor=vec4(.75,.8,.86,.28);}' }));
    this.rain.frustumCulled = false; this.rain.visible = false;
    this.group.add(this.dome, this.sun, this.sun.target, this.hemi, this.rain);
    scene.add(this.group); scene.fog = this.fog;
  }
  setShadowRange(r: number): void { const c = this.sun.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); const texel = (2 * r) / this.sun.shadow.mapSize.x; this.sun.shadow.normalBias = 0.03 + texel * 1.5; this.sun.shadow.bias = -0.0002 - texel * 0.002; }
  update(dt: number, cam: THREE.Vector3, weather: Weather, hour: number, windV: number, sheltered: boolean, hazeMul = 1): void {
    wind.uTime.value += dt; wind.uWind.value = lerp(wind.uWind.value, weather === 'rain' ? Math.max(0.7, windV) : windV, Math.min(1, dt));
    const k = this.key ? 1 - Math.exp(-dt * 0.35) : 1;
    this.cloud = lerp(this.cloud, { clear: 0.28, cloudy: 0.78, rain: 1, fog: 0.8 }[weather], k);
    this.wet = lerp(this.wet, weather === 'rain' ? 1 : 0, k); this.haze = lerp(this.haze, { clear: 1, cloudy: 1.4, rain: 2.6, fog: 9 }[weather] * hazeMul, k);
    const a = ((hour - 6) / 12) * Math.PI, el = Math.sin(a), dir = new THREE.Vector3(Math.cos(a) * 0.85, Math.max(el, -0.3), 0.42).normalize();
    this.night = 1 - smooth(-0.12, 0.12, el); const dusk = smooth(0.45, 0.02, Math.abs(el)) * (1 - this.night * 0.7), day = 1 - this.night;
    const u = this.dome.material.uniforms, grey = smooth(0.4, 1, this.cloud);
    const zen = new THREE.Color('#2c5f9e').lerp(new THREE.Color('#6f7f8e'), grey * 0.85).lerp(new THREE.Color('#4a5580'), dusk * 0.5).lerp(new THREE.Color('#050914'), this.night);
    const hor = new THREE.Color('#b9cfdd').lerp(new THREE.Color('#a9b3b8'), grey).lerp(new THREE.Color('#e6a878'), dusk * (1 - grey * 0.6)).lerp(new THREE.Color('#0d1524'), this.night);
    const sc = new THREE.Color('#fff1da').lerp(new THREE.Color('#ff9a50'), dusk).lerp(new THREE.Color('#7f98c8'), this.night);
    (u.uZen!.value as THREE.Color).copy(zen); (u.uHor!.value as THREE.Color).copy(hor); (u.uSunC!.value as THREE.Color).copy(sc).multiplyScalar(day * (1 - grey * 0.7) + 0.05);
    (u.uSun!.value as THREE.Vector3).copy(dir); u.uCloud!.value = this.cloud; u.uNight!.value = this.night * (1 - grey); u.uDisc!.value = 1 - smooth(0.55, 0.8, this.cloud); u.uDusk!.value = dusk * (1 - grey * 0.8);
    this.sunDir.copy(dir); this.sunCol.copy(sc); this.dusk = dusk; this.rays = (1 - this.night) * (1 - smooth(0.35, 0.85, this.cloud)) * (1 - this.indoor) * (0.55 + dusk * 0.9) * smooth(-0.04, 0.05, el);
    const ld = this.night > 0.6 ? new THREE.Vector3(-0.4, 0.55, -0.7).normalize() : dir.clone().setY(Math.max(dir.y, 0.12)).normalize();
    // Snap the shadow frustum to texels so shadows do not shimmer while the bus moves.
    const cam2 = this.sun.shadow.camera, texel = (cam2.right - cam2.left) / this.sun.shadow.mapSize.x, snap = new THREE.Vector3(Math.round(cam.x / texel) * texel, cam.y, Math.round(cam.z / texel) * texel);
    this.sun.target.position.copy(snap); this.sun.position.copy(snap).addScaledVector(ld, 200); this.sun.color.copy(sc);
    this.sun.intensity = (lerp(3.6, 0.25, this.night) * (1 - grey * 0.78) * (1 - dusk * 0.35)) * (1 - this.indoor);
    this.hemi.color.copy(hor); this.hemi.intensity = lerp(0.95, 0.12, this.night) * (1 - this.indoor * 0.93);
    this.scene.environmentIntensity = lerp(0.75, 0.22, this.night) * (1 - this.indoor * 0.94);
    this.fog.color.copy(hor).lerp(new THREE.Color('#7fa3c2'), 0.45 * day * (1 - grey)).multiplyScalar(1 - this.indoor * 0.93); this.fog.density = lerp(0.00095 * this.haze, 0.012, this.indoor);
    this.dome.position.copy(cam);
    this.rain.visible = this.wet > 0.15 && !sheltered && this.indoor < 0.5; ((this.rain.material as THREE.ShaderMaterial).uniforms.uOff!.value as THREE.Vector3).copy(cam);
    const key = `${Math.round(hour * 6)}|${Math.round(this.cloud * 12)}`;
    if (key !== this.key) { this.key = key; this.bake(); }
  }
  get wetness(): number { return clamp(this.wet, 0, 1); }
  private bake(): void {
    const s = new THREE.Scene(), d = new THREE.Mesh(this.dome.geometry, this.dome.material), disc = this.dome.material.uniforms.uDisc!, was = disc.value as number;
    d.frustumCulled = false; d.scale.setScalar(50); s.add(d); disc.value = 0;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(49, 24).rotateX(-Math.PI / 2).translate(0, -2, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color('#4a4f33').multiplyScalar(lerp(0.9, 0.05, this.night)) })); s.add(floor);
    const p = new THREE.PMREMGenerator(this.renderer), next = p.fromScene(s, 0.02, 0.1, 100); p.dispose(); floor.geometry.dispose(); floor.material.dispose(); disc.value = was;
    this.env?.dispose(); this.env = next; this.scene.environment = next.texture;
  }
}
