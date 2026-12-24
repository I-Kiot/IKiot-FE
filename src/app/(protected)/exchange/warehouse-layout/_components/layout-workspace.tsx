"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, PackagePlus, Printer, Ruler, Save, Undo2 } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { branchApi } from "@/lib/api/branch";
import { warehouseApi } from "@/lib/api/warehouse";
import { useAuthStore } from "@/store/auth-store";
import { printQrLabels } from "@/lib/labels/print-qr-labels";
import type { QrLabelLayout } from "@/lib/labels/print-qr-labels";
import { canMoveStockUnits, canUpdateWarehouseLayout } from "@/components/sidebar/constants/role-permissions";
import { useWarehouseLayout } from "./use-warehouse-layout";
import { LayoutEditor2D } from "./layout-editor-2d";
import { NodeInspector } from "./node-inspector";
import { RackPalette } from "./rack-palette";
import { allHoldingNodes, toBinLabels } from "./bin-labels";
import { Warehouse3DView } from "./warehouse-3d-view";
import { LayoutSearch } from "./layout-search";
import { BinContentsPanel } from "./bin-contents-panel";
import { PutawayIntoNode, PutawayStart } from "./putaway-panel";
import { RackBinGrid } from "./rack-bin-grid";
import type { LocationType } from "@/types/location";
import { STOCK_HOLDING_TYPES, type StorageLayout, type StorageNodeDto } from "@/types/warehouse-layout";
import { cutByResize, isRootNode, spaceConflictText } from "./layout-geometry";
import { cutText } from "./layout-errors";
import { AxisLabel } from "./axis-label";
import { LAYOUT_LIST_HREF, layoutDetailHref } from "./layout-href";
import { confirmLeave, isLeaveGuarded } from "@/lib/leave-guard";

