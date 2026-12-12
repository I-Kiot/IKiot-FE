"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getApiErrorMessage } from "@/lib/api/staff-mapper";
import { rackTemplateApi, storageNodeApi } from "@/lib/api/warehouse-layout";
import { RACK_TYPE_LABELS } from "@/types/warehouse-layout";
import type { RackSpec, RackTemplate, RackTemplatePayload, RackType } from "@/types/warehouse-layout";
import { rackSize, roundMeters, sizeConflict, spaceConflictText } from "./layout-geometry";
import { layoutErrorMessage } from "./layout-errors";
import { AxisLabel } from "./axis-label";

/** Giới hạn khớp BE `RACK_LIMITS`. */
const LIMITS = { bays: 60, levels: 20, slotsPerBay: 20 };

/** Dữ liệu form dạng chuỗi để gõ dở vẫn giữ được. */
export interface SpecDraft {
  rackType: RackType;
  bays: string;
  levels: string;
  slotsPerBay: string;
  bayWidth: string;
  depth: string;
  levelHeights: string[];
  sides: 1 | 2;
  binCapacity: string;
}

const DEFAULT_DRAFT: SpecDraft = {
  rackType: "SELECTIVE_PALLET",
  bays: "5",
  levels: "4",
  slotsPerBay: "1",
  bayWidth: "2.7",
  depth: "1.1",
  levelHeights: ["1.5", "1.5", "1.5", "1.5"],
  sides: 1,
  binCapacity: "",
};

const DEFAULT_LEVEL_HEIGHT = "1.5";

/**
 * `levelHeights` là chiều cao của **từng tầng** (BE cộng lại thành chiều cao kệ, 3D xếp chồng theo đó),
 * không phải độ cao tính từ sàn. Form cũ hiểu là từ sàn (mặc định 0.2 / 1.7 / 3.2 / 4.7), nên kệ 4 tầng mặc định
 * thành cao 9.8 m.
 */
function evenHeights(levels: number, current: string[]): string[] {
  const first = Number(current[0]);
  const h = Number.isFinite(first) && first > 0 ? current[0] : DEFAULT_LEVEL_HEIGHT;
  return Array.from({ length: levels }, () => h);
}

/** Đổi số tầng thì giữ phần đã nhập, tầng thêm lấy chiều cao của tầng trên cùng. */
function resizeHeights(current: string[], levels: number): string[] {
  if (levels <= current.length) return current.slice(0, levels);
  const top = current[current.length - 1];
  const h = top && Number(top) > 0 ? top : DEFAULT_LEVEL_HEIGHT;
  return [...current, ...Array.from({ length: levels - current.length }, () => h)];
}

export function specToDraft(spec: RackSpec): SpecDraft {
  return {
    rackType: spec.rackType,
    bays: String(spec.bays),
    levels: String(spec.levels),
    slotsPerBay: String(spec.slotsPerBay),
    bayWidth: String(spec.bayWidth),
    depth: String(spec.depth),
    levelHeights: spec.levelHeights.map(String),
    sides: spec.sides === 2 ? 2 : 1,
    binCapacity: spec.binCapacity == null ? "" : String(spec.binCapacity),
  };
}

function templateToDraft(t: RackTemplate): SpecDraft {
  return specToDraft({ ...t, binCapacity: t.binCapacity });
}

/** Số ô kệ sẽ sinh (cánh tay: mỗi tầng mỗi mặt một ô dài hết kệ). */
export function countBins(spec: Pick<RackSpec, "rackType" | "bays" | "levels" | "slotsPerBay" | "sides">): number {
  const perLevel = spec.rackType === "CANTILEVER" ? 1 : spec.bays * spec.slotsPerBay;
  return perLevel * spec.levels * spec.sides;
}

const int = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s) : NaN);

