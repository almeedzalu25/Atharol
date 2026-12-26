import * as THREE from 'three';
import { CONFIG } from './Config.js';

const SKY_TOP = new THREE.Color('#4f86c6');
const SKY_HORIZON = new THREE.Color('#b9d0df');

/** Scene, kamera FPS, langit, kabut, dan pencahayaan. */
export class SceneManager {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(SKY_HORIZON, 90, 420);

    this.camera = new THREE.PerspectiveCamera(CONFIG.DEFAULT_SETTINGS.fov, window.innerWidth / window.innerHeight, CONFIG.RENDER.near, CONFIG.RENDER.far);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.hemi = new THREE.HemisphereLight(0xcfe0ff, 0x4d5a3a, 1.1);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff0d2, 2.4);
    this.sunOffset = new THREE.Vector3(60, 90, 40);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -70;
    sc.right = sc.top = 70;
    sc.near = 1;
    sc.far = 260;
    this.sun.shadow.bias = -0.0006;
    this.scene.add(this.sun, this.sun.target);

    this._buildSky();
    this.update(this.camera.position);
  }

  _buildSky() {
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: SKY_TOP }, horizon: { value: SKY_HORIZON } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader:
        'uniform vec3 top; uniform vec3 horizon; varying vec3 vP;' +
        'void main(){ float h = normalize(vP).y; vec3 c = mix(horizon, top, pow(clamp(h,0.0,1.0), 0.55));' +
        'c = mix(c, horizon * 0.8, clamp(-h * 4.0, 0.0, 1.0));\n' +
        'gl_FragColor = vec4(c, 1.0);\n' +
        '#include <colorspace_fragment>\n' +
        '}',
    });
    this.skyGeo = new THREE.SphereGeometry(450, 24, 16);
    this.sky = new THREE.Mesh(this.skyGeo, this.skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1;
    this.scene.add(this.sky);
  }

  /** Atur langit, kabut, dan cahaya sesuai peta. */
  setAtmosphere(a) {
    this._atm = a;
    SKY_TOP.set(a.skyTop);
    SKY_HORIZON.set(a.skyHorizon);
    this.scene.fog.color.set(a.fog ?? a.skyHorizon);
    this.scene.fog.near = a.fogNear ?? 90;
    this.scene.fog.far = a.fogFar ?? 420;
    if (a.hemiSky != null) this.hemi.color.set(a.hemiSky);
    if (a.hemiGround != null) this.hemi.groundColor.set(a.hemiGround);
    if (a.sun != null) this.sun.color.set(a.sun);
  }

  /** Kabut dilonggarkan saat kamera rudal di ketinggian agar medan terlihat. */
  setFlightFog(on) {
    const a = this._atm ?? {};
    this.scene.fog.near = on ? 380 : a.fogNear ?? 90;
    this.scene.fog.far = on ? 900 : a.fogFar ?? 420;
  }

  setAspect(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  setFov(fov) {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  setShadows(on) {
    this.sun.castShadow = on;
  }

  /** Langit mengikuti kamera; bayangan matahari mengikuti fokus (dibulatkan agar tidak bergetar). */
  update(focus) {
    this.sky.position.copy(this.camera.position);
    const fx = Math.round(focus.x / 4) * 4;
    const fz = Math.round(focus.z / 4) * 4;
    this.sun.target.position.set(fx, 0, fz);
    this.sun.position.set(fx + this.sunOffset.x, this.sunOffset.y, fz + this.sunOffset.z);
    this.sun.target.updateMatrixWorld();
  }

  dispose() {
    this.skyGeo.dispose();
    this.skyMat.dispose();
    this.sun.shadow.map?.dispose();
  }
}
