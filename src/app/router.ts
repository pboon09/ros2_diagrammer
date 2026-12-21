import { useEffect, useState } from "react";

export type Route =
  | { kind: "landing" }
  | { kind: "privacy" }
  | { kind: "design"; slug: string };

export function slugify(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "untitled";
}

const BASE = import.meta.env.BASE_URL.replace(/\/+$/, "");

export function parseRoute(pathname: string): Route {
  const withoutBase = BASE && pathname.startsWith(BASE) ? pathname.slice(BASE.length) : pathname;
  const segment = withoutBase.replace(/^\/+|\/+$/g, "");
  if (segment === "") return { kind: "landing" };
  if (segment === "privacy") return { kind: "privacy" };
  return { kind: "design", slug: segment };
}

export const routePath = (route: Route): string =>
  route.kind === "landing"
    ? `${BASE}/`
    : route.kind === "privacy"
      ? `${BASE}/privacy`
      : `${BASE}/${route.slug}`;

export function useRoute(): [Route, (next: Route, replace?: boolean) => void] {
  const [route, setRoute] = useState<Route>(() =>
    parseRoute(window.location.pathname),
  );

  useEffect(() => {
    const onPop = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = (next: Route, replace = false) => {
    const path = routePath(next);
    if (path !== window.location.pathname) {
      window.history[replace ? "replaceState" : "pushState"]({}, "", path);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
    setRoute(next);
  };

  return [route, navigate];
}
