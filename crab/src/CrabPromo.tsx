import React from 'react';
import {AbsoluteFill, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing} from 'remotion';

const FPS = 30;
export const DURATION = 10 * FPS;
const FONT = '"Dela Gothic One", "Noto Sans JP", sans-serif';

// 背景: ぼかし全面 + 本体(ケンバーンズ)
const Shot: React.FC<{src: string; from: number; dur: number; fit: 'contain' | 'cover'; pos?: string; z0: number; z1: number; px?: number}> = ({src, from, dur, fit, pos = '50% 50%', z0, z1, px = 0}) => {
  const frame = useCurrentFrame();
  const t = frame - from;
  const z = interpolate(t, [0, dur], [z0, z1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const fadeIn = interpolate(t, [0, 6], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <Sequence from={from} durationInFrames={dur + 6} layout="none">
      <AbsoluteFill style={{opacity: fadeIn}}>
        <Img src={staticFile(src)} style={{position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(40px) brightness(0.55)', transform: 'scale(1.3)'}} />
        <Img src={staticFile(src)} style={{position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: fit, objectPosition: pos, transform: `scale(${z}) translateX(${px * (t / dur)}px)`}} />
      </AbsoluteFill>
    </Sequence>
  );
};

const Pop: React.FC<{delay: number; children: React.ReactNode}> = ({delay, children}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const s = spring({frame: frame - delay, fps, config: {damping: 11, stiffness: 160}});
  return <div style={{transform: `scale(${0.4 + 0.6 * s}) translateY(${(1 - s) * 60}px)`, opacity: Math.min(1, s * 2)}}>{children}</div>;
};

const stroke = (w: number, c: string) => ({WebkitTextStroke: `${w}px ${c}`, paintOrder: 'stroke fill'} as React.CSSProperties);

const Catch: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const out = interpolate(frame, [158, 162], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const early = interpolate(frame, [126, 130], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  // うまい！ 叩きつけ
  const sl = spring({frame: frame - 132, fps, config: {damping: 8, stiffness: 240, mass: 0.7}});
  const shake = frame >= 133 && frame < 148 ? Math.sin(frame * 3.3) * (148 - frame) * 1.2 : 0;
  const flash = interpolate(frame, [132, 135, 144], [0, 0.7, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill style={{opacity: out}}>
      <AbsoluteFill style={{background: 'linear-gradient(to top, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0) 55%)'}} />
      <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 200, opacity: early}}>
        <Pop delay={6}>
          <div style={{fontFamily: FONT, fontSize: 132, color: '#ffd400', letterSpacing: 2, ...stroke(16, '#7a0d00'), textShadow: '0 10px 0 #4a0800, 0 0 30px rgba(0,0,0,.8)'}}>訳アリのカニ！</div>
        </Pop>
        {frame >= 57 && (
          <Pop delay={57}>
            <div style={{display: 'flex', alignItems: 'baseline', justifyContent: 'center', marginTop: 20, fontFamily: FONT, color: '#fff', whiteSpace: 'nowrap', ...stroke(14, '#c1121f'), textShadow: '0 8px 0 #5a0008, 0 0 30px rgba(0,0,0,.8)'}}>
              <span style={{fontSize: 96}}>だけど</span>
              <span style={{fontSize: 210, color: '#ffd400', margin: '0 6px', ...stroke(16, '#c1121f')}}>L3</span>
              <span style={{fontSize: 96}}>サイズ！</span>
            </div>
          </Pop>
        )}
      </AbsoluteFill>
      {frame >= 132 && (
        <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', transform: `translate(${shake}px, ${-shake * 0.6}px)`}}>
          <div style={{transform: `rotate(-5deg) scale(${3 - 2 * sl})`, fontFamily: FONT, fontSize: 330, color: '#ff2a1a', letterSpacing: 0, whiteSpace: 'nowrap', ...stroke(26, '#fff'), textShadow: '0 16px 0 #7a0000, 0 0 70px rgba(255,210,0,.95)'}}>うまい！</div>
        </AbsoluteFill>
      )}
      <AbsoluteFill style={{background: '#fff', opacity: flash}} />
    </AbsoluteFill>
  );
};

const Finale: React.FC = () => {
  const frame = useCurrentFrame(); // Sequence内ローカル(162〜)
  const {fps} = useVideoConfig();
  const slam = spring({frame: frame - 2, fps, config: {damping: 8, stiffness: 220, mass: 0.8}});
  const scale = 3 - 2 * slam;
  const flash = interpolate(frame, [2, 5, 16], [0, 0.9, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const shake = frame >= 4 && frame < 20 ? Math.sin(frame * 3.1) * (20 - frame) * 1.4 : 0;
  const pulse = 1 + 0.02 * Math.sin(Math.max(0, frame - 30) / 4);
  const rays = interpolate(frame, [0, 140], [0, 40]);
  const bandIn = interpolate(frame, [0, 10], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const s2 = spring({frame: frame - 54, fps, config: {damping: 9, stiffness: 200, mass: 0.8}});
  const flash2 = interpolate(frame, [54, 57, 66], [0, 0.6, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const shake2 = frame >= 56 && frame < 70 ? Math.sin(frame * 3.7) * (70 - frame) * 1.0 : 0;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background: 'radial-gradient(circle at 50% 50%, rgba(0,0,0,0.25), rgba(0,0,0,0.85))'}} />
      <AbsoluteFill style={{background: `repeating-conic-gradient(from ${rays}deg at 50% 50%, rgba(255,60,0,0.30) 0deg 7deg, rgba(0,0,0,0) 7deg 20deg)`, opacity: bandIn}} />
      <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', transform: `translate(${shake + shake2}px, ${-(shake + shake2) * 0.6}px) translateY(-170px)`}}>
        <div style={{position: 'absolute', width: '130%', height: 400, background: '#d00000', transform: `rotate(-6deg) scaleX(${bandIn})`, boxShadow: '0 0 80px rgba(255,0,0,.7)'}} />
        <div style={{position: 'absolute', width: '130%', height: 26, background: '#ffd400', transform: `rotate(-6deg) translateY(-213px) scaleX(${bandIn})`}} />
        <div style={{position: 'absolute', width: '130%', height: 26, background: '#ffd400', transform: `rotate(-6deg) translateY(213px) scaleX(${bandIn})`}} />
        <div style={{transform: `rotate(-6deg) scale(${scale * pulse})`, opacity: frame >= 2 ? 1 : 0, fontFamily: FONT, fontSize: 200, color: '#fff', whiteSpace: 'nowrap', ...stroke(22, '#3a0000'), textShadow: '0 14px 0 #3a0000, 0 0 50px rgba(255,200,0,.9)'}}>日本直販！</div>
      </AbsoluteFill>
      {frame >= 54 && (
        <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', transform: `translate(${shake2}px, 0) translateY(330px)`}}>
          <div style={{transform: `rotate(-6deg) scale(${(3 - 2 * s2) * pulse})`, fontFamily: FONT, fontSize: 230, color: '#ffd400', whiteSpace: 'nowrap', ...stroke(22, '#7a0d00'), textShadow: '0 14px 0 #4a0800, 0 0 60px rgba(255,80,0,.95)'}}>お届け！</div>
        </AbsoluteFill>
      )}
      <AbsoluteFill style={{background: '#fff', opacity: Math.max(flash, flash2)}} />
    </AbsoluteFill>
  );
};

export const CrabPromo: React.FC = () => (
  <AbsoluteFill style={{background: '#000'}}>
    <Shot src="1.jpg" from={0} dur={60} fit="contain" z0={1.0} z1={1.25} />
    <Shot src="2.jpg" from={60} dur={60} fit="cover" pos="62% 50%" z0={1.0} z1={1.2} />
    <Shot src="3.jpg" from={120} dur={42} fit="cover" pos="50% 40%" z0={1.0} z1={1.15} />
    <Sequence from={0} durationInFrames={162} layout="none"><Catch /></Sequence>
    <Sequence from={162} durationInFrames={138} layout="none">
      <Shot src="1.jpg" from={0} dur={138} fit="cover" pos="50% 50%" z0={1.35} z1={1.1} />
      <Finale />
    </Sequence>
  </AbsoluteFill>
);
