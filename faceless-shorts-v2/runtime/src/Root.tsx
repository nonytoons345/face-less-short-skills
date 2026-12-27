import React from 'react';
import { Composition } from 'remotion';
import { FacelessBridge, FacelessBridgeProps } from './FacelessBridge';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="FacelessShort"
      component={FacelessBridge}
      durationInFrames={900}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{
        projectUrl: '',
        audioUrl: '',
        qs: '',
        startSec: 0,
        durationSec: 30,
        fps: 30,
      }}
      calculateMetadata={({ props }: { props: FacelessBridgeProps }) => {
        const fps = props.fps || 30;
        const durationSec = Math.max(0.1, props.durationSec || 30);
        return {
          fps,
          width: 1080,
          height: 1920,
          durationInFrames: Math.max(1, Math.round(durationSec * fps)),
        };
      }}
    />
  );
};
