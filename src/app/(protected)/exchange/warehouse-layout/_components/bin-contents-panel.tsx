"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, Loader2, Plus, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { StockUnitTimelineSheet } from "@/app/(protected)/products/_components/item-detail/stock-unit-timeline-sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useLiveTick } from "@/hooks/use-live-refresh";
import { productApi } from "@/lib/api/product";
import { getApiErrorMessage } from "@/lib/api/staff-mapper";
import { storageNodeApi } from "@/lib/api/warehouse-layout";
import { CHANGE_RESOURCES } from "@/types/change-feed";
import type { LocationType } from "@/types/location";
import {
  STOCK_HOLDING_TYPES,
  type NodeContentsDto,
  type NodePlacement,
  type StorageNodeDto,
} from "@/types/warehouse-layout";
import { MoveUnitsDialog } from "./move-units-dialog";

const LIVE_RESOURCES = [CHANGE_RESOURCES.WAREHOUSE_LAYOUTS, CHANGE_RESOURCES.STOCK_UNITS] as const;
const MAX_LISTED_UNITS = 100;

interface Props {
  node: StorageNodeDto;
  nodes: StorageNodeDto[];
  locationId: string;
  locationType: LocationType | null;
  /** Quyền sửa khai báo placement (warehouse_layout:update). */
  canEditPlacement: boolean;
  /** Quyền chuyển chiếc (stock_units:move). */
  canMove: boolean;
  /** Tải lại sơ đồ / độ đầy sau thao tác. */
  onChanged: () => void;
}

