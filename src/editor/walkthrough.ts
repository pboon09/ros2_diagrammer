import { create } from "zustand";

const KEY = "ros2diagrammer.tour";

export const useWalkthrough = create<{ step: number | null }>(() => ({ step: null }));

export function startWalkthrough(): void {
  useWalkthrough.setState({ step: 0 });
}

export function endWalkthrough(): void {
  useWalkthrough.setState({ step: null });
  try {
    localStorage.setItem(KEY, "done");
  } catch {
    return;
  }
}

export function shouldAutoStart(): boolean {
  try {
    return localStorage.getItem(KEY) !== "done";
  } catch {
    return false;
  }
}
