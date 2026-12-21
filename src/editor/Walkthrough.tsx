import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { endWalkthrough, shouldAutoStart, startWalkthrough, useWalkthrough } from "./walkthrough.ts";

type Placement = "right" | "bottom" | "left";

interface TourStep {
  target?: string;
  fallback?: string;
  title: string;
  body: string;
  placement?: Placement;
  next?: string;
}

const STEPS: TourStep[] = [
  {
    title: "Welcome to ROS2 Diagrammer",
    body: "Sketch ROS 2 packages, nodes and topics, then export a starter workspace. This takes about 30 seconds.",
    next: "Start tour",
  },
  {
    target: '[data-tour="start"]',
    fallback: '[data-tour="add"]',
    title: "Start with a package",
    body: "Every node lives in a package. Create one first, or import a .json diagram.",
  },
  {
    target: '[data-tour="add"]',
    title: "Add things",
    body: "Packages, Python or C++ nodes, hardware and files. Click a tile, or drag it onto the canvas. Select a package first to put a new node inside it.",
  },
  {
    title: "Connect by name",
    body: "Give a publisher and a subscriber the same topic name and a line appears on its own. Click a line to highlight the topic; drag its handles to reroute it.",
  },
  {
    target: '[data-tour="explorer"]',
    title: "Find anything",
    body: "The Explorer lists every package, node, topic and type. Search, then click a row to jump to it on the canvas.",
  },
  {
    target: '[data-tour="export"]',
    title: "Export",
    body: "Save an image, Markdown, a .json copy, or convert the diagram into a ready-to-build ROS 2 workspace.",
  },
  {
    target: '[data-tour="save"]',
    title: "Your work is saved here",
    body: "Changes save automatically in this browser. Clearing browser data or using another browser loses them, so download a .json copy (Ctrl+S) to back up or move your work.",
  },
];

const PAD = 6;
const GAP = 14;
const MARGIN = 12;
const CARD_W = 320;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Layout {
  spot: Rect | null;
  card: { left: number; top: number };
}

function findTarget(step: TourStep): Element | null {
  const sels = [step.target, step.fallback];
  for (const sel of sels) {
    if (!sel) continue;
    const el = document.querySelector(sel);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(v, hi));
}

function compute(step: TourStep, cardW: number, cardH: number): Layout {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const centre = { left: Math.max(MARGIN, (vw - cardW) / 2), top: Math.max(MARGIN, (vh - cardH) / 2) };
  const el = findTarget(step);
  if (!el) return { spot: null, card: centre };
  const r = el.getBoundingClientRect();
  const spot: Rect = { x: r.left - PAD, y: r.top - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 };
  let placement: Placement = step.placement ?? "right";
  if (!step.placement) {
    const roomRight = vw - (spot.x + spot.w);
    const roomLeft = spot.x;
    if (roomRight >= cardW + GAP + MARGIN) placement = "right";
    else if (roomLeft >= cardW + GAP + MARGIN) placement = "left";
    else placement = "bottom";
  }
  let left: number;
  let top: number;
  if (placement === "right") {
    left = spot.x + spot.w + GAP;
    top = spot.y;
  } else if (placement === "left") {
    left = spot.x - GAP - cardW;
    top = spot.y;
  } else {
    left = spot.x + spot.w / 2 - cardW / 2;
    top = spot.y + spot.h + GAP;
  }
  left = clamp(left, MARGIN, Math.max(MARGIN, vw - cardW - MARGIN));
  top = clamp(top, MARGIN, Math.max(MARGIN, vh - cardH - MARGIN));
  return { spot, card: { left, top } };
}

export function Walkthrough() {
  const step = useWalkthrough((s) => s.step);

  useEffect(() => {
    if (!shouldAutoStart()) return;
    const id = window.setTimeout(startWalkthrough, 700);
    return () => window.clearTimeout(id);
  }, []);

  if (step === null) return null;
  return <TourOverlay step={step} />;
}

function TourOverlay({ step }: { step: number }) {
  const def = STEPS[step];
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const last = STEPS.length - 1;

  const measure = useCallback(() => {
    if (!def) return;
    const card = cardRef.current;
    const h = card ? card.offsetHeight : 200;
    setLayout(compute(def, CARD_W, h));
  }, [def]);

  useLayoutEffect(() => {
    const raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  }, [measure]);

  useEffect(() => {
    let raf = 0;
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, [measure]);

  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, [step]);

  const goNext = useCallback(() => {
    if (step >= last) endWalkthrough();
    else useWalkthrough.setState({ step: step + 1 });
  }, [step, last]);

  const goBack = useCallback(() => {
    if (step > 0) useWalkthrough.setState({ step: step - 1 });
  }, [step]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        endWalkthrough();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goBack();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [goNext, goBack]);

  if (!def) return null;

  const spot = layout?.spot ?? null;
  const nextLabel = def.next ?? (step === last ? "Done" : "Next");

  return (
    <div className="tour-root">
      {spot ? (
        <div
          className="tour-spot"
          style={{ left: spot.x, top: spot.y, width: spot.w, height: spot.h }}
        />
      ) : (
        <div className="tour-backdrop" />
      )}
      <div
        ref={cardRef}
        className="tour-card"
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-title"
        style={{
          left: layout?.card.left ?? 0,
          top: layout?.card.top ?? 0,
          visibility: layout ? "visible" : "hidden",
        }}
      >
        <h2 id="tour-title" className="tour-title">{def.title}</h2>
        <p className="tour-body">{def.body}</p>
        <div className="tour-footer">
          <span className="tour-count">{step + 1} / {STEPS.length}</span>
          <div className="tour-actions">
            <button type="button" className="tour-skip" onClick={endWalkthrough}>Skip tour</button>
            {step > 0 && (
              <button type="button" className="btn btn-sm" onClick={goBack}>Back</button>
            )}
            <button ref={nextRef} type="button" className="btn btn-sm btn-primary" onClick={goNext}>
              {nextLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
