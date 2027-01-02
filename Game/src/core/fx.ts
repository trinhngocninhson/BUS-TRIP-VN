import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/**
 * Film look, shared by every quality level: ACES filmic, then a gentle grade
 * (teal shadows, warm highlights, soft S-curve, a little extra saturation in the mids).
 * Installed as the renderer's CustomToneMapping, so it also applies when there is no composer.
 */
export function installFilmGrade(): void {
  const k = 'vec3 CustomToneMapping( vec3 color ) { return color; }', src = THREE.ShaderChunk.tonemapping_pars_fragment;
  if (!src.includes(k)) return;
  THREE.ShaderChunk.tonemapping_pars_fragment = src.replace(k, `vec3 CustomToneMapping( vec3 color ) {
    vec3 c = ACESFilmicToneMapping( color );
    float l = dot( c, vec3( .2126, .7152, .0722 ) );
    c += vec3( -.010, .004, .018 ) * ( 1. - smoothstep( 0., .3, l ) ) + vec3( .026, .009, -.024 ) * smoothstep( .3, .95, l );
    vec3 p = pow( max( c, 0. ), vec3( 1. / 2.2 ) ); p = mix( p, p * p * ( 3. - 2. * p ), .2 ); c = pow( p, vec3( 2.2 ) );
    l = dot( c, vec3( .2126, .7152, .0722 ) ); c = mix( vec3( l ), c, 1.07 + .06 * ( 1. - abs( l * 2. - 1. ) ) );
    return clamp( c, 0., 1. );
  }`);
}

export interface FxOptions { ao: number; rays: boolean; blur: number }
const VERT = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const POS = /* glsl */ `uniform sampler2D tDepth;uniform mat4 uProjInv;
  vec3 vpos(vec2 uv){float d=texture2D(tDepth,uv).x;vec4 p=uProjInv*vec4(uv*2.-1.,d*2.-1.,1.);return p.xyz/p.w;}
  float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`;

/**
 * Scene-linear effects that need the depth buffer, before tone mapping:
 * screen-space ambient occlusion (half resolution), light shafts from the sun through gaps in
 * the canopy (radial blur of bright sky pixels), and camera motion blur by depth reprojection.
 * The bus (and everyone in it) is reprojected with its own motion, so only the world streaks.
 */