/** Nội dung một vị trí: chiếc trong ô, số lượng khai báo (≈) và chuyển ô. Kệ / tầng thì chỉ đọc, gộp con. */
export function BinContentsPanel({ node, nodes, locationId, locationType, canEditPlacement, canMove, onChanged }: Props) {
  const holding = STOCK_HOLDING_TYPES.includes(node.type);
  const [contents, setContents] = useState<NodeContentsDto | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [timelineId, setTimelineId] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [stockBySku, setStockBySku] = useState<Record<string, number>>({});
  const liveTick = useLiveTick({ resources: LIVE_RESOURCES });

  // Tải nội dung khi đổi ô hoặc có thay đổi trực tiếp.
  useEffect(() => {
    let cancelled = false;
    storageNodeApi
      .getContents(node.id)
      .then((res) => {
        if (cancelled) return;
        setContents(res);
        setLoadedFor(node.id);
        setError(null);
        // Bỏ chọn các chiếc không còn trong ô.
        setPicked((prev) => new Set([...prev].filter((id) => res.units.some((u) => u.id === id))));
      })
      .catch((e) => !cancelled && setError(getApiErrorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [node.id, liveTick, reloadKey]);

  const refresh = useCallback(() => {
    setReloadKey((k) => k + 1);
    onChanged();
  }, [onChanged]);

  const data = loadedFor === node.id ? contents : null;
  const placements = useMemo(() => data?.placements ?? [], [data]);

  // Tồn từng SKU tại nơi này, để cảnh báo khi số khai báo vượt tồn.
  const placementKey = placements.map((p) => p.productItemId).join(",");
  useEffect(() => {
    if (!placementKey || !locationType) return;
    let cancelled = false;
    productApi
      .search({ itemIds: placementKey, locationId, locationType, limit: 50 })
      .then((res) => {
        if (cancelled) return;
        const map: Record<string, number> = {};
        for (const p of res.data) for (const it of p.items ?? []) if (typeof it.stock === "number") map[it.id] = it.stock;
        setStockBySku(map);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [placementKey, locationId, locationType]);

  if (error && !data) return <p className="text-xs text-destructive">{error}</p>;
  if (!data) return <Loader2 className="mx-auto size-4 animate-spin" />;

  const units = data.units;
  const damaged = units.filter((u) => !u.isSellable).length;
  const shown = units.slice(0, MAX_LISTED_UNITS);
  const canPick = holding && canMove;

  const togglePick = (id: string, on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  // Gộp placement theo SKU khi xem kệ / tầng (chỉ đọc).
  const merged = holding
    ? placements
    : [...placements.reduce((m, p) => {
        const cur = m.get(p.productItemId);
        if (cur) cur.quantity = (cur.quantity ?? 0) + (p.quantity ?? 0);
        else m.set(p.productItemId, { ...p, isDefault: false });
        return m;
      }, new Map<string, NodePlacement>()).values()];

  return (
    <div className="flex flex-col gap-3 border-t pt-3 text-sm text-foreground">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{holding ? "Hàng trong ô" : "Tổng hợp (gộp các ô con)"}</span>
        <Badge variant="secondary">{units.length} chiếc</Badge>
        {damaged > 0 ? <Badge variant="destructive">{damaged} hỏng</Badge> : null}
      </div>

      {units.length === 0 ? (
        <p className="text-xs text-muted-foreground">Chưa có chiếc nào được cất ở đây.</p>
      ) : (
        <ul className="max-h-64 divide-y overflow-y-auto rounded-md border">
          {shown.map((u) => (
            <li key={u.id} className="flex items-center gap-2 px-2 py-1.5">
              {canPick ? (
                <Checkbox checked={picked.has(u.id)} onCheckedChange={(v) => togglePick(u.id, v === true)} />
              ) : null}
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setTimelineId(u.id)}>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-xs">{u.serialCode}</span>
                  {!u.isSellable ? <Badge variant="destructive">Hỏng</Badge> : null}
                  {!holding && u.storageNode ? (
                    <span className="font-mono text-xs text-muted-foreground">{u.storageNode.code}</span>
                  ) : null}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {u.productItem.productName}
                  {u.productItem.sku ? ` - ${u.productItem.sku}` : ""}
                </div>
              </button>
            </li>
          ))}
          {units.length > shown.length ? (
            <li className="px-2 py-1.5 text-xs text-muted-foreground">Còn {units.length - shown.length} chiếc nữa (đang chỉ hiện {MAX_LISTED_UNITS}).</li>
          ) : null}
        </ul>
      )}

      {canPick && units.length > 0 ? (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setPicked(picked.size === units.length ? new Set() : new Set(units.map((u) => u.id)))}
          >
            {picked.size === units.length ? "Bỏ chọn" : "Chọn tất cả"}
          </Button>
          <Button size="sm" disabled={picked.size === 0} onClick={() => setMoving(true)}>
            <ArrowRightLeft className="size-4" />
            Chuyển chiếc sang ô khác ({picked.size})
          </Button>
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <span className="font-medium">Hàng khai báo để ở đây (≈)</span>
        <p className="text-xs text-muted-foreground">Số này chỉ là ước lượng bạn tự ghi, không khớp với sổ kho.</p>
        {merged.length === 0 ? <p className="text-xs text-muted-foreground">Chưa khai báo SKU nào.</p> : null}
        {merged.map((p) =>
          holding ? (
            <PlacementRow
              key={`${p.productItemId}-${p.quantity ?? ""}`}
              nodeId={node.id}
              placement={p}
              stock={stockBySku[p.productItemId]}
              canEdit={canEditPlacement}
              onChanged={refresh}
            />
          ) : (
            <div key={p.productItemId} className="flex items-center justify-between gap-2 text-xs">
              <span className="min-w-0 truncate">
                <span className="font-mono">{p.sku}</span> {p.productName}
              </span>
              <span className="shrink-0">≈ {p.quantity ?? "-"}</span>
            </div>
          ),
        )}
        {holding && canEditPlacement ? (
          <AddPlacement nodeId={node.id} locationId={locationId} locationType={locationType} existing={placements} onChanged={refresh} />
        ) : null}
      </div>

      <StockUnitTimelineSheet unitId={timelineId} onClose={() => setTimelineId(null)} />
      {moving ? (
        <MoveUnitsDialog
          unitIds={[...picked]}
          nodes={nodes}
          fromNodeId={node.id}
          onClose={() => setMoving(false)}
          onDone={() => {
            setPicked(new Set());
            refresh();
          }}
        />
      ) : null}
    </div>
  );
}

/** Một dòng placement: sửa số lượng ≈, đặt mặc định, xoá. */
function PlacementRow({
  nodeId,
  placement,
  stock,
  canEdit,
  onChanged,
}: {
  nodeId: string;
  placement: NodePlacement;
  stock: number | undefined;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [qty, setQty] = useState(placement.quantity == null ? "" : String(placement.quantity));
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      onChanged();
    } catch (e) {
      toast.error(getApiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const saveQty = () => {
    const next = qty.trim() === "" ? null : Math.floor(Number(qty));
    if (next !== null && (!Number.isFinite(next) || next < 0)) return setQty(placement.quantity == null ? "" : String(placement.quantity));
    if (next === placement.quantity) return;
    void run(() => storageNodeApi.setPlacement(nodeId, placement.productItemId, { quantity: next }));
  };

  const over = stock !== undefined && (placement.quantity ?? 0) > stock;

  return (
    <div className="flex flex-col gap-0.5 rounded-md border p-2">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="font-mono text-xs">{placement.sku}</div>
          <div className="truncate text-xs text-muted-foreground">{placement.productName}</div>
        </div>
        <span className="text-xs text-muted-foreground">≈</span>
        <Input
          className="h-7 w-16 text-xs"
          type="number"
          min={0}
          value={qty}
          disabled={!canEdit || busy}
          onChange={(e) => setQty(e.target.value)}
          onBlur={saveQty}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
        {canEdit ? (
          <>
            <Button
              size="icon"
              variant="ghost"
              className="size-7"
              disabled={busy}
              title={placement.isDefault ? "Đang là ô mặc định" : "Đặt làm ô mặc định"}
              onClick={() =>
                void run(() => storageNodeApi.setPlacement(nodeId, placement.productItemId, { isDefault: !placement.isDefault }))
              }
            >
              <Star className={`size-4 ${placement.isDefault ? "fill-amber-400 text-amber-500" : ""}`} />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="size-7 text-destructive"
              disabled={busy}
              title="Xoá khai báo"
              onClick={() => void run(() => storageNodeApi.removePlacement(nodeId, placement.productItemId))}
            >
              <Trash2 className="size-4" />
            </Button>
          </>
        ) : placement.isDefault ? (
          <Star className="size-4 fill-amber-400 text-amber-500" />
        ) : null}
      </div>
      {over ? (
        <p className="text-xs text-amber-600">Số khai báo lớn hơn tồn của nơi này ({stock}).</p>
      ) : null}
    </div>
  );
}

interface FoundItem {
  id: string;
  sku: string;
  productName: string;
}

/** Tìm phiên bản hàng và thêm vào ô như một khai báo mới. */
function AddPlacement({
  nodeId,
  locationId,
  locationType,
  existing,
  onChanged,
}: {
  nodeId: string;
  locationId: string;
  locationType: LocationType | null;
  existing: NodePlacement[];
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<FoundItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Tìm sau khi ngừng gõ.
  useEffect(() => {
    const term = q.trim();
    if (!term) return;
    let cancelled = false;
    const t = setTimeout(() => {
      setLoading(true);
      productApi
        .search({ q: term, limit: 10, ...(locationType ? { locationId, locationType } : {}) })
        .then((res) => {
          if (cancelled) return;
          setFound(
            res.data.flatMap((p) =>
              (p.items ?? []).map((it) => ({ id: it.id, sku: it.sku || it.productCode, productName: it.productName })),
            ),
          );
        })
        .catch(() => !cancelled && setFound([]))
        .finally(() => !cancelled && setLoading(false));
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, locationId, locationType]);

  const add = async (item: FoundItem) => {
    try {
      await storageNodeApi.setPlacement(nodeId, item.id, {});
      setQ("");
      setFound([]);
      setOpen(false);
      onChanged();
    } catch (e) {
      toast.error(getApiErrorMessage(e));
    }
  };

  if (!open) {
    return (
      <Button size="sm" variant="outline" className="self-start" onClick={() => setOpen(true)}>
        <Plus className="size-4" />
        Thêm SKU vào ô
      </Button>
    );
  }

  const taken = new Set(existing.map((p) => p.productItemId));
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <Input className="h-8" autoFocus placeholder="Tìm SKU hoặc tên hàng" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Đóng
        </Button>
      </div>
      {loading ? <Loader2 className="size-4 animate-spin" /> : null}
      {q.trim() && found.length > 0 ? (
        <div className="max-h-40 overflow-y-auto rounded-md border">
          {found.map((it) => (
            <button
              key={it.id}
              type="button"
              disabled={taken.has(it.id)}
              onClick={() => void add(it)}
              className="flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left text-xs hover:bg-muted disabled:opacity-50"
            >
              <span className="min-w-0 truncate">{it.productName}</span>
              <span className="shrink-0 font-mono">{it.sku}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