/** Tên nơi cho tiêu đề; biết loại từ `?type=` thì gọi đúng một API, không thì thử kho rồi chi nhánh. */
function useLocationName(locationId: string, type: string | null): string | null {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    const tryWarehouse = () => warehouseApi.getById(locationId).then((w) => w.name);
    const tryBranch = () => branchApi.getById(locationId).then((b) => b.name);
    const first = type === "branch" ? tryBranch : tryWarehouse;
    const second = type === "branch" ? tryWarehouse : tryBranch;
    void first()
      .catch(() => second())
      .then((n) => {
        if (!cancelled) setName(n);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [locationId, type]);
  return name;
}

/** Form tạo / đổi kích thước mặt bằng (mét). */
function LayoutSizeForm({
  initial,
  nodes,
  canEdit,
  saving,
  onSubmit,
  inDialog = false,
}: {
  initial: {
    width: number;
    depth: number;
    height: number;
    gridStep: number;
  } | null;
  /** Vật đang có: thu nhỏ mặt bằng không được cắt mất chúng. */
  nodes: StorageNodeDto[];
  canEdit: boolean;
  saving: boolean;
  onSubmit: (v: { width: number; depth: number; height: number; gridStep: number }) => void;
  /** Trong dialog: ô nhập chia lưới hai cột, nút lưu xuống dưới, căn phải. */
  inDialog?: boolean;
}) {
  const [width, setWidth] = useState(String(initial?.width ?? 20));
  const [depth, setDepth] = useState(String(initial?.depth ?? 15));
  const [height, setHeight] = useState(String(initial?.height ?? 6));
  const [gridStep, setGridStep] = useState(String(initial?.gridStep ?? 0.5));

  const parsed = {
    width: Number(width),
    depth: Number(depth),
    height: Number(height),
    gridStep: Number(gridStep),
  };
  const valid = Object.values(parsed).every((n) => Number.isFinite(n) && n > 0);
  const cut = valid ? cutByResize(nodes, initial, parsed) : [];

  const field = (label: string, value: string, set: (v: string) => void) => (
    <div className="flex flex-col gap-1">
      <Label className="text-xs">
        <AxisLabel label={label} />
      </Label>
      <Input
        className={inDialog ? "h-8" : "h-8 w-24"}
        type="number"
        min={0}
        step="any"
        value={value}
        disabled={!canEdit}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  );

  const submit = canEdit ? (
    <Button size="sm" disabled={!valid || cut.length > 0 || saving} onClick={() => onSubmit(parsed)}>
      {saving ? <Loader2 className="size-4 animate-spin" /> : null}
      {initial ? "Cập nhật mặt bằng" : "Tạo mặt bằng"}
    </Button>
  ) : null;
  const cutWarning = canEdit && cut.length > 0 ? <p className="text-xs text-destructive">{cutText(cut)}</p> : null;

  if (inDialog) {
    return (
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          {field("Rộng (m)", width, setWidth)}
          {field("Dài (m)", depth, setDepth)}
          {field("Cao (m)", height, setHeight)}
          {field("Lưới (m)", gridStep, setGridStep)}
        </div>
        {cutWarning}
        <div className="flex justify-end">{submit}</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-end gap-3">
        {field("Rộng (m)", width, setWidth)}
        {field("Dài (m)", depth, setDepth)}
        {field("Cao (m)", height, setHeight)}
        {field("Lưới (m)", gridStep, setGridStep)}
        {submit}
      </div>
      {cutWarning}
    </div>
  );
}

/** Nút «Chỉnh sửa mặt bằng» mở dialog đổi kích thước; lưu xong thì đóng. */
function LayoutSizeDialog({
  layout,
  version,
  nodes,
  saving,
  onSubmit,
}: {
  layout: StorageLayout;
  version: number;
  nodes: StorageNodeDto[];
  saving: boolean;
  onSubmit: (v: { width: number; depth: number; height: number; gridStep: number }) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Ruler className="size-4" />
        Chỉnh sửa mặt bằng
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Chỉnh sửa mặt bằng</DialogTitle>
            <DialogDescription>
              Thay đổi kích thước mặt bằng và chiều cao trần. Hãy đảm bảo các kệ và khu vực hiện có vẫn nằm gọn trong mặt bằng mới.
            </DialogDescription>
          </DialogHeader>
          {/* Khoá theo version và lần mở: mở lại thì đọc số đang lưu, không giữ số gõ dở. */}
          {open ? (
            <LayoutSizeForm
              key={version}
              inDialog
              initial={layout}
              nodes={nodes}
              canEdit
              saving={saving}
              onSubmit={(v) => void onSubmit(v).then((ok) => ok && setOpen(false))}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * Đổi nơi ở thanh bên khi đang xem sơ đồ: sang sơ đồ của nơi mới, hoặc về danh sách khi chọn "Tổng".
 * Chỉ phản ứng khi khoá đổi, không theo giá trị lúc vào màn: từ danh sách "Tổng" mở một nơi thì khoá vẫn là "all".
 */
function useFollowLocationSwitch(locationId: string) {
  const router = useRouter();
  const locationKey = useAuthStore((state) => state.locationKey);
  const previous = useRef(locationKey);
  useEffect(() => {
    if (previous.current === locationKey) return;
    previous.current = locationKey;
    const href = layoutDetailHref(locationKey);
    if (!href) return router.replace(LAYOUT_LIST_HREF);
    if (!href.startsWith(`${LAYOUT_LIST_HREF}/${locationId}?`)) router.replace(href);
  }, [locationKey, locationId, router]);
}

export function LayoutWorkspace({ locationId }: { locationId: string }) {
  useFollowLocationSwitch(locationId);
  const searchParams = useSearchParams();
  const role = useAuthStore((state) => state.user?.role);
  const canMove = canMoveStockUnits(role);
  // Một màn cho cả sắp xếp sơ đồ và cất hàng / đổi ô: chọn trên sơ đồ là vừa xem chi tiết vừa chọn ô đích.
  const canEdit = canUpdateWarehouseLayout(role);
  const typeParam = searchParams.get("type")?.toUpperCase();
  const locationType: LocationType | null = typeParam === "BRANCH" || typeParam === "WAREHOUSE" ? typeParam : null;
  const locationName = useLocationName(locationId, searchParams.get("type"));
  const wl = useWarehouseLayout(locationId);
  // Các node đang chọn (Shift chọn nhiều); chọn đúng một node thì mới hiện chi tiết.
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedNodeId = selectedIds.length === 1 ? selectedIds[0] : null;
  // Kết quả tìm (sáng 2D / 3D), ô camera 3D bay tới và tab đang mở.
  const [matchIds, setMatchIds] = useState<string[]>([]);
  const [focusIds, setFocusIds] = useState<string[]>([]);
  const [tab, setTab] = useState("2d");
  const selectedNode = selectedNodeId ? (wl.nodes.find((n) => n.id === selectedNodeId) ?? null) : null;

  const occupancyById = useMemo(() => new Map((wl.occupancy?.nodes ?? []).map((n) => [n.nodeId, n])), [wl.occupancy]);

  /** Bấm trên sơ đồ (hoặc tìm thấy): chọn đúng những node đó. */
  /** Đổi vị trí đang chọn; đang quét serial dở để cất vào ô cũ thì hỏi trước. */
  const changeSelection = (ids: string[], then?: () => void) => {
    const same = ids.length === selectedIds.length && ids.every((id, i) => id === selectedIds[i]);
    const apply = () => {
      setSelectedIds(ids);
      then?.();
    };
    if (same || !isLeaveGuarded()) return apply();
    void confirmLeave().then((leave) => leave && apply());
  };

  const selectOnMap = (ids: string[]) => changeSelection(ids);

  /** Mở một vị trí ở panel chi tiết (ô trong lưới kệ, quay về kệ, quét mã ô) và cho 3D bay tới. */
  const openNode = (id: string) => changeSelection([id], () => setFocusIds([id]));

  // Ô đang mở (không phải vật gốc) sáng trên sơ đồ cùng kết quả tìm.
  const litIds = useMemo(
    () => (selectedNode && !isRootNode(selectedNode) ? [...matchIds, selectedNode.id] : matchIds),
    [selectedNode, matchIds],
  );
  const selectedHolds = !!selectedNode && STOCK_HOLDING_TYPES.includes(selectedNode.type);

  // In nhãn QR mọi ô chứa hàng của sơ đồ.
  const printAllLabels = async (layoutKind: QrLabelLayout) => {
    const bins = allHoldingNodes(wl.nodes);
    if (bins.length === 0) return void toast.info("Chưa có ô chứa hàng để in nhãn.");
    const ok = await printQrLabels(toBinLabels(bins, locationName), { layout: layoutKind, title: "Nhãn tất cả ô" });
    if (!ok) toast.error("Không thể mở màn hình in. Vui lòng cho phép trình duyệt mở cửa sổ mới.");
  };

  const title = locationName ? `Sơ đồ kho - ${locationName}` : "Sơ đồ kho";

  return (
    // Màn hình lớn: sơ đồ và cột chi tiết cao hết phần còn lại của cửa sổ (trừ header và padding 2 × 1.5rem của khung trang).
    <div className="flex flex-col gap-4 px-4 lg:h-[calc(100svh-var(--header-height)-3rem)] lg:px-6">
      <PageHeader
        breadcrumbs={[
          { label: "Trang chủ", href: "/dashboard" },
          { label: "Giao dịch" },
          { label: "Sơ đồ kho", href: "/exchange/warehouse-layout" },
          { label: locationName ?? "Chi tiết" },
        ]}
        title={title}
        actions={
          wl.layout ? (
            <div className="flex flex-wrap items-center gap-2">
              {canEdit ? (
                <LayoutSizeDialog
                  layout={wl.layout}
                  version={wl.version}
                  nodes={wl.nodes}
                  saving={wl.saving}
                  onSubmit={wl.saveLayoutSize}
                />
              ) : null}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="outline">
                    <Printer className="size-4" />
                    In nhãn tất cả ô
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem onSelect={() => void printAllLabels("label-50x30")}>
                    Khổ 50 × 30 mm
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void printAllLabels("a4-3x8")}>Khổ A4 (3 × 8)</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              {canEdit ? (
                <>
                  <Button size="sm" variant="outline" disabled={!wl.dirty || wl.saving} onClick={wl.discardDraft}>
                    <Undo2 className="size-4" />
                    Bỏ thay đổi
                  </Button>
                  <Button
                    size="sm"
                    disabled={!wl.dirty || !!wl.draftConflict || wl.saving}
                    title={wl.draftConflict ? `Chưa lưu được: ${spaceConflictText(wl.draftConflict)}` : undefined}
                    onClick={() => void wl.saveArrangement()}
                  >
                    {wl.saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                    Lưu sắp xếp
                  </Button>
                </>
              ) : null}
            </div>
          ) : undefined
        }
      />

      {wl.loading ? (
        <Skeleton className="h-96 w-full" />
      ) : wl.error ? (
        <div className="flex items-center gap-3 text-sm text-destructive">
          {wl.error}
          <Button size="sm" variant="outline" onClick={wl.reload}>
            Thử lại
          </Button>
        </div>
      ) : !wl.layout ? (
        <div className="flex flex-col gap-3 rounded-lg border p-4">
          <p className="text-sm text-muted-foreground">
            {canEdit
              ? "Nơi này chưa có sơ đồ. Nhập kích thước mặt bằng để bắt đầu."
              : "Nơi này chưa có sơ đồ và bạn không có quyền tạo."}
          </p>
          <LayoutSizeForm
            initial={null}
            nodes={wl.nodes}
            canEdit={canEdit}
            saving={wl.saving}
            onSubmit={(v) => void wl.saveLayoutSize(v)}
          />
        </div>
      ) : (
        <>
          {/* Tìm hàng trong sơ đồ: cùng bề ngang cột sơ đồ (chừa cột chi tiết 360px + khoảng cách 16px). */}
          <div className="shrink-0 lg:mr-[376px]">
            <LayoutSearch
              locationId={locationId}
              nodes={wl.nodes}
              onMatchIds={setMatchIds}
              onPick={(id) => {
                selectOnMap([id]);
                setFocusIds([id]);
              }}
              onGoto={(ids) => {
                // Đi tới luôn chuyển sang tab 3D để thấy camera bay.
                setFocusIds(ids);
                setTab("3d");
              }}
            />
          </div>

          <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-1">
            <Tabs value={tab} onValueChange={setTab} className="lg:min-h-0">
              <TabsList>
                <TabsTrigger value="2d">Mặt bằng 2D</TabsTrigger>
                <TabsTrigger value="3d">Xem 3D</TabsTrigger>
              </TabsList>
              <TabsContent value="2d" className="flex flex-col gap-3 lg:min-h-0">
                {canEdit ? (
                  <RackPalette
                    locationId={locationId}
                    layout={wl.layout}
                    nodes={wl.nodes}
                    templates={wl.templates}
                    onChanged={wl.reload}
                    onCreated={(id) => setSelectedIds([id])}
                  />
                ) : null}
                <LayoutEditor2D
                  layout={wl.layout}
                  nodes={wl.nodes}
                  selectedIds={selectedIds}
                  onSelect={selectOnMap}
                  onMove={wl.moveNode}
                  canEdit={canEdit}
                  highlightIds={litIds}
                />
              </TabsContent>
              <TabsContent value="3d" className="lg:min-h-0">
                <Warehouse3DView
                  layout={wl.layout}
                  nodes={wl.nodes}
                  occupancy={wl.occupancy?.nodes}
                  selectedNodeId={selectedNodeId}
                  onSelect={(id) => selectOnMap([id])}
                  highlightIds={litIds}
                  focusNodeIds={focusIds}
                />
              </TabsContent>
            </Tabs>

            {/* Panel bên phải: chi tiết vị trí đang chọn (kệ → lưới ô, ô → cất hàng + hàng trong ô); chưa chọn gì thì bắt đầu cất hàng. */}
            <aside className="flex flex-col gap-3 self-start rounded-lg border p-3 text-sm text-muted-foreground max-lg:order-first lg:h-full lg:min-h-0 lg:self-stretch lg:overflow-y-auto lg:overscroll-contain">
              {selectedNode ? (
                <>
                  <NodeInspector
                    node={selectedNode}
                    nodes={wl.nodes}
                    layout={wl.layout}
                    occupancyById={occupancyById}
                    locationName={locationName}
                    canEdit={canEdit}
                    onSelect={openNode}
                    onChanged={wl.reload}
                    onDeleted={() => setSelectedIds([])}
                  />
                  {selectedNode.type === "RACK" ? (
                    <section className="flex flex-col gap-2 border-t pt-3">
                      <span className="text-xs text-muted-foreground">Bấm một ô để xem hàng và cất hàng vào ô đó</span>
                      <RackBinGrid rack={selectedNode} nodes={wl.nodes} occupancyById={occupancyById} onPick={(b) => openNode(b.id)} />
                    </section>
                  ) : null}
                  {selectedHolds && canMove ? (
                    <section className="flex flex-col gap-2 border-t pt-3">
                      <span className="flex items-center gap-1.5 font-medium text-foreground">
                        <PackagePlus className="size-4" /> Cất hàng vào ô này
                      </span>
                      <PutawayIntoNode
                        key={selectedNode.id}
                        locationId={locationId}
                        node={selectedNode}
                        nodes={wl.nodes}
                        occupancy={wl.occupancy}
                        onMoved={wl.reload}
                      />
                    </section>
                  ) : null}
                  {selectedNode.type !== "AISLE" && selectedNode.type !== "AREA" ? (
                    <BinContentsPanel
                      node={selectedNode}
                      nodes={wl.nodes}
                      locationId={locationId}
                      locationType={locationType}
                      canEditPlacement={canEdit}
                      canMove={canMove}
                      onSelect={openNode}
                      onChanged={wl.reload}
                    />
                  ) : null}
                </>
              ) : selectedIds.length > 1 ? (
                <p>{`Đang chọn ${selectedIds.length} vị trí. Nhấn R để xoay 90°.`}</p>
              ) : canMove ? (
                <PutawayStart nodes={wl.nodes} onPick={(n) => openNode(n.id)} />
              ) : (
                <p>Chọn một kệ hoặc ô để xem chi tiết.</p>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
