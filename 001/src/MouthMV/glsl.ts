import {SONG} from './audio';
/** 'snow' の色彩設計: 虹色と色相の回転をやめ、冬の夜の青〜白のパレットに固定する */
export const SNOWPAL = SONG === 'snow';
/** 色を返す関数。通常は虹色。'snow' では 深い藍 #0A2A52 → 氷の青 #7FB8E6 → アイスブルー #A8D8F0 → 雪白 #EEF6FF → シルバーグレー の帯に置き換え、
 * 赤・緑・マゼンタ・橙は一部(約3割の強さ)だけ残す */
const RAINBOW = SNOWPAL ? `
vec3 rainbowO(float h){vec3 c=0.5+0.5*cos(6.28318*(h+vec3(0.0,0.33,0.67))); c = c*c*(1.4-0.4*c)*1.25; c.g *= (1.0 - 0.6*c.r)*0.92; return c;}
vec3 rainbow(float h){
  float t = fract(h)*5.0;
  vec3 c0 = vec3(0.039,0.165,0.322), c1 = vec3(0.498,0.722,0.902), c2 = vec3(0.659,0.847,0.941), c3 = vec3(0.933,0.965,1.0), c4 = vec3(0.70,0.74,0.80);
  float f = fract(t); f = f*f*(3.0-2.0*f);
  vec3 p = t < 1.0 ? mix(c0,c1,f) : t < 2.0 ? mix(c1,c2,f) : t < 3.0 ? mix(c2,c3,f) : t < 4.0 ? mix(c3,c4,f) : mix(c4,c1,f);
  // uWarm(30秒から少しずつ0→1): 青白の帯が、琥珀・ローズ・クリームの暖かい帯へ寄っていき、色の差し色も増える
  vec3 w0 = vec3(0.30,0.12,0.16), w1 = vec3(0.95,0.55,0.32), w2 = vec3(1.0,0.80,0.52), w3 = vec3(1.0,0.93,0.80), w4 = vec3(0.85,0.70,0.66);
  vec3 pw = t < 1.0 ? mix(w0,w1,f) : t < 2.0 ? mix(w1,w2,f) : t < 3.0 ? mix(w2,w3,f) : t < 4.0 ? mix(w3,w4,f) : mix(w4,w1,f);
  p = mix(p, pw, uWarm*0.8);
  float acc = smoothstep(0.84 - 0.22*uWarm, 0.95 - 0.12*uWarm, fract(h*2.618 + 0.31))*0.8;
  return mix(p*0.9, rainbowO(h), acc);
}` : `
vec3 rainbow(float h){vec3 c=0.5+0.5*cos(6.28318*(h+vec3(0.0,0.33,0.67))); c = c*c*(1.4-0.4*c)*1.25; c.g *= (1.0 - 0.6*c.r)*0.92; return c;}`;
/** 共有GLSL: ユニフォーム・ノイズ・虹パレット・ビルの挙動(ビルと植物で同一計算) */
export const COMMON = /* glsl */ `
uniform float uTime, uTravel, uLen, uKick, uSnare, uHat, uBass, uMid, uInten, uHue, uBeat, uKickAge, uBeatPos, uKickIdx, uBend, uVox, uVoxOn, uPitch, uRoadAmp, uExtras, uSnow, uWarm;
uniform float uFx, uAnti, uGate, uExcite, uIntro, uReact;   // uReact: 音への反応の強さ(雪版は1.6)   // 大げさな動き(雪版は uFx=0 で無効)
uniform vec2 uMand;
uniform float uSpec[16];
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
${RAINBOW}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float roadR(float w){ float L=uLen; return uRoadAmp*(34.0*sin(6.2832*w/L) + 12.0*sin(12.5664*w/L + 1.3)); }
float roadX(float zz){ return roadR(zz+uTravel) - roadR(34.0+uTravel); }
float specAt(float i){
  return uSpec[int(i)];
}
`;

