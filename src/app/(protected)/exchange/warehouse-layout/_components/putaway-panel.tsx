"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, MousePointerClick, ScanLine } from "lucide-react";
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
import { STOCK_HOLDING_TYPES, type OccupancyDto, type StorageNodeDto } from "@/types/warehouse-layout";
import { SerialScanField, makeInStockSuggest, type SerialCheckResult } from "../../shared/serial-scan-field";
import { isNodeActive } from "./bin-labels";

// Mảng hằng ở cấp module để tham chiếu ổn định.
const LIVE_RESOURCES = [CHANGE_RESOURCES.STOCK_UNITS] as const;
const PAGE_SIZE = 20;
const MAX_UNITS = 500;

/** Node cất hàng được: ô chứa hàng còn dùng. */
export function isPutawayTarget(node: StorageNodeDto, nodes?: StorageNodeDto[]): boolean {
  return STOCK_HOLDING_TYPES.includes(node.type) && (!nodes ? node.status === "ACTIVE" : isNodeActive(nodes, node));
}

/** Số liệu BE gửi kèm lỗi `STORAGE_NODE_FULL`: chỗ còn trống và số đã ghi sẵn ở «Hàng hay để ở đây». */
interface FullDetails {
  free: number | null;
  declared: number;
}

/** Đọc `details` của lỗi `STORAGE_NODE_FULL`; thiếu trường nào thì coi như không biết (free) hoặc 0 (declared). */
function fullDetailsOf(error: unknown): FullDetails {
  const body = getApiErrorBody(error) as { details?: { free?: unknown; declared?: unknown } } | undefined;
  const free = body?.details?.free;
  const declared = body?.details?.declared;
  return {
    free: typeof free === "number" ? free : null,
    declared: typeof declared === "number" ? declared : 0,
  };
}

/** Câu hỏi lại trong hộp «Ô không đủ chỗ», nói rõ phần đã ghi sẵn nếu có. */
function fullQuestion(details: FullDetails, count: number): string {
  if (details.free === null) return "Ô đã đầy. Hàng sẽ vượt sức chứa cho phép. Bạn có chắc chắn muốn tiếp tục?";
  const declaredNote = details.declared > 0 ? ` (đã ghi sẵn ${details.declared} hàng để ở đây)` : "";
  return `Ô còn trống ${details.free}${declaredNote}; bạn đang cất ${count} chiếc. Bạn có chắc chắn muốn tiếp tục?`;
}

/** Cất hàng khi chưa chọn ô: quét mã ô để mở ô đó (rồi quét chiếc ở chi tiết ô). Số chiếc chưa cất chỉ hiện khi đã mở ô (tab «Chưa cất»). */
export function PutawayStart({
  nodes,
  onPick,
}: {
  nodes: StorageNodeDto[];
  /** Mở ô vừa quét ở panel chi tiết. */
  onPick: (node: StorageNodeDto) => void;
}) {
  const [nodeText, setNodeText] = useState("");
  const [nodeError, setNodeError] = useState<string | null>(null);
  const hasHolding = useMemo(() => nodes.some((node) => isPutawayTarget(node, nodes)), [nodes]);

  if (!hasHolding) {
    return <p className="text-sm text-muted-foreground">Sơ đồ chưa có ô chứa hàng nào. Đặt kệ hoặc khu sàn trên sơ đồ trước khi cất hàng.</p>;
  }

  /** Tra mã ô quét / gõ trong nodes của nơi. */
  function pickNode(raw: string) {
    const code = raw.trim().toLowerCase();
    if (!code) return;
    const node = nodes.find((n) => n.code.toLowerCase() === code);
    setNodeText("");
    if (!node) return setNodeError(`Không có ô mã ${raw.trim()} ở nơi này`);
    if (!STOCK_HOLDING_TYPES.includes(node.type)) return setNodeError(`${node.code} không phải ô chứa hàng, hãy quét mã ô (BIN) hoặc khu sàn`);
    if (!isPutawayTarget(node, nodes)) return setNodeError(`Ô ${node.code} hoặc kệ cha đã ngừng dùng`);
    setNodeError(null);
    onPick(node);
  }

  return (
    <div className="flex flex-col gap-2 text-foreground">
      <span className="flex items-center gap-1.5 font-medium">
        <ScanLine className="size-4" /> Cất hàng
      </span>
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
      {nodeError ? <p className="text-xs text-destructive">{nodeError}</p> : null}
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <MousePointerClick className="size-3.5" /> Hoặc bấm một kệ / ô trên sơ đồ để xem và cất hàng vào đó.
      </p>
    </div>
  );
}

interface IntoProps {
  locationId: string;
  /** Ô đang xem: cất thẳng vào đây. */
  node: StorageNodeDto;
  /** Toàn bộ node để kiểm tra trạng thái của kệ / khu cha. */
  nodes: StorageNodeDto[];
  occupancy: OccupancyDto | null;
  /** Gọi sau khi cất xong để sơ đồ tải lại độ đầy và nội dung ô. */
  onMoved: () => void;
}

/**
 * Cất hàng vào ô đang xem: quét chiếc, hoặc chọn trong danh sách chiếc chưa cất. Ô đích luôn là ô đang mở ở panel
 * chi tiết, nên không còn bước «chọn ô» riêng. Cha nên khoá theo `node.id` để đổi ô là xoá danh sách đã quét.
 */