/** Đọc form thành spec; trả chuỗi lỗi nếu chưa hợp lệ. */
export function draftToSpec(d: SpecDraft): RackSpec | string {
  const bays = int(d.bays);
  const levels = int(d.levels);
  const slots = d.rackType === "CANTILEVER" ? 1 : int(d.slotsPerBay);
  if (!(bays >= 1 && bays <= LIMITS.bays)) return `Số khoang từ 1 đến ${LIMITS.bays}`;
  if (!(levels >= 1 && levels <= LIMITS.levels)) return `Số tầng từ 1 đến ${LIMITS.levels}`;
  if (!(slots >= 1 && slots <= LIMITS.slotsPerBay)) return `Số ô mỗi khoang từ 1 đến ${LIMITS.slotsPerBay}`;
  const bayWidth = Number(d.bayWidth);
  const depth = Number(d.depth);
  if (!(bayWidth > 0)) return "Rộng khoang phải lớn hơn 0";
  if (!(depth > 0)) return "Chiều dài phải lớn hơn 0";
  const heights = d.levelHeights.map(Number);
  if (heights.length !== levels || heights.some((h) => !Number.isFinite(h) || h <= 0)) {
    return "Chiều cao từng tầng phải là số lớn hơn 0";
  }
  let binCapacity: number | null = null;
  if (d.binCapacity.trim() !== "") {
    binCapacity = int(d.binCapacity);
    if (!(binCapacity >= 1)) return "Sức chứa mỗi ô phải là số nguyên từ 1";
  }
  return { rackType: d.rackType, bays, levels, slotsPerBay: slots, bayWidth, depth, levelHeights: heights, sides: d.sides, binCapacity };
}

/** Kiểm thêm của nơi gọi (vd. kệ cao hơn mặt bằng, đè vật khác); trả câu lỗi hoặc null. */
export type SpecCheck = (spec: RackSpec) => string | null;

/** Lỗi đang chặn lưu của form: thông số sai, hoặc kiểm thêm của nơi gọi không qua. */
export function specBlocker(draft: SpecDraft, check?: SpecCheck): string | null {
  const spec = draftToSpec(draft);
  if (typeof spec === "string") return spec;
  return check?.(spec) ?? null;
}

/** Tổng chiều cao kệ: các tầng xếp chồng nên cộng lại. */
export function rackHeight(spec: Pick<RackSpec, "levelHeights">): number {
  return roundMeters(spec.levelHeights.reduce((a, b) => a + b, 0));
}

/**
 * Kiểm kệ có vừa mặt bằng không: không cao hơn trần, rộng x dài lọt sàn theo một trong hai chiều xoay. Không xét
 * vị trí hay vật khác: kệ to ra đè lên vật bên cạnh vẫn lưu được, chỉ là phải dời ra mới lưu được sắp xếp.
 */
export function floorCheck(floor: { width: number; depth: number; height: number } | undefined): SpecCheck | undefined {
  if (!floor) return undefined;
  return (spec) => {
    const s = rackSize(spec);
    const c = sizeConflict({ code: "Kệ", width: s.width, depth: s.depth, height: rackHeight(spec) }, floor);
    return c ? spaceConflictText(c) : null;
  };
}

