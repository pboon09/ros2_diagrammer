import { create } from "zustand";

type Offsets = Record<string, number>;

interface RowOffsetsState {
  byNode: Record<string, Offsets>;
  version: number;
  report: (nodeId: string, offsets: Offsets) => void;
}

const same = (a: Offsets | undefined, b: Offsets) => {
  if (!a) return false;
  const keys = Object.keys(b);
  if (keys.length !== Object.keys(a).length) return false;
  return keys.every((k) => Math.abs((a[k] ?? -1) - b[k]!) < 0.5);
};

export const useRowOffsets = create<RowOffsetsState>((set, get) => ({
  byNode: {},
  version: 0,
  report: (nodeId, offsets) => {
    if (same(get().byNode[nodeId], offsets)) return;
    set((s) => ({ byNode: { ...s.byNode, [nodeId]: offsets }, version: s.version + 1 }));
  },
}));

export function measureRows(card: HTMLElement): Offsets {
  const border = card.clientTop;
  const offsets: Offsets = {};
  for (const row of Array.from(card.querySelectorAll<HTMLElement>("[data-endpoint-id]"))) {
    let y = row.offsetHeight / 2;
    let el: HTMLElement | null = row;
    while (el && el !== card) {
      y += el.offsetTop;
      el = el.offsetParent as HTMLElement | null;
    }
    offsets[row.dataset.endpointId!] = y + border;
  }
  return offsets;
}
