import * as THREE from 'three';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/examples/jsm/postprocessing/ShaderPass.js';
import * as A from './audio';
import {BUILDING_VERT, BUILDING_FRAG, GROUND_VERT, GROUND_FRAG, SKY_VERT, SKY_FRAG} from './glsl';
import {LAMP_VERT, LAMP_FRAG, RIBBON_VERT, RIBBON_FRAG, PLANT_VERT, PLANT_FRAG, HERO_VERT, HERO_FRAG, HERO_VERT_V1, HERO_FRAG_V1, SUN_VERT, SUN_FRAG, PART_VERT, PART_FRAG, POST_FRAG} from './glsl2';
import {buildSpecies, mulberry} from './plants';
import {SIGN_VERT, SIGN_FRAG, LANTERN_VERT, LANTERN_FRAG, TOWER_VERT, TOWER_FRAG} from './glsl3';
import {tokyoTower, skyTree} from './towers';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {FLAKE_VERT, FLAKE_FRAG, SNOW_VERT, SNOW_FRAG, MAN_VERT, MAN_FRAG} from './glsl4';
import {snowmanGeometry} from './snowman';

const IS_V1 = A.SONG === 'mouth1';
/** 'scat' = v1とv6のいいところどり + 東京の灯り(電波塔・突き出し看板・提灯)と跳ねる植物 */
const IS_TK = A.SONG === 'scat';
/** 'snow' = scatの東京の街のまま、中央は雪の結晶。雪が降って積もり、雪だるまになって踊り、溶ける */
const IS_SN = A.SONG === 'snow';
const TKLIKE = IS_TK || IS_SN;   // 東京の灯り・跳ねる植物
const V1LOOK = IS_V1 || TKLIKE;   // v1の花弁・ネオン看板・光の筋・高いビル
/** v1の中央の花は小さめ・高い位置 / 新しい版は空いっぱい */
const HERO_POS = IS_V1 ? new THREE.Vector3(0, 235, -600) : new THREE.Vector3(0, 215, -560);
const HERO_SCALE = IS_V1 ? 2.1 : TKLIKE ? 3.1 : 3.6;

/** Catmull-Romで滑らかに補間するキーフレーム */
const curve = (keys: [number, number][], t: number) => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    if (t <= keys[i + 1][0]) {
      const [t0, v0] = keys[i], [t1, v1] = keys[i + 1];
      const p0 = keys[Math.max(0, i - 1)][1], p3 = keys[Math.min(keys.length - 1, i + 2)][1];
      const u = (t - t0) / (t1 - t0);
      const m1 = (v1 - p0) * 0.5, m2 = (p3 - v0) * 0.5;
      const u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * m2;
    }
  }
  return keys[keys.length - 1][1];
};
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 曲の展開に合わせたカメラ高度 (秒, y)
const CAM_Y: [number, number][] = [[0, 4], [20, 5], [48, 7], [72, 10], [96, 7], [100, 4.5], [130, 9], [144, 5]];
// v1 (Mouth1) のカメラの高さ: 序盤は路面、山場で屋上を越えて俯瞰、ブレイクで路面へ戻る
const CAM_Y_V1: [number, number][] = [[0, 3.4], [14, 4.2], [24, 7], [48, 12], [64, 19], [70, 24], [73, 46], [84, 60], [95, 52], [97, 9], [100, 6], [104, 42], [120, 36], [130, 18], [144, 9]];
const L = A.LEN;
const ROAD_AMP = IS_V1 ? 0 : 1; // v1 は直線の道
const roadR = (w: number) => ROAD_AMP * (34 * Math.sin(6.2832 * w / L) + 12 * Math.sin(12.5664 * w / L + 1.3));
const cumKick = (() => { const o = new Float32Array(A.kick.length); let s = 0; for (let f = 0; f < o.length; f++) { s += A.kick[f]; o[f] = s; } return o; })();

// 'snow' の雪の進行 (秒, 値): 降る量 / 積もった量 / 雪だるまの出来上がり / 溶け具合
// 2巡: 降って積もる → 雪だるまが出来て踊る → 64秒〜溶ける → 70秒の大サビで吹雪と共に作り直し → 81秒〜最後の雪解け
const SN_FALL: [number, number][] = [[0, 0.18], [3, 0.4], [15, 0.62], [25, 0.72], [30, 0.55], [40, 0.75], [63, 0.72], [67, 0.4], [70, 1.0], [80, 1.0], [84, 0.55], [92, 0.4], [96, 0.4]];
const SN_COVER: [number, number][] = [[0, 0], [4, 0.04], [25, 0.62], [40, 0.88], [63, 0.92], [69, 0.32], [71, 0.45], [79, 0.92], [82, 0.85], [91, 0.6], [96, 0.6]];
// 雪だるまは一度できたら最後まで消さない(途中の溶けて作り直しはやめた)
const snMan = (t: number) => sstep(24, 36, t);
/** 'snow' の雪の結晶の万華鏡: 歌声のフレーズの頭で始まる(3小節=12拍)。前の回から20拍あける。
 * 結晶の輪郭が描かれる → 結晶が広がって画面全体が曼荼羅になる → ほどけて元の街に戻る */
