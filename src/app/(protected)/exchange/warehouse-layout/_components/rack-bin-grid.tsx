"use client";

import { useMemo } from "react";

import { STOCK_HOLDING_TYPES, type NodeOccupancy, type StorageNodeDto } from "@/types/warehouse-layout";

/** Mọi node con cháu của `rootId`. */
export function descendantsOf(rootId: string, nodes: StorageNodeDto[]): StorageNodeDto[] {
  const byParent = new Map<string, StorageNodeDto[]>();
  for (const n of nodes) {
    if (!n.parentId) continue;
    const list = byParent.get(n.parentId) ?? [];
    list.push(n);
    byParent.set(n.parentId, list);
  }
  const out: StorageNodeDto[] = [];
  const stack = [...(byParent.get(rootId) ?? [])];
  while (stack.length) {
    const n = stack.pop()!;
    out.push(n);
    stack.push(...(byParent.get(n.id) ?? []));
  }
  return out;
}

/** Màu ô theo độ đầy, cùng thang với chú thích 3D. */
export function fillClass(occ: NodeOccupancy | undefined): string {
  if (!occ || occ.unitCount + occ.placementQty === 0) return "border-border bg-muted/40";
  if (occ.damagedCount > 0) return "border-red-500/60 bg-red-500/15";
  if (occ.fill == null || occ.fill < 0.7) return "border-emerald-500/60 bg-emerald-500/15";
  if (occ.fill < 1) return "border-amber-500/60 bg-amber-500/15";
  return "border-red-500/60 bg-red-500/25";
}

/** Chữ tooltip chỗ đã dùng của một ô: «3/4 chiếc», có hàng ghi sẵn thì «3 chiếc + 4 ghi sẵn / 4». */
function binUsageText(occ: NodeOccupancy | undefined): string {
  const units = occ?.unitCount ?? 0;
  const declared = occ?.placementQty ?? 0;
  const capacity = occ?.capacity;
  if (declared > 0) {
    const capacityPart = capacity != null ? ` / ${capacity}` : "";
    return `${units} chiếc + ${declared} ghi sẵn${capacityPart}`;
  }
  const capacityPart = capacity != null ? `/${capacity}` : "";
  return `${units}${capacityPart} chiếc`;
}

/** Mã ngắn của ô trong kệ: bỏ tiền tố mã kệ và tầng («A-03-L2-B01» → «B01»). */
export function shortBinCode(bin: StorageNodeDto, rackCode: string): string {
  return bin.code.startsWith(`${rackCode}-`) ? bin.code.slice(rackCode.length + 1).replace(/^L\d+-/, "") : bin.code;
}

/** Lưới ô của một kệ nhìn từ mặt trước: tầng cao ở trên, màu theo độ đầy; bấm một ô để mở ô đó. */
export function RackBinGrid({
  rack,
  nodes,
  occupancyById,
  activeId,
  onPick,
}: {
  rack: StorageNodeDto;
  nodes: StorageNodeDto[];
  occupancyById: Map<string, NodeOccupancy>;
  activeId?: string | null;
  onPick: (node: StorageNodeDto) => void;
}) {
  const levels = useMemo(() => {
    const bins = descendantsOf(rack.id, nodes).filter((n) => STOCK_HOLDING_TYPES.includes(n.type));
    const byLevel = new Map<number, StorageNodeDto[]>();
    for (const b of bins) {
      const key = b.levelIndex ?? 0;
      byLevel.set(key, [...(byLevel.get(key) ?? []), b]);
    }
    return [...byLevel.entries()]
      .sort(([a], [b]) => b - a)
      .map(([level, list]) => ({
        level,
        bins: list.sort(
          (a, b) => (a.bayIndex ?? 0) - (b.bayIndex ?? 0) || (a.slotIndex ?? 0) - (b.slotIndex ?? 0) || a.code.localeCompare(b.code),
        ),
      }));
  }, [rack.id, nodes]);

  if (levels.length === 0) return <p className="text-xs text-muted-foreground">Kệ {rack.code} chưa có ô chứa hàng.</p>;

  return (
    <div className="flex flex-col gap-1.5">
      {levels.map(({ level, bins }) => (
        <div key={level} className="flex items-center gap-1.5">
          <span className="w-6 shrink-0 text-[10px] text-muted-foreground">T{level}</span>
          <div className="flex flex-1 flex-wrap gap-1">
            {bins.map((b) => {
              const occ = occupancyById.get(b.id);
              const inactive = b.status !== "ACTIVE";
              return (
                <button
                  key={b.id}
                  type="button"
                  title={`${b.code} · ${binUsageText(occ)}${inactive ? " · ngừng dùng" : ""}`}
                  onClick={() => onPick(b)}
                  className={`h-8 min-w-11 rounded border px-1.5 font-mono text-[11px] text-foreground transition-colors hover:border-primary ${fillClass(occ)} ${
                    b.id === activeId ? "ring-2 ring-primary ring-offset-1 ring-offset-background" : ""
                  } ${inactive ? "opacity-40" : ""}`}
                >
                  {shortBinCode(b, rack.code)}
                  {occ?.unitCount ? <span className="ml-1 text-muted-foreground">{occ.unitCount}</span> : null}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 text-[10px] text-muted-foreground">
        <Legend className="border-border bg-muted/40" label="Trống" />
        <Legend className="border-emerald-500/60 bg-emerald-500/15" label="Còn chỗ" />
        <Legend className="border-amber-500/60 bg-amber-500/15" label="Gần đầy" />
        <Legend className="border-red-500/60 bg-red-500/25" label="Đầy / có hỏng" />
      </div>
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={`inline-block size-2.5 rounded-sm border ${className}`} />
      {label}
    </span>
  );
}