/** ビル(インスタンス)の位置・高さ。イコライザーとして上下する */
export const BLDG_VERT = /* glsl */ `
attribute vec4 aInst;   // x, z0, width, hmax
attribute vec4 aInst2;  // id, depth, band, lane
struct Bd { vec3 base; float h; float zz; float rise; float sp; float sq; };
Bd bldg(){
  Bd b;
  float zz = mod(aInst.y - uTravel, uLen);
  b.zz = zz;
  b.rise = smoothstep(uLen, uLen*0.55, zz);
  b.sp = specAt(aInst2.z);
  float side = sign(aInst.x);
  float alt = mod(uKickIdx, 2.0)*2.0 - 1.0;                 // キックごとに左右交互
  float stomp = uKick*(0.35 + 0.65*step(0.0, side*alt));
  float wave = pow(0.5+0.5*cos(6.2832*(uBeatPos*0.5 - b.zz/150.0)), 4.0); // 拍ごとに手前へ走る波
  float eq = pow(clamp(b.sp, 0.0, 1.3), 1.3);
  float hop = uSnare*step(0.5, h11(aInst2.x*13.0));
  float g = mix(1.0, uGate, uFx);                              // 静かな所ではEQと跳ねを絞る(キックの踏み込みは残す)
  float ex = uExcite*uFx;
  // キックの衝撃波: 手前(zz=0)から道を走り、波面が届いたビルから順に跳ね上がる
  float front = uKickAge*7.0;
  float shock = exp(-pow(zz - front, 2.0)/800.0)*exp(-uKickAge/16.0)*step(uKickAge, 60.0)*uFx;
  float dyn = 1.45*eq*(0.55+0.7*uInten)*g + 0.85*stomp + 0.6*wave*(0.25+uInten) + 0.5*hop*g
            + 1.6*shock*(0.6 + 0.9*ex);
  dyn *= 1.0 + uFx*(0.15 + 0.85*ex);                          // ふだんも1.15倍、冒頭と山場は最大2倍
  float m = 0.16 + 0.28*uInten + dyn*uReact;
  float anti = uAnti*uFx;
  b.h = aInst.w*min(m, 2.2 + 1.0*uFx + 0.8*(uReact - 1.0))*b.rise*(1.0 - 0.30*anti)*mix(1.0, uIntro, uFx);   // 拍の直前に30%沈む(溜め)
  b.sq = 1.0 + 0.18*anti;                                    // 沈むときに幅が18%膨らむ
  b.base = vec3(aInst.x + roadX(zz), 0.0, 34.0 - zz);
  return b;
}
`;

export const BUILDING_VERT = /* glsl */ `
${COMMON}
${BLDG_VERT}
attribute float aTier;
varying vec3 vW; varying vec3 vN; varying vec3 vP; varying vec4 vI; varying vec2 vS;
void main(){
  Bd b = bldg();
  vec3 p = position;
  // 塔の段(セットバック)と尖塔: 建物ごとに形が変わる
  float flag = step(0.5, h11(aInst2.x*5.3)), flag2 = step(0.55, h11(aInst2.x*8.1));
  float sc = aTier < 0.5 ? 1.0 : (aTier < 1.5 ? mix(1.0, 0.78, flag) : (aTier < 2.5 ? mix(1.0, 0.54, flag) : 0.07*flag2));
  vec3 w = vec3(b.base.x + p.x*aInst.z*sc*b.sq, p.y*b.h, b.base.z + p.z*aInst2.y*sc*b.sq);
  vW = w; vN = normal; vP = position; vI = vec4(aInst2.x, b.zz, b.sp, b.h); vS = vec2(aInst.z*sc, aInst2.y*sc);
  gl_Position = projectionMatrix*viewMatrix*vec4(w,1.0);
}`;

