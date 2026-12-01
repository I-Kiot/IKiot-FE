'use client'

import { useEffect } from 'react'
import { getCachedUser } from '@/lib/auth'
import { parseLocationKey } from '@/lib/location-key'
import { useAuthStore } from '@/store/auth-store'
import { canViewProducts } from '@/components/sidebar/constants/role-permissions'
import { PageHeader } from '@/components/page-header'
import { useProducts } from '../_context/products-provider'
import { ProductsButtonGroup } from './products-button-group'
import { ProductsTable } from './table/products-table'

/** Thân trang của `/products` và `/combos` - tiêu đề lấy từ màn (ProductScreen) của provider. */
export function ProductsScreenPage() {
  const { screen, branchOptions, warehouseOptions, ensureLocationOptionsLoaded } = useProducts()
  const canView = canViewProducts(getCachedUser()?.role)
  const locationKey = useAuthStore((s) => s.locationKey)

  // Tiêu đề kèm nơi đang xem ("Hàng hóa - Tổng", "Hàng hóa - Chi nhánh Cầu Giấy"), như ô chọn nơi ở thanh bên.
  useEffect(() => {
    if (locationKey !== 'all') ensureLocationOptionsLoaded()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationKey])
  const parsed = parseLocationKey(locationKey)
  const locationLabel = !parsed
    ? 'Tổng'
    : ((parsed.locationType === 'BRANCH' ? branchOptions : warehouseOptions).find(
        (option) => option.value === parsed.locationId,
      )?.label ?? (parsed.locationType === 'BRANCH' ? 'Chi nhánh' : 'Kho'))

  if (!canView) {
    return (
      <div className="flex flex-col gap-6 px-4 lg:px-6">
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-16 text-center">
          <h2 className="text-lg font-semibold">Không có quyền truy cập</h2>
          <p className="text-muted-foreground mt-2 max-w-md text-sm">
            Tài khoản của bạn không có quyền xem module hàng hóa. Vui lòng liên hệ quản trị viên.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 px-4 lg:px-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Trang chủ', href: '/dashboard' },
          { label: 'Quản lý bán hàng' },
          { label: screen.breadcrumb },
        ]}
        title={`${screen.title} - ${locationLabel}`}
        description={screen.description}
        actions={<ProductsButtonGroup />}
      />
      <ProductsTable />
    </div>
  )
}
