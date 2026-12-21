export const WIDTH = 560;
export const HEIGHT = 260;

export interface Palette {
  dark: boolean;
  bg: string;
  panel: string;
  ink: string;
  muted: string;
  subtle: string;
  grid: string;
  border: string;
  accent: string;
  publisher: string;
  subscriber: string;
  service: string;
  action: string;
  red: string;
  green: string;
  blue: string;
  yellow: string;
  mono: string;
  sans: string;
}

export type Frame = (ctx: CanvasRenderingContext2D, t: number, palette: Palette) => void;

export interface Scene {
  id: string;
  title: string;
  duration: number;
  create: () => Frame;
}
