"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, MapPin, Repeat } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { canUpdateWarehouseLayout } from "@/components/sidebar/constants/role-permissions";
import { useLiveTick } from "@/hooks/use-live-refresh";
import { branchApi } from "@/lib/api/branch";
import { getApiErrorBody, messageForCode } from "@/lib/api/error-codes";
import { stockUnitApi } from "@/lib/api/stock-unit";
import { warehouseApi } from "@/lib/api/warehouse";
import { warehouseLayoutApi } from "@/lib/api/warehouse-layout";
import { getCachedUser } from "@/lib/auth";
import { parseLocationKey } from "@/lib/location-key";
import { useAuthStore } from "@/store/auth-store";
import { CHANGE_RESOURCES } from "@/types/change-feed";
import { UNIT_STATUS_LABELS, type MoveUnitsPayload, type StockUnit } from "@/types/stock-unit";
import { STOCK_HOLDING_TYPES, type NodeOccupancy, type StorageNodeDto } from "@/types/warehouse-layout";
import { SerialScanField, type SerialCheckResult } from "../../shared/serial-scan-field";

// Mảng hằng ở cấp module để tham chiếu ổn định.
const LIVE_RESOURCES = [CHANGE_RESOURCES.STOCK_UNITS, CHANGE_RESOURCES.WAREHOUSE_LAYOUTS] as const;
const PAGE_SIZE = 20;
const MAX_UNITS = 500;

interface LocationRow {
  id: string;
  name: string;
  type: "warehouse" | "branch";
}

/** Kho và chi nhánh được thao tác: chủ shop thấy tất cả, nhân viên chỉ nơi được gán. */
async function loadLocations(): Promise<LocationRow[]> {
  const user = getCachedUser();
  if (user?.role === "TENANT_OWNER") {
    const [warehouses, branches] = await Promise.all([
      warehouseApi.getList({ limit: 100 }).catch(() => ({ data: [] })),
      branchApi.getList({ limit: 100 }).catch(() => ({ data: [] })),
    ]);
    return [
      ...(warehouses.data ?? []).map((w) => ({ id: w.id, name: w.name, type: "warehouse" as const })),
      ...(branches.data ?? []).map((b) => ({ id: b.id, name: b.name, type: "branch" as const })),
    ];
  }
  const rows: LocationRow[] = [];
  if (user?.warehouseId) {
    const w = await warehouseApi.getById(user.warehouseId).catch(() => null);
    if (w) rows.push({ id: w.id, name: w.name, type: "warehouse" });
  }
  if (user?.branchId) {
    const b = await branchApi.getById(user.branchId).catch(() => null);
    if (b) rows.push({ id: b.id, name: b.name, type: "branch" });
  }
  return rows;
}

/** Số chỗ trống báo trong `details` của lỗi `STORAGE_NODE_FULL`. */
function fullFreeOf(error: unknown): number | null {
  const body = getApiErrorBody(error) as { details?: { free?: unknown } } | undefined;
  const free = body?.details?.free;
  return typeof free === "number" ? free : null;
}

