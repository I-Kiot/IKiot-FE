// [Trang – Nhập xuất tồn] Tồn đầu, nhập, xuất, tồn cuối của từng hàng theo kỳ, hoặc tồn tại một ngày.
'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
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
import { inventoryMovementApi, type InventoryMovementParams, type MovementGroupBy, type MovementPool } from '@/lib/api/stats-inventory-movement'
import { formatNumber } from '@/lib/stats-format'
import { useAsyncData } from '../../dashboard/hooks/use-async-data'
import { InTransitBlock, LedgerNotice } from './_components/movement-notices'
import { MovementTable } from './_components/movement-table'

const PAGE_SIZE = 50
const todayVN = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })

/** Bọc Suspense vì kỳ và nơi xem đọc từ URL. */
export default function InventoryMovementPage() {
  return (
    <Suspense fallback={null}>
      <InventoryMovement />
    </Suspense>
  )
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-md border p-0.5">
      {options.map((option) => (
        <Button
          key={option.value}
          size="sm"
          variant={option.value === value ? 'default' : 'ghost'}
          className="h-7 cursor-pointer px-3"
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  )
}

function InventoryMovement() {
  const location = useReportLocation()
  const { branchId, warehouseId } = location
  const { period, setPeriod } = useReportPeriod()
  const [mode, setMode] = useState<'PERIOD' | 'AT_DATE'>('PERIOD')
  const [atDate, setAtDate] = useState(todayVN)
  const [groupBy, setGroupBy] = useState<MovementGroupBy>('ITEM')
  const [pool, setPool] = useState<MovementPool>('SELLABLE')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [onlyMoving, setOnlyMoving] = useState(false)
  const [page, setPage] = useState(1)

  // Gõ tìm kiếm xong 400ms mới gọi API.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 400)
    return () => clearTimeout(timer)
  }, [searchInput])

  const atDateMode = mode === 'AT_DATE'
  const filters: Omit<InventoryMovementParams, 'page' | 'limit'> = {
    fromDate: atDateMode ? undefined : period.fromDate,
    toDate: atDateMode ? atDate : period.toDate,
    branchId,
    warehouseId,
    groupBy,
    pool,
    search: search || undefined,
    onlyMoving: atDateMode ? undefined : onlyMoving || undefined,
  }
  const filterKey = JSON.stringify(filters)

  // Đổi bộ lọc thì về trang 1 (trong cùng lần render để không gọi API trang cũ).
  const [seenKey, setSeenKey] = useState(filterKey)
  if (seenKey !== filterKey) {
    setSeenKey(filterKey)
    setPage(1)
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(() => inventoryMovementApi.getReport({ ...filters, page, limit: PAGE_SIZE }), [filterKey, page])
  const { data, isLoading, failed } = useAsyncData(load)

  const stamp = atDateMode ? `ton-kho-tai-ngay_${atDate}` : `nhap-xuat-ton_${period.fromDate}_${period.toDate}`
  const pagination = data?.pagination

  return (
    <div className="flex-1 space-y-4 px-4 lg:px-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Trang chủ', href: '/dashboard' },
          { label: 'Báo cáo', href: '/reports' },
          { label: 'Nhập xuất tồn' },
        ]}
        title={`Nhập xuất tồn - ${location.titleLabel}`}
        description="Tồn cuối kỳ = Tồn đầu kỳ + Nhập - Xuất. Giá trị tính theo giá vốn từng lô."
        actions={
          <div className="flex flex-wrap gap-2">
            <ReportLocationSelect location={location} />
            <ExportExcelButton load={() => inventoryMovementApi.exportReport(filters)} filename={`${stamp}.xlsx`} />
          </div>
        }
      />

      <Card className="flex flex-row flex-wrap items-center gap-3 p-3">
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'PERIOD', label: 'Theo kỳ' },
            { value: 'AT_DATE', label: 'Tồn tại ngày' },
          ]}
        />
        {atDateMode ? (
          <Input type="date" className="w-40" value={atDate} max={todayVN()} aria-label="Tồn tại ngày" onChange={(e) => e.target.value && setAtDate(e.target.value)} />
        ) : (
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
        )}
        <Segmented
          value={groupBy}
          onChange={setGroupBy}
          options={[
            { value: 'ITEM', label: 'Theo hàng' },
            { value: 'ITEM_LOCATION', label: 'Hàng × nơi' },
          ]}
        />
        <Segmented
          value={pool}
          onChange={setPool}
          options={[
            { value: 'SELLABLE', label: 'Hàng bán được' },
            { value: 'DAMAGED', label: 'Hàng hỏng' },
          ]}
        />
        <Input className="w-56" placeholder="Tìm SKU hoặc tên hàng" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
        {!atDateMode && (
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Switch checked={onlyMoving} onCheckedChange={setOnlyMoving} />
            Chỉ hàng có phát sinh
          </label>
        )}
      </Card>

      {!data && isLoading && <Skeleton className="h-64 w-full" />}
      {failed && <Card className="p-6 text-sm text-muted-foreground">Không tải được báo cáo. Hãy đổi bộ lọc hoặc thử lại.</Card>}

      {data && (
        <div className={`space-y-4 transition-opacity ${isLoading ? 'opacity-60' : ''}`}>
          <LedgerNotice report={data} />
          <InTransitBlock report={data} />
          <Card className="overflow-x-auto p-0">
            <MovementTable report={data} />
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
