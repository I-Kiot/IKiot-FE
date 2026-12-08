"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, MapPin, MousePointerClick, X } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLiveTick } from "@/hooks/use-live-refresh";
import { getApiErrorBody, messageForCode } from "@/lib/api/error-codes";
import { stockUnitApi } from "@/lib/api/stock-unit";
import { CHANGE_RESOURCES } from "@/types/change-feed";
import { UNIT_STATUS_LABELS, type MoveUnitsPayload, type StockUnit } from "@/types/stock-unit";
import { STOCK_HOLDING_TYPES, type NodeOccupancy, type OccupancyDto, type StorageNodeDto } from "@/types/warehouse-layout";
import { SerialScanField, type SerialCheckResult } from "../../shared/serial-scan-field";

// Mảng hằng ở cấp module để tham chiếu ổn định.
const LIVE_RESOURCES = [CHANGE_RESOURCES.STOCK_UNITS] as const;
const PAGE_SIZE = 20;
const MAX_UNITS = 500;

/** Node cất hàng được: ô chứa hàng còn dùng. */
export function isPutawayTarget(node: StorageNodeDto): boolean {
  return STOCK_HOLDING_TYPES.includes(node.type) && node.status === "ACTIVE";
}

/** Số chỗ trống báo trong `details` của lỗi `STORAGE_NODE_FULL`. */
function fullFreeOf(error: unknown): number | null {
  const body = getApiErrorBody(error) as { details?: { free?: unknown } } | undefined;
  const free = body?.details?.free;
  return typeof free === "number" ? free : null;
}

