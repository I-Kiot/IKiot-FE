'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { toast } from 'sonner'
import type { Customer } from '@/types/customer'
import { branchIdOf } from '@/lib/location-key'
import type { CustomerFormValues } from '../_types/customer.types'
import { customerApi } from '@/lib/api/customer'
import { useAuthStore } from '@/store/auth-store'
import { useLiveRefresh } from '@/hooks/use-live-refresh'
import { CHANGE_RESOURCES } from '@/types/change-feed'

import { formatDateTime } from '@/lib/utils'

const LIVE_RESOURCES = [CHANGE_RESOURCES.CUSTOMERS] as const

// Xoá khách còn nợ thì BE trả CUSTOMER_HAS_DEBT: nói rõ lý do.
function deleteErrorMessage(err: unknown): string {
  const data = (err as { response?: { data?: { code?: string; message?: string } } })?.response?.data
  if (data?.code === 'CUSTOMER_HAS_DEBT') {
    return 'Không xóa được vì khách hàng còn công nợ. Hãy thu hết nợ trước khi xóa.'
  }
  return data?.message || 'Xóa khách hàng thất bại'
}

/** Danh sách khách đã tải, kèm khoá bộ lọc (nơi + "Còn nợ") của lần tải đó. */
type LoadedList = {
  queryKey: string | null
  customers: Customer[]
}

// Đổi chuỗi ngày ISO của đơn hàng sang định dạng formatDateTime.
function withFormattedOrderDates(customers: Customer[]): Customer[] {
  return customers.map((customer) => ({
    ...customer,
    orders: (customer.orders || []).map((o) => ({
      ...o,
      createdAt: formatDateTime(o.createdAt),
    })),
  }))
}

// Gọi API danh sách khách (tối đa 100); lỗi thì báo và trả null, không ném lỗi ra ngoài.
async function loadCustomerList(
  locationKey: string | null | undefined,
  hasDebtOnly: boolean,
): Promise<Customer[] | null> {
  try {
    const res = await customerApi.getList({
      limit: 100,
      branchId: branchIdOf(locationKey),
      hasDebt: hasDebtOnly ? true : undefined,
    })
    return withFormattedOrderDates(res.data)
  } catch (err) {
    console.error(err)
    toast.error('Tải danh sách khách hàng thất bại')
    return null
  }
}

// Danh sách mới sau một lần tải. Tải lỗi thì giữ danh sách cũ, nhưng vẫn ghi khoá để tắt trạng thái đang tải.
function nextLoadedList(prev: LoadedList, queryKey: string, loaded: Customer[] | null): LoadedList {
  if (loaded === null) {
    return { queryKey, customers: prev.customers }
  }
  return { queryKey, customers: loaded }
}

