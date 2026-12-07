import React from "react";
import { Composition } from "remotion";
import { AtolyeReel } from "./AtolyeReel";
import {
  DEFAULT_ATOLYE_REEL_PROPS,
  REEL_DURATION_FRAMES,
  REEL_FPS,
  REEL_HEIGHT,
  REEL_WIDTH,
} from "./types";

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="AtolyeReel"
      component={AtolyeReel}
      durationInFrames={REEL_DURATION_FRAMES}
      fps={REEL_FPS}
      width={REEL_WIDTH}
      height={REEL_HEIGHT}
      defaultProps={DEFAULT_ATOLYE_REEL_PROPS}
    />
  );
};
