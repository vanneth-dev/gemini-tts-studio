import * as THREE from "three";
import { staticFile } from "remotion";
import { inkOutline } from "../kit/ink";
import { paintedWood } from "../kit/painted_wood";
import { Sea } from "../kit/sea";
import { applySiteLight } from "../kit/character/paint";
import { mountLights, type Hour, type CharacterLight } from "../examples/pirate_ship/lights";
import { D_SCALE, type PropSpec, type WorldKind } from "./schema";

function boxMesh(w: number, h: number, d: number, color: string): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.05 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cylMesh(rt: number, rb: number, h: number, color: string, seg = 18): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05 });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildProp(spec: PropSpec): THREE.Object3D {
  const g = new THREE.Group();
  const s = spec.scale ?? 1;

  if (spec.type === "desk") {
    const top = boxMesh(1.8, 0.08, 0.9, spec.color ?? "#C68B59");
    top.position.y = 0.74;
    g.add(top);
    for (const [lx, lz] of [[-0.8, -0.36], [0.8, -0.36], [-0.8, 0.36], [0.8, 0.36]]) {
      const leg = boxMesh(0.08, 0.72, 0.08, "#3A3F4B");
      leg.position.set(lx, 0.36, lz);
      g.add(leg);
    }
  } else if (spec.type === "laptop") {
    const base = boxMesh(0.46, 0.025, 0.32, spec.color ?? "#3A4252");
    base.position.y = 0.012;
    const screen = boxMesh(0.46, 0.3, 0.02, "#242A36");
    screen.position.set(0, 0.16, -0.15);
    screen.rotation.x = -0.18;
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.4, 0.24),
      new THREE.MeshBasicMaterial({ color: "#60A5FA" })
    );
    glow.position.set(0, 0.16, -0.138);
    glow.rotation.x = -0.18;
    glow.userData.noInk = true;
    g.add(base, screen, glow);
  } else if (spec.type === "coffee") {
    const cup = cylMesh(0.065, 0.05, 0.16, spec.color ?? "#F7F3EC", 14);
    cup.position.y = 0.08;
    const lid = cylMesh(0.072, 0.072, 0.024, "#2B2D36", 14);
    lid.position.y = 0.17;
    g.add(cup, lid);
  } else if (spec.type === "server") {
    const rack = boxMesh(0.85, 2.0, 0.75, spec.color ?? "#252B3B");
    rack.position.y = 1.0;
    g.add(rack);
    for (let i = 0; i < 4; i++) {
      const led = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.04, 0.02),
        new THREE.MeshBasicMaterial({ color: i === 0 ? "#EF4444" : "#22C55E" })
      );
      led.position.set(-0.22 + i * 0.12, 1.55 - i * 0.25, 0.385);
      led.userData.noInk = true;
      g.add(led);
    }
  } else if (spec.type === "barrel") {
    const body = cylMesh(0.36, 0.34, 0.92, spec.color ?? "#9E6338", 16);
    body.position.y = 0.46;
    const hoop1 = cylMesh(0.375, 0.375, 0.06, "#363A45", 16);
    hoop1.position.y = 0.22;
    const hoop2 = hoop1.clone();
    hoop2.position.y = 0.72;
    g.add(body, hoop1, hoop2);
  } else if (spec.type === "crate") {
    const box = boxMesh(0.75, 0.75, 0.75, spec.color ?? "#B87A44");
    box.position.y = 0.375;
    g.add(box);
  } else if (spec.type === "table") {
    const top = cylMesh(0.55, 0.55, 0.06, spec.color ?? "#D8A56B", 20);
    top.position.y = 0.76;
    const post = cylMesh(0.06, 0.07, 0.74, "#2F3542", 12);
    post.position.y = 0.37;
    g.add(top, post);
  } else if (spec.type === "chair") {
    const seat = boxMesh(0.46, 0.06, 0.46, spec.color ?? "#4A5568");
    seat.position.y = 0.46;
    const back = boxMesh(0.46, 0.5, 0.06, spec.color ?? "#4A5568");
    back.position.set(0, 0.72, -0.2);
    g.add(seat, back);
  } else if (spec.type === "tree") {
    const trunk = cylMesh(0.14, 0.22, 1.5, "#7A4F2B", 12);
    trunk.position.y = 0.75;
    const crown = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.95, 1),
      new THREE.MeshStandardMaterial({ color: spec.color ?? "#3F9B54", roughness: 0.85 })
    );
    crown.position.y = 2.0;
    crown.castShadow = true;
    g.add(trunk, crown);
  } else if (spec.type === "lamp") {
    const pole = cylMesh(0.05, 0.07, 2.8, "#2C3440", 10);
    pole.position.y = 1.4;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 12),
      new THREE.MeshBasicMaterial({ color: "#FFF0B8" })
    );
    bulb.position.y = 2.85;
    bulb.userData.noInk = true;
    g.add(pole, bulb);
  }

  g.position.set(spec.pos[0], spec.y ?? 0, spec.pos[1]);
  g.rotation.y = spec.rotY ?? 0;
  g.scale.setScalar(s);
  return g;
}