/** Phần nhập thông số kệ, dùng chung cho mẫu kệ và dựng lại kệ. */
export function RackSpecFields({
  value,
  onChange,
  check,
}: {
  value: SpecDraft;
  onChange: (v: SpecDraft) => void;
  check?: SpecCheck;
}) {
  const set = (patch: Partial<SpecDraft>) => onChange({ ...value, ...patch });
  const cantilever = value.rackType === "CANTILEVER";

  const num = (label: string, key: "bays" | "levels" | "slotsPerBay" | "bayWidth" | "depth" | "binCapacity", opts?: { hint?: string }) => (
    <div className="flex flex-col gap-1">
      <Label className="text-xs">
        <AxisLabel label={label} />
      </Label>
      <Input
        className="h-8"
        type="number"
        min={0}
        step="any"
        value={value[key]}
        placeholder={opts?.hint}
        onChange={(e) => {
          const v = e.target.value;
          if (key === "levels") {
            const n = int(v);
            set({ levels: v, levelHeights: n >= 1 && n <= LIMITS.levels ? resizeHeights(value.levelHeights, n) : value.levelHeights });
          } else set({ [key]: v });
        }}
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <Label className="text-xs">Loại kệ</Label>
          <Select value={value.rackType} onValueChange={(v) => set({ rackType: v as RackType })}>
            <SelectTrigger className="h-8 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(RACK_TYPE_LABELS) as RackType[]).map((t) => (
                <SelectItem key={t} value={t}>
                  {RACK_TYPE_LABELS[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <Label className="text-xs">Số mặt</Label>
          <Select value={String(value.sides)} onValueChange={(v) => set({ sides: v === "2" ? 2 : 1 })}>
            <SelectTrigger className="h-8 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1">1 mặt</SelectItem>
              <SelectItem value="2">2 mặt</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {num("Số khoang", "bays")}
        {num("Số tầng", "levels")}
        {cantilever ? null : num("Ô mỗi khoang", "slotsPerBay")}
        {num("Rộng khoang (m)", "bayWidth")}
        {num("Dài một mặt (m)", "depth")}
        {num("Sức chứa mỗi ô", "binCapacity", { hint: "Để trống" })}
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between">
          <Label className="text-xs">Chiều cao mỗi tầng (m)</Label>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-xs"
            onClick={() => {
              const n = int(value.levels);
              if (n >= 1 && n <= LIMITS.levels) set({ levelHeights: evenHeights(n, value.levelHeights) });
            }}
          >
            Đều nhau
          </Button>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {value.levelHeights.map((h, i) => (
            <div key={i} className="flex flex-col gap-0.5">
              <span className="text-[10px] text-muted-foreground">Tầng {i + 1}</span>
              <Input
                className="h-8"
                type="number"
                min={0}
                step="any"
                value={h}
                onChange={(e) => set({ levelHeights: value.levelHeights.map((x, j) => (j === i ? e.target.value : x)) })}
              />
            </div>
          ))}
        </div>
      </div>

      <SpecPreview draft={value} check={check} />
    </div>
  );
}

/** Xem trước: kích thước tổng và số ô sẽ sinh. */
function SpecPreview({ draft, check }: { draft: SpecDraft; check?: SpecCheck }) {
  const spec = draftToSpec(draft);
  if (typeof spec === "string") {
    return <p className="rounded-md border border-dashed p-2 text-xs text-muted-foreground">{spec}</p>;
  }
  const size = rackSize(spec);
  const blocker = check?.(spec) ?? null;
  return (
    <div className="flex flex-col gap-1">
      <div className="rounded-md border bg-muted/40 p-2 text-xs">
        Kích thước {roundMeters(size.width)} × {roundMeters(size.depth)} m, cao {rackHeight(spec)} m. Sẽ sinh{" "}
        <b>{countBins(spec)}</b> ô ({spec.levels} tầng{spec.sides === 2 ? ", 2 mặt" : ""}).
      </div>
      {blocker ? <p className="text-xs text-destructive">{blocker}</p> : null}
    </div>
  );
}

interface TemplateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Null là tạo mới. */
  template: RackTemplate | null;
  /** Chiều cao mặt bằng đang mở: mẫu không được cao hơn. */
  /** Mặt bằng đang mở, để báo khi kệ không vừa (mẫu dùng chung nên chỉ cảnh báo theo nơi này). */
  floor?: { width: number; depth: number; height: number };
  onSaved: (template: RackTemplate | null) => void;
}

/** Tạo / sửa / xoá mẫu kệ. */
export function RackTemplateDialog({ open, onOpenChange, template, floor, onSaved }: TemplateDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        {open ? (
          <TemplateForm
            key={template?.id ?? "new"}
            template={template}
            check={floorCheck(floor)}
            onClose={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function TemplateForm({
  template,
  check,
  onClose,
  onSaved,
}: {
  template: RackTemplate | null;
  check?: SpecCheck;
  onClose: () => void;
  onSaved: (template: RackTemplate | null) => void;
}) {
  const [name, setName] = useState(template?.name ?? "");
  const [color, setColor] = useState(template?.color ?? "#64748b");
  const [draft, setDraft] = useState<SpecDraft>(template ? templateToDraft(template) : DEFAULT_DRAFT);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const save = async () => {
    const spec = draftToSpec(draft);
    if (!name.trim()) return void toast.error("Vui lòng nhập tên mẫu kệ.");
    if (typeof spec === "string") return void toast.error(spec);
    const blocked = check?.(spec);
    if (blocked) return void toast.error(blocked);
    const payload: RackTemplatePayload = {
      name: name.trim(),
      rackType: spec.rackType,
      bays: spec.bays,
      levels: spec.levels,
      slotsPerBay: spec.slotsPerBay,
      bayWidth: spec.bayWidth,
      depth: spec.depth,
      levelHeights: spec.levelHeights,
      sides: spec.sides === 2 ? 2 : 1,
      binCapacity: spec.binCapacity ?? null,
      color,
    };
    setSaving(true);
    try {
      const saved = template ? await rackTemplateApi.update(template.id, payload) : await rackTemplateApi.create(payload);
      toast.success(template ? "Đã lưu mẫu kệ" : "Đã tạo mẫu kệ");
      onSaved(saved);
      onClose();
    } catch (e) {
      toast.error(getApiErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!template) return;
    setSaving(true);
    try {
      await rackTemplateApi.remove(template.id);
      toast.success("Đã xóa mẫu kệ");
      onSaved(null);
      onClose();
    } catch (e) {
      toast.error(getApiErrorMessage(e));
      setConfirmDelete(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{template ? "Sửa mẫu kệ" : "Tạo mẫu kệ"}</DialogTitle>
        <DialogDescription>Mẫu này chỉ áp dụng cho kệ tạo mới. Kệ đã có sẽ không thay đổi.</DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-[1fr_auto] items-end gap-3">
          <div className="flex flex-col gap-1">
            <Label className="text-xs">Tên mẫu</Label>
            <Input className="h-8" value={name} maxLength={100} placeholder="Kệ sắt 4 tầng" onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs">Màu</Label>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-8 w-12 cursor-pointer rounded-md border bg-transparent p-0.5"
            />
          </div>
        </div>
        <RackSpecFields value={draft} onChange={setDraft} check={check} />
      </div>
      <DialogFooter className="sm:justify-between">
        {template ? (
          confirmDelete ? (
            <div className="flex items-center gap-2 text-sm">
              Xóa mẫu kệ này?
              <Button size="sm" variant="destructive" disabled={saving} onClick={() => void remove()}>
                Xóa mẫu
              </Button>
              <Button size="sm" variant="outline" disabled={saving} onClick={() => setConfirmDelete(false)}>
                Hủy
              </Button>
            </div>
          ) : (
            <Button variant="outline" className="text-destructive" disabled={saving} onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-4" />
              Xóa mẫu
            </Button>
          )
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Hủy
          </Button>
          <Button onClick={() => void save()} disabled={saving || !!specBlocker(draft, check)}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : null}
            Lưu
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}

interface RebuildDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rackId: string;
  rackCode: string;
  spec: RackSpec;
  /** Kệ dựng lại phải còn vừa chỗ cũ và dưới trần (nơi gọi biết sơ đồ). */
  check?: SpecCheck;
  onDone: () => void;
}

/** Sửa thông số một kệ đã đặt rồi dựng lại các tầng và ô. */
export function RackRebuildDialog({ open, onOpenChange, rackId, rackCode, spec, check, onDone }: RebuildDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        {open ? (
          <RebuildForm rackId={rackId} rackCode={rackCode} spec={spec} check={check} onClose={() => onOpenChange(false)} onDone={onDone} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function RebuildForm({
  rackId,
  rackCode,
  spec,
  check,
  onClose,
  onDone,
}: {
  rackId: string;
  rackCode: string;
  spec: RackSpec;
  check?: SpecCheck;
  onClose: () => void;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState<SpecDraft>(() => specToDraft(spec));
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const next = draftToSpec(draft);
    if (typeof next === "string") return void toast.error(next);
    const blocked = check?.(next);
    if (blocked) return void toast.error(blocked);
    setSaving(true);
    try {
      await storageNodeApi.setRackSpec(rackId, next);
      toast.success("Đã dựng lại kệ");
      onDone();
      onClose();
    } catch (e) {
      // STORAGE_NODE_NOT_EMPTY được đổi sang câu tiếng Việt theo mã lỗi; lỗi không gian nói rõ đè lên vật nào.
      toast.error(layoutErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Dựng lại kệ {rackCode}?</DialogTitle>
        <DialogDescription>
          Thao tác này sẽ thay thế các tầng và ô hiện tại theo thông số mới. Hãy đảm bảo kệ không còn hàng.
        </DialogDescription>
      </DialogHeader>
      <RackSpecFields value={draft} onChange={setDraft} check={check} />
      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={saving}>
          Hủy
        </Button>
        <Button onClick={() => void submit()} disabled={saving || !!specBlocker(draft, check)}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : null}
          Dựng lại kệ
        </Button>
      </DialogFooter>
    </>
  );
}
