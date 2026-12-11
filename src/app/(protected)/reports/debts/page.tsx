// [Trang – Báo cáo công nợ] Nợ đầu kỳ, tăng, giảm, nợ cuối kỳ của khách hàng và nhà cung cấp theo kỳ.
'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { ExportExcelButton } from '@/components/export-excel-button'
import { PageHeader } from '@/components/page-header'
import { ReportLocationSelect } from '@/components/report-location-select'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useReportLocation } from '@/hooks/use-report-location'
import { useReportPeriod } from '@/hooks/use-report-period'
import { debtReportApi, type DebtKind, type DebtReportParams } from '@/lib/api/stats-debts'
import { formatNumber } from '@/lib/stats-format'
import { presetPeriod } from '../hooks/use-dashboard-stats'
import { useAsyncData } from '../../dashboard/hooks/use-async-data'
import { DebtTable } from './_components/debt-table'

const PAGE_SIZE = 50

/** Bọc Suspense vì kỳ và nơi xem đọc từ URL. */
export default function DebtReportPage() {
  return (
    <Suspense fallback={null}>
      <DebtReport />
    </Suspense>
  )
}

function DebtReport() {
  const location = useReportLocation()
  const { period: urlPeriod, setPeriod } = useReportPeriod()
  const searchParams = useSearchParams()
  // Không có kỳ trên URL thì mặc định tháng này (hook chung mặc định 30 ngày).
  const hasUrlPeriod = Boolean(searchParams.get('from') && searchParams.get('to'))
  const period = hasUrlPeriod ? urlPeriod : presetPeriod('this_month')

  const [kind, setKind] = useState<DebtKind>('CUSTOMER')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [onlyActive, setOnlyActive] = useState(true)
  const [page, setPage] = useState(1)

  // Gõ tìm kiếm xong 400ms mới gọi API.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 400)
    return () => clearTimeout(timer)
  }, [searchInput])

  const isCustomer = kind === 'CUSTOMER'
  const filters: Omit<DebtReportParams, 'page' | 'limit'> = {
    fromDate: period.fromDate,
    toDate: period.toDate,
    branchId: isCustomer ? location.branchId : undefined,
    search: search || undefined,
    onlyActive,
  }
  const filterKey = JSON.stringify({ kind, ...filters })

  // Đổi bộ lọc thì về trang 1 (trong cùng lần render để không gọi API trang cũ).
  const [seenKey, setSeenKey] = useState(filterKey)
  if (seenKey !== filterKey) {
    setSeenKey(filterKey)
    setPage(1)
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(() => debtReportApi.getReport(kind, { ...filters, page, limit: PAGE_SIZE }), [filterKey, page])
  const { data, isLoading, failed } = useAsyncData(load)
  const pagination = data?.pagination

  const stamp = `cong-no-${isCustomer ? 'khach-hang' : 'nha-cung-cap'}_${period.fromDate}_${period.toDate}`

  return (
    <div className="flex-1 space-y-4 px-4 lg:px-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Trang chủ', href: '/dashboard' },
          { label: 'Báo cáo', href: '/reports' },
          { label: 'Công nợ' },
        ]}
        title="Báo cáo công nợ"
        description="Nợ cuối kỳ = Nợ đầu kỳ + Tăng − Giảm."
        actions={
          <div className="flex flex-wrap gap-2">
            {isCustomer && location.canChoose && <ReportLocationSelect location={location} />}
            <ExportExcelButton load={() => debtReportApi.exportReport(kind, filters)} filename={`${stamp}.xlsx`} />
          </div>
        }
      />

      <Card className="flex flex-row flex-wrap items-center gap-3 p-3">
        <div className="inline-flex rounded-md border p-0.5">
          {(
            [
              { value: 'CUSTOMER', label: 'Khách hàng' },
              { value: 'SUPPLIER', label: 'Nhà cung cấp' },
            ] as const
          ).map((option) => (
            <Button
              key={option.value}
              size="sm"
              variant={option.value === kind ? 'default' : 'ghost'}
              className="h-7 cursor-pointer px-3"
              onClick={() => setKind(option.value)}
            >
              {option.label}
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Input
            type="date"
            className="w-40"
            value={period.fromDate}
            max={period.toDate}
            aria-label="Từ ngày"
            onChange={(e) => e.target.value && setPeriod({ fromDate: e.target.value, toDate: period.toDate })}
          />
          <span className="text-muted-foreground">-</span>
          <Input
            type="date"
            className="w-40"
            value={period.toDate}
            min={period.fromDate}
            aria-label="Đến ngày"
            onChange={(e) => e.target.value && setPeriod({ fromDate: period.fromDate, toDate: e.target.value })}
          />
        </div>
        <Input
          className="w-56"
          placeholder={isCustomer ? 'Tìm tên, SĐT hoặc mã khách' : 'Tìm tên hoặc SĐT'}
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <Switch checked={onlyActive} onCheckedChange={setOnlyActive} />
          Chỉ hiện có phát sinh
        </label>
      </Card>

      {isCustomer && !location.canChoose && (
        <p className="text-xs text-muted-foreground">
          Bạn chỉ thấy phần nợ phát sinh ở chi nhánh của mình nên số có thể khác tổng nợ của khách.
        </p>
      )}

      {!data && isLoading && <Skeleton className="h-64 w-full" />}
      {failed && <Card className="p-6 text-sm text-muted-foreground">Không tải được báo cáo. Hãy đổi bộ lọc hoặc thử lại.</Card>}

      {data && (
        <div className={`space-y-4 transition-opacity ${isLoading ? 'opacity-60' : ''}`}>
          <Card className="overflow-x-auto p-0">
            <DebtTable kind={kind} report={data} />
          </Card>
          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>
                Trang {pagination.page} / {pagination.totalPages} ({formatNumber(pagination.total)} dòng)
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1 || isLoading} onClick={() => setPage(page - 1)}>
                  Trước
                </Button>
                <Button variant="outline" size="sm" disabled={page >= pagination.totalPages || isLoading} onClick={() => setPage(page + 1)}>
                  Sau
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
