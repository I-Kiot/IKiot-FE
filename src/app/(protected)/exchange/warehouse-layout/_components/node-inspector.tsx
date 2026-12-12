"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Hammer, Loader2, MoreHorizontal, Pencil, Power, PowerOff, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import { storageNodeApi } from "@/lib/api/warehouse-layout";
import { printQrLabels } from "@/lib/labels/print-qr-labels";
import { RACK_TYPE_LABELS, STOCK_HOLDING_TYPES, type NodeOccupancy, type StorageLayout, type StorageNodeDto } from "@/types/warehouse-layout";
import { holdingNodesUnder, toBinLabels } from "./bin-labels";
import { layoutErrorMessage } from "./layout-errors";
import { isRootNode, nodeSize, roundMeters } from "./layout-geometry";
import { NodeEditDialog } from "./node-edit-dialog";
import { NODE_TYPE_LABELS } from "./node-labels";
import { floorCheck, RackRebuildDialog } from "./rack-template-dialog";
import type { SpecCheck } from "./rack-template-dialog";

interface Props {
  node: StorageNodeDto;
  /** Toàn bộ node của sơ đồ: tìm kệ cha, các ô con. */
  nodes: StorageNodeDto[];
  layout: StorageLayout;
  occupancyById: Map<string, NodeOccupancy>;
  /** Tên kho / chi nhánh, in ở dòng phụ của nhãn. */
  locationName: string | null;
  canEdit: boolean;
  /** Mở một vị trí khác ở panel (quay về kệ cha). */
  onSelect: (id: string) => void;
  onChanged: () => void;
  onDeleted: () => void;
}

/** Số liệu tóm tắt của một vị trí, cộng dồn các ô chứa hàng bên dưới. */
function summaryOf(node: StorageNodeDto, nodes: StorageNodeDto[], occupancyById: Map<string, NodeOccupancy>) {
  const bins = holdingNodesUnder(nodes, node.id);
  let units = 0;
  // Số đã ghi ở «Hàng hay để ở đây»: cũng chiếm chỗ, BE tính như vậy khi kiểm ô đầy
  let declared = 0;
  let damaged = 0;
  let capacity = 0;
  let allCapped = bins.length > 0;
  for (const b of bins) {
    const occ = occupancyById.get(b.id);
    units += occ?.unitCount ?? 0;
    declared += occ?.placementQty ?? 0;
    damaged += occ?.damagedCount ?? 0;
    const cap = occ?.capacity ?? b.capacity;
    if (cap == null) allCapped = false;
    else capacity += cap;
  }
  return { bins: bins.length, units, declared, damaged, capacity: allCapped ? capacity : null };
}

