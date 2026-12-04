"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Boxes, Building2, Warehouse as WarehouseIcon } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { branchApi } from "@/lib/api/branch";
import { warehouseApi } from "@/lib/api/warehouse";
import { warehouseLayoutApi } from "@/lib/api/warehouse-layout";
import { getCachedUser } from "@/lib/auth";
import { useAuthStore } from "@/store/auth-store";
import { canUpdateWarehouseLayout } from "@/components/sidebar/constants/role-permissions";
import type { StorageLayoutDto } from "@/types/warehouse-layout";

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
  const role = useAuthStore((state) => state.user?.role);
  const [rows, setRows] = useState<LocationRow[] | null>(null);
  const [summaries, setSummaries] = useState<Record<string, StorageLayoutDto | null>>({});

  useEffect(() => {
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
  }, []);

  return (
    <div className="flex flex-col gap-6 px-4 lg:px-6">
      <PageHeader
        breadcrumbs={[{ label: "Trang chủ", href: "/dashboard" }, { label: "Giao dịch" }, { label: "Sơ đồ kho" }]}
        title="Sơ đồ kho"
        description="Chọn kho hoặc chi nhánh để xem và sắp xếp mặt bằng, kệ và ô chứa hàng."
      />
      {rows === null ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Bạn chưa được gán kho hoặc chi nhánh nào.</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((loc) => {
            const dto = loc.id in summaries ? summaries[loc.id] : undefined;
            const Icon = loc.type === "warehouse" ? WarehouseIcon : Building2;
            return (
              <Card key={loc.id}>
                <CardContent className="flex flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <Icon className="size-4 shrink-0 text-muted-foreground" />
                      <span className="truncate font-medium">{loc.name}</span>
                    </div>
                    <Badge variant="outline">{loc.type === "warehouse" ? "Kho" : "Chi nhánh"}</Badge>
                  </div>
                  {loc.address ? <p className="truncate text-xs text-muted-foreground">{loc.address}</p> : null}
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-sm text-muted-foreground">
                      <Boxes className="size-4" />
                      {summarize(dto)}
                    </span>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/exchange/warehouse-layout/${loc.id}?type=${loc.type}`}>
                        {dto && !dto.layout && canUpdateWarehouseLayout(role) ? "Tạo sơ đồ" : "Mở"}
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
