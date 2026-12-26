import * as THREE from 'three';
import { CONFIG } from './Config.js';

/** Pembungkus WebGLRenderer: ukuran, pixel ratio (dibatasi), dan skala render. */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.three = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.three.shadowMap.enabled = true;
    this.three.shadowMap.type = THREE.PCFShadowMap;
    this.renderScale = 1;
    this.onResize = null;
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.resize();
  }

  setRenderScale(scale) {
    this.renderScale = scale;
    this.resize();
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, CONFIG.RENDER.maxPixelRatio) * this.renderScale;
    this.three.setPixelRatio(pr);
    this.three.setSize(w, h, false);
    this.onResize?.(w / h);
  }

  render(scene, camera) {
    this.three.render(scene, camera);
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.three.dispose();
  }
}