export class FxPass extends Pass {
  private aoRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, depthBuffer: false });
  private rayRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  private aoQ: FullScreenQuad; private rayQ: FullScreenQuad; private compQ: FullScreenQuad;
  readonly u = {
    tColor: { value: null as THREE.Texture | null }, tDepth: { value: null as THREE.Texture | null }, tAO: { value: this.aoRT.texture }, tRays: { value: this.rayRT.texture },
    uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() }, uCamW: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() },
    uBusInv: { value: new THREE.Matrix4() }, uBusPrev: { value: new THREE.Matrix4() }, uBusBox: { value: new THREE.Vector3(-1, -1, -1) },
    uSunUV: { value: new THREE.Vector2(0.5, 0.5) }, uRayCol: { value: new THREE.Color() }, uRayStr: { value: 0 }, uBlur: { value: 0 }, uAOStr: { value: 1 }, uTexel: { value: new THREE.Vector2(1, 1) }, uAspect: { value: 1 },
  };
  private prevCam = new THREE.Vector3(); private prevBus = new THREE.Matrix4(); private hasPrev = false; private w = 4; private h = 4;
  constructor(readonly opt: FxOptions) {
    super();
    const u = this.u, D = { AO_N: Math.max(1, opt.ao), RAYS: opt.rays ? 1 : 0, BLUR_N: Math.max(1, opt.blur), AO: opt.ao > 0 ? 1 : 0, MB: opt.blur > 0 ? 1 : 0 };
    this.aoQ = new FullScreenQuad(new THREE.ShaderMaterial({ defines: D, uniforms: u, vertexShader: VERT, depthTest: false, depthWrite: false, fragmentShader: /* glsl */ `varying vec2 vUv;uniform mat4 uProj;uniform vec2 uTexel;${POS}
      void main(){float d=texture2D(tDepth,vUv).x;if(d>=1.){gl_FragColor=vec4(1.);return;}
        vec3 P=vpos(vUv),pr=vpos(vUv+vec2(uTexel.x,0.)),pl=vpos(vUv-vec2(uTexel.x,0.)),pu=vpos(vUv+vec2(0.,uTexel.y)),pd=vpos(vUv-vec2(0.,uTexel.y));
        vec3 dx=abs(pr.z-P.z)<abs(P.z-pl.z)?pr-P:P-pl,dy=abs(pu.z-P.z)<abs(P.z-pd.z)?pu-P:P-pd;vec3 N=normalize(cross(dx,dy));if(dot(N,P)>0.)N=-N;
        const float R=1.9;float rs=R*uProj[1][1]*.5/max(-P.z,.1),a0=ign(gl_FragCoord.xy)*6.2832,occ=0.;
        for(int i=0;i<AO_N;i++){float t=(float(i)+.5)/float(AO_N),a=a0+float(i)*2.39996;vec2 o=vec2(cos(a),sin(a))*rs*sqrt(t);
          vec3 v=vpos(vUv+o)-P;float l=length(v);occ+=max(0.,dot(N,v)/max(l,1e-3)-.12)*clamp(1.-l*l/(R*R*2.2),0.,1.);}
        float ao=1.-occ/float(AO_N)*2.5;gl_FragColor=vec4(vec3(mix(clamp(ao,0.,1.),1.,smoothstep(45.,90.,-P.z))),1.);}` }));
    this.rayQ = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, depthTest: false, depthWrite: false, fragmentShader: /* glsl */ `varying vec2 vUv;uniform sampler2D tColor,tDepth;uniform vec2 uSunUV;uniform float uAspect;
      float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
      float sky(vec2 uv){if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)return 0.;if(texture2D(tDepth,uv).x<1.)return 0.;vec3 c=texture2D(tColor,uv).rgb;return smoothstep(.6,2.4,dot(c,vec3(.3,.55,.15)));}
      void main(){vec2 dl=(vUv-uSunUV)*.92/40.;vec2 uv=vUv-dl*ign(gl_FragCoord.xy);float s=0.,w=1.;
        for(int i=0;i<40;i++){s+=sky(uv)*w;w*=.955;uv-=dl;}
        vec2 q=(vUv-uSunUV)*vec2(uAspect,1.);gl_FragColor=vec4(vec3(s/14.*exp(-length(q)*1.1)),1.);}` }));
    this.compQ = new FullScreenQuad(new THREE.ShaderMaterial({ defines: D, uniforms: u, vertexShader: VERT, depthTest: false, depthWrite: false, fragmentShader: /* glsl */ `varying vec2 vUv;uniform sampler2D tColor,tAO,tRays;uniform mat4 uCamW,uPrevVP,uBusInv,uBusPrev;uniform vec3 uBusBox,uRayCol;uniform float uRayStr,uBlur,uAOStr;uniform vec2 uTexel;${POS}
      void main(){vec3 c=texture2D(tColor,vUv).rgb;
        #if MB
        float d=texture2D(tDepth,vUv).x;if(uBlur>0.&&d<1.){
          vec3 W=(uCamW*vec4(vpos(vUv),1.)).xyz,L=(uBusInv*vec4(W,1.)).xyz;
          if(all(lessThan(abs(L-vec3(0.,uBusBox.y*.5,0.)),uBusBox*vec3(1.,.5,1.)+.35)))W=(uBusPrev*vec4(L,1.)).xyz;
          vec4 p=uPrevVP*vec4(W,1.);vec2 v=(vUv-(p.xy/p.w*.5+.5))*uBlur;float m=length(v);if(m>.03)v*=.03/m;
          if(m>.0008){vec3 s=vec3(0.);float j=ign(gl_FragCoord.xy)-.5;for(int i=0;i<BLUR_N;i++){float t=(float(i)+.5+j)/float(BLUR_N)-.5;s+=texture2D(tColor,vUv+v*t).rgb;}c=s/float(BLUR_N);}}
        #endif
        #if AO
        vec2 h=uTexel*.5;float ao=(texture2D(tAO,vUv).r*2.+texture2D(tAO,vUv+vec2(h.x,h.y)).r+texture2D(tAO,vUv+vec2(-h.x,h.y)).r+texture2D(tAO,vUv+vec2(h.x,-h.y)).r+texture2D(tAO,vUv-h).r)/6.;
        c*=mix(1.,ao,uAOStr);
        #endif
        #if RAYS
        c+=uRayCol*texture2D(tRays,vUv).r*uRayStr;
        #endif
        gl_FragColor=vec4(c,1.);}` }));
  }
  /** Per-frame inputs: camera, the bus transform (or null), and the sun as seen from the camera. */
  frame(cam: THREE.PerspectiveCamera, bus: THREE.Object3D | null, box: THREE.Vector3, sunDir: THREE.Vector3, sunCol: THREE.Color, rays: number, dt: number): void {
    const u = this.u; u.uProj.value.copy(cam.projectionMatrix); u.uProjInv.value.copy(cam.projectionMatrixInverse); u.uCamW.value.copy(cam.matrixWorld);
    // Previous view: last position, current orientation (mouse-look does not smear; only travel does).
    const q = new THREE.Quaternion(), pos = new THREE.Vector3(); cam.matrixWorld.decompose(pos, q, new THREE.Vector3());
    if (this.hasPrev && pos.distanceTo(this.prevCam) > 4) this.hasPrev = false; // a cut or teleport: no streaks across it
    const prevView = new THREE.Matrix4().compose(this.hasPrev ? this.prevCam : pos, q, new THREE.Vector3(1, 1, 1)).invert();
    u.uPrevVP.value.multiplyMatrices(cam.projectionMatrix, prevView); this.prevCam.copy(pos);
    if (bus) { bus.updateMatrixWorld(); u.uBusInv.value.copy(bus.matrixWorld).invert(); u.uBusPrev.value.copy(this.hasPrev ? this.prevBus : bus.matrixWorld); this.prevBus.copy(bus.matrixWorld); u.uBusBox.value.copy(box); } else u.uBusBox.value.set(-1, -1, -1);
    this.hasPrev = true; u.uBlur.value = this.opt.blur > 0 ? 0.45 * Math.min(1, 1 / 60 / Math.max(dt, 1e-3)) : 0;
    const p = cam.position.clone().addScaledVector(sunDir, 1000).project(cam), facing = sunDir.dot(cam.getWorldDirection(new THREE.Vector3()));
    u.uSunUV.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5); u.uRayStr.value = rays * THREE.MathUtils.smoothstep(facing, 0.05, 0.55); u.uRayCol.value.copy(sunCol); u.uAspect.value = this.w / this.h;
  }
  /** Drop motion history (teleports, world swaps) so nothing smears across a cut. */
  cut(): void { this.hasPrev = false; }
  setSize(w: number, h: number): void { this.w = w; this.h = h; this.aoRT.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); this.rayRT.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2)); this.u.uTexel.value.set(2 / w, 2 / h); }
  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    const u = this.u; u.tColor.value = readBuffer.texture; u.tDepth.value = readBuffer.depthTexture;
    if (this.opt.ao > 0) { renderer.setRenderTarget(this.aoRT); this.aoQ.render(renderer); }
    if (this.opt.rays && u.uRayStr.value > 0.01) { renderer.setRenderTarget(this.rayRT); this.rayQ.render(renderer); } else if (this.opt.rays) { renderer.setRenderTarget(this.rayRT); renderer.setClearColor(0x000000, 1); renderer.clear(true, false, false); }
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.compQ.render(renderer);
  }
  dispose(): void { this.aoRT.dispose(); this.rayRT.dispose(); for (const q of [this.aoQ, this.rayQ, this.compQ]) { (q.material as THREE.Material).dispose(); q.dispose(); } }
}

