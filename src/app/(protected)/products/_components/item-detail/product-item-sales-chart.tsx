"use client";

import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import {
  statsApi,
  type ProductItemSales,
  type ProductItemSalesGroupBy,
} from "@/lib/api/stats";
import { formatNumber, formatVND } from "@/lib/stats-format";
import { ReportDateRangeFilter } from "@/components/report-date-range-filter";
import {
  defaultPeriod,
  type ReportPeriod,
} from "@/app/(protected)/reports/hooks/use-dashboard-stats";
import { branchIdOf } from "@/lib/location-key";
import { useAuthStore } from "@/store/auth-store";
import { useLiveTick } from "@/hooks/use-live-refresh";
import { CHANGE_RESOURCES } from "@/types/change-feed";

// Sổ doanh thu ghi khi đơn hoàn thành / khi hàng trả được kiểm.
const LIVE_RESOURCES = [
  CHANGE_RESOURCES.ORDERS,
  CHANGE_RESOURCES.ORDER_RETURNS,
] as const;

const chartConfig = {
  soldQuantity: { label: "Bán ra", color: "var(--chart-1)" },
  returnedQuantity: { label: "Trả lại", color: "var(--destructive)" },
} satisfies ChartConfig;

const GROUP_BY_LABELS: Record<ProductItemSalesGroupBy, string> = {
  day: "Theo ngày",
  month: "Theo tháng",
};

/** `2026-11` → `T11/26`, `2026-11-05` → `05/11`. */
function bucketLabel(bucket: string): string {
  if (/^\d{4}-\d{2}$/.test(bucket))
    return `T${bucket.slice(5)}/${bucket.slice(2, 4)}`;
  return `${bucket.slice(8, 10)}/${bucket.slice(5, 7)}`;
}

/** Biểu đồ lượng bán ra / trả lại của một phiên bản theo ngày hoặc tháng, từ sổ doanh thu. */
export function ProductItemSalesChart({ itemId }: { itemId: string }) {
  // Khoảng ngày chọn bằng bộ lọc chung của các trang báo cáo (mặc định 30 ngày qua, tối đa 366 ngày).
  const [period, setPeriod] = useState<ReportPeriod>(defaultPeriod);
  const [groupBy, setGroupBy] = useState<ProductItemSalesGroupBy>("day");
  const locationKey = useAuthStore((s) => s.locationKey);
  // Đang xem một chi nhánh thì chỉ tính đơn của chi nhánh đó; kho không bán nên tính toàn chuỗi.
  const branchId = branchIdOf(locationKey);
  const liveTick = useLiveTick({ resources: LIVE_RESOURCES });

  const loadKey = `${itemId}|${period.fromDate}|${period.toDate}|${groupBy}|${branchId ?? ""}`;
  const [loaded, setLoaded] = useState<{
    key: string;
    data: ProductItemSales | null;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    statsApi
      .getProductItemSales(itemId, {
        fromDate: period.fromDate,
        toDate: period.toDate,
        groupBy,
        branchId,
      })
      .then((data) => {
        if (!cancelled) setLoaded({ key: loadKey, data });
      })
      .catch(() => {
        // Nạp lại ngầm hỏng thì giữ số cũ.
        if (!cancelled)
          setLoaded((prev) =>
            prev?.key === loadKey ? prev : { key: loadKey, data: null },
          );
      });
    return () => {
      cancelled = true;
    };
  }, [itemId, period, groupBy, branchId, loadKey, liveTick]);

  const isFirstLoad = loaded === null;
  const isSwitching = loaded !== null && loaded.key !== loadKey;
  const data = loaded?.data ?? null;
  const rows =
    data?.series.map((point) => ({
      ...point,
      label: bucketLabel(point.bucket),
    })) ?? [];
  const hasReturns = (data?.totals.returnedQuantity ?? 0) > 0;

  return (
    <div className="space-y-0.5">
      <div className="mb-1.5 flex flex-wrap items-center gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground/70">
          Lượng bán ra
        </p>
        {/* ml-auto: ô chọn dạt về góc phải, kể cả khi bị đẩy xuống dòng dưới. */}
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <Tabs
            value={groupBy}
            onValueChange={(v) => setGroupBy(v as ProductItemSalesGroupBy)}
          >
            <TabsList className="h-7">
              {(Object.keys(GROUP_BY_LABELS) as ProductItemSalesGroupBy[]).map(
                (key) => (
                  <TabsTrigger key={key} value={key} className="px-2 text-xs">
                    {GROUP_BY_LABELS[key]}
                  </TabsTrigger>
                ),
              )}
            </TabsList>
          </Tabs>
          <ReportDateRangeFilter
            period={period}
            onChange={setPeriod}
            className="h-7 px-2 text-xs"
          />
        </div>
      </div>

      <div className="rounded-lg border p-3">
        {isFirstLoad ? (
          <Skeleton className="h-[24vh] w-full" />
        ) : !data ? (
          <div className="flex h-[24vh] items-center justify-center text-sm text-muted-foreground">
            Không tải được số liệu bán ra.
          </div>
        ) : (
          <div
            className={cn(
              "space-y-2 transition-opacity",
              isSwitching && "opacity-60",
            )}
          >
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <span>
                <span className="text-muted-foreground">Bán ra </span>
                <span className="font-semibold tabular-nums">
                  {formatNumber(data.totals.soldQuantity)}
                </span>
              </span>
              <span>
                <span className="text-muted-foreground">Trả lại </span>
                <span className="font-semibold tabular-nums">
                  {formatNumber(data.totals.returnedQuantity)}
                </span>
              </span>
              <span>
                <span className="text-muted-foreground">Doanh thu </span>
                <span className="font-semibold tabular-nums text-primary">
                  {formatVND(data.totals.revenue)}
                </span>
              </span>
            </div>

            {data.totals.soldQuantity === 0 && !hasReturns ? (
              <div className="flex h-[20vh] items-center justify-center text-sm text-muted-foreground">
                Chưa bán được trong khoảng ngày này.
              </div>
            ) : (
              <ChartContainer
                config={chartConfig}
                className="aspect-auto h-[20vh] w-full"
                aria-label={`Biểu đồ lượng bán ra ${GROUP_BY_LABELS[groupBy].toLowerCase()}`}
              >
                <BarChart
                  data={rows}
                  margin={{ top: 4, right: 4, left: 0, bottom: 0 }}
                >
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tickMargin={6}
                    minTickGap={12}
                    tick={{ fontSize: 11 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    width={28}
                    allowDecimals={false}
                    tick={{ fontSize: 11 }}
                  />
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        formatter={(value, name, item) => (
                          <div className="flex w-full items-center justify-between gap-4">
                            <span className="text-muted-foreground">
                              {chartConfig[name as keyof typeof chartConfig]
                                ?.label ?? name}
                            </span>
                            <span className="font-mono font-medium tabular-nums">
                              {formatNumber(Number(value))}
                              {name === "soldQuantity" &&
                                ` · ${formatVND(
                                  (item.payload as { revenue: number }).revenue,
                                )}`}
                            </span>
                          </div>
                        )}
                      />
                    }
                  />
                  {hasReturns && (
                    <ChartLegend content={<ChartLegendContent />} />
                  )}
                  <Bar
                    dataKey="soldQuantity"
                    fill="var(--color-soldQuantity)"
                    radius={[3, 3, 0, 0]}
                  />
                  {hasReturns && (
                    <Bar
                      dataKey="returnedQuantity"
                      fill="var(--color-returnedQuantity)"
                      radius={[3, 3, 0, 0]}
                    />
                  )}
                </BarChart>
              </ChartContainer>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