/** Đầu panel chi tiết: chỉ để xem. Sửa đi qua dialog «Sửa», các việc khác nằm trong menu ⋯. */
export function NodeInspector({ node, nodes, layout, occupancyById, locationName, canEdit, onSelect, onChanged, onDeleted }: Props) {
  const [editOpen, setEditOpen] = useState(false);
  const [rebuildOpen, setRebuildOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const isRack = node.type === "RACK" && !!node.rackSpec;
  const holding = STOCK_HOLDING_TYPES.includes(node.type);
  const root = isRootNode(node);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const sum = useMemo(() => summaryOf(node, nodes, occupancyById), [node, nodes, occupancyById]);

  // Đường dẫn ngược lên vị trí gốc (kệ › tầng › ô).
  const ancestors: StorageNodeDto[] = [];
  for (let cur = node.parentId ? byId.get(node.parentId) : undefined; cur; cur = cur.parentId ? byId.get(cur.parentId) : undefined) {
    ancestors.unshift(cur);
  }
  const parentRoot = [...ancestors].reverse().find((a) => isRootNode(a));

  const size = nodeSize(node);
  const dims = `${roundMeters(size.width)} × ${roundMeters(size.depth)} × ${roundMeters(node.height)} m`;
  const subtitle =
    isRack && node.rackSpec
      ? `${RACK_TYPE_LABELS[node.rackSpec.rackType]} · ${node.rackSpec.levels} tầng × ${node.rackSpec.bays} khoang${node.rackSpec.sides === 2 ? " · 2 mặt" : ""} · ${dims}`
      : node.type === "BIN"
        ? [node.levelIndex != null ? `Tầng ${node.levelIndex}` : null, node.bayIndex != null ? `Khoang ${node.bayIndex}` : null, dims]
            .filter(Boolean)
            .join(" · ")
        : dims;
  const inlineNodeLabel = `(${node.code})${node.name ? ` ${node.name}` : ""}`;

  // Độ đầy = (chiếc đang ở trong ô + số đã ghi sẵn) / sức chứa, cùng cách tính với màu ô trên sơ đồ
  const usedSpace = sum.units + sum.declared;
  const fillPct = sum.capacity ? Math.round((usedSpace / sum.capacity) * 100) : null;
  const canPrint = sum.bins > 0;
  const canDelete = canEdit && root;
  const canRebuild = canEdit && isRack;
  const canToggleStatus = canEdit && node.type === "RACK";
  const isActive = node.status === "ACTIVE";

  // Dựng lại kệ: chỉ cần vừa mặt bằng; to ra đè vật bên cạnh vẫn dựng được, rồi dời ra mới lưu được sắp xếp.
  const rebuildCheck: SpecCheck = (spec) => floorCheck(layout)?.(spec) ?? null;

  const printLabels = async () => {
    const bins = holdingNodesUnder(nodes, node.id);
    if (bins.length === 0) return void toast.info("Chưa có ô chứa hàng để in nhãn.");
    const ok = await printQrLabels(toBinLabels(bins, locationName), { title: `Nhãn ô ${node.code}` });
    if (!ok) toast.error("Không thể mở màn hình in. Vui lòng cho phép trình duyệt mở cửa sổ mới.");
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await storageNodeApi.remove(node.id);
      toast.success(`Đã xóa ${NODE_TYPE_LABELS[node.type].toLowerCase()} ${node.code}`);
      setConfirmDelete(false);
      onDeleted();
      onChanged();
    } catch (e) {
      // STORAGE_NODE_NOT_EMPTY được đổi sang câu tiếng Việt theo mã lỗi.
      toast.error(layoutErrorMessage(e));
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  const updateStatus = async () => {
    setUpdatingStatus(true);
    try {
      await storageNodeApi.update(node.id, { status: isActive ? "INACTIVE" : "ACTIVE" });
      toast.success(isActive ? `Đã ngừng hoạt động kệ ${node.code}` : `Đã bật lại kệ ${node.code}`);
      setConfirmStatus(false);
      onChanged();
    } catch (e) {
      toast.error(layoutErrorMessage(e));
      setConfirmStatus(false);
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 text-foreground">
      {parentRoot ? (
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <button
            type="button"
            className="flex items-center gap-0.5 rounded px-1 py-0.5 font-medium text-primary hover:bg-muted"
            onClick={() => onSelect(parentRoot.id)}
          >
            <ChevronLeft className="size-3.5" />
            {NODE_TYPE_LABELS[parentRoot.type]} {parentRoot.code}
          </button>
          {ancestors
            .filter((a) => a.type === "LEVEL")
            .map((a) => (
              <span key={a.id} className="flex items-center gap-1">
                <ChevronRight className="size-3" />
                Tầng {a.levelIndex ?? ""}
              </span>
            ))}
        </div>
      ) : null}

      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">{NODE_TYPE_LABELS[node.type]}</p>
          {node.type === "RACK" || node.type === "BIN" ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <p className="truncate font-mono text-lg font-semibold leading-tight">{inlineNodeLabel}</p>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="whitespace-nowrap">
                {inlineNodeLabel}
              </TooltipContent>
            </Tooltip>
          ) : (
            <>
              <p className="truncate font-mono text-lg font-semibold leading-tight">{node.code}</p>
              {node.name ? <p className="truncate text-sm">{node.name}</p> : null}
            </>
          )}
          {node.type === "RACK" && !isActive ? <Badge variant="error">Đã ngừng hoạt động</Badge> : null}
        </div>
        {canEdit ? (
          <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
            <Pencil className="size-3.5" />
            Sửa
          </Button>
        ) : null}
        {canPrint || canRebuild || canDelete ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon" variant="outline" className="size-8" aria-label="Thao tác khác">
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {canPrint ? (
                <DropdownMenuItem onSelect={() => void printLabels()}>
                  <Printer className="size-4" />
                  {holding ? "In nhãn ô này" : `In nhãn ${sum.bins} ô`}
                </DropdownMenuItem>
              ) : null}
              {canRebuild ? (
                <DropdownMenuItem onSelect={() => setRebuildOpen(true)}>
                  <Hammer className="size-4" />
                  Dựng lại kệ
                </DropdownMenuItem>
              ) : null}
              {canToggleStatus ? (
                <>
                  {canPrint || canRebuild ? <DropdownMenuSeparator /> : null}
                  <DropdownMenuItem
                    variant={isActive ? "destructive" : "default"}
                    onSelect={() => setConfirmStatus(true)}
                  >
                    {isActive ? <PowerOff className="size-4" /> : <Power className="size-4" />}
                    {isActive ? "Ngừng hoạt động" : "Bật lại"}
                  </DropdownMenuItem>
                </>
              ) : null}
              {canDelete ? (
                <>
                  {canPrint || canRebuild || canToggleStatus ? <DropdownMenuSeparator /> : null}
                  <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                    <Trash2 className="size-4" />
                    Xóa {NODE_TYPE_LABELS[node.type].toLowerCase()}
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      <p className="text-xs text-muted-foreground">{subtitle}</p>

      {sum.bins > 0 ? (
        <div className="flex flex-col gap-1.5 rounded-md bg-muted/50 p-2">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs">
            {!holding ? <span>{sum.bins} ô</span> : null}
            {sum.declared > 0 ? (
              // Có hàng ghi sẵn: tách hai phần cho khỏi nhầm, vd. «3 chiếc + 4 ghi sẵn / 4»
              <span>
                <span className="text-sm font-semibold">{sum.units}</span> chiếc +{" "}
                <span className="text-sm font-semibold">{sum.declared}</span> ghi sẵn
                {sum.capacity != null ? ` / ${sum.capacity}` : ""}
              </span>
            ) : (
              <span>
                <span className="text-sm font-semibold">{sum.units}</span>
                {sum.capacity != null ? `/${sum.capacity}` : ""} chiếc
              </span>
            )}
            {fillPct != null ? <span>đầy {fillPct}%</span> : null}
            {sum.damaged > 0 ? <span className="text-destructive">{sum.damaged} hỏng</span> : null}
          </div>
          {fillPct != null ? (
            <Progress
              value={Math.min(100, fillPct)}
              className={fillPct >= 100 ? "h-1.5 [&>div]:bg-red-500" : fillPct >= 70 ? "h-1.5 [&>div]:bg-amber-500" : "h-1.5 [&>div]:bg-emerald-500"}
            />
          ) : null}
        </div>
      ) : null}

      {canEdit ? (
        <NodeEditDialog
          node={node}
          nodes={nodes}
          layout={layout}
          open={editOpen}
          onOpenChange={setEditOpen}
          onChanged={onChanged}
          onRebuild={
            canRebuild
              ? () => {
                  setEditOpen(false);
                  setRebuildOpen(true);
                }
              : undefined
          }
        />
      ) : null}

      {canRebuild && node.rackSpec ? (
        <RackRebuildDialog
          open={rebuildOpen}
          onOpenChange={setRebuildOpen}
          rackId={node.id}
          rackCode={node.code}
          spec={node.rackSpec}
          check={rebuildCheck}
          onDone={onChanged}
        />
      ) : null}

      <Dialog open={confirmStatus} onOpenChange={(open) => !updatingStatus && setConfirmStatus(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {isActive ? "Ngừng hoạt động" : "Bật lại"} kệ {node.code}?
            </DialogTitle>
            <DialogDescription>
              {isActive
                ? "Kệ chỉ có thể ngừng hoạt động khi tất cả các ô bên trong đã trống và không còn hàng hóa khai báo. Bạn có chắc chắn muốn tiếp tục?"
                : "Kệ sẽ được sử dụng lại để chứa hàng. Bạn có chắc chắn muốn tiếp tục?"}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmStatus(false)} disabled={updatingStatus}>
              Hủy
            </Button>
            <Button
              variant={isActive ? "destructive" : "default"}
              onClick={() => void updateStatus()}
              disabled={updatingStatus}
            >
              {updatingStatus ? <Loader2 className="size-4 animate-spin" /> : null}
              {isActive ? "Ngừng hoạt động" : "Bật lại"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Xóa {NODE_TYPE_LABELS[node.type].toLowerCase()} {node.code}?
            </DialogTitle>
            <DialogDescription>Xóa vị trí này sẽ xóa cả các tầng và ô bên trong. Hãy đảm bảo vị trí không còn hàng.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Hủy
            </Button>
            <Button variant="destructive" onClick={() => void remove()} disabled={deleting}>
              {deleting ? <Loader2 className="size-4 animate-spin" /> : null}
              {`Xóa ${NODE_TYPE_LABELS[node.type].toLowerCase()}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
