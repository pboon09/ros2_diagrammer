export const WIDTH = 560;
export const HEIGHT = 260;

export interface Palette {
  dark: boolean;
  accent: string;
}

export type Frame = (ctx: CanvasRenderingContext2D, t: number, palette: Palette) => void;

export interface Scene {
  id: string;
  title: string;
  duration: number;
  create: () => Frame;
}
