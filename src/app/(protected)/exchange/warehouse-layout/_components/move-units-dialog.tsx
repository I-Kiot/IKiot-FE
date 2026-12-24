"use client";

import { useMemo, useState } from "react";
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
import { STOCK_HOLDING_TYPES, type StorageNodeDto } from "@/types/warehouse-layout";
import { isNodeActive } from "./bin-labels";

interface Props {
  /** Các chiếc cần chuyển; rỗng thì đóng. */
  unitIds: string[];
  nodes: StorageNodeDto[];
  fromNodeId: string;
  onClose: () => void;
  onDone: () => void;
}

/** Chuyển nhiều chiếc sang một ô khác cùng nơi; ô đầy thì hỏi lại có cất vượt sức chứa. */
export function MoveUnitsDialog({ unitIds, nodes, fromNodeId, onClose, onDone }: Props) {
  const [search, setSearch] = useState("");
  const [targetId, setTargetId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [askFull, setAskFull] = useState(false);

  // Chỉ ô chứa hàng đang hoạt động, bỏ ô hiện tại.
  const options = useMemo(() => {
    const q = search.trim().toLowerCase();
    return nodes
      .filter((n) => STOCK_HOLDING_TYPES.includes(n.type) && isNodeActive(nodes, n) && n.id !== fromNodeId)
      .filter((n) => !q || n.code.toLowerCase().includes(q) || (n.name ?? "").toLowerCase().includes(q))
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [nodes, search, fromNodeId]);

  async function submit(allowOverCapacity: boolean) {
    if (!targetId) return;
    setSaving(true);
    try {
      await stockUnitApi.move({
        unitIds,
        toStorageNodeId: targetId,
        allowOverCapacity: allowOverCapacity || undefined,
      });
      toast.success(`Đã chuyển ${unitIds.length} chiếc sang ô mới`);
      onClose();
      onDone();
    } catch (error) {
      const body = getApiErrorBody(error);
      if (body?.code === "STORAGE_NODE_FULL") setAskFull(true);
      else toast.error(messageForCode(body?.code) ?? body?.message ?? "Không thể chuyển hàng vào ô đã chọn.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{askFull ? "Ô đích đã đầy. Vẫn chuyển hàng?" : `Chuyển ${unitIds.length} chiếc sang ô khác?`}</DialogTitle>
          <DialogDescription>{askFull ? "Số lượng chuyển sẽ vượt sức chứa của ô đích. Bạn có chắc chắn muốn tiếp tục?" : "Chọn một ô đích đang hoạt động trong cùng kho."}</DialogDescription>
        </DialogHeader>

        {askFull ? (
          <p className="text-sm">Hãy kiểm tra lại ô đích trước khi tiếp tục.</p>
        ) : (
          <div className="grid gap-2">
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm mã ô" className="h-8 text-sm" />
            <div className="max-h-56 overflow-y-auto rounded-md border">
              {options.length === 0 ? (
                <p className="px-3 py-4 text-center text-sm text-muted-foreground">Không có ô nào phù hợp.</p>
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
          <Button onClick={() => void submit(askFull)} disabled={!targetId || saving}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            {askFull ? "Chuyển hàng" : "Chuyển hàng"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
