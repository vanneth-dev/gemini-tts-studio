import React from "react";
import { Composition, type CalculateMetadataFunction } from "remotion";
import { CartoonScene } from "./CartoonScene";
import { DEFAULT_STORYBOARD, type CartoonShortProps } from "./schema";

const calculateMetadata: CalculateMetadataFunction<CartoonShortProps> = ({
  props,
}) => {
  const sb = props.storyboard ?? DEFAULT_STORYBOARD;
  const fps = sb.fps ?? props.timings?.fps ?? 30;
  const isWide = sb.aspect === "16:9";
  const lastSceneEnd = sb.scenes.reduce((m, s) => Math.max(m, s.endSec), 4);
  const durSec = props.timings?.durationSec ?? lastSceneEnd;
  const durationInFrames =
    props.timings?.totalFrames ?? Math.max(1, Math.ceil(durSec * fps));

  return {
    width: isWide ? 1920 : 1080,
    height: isWide ? 1080 : 1920,
    fps,
    durationInFrames,
  };
};

export const Root: React.FC = () => (
  <Composition
    id="CartoonShort"
    component={CartoonScene}
    durationInFrames={120}
    fps={30}
    width={1080}
    height={1920}
    defaultProps={{
      storyboard: DEFAULT_STORYBOARD,
      timings: null,
      captions: true,
      skeleton: false,
    }}
    calculateMetadata={calculateMetadata}
  />
);
