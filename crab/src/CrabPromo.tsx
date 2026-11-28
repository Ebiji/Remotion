import React from 'react';
import {AbsoluteFill, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing} from 'remotion';

const FPS = 30;
export const DURATION = 10 * FPS;
const FONT = '"Noto Sans JP", sans-serif';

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
  const out = interpolate(frame, [138, 150], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 230, opacity: out}}>
      <AbsoluteFill style={{background: 'linear-gradient(to top, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0) 48%)'}} />
      <Pop delay={6}>
        <div style={{fontFamily: FONT, fontWeight: 900, fontSize: 124, color: '#ffd400', letterSpacing: 2, ...stroke(14, '#7a0d00'), textShadow: '0 8px 24px rgba(0,0,0,.7)'}}>訳アリのカニ！</div>
      </Pop>
      <Pop delay={30}>
        <div style={{fontFamily: FONT, fontWeight: 900, fontSize: 118, color: '#fff', letterSpacing: 2, marginTop: 14, ...stroke(14, '#c1121f'), textShadow: '0 8px 24px rgba(0,0,0,.7)'}}>だけどうまい</div>
      </Pop>
    </AbsoluteFill>
  );
};

const Finale: React.FC = () => {
  const frame = useCurrentFrame(); // Sequence内ローカル(0〜150)
  const {fps} = useVideoConfig();
  const slam = spring({frame: frame - 10, fps, config: {damping: 8, stiffness: 220, mass: 0.8}});
  const scale = 3 - 2 * slam;
  const flash = interpolate(frame, [10, 14, 24], [0, 0.9, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const shake = frame >= 12 && frame < 28 ? Math.sin(frame * 3.1) * (28 - frame) * 1.4 : 0;
  const pulse = 1 + 0.025 * Math.sin(Math.max(0, frame - 30) / 4);
  const rays = interpolate(frame, [0, 150], [0, 40]);
  const bandIn = interpolate(frame, [4, 16], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const sub = interpolate(frame, [50, 66], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background: `radial-gradient(circle at 50% 50%, rgba(0,0,0,0.25), rgba(0,0,0,0.85))`}} />
      <AbsoluteFill style={{background: `repeating-conic-gradient(from ${rays}deg at 50% 50%, rgba(255,60,0,0.30) 0deg 7deg, rgba(0,0,0,0) 7deg 20deg)`, opacity: bandIn}} />
      <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', transform: `translate(${shake}px, ${-shake * 0.6}px)`}}>
        <div style={{position: 'absolute', width: '130%', height: 430, background: '#d00000', transform: `rotate(-6deg) scaleX(${bandIn})`, boxShadow: '0 0 80px rgba(255,0,0,.7)'}} />
        <div style={{position: 'absolute', width: '130%', height: 28, background: '#ffd400', transform: `rotate(-6deg) translateY(-229px) scaleX(${bandIn})`}} />
        <div style={{position: 'absolute', width: '130%', height: 28, background: '#ffd400', transform: `rotate(-6deg) translateY(229px) scaleX(${bandIn})`}} />
        <div style={{transform: `rotate(-6deg) scale(${scale * pulse})`, opacity: frame >= 10 ? 1 : 0, fontFamily: FONT, fontWeight: 900, fontSize: 196, color: '#fff', letterSpacing: 0, whiteSpace: 'nowrap', ...stroke(22, '#3a0000'), textShadow: '0 14px 0 #3a0000, 0 0 50px rgba(255,200,0,.9)'}}>
          日本直販！
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 190, opacity: sub}}>
        <div style={{fontFamily: FONT, fontWeight: 900, fontSize: 72, color: '#ffd400', ...stroke(10, '#000'), letterSpacing: 4}}>訳アリでも、味は本物。</div>
      </AbsoluteFill>
      <AbsoluteFill style={{background: '#fff', opacity: flash}} />
    </AbsoluteFill>
  );
};

export const CrabPromo: React.FC = () => (
  <AbsoluteFill style={{background: '#000'}}>
    {/* 0-5秒: 3枚で紹介 */}
    <Shot src="1.jpg" from={0} dur={60} fit="contain" z0={1.0} z1={1.25} />
    <Shot src="2.jpg" from={60} dur={45} fit="cover" pos="62% 50%" z0={1.0} z1={1.2} />
    <Shot src="3.jpg" from={105} dur={45} fit="cover" pos="50% 40%" z0={1.0} z1={1.15} />
    <Sequence from={0} durationInFrames={150} layout="none"><Catch /></Sequence>
    {/* 5-10秒: 決めの一言 */}
    <Sequence from={150} durationInFrames={150} layout="none">
      <Shot src="1.jpg" from={0} dur={150} fit="cover" pos="50% 50%" z0={1.35} z1={1.1} />
      <Finale />
    </Sequence>
  </AbsoluteFill>
);
