import {Composition} from 'remotion';
import {CrabPromo, DURATION} from './CrabPromo';

export const Root: React.FC = () => (
  <Composition id="CrabPromo" component={CrabPromo} durationInFrames={DURATION} fps={30} width={1080} height={1920} />
);
