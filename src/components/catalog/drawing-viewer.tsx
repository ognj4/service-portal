"use client";
// Interactive SVG drawing: zoom (wheel, buttons, two-finger pinch, double tap), drag to move, and numbers that exist
// in the parts table are clickable. The chosen position is marked on the drawing and in the table, and the position
// of the row under the mouse in the table is lightly marked (preview). The drawing can also go full screen.
// The SVG is cleaned on upload (see lib/drawings/svg.ts), so we insert it directly. It loads
// only when the drawing is shown (src = /api/drawings/<id>), not in the page HTML: big drawings
// used too much memory on the server and on phones.
import { useEffect, useRef, useState } from "react";
import { Expand, Maximize, Minus, Plus, Shrink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { findPositionElements } from "@/lib/drawings/positions";
import { useT } from "@/lib/i18n/client";

const SVG_NS = "http://www.w3.org/2000/svg";

type Box = { x: number; y: number; w: number; h: number };
type View = { root: SVGSVGElement; base: Box; box: Box };

function applyBox(view: View | null, box: Box) {
  if (!view) return;
  view.box = box;
  view.root.setAttribute("viewBox", `${box.x} ${box.y} ${box.w} ${box.h}`);
}

/** Zoom around a point (in drawing coordinates); factor < 1 zooms in. */
function zoomView(view: View | null, factor: number, cx?: number, cy?: number) {
  if (!view) return;
  const { box, base } = view;
  const w = Math.min(Math.max(box.w * factor, base.w / 40), base.w * 4);
  const f = w / box.w;
  const x0 = cx ?? box.x + box.w / 2;
  const y0 = cy ?? box.y + box.h / 2;
  applyBox(view, { x: x0 - (x0 - box.x) * f, y: y0 - (y0 - box.y) * f, w, h: box.h * f });
}

export function DrawingViewer({
  src,
  title,
  labels,
  selected,
  hovered = null,
  onSelect,
}: {
  /** URL the drawing SVG is loaded from. */
  src: string;
  title: string;
  /** Position (key) → short text for the tooltip, e.g. "P-100 Spark plug". Only these positions are clickable. */
  labels: Map<string, string>;
  selected: string | null;
  /** Position of the row under the mouse in the table (marked more lightly). */
  hovered?: string | null;
  onSelect: (key: string) => void;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const t = useT();
  const [fullscreen, setFullscreen] = useState(false);
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const viewRef = useRef<View | null>(null);
  const [tooltip, setTooltip] = useState<{ key: string; x: number; y: number } | null>(null);
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  });

  const apply = (box: Box) => applyBox(viewRef.current, box);
  const zoom = (factor: number, cx?: number, cy?: number) => zoomView(viewRef.current, factor, cx, cy);

  // Loading the drawing.
  useEffect(() => {
    // A new drawing gets a new instance (key in the parent), so the state doesn't need a reset.
    const controller = new AbortController();
    fetch(src, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then(setSvg)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [src]);

  // Insert the drawing and set up the clickable positions.
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !svg) return;
    host.innerHTML = svg;
    const root = host.querySelector("svg");
    if (!root) return;

    const vb = root.viewBox.baseVal;
    let base: Box;
    if (vb && vb.width > 0 && vb.height > 0) {
      base = { x: vb.x, y: vb.y, w: vb.width, h: vb.height };
    } else {
      const w = parseFloat(root.getAttribute("width") ?? "");
      const h = parseFloat(root.getAttribute("height") ?? "");
      if (w > 0 && h > 0) base = { x: 0, y: 0, w, h };
      else {
        const b = root.getBBox();
        base = { x: b.x, y: b.y, w: b.width || 100, h: b.height || 100 };
      }
    }
    root.removeAttribute("width");
    root.removeAttribute("height");
    root.setAttribute("preserveAspectRatio", "xMidYMid meet");
    root.setAttribute("role", "img");
    root.setAttribute("aria-label", title);
    root.style.width = "100%";
    root.style.height = "100%";
    root.style.display = "block";
    viewRef.current = { root, base, box: base };
    applyBox(viewRef.current, base);

    // Behind every number that exists in the table we draw a box that gets highlighted.
    for (const [key, elements] of findPositionElements(root)) {
      if (!labels.has(key)) continue;
      for (const el of elements) {
        if (!(el instanceof SVGGraphicsElement)) continue;
        const b = el.getBBox();
        const pad = Math.max(b.width, b.height) * 0.35 + 1;
        const rect = document.createElementNS(SVG_NS, "rect");
        rect.setAttribute("x", String(b.x - pad));
        rect.setAttribute("y", String(b.y - pad));
        rect.setAttribute("width", String(b.width + pad * 2));
        rect.setAttribute("height", String(b.height + pad * 2));
        rect.setAttribute("rx", String(pad));
        rect.setAttribute("class", "sp-hit");
        rect.setAttribute("data-sp-key", key);
        const transform = el.getAttribute("transform");
        if (transform) rect.setAttribute("transform", transform);
        el.parentNode?.insertBefore(rect, el);
        el.setAttribute("data-sp-key", key);
      }
    }

    // Dragging moves the drawing; a click without moving picks a position.
    // On touch screens two fingers zoom (pinch) and move at the same time, and a double tap zooms in.
    const pointers = new Map<number, { x: number; y: number }>();
    let drag: { x: number; y: number; box: Box; moved: boolean } | null = null;
    let pinch: { dist: number; mid: { x: number; y: number }; box: Box } | null = null;
    let lastTap = { time: 0, x: 0, y: 0 };
    const scale = () => {
      const view = viewRef.current!;
      return Math.max(view.box.w / host.clientWidth, view.box.h / host.clientHeight);
    };
    const keyAt = (target: EventTarget | null) =>
      target instanceof Element ? target.closest("[data-sp-key]")?.getAttribute("data-sp-key") ?? null : null;
    const twoPointers = () => {
      const [a, b] = Array.from(pointers.values());
      return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
    };
    /** Screen point → drawing coordinates for a given view box (the drawing is centered and "meet"-scaled). */
    const toDrawing = (box: Box, clientX: number, clientY: number) => {
      const r = host.getBoundingClientRect();
      const s = Math.max(box.w / r.width, box.h / r.height);
      return {
        x: box.x + box.w / 2 + (clientX - (r.left + r.width / 2)) * s,
        y: box.y + box.h / 2 + (clientY - (r.top + r.height / 2)) * s,
      };
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        drag = { x: e.clientX, y: e.clientY, box: viewRef.current!.box, moved: false };
      } else if (pointers.size === 2) {
        drag = null;
        for (const id of pointers.keys()) if (!host.hasPointerCapture(id)) host.setPointerCapture(id);
        const { dist, mid } = twoPointers();
        pinch = { dist, mid, box: viewRef.current!.box };
        setTooltip(null);
      }
    };
    const onMove = (e: PointerEvent) => {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pointers.size >= 2) {
        // The point of the drawing that was under the middle of the fingers stays under it.
        const view = viewRef.current!;
        const { dist, mid } = twoPointers();
        const start = pinch.box;
        const w = Math.min(Math.max((start.w * pinch.dist) / dist, view.base.w / 40), view.base.w * 4);
        const f = w / start.w;
        const box = { x: 0, y: 0, w, h: start.h * f };
        const anchor = toDrawing(start, pinch.mid.x, pinch.mid.y);
        const now = toDrawing({ ...box, x: 0, y: 0 }, mid.x, mid.y);
        applyBox(view, { ...box, x: anchor.x - now.x, y: anchor.y - now.y });
        return;
      }
      if (drag && (drag.moved || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4)) {
        if (!drag.moved) host.setPointerCapture(e.pointerId);
        drag.moved = true;
        const s = scale();
        applyBox(viewRef.current, { ...drag.box, x: drag.box.x - (e.clientX - drag.x) * s, y: drag.box.y - (e.clientY - drag.y) * s });
        setTooltip(null);
        return;
      }
      const key = keyAt(e.target);
      if (key && e.pointerType === "mouse") {
        const r = host.getBoundingClientRect();
        setTooltip({ key, x: e.clientX - r.left, y: e.clientY - r.top });
      } else setTooltip(null);
    };
    const onUp = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return;
      if (pinch) {
        if (pointers.size < 2) {
          pinch = null;
          // The finger that stays on the screen continues moving the drawing.
          const rest = Array.from(pointers.values())[0];
          drag = rest ? { x: rest.x, y: rest.y, box: viewRef.current!.box, moved: true } : null;
        }
        return;
      }
      if (drag && !drag.moved && e.type === "pointerup") {
        const key = keyAt(e.target);
        if (key) onSelectRef.current(key);
        else if (e.pointerType === "touch") {
          // Double tap on an empty spot zooms in around it.
          const double = e.timeStamp - lastTap.time < 300 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30;
          lastTap = double ? { time: 0, x: 0, y: 0 } : { time: e.timeStamp, x: e.clientX, y: e.clientY };
          if (double) {
            const p = toDrawing(viewRef.current!.box, e.clientX, e.clientY);
            zoomView(viewRef.current, 1 / 2, p.x, p.y);
          }
        }
      }
      drag = null;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const ctm = root.getScreenCTM();
      if (!ctm) return;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
      zoomView(viewRef.current, e.deltaY > 0 ? 1.2 : 1 / 1.2, p.x, p.y);
    };
    const onLeave = () => setTooltip(null);

    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerup", onUp);
    host.addEventListener("pointercancel", onUp);
    host.addEventListener("pointerleave", onLeave);
    host.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointercancel", onUp);
      host.removeEventListener("pointerleave", onLeave);
      host.removeEventListener("wheel", onWheel);
      host.innerHTML = "";
      viewRef.current = null;
    };
  }, [svg, title, labels]);

  // Highlighting the chosen position and the position of the row under the mouse.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    for (const el of host.querySelectorAll(".sp-hit")) {
      const key = el.getAttribute("data-sp-key");
      el.classList.toggle("sp-active", key === selected);
      el.classList.toggle("sp-hover", key === hovered && key !== selected);
    }
  }, [selected, hovered, svg, labels]);

  // Full screen: also notices leaving with the Esc key.
  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === frameRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void frameRef.current?.requestFullscreen?.();
  };

  return (
    <div ref={frameRef} className="drawing-viewer relative overflow-hidden rounded-xl border bg-white">
      <style>{`
        .drawing-viewer .sp-hit { fill: transparent; stroke: color-mix(in oklab, var(--primary) 45%, transparent); stroke-width: 1.5px; vector-effect: non-scaling-stroke; cursor: pointer; }
        .drawing-viewer .sp-hit:hover { fill: color-mix(in oklab, var(--primary) 18%, transparent); }
        .drawing-viewer .sp-hit.sp-hover { fill: color-mix(in oklab, var(--primary) 22%, transparent); stroke: var(--primary); }
        .drawing-viewer:fullscreen .dv-host { height: 100vh; }
        .drawing-viewer .sp-hit.sp-active { fill: color-mix(in oklab, var(--primary) 35%, transparent); stroke: var(--primary); stroke-width: 2.5px; }
        .drawing-viewer [data-sp-key]:not(.sp-hit) { pointer-events: none; }
      `}</style>
      <div ref={hostRef} className="dv-host h-[28rem] w-full cursor-grab touch-none select-none active:cursor-grabbing md:h-[36rem]" />
      {!svg && (
        <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
          {failed ? t("The drawing could not be loaded.") : t("Loading…")}
        </p>
      )}
      {tooltip && labels.get(tooltip.key) && (
        <div
          className="pointer-events-none absolute z-10 max-w-64 rounded-md bg-foreground px-2 py-1 text-xs text-background shadow"
          style={{ left: tooltip.x + 12, top: tooltip.y + 12 }}
        >
          <span className="font-semibold">{t("Pos.")} {tooltip.key}</span> · {labels.get(tooltip.key)}
        </div>
      )}
      <p className="pointer-events-none absolute bottom-2 left-3 hidden text-xs text-muted-foreground pointer-fine:sm:block">
        {t("Scroll to zoom · drag to move · click a number to find the part")}
      </p>
      <p className="pointer-events-none absolute right-3 bottom-2 left-3 hidden text-xs text-muted-foreground pointer-coarse:block">
        {t("Pinch to zoom · drag to move · tap a number to find the part")}
      </p>
      <div className="absolute top-2 right-2 flex flex-col gap-1">
        <Button type="button" size="icon" variant="outline" aria-label={t("Zoom in")} onClick={() => zoom(1 / 1.4)}>
          <Plus />
        </Button>
        <Button type="button" size="icon" variant="outline" aria-label={t("Zoom out")} onClick={() => zoom(1.4)}>
          <Minus />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="outline"
          aria-label={t("Fit to view")}
          onClick={() => viewRef.current && apply(viewRef.current.base)}
        >
          <Maximize />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="outline"
          aria-label={fullscreen ? t("Exit full screen") : t("Full screen")}
          onClick={toggleFullscreen}
        >
          {fullscreen ? <Shrink /> : <Expand />}
        </Button>
      </div>
    </div>
  );
}
