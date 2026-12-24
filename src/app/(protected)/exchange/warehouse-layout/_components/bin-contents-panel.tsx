"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, ChevronRight, Loader2, Plus, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { StockUnitTimelineSheet } from "@/app/(protected)/products/_components/item-detail/stock-unit-timeline-sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { useLiveTick } from "@/hooks/use-live-refresh";
import { productApi } from "@/lib/api/product";
import { getApiErrorBody } from "@/lib/api/error-codes";
import { getApiErrorMessage } from "@/lib/api/staff-mapper";
import { storageNodeApi } from "@/lib/api/warehouse-layout";
import { CHANGE_RESOURCES } from "@/types/change-feed";
import type { LocationType } from "@/types/location";
import {
  STOCK_HOLDING_TYPES,
  type NodeContentUnit,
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
  /** Mở một ô khác ở panel (bấm mã ô của chiếc khi đang xem kệ). */
  onSelect: (id: string) => void;
  /** Tải lại sơ đồ / độ đầy sau thao tác. */
  onChanged: () => void;
}

interface SkuGroup {
  productItemId: string;
  sku: string;
  productName: string;
  units: NodeContentUnit[];
  damaged: number;
  bins: number;
}

/** Gộp chiếc theo SKU, nhóm nhiều chiếc lên trước. */
function groupBySku(units: NodeContentUnit[]): SkuGroup[] {
  const map = new Map<string, SkuGroup>();
  for (const u of units) {
    const key = u.productItem.id;
    let g = map.get(key);
    if (!g) {
      g = {
        productItemId: key,
        sku: u.productItem.sku || u.productItem.productCode || "",
        productName: u.productItem.productName,
        units: [],
        damaged: 0,
        bins: 0,
      };
      map.set(key, g);
    }
    g.units.push(u);
    if (!u.isSellable) g.damaged += 1;
  }
  for (const g of map.values()) g.bins = new Set(g.units.map((u) => u.storageNode?.id ?? "")).size;
  return [...map.values()].sort((a, b) => b.units.length - a.units.length || a.sku.localeCompare(b.sku));
}

/**
 * Hàng ở một vị trí, gộp theo SKU (mở nhóm mới thấy serial). Ở ô thì chọn chiếc để chuyển ô; ở kệ thì chỉ đọc và
 * bấm mã ô để mở ô đó. Khai báo «hàng hay để ở đây» (số khoảng) là phần phụ, thu gọn ở cuối.
 */
