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

/**
 * Lớp màu của ô trong lưới 2D, dùng chung cho ô và chú thích để hai nơi luôn khớp.
 * «Có hàng hỏng» là màu tím, khác hẳn đỏ của «Đầy» (WL-09); cùng màu với khối đánh dấu hỏng ở 3D.
 */
const BIN_FILL_CLASS = {
  empty: "border-border bg-muted/40",
  low: "border-emerald-500/60 bg-emerald-500/15",
  mid: "border-amber-500/60 bg-amber-500/15",
  full: "border-red-500/60 bg-red-500/25",
  damaged: "border-violet-500/60 bg-violet-500/20",
} as const;

/** Màu ô theo độ đầy, cùng thang với chú thích 3D. Có hàng hỏng thì ưu tiên tô màu hỏng để người xem chú ý trước. */
export function fillClass(occ: NodeOccupancy | undefined): string {
  if (!occ || occ.unitCount + occ.placementQty === 0) return BIN_FILL_CLASS.empty;
  if (occ.damagedCount > 0) return BIN_FILL_CLASS.damaged;
  if (occ.fill == null || occ.fill < 0.7) return BIN_FILL_CLASS.low;
  if (occ.fill < 1) return BIN_FILL_CLASS.mid;
  return BIN_FILL_CLASS.full;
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
  // Mỗi cột là một (bay, slot) của kệ, chung cho mọi tầng: xoá một ô thì chỗ đó để trống chứ các ô sau không dồn sang trái.
  const { levels, columnCount } = useMemo(() => {
    const bins = descendantsOf(rack.id, nodes).filter((n) => STOCK_HOLDING_TYPES.includes(n.type));
    const colKey = (b: StorageNodeDto) => `${b.bayIndex ?? 0}:${b.slotIndex ?? 0}`;
    const columns = [...new Map(bins.map((b) => [colKey(b), [b.bayIndex ?? 0, b.slotIndex ?? 0] as const])).entries()]
      .sort(([, a], [, b]) => a[0] - b[0] || a[1] - b[1])
      .map(([key]) => key);
    const columnOf = new Map(columns.map((key, i) => [key, i + 1]));
    const byLevel = new Map<number, (StorageNodeDto & { column: number })[]>();
    for (const b of bins) {
      const key = b.levelIndex ?? 0;
      byLevel.set(key, [...(byLevel.get(key) ?? []), { ...b, column: columnOf.get(colKey(b)) ?? 1 }]);
    }
    return {
      columnCount: columns.length,
      levels: [...byLevel.entries()]
        .sort(([a], [b]) => b - a)
        .map(([level, list]) => ({ level, bins: list.sort((a, b) => a.column - b.column || a.code.localeCompare(b.code)) })),
    };
  }, [rack.id, nodes]);

  if (levels.length === 0) return <p className="text-xs text-muted-foreground">Kệ {rack.code} chưa có ô chứa hàng.</p>;

  return (
    <div className="flex flex-col gap-1.5">
      {levels.map(({ level, bins }) => (
        <div key={level} className="flex items-center gap-1.5">
          <span className="w-6 shrink-0 text-[10px] text-muted-foreground">T{level}</span>
          <div className="grid flex-1 gap-1" style={{ gridTemplateColumns: `repeat(${columnCount}, minmax(2.75rem, 1fr))` }}>
            {bins.map((b) => {
              const occ = occupancyById.get(b.id);
              const inactive = rack.status !== "ACTIVE" || b.status !== "ACTIVE";
              return (
                <button
                  key={b.id}
                  type="button"
                  style={{ gridColumn: b.column }}
                  title={`${b.code} · ${binUsageText(occ)}${inactive ? " · ngừng dùng" : ""}`}
                  onClick={() => onPick(b)}
                  className={`h-8 rounded border px-1.5 font-mono text-[11px] text-foreground transition-colors hover:border-primary ${fillClass(occ)} ${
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
        <Legend className={BIN_FILL_CLASS.empty} label="Trống" />
        <Legend className={BIN_FILL_CLASS.low} label="Còn chỗ" />
        <Legend className={BIN_FILL_CLASS.mid} label="Gần đầy" />
        <Legend className={BIN_FILL_CLASS.full} label="Đầy" />
        <Legend className={BIN_FILL_CLASS.damaged} label="Có hàng hỏng" />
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
