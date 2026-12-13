'use client'

import React, { createContext, useContext, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { stockMovementApi } from '@/lib/api/stock-movement'
import { getStockMovementErrorMessage, reportMovementError } from '@/app/(protected)/exchange/shared/stock-movement-error'
import type { StockMovement, MovementStatus } from '@/types/stock-movement'
import { useLiveRefresh } from '@/hooks/use-live-refresh'
import { CHANGE_RESOURCES } from '@/types/change-feed'

const LIVE_RESOURCES = [CHANGE_RESOURCES.STOCK_MOVEMENTS] as const

interface ImportsContextType {
  imports: StockMovement[]
  isLoading: boolean
  statusFilter: MovementStatus | 'ALL'
  setStatusFilter: (v: MovementStatus | 'ALL') => void
  handleUpdateDetails: (
    id: string,
    details: { productItemId: string; quantity: number; importPrice?: number; note?: string }[],
  ) => Promise<void>
  handleShip: (id: string) => Promise<void>
  handleReceive: (id: string, receivedDetails: { productItemId: string; receivedQuantity: number; manufacturerSerials?: string[] }[], note?: string) => Promise<void>
  handleCancel: (id: string) => Promise<void>
}

const ImportsContext = createContext<ImportsContextType | null>(null)

type Props = {
  children: React.ReactNode
  /** Tăng lên khi dữ liệu đổi từ bên ngoài bảng (vừa tạo đơn trong dialog chung) để tải lại. */
  refreshSignal: number
}

/** Dữ liệu tab Nhà cung cấp. */
export function ImportsProvider({ children, refreshSignal }: Props) {
  const [statusFilter, setStatusFilter] = useState<MovementStatus | 'ALL'>('ALL')
  const [reloads, setReloads] = useState(0)
  // Tải lại do realtime: không nằm trong `query` nên không bật loading, bảng giữ dữ liệu cũ tới khi có mới.
  const [liveTick, setLiveTick] = useState(0)
  // Gắn kèm query đã trả lời: khi tag khác nghĩa là có yêu cầu mới đang chạy.
  const query = `${statusFilter}|${refreshSignal}|${reloads}`
  const [loaded, setLoaded] = useState<{ query: string; rows: StockMovement[] } | null>(null)
  const isLoading = loaded?.query !== query
  const imports = loaded?.rows ?? []

  useEffect(() => {
    let stale = false
    stockMovementApi
      .getList({
        movementType: 'IMPORT',
        importSource: 'SUPPLIER',
        limit: 50,
        ...(statusFilter !== 'ALL' && { status: statusFilter }),
      })
      .then((res) => {
        if (!stale) setLoaded({ query, rows: res.data })
      })
      .catch((error) => {
        if (stale) return
        console.error(error)
        toast.error(getStockMovementErrorMessage(error, 'Không thể tải danh sách nhập hàng'))
        setLoaded({ query, rows: [] })
      })
    return () => {
      stale = true
    }
  }, [statusFilter, query, liveTick])

  const reload = () => setReloads((n) => n + 1)

  // Người khác tạo / giao / nhận / huỷ đơn nhập: tải lại nền. Dòng đang mở rộng được giữ nhờ `getRowId`.
  useLiveRefresh({
    resources: LIVE_RESOURCES,
    visibleIds: imports.map((row) => row.id),
    onChange: () => setLiveTick((n) => n + 1),
  })

  const handleUpdateDetails = async (
    id: string,
    details: { productItemId: string; quantity: number; importPrice?: number; note?: string }[],
  ) => {
    try {
      await stockMovementApi.updateDetails(id, { details })
      toast.success('Đã cập nhật danh sách hàng')
      reload()
    } catch (error) {
      await reportMovementError(error, 'Không thể cập nhật danh sách hàng', reload)
      throw error
    }
  }

  const handleShip = async (id: string) => {
    try {
      await stockMovementApi.ship(id)
      toast.success('Đã giao hàng')
      reload()
    } catch (error) {
      console.error(error)
      await reportMovementError(error, 'Không thể giao hàng, vui lòng thử lại', reload)
    }
  }

  const handleReceive = async (
    id: string,
    receivedDetails: { productItemId: string; receivedQuantity: number; manufacturerSerials?: string[] }[],
  ) => {
    try {
      await stockMovementApi.receive(id, { details: receivedDetails })
      toast.success('Đã nhận hàng')
      reload()
    } catch (error) {
      console.error(error)
      await reportMovementError(error, 'Không thể nhận hàng, vui lòng thử lại', reload)
    }
  }

  const handleCancel = async (id: string) => {
    try {
      await stockMovementApi.cancel(id)
      toast.success('Đã huỷ đơn nhập hàng')
      reload()
    } catch (error) {
      console.error(error)
      await reportMovementError(error, 'Không thể huỷ đơn, vui lòng thử lại', reload)
    }
  }

  return (
    <ImportsContext.Provider
      value={{
        imports,
        isLoading,
        statusFilter,
        setStatusFilter,
        handleUpdateDetails,
        handleShip,
        handleReceive,
        handleCancel,
      }}
    >
      {children}
    </ImportsContext.Provider>
  )
}

export function useImports() {
  const ctx = useContext(ImportsContext)
  if (!ctx) throw new Error('useImports must be used within <ImportsProvider>')
  return ctx
}
