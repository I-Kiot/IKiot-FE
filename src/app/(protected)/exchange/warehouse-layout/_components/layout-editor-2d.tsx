"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Maximize, RotateCw, ZoomIn, ZoomOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { StorageLayout, StorageNodeDto } from "@/types/warehouse-layout";
import type { NodeDraft } from "./use-warehouse-layout";
import {
  findViolations,
  isRootNode,
  nodeRect,
  normalizeAngle,
  roundMeters,
  snap,
} from "./layout-geometry";

interface View {
  /** Toạ độ mét của góc trên-trái màn hình. */
  x: number;
  y: number;
  /** Số pixel trên một mét. */
  s: number;
}

interface DragState {
  mode: "pan" | "node";
  startClientX: number;
  startClientY: number;
  startView: View;
  /** Vị trí gốc của các node đang kéo. */
  origins: Record<string, { posX: number; posY: number }>;
  primaryId: string | null;
  moved: boolean;
  shift: boolean;
}

const MIN_SCALE = 4;
const MAX_SCALE = 400;
const CLICK_SLOP_PX = 3;

const NODE_STYLE: Record<string, string> = {
  RACK: "fill-sky-500/15 stroke-sky-600",
  AREA: "fill-emerald-500/5 stroke-emerald-600",
  FLOOR_ZONE: "fill-amber-500/15 stroke-amber-600",
  DISPLAY_ZONE: "fill-violet-500/15 stroke-violet-600",
  AISLE: "fill-slate-400/15 stroke-slate-400",
};

function fitView(size: { w: number; h: number }, layout: StorageLayout): View {
  const margin = 1;
  const s = Math.max(
    MIN_SCALE,
    Math.min(size.w / (layout.width + margin * 2), size.h / (layout.depth + margin * 2)),
  );
  return { s, x: -(size.w / s - layout.width) / 2, y: -(size.h / s - layout.depth) / 2 };
}

interface Props {
  layout: StorageLayout;
  nodes: StorageNodeDto[];
  selectedIds: string[];
  onSelect: (ids: string[]) => void;
  onMove: (id: string, patch: Partial<NodeDraft>) => void;
  canEdit: boolean;
  /** Node (kể cả ô con) khớp tìm kiếm; ô con hiện bằng kệ chứa nó. */
  highlightIds?: readonly string[];
}

