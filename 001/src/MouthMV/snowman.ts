import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * 雪だるま1体分のジオメトリ(日本式: 胴と頭の2つの雪玉)。
 * aPart(0=雪 1=炭 2=(未使用) 3=枝 4=バケツ 5=マフラー)と aCtr(部品の中心・腕は肩)を持つ。正面は+z。
 * バケツは6割の個体だけがかぶる(MAN_VERT で残りは消す)。頭の部品は aCtr.y > 2.6(MAN_VERT が頭として拍で揺らす)、全体の高さは約4.2。
 */
export const HEAD_Y = 2.88, HEAD_R = 0.86, BODY_Y = 1.12, BODY_R = 1.18;
/** バケツの縁(口)の高さ: 頭の球の半径0.5の位置に合わせ、少しだけ沈める */
export const BUCKET_RIM_Y = 3.5;
export const snowmanGeometry = () => {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, part: number, ctr: THREE.Vector3) => {
    g.deleteAttribute('uv');
    const ng = g.index ? g.toNonIndexed() : g;
    const n = ng.attributes.position.count;
    ng.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(part), 1));
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.set([ctr.x, ctr.y, ctr.z], i * 3);
    ng.setAttribute('aCtr', new THREE.Float32BufferAttribute(c, 3));
    parts.push(ng);
  };
  const ball = (r: number, y: number) => { const g = new THREE.SphereGeometry(r, 44, 30); g.scale(1, 0.94, 1); g.translate(0, y, 0); add(g, 0, new THREE.Vector3(0, y, 0)); };
  // 胴(大きい雪玉)と頭(小さい雪玉)
  ball(BODY_R, BODY_Y); ball(HEAD_R, HEAD_Y);
  // 頭の表面(正面)の z
  const onHead = (x: number, y: number) => Math.sqrt(Math.max(0, HEAD_R * HEAD_R - x * x - ((y - HEAD_Y) / 0.94) ** 2)) * 0.985;
  // 炭の目
  for (const s of [-1, 1]) {
    const x = s * 0.27, y = 3.0, z = onHead(x, y);
    const e = new THREE.SphereGeometry(0.085, 14, 10); e.scale(1, 1.15, 0.7); e.translate(x, y, z); add(e, 1, new THREE.Vector3(x, y, z));
  }
  // 炭の眉(少し下がり眉)
  for (const s of [-1, 1]) {
    const x = s * 0.29, y = 3.2, z = onHead(x, y);
    const b = new THREE.CapsuleGeometry(0.03, 0.17, 4, 8); b.rotateZ(Math.PI / 2 - s * 0.18); b.translate(x, y, z); add(b, 1, new THREE.Vector3(x, y, z));
  }
  // 炭の口(笑った口: 炭のかけらを弧に並べる)
  for (let i = 0; i < 7; i++) {
    const u = (i - 3) / 3;
    const x = u * 0.26, y = 2.66 - 0.08 * (1 - u * u), z = onHead(x, y);
    const m = new THREE.SphereGeometry(0.04, 8, 6); m.translate(x, y, z); add(m, 1, new THREE.Vector3(x, y, z));
  }
  // 枝の腕(胴の肩から、二股の指)
  const shY = 1.78, shX = 1.0, armL = 1.25, up = 0.5;
  for (const s of [-1, 1]) {
    const sh = new THREE.Vector3(s * shX, shY, 0);
    const arm = new THREE.CylinderGeometry(0.035, 0.05, armL, 7); arm.translate(0, armL / 2, 0); arm.rotateZ(-s * (Math.PI / 2 - up)); arm.translate(sh.x, sh.y, sh.z);
    add(arm, 3, sh);
    const end = new THREE.Vector3(s * (shX + armL * Math.cos(up)), shY + armL * Math.sin(up), 0);
    for (const da of [0.5, -0.45]) {
      const f = new THREE.CylinderGeometry(0.02, 0.03, 0.36, 6); f.translate(0, 0.18, 0); f.rotateZ(-s * (Math.PI / 2 - up - da)); f.translate(end.x, end.y, end.z);
      add(f, 3, sh);
    }
  }
  // バケツ(頭にかぶせる。口が下)。縁の中心を支点に少し傾けてから頭の上へ置く(以前は原点まわりに回していて横へずれていた)
  const tilt = 0.1;
  const bk = new THREE.Vector3(0, BUCKET_RIM_Y + 0.31, 0);
  {
    const put = (g: THREE.BufferGeometry) => { g.rotateZ(tilt); g.translate(0, BUCKET_RIM_Y, 0); add(g, 4, bk); };
    const c = new THREE.CylinderGeometry(0.36, 0.5, 0.62, 30, 1, true); c.translate(0, 0.31, 0); put(c);
    const top = new THREE.CircleGeometry(0.36, 30); top.rotateX(-Math.PI / 2); top.translate(0, 0.62, 0); put(top);
    const rim = new THREE.TorusGeometry(0.5, 0.035, 8, 34); rim.rotateX(Math.PI / 2); put(rim);
    const handle = new THREE.TorusGeometry(0.4, 0.014, 6, 24, Math.PI); handle.rotateY(Math.PI / 2); handle.translate(0, 0.26, 0); put(handle);
  }
  // マフラー(胴と頭のあいだ + 垂れ)
  const neckY = 2.16;
  { const t = new THREE.TorusGeometry(0.66, 0.13, 12, 36); t.rotateX(Math.PI / 2); t.translate(0, neckY, 0); add(t, 5, new THREE.Vector3(0, neckY, 0)); }
  { const tail = new THREE.BoxGeometry(0.24, 0.8, 0.08, 1, 4, 1); tail.rotateZ(0.12); tail.rotateX(-0.25); tail.translate(0.32, 1.78, 0.98); add(tail, 5, new THREE.Vector3(0, neckY, 0)); }
  return mergeGeometries(parts)!;
};
