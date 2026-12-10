"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Boxes, Building2, Warehouse as WarehouseIcon } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { branchApi } from "@/lib/api/branch";
import { warehouseApi } from "@/lib/api/warehouse";
import { warehouseLayoutApi } from "@/lib/api/warehouse-layout";
import { getCachedUser } from "@/lib/auth";
import { useAuthStore } from "@/store/auth-store";
import { canUpdateWarehouseLayout } from "@/components/sidebar/constants/role-permissions";
import type { StorageLayoutDto } from "@/types/warehouse-layout";
import { layoutDetailHref } from "./_components/layout-href";

interface LocationRow {
  id: string;
  name: string;
  address?: string;
  type: "warehouse" | "branch";
}

/** Tóm tắt sơ đồ: chưa có / số kệ / số ô; null khi không lấy được. */
function summarize(dto: StorageLayoutDto | null | undefined): string {
  if (dto === undefined) return "Đang tải...";
  if (dto === null) return "Chưa rõ";
  if (!dto.layout) return "Chưa có sơ đồ";
  const racks = dto.nodes.filter((n) => n.type === "RACK").length;
  const bins = dto.nodes.filter((n) => n.type === "BIN").length;
  return `${racks} kệ · ${bins} ô`;
}

/** Kho và chi nhánh người dùng được thao tác: chủ shop thấy tất cả, nhân viên chỉ nơi được gán. */
async function loadLocations(): Promise<LocationRow[]> {
  const user = getCachedUser();
  if (user?.role === "TENANT_OWNER") {
    const [warehouses, branches] = await Promise.all([
      warehouseApi.getList({ limit: 100 }).catch(() => ({ data: [] })),
      branchApi.getList({ limit: 100 }).catch(() => ({ data: [] })),
    ]);
    return [
      ...(warehouses.data ?? []).map((w) => ({ id: w.id, name: w.name, address: w.address, type: "warehouse" as const })),
      ...(branches.data ?? []).map((b) => ({ id: b.id, name: b.name, address: b.address, type: "branch" as const })),
    ];
  }
  const rows: LocationRow[] = [];
  if (user?.warehouseId) {
    const w = await warehouseApi.getById(user.warehouseId).catch(() => null);
    if (w) rows.push({ id: w.id, name: w.name, address: w.address, type: "warehouse" });
  }
  if (user?.branchId) {
    const b = await branchApi.getById(user.branchId).catch(() => null);
    if (b) rows.push({ id: b.id, name: b.name, address: b.address, type: "branch" });
  }
  return rows;
}

export default function WarehouseLayoutListPage() {
  const router = useRouter();
  const role = useAuthStore((state) => state.user?.role);
  const locationKey = useAuthStore((state) => state.locationKey);
  // Đã chọn sẵn một kho / chi nhánh thì danh sách không có gì để chọn: vào thẳng sơ đồ của nơi đó.
  const detailHref = layoutDetailHref(locationKey);
  const [rows, setRows] = useState<LocationRow[] | null>(null);
  const [summaries, setSummaries] = useState<Record<string, StorageLayoutDto | null>>({});

  useEffect(() => {
    if (detailHref) router.replace(detailHref);
  }, [detailHref, router]);

  useEffect(() => {
    // Chỉ "Tổng" mới cần tải danh sách mọi nơi (và tóm tắt sơ đồ của từng nơi).
    if (detailHref) return;
    let cancelled = false;
    void (async () => {
      const locations = await loadLocations();
      if (cancelled) return;
      setRows(locations);
      // Tình trạng từng nơi tải riêng; lỗi một nơi không chặn các nơi khác.
      await Promise.all(
        locations.map(async (loc) => {
          const dto = await warehouseLayoutApi.get(loc.id).catch(() => null);
          if (!cancelled) setSummaries((prev) => ({ ...prev, [loc.id]: dto }));
        }),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [detailHref]);

  if (detailHref) {
    return (
      <div className="px-4 lg:px-6">
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 px-4 lg:px-6">
      <PageHeader
        breadcrumbs={[{ label: "Trang chủ", href: "/dashboard" }, { label: "Giao dịch" }, { label: "Sơ đồ kho" }]}
        title="Sơ đồ kho"
        description="Chọn kho hoặc chi nhánh để xem và sắp xếp mặt bằng, kệ và ô chứa hàng."
      />
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tên</TableHead>
              <TableHead>Loại</TableHead>
              <TableHead>Địa chỉ</TableHead>
              <TableHead>Sơ đồ</TableHead>
              <TableHead className="w-32 text-right" />
            </TableRow>
          </TableHeader>
          <TableBody>
            <LocationRows rows={rows} summaries={summaries} canCreateLayout={canUpdateWarehouseLayout(role)} />
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

const COLUMN_COUNT = 5;

/** Thân bảng: dòng skeleton khi đang tải, dòng thông báo khi trống, còn lại mỗi nơi một dòng. */
function LocationRows({
  rows,
  summaries,
  canCreateLayout,
}: {
  rows: LocationRow[] | null;
  summaries: Record<string, StorageLayoutDto | null>;
  canCreateLayout: boolean;
}) {
  if (rows === null) {
    return [0, 1, 2].map((i) => (
      <TableRow key={i}>
        <TableCell colSpan={COLUMN_COUNT}>
          <Skeleton className="h-6 w-full" />
        </TableCell>
      </TableRow>
    ));
  }

  if (rows.length === 0) {
    return (
      <TableRow>
        <TableCell colSpan={COLUMN_COUNT} className="h-24 text-center text-muted-foreground">
          Bạn chưa được gán kho hoặc chi nhánh nào.
        </TableCell>
      </TableRow>
    );
  }

  return rows.map((loc) => {
    // undefined = tóm tắt của nơi này chưa tải xong.
    const dto = loc.id in summaries ? summaries[loc.id] : undefined;
    return <LocationTableRow key={loc.id} loc={loc} dto={dto} canCreateLayout={canCreateLayout} />;
  });
}

/** Một dòng kho/chi nhánh: tên, loại, địa chỉ, tóm tắt sơ đồ và nút mở. */
function LocationTableRow({
  loc,
  dto,
  canCreateLayout,
}: {
  loc: LocationRow;
  dto: StorageLayoutDto | null | undefined;
  canCreateLayout: boolean;
}) {
  const isWarehouse = loc.type === "warehouse";
  const Icon = isWarehouse ? WarehouseIcon : Building2;
  // Chỉ mời "Tạo sơ đồ" khi đã biết chắc nơi này chưa có sơ đồ và người dùng được phép tạo.
  const hasNoLayout = Boolean(dto) && !dto?.layout;
  const actionLabel = hasNoLayout && canCreateLayout ? "Tạo sơ đồ" : "Mở";

  return (
    <TableRow>
      <TableCell>
        <div className="flex items-center gap-2 font-medium">
          <Icon className="size-4 shrink-0 text-muted-foreground" />
          {loc.name}
        </div>
      </TableCell>
      <TableCell>
        <Badge variant="outline">{isWarehouse ? "Kho" : "Chi nhánh"}</Badge>
      </TableCell>
      <TableCell className="max-w-xs truncate text-muted-foreground">{loc.address || "—"}</TableCell>
      <TableCell>
        <span className="flex items-center gap-1 text-muted-foreground">
          <Boxes className="size-4" />
          {summarize(dto)}
        </span>
      </TableCell>
      <TableCell className="text-right">
        <Button asChild size="sm" variant="outline">
          <Link href={`/exchange/warehouse-layout/${loc.id}?type=${loc.type}`}>{actionLabel}</Link>
        </Button>
      </TableCell>
    </TableRow>
  );
}
