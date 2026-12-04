"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, Save, Undo2 } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { branchApi } from "@/lib/api/branch";
import { warehouseApi } from "@/lib/api/warehouse";
import { useAuthStore } from "@/store/auth-store";
import { canUpdateWarehouseLayout } from "@/components/sidebar/constants/role-permissions";
import { useWarehouseLayout } from "./use-warehouse-layout";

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
  const locationName = useLocationName(locationId, searchParams.get("type"));
  const wl = useWarehouseLayout(locationId);
  // Node đang chọn, FE-6 / FE-8 / FE-9 điền vào.
  const [selectedNodeId] = useState<string | null>(null);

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
            {canEdit ? (
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={!wl.dirty || wl.saving} onClick={wl.discardDraft}>
                  <Undo2 className="size-4" />
                  Bỏ thay đổi
                </Button>
                <Button size="sm" disabled={!wl.dirty || wl.saving} onClick={() => void wl.saveArrangement()}>
                  {wl.saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                  Lưu sắp xếp
                </Button>
              </div>
            ) : null}
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
            <Tabs defaultValue="2d">
              <TabsList>
                <TabsTrigger value="2d">Mặt bằng 2D</TabsTrigger>
                <TabsTrigger value="3d">Xem 3D</TabsTrigger>
              </TabsList>
              <TabsContent value="2d">
                {/* FE-6: thay bằng LayoutEditor2D (nodes, drafts, moveNode, selectedNodeId). */}
                <div className="flex h-96 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                  Mặt bằng 2D ({wl.nodes.length} vị trí)
                </div>
              </TabsContent>
              <TabsContent value="3d">
                {/* FE-8: thay bằng Warehouse3DView (nodes, occupancy, selectedNodeId). */}
                <div className="flex h-96 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                  Xem 3D
                </div>
              </TabsContent>
            </Tabs>

            {/* Panel bên phải: FE-6 (NodeInspector), FE-9 (BinContentsPanel). */}
            <aside className="rounded-lg border p-3 text-sm text-muted-foreground">
              {selectedNodeId ? null : "Chọn một kệ hoặc ô để xem chi tiết."}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
