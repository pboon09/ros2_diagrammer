import { useEffect, useState } from "react";

/**
 * Three URLs: `/` is the landing page, `/privacy` is the privacy note, and any
 * other single segment is a design, named after the document. Loading is a
 * state the editor route passes through, never an address of its own.
 */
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

/** Pages serves the app from a subpath, so every route sits under BASE_URL. */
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
      // pushState fires no event, so every other useRoute instance — App's, in
      // particular — would keep rendering the previous route.
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
    setRoute(next);
  };

  return [route, navigate];
}
