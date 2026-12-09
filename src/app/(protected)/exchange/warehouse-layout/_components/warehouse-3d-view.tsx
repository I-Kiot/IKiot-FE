"use client";

import dynamic from "next/dynamic";
import { useCallback, useMemo, useState } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import type { NodeOccupancy, StorageLayout, StorageNodeDto } from "@/types/warehouse-layout";
import { BIN_COLORS } from "./three/scene-model";
import { EDGE_COLORS } from "./layout-geometry";

// three / R3F chạm window nên chỉ tải ở client.
const WarehouseScene = dynamic(() => import("./three/warehouse-scene"), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full rounded-none" />,
});

interface Props {
  layout: Pick<StorageLayout, "width" | "depth" | "height" | "gridStep">;
  nodes: StorageNodeDto[];
  occupancy: NodeOccupancy[] | null | undefined;
  selectedNodeId?: string | null;
  onSelect?: (nodeId: string) => void;
  /** Node sáng lên, ô khác mờ đi (FE-9). */
  highlightIds?: readonly string[];
  /** Camera bay tới các node này (FE-9). */
  focusNodeIds?: readonly string[];
}

const LEGEND = [
  { color: BIN_COLORS.empty, label: "Trống / chưa có dữ liệu" },
  { color: BIN_COLORS.low, label: "< 70%" },
  { color: BIN_COLORS.mid, label: "70 - 99%" },
  { color: BIN_COLORS.full, label: "Đầy (100%+)" },
  { color: BIN_COLORS.damaged, label: "Có hàng hỏng" },
];

/** Tab "Xem 3D": khung cố định chứa cảnh three.js, chú thích màu và tên ô đang trỏ. */
export function Warehouse3DView({ layout, nodes, occupancy, selectedNodeId, onSelect, highlightIds, focusNodeIds }: Props) {
  const [hoverId, setHoverId] = useState<string | null>(null);
  const onHover = useCallback((id: string | null) => setHoverId(id), []);
  const highlightSet = useMemo(() => (highlightIds?.length ? new Set(highlightIds) : undefined), [highlightIds]);
  const hovered = hoverId ? nodes.find((n) => n.id === hoverId) : null;

  return (
    <div className="relative h-[560px] w-full overflow-hidden lg:h-full rounded-lg border bg-muted/30">
      <WarehouseScene
        layout={layout}
        nodes={nodes}
        occupancy={occupancy ?? []}
        selectedNodeId={selectedNodeId}
        onSelect={onSelect}
        onHover={onHover}
        highlightIds={highlightSet}
        focusNodeIds={focusNodeIds}
      />
      <div className="pointer-events-none absolute left-2 top-2 flex flex-col gap-1 rounded-md bg-background/85 p-2 text-xs shadow-sm">
        {LEGEND.map((l) => (
          <div key={l.label} className="flex items-center gap-2">
            <span className="size-3 rounded-sm" style={{ backgroundColor: l.color }} />
            {l.label}
          </div>
        ))}
        <div className="mt-1 flex items-center gap-2 border-t pt-1">
          <span className="h-1 w-3 rounded-full" style={{ backgroundColor: EDGE_COLORS.width }} />
          Cạnh rộng
        </div>
        <div className="flex items-center gap-2">
          <span className="h-1 w-3 rounded-full" style={{ backgroundColor: EDGE_COLORS.length }} />
          Cạnh dài
        </div>
      </div>
      {hovered ? (
        <div className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-background/90 px-2 py-1 text-xs shadow-sm">
          {hovered.code}
          {hovered.name ? ` - ${hovered.name}` : ""}
        </div>
      ) : null}
      <div className="pointer-events-none absolute bottom-2 right-2 text-xs text-muted-foreground">
        Kéo để xoay, cuộn để phóng to, chuột phải để dịch
      </div>
    </div>
  );
}
