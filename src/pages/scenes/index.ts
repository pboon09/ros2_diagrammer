import { armScene } from "./arm.ts";
import { carScene } from "./car.ts";
import { humanoidScene } from "./humanoid.ts";
import { quadrupedScene } from "./quadruped.ts";
import { slamScene } from "./slam/index.ts";
import type { Scene } from "./types.ts";

export const SCENES: Scene[] = [slamScene, armScene, quadrupedScene, carScene, humanoidScene];

const LAST_KEY = "ros2diagrammer.lastScene";

export function pickScene(): Scene {
  let last: string | null = null;
  try {
    last = localStorage.getItem(LAST_KEY);
  } catch {
    last = null;
  }
  const pool = SCENES.filter((scene) => scene.id !== last);
  const scene = pool[Math.floor(Math.random() * pool.length)] ?? SCENES[0]!;
  try {
    localStorage.setItem(LAST_KEY, scene.id);
  } catch {
    void 0;
  }
  return scene;
}