export const BUILDING_FRAG = /* glsl */ `
${COMMON}
varying vec3 vW; varying vec3 vN; varying vec3 vP; varying vec4 vI; varying vec2 vS;
float carpet(vec2 c){
  for(int i=0;i<4;i++){ vec2 m=mod(floor(c),3.0); if(m.x==1.0&&m.y==1.0) return 0.0; c=floor(c/3.0); }
  return 1.0;
}
void main(){
  vec3 N = normalize(vN);
  float id = vI.x, sp = vI.z;
  vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
  vec3 hueC = rainbow(id*0.173 + uHue);
  vec3 col = hueC*0.03 + vec3(0.015,0.01,0.045);
  float edgeGlow = 0.0;
  if (N.y > 0.5) {
    // 屋上: ネオンの縁取り + 同心の幾何パターン
    vec2 q = vP.xz; float e = min(0.5-abs(q.x), 0.5-abs(q.y)) ;
    float ew = min((0.5-abs(q.x))*vS.x, (0.5-abs(q.y))*vS.y);
    edgeGlow = exp(-ew*2.2);
    float grid = smoothstep(0.06,0.0,abs(fract(ew*0.35)-0.5)-0.44);
    col += rainbow(id*0.31+uHue+ew*0.05)*(edgeGlow*0.5 + grid*0.05*(0.4+uInten))*smoothstep(260.0,60.0,dist);
    if (uSnow > 0.001) {   // 屋上に積もる雪 (縁のネオンは雪越しに少し残る)
      float nn = h21(floor(vW.xz*1.5)) * 0.15;
      vec3 sc = mix(vec3(0.56,0.66,0.86), vec3(0.86,0.80,0.74), uWarm*0.5)*(0.8+nn) + rainbow(uHue+id*0.2)*0.06;
      col = mix(col, sc, clamp(uSnow*1.1, 0.0, 0.9)) + rainbow(id*0.31+uHue)*edgeGlow*0.25*uSnow;
    }
  } else if (abs(N.y) < 0.5) {
    float faceW = abs(N.x) > 0.5 ? vS.y : vS.x;
    float u = ((abs(N.x) > 0.5 ? vP.z*sign(N.x) : -vP.x*sign(N.z)) + 0.5) * faceW;
    float v = vW.y;
    vec2 cs = vec2(1.25, 2.1);
    vec2 cell = floor(vec2(u/cs.x + id*3.0, v/cs.y));
    vec2 f = fract(vec2(u/cs.x + id*3.0, v/cs.y));
    float car = carpet(cell);
    float r = h21(cell + id*7.13);
    // 構造: 窓枠・桟・敷居・床スラブ・柱・汚れ
    float outer = smoothstep(0.10,0.15,f.x)*smoothstep(0.90,0.85,f.x)*smoothstep(0.12,0.17,f.y)*smoothstep(0.88,0.83,f.y);
    float winI = smoothstep(0.18,0.23,f.x)*smoothstep(0.82,0.77,f.x)*smoothstep(0.20,0.25,f.y)*smoothstep(0.80,0.75,f.y);
    float frameM = clamp(outer - winI, 0.0, 1.0);
    float mull = (smoothstep(0.035,0.0,abs(f.x-0.5)-0.012) + step(0.62,h21(cell+id*3.7))*smoothstep(0.03,0.0,abs(f.y-0.52)-0.012))*winI;
    float win = winI*(1.0-0.85*mull);
    float sill = smoothstep(0.05,0.0,abs(f.y-0.11)-0.02);
    float slab = smoothstep(0.07,0.0,f.y);
    float pil = step(mod(cell.x,4.0),0.5);
    float grime = 0.7 + 0.3*h21(floor(vec2(u,v)*3.0)+id);
    float ao = 0.5 + 0.5*smoothstep(0.0, 6.0, v);
    col += hueC*0.09*pil*grime*ao;
    col += rainbow(id*0.3+uHue+0.2)*frameM*0.26*ao*smoothstep(240.0,30.0,dist);
    col += vec3(0.5,0.6,0.95)*sill*0.14*ao*smoothstep(160.0,20.0,dist);
    col *= 1.0 - 0.45*slab;
    // 窓の敷居と床スラブの上に積もる雪
    float ledge = smoothstep(0.05,0.0,abs(f.y-0.14)-0.02) + smoothstep(0.035,0.0,abs(f.y-0.015));
    col = mix(col, vec3(0.55,0.65,0.85)*(0.6+0.4*ao), clamp(uSnow*ledge*smoothstep(200.0,20.0,dist), 0.0, 0.8));
    col *= 0.85 + 0.15*grime;
    ${SNOWPAL ? 'col *= 0.3;   // 雪: 壁は濃紺のシルエットに' : ''}
    float nf = ${SNOWPAL ? '0.3' : '1.0'};
    float wave = 0.5+0.5*sin(cell.y*0.42 - uTime*2.4 + id*2.0 + cell.x*0.7);
    float lit = step(${SNOWPAL ? '0.12 - 0.12*uInten' : '0.40 - 0.22*uInten'}, r*0.9 + wave*0.35 - 0.1);   // 雪: ほとんどの部屋に明かり
    vec3 wc = rainbow(id*0.37 + cell.y*0.03 + r*0.12 + uHue);
    ${SNOWPAL ? `float wr = h21(cell*1.7 + id*5.3);
    wc = mix(vec3(0.78,0.88,1.0), vec3(0.55,0.75,0.95), r);                                // 窓明かり: 白〜淡い青が基本
    wc = mix(wc, rainbowO(id*0.37 + cell.y*0.03 + r*0.5)*1.05, step(0.64, wr));                // 3割ほどは赤・緑・マゼンタ・橙の色の窓
    wc = mix(wc, vec3(1.0,0.78,0.48), step(0.9, wr) + step(wr, 0.64)*step(h21(cell*3.1 + id), 0.75*uWarm));   // 暖色の窓は、後半ほど増える(1割→約6割)。色の窓はそのまま                                     // 1割は暖色` : ''}
    float glass = 0.55 + 0.9*(1.0-f.y);
    col += rainbow(uHue+0.62+v*0.004)*win*car*0.085*glass;
    col += wc*win*car*glass*(0.05 + 1.1*lit*(0.55+sp*0.9+uHat*0.4)*(0.6+0.8*r))*${SNOWPAL ? '1.45' : '1.0'};   // 雪: 室内を明るく
    // フラクタル(シェルピンスキーカーペット)の穴 = 発光パネル
    float hole = (1.0-car);
    float stripes = 0.5+0.5*sin(v*1.6 - uTime*5.0 + u*0.9);
    vec3 pc = rainbow(v*0.012 + id*0.2 + uHue*1.0 + stripes*0.15);
    col += pc*hole*win*(0.12 + 0.55*stripes)*(0.5+uInten)*${SNOWPAL ? '0.4' : '1.0'};
    // ネオン看板: 帯域ごとのイコライザーが走る広告板 (声の出だしで一斉に光る)
    if (uExtras > 0.5 && h11(id*11.7) > 0.58 && v < vI.w*0.7) {
      float su = u/faceW; float sv = (v - 5.0)/7.0;
      if (su > 0.16 && su < 0.84 && sv > 0.0 && sv < 1.0) {
        float barsN = floor(su*16.0); float bf2 = fract(su*16.0);
        float bh = specAt(mod(barsN, 16.0))*0.85 + 0.12 + 0.35*uVoxOn*h11(barsN + id*7.0);
        float on = step(sv, bh)*smoothstep(0.0,0.12,bf2)*smoothstep(1.0,0.88,bf2);
        vec3 sc = rainbow(id + barsN*0.06 + uHue + sv*0.2);
        float edgeS = smoothstep(0.03,0.0,min(min(su-0.16, 0.84-su)*3.0, min(sv, 1.0-sv)*2.0 ));
        col = mix(col*0.25, sc*(0.9 + 0.8*uBeat + 0.6*uVoxOn), on) + rainbow(uHue+id)*edgeS*0.7;
      }
    }
    // キックで駆け上がる光のリング
    float sweepY = uKickAge*7.0;
    float sw = exp(-pow((v - sweepY)*0.09,2.0));
    col += rainbow(v*0.01+uHue+0.3)*sw*(0.05+0.55*uKick)*(0.5+0.5*car)*step(uKickAge, 40.0)*nf;
    // 縦のコーナーネオン + 階層ライン
    float de = min(u, faceW-u);
    col += rainbow(id*0.37+uHue+0.5)*exp(-de*2.5)*(0.45+0.95*sp)*nf;
    float fl = abs(fract(v/14.0)-0.5);
    col += rainbow(v*0.01+id+uHue)*smoothstep(0.47,0.5,fl)*0.35*(0.4+uInten)*nf;
  } else {
    col = vec3(0.0);
  }
  float rim = pow(1.0-max(dot(N,V),0.0), 3.0);
  col += rainbow(uHue+dist*0.003)*rim*${SNOWPAL ? '0.04' : '0.10'};
  // フォグ(加算ヘイズ)
  float fg = 1.0-exp(-dist*0.0046);
  vec3 fogC = rainbow(uHue+0.55+dist*0.0006)*(0.08+0.10*uInten) + vec3(0.015,0.0,0.055);
  col = mix(col, fogC, fg);
  gl_FragColor = vec4(min(col, vec3(1.8)),1.0);
}`;

export const GROUND_VERT = /* glsl */ `
varying vec3 vW;
uniform vec3 uCamPos;
void main(){ vec3 w = position + vec3(0.0,0.0,uCamPos.z); w.x += uCamPos.x; vW=w; gl_Position = projectionMatrix*viewMatrix*vec4(w,1.0); }`;

export const GROUND_FRAG = /* glsl */ `
${COMMON}
varying vec3 vW;
void main(){
  vec3 V = cameraPosition - vW; float dist = length(V);
  float z = vW.z + uTravel;                 // 流れる座標
  float zg = max(34.0 - vW.z, 0.0);
  float x = vW.x - roadX(zg);
  vec3 col = vec3(0.02,0.014,0.055)*(0.8+0.4*h21(floor(vec2(x*4.0, z*4.0))));
  // 道路 (ストリート幅14)
  float road = smoothstep(15.0,14.0,abs(x));
  // レーン線(虹) + 横断バー
  float lane = exp(-pow((abs(x)-6.0)*1.3,2.0)) + exp(-pow(x*1.3,2.0))*step(0.5,fract(z*0.05));
  float bars = smoothstep(0.04,0.0,abs(fract(z/12.0)-0.5)-0.46);
  vec3 lc = rainbow(z*0.004 + uHue + abs(x)*0.02);
  col += lc*(lane*0.9 + bars*0.4)*(0.55+0.8*uInten)*road + lc*road*0.04;
  // 縁石・歩道タイル
  float curb = smoothstep(0.28,0.0,abs(abs(x)-15.3)-0.18);
  col += rainbow(uHue+z*0.003+0.2)*curb*(0.5+0.7*uInten);
  float walk = step(15.5,abs(x))*step(abs(x),26.0);
  float tile = smoothstep(0.04,0.0,abs(fract(x/2.0)-0.5)-0.46)+smoothstep(0.04,0.0,abs(fract(z/2.0)-0.5)-0.46);
  col += rainbow(uHue+0.1)*walk*tile*0.06*(0.4+uInten);
  // 全域のネオングリッド
  float gx = smoothstep(0.05,0.0,abs(fract(x/10.0)-0.5)-0.46);
  float gz = smoothstep(0.05,0.0,abs(fract(z/10.0)-0.5)-0.46);
  col += rainbow(uHue+z*0.002)*max(gx,gz)*0.12;
  // 積もる雪: 歩道と路肩から白くなり、車道は轍(わだち)を残す。ネオンの線は雪越しに透ける
  if (uSnow > 0.001) {
    vec2 sp = vec2(x, z);
    float n1 = h21(floor(sp*0.35)); float n2 = h21(floor(sp*0.35)+vec2(1.0,0.0)); float n3 = h21(floor(sp*0.35)+vec2(0.0,1.0)); float n4 = h21(floor(sp*0.35)+vec2(1.0,1.0));
    vec2 ff = fract(sp*0.35); ff = ff*ff*(3.0-2.0*ff);
    float nz = mix(mix(n1,n2,ff.x), mix(n3,n4,ff.x), ff.y);
    float sideM = smoothstep(9.0, 15.5, abs(x));
    float track = exp(-pow((abs(abs(x)-3.2)-0.0)*0.9, 2.0)) + exp(-pow((abs(abs(x)-9.6))*0.9, 2.0));
    float cover = ${SNOWPAL ? `clamp((uSnow*(0.15 + 1.0*sideM) - 0.25 + nz*0.5)*1.6, 0.0, 1.0)*0.8` : `clamp((uSnow*(0.75 + 0.55*sideM) - 0.25 + nz*0.5)*1.6, 0.0, 1.0)*(1.0 - 0.75*track*(1.0-sideM))`};
    vec3 sc = mix(vec3(0.42,0.52,0.80), vec3(0.78,0.70,0.64), uWarm*0.5)*(0.78 + 0.22*nz) + rainbow(uHue + z*0.003 + nz*0.3)*0.08;   // 雪にも街の暖かい光が映る
    float lit = lane*0.9 + bars*0.4 + curb;
    col = mix(col, sc + lc*lit*0.25*(0.55+0.8*uInten), cover*0.92);
    vec2 gq = sp*9.0; float gr = h21(floor(gq));
    col += vec3(0.9,0.95,1.0)*step(0.993, gr)*smoothstep(0.4,0.0,length(fract(gq)-0.5))*(0.5+0.5*sin(uTime*7.0+gr*50.0))*cover*smoothstep(90.0,10.0,dist);
  }
  ${SNOWPAL ? `{
    // 濡れた冬のアスファルト/薄い氷: 街路樹の電球と窓明かりが、ぼんやり縦に伸びて映る
    float wet = smoothstep(16.0, 13.0, abs(x));
    vec3 Vd = normalize(cameraPosition - vW);
    float fres = pow(1.0 - abs(Vd.y), 4.0);
    float far = smoothstep(220.0, 15.0, dist);
    float led = exp(-pow((abs(x) - 13.5)*0.45, 2.0))*(0.55 + 0.45*sin(z*0.8 + uTime*0.3));
    float win = exp(-pow((abs(x) - 11.0)*0.18, 2.0))*(0.5 + 0.5*h21(floor(vec2(sign(x), z*0.35))));
    col = mix(col, vec3(0.012,0.04,0.085), wet*0.6);
    col += (vec3(1.0,0.85,0.54)*led*0.16 + vec3(0.5,0.72,0.9)*win*0.08 + vec3(0.06,0.14,0.26)*fres*0.7)*wet*far;
    vec2 ice = vec2(x, z)*1.3; col += vec3(0.66,0.85,0.94)*smoothstep(0.82, 1.0, h21(floor(ice)))*0.05*wet*far;
  }` : ''}
  // キックの衝撃波リップル
  float rr = uKickAge*5.5;
  float d2 = length(vec2(x, vW.z - 0.0));
  col += rainbow(d2*0.01+uHue)*exp(-pow((d2-rr)*0.18,2.0))*0.7*step(uKickAge,50.0)*(1.0-uKickAge/60.0);
  // フォグ
  float fg = 1.0-exp(-dist*0.0046);
  vec3 fogC = rainbow(uHue+0.55+dist*0.0006)*(0.08+0.10*uInten) + vec3(0.015,0.0,0.055);
  col = mix(col, fogC, fg);
  gl_FragColor = vec4(min(col, vec3(1.6)),1.0);
}`;

export const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main(){ vDir = position; gl_Position = projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.0); gl_Position.z = gl_Position.w*0.9999; }`;

