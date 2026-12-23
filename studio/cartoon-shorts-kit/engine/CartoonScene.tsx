import React, { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { buildCharacter, disposeCharacter, type Env } from "../kit/character/build";
import { addSkeletonOverlay } from "../kit/character/debug";
import { mix, mix3, smooth } from "../kit/character/motion";
import type { V3 } from "../kit/character/skeleton";
import { KhmerCaptions, timingsToTalkWords } from "../kit/khmer_captions";
import { castToStyle, solveSceneCharPose } from "./acting";
import {
  DEFAULT_STORYBOARD,
  type CartoonShortProps,
  type CartoonStoryboard,
  type SceneCameraSpec,
} from "./schema";
import { mountStudioWorld } from "./worlds";

function resolveCamera(
  camSpec: SceneCameraSpec | undefined,
  q: number
): { pos: V3; target: V3; fov: number; roll: number } {
  const fx = camSpec?.focus?.[0] ?? 0;
  const fz = camSpec?.focus?.[1] ?? 0;
  const preset = camSpec?.preset ?? "medium";

  let p0: V3 = [fx, 1.42, fz + 4.35];
  let p1: V3 = [fx, 1.4, fz + 4.1];
  let t0: V3 = [fx, 1.05, fz];
  let t1: V3 = [fx, 1.05, fz];
  let fov0 = 48;
  let fov1 = 48;

  if (preset === "wide") {
    p0 = [fx - 0.3, 1.75, fz + 5.2];
    p1 = [fx + 0.25, 1.65, fz + 4.9];
    t0 = [fx, 1.0, fz];
    t1 = [fx, 1.0, fz];
    fov0 = 50;
    fov1 = 48;
  } else if (preset === "closeup") {
    p0 = [fx, 1.28, fz + 2.15];
    p1 = [fx, 1.3, fz + 1.95];
    t0 = [fx, 1.18, fz];
    t1 = [fx, 1.18, fz];
    fov0 = 42;
    fov1 = 40;
  } else if (preset === "low") {
    p0 = [fx - 0.2, 0.72, fz + 3.1];
    p1 = [fx + 0.15, 0.78, fz + 2.9];
    t0 = [fx, 1.2, fz];
    t1 = [fx, 1.22, fz];
    fov0 = 52;
    fov1 = 50;
  } else if (preset === "high") {
    p0 = [fx, 2.75, fz + 4.1];
    p1 = [fx, 2.55, fz + 3.8];
    t0 = [fx, 0.9, fz];
    t1 = [fx, 0.95, fz];
    fov0 = 48;
    fov1 = 46;
  } else if (preset === "push_in") {
    p0 = [fx - 0.15, 1.48, fz + 4.8];
    p1 = [fx + 0.05, 1.38, fz + 3.7];
    t0 = [fx, 1.08, fz];
    t1 = [fx, 1.12, fz];
    fov0 = 50;
    fov1 = 46;
  }

  if (camSpec?.pos) p0 = camSpec.pos;
  if (camSpec?.endPos) p1 = camSpec.endPos;
  else if (camSpec?.pos) p1 = camSpec.pos;

  if (camSpec?.target) t0 = camSpec.target;
  if (camSpec?.endTarget) t1 = camSpec.endTarget;
  else if (camSpec?.target) t1 = camSpec.target;

  if (camSpec?.fov) fov0 = camSpec.fov;
  if (camSpec?.endFov) fov1 = camSpec.endFov;
  else if (camSpec?.fov) fov1 = camSpec.fov;

  const s = smooth(q);
  return {
    pos: mix3(p0, p1, s),
    target: mix3(t0, t1, s),
    fov: mix(fov0, fov1, s),
    roll: camSpec?.roll ?? 0,
  };
}

const Inner: React.FC<{
  storyboard: CartoonStoryboard;
  timings: CartoonShortProps["timings"];
  skeleton: boolean;
}> = ({ storyboard, timings, skeleton }) => {
  const F = useCurrentFrame();
  const fps = storyboard.fps ?? timings?.fps ?? 30;
  const t = F / fps;
  const { camera, scene, gl, advance, invalidate } = useThree();
  const cam = camera as THREE.PerspectiveCamera;

  const world = useMemo(
    () =>
      mountStudioWorld(
        scene,
        gl,
        storyboard.world ?? "office",
        storyboard.props ?? []
      ),
    [scene, gl, storyboard.world, storyboard.props]
  );

  const castMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof castToStyle>>();
    for (const c of storyboard.cast) {
      map.set(c.id, castToStyle(c));
    }
    return map;
  }, [storyboard.cast]);

  const talkWords = useMemo(
    () => (timings ? timingsToTalkWords(timings) : []),
    [timings]
  );

  const [handle] = useState(() => delayRender("studio world skies"));
  useEffect(() => {
    (async () => {
      try {
        await world.load();
      } catch (err) {
        console.error(err);
      }
      advance(performance.now());
      requestAnimationFrame(() => {
        advance(performance.now());
        continueRender(handle);
      });
    })();
  }, [world, handle, advance]);

  const activeScene =
    storyboard.scenes.find((s) => t >= s.startSec && t < s.endSec) ??
    storyboard.scenes[storyboard.scenes.length - 1];

  const sceneStartF = Math.floor(activeScene.startSec * fps);
  const sceneEndF = Math.max(sceneStartF + 1, Math.ceil(activeScene.endSec * fps));
  const q = Math.min(1, Math.max(0, (F - sceneStartF) / (sceneEndF - sceneStartF)));

  const cState = resolveCamera(activeScene.camera, q);
  const cp = new THREE.Vector3(...cState.pos);
  const tp = new THREE.Vector3(...cState.target);
  const fwd = tp.clone().sub(cp).normalize();
  const up = new THREE.Vector3(0, 1, 0).applyAxisAngle(
    fwd,
    THREE.MathUtils.degToRad(cState.roll)
  );
  cam.position.copy(cp);
  cam.up.copy(up);
  cam.lookAt(tp);
  cam.fov = cState.fov;
  cam.near = 0.05;
  cam.far = 2500;
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();

  const hour = activeScene.timeOfDay ?? storyboard.timeOfDay ?? "afternoon";
  const envData = world.update(F, cam, hour);

  const camDVec = world.chars.worldToLocal(cam.position.clone());
  const camD: V3 = [camDVec.x, camDVec.y, camDVec.z];
  const qInv = world.chars.getWorldQuaternion(new THREE.Quaternion()).invert();
  const keyD = new THREE.Vector3(...envData.character.key.dir).applyQuaternion(qInv);
  const env: Env = {
    cam: camD,
    light: [keyD.x, keyD.y, keyD.z],
    shadow: envData.character.shadow,
    shadowStrength: envData.character.shadowStrength,
    shadowLength: envData.character.shadowLength,
  };

  useLayoutEffect(() => {
    const built: THREE.Object3D[] = [];
    activeScene.characters.forEach((sc, idx) => {
      const style = castMap.get(sc.id);
      if (!style) return;
      const pose = solveSceneCharPose(
        sc,
        F,
        sceneStartF,
        sceneEndF,
        camD,
        talkWords,
        idx
      );
      const group = buildCharacter(pose, style, env);
      if (skeleton) addSkeletonOverlay(group);
      world.chars.add(group);
      built.push(group);
    });
    world.siteLight(world.chars, envData);
    invalidate();
    return () => {
      for (const g of built) {
        world.chars.remove(g);
        disposeCharacter(g);
      }
    };
  });

  return null;
};

export const CartoonScene: React.FC<CartoonShortProps> = ({
  storyboard = DEFAULT_STORYBOARD,
  timings = null,
  captions = true,
  skeleton = false,
}) => {
  const isWide = storyboard.aspect === "16:9";
  const width = isWide ? 1920 : 1080;
  const height = isWide ? 1080 : 1920;

  return (
    <AbsoluteFill style={{ backgroundColor: "#cfe3f2" }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows
        gl={{ antialias: true, stencil: false, powerPreference: "high-performance" }}
        camera={{ fov: 46, near: 0.05, far: 2500 }}
      >
        <Inner storyboard={storyboard} timings={timings} skeleton={skeleton} />
      </ThreeCanvas>
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(ellipse 80% 70% at 50% 48%, rgba(0,0,0,0) 62%, rgba(20,16,12,0.24) 100%)",
          pointerEvents: "none",
        }}
      />
      {captions && timings && <KhmerCaptions timings={timings} />}
    </AbsoluteFill>
  );
};
