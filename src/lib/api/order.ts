import client from '@/lib/api/client';
import type {
  CancelPosSaleOptions,
  Order,
  OrderCreatePayload,
  OrderCreateResponse,
  OrderStatus,
  OrderPaymentMethod,
  PosQrResponse,
  PosSerialLookup,
  PosSerialSuggestion,
  SellerOption,
} from '@/types/order';
import { useAuthStore } from '@/store/auth-store';
import { branchIdOf } from '@/lib/location-key';

export interface OrderQueryParams {
  page?: number;
  limit?: number;
  status?: OrderStatus;
  paymentMethod?: OrderPaymentMethod;
  customerId?: string;
  branchId?: string;
  search?: string;
  fromDate?: string;
  toDate?: string;
}

export interface OrderListResponse {
  success: boolean;
  data: Order[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface PayOfflinePayload {
  paymentMethod?: Exclude<OrderPaymentMethod, 'SEPAY'>;
  customerPay?: number;
  note?: string;
}

/** Tên hiển thị của một người bán: họ tên, chưa có tên thì số điện thoại. */
export function sellerLabel(seller: SellerOption): string {
  return [seller.profile.lastName, seller.profile.firstName].filter(Boolean).join(' ') || seller.phoneNumber;
}

export const orderApi = {
  /** Bán tại quầy (POS). `POST /orders` giờ là tạo đơn tay của hành trình đơn hàng (A-2). */
  create: async (payload: OrderCreatePayload): Promise<OrderCreateResponse> => {
    const res = await client.post<OrderCreateResponse>('/orders/pos', payload);
    return res.data;
  },
  /** Chủ shop và nhân viên của nơi bán (người bán, người phụ trách); chỉ cần `orders:create`. */
  getSellers: async (branchId: string): Promise<SellerOption[]> => {
    const res = await client.get<{ success: boolean; data: SellerOption[] }>('/orders/sellers', {
      params: { branchId },
    });
    return res.data.data;
  },
  /** Tra serial vừa quét ở quầy: mặt hàng nào, bán được ở chi nhánh này không. */
  lookupPosSerial: async (serial: string, branchId: string): Promise<PosSerialLookup> => {
    const res = await client.get<{ success: boolean; data: PosSerialLookup }>(
      `/orders/pos/serials/${encodeURIComponent(serial)}`,
      { params: { branchId } },
    );
    return res.data.data;
  },
  /** Gợi ý serial bán được ở chi nhánh (dialog serial của quầy). */
  suggestPosSerials: async (params: {
    branchId: string;
    productItemId?: string;
    q?: string;
    limit?: number;
  }): Promise<PosSerialSuggestion[]> => {
    const res = await client.get<{ success: boolean; data: PosSerialSuggestion[] }>('/orders/pos/serials', {
      params,
    });
    return res.data.data;
  },
  /** Khách bỏ QR SePay và trả tại quầy - chốt đơn theo phương thức offline. */
  payOffline: async (id: string, payload: PayOfflinePayload = {}): Promise<Order> => {
    const res = await client.post<{ success: boolean; data: Order }>(
      `/orders/${id}/pay-offline`,
      { paymentMethod: 'CASH', ...payload },
    );
    return res.data.data;
  },
  /** Huỷ đơn quầy đang chờ QR SePay. */
  cancelPosSale: async (id: string, options: CancelPosSaleOptions = {}): Promise<Order> => {
    const res = await client.post<{ success: boolean; data: Order }>(`/orders/pos/${id}/cancel`, options);
    return res.data.data;
  },
  /** Tạo mã QR cho số còn phải thu của đơn quầy (sau khi khách chuyển thiếu, hoặc mã cũ hết hạn). */
  createPosQr: async (id: string): Promise<PosQrResponse> => {
    const res = await client.post<{ success: boolean; data: PosQrResponse }>(`/orders/pos/${id}/qr`);
    return res.data.data;
  },
  getById: async (id: string): Promise<Order> => {
    const res = await client.get<{ success: boolean; data: Order }>(`/orders/${id}`);
    return res.data.data;
  },
  getList: async (params?: OrderQueryParams): Promise<OrderListResponse> => {
    const branchId = branchIdOf(useAuthStore.getState().locationKey);

    const mergedParams = {
      ...(branchId ? { branchId } : {}),
      ...params,
    };

    const res = await client.get<OrderListResponse>('/orders', { params: mergedParams });
    return res.data;
  },
};
