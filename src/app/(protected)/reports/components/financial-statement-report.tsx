"use client"

// Báo cáo tài chính so sánh nhiều kỳ, dạng bảng "Kết quả kinh doanh" của CafeF: cột là tháng / quý / năm,
// mỗi số có dấu (+ doanh thu / tiền vào, - chi phí / nợ). Số liệu và dấu do BE tính (`/stats/financial-statement`).

import { Fragment } from "react"
import { RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import type { FinancialGranularity, StatementLine } from "@/lib/api/stats-financial"
import { useDashboard } from "./dashboard-provider"
import {
  GRANULARITY_OPTIONS,
  PERIOD_COUNT_OPTIONS,
  useFinancialStatement,
} from "../hooks/use-financial-statement"
import { formatSignedAmount, romanOf, signedAmountClass } from "../hooks/financial-format"

const PERIOD_UNIT: Record<FinancialGranularity, string> = { MONTH: "tháng", QUARTER: "quý", YEAR: "năm" }

/** Bảng báo cáo tài chính; bộ lọc kỳ riêng, nơi xem theo dropdown chung của trang. */
export function FinancialStatementReport() {
  const { location } = useDashboard()
  // Báo cáo đọc theo nơi bán; chọn một kho thì kho đó không có doanh thu riêng nên bảng trống, đúng như các tab khác.
  const report = useFinancialStatement(location.branchId ?? location.warehouseId)
  const { data, isLoading, granularity } = report

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle>Báo cáo tài chính</CardTitle>
          <CardDescription>
            So sánh nhiều {PERIOD_UNIT[granularity]}. Số dương (+) là doanh thu, tiền vào; số âm (-) là chi phí, tiền ra
            và công nợ chưa thu. Đơn vị: đồng.
          </CardDescription>
        </div>
        <FinancialFilters report={report} />
      </CardHeader>
      <CardContent>
        {isLoading && !data ? (
          <div className="space-y-2">
            {Array.from({ length: 10 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        ) : data ? (
          <StatementTable data={data} dimmed={isLoading} />
        ) : (
          <p className="py-8 text-center text-sm text-muted-foreground">Không có số liệu</p>
        )}
      </CardContent>
    </Card>
  )
}

function FinancialFilters({ report }: { report: ReturnType<typeof useFinancialStatement> }) {
  const { granularity, setGranularity, periodCount, setPeriodCount, endPeriod, setEndPeriod, endChoices } = report
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ToggleGroup
        type="single"
        variant="outline"
        value={granularity}
        // Bấm lại vào lựa chọn đang bật trả về "": giữ nguyên.
        onValueChange={(value) => value && setGranularity(value as FinancialGranularity)}
        aria-label="Kiểu kỳ"
      >
        {GRANULARITY_OPTIONS.map((option) => (
          <ToggleGroupItem key={option.value} value={option.value} className="cursor-pointer px-3">
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Select value={String(periodCount)} onValueChange={(value) => setPeriodCount(Number(value))}>
        <SelectTrigger className="w-32 cursor-pointer" aria-label="Số kỳ so sánh">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {[...PERIOD_COUNT_OPTIONS[granularity]]
            .sort((a, b) => a - b)
            .map((count) => (
              <SelectItem key={count} value={String(count)} className="cursor-pointer">
                {count} {PERIOD_UNIT[granularity]}
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
      <Select value={endPeriod} onValueChange={setEndPeriod}>
        <SelectTrigger className="w-48 cursor-pointer" aria-label="Đến kỳ">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {endChoices.map((choice) => (
            <SelectItem key={choice.key} value={choice.key} className="cursor-pointer">
              Đến {choice.label.toLowerCase()}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        variant="outline"
        size="icon"
        onClick={report.refetch}
        disabled={report.isLoading}
        aria-label="Làm mới báo cáo tài chính"
      >
        <RefreshCw className={report.isLoading ? "size-4 animate-spin" : "size-4"} />
      </Button>
    </div>
  )
}

function StatementTable({
  data,
  dimmed,
}: {
  data: NonNullable<ReturnType<typeof useFinancialStatement>["data"]>
  dimmed: boolean
}) {
  const { periods, sections } = data
  return (
    <div className={cn("overflow-x-auto rounded-lg border transition-opacity", dimmed && "opacity-60")}>
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 z-20 min-w-72 border-b bg-muted px-3 py-2 text-left font-semibold">Chỉ tiêu</th>
            {periods.map((period) => (
              <th
                key={period.key}
                className="min-w-32 whitespace-nowrap border-b bg-muted px-3 py-2 text-right font-semibold"
                title={`${period.fromDate} → ${period.toDate}`}
              >
                {period.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sections.map((section, sectionIndex) => {
            let number = 0
            return (
              <Fragment key={section.code}>
                <tr>
                  <td
                    colSpan={periods.length + 1}
                    className="border-b bg-muted/40 px-3 pb-1.5 pt-3"
                  >
                    <span className="font-semibold uppercase">
                      {romanOf(sectionIndex)}. {section.title}
                    </span>
                    <span className="ml-2 text-xs text-muted-foreground">{section.basis}</span>
                  </td>
                </tr>
                {section.lines.map((line) => {
                  if (line.kind !== "MEMO") number += 1
                  return <StatementRow key={line.code} line={line} number={line.kind === "MEMO" ? null : number} />
                })}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function StatementRow({ line, number }: { line: StatementLine; number: number | null }) {
  const strong = line.kind === "TOTAL" || line.kind === "BALANCE"
  return (
    <tr className={cn("hover:bg-muted/30", line.kind === "TOTAL" && "bg-muted/20")}>
      <td
        className={cn(
          "sticky left-0 z-10 border-b bg-background px-3 py-2",
          strong && "font-semibold",
          line.kind === "TOTAL" && "bg-muted",
          line.kind === "MEMO" && "pl-10 italic text-muted-foreground",
        )}
      >
        {number !== null ? <span className="mr-1.5 tabular-nums text-muted-foreground">{number}.</span> : null}
        {line.label}
      </td>
      {line.values.map((value, index) => (
        <td
          key={index}
          className={cn(
            "whitespace-nowrap border-b px-3 py-2 text-right tabular-nums",
            strong && "font-semibold",
            line.kind === "MEMO" && "italic",
            signedAmountClass(value, line.kind),
          )}
        >
          {formatSignedAmount(value)}
        </td>
      ))}
    </tr>
  )
}