/** Mọi node con cháu của `rootId`. */
function descendantsOf(rootId: string, nodes: StorageNodeDto[]): StorageNodeDto[] {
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
function fillClass(occ: NodeOccupancy | undefined): string {
  if (!occ || occ.unitCount + occ.placementQty === 0) return "border-border bg-muted/40";
  if (occ.damagedCount > 0) return "border-red-500/60 bg-red-500/15";
  if (occ.fill == null || occ.fill < 0.7) return "border-emerald-500/60 bg-emerald-500/15";
  if (occ.fill < 1) return "border-amber-500/60 bg-amber-500/15";
  return "border-red-500/60 bg-red-500/25";
}

/** Lưới ô của một kệ, tầng cao ở trên; bấm một ô để chọn làm ô đích. */
function RackBinGrid({
  rack,
  nodes,
  occupancyById,
  targetId,
  onPick,
}: {
  rack: StorageNodeDto;
  nodes: StorageNodeDto[];
  occupancyById: Map<string, NodeOccupancy>;
  targetId: string | null;
  onPick: (node: StorageNodeDto) => void;
}) {
  const levels = useMemo(() => {
    const bins = descendantsOf(rack.id, nodes).filter(isPutawayTarget);
    const byLevel = new Map<number, StorageNodeDto[]>();
    for (const b of bins) {
      const key = b.levelIndex ?? 0;
      byLevel.set(key, [...(byLevel.get(key) ?? []), b]);
    }
    return [...byLevel.entries()]
      .sort(([a], [b]) => b - a)
      .map(([level, list]) => ({
        level,
        bins: list.sort((a, b) => (a.bayIndex ?? 0) - (b.bayIndex ?? 0) || (a.slotIndex ?? 0) - (b.slotIndex ?? 0) || a.code.localeCompare(b.code)),
      }));
  }, [rack.id, nodes]);

  if (levels.length === 0) return <p className="text-xs text-muted-foreground">Kệ {rack.code} chưa có ô chứa hàng.</p>;

  return (
    <div className="flex flex-col gap-1.5 rounded-md border p-2">
      <span className="text-xs text-muted-foreground">Ô trong kệ {rack.code}</span>
      {levels.map(({ level, bins }) => (
        <div key={level} className="flex items-center gap-1.5">
          <span className="w-7 shrink-0 text-[10px] text-muted-foreground">T{level}</span>
          <div className="flex flex-1 flex-wrap gap-1">
            {bins.map((b) => {
              const occ = occupancyById.get(b.id);
              const active = b.id === targetId;
              return (
                <button
                  key={b.id}
                  type="button"
                  title={`${b.code} · ${occ?.unitCount ?? 0}${occ?.capacity != null ? `/${occ.capacity}` : ""} chiếc`}
                  onClick={() => onPick(b)}
                  className={`h-8 min-w-11 rounded border px-1.5 font-mono text-[11px] transition-colors hover:border-primary ${fillClass(occ)} ${
                    active ? "ring-2 ring-primary ring-offset-1 ring-offset-background" : ""
                  }`}
                >
                  {b.code.startsWith(`${rack.code}-`) ? b.code.slice(rack.code.length + 1).replace(/^L\d+-/, "") : b.code}
                  {occ?.unitCount ? <span className="ml-1 text-muted-foreground">{occ.unitCount}</span> : null}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

interface Props {
  locationId: string;
  /** Sơ đồ và độ đầy lấy từ màn sơ đồ, không tải lại riêng. */
  nodes: StorageNodeDto[];
  occupancy: OccupancyDto | null;
  /** Ô đích: chọn bằng cách bấm trên sơ đồ hoặc quét mã ô ở panel. */
  target: StorageNodeDto | null;
  onTargetChange: (node: StorageNodeDto | null) => void;
  /** Kệ đang chọn trên sơ đồ: hiện lưới ô của kệ để bấm chọn. */
  rack?: StorageNodeDto | null;
  /** Gọi sau khi cất xong để sơ đồ tải lại độ đầy. */
  onMoved: () => void;
}

/** Panel cất hàng / đổi ô gắn bên phải màn sơ đồ kho. */
export function PutawayPanel({ locationId, nodes, occupancy, target, onTargetChange, rack, onMoved }: Props) {
  const [nodeText, setNodeText] = useState("");
  const [nodeError, setNodeError] = useState<string | null>(null);

  const [serials, setSerials] = useState<string[]>([]);
  // Mã ô hiện tại của chiếc đã quét (null = chưa cất), theo serial.
  const [scannedNode, setScannedNode] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);
  const [askFull, setAskFull] = useState<{ payload: MoveUnitsPayload; free: number | null; count: number } | null>(null);

  const [unplaced, setUnplaced] = useState<StockUnit[] | null>(null);
  const [unplacedPage, setUnplacedPage] = useState(1);
  const [unplacedPages, setUnplacedPages] = useState(1);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const scanBoxRef = useRef<HTMLDivElement>(null);
  const liveTick = useLiveTick({ resources: LIVE_RESOURCES });
  const [localTick, setLocalTick] = useState(0);
  const tick = liveTick + localTick;

  // Nạp trang chiếc chưa cất.
  useEffect(() => {
    let alive = true;
    stockUnitApi
      .getList({ locationId, unplaced: true, page: unplacedPage, limit: PAGE_SIZE })
      .then((res) => {
        if (!alive) return;
        setUnplaced(res.data);
        setUnplacedPages(Math.max(1, res.pagination.totalPages));
        const ids = new Set(res.data.map((u) => u.id));
        setPicked((prev) => new Set([...prev].filter((id) => ids.has(id))));
        // Trang cuối hết chiếc sau khi cất thì lùi một trang.
        if (res.data.length === 0 && unplacedPage > 1) setUnplacedPage((p) => p - 1);
      })
      .catch(() => alive && setUnplaced([]));
    return () => {
      alive = false;
    };
  }, [locationId, unplacedPage, tick]);

  const occupancyById = useMemo(() => new Map((occupancy?.nodes ?? []).map((n) => [n.nodeId, n])), [occupancy]);
  const hasHolding = useMemo(() => nodes.some(isPutawayTarget), [nodes]);

  const focusScan = useCallback(() => {
    setTimeout(() => scanBoxRef.current?.querySelector("input")?.focus(), 50);
  }, []);

  // Chọn ô (kể cả bấm trên sơ đồ) thì đưa con trỏ vào ô quét chiếc.
  useEffect(() => {
    if (target) focusScan();
  }, [target, focusScan]);

  /** Tra mã ô quét / gõ trong nodes của nơi. */
  function pickNode(raw: string) {
    const code = raw.trim().toLowerCase();
    if (!code) return;
    const node = nodes.find((n) => n.code.toLowerCase() === code);
    setNodeText("");
    if (!node) return setNodeError(`Không có ô mã ${raw.trim()} ở nơi này`);
    if (!STOCK_HOLDING_TYPES.includes(node.type)) return setNodeError(`${node.code} không phải ô chứa hàng, hãy quét mã ô (BIN) hoặc khu sàn`);
    if (node.status !== "ACTIVE") return setNodeError(`Ô ${node.code} đã ngừng dùng`);
    setNodeError(null);
    onTargetChange(node);
  }

  /** Kiểm một serial: tồn tại, IN_STOCK, đúng nơi. */
  const check = useCallback(
    async (serial: string): Promise<SerialCheckResult> => {
      let unit;
      try {
        unit = await stockUnitApi.getBySerial(serial);
      } catch (error) {
        const body = getApiErrorBody(error);
        if (body?.code === "STOCK_UNIT_NOT_FOUND") return { ok: false, message: `Không tìm thấy serial ${serial}` };
        return { ok: false, message: messageForCode(body?.code) ?? `Không kiểm tra được serial ${serial}` };
      }
      if (unit.status !== "IN_STOCK") {
        return { ok: false, message: `Serial ${unit.serialCode} đang "${UNIT_STATUS_LABELS[unit.status]}", không cất được` };
      }
      if (unit.location?.id !== locationId) {
        return { ok: false, message: `Serial ${unit.serialCode} không thuộc nơi này` };
      }
      setScannedNode((prev) => ({ ...prev, [unit.serialCode]: unit.storageNode?.code ?? null }));
      return { ok: true, serial: unit.serialCode };
    },
    [locationId],
  );

  /** Gửi lệnh cất; đầy ô thì hỏi lại rồi gửi kèm `allowOverCapacity`. */
  async function submit(payload: MoveUnitsPayload, count: number, onDone: () => void) {
    setSaving(true);
    try {
      const res = await stockUnitApi.move(payload);
      toast.success(`Đã cất ${res.moved} chiếc vào ${res.toCode ?? target?.code ?? "ô"}`);
      setAskFull(null);
      onDone();
      setLocalTick((t) => t + 1);
      onMoved();
      focusScan();
    } catch (error) {
      const body = getApiErrorBody(error);
      if (body?.code === "STORAGE_NODE_FULL" && !payload.allowOverCapacity) {
        setAskFull({ payload, free: fullFreeOf(error), count });
      } else {
        setAskFull(null);
        toast.error(messageForCode(body?.code) ?? body?.message ?? "Không cất được");
      }
    } finally {
      setSaving(false);
    }
  }

  function putScanned() {
    if (!target || serials.length === 0) return;
    void submit({ serials, toStorageNodeId: target.id }, serials.length, () => {
      setSerials([]);
      setScannedNode({});
    });
  }

  function putPicked() {
    if (!target || picked.size === 0) return;
    const unitIds = [...picked];
    void submit({ unitIds, toStorageNodeId: target.id }, unitIds.length, () => setPicked(new Set()));
  }

  function togglePick(id: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < MAX_UNITS) next.add(id);
      return next;
    });
  }

  if (!hasHolding) {
    return <p className="text-sm text-muted-foreground">Sơ đồ chưa có ô chứa hàng nào. Chuyển sang “Sắp xếp sơ đồ” để đặt kệ trước khi cất hàng.</p>;
  }

  const occ = target ? occupancyById.get(target.id) : undefined;
  const capacity = target?.capacity ?? occ?.capacity ?? null;
  const unplacedCount = occupancy?.unplacedUnits ?? 0;

  return (
    <div className="flex flex-col gap-3 text-foreground">
      {/* Bước 1: chọn ô (quét hoặc bấm trên sơ đồ) */}
      <section className="flex flex-col gap-2">
        <span className="text-sm font-medium">1. Chọn ô</span>
        {target ? (
          <div className="flex items-center justify-between gap-2 rounded-md border border-primary/60 bg-primary/5 px-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <MapPin className="size-5 shrink-0 text-primary" />
              <div className="min-w-0">
                <p className="truncate font-mono text-base font-semibold">{target.code}</p>
                <p className="text-xs text-muted-foreground">
                  {capacity != null ? `${occ?.unitCount ?? 0}/${capacity} chiếc` : `${occ?.unitCount ?? 0} chiếc, không giới hạn sức chứa`}
                  {target.name ? ` · ${target.name}` : ""}
                </p>
              </div>
            </div>
            <Button size="icon" variant="ghost" className="size-9 shrink-0" title="Bỏ chọn ô" onClick={() => onTargetChange(null)}>
              <X className="size-4" />
            </Button>
          </div>
        ) : (
          <>
            <Input
              className="h-11"
              value={nodeText}
              placeholder="Quét hoặc nhập mã ô rồi Enter"
              aria-label="Mã ô"
              onChange={(e) => setNodeText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  pickNode(nodeText);
                }
              }}
            />
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <MousePointerClick className="size-3.5" /> Hoặc bấm vào một ô trên sơ đồ.
            </p>
          </>
        )}
        {nodeError && !target && <p className="text-xs text-destructive">{nodeError}</p>}
        {rack ? (
          <RackBinGrid rack={rack} nodes={nodes} occupancyById={occupancyById} targetId={target?.id ?? null} onPick={onTargetChange} />
        ) : null}
      </section>

      <Tabs defaultValue="scan">
        <TabsList className="grid h-10 w-full grid-cols-2">
          <TabsTrigger value="scan">Quét chiếc</TabsTrigger>
          <TabsTrigger value="unplaced">
            Chưa cất <Badge variant="secondary" className="ml-1.5">{unplacedCount}</Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="scan" className="flex flex-col gap-3">
          <div ref={scanBoxRef}>
            <SerialScanField
              label="2. Quét chiếc"
              max={MAX_UNITS}
              value={serials}
              onChange={setSerials}
              check={check}
              disabled={!target || saving}
              hint={target ? undefined : "Chọn ô trước"}
            />
          </div>
          {serials.length > 0 && (
            <ul className="max-h-64 divide-y overflow-y-auto rounded-md border text-sm">
              {serials.map((s) => {
                const cur = scannedNode[s];
                return (
                  <li key={s} className="flex items-center justify-between gap-2 px-3 py-2">
                    <span className="font-mono">{s}</span>
                    <span className="text-xs text-muted-foreground">{cur ? `Đang ở ${cur}` : "Chưa cất"}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <Button className="h-11" disabled={!target || serials.length === 0 || saving} onClick={putScanned}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            Cất vào ô{target ? ` ${target.code}` : ""}
            {serials.length ? ` (${serials.length})` : ""}
          </Button>
        </TabsContent>

        <TabsContent value="unplaced" className="flex flex-col gap-3">
          {unplaced === null ? (
            <Skeleton className="h-24 w-full" />
          ) : unplaced.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">Không còn chiếc nào chưa cất.</p>
          ) : (
            <ul className="max-h-80 divide-y overflow-y-auto rounded-md border">
              {unplaced.map((u) => (
                <li key={u.id}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5">
                    <Checkbox checked={picked.has(u.id)} onCheckedChange={() => togglePick(u.id)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-sm">{u.serialCode}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {u.productItem.productName} · {u.productItem.sku || u.productItem.productCode}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {unplacedPages > 1 && (
            <div className="flex items-center justify-between text-sm">
              <Button variant="outline" size="sm" disabled={unplacedPage <= 1} onClick={() => setUnplacedPage((p) => p - 1)}>
                Trước
              </Button>
              <span className="text-muted-foreground">
                {unplacedPage}/{unplacedPages}
              </span>
              <Button variant="outline" size="sm" disabled={unplacedPage >= unplacedPages} onClick={() => setUnplacedPage((p) => p + 1)}>
                Sau
              </Button>
            </div>
          )}
          {!target && picked.size > 0 && <p className="text-xs text-muted-foreground">Chọn ô ở bước 1 để cất.</p>}
          <Button className="h-11" disabled={!target || picked.size === 0 || saving} onClick={putPicked}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            Cất {picked.size || ""} chiếc đã chọn{target ? ` vào ${target.code}` : ""}
          </Button>
        </TabsContent>
      </Tabs>

      <Dialog open={!!askFull} onOpenChange={(v) => !v && !saving && setAskFull(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Ô không đủ chỗ</DialogTitle>
            <DialogDescription>
              {askFull?.free != null ? `Ô còn trống ${askFull.free}, bạn đang cất ${askFull.count} chiếc.` : "Ô đã đầy."} Vẫn cất?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={saving} onClick={() => setAskFull(null)}>
              Hủy
            </Button>
            <Button
              disabled={saving}
              onClick={() => {
                if (!askFull) return;
                const done = askFull.payload.serials
                  ? () => {
                      setSerials([]);
                      setScannedNode({});
                    }
                  : () => setPicked(new Set());
                void submit({ ...askFull.payload, allowOverCapacity: true }, askFull.count, done);
              }}
            >
              {saving && <Loader2 className="size-4 animate-spin" />}
              Vẫn cất
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
