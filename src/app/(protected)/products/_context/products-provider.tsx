'use client'

import React, { useEffect, useRef, useState } from 'react'
import type { Product } from '@/types/product'
import type { ProductsDialogType, ProductFormValues } from '../_types/product.types'
import { useProductsMutations } from '../_hooks/use-products-mutations'
import { branchApi } from '@/lib/api/branch'
import { warehouseApi } from '@/lib/api/warehouse'
import { brandApi } from '@/lib/api/brand'
import { categoryApi } from '@/lib/api/category'
import { supplierApi } from '@/lib/api/supplier'
import { productApi } from '@/lib/api/product'
import type { Brand } from '@/types/brand'
import type { Category } from '@/types/category'
import type { Supplier } from '@/types/supplier'
import type { ProductScreen } from '../_constants/product-screen'
import { useLiveRefresh } from '@/hooks/use-live-refresh'
import { CHANGE_RESOURCES } from '@/types/change-feed'

// Tải lại tồn khi có thay đổi.
const LIVE_RESOURCES = [CHANGE_RESOURCES.INVENTORIES] as const

type LocationOption = { value: string; label: string }

type ProductsContextType = {
  screen: ProductScreen
  products: Product[]
  isLoading: boolean
  /** Tải lại danh sách từ BE - sau khi nhập file, khi hàng mới không đi qua handleAdd. */
  reloadProducts: () => Promise<void>
  open: ProductsDialogType | null
  setOpen: (str: ProductsDialogType | null) => void
  currentRow: Product | null
  setCurrentRow: React.Dispatch<React.SetStateAction<Product | null>>
  handleAdd: (data: ProductFormValues, onDuplicateCode?: (message: string) => void) => Promise<boolean>
  handleEdit: (
    id: string,
    data: ProductFormValues,
    onDuplicateCode?: (message: string) => void,
  ) => Promise<boolean>
  handleDelete: (id: string) => Promise<boolean>
  selectedIds: string[]
  setSelectedIds: (ids: string[]) => void
  handleDeleteMany: (ids: string[]) => Promise<boolean>
  selectionVersion: number
  branchOptions: LocationOption[]
  warehouseOptions: LocationOption[]
  ensureLocationOptionsLoaded: () => void
  brands: Brand[]
  categories: Category[]
  suppliers: Supplier[]
  ensureSuppliersLoaded: () => void
  // Index SKU + mã hàng theo productId.
  skuSearchIndex: Map<string, string>
  /** Tên các phiên bản theo productId (chữ thường, mỗi tên một dòng). */
  variantNameIndex: Map<string, string>
  /** Số lần hàng hoá này được sửa thành công; panel mở rộng nạp lại chi tiết khi số này đổi. */
  detailVersionOf: (productId: string) => number
}

const ProductsContext = React.createContext<ProductsContextType | null>(null)

