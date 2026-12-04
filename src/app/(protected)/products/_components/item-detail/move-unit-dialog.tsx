"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { getApiErrorBody, messageForCode } from "@/lib/api/error-codes";
import { stockUnitApi } from "@/lib/api/stock-unit";
import { warehouseLayoutApi } from "@/lib/api/warehouse-layout";
import { STOCK_HOLDING_TYPES, type StorageNodeDto } from "@/types/warehouse-layout";
import type { StockUnit } from "@/types/stock-unit";

type Props = {
  unit: StockUnit | null;
  onClose: () => void;
  onDone: () => void;
};

/** Chuyển một chiếc sang ô khác trong cùng nơi (kho / chi nhánh). */
export function MoveUnitDialog({ unit, onClose, onDone }: Props) {
  // Key theo chiếc để mỗi lần mở là một state mới.
  if (!unit) return null;
  return <MoveUnitForm key={unit.id} unit={unit} onClose={onClose} onDone={onDone} />;
}

function MoveUnitForm({ unit, onClose, onDone }: Omit<Props, "unit"> & { unit: StockUnit }) {
  const locationId = unit.location?.id;
  const [nodes, setNodes] = useState<StorageNodeDto[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState("");
  const [targetId, setTargetId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [askFull, setAskFull] = useState(false);

  // Mở cho chiếc nào thì nạp sơ đồ nơi đó.
  useEffect(() => {
    if (!locationId) return;
    let alive = true;
    warehouseLayoutApi
      .get(locationId)
      .then((res) => alive && setNodes(res.nodes))
      .catch(() => alive && setLoadError(true));
    return () => {
      alive = false;
    };
  }, [locationId]);

  // Chỉ các ô chứa hàng đang hoạt động, bỏ ô chiếc đang đứng.
  const options = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (nodes ?? [])
      .filter((n) => STOCK_HOLDING_TYPES.includes(n.type) && n.status === "ACTIVE")
      .filter((n) => n.id !== unit.storageNode?.id)
      .filter((n) => !q || n.code.toLowerCase().includes(q) || (n.name ?? "").toLowerCase().includes(q))
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [nodes, search, unit.storageNode?.id]);

  async function submit(allowOverCapacity: boolean) {
    if (!targetId) return;
    setSaving(true);
    try {
      await stockUnitApi.move({
        serials: [unit.serialCode],
        toStorageNodeId: targetId,
        allowOverCapacity: allowOverCapacity || undefined,
      });
      toast.success(`Đã chuyển ${unit.serialCode} sang ô mới`);
      onClose();
      onDone();
    } catch (error) {
      const body = getApiErrorBody(error);
      if (body?.code === "STORAGE_NODE_FULL") {
        setAskFull(true);
      } else {
        toast.error(messageForCode(body?.code) ?? body?.message ?? "Không chuyển được ô");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Chuyển ô</DialogTitle>
          <DialogDescription>
            {unit.serialCode} đang ở {unit.location?.name}
            {unit.storageNode ? ` / ${unit.storageNode.code}` : ""}. Chọn ô mới trong cùng nơi.
          </DialogDescription>
        </DialogHeader>

        {askFull ? (
          <p className="text-sm">Ô đã đầy, vẫn cất?</p>
        ) : loadError ? (
          <p className="text-sm text-destructive">Không tải được sơ đồ kho.</p>
        ) : !nodes ? (
          <Loader2 className="mx-auto size-4 animate-spin" />
        ) : (
          <div className="grid gap-2">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã ô"
              className="h-8 text-sm"
            />
            <div className="max-h-56 overflow-y-auto rounded-md border">
              {options.length === 0 ? (
                <p className="px-3 py-4 text-center text-sm text-muted-foreground">
                  Không có ô nào phù hợp. Tạo ô ở màn Sơ đồ kho trước.
                </p>
              ) : (
                options.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => setTargetId(n.id)}
                    className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-sm hover:bg-muted ${
                      targetId === n.id ? "bg-muted font-medium" : ""
                    }`}
                  >
                    <span className="font-mono">{n.code}</span>
                    {n.name && <span className="truncate pl-2 text-xs text-muted-foreground">{n.name}</span>}
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => (askFull ? setAskFull(false) : onClose())} disabled={saving}>
            {askFull ? "Chọn ô khác" : "Hủy"}
          </Button>
          <Button onClick={() => submit(askFull)} disabled={!targetId || saving}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            {askFull ? "Vẫn cất" : "Chuyển ô"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