const SN_KAL = (() => {
  const raw = A.voxOnsets;
  const len = Math.round(12 * A.beatPeriod), gap = Math.round(20 * A.beatPeriod);
  const env = new Float32Array(A.kick.length), draw = new Float32Array(A.kick.length), scale = new Float32Array(A.kick.length).fill(1), cover = new Float32Array(A.kick.length);
  let next = 45;
  for (const f0 of raw) {
    if (f0 < next || f0 + 30 > A.FRAMES) continue;
    next = f0 + gap;
    for (let f = f0; f < Math.min(env.length, f0 + len); f++) {
      const u = (f - f0) / len;
      env[f] = Math.max(env[f], sstep(0, 0.04, u) * sstep(1, 0.8, u));
      draw[f] = Math.max(draw[f], sstep(0, 0.18, u));
      scale[f] = 1 + 5 * sstep(0.24, 0.46, u);
      cover[f] = sstep(0.3, 0.46, u);
    }
  }
  return {env, draw, scale, cover};
})();
// 61秒〜溶ける → 70秒の大サビで吹雪と共に元の形へ戻る(消さずに戻す) → 81秒〜少し溶けて、曲の終わり(87〜90秒)で元の縦長の形に戻る(曲のあとの風景は本編と同じ姿)
const snMelt = (t: number) => (t < 69.5 ? 0.85 * sstep(61, 68, t) : t < 76 ? 0.85 * (1 - sstep(70, 75, t)) : 0.3 * sstep(81, 86, t) * (1 - sstep(87, 90, t)));

export class MVScene {
  renderer: THREE.WebGLRenderer;
  composer: EffectComposer;
  camera: THREE.PerspectiveCamera;
  scene = new THREE.Scene();
  U: Record<string, {value: any}>;
  post: ShaderPass;
  bloom: UnrealBloomPass;
  heroes: {mat: THREE.ShaderMaterial; mesh: THREE.Mesh; spin: number; hueOff: number}[] = [];
  sky: THREE.ShaderMaterial;
  ground: THREE.ShaderMaterial;
  sun: THREE.Mesh;
  heroGroup = new THREE.Group();
  spec: number[] = new Array(16).fill(0);
  plantLods: {items: {a: number[]; b: number[]; w: number[]}[]; g: THREE.InstancedBufferGeometry; aInst: THREE.InstancedBufferAttribute; aInst2: THREE.InstancedBufferAttribute; aWall: THREE.InstancedBufferAttribute; lo: number; hi: number}[] = [];
  W: number; H: number; timing = false;
  tk: Record<string, THREE.Object3D[]> = {signs: [], lanterns: [], towers: [], snow: [], men: [], flake: []};
  flakes: {mat: THREE.ShaderMaterial; spin: number; grow: number}[] = [];