/** Mặt bằng 2D bằng SVG thuần, đơn vị mét: kéo nền để pan, lăn chuột để zoom, kéo node gốc có snap. */
export function LayoutEditor2D({ layout, nodes, selectedIds, onSelect, onMove, canEdit, highlightIds }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  // Null = chưa chỉnh tay, dùng khung vừa sàn.
  const [userView, setUserView] = useState<View | null>(null);
  const drag = useRef<DragState | null>(null);

  const rootNodes = useMemo(() => nodes.filter(isRootNode), [nodes]);
  const violations = useMemo(() => findViolations(nodes, layout.width, layout.depth), [nodes, layout]);
  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  // Quy mọi node khớp về node gốc hiện trên mặt bằng.
  const litRoots = useMemo(() => {
    if (!highlightIds?.length) return null;
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const set = new Set<string>();
    for (const id of highlightIds) {
      let cur = byId.get(id);
      while (cur && !isRootNode(cur) && cur.parentId) cur = byId.get(cur.parentId);
      if (cur) set.add(cur.id);
    }
    return set;
  }, [highlightIds, nodes]);

  // Theo dõi kích thước khung để viewBox luôn khớp tỉ lệ pixel.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const view: View | null = userView ?? (size && size.w > 0 ? fitView(size, layout) : null);

  const zoomAt = useCallback((clientX: number, clientY: number, factor: number) => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const v = view;
    if (!v) return;
    const s = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.s * factor));
    // Giữ điểm dưới con trỏ đứng yên.
    const wx = v.x + px / v.s;
    const wy = v.y + py / v.s;
    setUserView({ s, x: wx - px / s, y: wy - py / s });
  }, [view]);

  // Bánh xe cần listener không thụ động để chặn cuộn trang.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : 1 / 1.15);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const zoomCenter = (factor: number) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (rect) zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
  };

  const rotateSelected = useCallback(
    (delta: number) => {
      if (!canEdit) return;
      for (const id of selectedIds) {
        const n = nodes.find((x) => x.id === id);
        if (n && isRootNode(n)) onMove(id, { rotation: normalizeAngle((n.rotation ?? 0) + delta) });
      }
    },
    [canEdit, nodes, onMove, selectedIds],
  );

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === "r" || e.key === "R") {
      e.preventDefault();
      rotateSelected(e.shiftKey ? -90 : 90);
    } else if (e.key === "Escape") {
      onSelect([]);
    }
  };

  const startNodeDrag = (e: React.PointerEvent, node: StorageNodeDto) => {
    e.stopPropagation();
    if (!view) return;
    const shift = e.shiftKey;
    let ids = selectedIds;
    if (shift) {
      // Shift chỉ đổi lựa chọn, chưa kéo.
      ids = selected.has(node.id) ? selectedIds.filter((i) => i !== node.id) : [...selectedIds, node.id];
      onSelect(ids);
    } else if (!selected.has(node.id)) {
      ids = [node.id];
      onSelect(ids);
    }
    wrapRef.current?.focus();
    if (!canEdit || shift) return;
    const origins: DragState["origins"] = {};
    for (const id of ids) {
      const n = nodes.find((x) => x.id === id);
      if (n && isRootNode(n)) origins[id] = { posX: n.posX, posY: n.posY };
    }
    drag.current = {
      mode: "node",
      startClientX: e.clientX,
      startClientY: e.clientY,
      startView: view,
      origins,
      primaryId: node.id,
      moved: false,
      shift,
    };
    wrapRef.current?.setPointerCapture(e.pointerId);
  };

  const startPan = (e: React.PointerEvent) => {
    if (!view) return;
    wrapRef.current?.focus();
    drag.current = {
      mode: "pan",
      startClientX: e.clientX,
      startClientY: e.clientY,
      startView: view,
      origins: {},
      primaryId: null,
      moved: false,
      shift: e.shiftKey,
    };
    wrapRef.current?.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dxPx = e.clientX - d.startClientX;
    const dyPx = e.clientY - d.startClientY;
    if (!d.moved && Math.hypot(dxPx, dyPx) < CLICK_SLOP_PX) return;
    d.moved = true;
    if (d.mode === "pan") {
      setUserView({ ...d.startView, x: d.startView.x - dxPx / d.startView.s, y: d.startView.y - dyPx / d.startView.s });
      return;
    }
    const dx = dxPx / d.startView.s;
    const dy = dyPx / d.startView.s;
    const primary = d.primaryId ? d.origins[d.primaryId] : undefined;
    if (!primary) return;
    // Snap theo node đang cầm, các node còn lại giữ nguyên khoảng cách.
    const sdx = snap(primary.posX + dx, layout.gridStep) - primary.posX;
    const sdy = snap(primary.posY + dy, layout.gridStep) - primary.posY;
    for (const [id, o] of Object.entries(d.origins)) {
      onMove(id, { posX: roundMeters(o.posX + sdx), posY: roundMeters(o.posY + sdy) });
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (wrapRef.current?.hasPointerCapture(e.pointerId)) wrapRef.current.releasePointerCapture(e.pointerId);
    // Bấm nền không kéo thì bỏ chọn.
    if (d && d.mode === "pan" && !d.moved && !d.shift) onSelect([]);
  };

  // Lưới thưa dần khi thu nhỏ để không dày đặc.
  const gridStep = useMemo(() => {
    if (!view) return layout.gridStep;
    const mult = Math.max(1, Math.ceil(8 / (layout.gridStep * view.s)));
    return layout.gridStep * mult;
  }, [view, layout.gridStep]);

  return (
    <div className="relative">
      <div
        ref={wrapRef}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="h-[560px] w-full touch-none overflow-hidden rounded-lg border bg-muted/30 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {view && size ? (
          <svg
            width={size.w}
            height={size.h}
            viewBox={`${view.x} ${view.y} ${size.w / view.s} ${size.h / view.s}`}
            className="block select-none"
          >
            <defs>
              <pattern id="wl-grid" width={gridStep} height={gridStep} patternUnits="userSpaceOnUse">
                <path
                  d={`M ${gridStep} 0 L 0 0 0 ${gridStep}`}
                  fill="none"
                  className="stroke-border"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              </pattern>
            </defs>
            {/* Nền bắt sự kiện kéo để pan. */}
            <rect
              x={view.x - 1}
              y={view.y - 1}
              width={size.w / view.s + 2}
              height={size.h / view.s + 2}
              className="fill-transparent"
              onPointerDown={startPan}
            />
            <rect
              x={0}
              y={0}
              width={layout.width}
              height={layout.depth}
              className="fill-background stroke-foreground/60"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
            <rect x={0} y={0} width={layout.width} height={layout.depth} fill="url(#wl-grid)" pointerEvents="none" />

            {/* Vùng (AREA) vẽ trước để kệ nằm trên. */}
            {[...rootNodes]
              .sort((a, b) => Number(b.type === "AREA") - Number(a.type === "AREA"))
              .map((node) => (
                <NodeShape
                  key={node.id}
                  node={node}
                  bad={violations.has(node.id)}
                  isSelected={selected.has(node.id)}
                  lit={litRoots ? litRoots.has(node.id) : null}
                  editable={canEdit}
                  onPointerDown={(e) => startNodeDrag(e, node)}
                />
              ))}
          </svg>
        ) : null}
      </div>

      <div className="absolute right-2 top-2 flex flex-col gap-1">
        <Button size="icon" variant="secondary" className="size-8" onClick={() => zoomCenter(1.25)} title="Phóng to">
          <ZoomIn className="size-4" />
        </Button>
        <Button size="icon" variant="secondary" className="size-8" onClick={() => zoomCenter(0.8)} title="Thu nhỏ">
          <ZoomOut className="size-4" />
        </Button>
        <Button
          size="icon"
          variant="secondary"
          className="size-8"
          onClick={() => setUserView(null)}
          title="Vừa khung"
        >
          <Maximize className="size-4" />
        </Button>
        {canEdit ? (
          <Button
            size="icon"
            variant="secondary"
            className="size-8"
            disabled={selectedIds.length === 0}
            onClick={() => rotateSelected(90)}
            title="Xoay 90° (R)"
          >
            <RotateCw className="size-4" />
          </Button>
        ) : null}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Kéo nền để di chuyển, lăn chuột để phóng to. Shift để chọn nhiều
        {canEdit ? ", R để xoay 90°. Đỏ là chồng lấn hoặc ra ngoài sàn." : "."}
      </p>
    </div>
  );
}

