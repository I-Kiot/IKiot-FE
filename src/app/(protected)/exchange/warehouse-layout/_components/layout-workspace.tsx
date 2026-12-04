"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, Printer, Save, Undo2 } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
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
import type { LocationType } from "@/types/location";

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
  canEdit,
  saving,
  onSubmit,
}: {
  initial: { width: number; depth: number; height: number; gridStep: number } | null;
  canEdit: boolean;
  saving: boolean;
  onSubmit: (v: { width: number; depth: number; height: number; gridStep: number }) => void;
}) {
  const [width, setWidth] = useState(String(initial?.width ?? 20));
  const [depth, setDepth] = useState(String(initial?.depth ?? 15));
  const [height, setHeight] = useState(String(initial?.height ?? 6));
  const [gridStep, setGridStep] = useState(String(initial?.gridStep ?? 0.5));

  const parsed = { width: Number(width), depth: Number(depth), height: Number(height), gridStep: Number(gridStep) };
  const valid = Object.values(parsed).every((n) => Number.isFinite(n) && n > 0);

  const field = (label: string, value: string, set: (v: string) => void) => (
    <div className="flex flex-col gap-1">
      <Label className="text-xs">{label}</Label>
      <Input
        className="h-8 w-24"
        type="number"
        min={0}
        step="any"
        value={value}
        disabled={!canEdit}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  );

  return (
    <div className="flex flex-wrap items-end gap-3">
      {field("Rộng (m)", width, setWidth)}
      {field("Sâu (m)", depth, setDepth)}
      {field("Cao (m)", height, setHeight)}
      {field("Lưới (m)", gridStep, setGridStep)}
      {canEdit ? (
        <Button size="sm" disabled={!valid || saving} onClick={() => onSubmit(parsed)}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : null}
          {initial ? "Cập nhật mặt bằng" : "Tạo mặt bằng"}
        </Button>
      ) : null}
    </div>
  );
}

export function LayoutWorkspace({ locationId }: { locationId: string }) {
  const searchParams = useSearchParams();
  const role = useAuthStore((state) => state.user?.role);
  const canEdit = canUpdateWarehouseLayout(role);
  const canMove = canMoveStockUnits(role);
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

  // In nhãn QR mọi ô chứa hàng của sơ đồ.
  const printAllLabels = async (layoutKind: QrLabelLayout) => {
    const bins = allHoldingNodes(wl.nodes);
    if (bins.length === 0) return void toast.info("Chưa có ô nào để in nhãn");
    const ok = await printQrLabels(toBinLabels(bins, locationName), { layout: layoutKind, title: "Nhãn tất cả ô" });
    if (!ok) toast.error("Không mở được cửa sổ in. Hãy cho phép cửa sổ bật lên.");
  };

  const title = locationName ? `Sơ đồ kho - ${locationName}` : "Sơ đồ kho";

  return (
    <div className="flex flex-col gap-4 px-4 lg:px-6">
      <PageHeader
        breadcrumbs={[
          { label: "Trang chủ", href: "/dashboard" },
          { label: "Giao dịch" },
          { label: "Sơ đồ kho", href: "/exchange/warehouse-layout" },
          { label: locationName ?? "Chi tiết" },
        ]}
        title={title}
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
          <LayoutSizeForm initial={null} canEdit={canEdit} saving={wl.saving} onSubmit={(v) => void wl.saveLayoutSize(v)} />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3 rounded-lg border p-3">
            <LayoutSizeForm
              key={wl.version}
              initial={wl.layout}
              canEdit={canEdit}
              saving={wl.saving}
              onSubmit={(v) => void wl.saveLayoutSize(v)}
            />
            <div className="flex gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="outline">
                    <Printer className="size-4" />
                    In nhãn tất cả ô
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem onSelect={() => void printAllLabels("label-50x30")}>Khổ 50 × 30 mm</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void printAllLabels("a4-3x8")}>Khổ A4 (3 × 8)</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            {canEdit ? (
              <>
                <Button size="sm" variant="outline" disabled={!wl.dirty || wl.saving} onClick={wl.discardDraft}>
                  <Undo2 className="size-4" />
                  Bỏ thay đổi
                </Button>
                <Button size="sm" disabled={!wl.dirty || wl.saving} onClick={() => void wl.saveArrangement()}>
                  {wl.saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                  Lưu sắp xếp
                </Button>
              </>
            ) : null}
            </div>
          </div>

          <div className="rounded-lg border p-3">
            <LayoutSearch
              locationId={locationId}
              nodes={wl.nodes}
              onMatchIds={setMatchIds}
              onPick={(id) => {
                setSelectedIds([id]);
                setFocusIds([id]);
              }}
              onGoto={(ids) => {
                // Đi tới luôn chuyển sang tab 3D để thấy camera bay.
                setFocusIds(ids);
                setTab("3d");
              }}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList>
                <TabsTrigger value="2d">Mặt bằng 2D</TabsTrigger>
                <TabsTrigger value="3d">Xem 3D</TabsTrigger>
              </TabsList>
              <TabsContent value="2d" className="flex flex-col gap-3">
                {matchIds.length > 0 ? (
                  <p className="text-xs text-muted-foreground">Ô khớp tìm kiếm được viền vàng; ô con hiện bằng kệ chứa nó.</p>
                ) : null}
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
                  onSelect={setSelectedIds}
                  onMove={wl.moveNode}
                  canEdit={canEdit}
                  highlightIds={matchIds}
                />
              </TabsContent>
              <TabsContent value="3d">
                <Warehouse3DView
                  layout={wl.layout}
                  nodes={wl.nodes}
                  occupancy={wl.occupancy?.nodes}
                  selectedNodeId={selectedNodeId}
                  onSelect={(id) => setSelectedIds([id])}
                  highlightIds={matchIds}
                  focusNodeIds={focusIds}
                />
              </TabsContent>
            </Tabs>

            {/* Panel bên phải: FE-6 (NodeInspector), FE-9 (BinContentsPanel). */}
            <aside className="flex flex-col gap-3 self-start rounded-lg border p-3 text-sm text-muted-foreground">
              {selectedNode ? (
                <>
                <NodeInspector
                  node={selectedNode}
                  nodes={wl.nodes}
                  locationName={locationName}
                  canEdit={canEdit}
                  onMove={wl.moveNode}
                  onChanged={wl.reload}
                  onDeleted={() => setSelectedIds([])}
                />
                {selectedNode.type !== "AISLE" && selectedNode.type !== "AREA" ? (
                  <BinContentsPanel
                    node={selectedNode}
                    nodes={wl.nodes}
                    locationId={locationId}
                    locationType={locationType}
                    canEditPlacement={canEdit}
                    canMove={canMove}
                    onChanged={wl.reload}
                  />
                ) : null}
                </>
              ) : selectedIds.length > 1 ? (
                `Đang chọn ${selectedIds.length} vị trí. Nhấn R để xoay 90°.`
              ) : (
                "Chọn một kệ hoặc ô để xem chi tiết."
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
