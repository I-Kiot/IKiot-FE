import type { HistoryPage, HistoryPerson } from './history'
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
  /** Dư nợ hiện tại của khách (BE công nợ); thiếu khi BE chưa trả. */
  outstandingDebt?: number
  /** Hạn mức nợ; 0 hoặc thiếu là không đặt hạn mức. */
  creditLimit?: number
}

/** Tham số `GET /customers`. */
export interface CustomerQueryParams {
  page?: number
  limit?: number
  search?: string
  branchId?: string
  /** true = chỉ khách còn nợ. */
  hasDebt?: boolean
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


export type CustomerDebtEntryType = 'OPENING' | 'CHARGE' | 'PAYMENT' | 'RETURN' | 'ADJUST'

export type CustomerDebtPaymentMethod = 'CASH' | 'BANK_TRANSFER'

/** Body của `POST /customers/:id/debt-payments`. */
export interface CollectDebtPayload {
  amount: number
  method: CustomerDebtPaymentMethod
  orderId?: string
  locationId?: string
  note?: string
}

export interface CollectDebtAllocation {
  orderId: string
  code: string
  amount: number
  paymentId: string
}

export interface CollectDebtResult {
  customer: { id: string; outstandingDebt: number }
  allocations: CollectDebtAllocation[]
}

/** Một dòng sổ công nợ khách; `amount` có dấu (+ ghi nợ, - giảm nợ). */
export interface CustomerDebtEntry {
  entryType: CustomerDebtEntryType
  amount: number
  balanceAfter: number
  orderId: string | null
  referenceCode: string | null
  note: string | null
  createdAt: string
  createdBy: HistoryPerson | null
}

export interface CustomerDebtEntriesResponse extends HistoryPage<CustomerDebtEntry> {
  customer: { id: string; name: string; outstandingDebt: number; creditLimit: number }
}

/** Một đơn còn nợ của khách. */
export interface CustomerDebtOrder {
  orderId: string
  code: string
  deliveredAt: string | null
  debtDueDate: string | null
  debtAmount: number
  debtPaid: number
  debtReturned: number
  debtOutstanding: number
  ageDays: number
}