export interface StudioWorld {
  chars: THREE.Group;
  load: () => Promise<void>;
  update: (
    f: number,
    cam: THREE.PerspectiveCamera,
    hour: Hour
  ) => { character: CharacterLight };
  siteLight: (obj: THREE.Object3D, e: { character: CharacterLight }) => void;
}

export function mountStudioWorld(
  scene: THREE.Scene,
  gl: THREE.WebGLRenderer,
  worldKind: WorldKind,
  props: PropSpec[]
): StudioWorld {
  gl.toneMapping = THREE.NeutralToneMapping;
  gl.toneMappingExposure = 1.0;

  const lights = mountLights(scene, gl);
  const envGroup = new THREE.Group();
  scene.add(envGroup);

  const woodMat = paintedWood({
    base: "#D4A36A",
    width: 0.24,
    metres: 2.0,
    grain: 0.8,
    seam: "#5A3D26",
  });

  let sea: Sea | null = null;

  if (worldKind === "deck") {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(8, 0.4, 10), woodMat);
    deck.position.y = -0.2;
    deck.receiveShadow = true;
    envGroup.add(deck);
    const rail = boxMesh(8, 0.85, 0.22, "#8E4B2E");
    rail.position.set(0, 0.42, -3.2);
    envGroup.add(rail);
    sea = new Sea(scene);
  } else if (worldKind === "office") {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(18, 0.2, 18), woodMat);
    floor.position.y = -0.1;
    floor.receiveShadow = true;
    floor.userData.noInk = true;
    envGroup.add(floor);

    const backWall = boxMesh(12, 5.2, 0.25, "#EAE4D7");
    backWall.position.set(0, 2.6, -3.4);
    const trim = boxMesh(12, 0.24, 0.3, "#4A3F35");
    trim.position.set(0, 0.12, -3.35);
    const winFrame = boxMesh(2.8, 1.8, 0.18, "#3B4252");
    winFrame.position.set(1.8, 2.35, -3.24);
    const winGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 1.5),
      new THREE.MeshBasicMaterial({ color: "#93C5FD" })
    );
    winGlass.position.set(1.8, 2.35, -3.14);
    winGlass.userData.noInk = true;
    envGroup.add(backWall, trim, winFrame, winGlass);
  } else if (worldKind === "cafe") {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 22),
      new THREE.MeshStandardMaterial({ color: "#D6CFC2", roughness: 0.88 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.userData.noInk = true;
    envGroup.add(floor);

    const wall = boxMesh(10, 4.4, 0.3, "#F2DFC4");
    wall.position.set(0, 2.2, -3.5);
    const awning = boxMesh(8.5, 0.18, 1.8, "#D9483B");
    awning.position.set(0, 3.1, -2.5);
    awning.rotation.x = 0.22;
    envGroup.add(wall, awning);
  } else if (worldKind === "park") {
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.MeshStandardMaterial({ color: "#68B665", roughness: 0.92 })
    );
    grass.rotation.x = -Math.PI / 2;
    grass.receiveShadow = true;
    grass.userData.noInk = true;
    const path = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 24),
      new THREE.MeshStandardMaterial({ color: "#DFD5C3", roughness: 0.88 })
    );
    path.rotation.x = -Math.PI / 2;
    path.position.y = 0.01;
    path.receiveShadow = true;
    path.userData.noInk = true;
    envGroup.add(grass, path);
  } else {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshStandardMaterial({ color: "#EAE6DF", roughness: 0.85 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.userData.noInk = true;
    envGroup.add(floor);
  }

  for (const p of props) {
    envGroup.add(buildProp(p));
  }

  inkOutline(envGroup, { width: 0.014 });

  const chars = new THREE.Group();
  chars.scale.setScalar(D_SCALE);
  scene.add(chars);

  return {
    chars,
    load: async () => {
      await lights.load((h) =>
        staticFile(
          h === "afternoon"
            ? "sky/kloppenheim_06_puresky_2k.hdr"
            : h === "night"
            ? "sky/rogland_moonlit_night_2k.hdr"
            : "sky/spruit_sunrise_2k.hdr"
        )
      );
    },
    update: (f, cam, hour) => {
      scene.userData.camera = cam;
      const e = lights.blend(hour, hour, 0);
      gl.toneMappingExposure = e.expo;
      if (sea) {
        sea.update(f / 30, cam, { sun: e.sun, sunCol: e.sunCol, ...e.sea });
      }
      return { character: e.character };
    },
    siteLight: (obj, e) => {
      applySiteLight(obj, {
        color: e.character.color,
        ambient: e.character.ambient,
        lamps: e.character.lamps,
      });
    },
  };
}
