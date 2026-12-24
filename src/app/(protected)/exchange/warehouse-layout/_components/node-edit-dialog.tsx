"use client";

import { useState } from "react";
import { Hammer, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { storageNodeApi } from "@/lib/api/warehouse-layout";
import type { StorageLayout, StorageNodeDto, UpdateNodePayload } from "@/types/warehouse-layout";
import { layoutErrorMessage } from "./layout-errors";
import { isCodeTaken } from "./node-code";
import {
  firstSpaceConflict,
  sizeConflict,
  isRootNode,
  nodeSize,
  restackedHeight,
  roundMeters,
  spaceConflictText,
  spaceItemOf,
} from "./layout-geometry";
import { NODE_TYPE_LABELS } from "./node-labels";
import { AxisLabel } from "./axis-label";

const toNum = (s: string): number | null => {
  if (s.trim() === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

interface Props {
  node: StorageNodeDto;
  nodes: StorageNodeDto[];
  layout: StorageLayout;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
  /** Kệ: mở dialog «Dựng lại kệ» (đổi số tầng / khoang). */
  onRebuild?: () => void;
}

/** Dialog «Sửa» một vị trí: mọi thông số sửa được gom vào đây, một nút lưu. */
export function NodeEditDialog({ open, onOpenChange, ...rest }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        {/* Chỉ dựng form khi mở: mở lại là đọc số đang lưu, không giữ số gõ dở. */}
        {open ? <EditForm {...rest} onClose={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function EditForm({
  node,
  nodes,
  layout,
  onChanged,
  onRebuild,
  onClose,
}: Omit<Props, "open" | "onOpenChange"> & { onClose: () => void }) {
  const isRack = node.type === "RACK" && !!node.rackSpec;
  const root = isRootNode(node);
  const size = nodeSize(node);
  // Ô / tầng / kệ đi theo thông số kệ (BE từ chối sửa tay). Kệ đổi chiều cao qua từng tầng; tầng được đổi chiều cao.
  const sizeEditable = root && !isRack;
  const rack = node.type === "LEVEL" ? nodes.find((n) => n.id === node.parentId && n.type === "RACK") : undefined;
  const levelEditable = !!rack?.rackSpec && node.levelIndex != null;

  const [code, setCode] = useState(node.code);
  const [name, setName] = useState(node.name ?? "");
  const [capacity, setCapacity] = useState(node.capacity == null ? "" : String(node.capacity));
  const [width, setWidth] = useState(String(roundMeters(size.width)));
  const [depth, setDepth] = useState(String(roundMeters(size.depth)));
  const [height, setHeight] = useState(String(node.height));
  const savedLevels = node.rackSpec?.levelHeights ?? [];
  const [levels, setLevels] = useState(savedLevels.map(String));
  const [saving, setSaving] = useState(false);

  const w = toNum(width);
  const d = toNum(depth);
  const h = toNum(height);
  const sizeChanged =
    sizeEditable &&
    ((w != null && w > 0 && w !== node.width) || (d != null && d > 0 && d !== node.depth) || (h != null && h > 0 && h !== node.height));
  const levelChanged = levelEditable && h != null && h > 0 && h !== node.height;

  const levelNums = levels.map((v) => (v.trim() === "" ? NaN : Number(v)));
  const levelsInvalid = isRack && levelNums.some((n) => !Number.isFinite(n) || n <= 0);
  const levelsTotal = roundMeters(levelNums.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0));
  const levelsChanged = isRack && levelNums.some((n, i) => n !== savedLevels[i]);

  // Lỗi chặn lưu, tính ngay khi gõ (BE vẫn kiểm lại).
  let error: string | null = null;
  let note: string | null = null;
  if (isRack) {
    if (levelsInvalid) error = "Chiều cao mỗi tầng phải lớn hơn 0";
    else if (levelsTotal > layout.height + 1e-6)
      error = `Kệ sẽ cao ${levelsTotal} m, vượt chiều cao mặt bằng ${roundMeters(layout.height)} m`;
  } else if (levelChanged && rack?.rackSpec && node.levelIndex != null) {
    const total = restackedHeight(rack.rackSpec.levelHeights, node.levelIndex, h);
    note = `Các tầng phía trên dịch lên theo; kệ ${rack.code} sẽ cao ${total} m.`;
    if (total > layout.height + 1e-6) error = `Kệ ${rack.code} sẽ cao ${total} m, vượt chiều cao mặt bằng ${roundMeters(layout.height)} m`;
  } else if (sizeChanged) {
    const patch = {
      ...(w != null && w > 0 ? { width: w } : {}),
      ...(d != null && d > 0 ? { depth: d } : {}),
      ...(h != null && h > 0 ? { height: h } : {}),
    };
    // Chỉ chặn khi không vừa mặt bằng; đè vật khác / lòi ra ngoài ở chỗ đang đứng vẫn lưu được.
    const item = spaceItemOf(node, patch);
    const tooBig = sizeConflict({ code: node.code, width: item.rect.w, depth: item.rect.d, height: item.height }, layout);
    if (tooBig) error = spaceConflictText(tooBig);
    else {
      const placed = firstSpaceConflict([item], nodes, layout);
      if (placed)
        note = `${spaceConflictText(placed)}. Vẫn lưu được, nhưng phải kéo ${node.code} ra chỗ trống thì mới lưu được sắp xếp.`;
    }
  }

  const save = async () => {
    const payload: UpdateNodePayload = {};
    const newCode = code.trim();
    if (newCode && newCode !== node.code) {
      // Trùng mã vị trí khác (bỏ qua hoa/thường) thì chặn; đổi hoa/thường của chính nó (A-01 → a-01) vẫn được.
      if (isCodeTaken(newCode, nodes, node.id)) return void toast.error("Mã vị trí đã được sử dụng trong sơ đồ này");
      payload.code = newCode;
    }
    if (name.trim() !== (node.name ?? "")) payload.name = name.trim() || null;
    const cap = toNum(capacity);
    if (cap !== node.capacity) payload.capacity = cap;
    if (sizeEditable) {
      if (w && w > 0 && w !== node.width) payload.width = w;
      if (d && d > 0 && d !== node.depth) payload.depth = d;
      if (h && h > 0 && h !== node.height) payload.height = h;
    } else if (levelChanged && h) {
      payload.height = h;
    }
    const hasPatch = Object.keys(payload).length > 0;
    if (!hasPatch && !levelsChanged) return onClose();
    setSaving(true);
    try {
      if (hasPatch) await storageNodeApi.update(node.id, payload);
      if (levelsChanged) await storageNodeApi.setLevelHeights(node.id, levelNums);
      toast.success("Đã lưu thay đổi");
      onChanged();
      onClose();
    } catch (e) {
      toast.error(layoutErrorMessage(e));
      // Phần đã lưu (vd. đổi tên) vẫn phải hiện ra.
      onChanged();
    } finally {
      setSaving(false);
    }
  };

  const field = (label: string, value: string, set: (v: string) => void, type: "text" | "number" = "text") => (
    <div className="flex flex-col gap-1">
      <Label className="text-xs">
        <AxisLabel label={label} />
      </Label>
      <Input className="h-9" type={type} step="any" min={type === "number" ? 0 : undefined} value={value} onChange={(e) => set(e.target.value)} />
    </div>
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          Sửa {NODE_TYPE_LABELS[node.type].toLowerCase()} {node.code}
        </DialogTitle>
        <DialogDescription>
          {isRack
            ? "Bạn có thể thay đổi chiều cao từng tầng; các tầng phía trên sẽ được điều chỉnh theo."
            : node.type === "BIN"
              ? "Kích thước ô được tính theo tầng và khoang của kệ."
              : "Kéo vị trí trên sơ đồ để thay đổi vị trí và góc xoay."}
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          {field("Mã", code, setCode)}
          {field("Tên (tuỳ chọn)", name, setName)}
        </div>

        {sizeEditable ? (
          <div className="grid grid-cols-3 gap-3">
            {field("Rộng (m)", width, setWidth, "number")}
            {field("Dài (m)", depth, setDepth, "number")}
            {field("Cao (m)", height, setHeight, "number")}
          </div>
        ) : levelEditable ? (
          field("Cao tầng (m)", height, setHeight, "number")
        ) : null}

        {isRack ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs">Chiều cao từng tầng (m)</Label>
              <span className="text-xs text-muted-foreground">tổng {levelsTotal} m</span>
            </div>
            {/* Tầng trên cùng ở trên, như nhìn kệ thật. */}
            <div className="flex flex-col gap-1.5">
              {levels
                .map((v, i) => ({ v, i }))
                .reverse()
                .map(({ v, i }) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="w-14 shrink-0 text-xs text-muted-foreground">Tầng {i + 1}</span>
                    <Input
                      className="h-8"
                      type="number"
                      step="any"
                      min={0}
                      value={v}
                      onChange={(e) => setLevels((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))}
                    />
                  </div>
                ))}
            </div>
          </div>
        ) : null}

        {field("Sức chứa (chiếc)", capacity, setCapacity, "number")}

        {error ? <p className="text-xs text-destructive">{error}</p> : note ? <p className="text-xs text-muted-foreground">{note}</p> : null}

        {isRack && onRebuild ? (
          <div className="flex items-center justify-between gap-3 rounded-md border border-dashed p-3">
            <p className="text-xs text-muted-foreground">Đổi số tầng, số khoang hay chiều dài thì phải dựng lại kệ.</p>
            <Button size="sm" variant="outline" className="shrink-0" onClick={onRebuild}>
              <Hammer className="size-4" />
              Dựng lại kệ…
            </Button>
          </div>
        ) : null}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={saving}>
          Hủy
        </Button>
        <Button disabled={saving || !!error} onClick={() => void save()}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : null}
          Lưu thay đổi
        </Button>
      </DialogFooter>
    </>
  );
}
