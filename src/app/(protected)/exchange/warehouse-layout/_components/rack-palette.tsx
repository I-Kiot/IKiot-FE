"use client";

import { useMemo, useState } from "react";
import { Loader2, Pencil, Plus, Square } from "lucide-react";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { warehouseLayoutApi } from "@/lib/api/warehouse-layout";
import { RACK_TYPE_LABELS } from "@/types/warehouse-layout";
import type { PlainNodeType, RackTemplate, StorageLayout, StorageNodeDto } from "@/types/warehouse-layout";
import { isInsideFloor, isRootNode, nodeRect, rackSize, rectsOverlap, roundMeters } from "./layout-geometry";
import type { OrientedRect } from "./layout-geometry";
import { countBins, RackTemplateDialog } from "./rack-template-dialog";
import { layoutErrorMessage } from "./layout-errors";
import { AxisLabel } from "./axis-label";
import { isCodeTaken, isCodeTakenError } from "./node-code";

/** Giá trị của mục «Mẫu mới» cuối danh sách: mở dialog tạo mẫu, không phải một mẫu để chọn. */
const NEW_TEMPLATE = "__new__";

interface ZoneKind {
  label: string;
  prefix: string;
  width: number;
  depth: number;
  /** Chỉ khu sàn / trưng bày mới có sức chứa. */
  holds: boolean;
}

const ZONE_KINDS: Record<PlainNodeType, ZoneKind> = {
  AREA: { label: "Khu vực", prefix: "KV-", width: 6, depth: 4, holds: false },
  AISLE: { label: "Lối đi", prefix: "LD-", width: 10, depth: 2, holds: false },
  FLOOR_ZONE: { label: "Khu sàn", prefix: "SAN-", width: 3, depth: 3, holds: true },
  DISPLAY_ZONE: { label: "Khu trưng bày", prefix: "TB-", width: 3, depth: 2, holds: true },
};

/** Gợi ý mã kế tiếp theo tiền tố, ví dụ A-01 → A-02; tránh mã đã dùng. */
export function suggestNextCode(nodes: StorageNodeDto[], fallbackPrefix: string, onlyType?: string): string {
  const pool = onlyType ? nodes.filter((n) => n.type === onlyType) : nodes;
  // Mã đã dùng so bỏ qua hoa/thường: có a-02 thì không gợi ý A-02.
  const used = new Set(nodes.map((n) => n.code.toLowerCase()));
  // Lấy tiền tố của mã cuối cùng có đuôi số, không có thì dùng tiền tố mặc định.
  let prefix = fallbackPrefix;
  let width = 2;
  let max = 0;
  const parsed = pool
    .map((n) => /^(.*?)(\d+)$/.exec(n.code))
    .filter((m): m is RegExpExecArray => !!m);
  if (parsed.length > 0) {
    const last = parsed[parsed.length - 1];
    prefix = last[1];
    width = last[2].length;
    for (const m of parsed) if (m[1] === prefix) max = Math.max(max, Number(m[2]));
  }
  let n = max + 1;
  let code = `${prefix}${String(n).padStart(width, "0")}`;
  while (used.has(code.toLowerCase())) {
    n += 1;
    code = `${prefix}${String(n).padStart(width, "0")}`;
  }
  return code;
}

/** Vị trí trống đầu tiên (quét từ trên-trái) cho hình chữ nhật w × d chưa xoay; null nếu hết chỗ. */
export function findFreeSpot(
  nodes: StorageNodeDto[],
  layout: Pick<StorageLayout, "width" | "depth" | "gridStep">,
  w: number,
  d: number,
  ignoreOverlapWithAreas = true,
): { x: number; y: number } | null {
  const roots = nodes
    .filter(isRootNode)
    .filter((n) => !(ignoreOverlapWithAreas && n.type === "AREA"))
    .map(nodeRect);
  let step = layout.gridStep > 0 ? layout.gridStep : 0.5;
  // Sàn lớn thì tăng bước để giới hạn số điểm thử.
  while ((layout.width / step) * (layout.depth / step) > 6000) step *= 2;
  for (let y = 0; y + d <= layout.depth + 1e-6; y += step) {
    for (let x = 0; x + w <= layout.width + 1e-6; x += step) {
      const rect: OrientedRect = { cx: x + w / 2, cy: y + d / 2, w, d, rotation: 0 };
      if (!isInsideFloor(rect, layout.width, layout.depth)) continue;
      if (roots.some((r) => rectsOverlap(rect, r))) continue;
      return { x: roundMeters(x), y: roundMeters(y) };
    }
  }
  return null;
}

interface Props {
  locationId: string;
  layout: StorageLayout;
  nodes: StorageNodeDto[];
  templates: RackTemplate[];
  /** Tải lại sơ đồ sau khi tạo / sửa / xoá. */
  onChanged: () => void;
  onCreated: (id: string) => void;
}