/** Chọn nơi (mặc định nơi đang chọn ở thanh bên), rồi dựng bảng cất hàng riêng cho nơi đó. */
export function PutawayScanner() {
  const locationKey = useAuthStore((s) => s.locationKey);
  const [rows, setRows] = useState<LocationRow[] | null>(null);
  const [override, setOverride] = useState<{ key: string; id: string } | null>(null);

  useEffect(() => {
    let alive = true;
    void loadLocations().then((list) => alive && setRows(list));
    return () => {
      alive = false;
    };
  }, []);

  if (rows === null) return <Skeleton className="h-40 w-full" />;
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">Bạn chưa được gán kho hoặc chi nhánh nào.</p>;

  // Chọn tay chỉ có hiệu lực tới khi đổi nơi ở thanh bên.
  const sidebarId = parseLocationKey(locationKey)?.locationId;
  const manual = override && override.key === locationKey ? override.id : null;
  const locationId = manual ?? rows.find((r) => r.id === sidebarId)?.id ?? rows[0].id;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      {rows.length > 1 ? (
        <Select value={locationId} onValueChange={(id) => setOverride({ key: locationKey, id })}>
          <SelectTrigger className="h-11 w-full" aria-label="Chọn nơi">
            <SelectValue placeholder="Chọn kho / chi nhánh" />
          </SelectTrigger>
          <SelectContent>
            {rows.map((r) => (
              <SelectItem key={r.id} value={r.id}>
                {r.type === "warehouse" ? "Kho" : "Chi nhánh"} · {r.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <p className="text-sm text-muted-foreground">
          {rows[0].type === "warehouse" ? "Kho" : "Chi nhánh"}: {rows[0].name}
        </p>
      )}
      <LocationPutaway key={locationId} locationId={locationId} locationType={rows.find((r) => r.id === locationId)?.type ?? "warehouse"} />
    </div>
  );
}

function LocationPutaway({ locationId, locationType }: { locationId: string; locationType: "warehouse" | "branch" }) {
  const role = useAuthStore((s) => s.user?.role);
  const [nodes, setNodes] = useState<StorageNodeDto[] | null>(null);
  const [hasLayout, setHasLayout] = useState(true);
  const [occupancy, setOccupancy] = useState<Map<string, NodeOccupancy>>(new Map());
  const [unplacedCount, setUnplacedCount] = useState(0);
  const [loadError, setLoadError] = useState(false);

  const [target, setTarget] = useState<StorageNodeDto | null>(null);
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

  // Nạp sơ đồ và độ đầy của nơi; tải lại khi có thay đổi trực tiếp.
  useEffect(() => {
    let alive = true;
    void Promise.all([warehouseLayoutApi.get(locationId), warehouseLayoutApi.getOccupancy(locationId).catch(() => null)])
      .then(([dto, occ]) => {
        if (!alive) return;
        setLoadError(false);
        setHasLayout(!!dto.layout);
        setNodes(dto.nodes);
        setOccupancy(new Map((occ?.nodes ?? []).map((n) => [n.nodeId, n])));
        setUnplacedCount(occ?.unplacedUnits ?? 0);
      })
      .catch(() => alive && setLoadError(true));
    return () => {
      alive = false;
    };
  }, [locationId, tick]);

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

  const holdingNodes = useMemo(
    () => (nodes ?? []).filter((n) => STOCK_HOLDING_TYPES.includes(n.type) && n.status === "ACTIVE"),
    [nodes],
  );

  const focusScan = useCallback(() => {
    setTimeout(() => scanBoxRef.current?.querySelector("input")?.focus(), 50);
  }, []);

  /** Tra mã ô quét / gõ trong nodes của nơi. */
  function pickNode(raw: string) {
    const code = raw.trim().toLowerCase();
    if (!code || !nodes) return;
    const node = nodes.find((n) => n.code.toLowerCase() === code);
    setNodeText("");
    if (!node) return setNodeError(`Không có ô mã ${raw.trim()} ở nơi này`);
    if (!STOCK_HOLDING_TYPES.includes(node.type)) return setNodeError(`${node.code} không phải ô chứa hàng, hãy quét mã ô (BIN) hoặc khu sàn`);
    if (node.status !== "ACTIVE") return setNodeError(`Ô ${node.code} đã ngừng dùng`);
    setNodeError(null);
    setTarget(node);
    focusScan();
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

  const occ = target ? occupancy.get(target.id) : undefined;
  const capacity = target?.capacity ?? occ?.capacity ?? null;

  return (
    <>
      {loadError ? (
        <p className="text-sm text-destructive">Không tải được sơ đồ của nơi này.</p>
      ) : nodes === null ? (
        <Skeleton className="h-40 w-full" />
      ) : !hasLayout || holdingNodes.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col gap-3 p-4">
            <p className="text-sm">
              {!hasLayout ? "Nơi này chưa có sơ đồ kho." : "Nơi này chưa có ô chứa hàng nào."} Hãy tạo sơ đồ và ô trước khi cất hàng.
            </p>
            {canUpdateWarehouseLayout(role) && locationId && (
              <Button asChild className="h-11 w-fit">
                <Link href={`/exchange/warehouse-layout/${locationId}?type=${locationType}`}>
                  Mở sơ đồ kho
                </Link>
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Bước 1: chọn ô */}
          <Card>
            <CardContent className="flex flex-col gap-3 p-4">
              <span className="text-sm font-medium">1. Quét mã ô</span>
              {target ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <MapPin className="size-5 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="truncate font-mono text-lg font-semibold">{target.code}</p>
                      <p className="text-xs text-muted-foreground">
                        {capacity != null ? `${occ?.unitCount ?? 0}/${capacity} chiếc` : `${occ?.unitCount ?? 0} chiếc, không giới hạn sức chứa`}
                        {target.name ? ` · ${target.name}` : ""}
                      </p>
                    </div>
                  </div>
                  <Button variant="outline" className="h-11 shrink-0" onClick={() => setTarget(null)}>
                    <Repeat className="size-4" /> Đổi ô
                  </Button>
                </div>
              ) : (
                <Input
                  autoFocus
                  className="h-12 text-base"
                  value={nodeText}
                  placeholder="Quét hoặc nhập mã ô rồi nhấn Enter"
                  aria-label="Mã ô"
                  onChange={(e) => setNodeText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      pickNode(nodeText);
                    }
                  }}
                />
              )}
              {nodeError && !target && <p className="text-xs text-destructive">{nodeError}</p>}
            </CardContent>
          </Card>

          <Tabs defaultValue="scan">
            <TabsList className="grid h-11 w-full grid-cols-2">
              <TabsTrigger value="scan">Quét chiếc</TabsTrigger>
              <TabsTrigger value="unplaced">
                Chiếc chưa cất <Badge variant="secondary" className="ml-1.5">{unplacedCount}</Badge>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="scan">
              <Card>
                <CardContent className="flex flex-col gap-3 p-4">
                  <div ref={scanBoxRef}>
                    <SerialScanField
                      label="2. Quét chiếc"
                      max={MAX_UNITS}
                      value={serials}
                      onChange={setSerials}
                      check={check}
                      disabled={!target || saving}
                      hint={target ? undefined : "Quét mã ô trước"}
                    />
                  </div>
                  {serials.length > 0 && (
                    <ul className="divide-y rounded-md border text-sm">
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
                  <Button className="h-12 text-base" disabled={!target || serials.length === 0 || saving} onClick={putScanned}>
                    {saving && <Loader2 className="size-4 animate-spin" />}
                    Cất vào ô{target ? ` ${target.code}` : ""}{serials.length ? ` (${serials.length})` : ""}
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="unplaced">
              <Card>
                <CardContent className="flex flex-col gap-3 p-4">
                  {unplaced === null ? (
                    <Skeleton className="h-24 w-full" />
                  ) : unplaced.length === 0 ? (
                    <p className="py-4 text-center text-sm text-muted-foreground">Không còn chiếc nào chưa cất.</p>
                  ) : (
                    <ul className="divide-y rounded-md border">
                      {unplaced.map((u) => (
                        <li key={u.id}>
                          <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2">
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
                      <Button variant="outline" className="h-10" disabled={unplacedPage <= 1} onClick={() => setUnplacedPage((p) => p - 1)}>
                        Trước
                      </Button>
                      <span className="text-muted-foreground">
                        {unplacedPage}/{unplacedPages}
                      </span>
                      <Button variant="outline" className="h-10" disabled={unplacedPage >= unplacedPages} onClick={() => setUnplacedPage((p) => p + 1)}>
                        Sau
                      </Button>
                    </div>
                  )}
                  {!target && picked.size > 0 && <p className="text-xs text-muted-foreground">Quét mã ô ở bước 1 để cất.</p>}
                  <Button className="h-12 text-base" disabled={!target || picked.size === 0 || saving} onClick={putPicked}>
                    {saving && <Loader2 className="size-4 animate-spin" />}
                    Cất {picked.size || ""} chiếc đã chọn{target ? ` vào ${target.code}` : ""}
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </>
      )}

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
    </>
  );
}
