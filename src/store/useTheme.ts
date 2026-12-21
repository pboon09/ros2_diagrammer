import { useEffect } from "react";
import { create } from "zustand";

export type ThemeChoice = "light" | "dark" | "system";
const STORAGE_KEY = "ros2diagrammer.theme";

const read = (): ThemeChoice => {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw === "dark" || raw === "system" ? raw : "light";
};

const media = () => window.matchMedia?.("(prefers-color-scheme: dark)");
const resolve = (choice: ThemeChoice): "light" | "dark" =>
  choice === "system" ? (media()?.matches ? "dark" : "light") : choice;

const useThemeStore = create<{
  choice: ThemeChoice;
  resolved: "light" | "dark";
  setChoice: (choice: ThemeChoice) => void;
}>((set) => ({
  choice: read(),
  resolved: resolve(read()),
  setChoice: (choice) => {
    localStorage.setItem(STORAGE_KEY, choice);
    set({ choice, resolved: resolve(choice) });
  },
}));

export function useTheme() {
  const { choice, resolved, setChoice } = useThemeStore();

  useEffect(() => {
    document.documentElement.dataset.theme = resolved;
  }, [resolved]);

  useEffect(() => {
    if (choice !== "system") return;
    const query = media();
    if (!query) return;
    const onChange = () => useThemeStore.setState({ resolved: resolve("system") });
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [choice]);

  const cycle = () => setChoice(resolved === "light" ? "dark" : "light");
  return { choice, resolved, setChoice, cycle };
}