/** Thanh công cụ tab 2D: chọn mẫu, đặt kệ, thêm khu, quản lý mẫu. Chỉ render khi có quyền sửa. */
export function RackPalette({ locationId, layout, nodes, templates, onChanged, onCreated }: Props) {
  const [templateId, setTemplateId] = useState<string>("");
  const [editing, setEditing] = useState<{ template: RackTemplate | null } | null>(null);
  const [placeOpen, setPlaceOpen] = useState(false);
  const [zoneType, setZoneType] = useState<PlainNodeType | null>(null);

  const selected = templates.find((t) => t.id === templateId) ?? null;

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border p-2">
      <Select
        value={selected?.id ?? ""}
        onValueChange={(v) => (v === NEW_TEMPLATE ? setEditing({ template: null }) : setTemplateId(v))}
      >
        <SelectTrigger className="h-8 w-56">
          <SelectValue placeholder={templates.length ? "Chọn mẫu kệ" : "Chưa có mẫu kệ"} />
        </SelectTrigger>
        <SelectContent>
          {templates.map((t) => (
            <SelectItem key={t.id} value={t.id}>
              {t.name} ({RACK_TYPE_LABELS[t.rackType]})
            </SelectItem>
          ))}
          {templates.length > 0 ? <SelectSeparator /> : null}
          <SelectItem value={NEW_TEMPLATE}>
            <Plus className="size-4" />
            Mẫu mới
          </SelectItem>
        </SelectContent>
      </Select>
      <Button size="sm" disabled={!selected} onClick={() => setPlaceOpen(true)}>
        <Plus className="size-4" />
        Đặt kệ
      </Button>
      <Button size="sm" variant="outline" disabled={!selected} onClick={() => setEditing({ template: selected })}>
        <Pencil className="size-4" />
        Sửa mẫu
      </Button>
      <div className="mx-1 h-5 w-px bg-border" />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="outline">
            <Square className="size-4" />
            Thêm khu
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          {(Object.keys(ZONE_KINDS) as PlainNodeType[]).map((t) => (
            <DropdownMenuItem key={t} onSelect={() => setZoneType(t)}>
              {ZONE_KINDS[t].label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <RackTemplateDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        template={editing?.template ?? null}
        floor={layout}
        onSaved={(saved) => {
          if (saved) setTemplateId(saved.id);
          else setTemplateId("");
          onChanged();
        }}
      />
      {selected ? (
        <PlaceRackDialog
          key={selected.id}
          open={placeOpen}
          onOpenChange={setPlaceOpen}
          locationId={locationId}
          layout={layout}
          nodes={nodes}
          template={selected}
          onCreated={(id) => {
            onChanged();
            onCreated(id);
          }}
          onCodeTaken={onChanged}
        />
      ) : null}
      {zoneType ? (
        <AddZoneDialog
          key={zoneType}
          type={zoneType}
          locationId={locationId}
          layout={layout}
          nodes={nodes}
          onClose={() => setZoneType(null)}
          onCreated={(id) => {
            onChanged();
            onCreated(id);
          }}
          onCodeTaken={onChanged}
        />
      ) : null}
    </div>
  );
}

function codeError(code: string, nodes: StorageNodeDto[]): string | null {
  const c = code.trim();
  if (!c) return "Nhập mã";
  if (c.includes("#")) return "Mã không được chứa ký tự #";
  if (isCodeTaken(c, nodes)) return "Mã đã tồn tại trong sơ đồ này";
  return null;
}

function PlaceRackDialog({
  open,
  onOpenChange,
  locationId,
  layout,
  nodes,
  template,
  onCreated,
  onCodeTaken,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  locationId: string;
  layout: StorageLayout;
  nodes: StorageNodeDto[];
  template: RackTemplate;
  onCreated: (id: string) => void;
  /** BE báo mã đã có (sơ đồ trên máy đã cũ): tải lại sơ đồ, dialog vẫn mở để nhập mã khác. */
  onCodeTaken: () => void;
}) {
  const suggestion = useMemo(() => suggestNextCode(nodes, "A-", "RACK"), [nodes]);
  const [code, setCode] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const value = code ?? suggestion;
  const size = rackSize(template);
  const bins = countBins(template);
  // Đặt kệ là bản nháp: không vừa sàn / hết chỗ trống vẫn đặt (ở góc sàn); sàn còn vật sai chỗ thì không lưu
  // sắp xếp được (BE cũng chặn ở bước đó).
  const spot = useMemo(() => findFreeSpot(nodes, layout, size.width, size.depth), [nodes, layout, size.width, size.depth]);

  const submit = async () => {
    const err = codeError(value, nodes);
    if (err) return void toast.error(err);
    setSaving(true);
    try {
      const res = await warehouseLayoutApi.createRack(locationId, {
        code: value.trim(),
        posX: spot?.x ?? 0,
        posY: spot?.y ?? 0,
        templateId: template.id,
      });
      toast.success(`Đã đặt kệ ${res.rack.code} gồm ${res.children.filter((c) => c.type === "BIN").length} ô`);
      onOpenChange(false);
      setCode(null);
      onCreated(res.rack.id);
    } catch (e) {
      toast.error(layoutErrorMessage(e));
      if (isCodeTakenError(e)) onCodeTaken();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Đặt kệ từ mẫu «{template.name}»?</DialogTitle>
          <DialogDescription>
            Kệ mới rộng {roundMeters(size.width)} × dài {roundMeters(size.depth)} m, gồm {bins} ô và được đặt tại vị trí trống đầu tiên trên mặt bằng. Bạn có thể kéo kệ đến vị trí mong muốn.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1">
          <Label className="text-xs">Mã kệ</Label>
          <Input value={value} onChange={(e) => setCode(e.target.value)} autoFocus />
          <p className="text-xs text-muted-foreground">Mã ô sinh theo dạng {value.trim() || "A-01"}-L1-B01 (mặt sau thêm -S2).</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Hủy
          </Button>
          <Button onClick={() => void submit()} disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : null}
            Đặt kệ
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddZoneDialog({
  type,
  locationId,
  layout,
  nodes,
  onClose,
  onCreated,
  onCodeTaken,
}: {
  type: PlainNodeType;
  locationId: string;
  layout: StorageLayout;
  nodes: StorageNodeDto[];
  onClose: () => void;
  onCreated: (id: string) => void;
  /** BE báo mã đã có (sơ đồ trên máy đã cũ): tải lại sơ đồ, dialog vẫn mở để nhập mã khác. */
  onCodeTaken: () => void;
}) {
  const kind = ZONE_KINDS[type];
  const [code, setCode] = useState(() => suggestNextCode(nodes, kind.prefix, type));
  const [name, setName] = useState("");
  const [width, setWidth] = useState(String(Math.min(kind.width, layout.width)));
  const [depth, setDepth] = useState(String(Math.min(kind.depth, layout.depth)));
  const [capacity, setCapacity] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const err = codeError(code, nodes);
    if (err) return void toast.error(err);
    const w = Number(width);
    const d = Number(depth);
    if (!(w > 0) || !(d > 0)) return void toast.error("Chiều rộng và chiều dài phải lớn hơn 0.");
    const cap = capacity.trim() === "" ? null : Number(capacity);
    if (cap !== null && !(Number.isInteger(cap) && cap >= 1)) return void toast.error("Sức chứa phải là số nguyên từ 1.");
    // Như đặt kệ: bản nháp, hết chỗ trống thì đặt ở góc sàn; chỉ lưu sắp xếp mới bị chặn.
    const spot = findFreeSpot(nodes, layout, w, d, type !== "AREA");
    setSaving(true);
    try {
      const node = await warehouseLayoutApi.createNode(locationId, {
        type,
        code: code.trim(),
        name: name.trim() || undefined,
        posX: spot?.x ?? 0,
        posY: spot?.y ?? 0,
        width: w,
        depth: d,
        ...(kind.holds && cap !== null ? { capacity: cap } : {}),
      });
      toast.success(`Đã thêm ${kind.label.toLowerCase()} ${node.code}`);
      onClose();
      onCreated(node.id);
    } catch (e) {
      toast.error(layoutErrorMessage(e));
      if (isCodeTakenError(e)) onCodeTaken();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Thêm {kind.label.toLowerCase()}</DialogTitle>
          <DialogDescription>Khu mới được đặt tại vị trí trống đầu tiên trên mặt bằng. Bạn có thể kéo khu đến vị trí mong muốn.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <Label className="text-xs">Mã</Label>
            <Input value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs">Tên</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs">
              <AxisLabel label="Rộng (m)" />
            </Label>
            <Input type="number" min={0} step="any" value={width} onChange={(e) => setWidth(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs">
              <AxisLabel label="Dài (m)" />
            </Label>
            <Input type="number" min={0} step="any" value={depth} onChange={(e) => setDepth(e.target.value)} />
          </div>
          {kind.holds ? (
            <div className="flex flex-col gap-1">
              <Label className="text-xs">Sức chứa</Label>
              <Input type="number" min={1} value={capacity} placeholder="Để trống" onChange={(e) => setCapacity(e.target.value)} />
            </div>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
          Hủy
          </Button>
          <Button onClick={() => void submit()} disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : null}
            Thêm
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