export const SKY_FRAG = /* glsl */ `
${COMMON}
varying vec3 vDir;
uniform vec3 uHeroDir;
uniform float uKal;
float h31(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
float n3(vec3 p){
  vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  float a=h31(i), b=h31(i+vec3(1,0,0)), c=h31(i+vec3(0,1,0)), d=h31(i+vec3(1,1,0));
  float e=h31(i+vec3(0,0,1)), g=h31(i+vec3(1,0,1)), h=h31(i+vec3(0,1,1)), k=h31(i+vec3(1,1,1));
  return mix(mix(mix(a,b,f.x),mix(c,d,f.x),f.y), mix(mix(e,g,f.x),mix(h,k,f.x),f.y), f.z);
}
float fbm(vec3 p){ float a=0.5,s=0.0; for(int i=0;i<5;i++){ s+=a*n3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=0.5; } return s; }

// サイケなペイズリー(曲がった涙形 + 同心の縁取り + ドット)
float sdTear(vec2 q){
  float head = length(q - vec2(0.0, 0.32)) - 0.5;
  float w = 0.5*clamp((q.y + 1.0)/1.32, 0.0, 1.0);
  float tail = max(abs(q.x) - w, max(-1.0 - q.y, q.y - 0.32));
  float k = 0.12; float h = clamp(0.5 + 0.5*(tail-head)/k, 0.0, 1.0);
  return mix(tail, head, h) - k*h*(1.0-h);
}
vec4 paisleyLayer(vec3 d, float scale, float speed, float seed){
  if (d.y < 0.02) return vec4(0.0);
  vec2 uvp = d.xz/(d.y + 0.28)*scale + vec2(uTime*speed, uTime*speed*0.35);
  vec2 id = floor(uvp); vec2 f = fract(uvp)*2.0 - 1.0;
  float r1 = h21(id + seed), r2 = h21(id*1.7 + seed + 9.0);
  if (r1 < 0.3 - 0.22*uVox) return vec4(0.0);          // 声が出ると雲(ペイズリー)が増える
  float a = r2*6.2832 + uTime*0.15*(r1-0.5);
  vec2 q = rot(a)*f*1.25/(1.0 + 0.3*uVoxOn);
  q += 0.12*(0.3+uBass+uMid*0.6+0.9*uVoxOn)*vec2(sin(q.y*4.0 + uTime*2.2), cos(q.x*4.0 + uTime*1.9)); // 音で歪む
  q.x += 0.45*(q.y*q.y - 0.25)*(r2 > 0.5 ? 1.0 : -1.0);                                     // 先端が巻く
  float dd = sdTear(q);
  float body = smoothstep(0.03, -0.03, dd);
  float ring = smoothstep(0.035, 0.0, abs(dd + 0.14) - 0.012) + smoothstep(0.03, 0.0, abs(dd + 0.32) - 0.01)*0.8;
  float dots = smoothstep(0.1, 0.07, length(fract(q*5.0) - 0.5))*smoothstep(-0.2, -0.4, dd)*step(dd, -0.4)*0.0 + smoothstep(0.16, 0.12, length(fract(q*4.0 + 0.5) - 0.5))*step(dd, -0.45)*step(-0.9, dd);
  float hue = uHue + r1*0.6 + dd*0.7 + id.x*0.07 + uPitch*0.3*uVox;
  vec3 c = rainbow(hue)*(0.35 + 0.5*body) + rainbow(hue + 0.33)*ring*0.9 + rainbow(hue+0.6)*dots*0.7;
  float fade = smoothstep(0.02, 0.22, d.y)*smoothstep(1.0, 0.45, d.y);
  return vec4(c*body*fade, body*fade*0.85);
}
void main(){
  vec3 d = normalize(vDir);
  vec3 hc = normalize(uHeroDir);
  vec3 rt = normalize(cross(hc, vec3(0.0,1.0,0.0)));
  vec3 up2 = cross(rt, hc);
  float cz = dot(d,hc);
  vec2 q = vec2(dot(d,rt), dot(d,up2)) / max(cz, 0.2);
  float el = d.y;
  // 星雲 (ドメインワープしたfbm)
  vec3 q3 = d*2.4 + vec3(0.0,0.0,uTime*0.025);
  vec3 wv = vec3(fbm(q3*1.4+uTime*0.03), fbm(q3*1.4+7.1), fbm(q3*1.4+3.3));
  float w = fbm(q3 + 1.6*wv);
  vec3 neb = rainbow(uHue + w*0.55 + el*0.2)*pow(w,2.4)*2.2;
  vec3 col = mix(vec3(0.004,0.0,0.03), rainbow(uHue+0.62)*0.12, smoothstep(0.9,-0.1,el));
  col += neb*(0.45+0.4*uInten)*smoothstep(-0.15,0.45,el)*${SNOWPAL ? '0.22' : '1.0'};
  ${SNOWPAL ? 'col = mix(col, vec3(0.024,0.102,0.20), 0.35);   // 雪: 澄んだ深い夜の藍 #061A33' : ''}
  // 地平線のグロー
  float hor = exp(-pow(el*5.0,2.0));
  col += vec3(1.0,0.55,0.28)*hor*0.4*uWarm;
  col = mix(col, col*vec3(1.25,0.95,0.80) + vec3(0.06,0.02,0.0), uWarm*0.6);   // 後半: 地平線に暖かい街明かりのにじみ
  col += rainbow(uHue + 0.15 + atan(d.x,-d.z)*0.1)*hor*(0.26+0.28*uInten+0.2*uKick);
  // 曼荼羅フラクタル (巨大花の背後に広がるKali集合 + 万華鏡フォールド)
  float seg = 6.2831853/(6.0 + 2.0*floor(uKal));
  float r = length(q);
  float a = atan(q.y,q.x) + uTime*0.05;
  a = abs(mod(a,seg)-seg*0.5);
  vec2 p = r*vec2(cos(a),sin(a))*(1.5 - 0.2*uKick);
  vec2 c = vec2(0.86+0.06*sin(uTime*0.13), 0.46+0.05*cos(uTime*0.17));
  float trap = 1e3, trap2 = 1e3; vec2 z = p;
  for(int i=0;i<9;i++){
    float m = max(dot(z,z), 1e-3);
    z = abs(z)/m - c;
    trap = min(trap, abs(z.x*0.9 + z.y*0.4));
    trap2 = min(trap2, length(z));
  }
  float lines = exp(-trap*4.0), web = exp(-trap2*1.6);
  vec3 mand = rainbow(trap2*0.6 + r*0.35 + uHue*1.5)*(lines*1.1 + web*0.35);
  float mmask = smoothstep(2.8, 0.6, r)*step(0.0, cz);
  col += mand*mmask*(uMand.x + uMand.y*uInten)*${SNOWPAL ? '0.45' : '1.0'};
  float ring = exp(-pow((fract(r*2.2 - uTime*0.15)-0.5)*8.0,2.0));
  col += rainbow(r + uHue)*ring*0.12*(0.4+uInten)*mmask;
  // ペイズリーの雲 (2層のパララックス)
  for (int i=0;i<2;i++){
    vec4 pc = paisleyLayer(d, i==0 ? 1.05 : 1.9, i==0 ? 0.03 : 0.055, float(i)*31.0);
    col = mix(col, pc.rgb*(0.75+0.35*uInten+0.3*uKick+0.5*uVoxOn), pc.a*${SNOWPAL ? '0.3' : '1.0'});
  }
  // 星
  vec3 sd = floor(d*230.0); float sr = h21(sd.xy+sd.z*17.0);
  col += vec3(1.0)*step(0.9985,sr)*(0.5+0.5*sin(uTime*3.0+sr*60.0))*smoothstep(0.0,0.3,el);
  gl_FragColor = vec4(min(col, vec3(2.0)),1.0);
}`;
