"use client";

import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { DashboardProvider, useDashboard } from "./components/dashboard-provider";
import { DashboardGrid } from "./components/dashboard-grid";

// Trang Báo cáo tổng hợp: mỗi tab một báo cáo dạng bảng. Cần Suspense.
export default function ReportsPage() {
  return (
    <Suspense fallback={null}>
      <DashboardProvider>
        <div className="flex-1 space-y-6 px-4 lg:px-6">
          <ReportsHeader />

          <DashboardGrid />
        </div>
      </DashboardProvider>
    </Suspense>
  );
}

/** Tiêu đề kèm nơi đang xem; nằm trong provider để đọc nơi xem của báo cáo. */
function ReportsHeader() {
  const { location } = useDashboard();
  return (
    <PageHeader
      breadcrumbs={[{ label: "Trang chủ", href: "/dashboard" }, { label: "Báo cáo" }, { label: "Tổng hợp" }]}
      title={`Báo cáo tổng hợp - ${location.titleLabel}`}
      description="Số liệu bán hàng, thu chi và tồn kho theo kỳ; mỗi bảng có trong file xuất Excel"
    />
  );
}