export function ProductsProvider({
  screen,
  children,
}: {
  screen: ProductScreen
  children: React.ReactNode
}) {
  const { products, isLoading, reload, handleAdd, handleEdit, handleDelete, handleDeleteMany } =
    useProductsMutations(screen)
  const [open, setOpen] = useState<ProductsDialogType | null>(null)
  const [currentRow, setCurrentRow] = useState<Product | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [selectionVersion, setSelectionVersion] = useState(0)
  const [branchOptions, setBranchOptions] = useState<LocationOption[]>([])
  const [warehouseOptions, setWarehouseOptions] = useState<LocationOption[]>([])
  const [brands, setBrands] = useState<Brand[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [skuSearchIndex, setSkuSearchIndex] = useState<Map<string, string>>(new Map())
  const [variantNameIndex, setVariantNameIndex] = useState<Map<string, string>>(new Map())
  // Theo từng productId, để sửa một hàng hoá chỉ nạp lại panel của đúng hàng đó.
  const [detailVersions, setDetailVersions] = useState<Record<string, number>>({})
  // Tăng mỗi lần tồn kho đổi ở tab khác: mọi panel đang mở nạp lại ngầm (không skeleton).
  const [liveVersion, setLiveVersion] = useState(0)
  const locationOptionsLoadedRef = useRef(false)
  const suppliersLoadedRef = useRef(false)

  useEffect(() => {
    Promise.allSettled([
      brandApi.getList({ limit: 100 }),
      categoryApi.getList({ limit: 100 }),
    ]).then(([brandRes, categoryRes]) => {
      setBrands(brandRes.status === 'fulfilled' ? brandRes.value.data : [])
      setCategories(categoryRes.status === 'fulfilled' ? categoryRes.value.data : [])
    })
  }, [])

  // Dựng index tìm theo SKU / mã hàng.
  useEffect(() => {
    productApi
      .listItems({ limit: 500, productType: screen.listTypes })
      .then((items) => {
        const index = new Map<string, string>()
        const names = new Map<string, string>()
        for (const item of items) {
          const text = `${item.sku} ${item.productCode}`.toLowerCase()
          const existing = index.get(item.productId)
          index.set(item.productId, existing ? `${existing} ${text}` : text)
          // Tách riêng khỏi index mã: tên có dấu cách, ghép vào sẽ làm hỏng khớp trọn mã.
          const name = item.productName.toLowerCase()
          const existingNames = names.get(item.productId)
          names.set(item.productId, existingNames ? `${existingNames}\n${name}` : name)
        }
        setSkuSearchIndex(index)
        setVariantNameIndex(names)
      })
      .catch(() => {
        setSkuSearchIndex(new Map())
        setVariantNameIndex(new Map())
      })
  }, [screen.listTypes])

  // Tải địa điểm khi mở lần đầu.
  function ensureLocationOptionsLoaded() {
    if (locationOptionsLoadedRef.current) return
    locationOptionsLoadedRef.current = true
    branchApi
      .getList({ limit: 100 })
      .then((res) => setBranchOptions((res.data ?? []).map((b) => ({ value: b.id, label: b.name }))))
      .catch(() => setBranchOptions([]))
    warehouseApi
      .getList({ limit: 100 })
      .then((res) => setWarehouseOptions((res.data ?? []).map((w) => ({ value: w.id, label: w.name }))))
      .catch(() => setWarehouseOptions([]))
  }

  // Chỉ cần trong dropdown/dòng chi tiết nhà cung cấp: tải khi mở lần đầu.
  function ensureSuppliersLoaded() {
    if (suppliersLoadedRef.current) return
    suppliersLoadedRef.current = true
    supplierApi
      .getList({ limit: 100 })
      .then((res) => setSuppliers(res.data))
      .catch(() => setSuppliers([]))
  }

  // Tăng phiên bản để panel nạp lại chi tiết.
  async function handleEditWrapper(
    id: string,
    data: ProductFormValues,
    onDuplicateCode?: (message: string) => void,
  ): Promise<boolean> {
    const success = await handleEdit(id, data, onDuplicateCode)
    if (success) {
      setDetailVersions((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }))
    }
    return success
  }

  function detailVersionOf(productId: string): number {
    return (detailVersions[productId] ?? 0) + liveVersion
  }

  // Không truyền visibleIds: tải lại im lặng, không toast.
  useLiveRefresh({
    resources: LIVE_RESOURCES,
    onChange: () => {
      void reload()
      setLiveVersion((v) => v + 1)
    },
  })

  async function handleDeleteManyWrapper(ids: string[]): Promise<boolean> {
    const success = await handleDeleteMany(ids)
    if (success) {
      setSelectedIds([])
      setSelectionVersion((v) => v + 1)
    }
    return success
  }

  return (
    <ProductsContext.Provider
      value={{
        screen,
        products,
        isLoading,
        reloadProducts: reload,
        open,
        setOpen,
        currentRow,
        setCurrentRow,
        handleAdd,
        handleEdit: handleEditWrapper,
        handleDelete,
        selectedIds,
        setSelectedIds,
        handleDeleteMany: handleDeleteManyWrapper,
        selectionVersion,
        branchOptions,
        warehouseOptions,
        ensureLocationOptionsLoaded,
        brands,
        categories,
        suppliers,
        ensureSuppliersLoaded,
        skuSearchIndex,
        variantNameIndex,
        detailVersionOf,
      }}
    >
      {children}
    </ProductsContext.Provider>
  )
}

export function useProducts() {
  const ctx = React.useContext(ProductsContext)
  if (!ctx) throw new Error('useProducts must be used within <ProductsProvider>')
  return ctx
}