export function PutawayIntoNode({ locationId, node, nodes, occupancy, onMoved }: IntoProps) {
  const [serials, setSerials] = useState<string[]>([]);
  // Mã ô hiện tại của chiếc đã quét (null = chưa cất), theo serial.
  const [scannedNode, setScannedNode] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);
  const [askFull, setAskFull] = useState<{ payload: MoveUnitsPayload; details: FullDetails; count: number } | null>(null);
  // Ô quét đang kiểm serial với BE: khoá nút «Cất» để không gửi thiếu chiếc vừa quét.
  const [scanBusy, setScanBusy] = useState(false);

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

  const focusScan = useCallback(() => {
    setTimeout(() => scanBoxRef.current?.querySelector("input")?.focus(), 50);
  }, []);

  // Mở ô (bấm trên sơ đồ hoặc quét mã ô) thì đưa con trỏ vào ô quét chiếc.
  useEffect(() => {
    focusScan();
  }, [node.id, focusScan]);

  // Gợi ý chiếc trong kho ở nơi này (cả chiếc đã ở ô khác: cất lại được).
  const suggest = useMemo(() => makeInStockSuggest({ locationId }), [locationId]);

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
      toast.success(`Đã cất ${res.moved} chiếc vào ${res.toCode ?? node.code}`);
      setAskFull(null);
      onDone();
      setLocalTick((t) => t + 1);
      onMoved();
      focusScan();
    } catch (error) {
      const body = getApiErrorBody(error);
      if (body?.code === "STORAGE_NODE_FULL" && !payload.allowOverCapacity) {
        setAskFull({ payload, details: fullDetailsOf(error), count });
      } else {
        setAskFull(null);
        toast.error(messageForCode(body?.code) ?? body?.message ?? "Không thể cất hàng vào ô đã chọn.");
        // Ô vừa bị người khác xoá / ngừng: tải lại sơ đồ để panel không còn đứng ở ô cũ (WL-14).
        const nodeIsGone = body?.code === "STORAGE_NODE_NOT_FOUND" || body?.code === "STORAGE_NODE_NOT_HOLDING";
        if (nodeIsGone) {
          onMoved();
        }
      }
    } finally {
      setSaving(false);
    }
  }

  function putScanned() {
    if (serials.length === 0) return;
    void submit({ serials, toStorageNodeId: node.id }, serials.length, () => {
      setSerials([]);
      setScannedNode({});
    });
  }

  function putPicked() {
    if (picked.size === 0) return;
    const unitIds = [...picked];
    void submit({ unitIds, toStorageNodeId: node.id }, unitIds.length, () => setPicked(new Set()));
  }

  function togglePick(id: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < MAX_UNITS) next.add(id);
      return next;
    });
  }

  if (!isPutawayTarget(node, nodes)) return <p className="text-xs text-muted-foreground">Ô này hoặc kệ cha đã ngừng dùng, không cất thêm được.</p>;

  const unplacedCount = occupancy?.unplacedUnits ?? 0;

  return (
    <div className="flex flex-col gap-3 text-foreground">
      <Tabs defaultValue="scan">
        <TabsList className="grid h-9 w-full grid-cols-2">
          <TabsTrigger value="scan">Quét chiếc</TabsTrigger>
          <TabsTrigger value="unplaced">
            Chưa cất <Badge variant="secondary" className="ml-1.5">{unplacedCount}</Badge>
          </TabsTrigger>
        </TabsList>

        {/* forceMount: sang tab "Chưa cất" rồi quay lại vẫn còn các serial đã quét. */}
        <TabsContent value="scan" forceMount className="flex flex-col gap-3 data-[state=inactive]:hidden">
          <div ref={scanBoxRef}>
            <SerialScanField label="Quét serial để cất vào ô này" max={MAX_UNITS} value={serials} onChange={setSerials} check={check} suggest={suggest} disabled={saving} onBusyChange={setScanBusy} />
          </div>
          {serials.length > 0 && (
            <ul className="max-h-48 divide-y overflow-y-auto overscroll-contain rounded-md border text-sm">
              {serials.map((s) => {
                const cur = scannedNode[s];
                return (
                  <li key={s} className="flex items-center justify-between gap-2 px-3 py-1.5">
                    <span className="font-mono text-xs">{s}</span>
                    <span className="text-xs text-muted-foreground">{cur ? `Đang ở ${cur}` : "Chưa cất"}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <Button disabled={serials.length === 0 || saving || scanBusy} onClick={putScanned}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            Cất vào {node.code}
            {serials.length ? ` (${serials.length})` : ""}
          </Button>
        </TabsContent>

        <TabsContent value="unplaced" className="flex flex-col gap-3">
          {unplaced === null ? (
            <Skeleton className="h-24 w-full" />
          ) : unplaced.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">Không còn chiếc nào chưa cất.</p>
          ) : (
            <ul className="max-h-64 divide-y overflow-y-auto overscroll-contain rounded-md border">
              {unplaced.map((u) => (
                <li key={u.id}>
                  <label className="flex min-h-10 cursor-pointer items-center gap-3 px-3 py-1.5">
                    <Checkbox checked={picked.has(u.id)} onCheckedChange={() => togglePick(u.id)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-xs">{u.serialCode}</span>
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
          <Button disabled={picked.size === 0 || saving} onClick={putPicked}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            Cất {picked.size || ""} chiếc vào {node.code}
          </Button>
        </TabsContent>
      </Tabs>

      <Dialog open={!!askFull} onOpenChange={(v) => !v && !saving && setAskFull(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Vẫn cất hàng vào ô này?</DialogTitle>
            <DialogDescription>{askFull ? fullQuestion(askFull.details, askFull.count) : null}</DialogDescription>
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
              Cất hàng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