/** Display-space finish after the output transform: lens vignette, faint chromatic fringe at the edges, fine film grain. */
export class FilmPass extends Pass {
  private q = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uAspect: { value: 1 } }, vertexShader: VERT, depthTest: false, depthWrite: false,
    fragmentShader: /* glsl */ `varying vec2 vUv;uniform sampler2D tDiffuse;uniform float uT,uAspect;
      float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      void main(){vec2 o=(vUv-.5);float r2=dot(o*vec2(uAspect,1.),o*vec2(uAspect,1.));vec2 ca=o*r2*.006;
        vec3 c=vec3(texture2D(tDiffuse,vUv+ca).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-ca).b);
        c*=1.-.34*smoothstep(.12,1.05,r2);float g=h(gl_FragCoord.xy+fract(uT*7.13)*713.)-.5;c+=g*.028*(1.-dot(c,vec3(.33)));
        gl_FragColor=vec4(c,1.);}` }));
  private t = 0;
  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget, dt?: number): void {
    const m = this.q.material as THREE.ShaderMaterial; this.t += dt ?? 0.016; m.uniforms.tDiffuse!.value = readBuffer.texture; m.uniforms.uT!.value = this.t;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.q.render(renderer);
  }
  setSize(w: number, h: number): void { (this.q.material as THREE.ShaderMaterial).uniforms.uAspect!.value = w / h; }
  dispose(): void { (this.q.material as THREE.Material).dispose(); this.q.dispose(); }
}
