"use client";

import { useState } from "react";
import { Hammer, Loader2, Printer, RotateCw, Trash2 } from "lucide-react";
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
import { Label } from "@/components/ui/label";
import { storageNodeApi } from "@/lib/api/warehouse-layout";
import { getApiErrorMessage } from "@/lib/api/staff-mapper";
import type { StorageNodeDto, StorageNodeType, UpdateNodePayload } from "@/types/warehouse-layout";
import type { NodeDraft } from "./use-warehouse-layout";
import { holdingNodesUnder, toBinLabels } from "./bin-labels";
import { RackRebuildDialog } from "./rack-template-dialog";
import { printQrLabels } from "@/lib/labels/print-qr-labels";
import { isRootNode, nodeSize, normalizeAngle, roundMeters } from "./layout-geometry";

const TYPE_LABELS: Record<StorageNodeType, string> = {
  AREA: "Khu vực",
  AISLE: "Lối đi",
  RACK: "Kệ",
  LEVEL: "Tầng kệ",
  BIN: "Ô",
  FLOOR_ZONE: "Khu sàn",
  DISPLAY_ZONE: "Khu trưng bày",
};

const toNum = (s: string): number | null => {
  if (s.trim() === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

interface Props {
  node: StorageNodeDto;
  /** Toàn bộ node của sơ đồ, để tìm các ô con khi in nhãn. */
  nodes: StorageNodeDto[];
  /** Tên kho / chi nhánh, in ở dòng phụ của nhãn. */
  locationName: string | null;
  canEdit: boolean;
  onMove: (id: string, patch: Partial<NodeDraft>) => void;
  /** Tải lại sơ đồ sau khi sửa / xoá. */
  onChanged: () => void;
  onDeleted: () => void;
}

/** Panel chi tiết một node: thông tin sửa qua PATCH, vị trí / góc đi qua bản nháp. */
export function NodeInspector(props: Props) {
  // Khoá theo id để đổi node thì form tự đặt lại.
  return <InspectorForm key={props.node.id} {...props} />;
}

function InspectorForm({ node, nodes, locationName, canEdit, onMove, onChanged, onDeleted }: Props) {
  const isRack = node.type === "RACK" && !!node.rackSpec;
  const root = isRootNode(node);
  const size = nodeSize(node);

  const [code, setCode] = useState(node.code);
  const [name, setName] = useState(node.name ?? "");
  const [capacity, setCapacity] = useState(node.capacity == null ? "" : String(node.capacity));
  const [width, setWidth] = useState(String(roundMeters(size.width)));
  const [depth, setDepth] = useState(String(roundMeters(size.depth)));
  const [height, setHeight] = useState(String(node.height));
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [rebuildOpen, setRebuildOpen] = useState(false);
  const printable = node.type === "RACK" || node.type === "AREA" || node.type === "FLOOR_ZONE" || node.type === "DISPLAY_ZONE";

  const sizeEditable = canEdit && !isRack && (root || node.type === "BIN" || node.type === "LEVEL");

  const save = async () => {
    const payload: UpdateNodePayload = {};
    if (code.trim() && code.trim() !== node.code) payload.code = code.trim();
    if (name.trim() !== (node.name ?? "")) payload.name = name.trim() || null;
    const cap = toNum(capacity);
    if (cap !== node.capacity) payload.capacity = cap;
    if (sizeEditable) {
      const w = toNum(width);
      const d = toNum(depth);
      const h = toNum(height);
      if (w && w > 0 && w !== node.width) payload.width = w;
      if (d && d > 0 && d !== node.depth) payload.depth = d;
      if (h && h > 0 && h !== node.height) payload.height = h;
    }
    if (Object.keys(payload).length === 0) {
      toast.info("Không có thay đổi");
      return;
    }
    setSaving(true);
    try {
      await storageNodeApi.update(node.id, payload);
      toast.success("Đã lưu thông tin");
      onChanged();
    } catch (e) {
      toast.error(getApiErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await storageNodeApi.remove(node.id);
      toast.success("Đã xoá vị trí");
      setConfirmDelete(false);
      onDeleted();
      onChanged();
    } catch (e) {
      // STORAGE_NODE_NOT_EMPTY được getApiErrorMessage đổi sang câu tiếng Việt theo mã lỗi.
      toast.error(getApiErrorMessage(e));
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  // In nhãn QR của mọi ô chứa hàng dưới node đang chọn.
  const printLabels = async () => {
    const bins = holdingNodesUnder(nodes, node.id);
    if (bins.length === 0) return void toast.info("Chưa có ô nào để in nhãn");
    const ok = await printQrLabels(toBinLabels(bins, locationName), { title: `Nhãn ô ${node.code}` });
    if (!ok) toast.error("Không mở được cửa sổ in. Hãy cho phép cửa sổ bật lên.");
  };

  const field = (label: string, value: string, set: (v: string) => void, opts?: { disabled?: boolean; type?: string }) => (
    <div className="flex flex-col gap-1">
      <Label className="text-xs">{label}</Label>
      <Input
        className="h-8"
        type={opts?.type ?? "text"}
        step="any"
        value={value}
        disabled={opts?.disabled || !canEdit}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  );

  // Nhập số hợp lệ thì ghi thẳng vào bản nháp.
  const numField = (label: string, value: number, key: keyof NodeDraft, normalize?: (n: number) => number) => (
    <div className="flex flex-col gap-1">
      <Label className="text-xs">{label}</Label>
      <Input
        className="h-8"
        type="number"
        step="any"
        value={roundMeters(value)}
        disabled={!canEdit}
        onChange={(e) => {
          const n = toNum(e.target.value);
          if (n !== null) onMove(node.id, { [key]: normalize ? normalize(n) : n });
        }}
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex items-center justify-between">
        <span className="font-medium">{TYPE_LABELS[node.type]}</span>
        <span className="text-xs text-muted-foreground">{node.code}</span>
      </div>

      {field("Mã", code, setCode)}
      {field("Tên", name, setName)}

      {root ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            {numField("Vị trí X (m)", node.posX, "posX")}
            {numField("Vị trí Y (m)", node.posY, "posY")}
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1">{numField("Góc xoay (độ)", node.rotation ?? 0, "rotation", normalizeAngle)}</div>
            {canEdit ? (
              <Button
                size="icon"
                variant="outline"
                className="size-8"
                title="Xoay 90°"
                onClick={() => onMove(node.id, { rotation: normalizeAngle((node.rotation ?? 0) + 90) })}
              >
                <RotateCw className="size-4" />
              </Button>
            ) : null}
          </div>
          <p className="-mt-1 text-xs text-muted-foreground">Vị trí và góc xoay lưu bằng nút «Lưu sắp xếp».</p>
        </>
      ) : null}

      <div className="grid grid-cols-3 gap-2">
        {field("Rộng (m)", width, setWidth, { disabled: !sizeEditable, type: "number" })}
        {field("Sâu (m)", depth, setDepth, { disabled: !sizeEditable, type: "number" })}
        {field("Cao (m)", height, setHeight, { disabled: !sizeEditable, type: "number" })}
      </div>
      {isRack ? <p className="-mt-1 text-xs text-muted-foreground">Kích thước kệ tính từ khoang, tầng và số mặt.</p> : null}

      {field("Sức chứa", capacity, setCapacity, { type: "number" })}

      {printable ? (
        <Button size="sm" variant="outline" onClick={() => void printLabels()}>
          <Printer className="size-4" />
          In nhãn ô
        </Button>
      ) : null}
      {canEdit && isRack && node.rackSpec ? (
        <>
          <Button size="sm" variant="outline" onClick={() => setRebuildOpen(true)}>
            <Hammer className="size-4" />
            Dựng lại kệ
          </Button>
          <RackRebuildDialog
            open={rebuildOpen}
            onOpenChange={setRebuildOpen}
            rackId={node.id}
            rackCode={node.code}
            spec={node.rackSpec}
            onDone={onChanged}
          />
        </>
      ) : null}

      {canEdit ? (
        <div className="flex gap-2">
          <Button size="sm" className="flex-1" disabled={saving} onClick={() => void save()}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : null}
            Lưu thông tin
          </Button>
          <Button size="sm" variant="outline" className="text-destructive" onClick={() => setConfirmDelete(true)}>
            <Trash2 className="size-4" />
            Xoá
          </Button>
        </div>
      ) : null}

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xoá {TYPE_LABELS[node.type].toLowerCase()} {node.code}?</DialogTitle>
            <DialogDescription>
              Các tầng và ô bên trong cũng bị xoá. Vị trí còn hàng thì không xoá được.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Huỷ
            </Button>
            <Button variant="destructive" onClick={() => void remove()} disabled={deleting}>
              {deleting ? <Loader2 className="size-4 animate-spin" /> : null}
              Xoá
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
