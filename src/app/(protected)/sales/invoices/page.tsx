"use client";

import { PageHeader } from "@/components/page-header";
import { InvoicesTable } from "./components/invoices-table";
import { useLocationLabel } from "@/hooks/use-location-label";

export default function InvoicesPage() {
  const locationLabel = useLocationLabel({ branchOnly: true });

  return (
    <div className="flex flex-col gap-6 px-4 lg:px-6">
      <PageHeader
        breadcrumbs={[
          { label: "Trang chủ", href: "/dashboard" },
          { label: "Đơn hàng" },
          { label: "Hóa đơn" },
        ]}
        title={`Quản lý Hóa đơn - ${locationLabel}`}
        description="Xem chi tiết, tìm kiếm và xuất dữ liệu hóa đơn bán hàng"
      />
      <InvoicesTable />
    </div>
  );
}
