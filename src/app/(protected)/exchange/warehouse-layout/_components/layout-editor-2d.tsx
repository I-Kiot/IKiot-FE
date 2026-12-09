"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Maximize, RotateCw, ZoomIn, ZoomOut } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { StorageLayout, StorageNodeDto } from "@/types/warehouse-layout";
import type { NodeDraft } from "./use-warehouse-layout";
import {
  EDGE_COLORS,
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
  mode: "pan" | "node" | "rotate";
  startClientX: number;
  startClientY: number;
  startView: View;
  /** Vị trí gốc của các node đang kéo. */
  origins: Record<string, { posX: number; posY: number }>;
  primaryId: string | null;
  moved: boolean;
  shift: boolean;
  /** Xoay bằng tay cầm: tâm node (mét), góc con trỏ và góc node lúc bắt đầu (độ). */
  rotate?: { cx: number; cy: number; startPointer: number; startRotation: number };
}

/** Khoảng cách tay cầm xoay tính từ cạnh trên của node, và bán kính của nó (pixel). */
const ROTATE_HANDLE_GAP_PX = 22;
const ROTATE_HANDLE_RADIUS_PX = 11;
/** Gần bội 90° trong khoảng này thì hít vào cho thẳng; Shift thì bước 15°. */
const ROTATE_MAGNET_DEG = 4;

