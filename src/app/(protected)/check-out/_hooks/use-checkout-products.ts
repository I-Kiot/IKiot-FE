import { useState, useEffect } from 'react'
import { productApi } from '@/lib/api/product'
import type { Product, ProductSearchParams } from '@/types/product'
import { toast } from 'sonner'
import { useAuthStore } from '@/store/auth-store'
import { branchIdOf } from '@/lib/location-key'

export type CheckoutLocation = { id: string; type: 'BRANCH' | 'WAREHOUSE' }

/** Nơi đọc tồn: undefined là chi nhánh bán, null là không đọc. */
export function useCheckoutProducts(searchQuery: string, location?: CheckoutLocation | null) {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(false)
  const locationKey = useAuthStore((state) => state.locationKey)

  useEffect(() => {
    if (!searchQuery.trim()) {
      setProducts([])
      return
    }

    const delayDebounceFn = setTimeout(async () => {
      setLoading(true)
      try {
        const branchId = branchIdOf(locationKey)
        const params: ProductSearchParams = { q: searchQuery, limit: 20, status: 'ACTIVE' }
        if (location !== undefined) {
          if (location) {
            params.locationId = location.id
            params.locationType = location.type
          }
        } else if (branchId) {
          params.locationId = branchId
          params.locationType = 'BRANCH'
        }
        const res = await productApi.search(params)
        setProducts(res.data)
      } catch (error) {
        console.error('Search products failed:', error)
        toast.error('Không thể tìm kiếm sản phẩm')
      } finally {
        setLoading(false)
      }
    }, 300)

    return () => clearTimeout(delayDebounceFn)
  }, [searchQuery, locationKey, location?.id, location?.type])

  return { products, loading }
}