  constructor(canvas: HTMLCanvasElement, W: number, H: number, hide = '') {
    this.W = W; this.H = H;
    const renderer = new THREE.WebGLRenderer({canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance'});
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    this.renderer = renderer;
    this.camera = new THREE.PerspectiveCamera(60, W / H, 0.5, 1800);
    this.U = {
      uTime: {value: 0}, uTravel: {value: 0}, uLen: {value: A.LEN}, uKick: {value: 0}, uSnare: {value: 0}, uHat: {value: 0},
      uBass: {value: 0}, uMid: {value: 0}, uInten: {value: 0}, uHue: {value: 0}, uBeat: {value: 0}, uKickAge: {value: 99},
      uBeatPos: {value: 0}, uKickIdx: {value: 0}, uBend: {value: 0}, uRoadAmp: {value: IS_V1 ? 0 : 1}, uExtras: {value: V1LOOK ? 1 : 0}, uMand: {value: IS_V1 ? new THREE.Vector2(0.55, 0.5) : TKLIKE ? new THREE.Vector2(0.4, 0.35) : new THREE.Vector2(0.2, 0.2)}, uHop: {value: TKLIKE ? 1 : 0}, uSnow: {value: 0}, uWarm: {value: 0}, uIllum: {value: IS_SN ? 1 : 0}, uFall: {value: 0}, uMan: {value: 0}, uMelt: {value: 0}, uFrenzy: {value: 0}, uVox: {value: 0}, uVoxOn: {value: 0}, uPitch: {value: 0}, uSpec: {value: this.spec}, uPlant: {value: 0},
      uFx: {value: IS_SN ? 0 : 1}, uReact: {value: IS_SN ? 1.6 : 1}, uAnti: {value: 0}, uGate: {value: 1}, uExcite: {value: 0}, uIntro: {value: 1},
    };
    const U = this.U;
    const mk = (vs: string, fs: string, extra: any = {}, params: THREE.ShaderMaterialParameters = {}) =>
      new THREE.ShaderMaterial({vertexShader: vs, fragmentShader: fs, uniforms: {...U, ...extra}, ...params});

    // ---- 空 (フラクタル万華鏡) ----
    this.sky = mk(SKY_VERT, SKY_FRAG, {uHeroDir: {value: new THREE.Vector3()}, uKal: {value: 0}}, {side: THREE.BackSide, depthWrite: false, depthTest: false});
    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 28), this.sky);
    sky.renderOrder = -10; sky.frustumCulled = false;
    this.scene.add(sky);

    // ---- 地面 ----
    this.ground = mk(GROUND_VERT, GROUND_FRAG, {uCamPos: {value: new THREE.Vector3()}});
    const gp = new THREE.PlaneGeometry(1400, 1400, 1, 1); gp.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(gp, this.ground); ground.frustumCulled = false;
    this.scene.add(ground);

    // ---- ビル群 + 屋上の植物 ----
    const R = mulberry(20260101);
    const SLOTS = 16, LANES = 5, pitch = A.LEN / SLOTS;
    type Inst = {a: number[]; b: number[]; sp: number; w: number[]};
    const insts: Inst[] = [];
    const HMAX = V1LOOK ? [[14, 14], [28, 28], [45, 40], [60, 50], [80, 70]] : [[12, 14], [20, 20], [30, 28], [40, 34], [50, 42]];
    const STREET = 24;
    for (const side of [-1, 1]) for (let l = 0; l < LANES; l++) for (let s = 0; s < SLOTS; s++) {
      const w = 11 + R() * 6, d = 12 + R() * 5;
      const x = side * (STREET + l * 21 + w * 0.5 + (R() - 0.5) * 2);
      const tall = R() < 0.12 ? 1.6 : 1;
      const hmax = (HMAX[l][0] + R() * HMAX[l][1]) * tall;
      const band = Math.min(15, Math.floor(l * 3 + R() * 3));
      insts.push({a: [x, s * pitch + (R() - 0.5) * 2, w, hmax], b: [R(), d, band, l], sp: Math.floor(R() * 4), w: [0, 0, 0, side]});
    }
    // 塔の形: 段(セットバック)と尖塔を1つのメッシュに (aTier で段を識別)
    const tiers: [number, number][] = [[0, 0.64], [0.64, 0.86], [0.86, 1.0], [1.0, 1.1]];
    const tg = tiers.map(([y0, y1], i) => {
      const g = new THREE.BoxGeometry(1, y1 - y0, 1); g.translate(0, (y0 + y1) / 2, 0);
      g.setAttribute('aTier', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(i), 1));
      return g;
    });
    const box = mergeGeometries(tg)!;
    const makeInstanced = (base: THREE.BufferGeometry, items: Inst[]) => {
      const g = new THREE.InstancedBufferGeometry();
      g.index = base.index;
      for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]);
      g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap((i) => i.a)), 4));
      g.setAttribute('aInst2', new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap((i) => i.b)), 4));
      g.setAttribute('aWall', new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap((i) => i.w)), 4));
      g.instanceCount = items.length;
      return g;
    };
    // 植物の配置: 屋上 / 壁面から張り出し / 壁面を垂れる蔓 / 歩道の街路樹
    const pickSp = (r: number, tbl: [number, number][]) => { let c = 0; for (const [k, w] of tbl) { c += w; if (r < c) return k; } return tbl[tbl.length - 1][0]; };
    const ROOF: [number, number][] = [[0, 0.3], [1, 0.15], [2, 0.2], [3, 0.15], [4, 0.1], [5, 0.1]];
    const WALLP: [number, number][] = [[3, 0.35], [4, 0.3], [2, 0.35]];
    const GROUND: [number, number][] = [[0, 0.5], [2, 0.25], [5, 0.25]];
    const plants: Inst[] = [];
    for (const b of insts) {
      if (R() < 0.7) plants.push({...b, sp: pickSp(R(), ROOF), w: [0, 0, 0, b.w[3]]});
      if (b.b[3] <= 1) {
        if (R() < (b.b[3] === 0 ? 0.8 : 0.5)) plants.push({a: b.a, b: [R(), b.b[1], b.b[2], b.b[3]], sp: pickSp(R(), WALLP), w: [1, 0.12 + R() * 0.6, (R() - 0.5) * 0.8, b.w[3]]});
        const nv = R() < 0.95 ? (R() < 0.5 ? 2 : 1) : 0;
        for (let k = 0; k < nv; k++) plants.push({a: b.a, b: [R(), b.b[1], b.b[2], b.b[3]], sp: 6, w: [3, 0.5 + R() * 0.45, (R() - 0.5) * 0.8, b.w[3]]});
      }
    }
    for (const side of [-1, 1]) for (let s = 0; s < SLOTS; s++) {
      plants.push({a: [side * (STREET - 4 + (R() - 0.5) * 2), s * pitch + 4 + R() * 4, 6, 0], b: [R(), 6, 0, 0], sp: pickSp(R(), GROUND), w: [2, 0, 0, side]});
    }
    const bm = mk(BUILDING_VERT, BUILDING_FRAG);
    const bmesh = new THREE.Mesh(makeInstanced(box, insts), bm); bmesh.frustumCulled = false;
    this.scene.add(bmesh);
    // 細かさ3段階(近景/中景/遠景)。担当距離の外は頂点シェーダで即座に捨てる
    const BANDS: [number, number, number, number][] = [[12, 82, 0.001, 22], [60, 185, 22, 25], [160, 4000, 25, 0.001]];
    const pms = BANDS.map((bd) => mk(PLANT_VERT, PLANT_FRAG, {uBand: {value: new THREE.Vector4(...bd)}}, {side: THREE.DoubleSide}));
    for (let k = 0; k < 7; k++) {
      const items = plants.filter((i) => i.sp === k);
      if (!items.length) continue;
      for (let q = 0; q < 3; q++) {
        const g = new THREE.InstancedBufferGeometry();
        const base = buildSpecies(k, 77 + k * 31, q);
        g.index = base.index;
        for (const key of Object.keys(base.attributes)) g.setAttribute(key, base.attributes[key]);
        const mk4 = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(items.length * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
        const aInst = mk4(), aInst2 = mk4(), aWall = mk4();
        g.setAttribute('aInst', aInst); g.setAttribute('aInst2', aInst2); g.setAttribute('aWall', aWall);
        g.instanceCount = 0;
        const m = new THREE.Mesh(g, pms[q]); m.frustumCulled = false;
        this.scene.add(m);
        this.plantLods.push({items, g, aInst, aInst2, aWall, lo: BANDS[q][0], hi: BANDS[q][1]});
      }
    }

    // ---- 街灯 (拍で瞬く) ----
    {
      const pole = new THREE.CylinderGeometry(0.1, 0.17, 7, 6); pole.translate(0, 3.5, 0);
      const arm = new THREE.BoxGeometry(2.4, 0.12, 0.12); arm.translate(-1.2, 7, 0);
      const head = new THREE.SphereGeometry(0.5, 10, 8); head.translate(-2.4, 6.8, 0);
      const parts = [pole, arm, head].map((g, i) => {
        g.deleteAttribute('uv');
        g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(i === 2 ? 1 : 0), 1));
        return g.index ? g.toNonIndexed() : g;
      });
      const lg = mergeGeometries(parts)!;
      const lamps: number[] = [];
      for (const side of [-1, 1]) for (let s = 0; s < SLOTS; s++) lamps.push(side, s * pitch + 8, 1 + R() * 0.2, R());
      const ig = new THREE.InstancedBufferGeometry();
      for (const k of Object.keys(lg.attributes)) ig.setAttribute(k, lg.attributes[k]);
      ig.setAttribute('aLamp', new THREE.InstancedBufferAttribute(new Float32Array(lamps), 4));
      ig.instanceCount = lamps.length / 4;
      const lm = new THREE.Mesh(ig, mk(LAMP_VERT, LAMP_FRAG)); lm.frustumCulled = false;
      this.scene.add(lm);
    }

    // ---- 旋律線: 道に沿って流れる声のピッチ ----
    {
      const tex = new THREE.DataTexture(A.melodyTex, A.MELODY_W, 1, THREE.RGFormat, THREE.FloatType);
      tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
      const rg = new THREE.PlaneGeometry(1, 1, 2, 200);
      const rm = mk(RIBBON_VERT, RIBBON_FRAG, {uMelody: {value: tex}, uMelodyW: {value: A.MELODY_W}, uRibNear: {value: TKLIKE ? 40 : 8}}, {transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide});
      const ribbon = new THREE.Mesh(rg, rm); ribbon.frustumCulled = false;
      this.scene.add(ribbon); this.tk.ribbon = [ribbon];
    }

    // ---- 東京の灯り: 突き出しネオン看板 / 通りの提灯 / 遠景の電波塔 ----
    if (TKLIKE) {
      const sg = new THREE.InstancedBufferGeometry();
      const sp = new THREE.PlaneGeometry(1, 1, 1, 1);
      sg.index = sp.index;
      for (const k of Object.keys(sp.attributes)) sg.setAttribute(k, sp.attributes[k]);
      const signs = insts.filter((b) => b.b[3] <= 1).flatMap((b) => {
        const out: {a: number[]; b: number[]; s: number[]; s2: number[]}[] = [];
        const n = R() < 0.75 ? (R() < 0.35 ? 2 : 1) : 0;
        for (let k = 0; k < n; k++) out.push({a: b.a, b: b.b, s: [(R() - 0.5) * b.b[1] * 0.8, 4 + R() * 7, 9 + R() * 16, 2.2 + R() * 1.4], s2: [R(), R(), 0, 0]});
        return out;
      });
      sg.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(signs.flatMap((i) => i.a)), 4));
      sg.setAttribute('aInst2', new THREE.InstancedBufferAttribute(new Float32Array(signs.flatMap((i) => i.b)), 4));
      sg.setAttribute('aSign', new THREE.InstancedBufferAttribute(new Float32Array(signs.flatMap((i) => i.s)), 4));
      sg.setAttribute('aSign2', new THREE.InstancedBufferAttribute(new Float32Array(signs.flatMap((i) => i.s2)), 4));
      sg.instanceCount = signs.length;
      const sm = new THREE.Mesh(sg, mk(SIGN_VERT, SIGN_FRAG, {}, {side: THREE.DoubleSide})); sm.frustumCulled = false;
      this.scene.add(sm); this.tk.signs.push(sm);

      const lg = new THREE.SphereGeometry(1, 12, 8);
      const lig = new THREE.InstancedBufferGeometry();
      lig.index = lg.index;
      for (const k of Object.keys(lg.attributes)) lig.setAttribute(k, lg.attributes[k]);
      const la: number[] = [], lb: number[] = [];
      for (let s = 0; s < SLOTS; s += 2) {
        const z0 = s * pitch + 14 + R() * 4, yTop = 10 + R() * 4, sag = 2 + R() * 1.5, warm = R() < 0.7 ? 0 : 1, hue = R();
        const n = 15;
        for (let i = 0; i < n; i++) { la.push(z0, (i + 0.5) / n, yTop, sag); lb.push(hue + i * 0.06, i + s * 31, 0.9 + R() * 0.25, warm); }
      }
      lig.setAttribute('aL', new THREE.InstancedBufferAttribute(new Float32Array(la), 4));
      lig.setAttribute('aL2', new THREE.InstancedBufferAttribute(new Float32Array(lb), 4));
      lig.instanceCount = la.length / 4;
      const lm2 = new THREE.Mesh(lig, mk(LANTERN_VERT, LANTERN_FRAG)); lm2.frustumCulled = false;
      if (!IS_SN) { this.scene.add(lm2); this.tk.lanterns.push(lm2); }   // 雪: 提灯はなし(木のイルミネーションに)

      const tm = mk(TOWER_VERT, TOWER_FRAG);
      for (const tg2 of [tokyoTower(-150, -440, 300), skyTree(175, -480, 430)]) {
        const t = new THREE.Mesh(tg2, tm); t.frustumCulled = false; this.scene.add(t); this.tk.towers.push(t);
      }
    }

    // ---- 巨大曼荼羅花 ----
    const makePetals = (total: number, spinSign: number, hueOff: number) => {
      const base = new THREE.PlaneGeometry(1, 1, 4, 8);
      const g = new THREE.InstancedBufferGeometry();
      g.index = base.index;
      g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv); g.setAttribute('normal', base.attributes.normal);
      g.setAttribute('aN', new THREE.InstancedBufferAttribute(Float32Array.from({length: total}, (_, i) => i), 1));
      g.instanceCount = total;
      const mat = mk(V1LOOK ? HERO_VERT_V1 : HERO_VERT, V1LOOK ? HERO_FRAG_V1 : HERO_FRAG, {uBloom: {value: 0}, uSpin: {value: 0}, uTotal: {value: total}, uHueOff: {value: hueOff}}, {side: THREE.DoubleSide});
      const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false;
      this.heroGroup.add(mesh);
      this.heroes.push({mat, mesh, spin: spinSign, hueOff});
      return mesh;
    };
    if (IS_SN) {
      // 中央は雪の結晶: 大・中・小の3枚を重ね、互い違いに回す
      for (const [sc, z, spin, hueOff, grow] of [[1, 0, 1, 0, 1], [0.52, 14, -1.3, 0.45, 0.92], [0.24, 26, 1.8, 0.2, 0.85]] as number[][]) {
        const mat = mk(FLAKE_VERT, FLAKE_FRAG, {uGrow: {value: 1}, uSpin: {value: 0}, uHueOff: {value: hueOff}, uDetail: {value: 3}}, {transparent: true, depthWrite: false, side: THREE.DoubleSide});
        const fm = new THREE.Mesh(new THREE.PlaneGeometry(230, 230), mat); fm.frustumCulled = false;
        fm.scale.setScalar(sc); fm.position.z = z;
        this.heroGroup.add(fm); this.flakes.push({mat, spin, grow}); this.tk.flake.push(fm);
      }
    } else {
      const m1 = makePetals(V1LOOK ? 610 : 233, 1, 0);
      const m2 = makePetals(V1LOOK ? 233 : 89, -1, 0.5); m2.scale.setScalar(0.5); m2.position.z = 14;
      const m3 = makePetals(V1LOOK ? 89 : 34, 1, 0.25); m3.scale.setScalar(0.22); m3.position.z = 26;
    }
    this.heroGroup.position.copy(HERO_POS);
    this.heroGroup.scale.setScalar(HERO_SCALE);
    this.scene.add(this.heroGroup);
    const sunMat = mk(SUN_VERT, SUN_FRAG, {}, {transparent: true, blending: THREE.AdditiveBlending, depthWrite: false});
    this.sun = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sunMat); this.sun.frustumCulled = false;
    this.sun.position.z = IS_SN ? -6 : 34; this.sun.scale.setScalar(IS_V1 ? 60 : TKLIKE ? 52 : 45);
    this.heroGroup.add(this.sun);

    // ---- 花粉 / 胞子 ----
    const NP = 14000;
    const seeds = new Float32Array(NP * 4); const rp = mulberry(5);
    for (let i = 0; i < seeds.length; i++) seeds[i] = rp();
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NP * 3), 3));
    pg.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    const pmat = mk(PART_VERT, PART_FRAG, {uPx: {value: H / 720}}, {transparent: true, blending: THREE.AdditiveBlending, depthWrite: false});
    const pts = new THREE.Points(pg, pmat); pts.frustumCulled = false;
    this.scene.add(pts);

    if (IS_SN) {
      // ---- 降る雪 ----
      const NS = 16000;
      const ss = new Float32Array(NS * 4); const rs = mulberry(77);
      for (let i = 0; i < ss.length; i++) ss[i] = rs();
      const sgeo = new THREE.BufferGeometry();
      sgeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NS * 3), 3));
      sgeo.setAttribute('aSeed', new THREE.BufferAttribute(ss, 4));
      const smat = mk(SNOW_VERT, SNOW_FRAG, {uPx: {value: H / 720}}, {transparent: true, blending: THREE.AdditiveBlending, depthWrite: false});
      const spts = new THREE.Points(sgeo, smat); spts.frustumCulled = false;
      this.scene.add(spts); this.tk.snow.push(spts);
      // ---- 雪だるま: 両側の歩道に並ぶ ----
      const base = snowmanGeometry();
      const mg = new THREE.InstancedBufferGeometry();
      for (const k of Object.keys(base.attributes)) mg.setAttribute(k, base.attributes[k]);
      const men: number[] = [];
      const rm = mulberry(4242);
      for (const side of [-1, 1]) for (let s = 0; s < SLOTS; s++) men.push(side, s * pitch + 15 + rm() * 4, 1.9 + rm() * 0.8, s * 2 + (side > 0 ? 1 : 0) + rm());
      mg.setAttribute('aMan', new THREE.InstancedBufferAttribute(new Float32Array(men), 4));
      mg.instanceCount = men.length / 4;
      const mm = new THREE.Mesh(mg, mk(MAN_VERT, MAN_FRAG)); mm.frustumCulled = false;
      this.scene.add(mm); this.tk.men.push(mm);
    }

    // ---- ポスト ----
    const rt = new THREE.WebGLRenderTarget(W, H, {type: THREE.HalfFloatType, samples: 2});
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.7, 0.7, 0.5);
    this.composer.addPass(this.bloom);
    this.post = new ShaderPass({
      uniforms: {...U, tDiffuse: {value: null}, uSnowK: {value: IS_SN ? 1 : 0}, uDraw: {value: 0}, uFScale: {value: 1}, uCover: {value: 0}, uRes: {value: new THREE.Vector2(W, H)}, uKal: {value: 0}, uFlash: {value: 0}, uZoom: {value: 0}, uRoll: {value: 0}, uGrain: {value: 0.025}, uSun: {value: new THREE.Vector2(0.5, 0.7)}, uSunVis: {value: 0}},
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: POST_FRAG,
    });
    this.composer.addPass(this.post);
    this.composer.setSize(W, H);
    const hs = new Set(hide.split(',').filter(Boolean));
    this.timing = hs.has('time');
    sky.visible = !hs.has('sky'); ground.visible = !hs.has('ground'); bmesh.visible = !hs.has('bld'); pts.visible = !hs.has('pts');
    this.sun.visible = !hs.has('sun'); this.heroGroup.visible = !hs.has('hero');
    this.scene.children.forEach((c) => { if ((c as any).geometry?.attributes?.aStart) c.visible = !hs.has('plants'); });
    this.bloom.enabled = !hs.has('bloom');
    for (const k of Object.keys(this.tk)) this.tk[k].forEach((o) => { o.visible = !hs.has(k); });
  }

  frame(f: number) {
    const U = this.U; const t = f / A.FPS;
    const kick = A.kick[f], snare = A.snare[f], hat = A.hat[f], bass = A.bass[f], inten = A.inten[f];
    const bp = A.beatPos(f); const bf = ((bp % 1) + 1) % 1;
    const bar = Math.floor(bp / 4);
    const hueP = bp / 16;
    const hue = IS_SN ? 0.34 : 0.34 + 0.07 * Math.sin(t * 0.045) + 0.09 * Math.sin(hueP * 1.7) * (0.5 + 0.5 * inten); // 青を中心に揺れる基調色
    U.uTime.value = t; U.uTravel.value = A.travel[f]; U.uKick.value = kick; U.uSnare.value = snare; U.uHat.value = hat;
    U.uBass.value = bass; U.uMid.value = A.mid[f]; U.uInten.value = inten; U.uHue.value = hue;
    U.uBeat.value = Math.exp(-bf * 4); U.uKickAge.value = A.kickAge[f]; U.uBeatPos.value = bp;
    const ex = IS_SN ? 0 : A.excite[f];   // 派手さ: 冒頭5秒と山場のあと約3秒
    U.uAnti.value = A.kickAnti[f]; U.uGate.value = A.gate[f]; U.uExcite.value = ex; U.uIntro.value = A.intro[f];
    // 各細かさの担当距離にいる個体だけを毎フレーム集めて描く
    const tr = A.travel[f];
    for (const L of this.plantLods) {
      let n = 0;
      for (const it of L.items) {
        const zz = (((it.a[1] - tr) % A.LEN) + A.LEN) % A.LEN;
        if (zz < L.lo || zz >= L.hi) continue;
        L.aInst.array.set(it.a, n * 4); L.aInst2.array.set(it.b, n * 4); L.aWall.array.set(it.w, n * 4);
        n++;
      }
      L.g.instanceCount = n;
      L.aInst.needsUpdate = L.aInst2.needsUpdate = L.aWall.needsUpdate = true;
    }
    U.uVox.value = A.vox[f]; U.uVoxOn.value = A.voxOn[f]; U.uPitch.value = A.pitch[f];
    A.specAt(f, this.spec);
    // 植物は序盤は芽 → 中盤で茂り → サビで満開、ブレイクで一旦しぼむ
    if (IS_SN) {
      U.uFall.value = Math.min(1, curve(SN_FALL, t) + 0.12 * inten);
      U.uSnow.value = Math.max(0, curve(SN_COVER, t));
      U.uMan.value = snMan(t); U.uMelt.value = snMelt(t);
      // 70秒〜曲の終わり(89.6秒): 雪だるまが大はしゃぎで跳ね回る(70秒の大サビから、曲が終わると静まる)
      U.uFrenzy.value = sstep(70, 71.5, t) * (1 - sstep(89.6, 90.6, t));
      U.uWarm.value = sstep(30, 80, t);   // 30秒から、だんだん暖かい色が増えていく(80秒でいちばん暖かい)
    }
    U.uPlant.value = Math.min(1.25, 0.28 + sstep(2, 40, t) * 0.55 + inten * 0.5 + sstep(70, 80, t) * 0.15);

    // カメラ
    const V1 = A.SONG === 'mouth1';
    const cy = (V1 ? curve(CAM_Y_V1, t) : 4 + 6 * inten) + kick * 0.2; // v1: 時刻キーフレーム / 他: 曲の盛り上がりに追従
    // 曲がりくねる道に沿って進む: 視線は先のカーブを向き、体をバンクさせる
    U.uKickIdx.value = A.kickIdx[f];
    const road = (zz: number) => roadR(zz + A.travel[f]) - roadR(34 + A.travel[f]);
    const lookYaw = Math.atan2(road(150) * 0.75, 150);
    let pos = new THREE.Vector3(Math.sin(t * 0.21) * 1.5, cy, 0);
    let pitch = V1 ? Math.atan2(95 * (1 - sstep(18, 60, cy) * 1.15), 300) : 0.28;
    if (V1) pitch = Math.max(pitch, 0.18);
    let yaw = lookYaw;
    let roll = -0.2 * lookYaw + 0.012 * Math.sin(t * 0.4);
    let fovAdd = 0;
    if (V1) {
      // v1の流れ: 盛り上がり区間は8拍ごとにカメラをカット (拍の頭で切り替わる)
      const low = 1 - sstep(10, 22, cy);
      const cx = (Math.sin(t * 0.21) * 4 + Math.sin(t * 0.07 + 1) * 3) * (0.5 + 0.5 * low + 0.6 * (1 - low)) * 0.5 + Math.sin(t * 0.9) * 0.2 * bass;
      pos.set(cx, cy, 0);
      const preset = inten > 0.55 ? Math.floor(mulberry(Math.floor(bp / 8) * 7919 + 13)() * 5) : 0;
      if (preset === 1) { pos.set(cx * 0.5, 2.6, 0); pitch = 0.42; yaw = lookYaw * 0.6; }
      else if (preset === 2) { pos.set(-9 + cx * 0.3, 15, 0); yaw = 0.62; pitch = 0.12; roll = -0.08; }
      else if (preset === 3) { pos.set(cx, Math.max(cy, 36) + 30, 0); pitch = -0.5; yaw = lookYaw * 0.5; }
      else if (preset === 4) { pos.set(6, 8, 0); roll = 0.22; fovAdd = 10; pitch = 0.2; yaw = lookYaw * 0.5; }
    }
    const cutPulse = 0;
    this.camera.position.copy(pos);
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(pos.clone().addScaledVector(dir, 300));
    const rollDir = A.snareIdx[f] % 2 ? 1 : -1;
    this.camera.rotateZ(roll + rollDir * 0.008 * snare * (0.4 + inten));
    this.camera.fov = 58 + fovAdd + 3.5 * kick * (0.5 + inten) * (1 + (IS_SN ? 0 : 0.35 + 0.9 * ex)) + 1.2 * snare;   // キックで画面が押し寄せる(冒頭と山場は強く)
    this.camera.updateProjectionMatrix();

    // 巨大花
    const bloom = IS_V1 ? Math.min(1.15, 0.12 + inten * 1.0 + 0.12 * kick) : Math.min(1.2, 0.55 + inten * 0.55 + 0.1 * kick);
    const spinBase = t * 0.07 + cumKick[f] * 0.012;
    this.heroes.forEach((h, i) => {
      h.mat.uniforms.uBloom.value = Math.min(1.2, bloom * (1 + i * 0.05));
      h.mat.uniforms.uSpin.value = spinBase * h.spin * (1 + i * 0.6);
    });
    // 雪の結晶: 序盤に枝が伸び、盛り上がりで枝分かれが細かくなる。キックで脈打ち、ゆっくり回る
    this.flakes.forEach((fl) => {
      const u = fl.mat.uniforms;
      u.uGrow.value = fl.grow * (0.45 + 0.55 * sstep(0, 14, t)) * (1 + 0.06 * kick + 0.04 * bass);
      u.uDetail.value = 1.2 + 1.5 * sstep(4, 30, t) + 1.3 * inten;
      u.uSpin.value = spinBase * 0.6 * fl.spin;
    });
    this.heroGroup.rotation.z = Math.sin(t * 0.05) * 0.12;
    this.heroGroup.scale.setScalar(HERO_SCALE * (1 + 0.05 * kick));
    const hd = new THREE.Vector3().subVectors(HERO_POS, pos).normalize();
    this.sky.uniforms.uHeroDir.value.copy(hd);
    this.sky.uniforms.uKal.value = IS_SN ? 0 : Math.floor(bar / 4) % 4;   // 雪: 空の曼荼羅も6回対称のまま
    this.ground.uniforms.uCamPos.value.set(pos.x, 0, 0);

    // ポスト
    // 万華鏡の曼荼羅は2小節(8拍)ぶん続く: 16拍の後半の8拍、ゆっくり出入り
    const ph8 = ((bp / 8) % 1 + 1) % 1;
    const kalOn = (inten > 0.5 ? 1 : 0) * (Math.floor(bp / 8) % (IS_SN ? 4 : 2) === (IS_SN ? 3 : 1) ? sstep(0, 0.2, ph8) * sstep(1, 0.8, ph8) : 0);   // 雪: 32拍に8拍だけ
    const dropHit = V1 ? (t >= 72 && t < 72.4 ? 0.6 * (1 - (t - 72) / 0.4) : t >= 100 && t < 100.35 ? 0.6 * (1 - (t - 100) / 0.35) : 0) : 0.6 * A.dropFlash[f];
    const P = this.post.uniforms;
    {
      const sp = new THREE.Vector3().copy(HERO_POS).project(this.camera);
      P.uSun.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
      P.uSunVis.value = sp.z < 1 ? Math.max(0, 1 - Math.max(Math.abs(sp.x), Math.abs(sp.y)) * 0.8) : 0;
    }
    P.uKal.value = IS_SN ? SN_KAL.env[f] : kalOn;
    P.uDraw.value = IS_SN ? SN_KAL.draw[f] : 0;
    P.uFScale.value = IS_SN ? SN_KAL.scale[f] : 1; P.uCover.value = IS_SN ? SN_KAL.cover[f] : 0; P.uFlash.value = Math.max(0.08 * snare * inten, dropHit * 0.4);
    P.uZoom.value = 0.012 * kick * (0.35 + inten) + 0.005 * snare;
    this.bloom.strength = IS_SN ? 0.55 + 0.1 * kick : 0.36 + 0.3 * kick + 0.18 * inten + 0.3 * ex;
    this.bloom.threshold = IS_SN ? 1.25 : 0.8; this.bloom.radius = IS_SN ? 0.55 : 0.75;   // 雪: にじみはイルミネーションと結晶の明るい所だけ
    const t0 = performance.now();
    this.composer.render();
    if (this.timing) { const gl = this.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }
    if (this.timing) console.log('FRAMEMS', f, Math.round(performance.now() - t0));
  }

  dispose() { this.composer.dispose(); this.renderer.dispose(); }
}