/** Góc kéo tay: làm tròn 1°, hít vào 0/90/180/270, Shift bước 15°. */
function snapRotation(deg: number, shift: boolean): number {
  if (shift) return normalizeAngle(Math.round(deg / 15) * 15);
  const right = Math.round(deg / 90) * 90;
  if (Math.abs(deg - right) <= ROTATE_MAGNET_DEG) return normalizeAngle(right);
  return normalizeAngle(Math.round(deg));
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
  // Lề tính theo pixel: trên / trái đủ chỗ cho số đo «Rộng / Dài», dưới chừa dòng gợi ý và thanh phóng to.
  const padX = 32;
  const padTop = 32;
  const padBottom = 52;
  const availH = Math.max(size.h - padTop - padBottom, 1);
  const s = Math.max(MIN_SCALE, Math.min(Math.max(size.w - padX * 2, 1) / layout.width, availH / layout.depth));
  return { s, x: -(size.w / s - layout.width) / 2, y: layout.depth / 2 - (padTop + availH / 2) / s };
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

/** Nút công cụ trên sơ đồ có tooltip; bọc span để nút bị khoá vẫn hiện tooltip. */
function ToolTip({ label, side = "left", children }: { label: string; side?: "left" | "top"; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex">{children}</span>
      </TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  );
}

/** Mặt bằng 2D bằng SVG thuần, đơn vị mét: kéo nền để pan, lăn chuột để zoom, kéo node gốc có snap. */
export function LayoutEditor2D({ layout, nodes, selectedIds, onSelect, onMove, canEdit, highlightIds }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  // Null = chưa chỉnh tay, dùng khung vừa sàn.
  const [userView, setUserView] = useState<View | null>(null);
  const drag = useRef<DragState | null>(null);
  // Node đang được xoay bằng tay cầm: hiện số độ cạnh tay cầm.
  const [rotatingId, setRotatingId] = useState<string | null>(null);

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

  const fit = size && size.w > 0 ? fitView(size, layout) : null;
  // Chọn đúng một kệ / khu trên sàn thì hiện tay cầm xoay.
  const handleNode =
    selectedIds.length === 1 ? (rootNodes.find((n) => n.id === selectedIds[0]) ?? null) : null;
  const view: View | null = userView ?? fit;
  // 100% = vừa khung (cả sàn hiện trọn), như lúc mới mở.
  const zoomPct = view && fit ? Math.round((view.s / fit.s) * 100) : 100;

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

  /** Toạ độ mét dưới con trỏ. */
  const worldAt = (clientX: number, clientY: number, v: View) => {
    const rect = wrapRef.current!.getBoundingClientRect();
    return { x: v.x + (clientX - rect.left) / v.s, y: v.y + (clientY - rect.top) / v.s };
  };

  const startRotate = (e: React.PointerEvent, node: StorageNodeDto) => {
    e.stopPropagation();
    if (!view || !canEdit) return;
    const r = nodeRect(node);
    const p = worldAt(e.clientX, e.clientY, view);
    drag.current = {
      mode: "rotate",
      startClientX: e.clientX,
      startClientY: e.clientY,
      startView: view,
      origins: {},
      primaryId: node.id,
      moved: false,
      shift: e.shiftKey,
      rotate: {
        cx: r.cx,
        cy: r.cy,
        startPointer: (Math.atan2(p.y - r.cy, p.x - r.cx) * 180) / Math.PI,
        startRotation: r.rotation,
      },
    };
    setRotatingId(node.id);
    wrapRef.current?.focus();
    wrapRef.current?.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (d.mode === "rotate" && d.rotate && d.primaryId) {
      d.moved = true;
      const p = worldAt(e.clientX, e.clientY, d.startView);
      const pointer = (Math.atan2(p.y - d.rotate.cy, p.x - d.rotate.cx) * 180) / Math.PI;
      onMove(d.primaryId, { rotation: snapRotation(d.rotate.startRotation + pointer - d.rotate.startPointer, e.shiftKey) });
      return;
    }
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
    setRotatingId(null);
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
    <div className="relative flex flex-col lg:min-h-0 lg:flex-1">
      <div
        ref={wrapRef}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="h-[560px] w-full touch-none lg:h-auto lg:min-h-0 lg:flex-1 overflow-hidden rounded-lg border bg-muted/30 outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
              className="fill-background"
              pointerEvents="none"
            />
            <rect x={0} y={0} width={layout.width} height={layout.depth} fill="url(#wl-grid)" pointerEvents="none" />
            <FloorEdges width={layout.width} length={layout.depth} scale={view.s} />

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
            {canEdit && handleNode ? (
              <RotateHandle
                node={handleNode}
                scale={view.s}
                showAngle={rotatingId === handleNode.id}
                onPointerDown={(e) => startRotate(e, handleNode)}
              />
            ) : null}
          </svg>
        ) : null}
      </div>

      <div className="absolute right-2 top-2 flex flex-col gap-1">
        <ToolTip label="Vừa khung (100%)">
          <Button size="icon" variant="secondary" className="size-8" onClick={() => setUserView(null)}>
            <Maximize className="size-4" />
          </Button>
        </ToolTip>
        {canEdit ? (
          <ToolTip label={selectedIds.length === 0 ? "Chọn kệ / khu để xoay 90° (R)" : "Xoay 90° (R)"}>
            <Button
              size="icon"
              variant="secondary"
              className="size-8"
              disabled={selectedIds.length === 0}
              onClick={() => rotateSelected(90)}
            >
              <RotateCw className="size-4" />
            </Button>
          </ToolTip>
        ) : null}
      </div>

      {/* Thanh phóng to / thu nhỏ, hiện mức phóng theo phần trăm so với vừa khung. */}
      <div className="absolute bottom-2 right-2 flex items-center gap-1 rounded-md border bg-background/90 p-1 shadow-sm">
        <ToolTip label="Thu nhỏ (lăn chuột xuống)" side="top">
          <Button
            size="icon"
            variant="ghost"
            className="size-7"
            disabled={!view || view.s <= MIN_SCALE + 1e-6}
            onClick={() => zoomCenter(0.8)}
          >
            <ZoomOut className="size-4" />
          </Button>
        </ToolTip>
        <ToolTip label="Mức phóng so với vừa khung. Bấm để về 100%" side="top">
          <button
            type="button"
            className="min-w-14 rounded px-1 text-center text-xs font-medium tabular-nums hover:bg-muted"
            onClick={() => setUserView(null)}
          >
            {zoomPct}%
          </button>
        </ToolTip>
        <ToolTip label="Phóng to (lăn chuột lên)" side="top">
          <Button
            size="icon"
            variant="ghost"
            className="size-7"
            disabled={!view || view.s >= MAX_SCALE - 1e-6}
            onClick={() => zoomCenter(1.25)}
          >
            <ZoomIn className="size-4" />
          </Button>
        </ToolTip>
      </div>
      {/* Gợi ý thao tác nằm trong khung sơ đồ, góc dưới trái; chừa chỗ cho thanh phóng to bên phải. */}
      <p className="pointer-events-none absolute bottom-2 left-2 right-40 w-fit rounded-md bg-background/85 px-2 py-1 text-[11px] text-muted-foreground shadow-sm">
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
        {/* Đang chọn: tô hai cạnh rộng và hai cạnh dài bằng hai màu, để biết chiều nào là «Rộng», chiều nào là «Dài». */}
        {isSelected ? <RectEdges w={r.w} d={r.d} /> : null}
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

/** Bốn cạnh của hình chữ nhật tâm (0, 0): cạnh rộng (trên / dưới) và cạnh dài (trái / phải) khác màu. */
function RectEdges({ w, d, strokeWidth = 3 }: { w: number; d: number; strokeWidth?: number }) {
  const x = w / 2;
  const y = d / 2;
  const edge = (key: string, x1: number, y1: number, x2: number, y2: number, color: string) => (
    <line
      key={key}
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      vectorEffect="non-scaling-stroke"
      pointerEvents="none"
    />
  );
  return (
    <>
      {edge("t", -x, -y, x, -y, EDGE_COLORS.width)}
      {edge("b", -x, y, x, y, EDGE_COLORS.width)}
      {edge("l", -x, -y, -x, y, EDGE_COLORS.length)}
      {edge("r", x, -y, x, y, EDGE_COLORS.length)}
    </>
  );
}

/** Viền mặt bằng hai màu kèm số đo «Rộng … m» phía trên và «Dài … m» bên trái; chữ tính theo pixel. */
function FloorEdges({ width, length, scale }: { width: number; length: number; scale: number }) {
  const font = 11 / scale;
  const gap = 8 / scale;
  return (
    <g pointerEvents="none">
      <g transform={`translate(${width / 2} ${length / 2})`}>
        <RectEdges w={width} d={length} />
      </g>
      <text
        x={width / 2}
        y={-gap}
        fontSize={font}
        fontWeight={600}
        textAnchor="middle"
        fill={EDGE_COLORS.width}
      >
        Rộng {roundMeters(width)} m
      </text>
      <text
        x={-gap}
        y={length / 2}
        fontSize={font}
        fontWeight={600}
        textAnchor="middle"
        fill={EDGE_COLORS.length}
        transform={`rotate(-90 ${-gap} ${length / 2})`}
      >
        Dài {roundMeters(length)} m
      </text>
    </g>
  );
}

/**
 * Tay cầm xoay trên cạnh trên của node (theo góc hiện tại): giữ và kéo quanh tâm để xoay.
 * Kích thước tính theo pixel nên không đổi khi phóng to / thu nhỏ.
 */
function RotateHandle({
  node,
  scale,
  showAngle,
  onPointerDown,
}: {
  node: StorageNodeDto;
  scale: number;
  showAngle: boolean;
  onPointerDown: (e: React.PointerEvent) => void;
}) {
  const r = nodeRect(node);
  const gap = ROTATE_HANDLE_GAP_PX / scale;
  const radius = ROTATE_HANDLE_RADIUS_PX / scale;
  const icon = (ROTATE_HANDLE_RADIUS_PX * 1.2) / scale;
  const hy = -r.d / 2 - gap - radius;
  return (
    <g transform={`translate(${r.cx} ${r.cy}) rotate(${r.rotation})`}>
      <line
        x1={0}
        x2={0}
        y1={-r.d / 2}
        y2={hy + radius}
        className="stroke-sky-600"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
        pointerEvents="none"
      />
      <g onPointerDown={onPointerDown} className="cursor-grab active:cursor-grabbing">
        <title>Giữ và kéo để xoay (Shift: bước 15°)</title>
        <circle
          cx={0}
          cy={hy}
          r={radius}
          className="fill-background stroke-sky-600"
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
        <RotateCw
          x={-icon / 2}
          y={hy - icon / 2}
          width={icon}
          height={icon}
          className="text-sky-600"
          pointerEvents="none"
        />
      </g>
      {showAngle ? (
        <g transform={`translate(0 ${hy - radius - 4 / scale}) rotate(${-r.rotation})`} pointerEvents="none">
          <text
            textAnchor="middle"
            dominantBaseline="auto"
            fontSize={12 / scale}
            className="fill-foreground font-medium"
          >
            {Math.round(r.rotation)}°
          </text>
        </g>
      ) : null}
    </g>
  );
}
