export type CustomerGender = 'MALE' | 'FEMALE' | 'OTHER'
import type { OrderStatus } from './order-flow'
import type { OrderPaymentMethod } from './order'

export type CustomerOrderStatus = OrderStatus
export type CustomerOrderPaymentMethod = OrderPaymentMethod

export interface CustomerOrderItem {
  productName: string
  quantity: number
  unitPrice: number
}

export interface CustomerOrder {
  id: string
  /** Mã đơn hiển thị (DH...), như cột "Mã đơn" ở màn Đơn hàng. */
  code: string
  branchName: string
  status: CustomerOrderStatus
  staffName: string
  paymentMethod: CustomerOrderPaymentMethod
  grandTotal: number
  items: CustomerOrderItem[]
  createdAt: string
}

export interface Customer {
  id: string
  customerCode: string
  name: string
  phone: string
  email: string
  gender: CustomerGender
  address: string
  dob: string
  createdAt: string
  orders: CustomerOrder[]
}

/** Tham số `GET /customers`. */
export interface CustomerQueryParams {
  page?: number
  limit?: number
  search?: string
  branchId?: string
}

export interface CustomerListResponse {
  data: Customer[]
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface CustomerCreatePayload {
  customerCode?: string
  name: string
  phone?: string
  email?: string | null
  gender: CustomerGender
  address?: string
  dob?: string
}

export type CustomerUpdatePayload = Partial<CustomerCreatePayload>