export function useCustomersMutations() {
  const [list, setList] = useState<LoadedList>({ queryKey: null, customers: [] })
  // Đang thêm / sửa / xoá khách.
  const [isMutating, setIsMutating] = useState(false)
  // Bộ lọc "Còn nợ": lọc ở BE (`hasDebt=true`), vì danh sách chỉ tải tối đa 100 khách mỗi lần.
  const [hasDebtOnly, setHasDebtOnly] = useState(false)
  const locationKey = useAuthStore((state) => state.locationKey)
  // Số thứ tự lần tải mới nhất: response của lần tải cũ về muộn thì bỏ, không ghi đè danh sách mới.
  const latestRequestId = useRef(0)

  const currentQueryKey = `${locationKey ?? ''}|${hasDebtOnly ? 'debt' : 'all'}`
  const customers = list.customers
  // Đang tải khi danh sách hiện có chưa phải của bộ lọc hiện tại.
  const isLoading = isMutating || list.queryKey !== currentQueryKey

  // Thêm / sửa / xoá chỉ đổi danh sách, giữ nguyên khoá bộ lọc.
  function updateCustomers(change: (prev: Customer[]) => Customer[]) {
    setList((prev) => ({ queryKey: prev.queryKey, customers: change(prev.customers) }))
  }

  // Tải lần đầu và mỗi khi đổi nơi / bật tắt "Còn nợ". Chỉ một setter, gọi trong `.then()`.
  useEffect(() => {
    latestRequestId.current += 1
    const requestId = latestRequestId.current
    loadCustomerList(locationKey, hasDebtOnly).then((loaded) => {
      if (requestId !== latestRequestId.current) return
      setList((prev) => nextLoadedList(prev, currentQueryKey, loaded))
    })
  }, [locationKey, hasDebtOnly, currentQueryKey])

  // Tải lại theo bộ lọc hiện tại (realtime, hoặc màn khác gọi refetch).
  const fetchCustomers = useCallback(async () => {
    latestRequestId.current += 1
    const requestId = latestRequestId.current
    const loaded = await loadCustomerList(locationKey, hasDebtOnly)
    if (requestId !== latestRequestId.current) return
    setList((prev) => nextLoadedList(prev, currentQueryKey, loaded))
  }, [locationKey, hasDebtOnly, currentQueryKey])

  // Có người thu nợ / sửa khách thì tải lại danh sách.
  useLiveRefresh({ resources: LIVE_RESOURCES, onChange: fetchCustomers })

  async function handleAdd(data: CustomerFormValues): Promise<boolean> {
    setIsMutating(true)
    try {
      const customer = await customerApi.create({
        customerCode: data.customerCode || undefined,
        name: data.name,
        phone: data.phone || undefined,
        email: data.email || undefined,
        gender: data.gender,
        address: data.address || undefined,
        dob: data.dob || undefined,
      })
      // Khách mới chưa có nợ: đang lọc "Còn nợ" thì không đưa vào danh sách.
      if (!hasDebtOnly) {
        updateCustomers((prev) => [customer, ...prev])
      }
      toast.success('Thêm khách hàng thành công')
      return true
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Thêm khách hàng thất bại')
      return false
    } finally {
      setIsMutating(false)
    }
  }

  async function handleEdit(id: string, data: CustomerFormValues): Promise<boolean> {
    setIsMutating(true)
    try {
      const updated = await customerApi.update(id, {
        customerCode: data.customerCode || undefined,
        name: data.name,
        phone: data.phone || undefined,
        email: data.email || null,
        gender: data.gender,
        address: data.address || undefined,
        dob: data.dob || undefined,
      })
      updateCustomers((prev) =>
        prev.map((c) =>
          c.id === id
            ? {
                ...updated,
                orders: c.orders, // Giữ dữ liệu đơn hàng/chi tiêu hiện có
              }
            : c,
        ),
      )
      toast.success('Cập nhật khách hàng thành công')
      return true
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Cập nhật khách hàng thất bại')
      return false
    } finally {
      setIsMutating(false)
    }
  }

  async function handleDelete(id: string): Promise<boolean> {
    setIsMutating(true)
    try {
      await customerApi.remove(id)
      updateCustomers((prev) => prev.filter((c) => c.id !== id))
      toast.success('Xóa khách hàng thành công')
      return true
    } catch (err: any) {
      toast.error(deleteErrorMessage(err))
      return false
    } finally {
      setIsMutating(false)
    }
  }

  async function handleDeleteMany(ids: string[]): Promise<boolean> {
    setIsMutating(true)
    try {
      await customerApi.removeMany(ids)
      updateCustomers((prev) => prev.filter((c) => !ids.includes(c.id)))
      toast.success(`Xóa ${ids.length} khách hàng thành công`)
      return true
    } catch (err: any) {
      toast.error(deleteErrorMessage(err))
      return false
    } finally {
      setIsMutating(false)
    }
  }

  return {
    customers,
    isLoading,
    hasDebtOnly,
    setHasDebtOnly,
    fetchCustomers,
    handleAdd, handleEdit, handleDelete, handleDeleteMany }
}
