"use client";

import { useState } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ReportDateRangeFilter } from "@/components/report-date-range-filter";
import {
  presetPeriod,
  type ReportPeriod,
} from "@/app/(protected)/reports/hooks/use-dashboard-stats";
import { ProductItemOrders } from "./product-item-orders";
import { ProductItemPriceHistory } from "./product-item-price-history";

type ActivityTab = "orders" | "prices";

const TAB_LABELS: Record<ActivityTab, string> = {
  orders: "Đơn hàng có mặt hàng này",
  prices: "Lịch sử giá",
};

/** Một ô hai tab (đơn hàng / lịch sử giá) dùng chung một bộ lọc ngày. Tab nào không có quyền thì ẩn. */
export function ProductItemActivity({
  itemId,
  version,
  canReadOrders,
  canReadPrices,
}: {
  itemId: string;
  version: string;
  canReadOrders: boolean;
  canReadPrices: boolean;
}) {
  const tabs = (["orders", "prices"] as const).filter((tab) =>
    tab === "orders" ? canReadOrders : canReadPrices,
  );
  const [selected, setSelected] = useState<ActivityTab>("orders");
  // Đơn và đổi giá thưa hơn số bán ra nên mặc định nhìn 12 tháng; tối đa 366 ngày như các báo cáo.
  const [period, setPeriod] = useState<ReportPeriod>(() => presetPeriod("12m"));

  if (tabs.length === 0) return null;
  const tab = tabs.includes(selected) ? selected : tabs[0];

  return (
    <div className="flex flex-col">
      <div className="mb-1.5 flex flex-wrap items-center gap-2">
        <Tabs value={tab} onValueChange={(v) => setSelected(v as ActivityTab)}>
          <TabsList className="h-7">
            {tabs.map((key) => (
              <TabsTrigger key={key} value={key} className="px-2 text-xs">
                {TAB_LABELS[key]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="ml-auto">
          <ReportDateRangeFilter
            period={period}
            onChange={setPeriod}
            className="h-7 px-2 text-xs"
          />
        </div>
      </div>
      {tab === "orders" ? (
        <ProductItemOrders itemId={itemId} period={period} />
      ) : (
        <ProductItemPriceHistory
          itemId={itemId}
          version={version}
          period={period}
        />
      )}
    </div>
  );
}