function NodeShape({
  node,
  bad,
  isSelected,
  lit,
  editable,
  onPointerDown,
}: {
  node: StorageNodeDto;
  bad: boolean;
  isSelected: boolean;
  /** Null = không đang tìm; true sáng nổi, false mờ. */
  lit: boolean | null;
  editable: boolean;
  onPointerDown: (e: React.PointerEvent) => void;
}) {
  const r = nodeRect(node);
  const style = bad ? "fill-red-500/30 stroke-red-600" : (NODE_STYLE[node.type] ?? NODE_STYLE.AREA);
  const spec = node.type === "RACK" ? node.rackSpec : null;
  const label = node.name ? `${node.code} ${node.name}` : node.code;
  const fontSize = Math.min(0.45, r.w / Math.max(4, label.length * 0.6));

  return (
    <g
      onPointerDown={onPointerDown}
      className={editable ? "cursor-move" : "cursor-pointer"}
      opacity={lit === false ? 0.3 : 1}
    >
      <g transform={`translate(${r.cx} ${r.cy}) rotate(${r.rotation})`}>
        <rect
          x={-r.w / 2}
          y={-r.d / 2}
          width={r.w}
          height={r.d}
          className={style}
          strokeWidth={isSelected ? 3 : 1.5}
          strokeDasharray={node.type === "AREA" || node.type === "AISLE" ? "6 4" : undefined}
          vectorEffect="non-scaling-stroke"
        />
        {spec
          ? Array.from({ length: spec.bays - 1 }, (_, i) => (
              <line
                key={i}
                x1={-r.w / 2 + (i + 1) * spec.bayWidth}
                x2={-r.w / 2 + (i + 1) * spec.bayWidth}
                y1={-r.d / 2}
                y2={r.d / 2}
                className="stroke-sky-600/70"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            ))
          : null}
        {spec && spec.sides > 1 ? (
          <line
            x1={-r.w / 2}
            x2={r.w / 2}
            y1={0}
            y2={0}
            className="stroke-sky-600/40"
            strokeWidth={1}
            strokeDasharray="4 3"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
        {lit ? (
          <rect
            x={-r.w / 2 - 0.1}
            y={-r.d / 2 - 0.1}
            width={r.w + 0.2}
            height={r.d + 0.2}
            fill="none"
            className="stroke-amber-500"
            strokeWidth={4}
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />
        ) : null}
        {isSelected ? (
          <rect
            x={-r.w / 2}
            y={-r.d / 2}
            width={r.w}
            height={r.d}
            fill="none"
            className="stroke-primary"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />
        ) : null}
      </g>
      {/* Nhãn không xoay theo node để luôn đọc được. */}
      <text
        x={r.cx}
        y={r.cy}
        fontSize={fontSize}
        textAnchor="middle"
        dominantBaseline="middle"
        className="fill-foreground"
        pointerEvents="none"
      >
        {label}
      </text>
    </g>
  );
}
