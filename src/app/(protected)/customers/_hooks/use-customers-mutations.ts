'use client'

import { useState, useEffect, useCallback } from 'react'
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

export function useCustomersMutations() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const locationKey = useAuthStore((state) => state.locationKey)

  const fetchCustomers = useCallback(async () => {
    setIsLoading(true)
    try {
      const res = await customerApi.getList({
        limit: 100,
        branchId: branchIdOf(locationKey),
      })
      const customersData = res.data

      // Đổi chuỗi ngày ISO của đơn hàng sang định dạng formatDateTime.
      const enrichedCustomers = customersData.map((customer) => ({
        ...customer,
        orders: (customer.orders || []).map((o) => ({
          ...o,
          createdAt: formatDateTime(o.createdAt),
        })),
      }))

      setCustomers(enrichedCustomers)
    } catch (err) {
      console.error(err)
      toast.error('Tải danh sách khách hàng thất bại')
    } finally {
      setIsLoading(false)
    }
  }, [locationKey])

  useEffect(() => {
    fetchCustomers()
  }, [fetchCustomers])

  // Có người thu nợ / sửa khách thì tải lại danh sách.
  useLiveRefresh({ resources: LIVE_RESOURCES, onChange: fetchCustomers })

  async function handleAdd(data: CustomerFormValues): Promise<boolean> {
    setIsLoading(true)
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
      setCustomers((prev) => [customer, ...prev])
      toast.success('Thêm khách hàng thành công')
      return true
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Thêm khách hàng thất bại')
      return false
    } finally {
      setIsLoading(false)
    }
  }

  async function handleEdit(id: string, data: CustomerFormValues): Promise<boolean> {
    setIsLoading(true)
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
      setCustomers((prev) =>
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
      setIsLoading(false)
    }
  }

  async function handleDelete(id: string): Promise<boolean> {
    setIsLoading(true)
    try {
      await customerApi.remove(id)
      setCustomers((prev) => prev.filter((c) => c.id !== id))
      toast.success('Xóa khách hàng thành công')
      return true
    } catch (err: any) {
      toast.error(deleteErrorMessage(err))
      return false
    } finally {
      setIsLoading(false)
    }
  }

  async function handleDeleteMany(ids: string[]): Promise<boolean> {
    setIsLoading(true)
    try {
      await customerApi.removeMany(ids)
      setCustomers((prev) => prev.filter((c) => !ids.includes(c.id)))
      toast.success(`Xóa ${ids.length} khách hàng thành công`)
      return true
    } catch (err: any) {
      toast.error(deleteErrorMessage(err))
      return false
    } finally {
      setIsLoading(false)
    }
  }

  return { customers, isLoading, fetchCustomers, handleAdd, handleEdit, handleDelete, handleDeleteMany }
}
