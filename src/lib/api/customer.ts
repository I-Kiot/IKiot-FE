import client from '@/lib/api/client'
import type {
  Customer,
  CustomerQueryParams,
  CustomerListResponse,
  CustomerCreatePayload,
  CustomerUpdatePayload,
  CollectDebtPayload,
  CollectDebtResult,
  CustomerDebtEntriesResponse,
  CustomerDebtOrder,
} from '@/types/customer'

function mapCustomer(cust: any): Customer {
  const id = cust.id || cust.id;
  return {
    id,
    customerCode: cust.customerCode || `KH-${id ? id.slice(-6).toUpperCase() : Math.floor(1000 + Math.random() * 9000)}`,
    name: cust.name,
    phone: cust.phone || '',
    email: cust.email || '',
    gender: cust.gender || 'OTHER',
    address: cust.address || '',
    dob: cust.dob || '',
    createdAt: cust.createdAt || '',
    outstandingDebt: Number(cust.outstandingDebt) || 0,
    creditLimit: Number(cust.creditLimit) || 0,
    // BE trả chi nhánh dạng `branch: { id, name }`; bảng lịch sử đọc `branchName`.
    orders: (cust.orders || []).map((order: any) => ({
      ...order,
      code: order.code ?? '',
      branchName: order.branchName ?? order.branch?.name ?? '',
    })),
  };
}

export const customerApi = {
  getList: async (params?: CustomerQueryParams): Promise<CustomerListResponse> => {
    const res = await client.get<{
      success: boolean
      data: any[]
      pagination: {
        total: number
        page: number
        limit: number
        totalPages: number
      }
    }>('/customers', { params })

    return {
      data: (res.data.data || []).map(mapCustomer),
      total: res.data.pagination?.total || 0,
      page: res.data.pagination?.page || 1,
      limit: res.data.pagination?.limit || 20,
      totalPages: res.data.pagination?.totalPages || 1,
    }
  },
  getById: async (id: string): Promise<Customer> => {
    const res = await client.get<{ success: boolean; data: any }>(`/customers/${id}`)
    return mapCustomer(res.data.data)
  },
  create: async (payload: CustomerCreatePayload): Promise<Customer> => {
    const res = await client.post<{ success: boolean; data: any }>('/customers', payload)
    return mapCustomer(res.data.data)
  },
  update: async (id: string, payload: CustomerUpdatePayload): Promise<Customer> => {
    const res = await client.patch<{ success: boolean; data: any }>(`/customers/${id}`, payload)
    return mapCustomer(res.data.data)
  },
  remove: async (id: string): Promise<void> => {
    await client.delete(`/customers/${id}`)
  },
  removeMany: async (ids: string[]): Promise<void> => {
    await client.delete('/customers', { data: { ids } })
  },
  // Thu nợ khách (customers:collect_debt); phân bổ theo đơn cũ trước hoặc theo orderId.
  collectDebt: async (id: string, payload: CollectDebtPayload): Promise<CollectDebtResult> => {
    const res = await client.post<{ data: CollectDebtResult }>(`/customers/${id}/debt-payments`, payload)
    const body = res.data.data
    return {
      customer: { ...body.customer, outstandingDebt: Number(body.customer.outstandingDebt) },
      allocations: body.allocations.map((a) => ({ ...a, amount: Number(a.amount) })),
    }
  },
  // Sổ công nợ một khách, mới nhất trước.
  getDebtEntries: async (
    id: string,
    params?: { page?: number; limit?: number; entryType?: string },
  ): Promise<CustomerDebtEntriesResponse> => {
    const res = await client.get<CustomerDebtEntriesResponse>(`/customers/${id}/debt-entries`, { params })
    const body = res.data
    return {
      ...body,
      data: body.data.map((e) => ({ ...e, amount: Number(e.amount), balanceAfter: Number(e.balanceAfter) })),
      customer: {
        ...body.customer,
        outstandingDebt: Number(body.customer.outstandingDebt),
        creditLimit: Number(body.customer.creditLimit),
      },
    }
  },
  // Các đơn còn nợ của khách, đơn giao sớm nhất trước.
  getDebtOrders: async (id: string): Promise<CustomerDebtOrder[]> => {
    const res = await client.get<{ data: CustomerDebtOrder[] }>(`/customers/${id}/debt-orders`)
    return (res.data.data ?? []).map((o) => ({
      ...o,
      debtAmount: Number(o.debtAmount),
      debtPaid: Number(o.debtPaid),
      debtReturned: Number(o.debtReturned),
      debtOutstanding: Number(o.debtOutstanding),
    }))
  },
}
