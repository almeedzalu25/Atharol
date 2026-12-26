import * as THREE from 'three';

const TILE = 4; // meter per ulangan tekstur jendela

export function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hashStr = (str) => [...str].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

function windowTexture(wall = '#e4e4e0', glass = '#2b3d4f') {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  g.fillStyle = wall;
  g.fillRect(0, 0, s, s);
  g.fillStyle = 'rgba(0,0,0,0.08)';
  g.fillRect(0, s - 6, s, 6);
  for (const x of [14, 74]) {
    g.fillStyle = glass;
    g.fillRect(x, 30, 40, 52);
    g.fillStyle = 'rgba(160,200,230,0.35)';
    g.fillRect(x, 30, 40, 16);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(x - 3, 82, 46, 5);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function scaleBoxUV(geo, w, h, d) {
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; // +x -x +y -y +z -z
  for (let f = 0; f < 6; f++) {
    for (let i = 0; i < 4; i++) {
      const idx = f * 4 + i;
      uv.setXY(idx, (uv.getX(idx) * dims[f][0]) / TILE, (uv.getY(idx) * dims[f][1]) / TILE);
    }
  }
  uv.needsUpdate = true;
}

/**
 * Perkakas pembangun lingkungan: kotak ber-collider, bangunan berjendela, silinder, instancing,
 * jalan datar, dan sebar objek (pohon/batu) yang menghindari bangunan dan jalan.
 * palette: { walls: [warna...], wallBase, glass, roof, concrete }
 */
export function createKit(collision, { seed = 1, name = 'Env', palette = {} } = {}) {
  const rng = mulberry32(seed);
  const group = new THREE.Group();
  group.name = name;
  const owned = []; // geometri/material/tekstur yang dibuang saat dispose

  const own = (o) => {
    owned.push(o);
    return o;
  };
  const mat = (color, opts = {}) => own(new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...opts }));

  const winTex = own(windowTexture(palette.wallBase ?? '#e4e4e0', palette.glass ?? '#2b3d4f'));
  const wallMats = (palette.walls ?? [0xb9b2a3, 0x8f9aa3, 0xa8744f, 0x6f8068]).map((color) => own(new THREE.MeshStandardMaterial({ color, map: winTex, roughness: 0.9 })));
  const roofMat = mat(palette.roof ?? 0x70747a, { roughness: 1 });
  const concrete = mat(palette.concrete ?? 0x8a8d90, { roughness: 1 });

  const addStatic = (mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
    return mesh;
  };

  /** Kotak penuh (bisa diinjak: collider setinggi h mulai dari y). */
  const solid = (cx, cz, w, h, d, material = concrete, y = 0) => {
    const geo = own(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(cx, y + h / 2, cz);
    addStatic(mesh);
    collision.addBox(cx - w / 2, y, cz - d / 2, cx + w / 2, y + h, cz + d / 2);
    return mesh;
  };

  /** Hiasan tanpa collider. */
  const decor = (cx, cz, w, h, d, material, y = 0, ry = 0) => {
    const geo = own(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(cx, y + h / 2, cz);
    mesh.rotation.y = ry;
    addStatic(mesh);
    return mesh;
  };

  const building = (cx, cz, w, h, d, matIdx = 0) => {
    const geo = own(new THREE.BoxGeometry(w, h, d));
    scaleBoxUV(geo, w, h, d);
    const wall = wallMats[matIdx % wallMats.length];
    const mesh = new THREE.Mesh(geo, [wall, wall, roofMat, roofMat, wall, wall]);
    mesh.position.set(cx, h / 2, cz);
    addStatic(mesh);
    collision.addBox(cx - w / 2, 0, cz - d / 2, cx + w / 2, h, cz + d / 2);
    return mesh;
  };

  /** Silinder tegak (tangki, menara); collider = kotak yang sedikit lebih kecil dari diameter. */
  const cylinder = (cx, cz, r, h, material = concrete, y = 0, segs = 14) => {
    const geo = own(new THREE.CylinderGeometry(r, r, h, segs));
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(cx, y + h / 2, cz);
    addStatic(mesh);
    const k = r * 0.86;
    collision.addBox(cx - k, y, cz - k, cx + k, y + h, cz + k);
    return mesh;
  };

  const instanced = (geo, material, items, collide = true) => {
    const mesh = new THREE.InstancedMesh(geo, material, items.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const e = new THREE.Euler();
    const col = new THREE.Color();
    items.forEach((it, i) => {
      e.set(0, it.ry || 0, 0);
      q.setFromEuler(e);
      p.set(it.x, it.y + it.sy / 2, it.z);
      s.set(it.sx, it.sy, it.sz);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
      if (it.color != null) mesh.setColorAt(i, col.set(it.color));
      if (collide && it.collide !== false) {
        const rot = Math.abs(Math.sin(it.ry || 0)) > 0.5;
        const hw = (rot ? it.sz : it.sx) / 2;
        const hd = (rot ? it.sx : it.sz) / 2;
        collision.addBox(it.x - hw, it.y, it.z - hd, it.x + hw, it.y + it.sy, it.z + hd);
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere?.();
    group.add(mesh);
    return mesh;
  };

  /** Bidang datar berwarna di tanah (jalan, bercak, landasan). `kind`: 'rect' | 'disc'. */
  const flat = (cx, cz, w, d, material, y = 0.03, ry = 0) => {
    const geo = own(new THREE.PlaneGeometry(w, d));
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(cx, y, cz);
    mesh.rotation.y = ry;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
    return mesh;
  };
  const disc = (cx, cz, r, material, y = 0.02) => {
    const geo = own(new THREE.CircleGeometry(r, 40));
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(cx, y, cz);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
    return mesh;
  };
  const groundMat = (color, op = 1, off = -1) =>
    mat(color, { roughness: 1, transparent: op < 1, opacity: op, depthWrite: op >= 1, polygonOffset: true, polygonOffsetFactor: off, polygonOffsetUnits: off });

  /** Apakah (x,z) berada di dalam atau dekat collider yang sudah terpasang? */
  const blocked = (x, z, margin = 2) => collision.boxes.some((bx) => x > bx.minX - margin && x < bx.maxX + margin && z > bx.minZ - margin && z < bx.maxZ + margin);

  /**
   * Sebar objek acak di sekitar (cx,cz) pada radius [r0,r1], menghindari collider, jalan lurus (axisRoads)
   * dan pusat-pusat yang dilarang (keepClear: [[x,z,r]]).
   */
  const scatter = (cx, cz, r0, r1, count, fn, { keepClear = [], bound = 330, margin = 3 } = {}) => {
    let tries = 0;
    let done = 0;
    while (done < count && tries++ < count * 30) {
      const a = rng() * Math.PI * 2;
      const r = r0 + rng() * (r1 - r0);
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      if (Math.abs(x) > bound || Math.abs(z) > bound) continue;
      if (keepClear.some(([kx, kz, kr]) => Math.hypot(kx - x, kz - z) < kr)) continue;
      if (blocked(x, z, margin)) continue;
      fn(x, z, rng);
      done++;
    }
    return done;
  };

  return {
    THREE,
    group,
    rng,
    mat,
    own,
    wallMats,
    roofMat,
    concrete,
    solid,
    decor,
    building,
    cylinder,
    instanced,
    flat,
    disc,
    groundMat,
    blocked,
    scatter,
    finish() {
      return {
        group,
        dispose() {
          group.traverse((o) => {
            if (o.geometry) o.geometry.dispose();
          });
          for (const o of owned) o.dispose?.();
        },
      };
    },
  };
}
