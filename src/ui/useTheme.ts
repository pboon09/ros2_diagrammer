import { useEffect, useState } from "react";

export type ThemeChoice = "light" | "dark";
const STORAGE_KEY = "ros2diagrammer.theme";

/** Light by default; the OS preference is deliberately not consulted. */
export function useTheme() {
  const [choice, setChoice] = useState<ThemeChoice>(
    () => (localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light"),
  );

  useEffect(() => {
    document.documentElement.dataset.theme = choice;
    localStorage.setItem(STORAGE_KEY, choice);
  }, [choice]);

  const cycle = () => setChoice((current) => (current === "light" ? "dark" : "light"));

  return { choice, setChoice, cycle };
}