export function BinContentsPanel({ node, nodes, locationId, locationType, canEditPlacement, canMove, onSelect, onChanged }: Props) {
  const holding = STOCK_HOLDING_TYPES.includes(node.type);
  const [contents, setContents] = useState<NodeContentsDto | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  // Nhóm SKU người dùng đã bấm mở / đóng (đảo so với mặc định).
  const [toggled, setToggled] = useState<Set<string>>(new Set());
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
  const groups = useMemo(() => groupBySku(data?.units ?? []), [data]);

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
  const canPick = holding && canMove && units.length > 0;
  const binCode = (id: string | undefined) => (id ? nodes.find((n) => n.id === id)?.code : undefined);

  const isOpen = (id: string) => (groups.length <= 1) !== toggled.has(id);
  const toggleOpen = (id: string) =>
    setToggled((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const setPick = (ids: string[], on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  // Gộp placement theo SKU khi xem kệ / tầng (chỉ đọc).
  const merged = holding
    ? placements
    : [
        ...placements
          .reduce((m, p) => {
            const cur = m.get(p.productItemId);
            if (cur) cur.quantity = (cur.quantity ?? 0) + (p.quantity ?? 0);
            else m.set(p.productItemId, { ...p, isDefault: false });
            return m;
          }, new Map<string, NodePlacement>())
          .values(),
      ];

  return (
    <div className="flex flex-col gap-3 border-t pt-3 text-sm text-foreground">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">{holding ? "Hàng trong ô" : "Hàng trong kệ"}</span>
        {groups.length > 0 ? <span className="text-xs text-muted-foreground">{groups.length} mặt hàng</span> : null}
      </div>

      {units.length === 0 ? (
        <p className="text-xs text-muted-foreground">Chưa có chiếc nào được cất ở đây.</p>
      ) : (
        <div className="max-h-80 divide-y overflow-y-auto overscroll-contain rounded-md border">
          {groups.map((g) => {
            const open = isOpen(g.productItemId);
            const ids = g.units.map((u) => u.id);
            const pickedHere = ids.filter((id) => picked.has(id)).length;
            const shown = g.units.slice(0, MAX_LISTED_UNITS);
            return (
              <div key={g.productItemId}>
                <div className="flex items-center gap-2 px-2 py-1.5">
                  {canPick ? (
                    <Checkbox
                      aria-label={`Chọn mọi chiếc ${g.sku}`}
                      checked={pickedHere === ids.length ? true : pickedHere > 0 ? "indeterminate" : false}
                      onCheckedChange={(v) => setPick(ids, v === true)}
                    />
                  ) : null}
                  <button type="button" className="flex min-w-0 flex-1 items-center gap-1.5 text-left" onClick={() => toggleOpen(g.productItemId)}>
                    <ChevronRight className={`size-3.5 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium">{g.productName}</span>
                      <span className="block truncate font-mono text-[11px] text-muted-foreground">{g.sku}</span>
                    </span>
                    <span className="shrink-0 text-right text-xs">
                      <span className="font-semibold">{g.units.length}</span> chiếc
                      {!holding ? <span className="block text-[11px] text-muted-foreground">{g.bins} ô</span> : null}
                    </span>
                  </button>
                  {g.damaged > 0 ? <Badge variant="destructive">{g.damaged} hỏng</Badge> : null}
                </div>
                {open ? (
                  <ul className="bg-muted/30 pb-1">
                    {shown.map((u) => (
                      <li key={u.id} className="flex items-center gap-2 py-1 pl-8 pr-2">
                        {canPick ? <Checkbox checked={picked.has(u.id)} onCheckedChange={(v) => setPick([u.id], v === true)} /> : null}
                        <button
                          type="button"
                          className="min-w-0 flex-1 truncate text-left font-mono text-xs hover:underline"
                          title="Xem lịch sử chiếc"
                          onClick={() => setTimelineId(u.id)}
                        >
                          {u.serialCode}
                        </button>
                        {!u.isSellable ? <Badge variant="destructive">Hỏng</Badge> : null}
                        {!holding && u.storageNode ? (
                          <button
                            type="button"
                            className="shrink-0 rounded px-1 font-mono text-[11px] text-primary hover:bg-muted"
                            title="Mở ô này"
                            onClick={() => onSelect(u.storageNode!.id)}
                          >
                            {binCode(u.storageNode.id) ?? u.storageNode.code}
                          </button>
                        ) : null}
                      </li>
                    ))}
                    {g.units.length > shown.length ? (
                      <li className="py-1 pl-8 pr-2 text-xs text-muted-foreground">
                        Còn {g.units.length - shown.length} chiếc nữa (đang chỉ hiện {MAX_LISTED_UNITS}).
                      </li>
                    ) : null}
                  </ul>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {canPick && picked.size > 0 ? (
        <div className="flex items-center gap-2">
          <Button size="sm" className="flex-1" onClick={() => setMoving(true)}>
            <ArrowRightLeft className="size-4" />
            Chuyển {picked.size} chiếc sang ô khác
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setPicked(new Set())}>
            Bỏ chọn
          </Button>
        </div>
      ) : null}

      <Collapsible className="flex flex-col gap-2">
        <CollapsibleTrigger className="group flex items-center gap-1.5 text-left text-xs text-muted-foreground hover:text-foreground">
          <ChevronRight className="size-3.5 transition-transform group-data-[state=open]:rotate-90" />
          Hàng hay để ở đây
          {merged.length > 0 ? <Badge variant="secondary">{merged.length} mặt hàng</Badge> : null}
        </CollapsibleTrigger>
        <CollapsibleContent className="flex flex-col gap-2">
          <p className="text-xs text-muted-foreground">
            Ghi lại hàng nào thường để ở ô này, khoảng bao nhiêu cái. Dùng cho hàng không quét từng chiếc khi cất. Đây chỉ
            là số tự ghi, bán hàng không tự trừ.
          </p>
          {merged.length === 0 ? <p className="text-xs text-muted-foreground">Chưa ghi hàng nào ở ô này.</p> : null}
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
                <span className="shrink-0">{p.quantity != null ? `khoảng ${p.quantity}` : "-"}</span>
              </div>
            ),
          )}
          {holding && canEditPlacement ? (
            <AddPlacement nodeId={node.id} locationId={locationId} locationType={locationType} existing={placements} onChanged={refresh} />
          ) : null}
        </CollapsibleContent>
      </Collapsible>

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

/**
 * Câu báo khi số ghi sẵn làm ô vượt sức chứa, đọc từ `details` của lỗi `STORAGE_NODE_FULL`.
 * Thiếu số liệu thì chỉ báo chung là ô không đủ chỗ.
 */
function placementFullMessage(error: unknown): string {
  const body = getApiErrorBody(error) as { details?: { capacity?: unknown; current?: unknown; declared?: unknown; free?: unknown } } | undefined;
  const details = body?.details;
  const capacity = details?.capacity;
  const current = details?.current;
  const declared = details?.declared;
  const free = details?.free;
  const hasNumbers =
    typeof capacity === "number" && typeof current === "number" && typeof declared === "number" && typeof free === "number";
  if (!hasNumbers) return "Không lưu được: ô không đủ chỗ cho số lượng này.";
  return `Không lưu được: ô chứa tối đa ${capacity}, đang có ${current} chiếc đã cất và ${declared} ghi sẵn của hàng khác, chỉ còn trống ${free}.`;
}

/** Một dòng placement: sửa số lượng khoảng, đặt mặc định, xoá. */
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

  // Lỗi vượt sức chứa của lần lưu gần nhất; hiện ngay dưới dòng cho tới khi người dùng sửa lại số.
  const [capacityError, setCapacityError] = useState<string | null>(null);

  const resetQty = () => setQty(placement.quantity == null ? "" : String(placement.quantity));

  const saveQty = () => {
    const next = qty.trim() === "" ? null : Math.floor(Number(qty));
    if (next !== null && (!Number.isFinite(next) || next < 0)) return resetQty();
    if (next === placement.quantity) return;
    void saveQuantity(next);
  };

  /** Lưu số ghi sẵn; vượt sức chứa thì BE chặn hẳn (WL-07) → báo còn trống bao nhiêu và trả ô nhập về số cũ. */
  const saveQuantity = async (next: number | null) => {
    setBusy(true);
    try {
      await storageNodeApi.setPlacement(nodeId, placement.productItemId, { quantity: next });
      setCapacityError(null);
      onChanged();
    } catch (e) {
      resetQty();
      const body = getApiErrorBody(e);
      if (body?.code === "STORAGE_NODE_FULL") {
        setCapacityError(placementFullMessage(e));
      } else {
        toast.error(getApiErrorMessage(e));
      }
    } finally {
      setBusy(false);
    }
  };

  const over = stock !== undefined && (placement.quantity ?? 0) > stock;

  return (
    <div className="flex flex-col gap-0.5 rounded-md border p-2">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="font-mono text-xs">{placement.sku}</div>
          <div className="truncate text-xs text-muted-foreground">{placement.productName}</div>
        </div>
        <span className="text-xs text-muted-foreground">khoảng</span>
        <Input
          className="h-7 w-16 text-xs"
          type="number"
          min={0}
          value={qty}
          disabled={!canEdit || busy}
          onChange={(e) => {
            setQty(e.target.value);
            setCapacityError(null);
          }}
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
              title="Xóa thông tin khai báo"
              onClick={() => void run(() => storageNodeApi.removePlacement(nodeId, placement.productItemId))}
            >
              <Trash2 className="size-4" />
            </Button>
          </>
        ) : placement.isDefault ? (
          <Star className="size-4 fill-amber-400 text-amber-500" />
        ) : null}
      </div>
      {capacityError ? <p className="text-xs text-destructive">{capacityError}</p> : null}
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
        Thêm hàng hay để ở đây
      </Button>
    );
  }

  const taken = new Set(existing.map((p) => p.productItemId));
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <Input className="h-8" autoFocus placeholder="Tìm tên hoặc mã hàng" value={q} onChange={(e) => setQ(e.target.value)} />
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
