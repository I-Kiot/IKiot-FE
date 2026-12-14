export type OrderStatus = 'PENDING' | 'COMPLETED' | 'CANCELLED' | 'RETURNED';
export type OrderPaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'MOMO' | 'VNPAY' | 'SEPAY';

/** Một dòng đơn quầy, giá do server lấy. */
export interface OrderItemPayload {
  productItemId: string;
  quantity: number;
  /** Giá thoả thuận, bỏ trống là giá bán lẻ; BE từ chối khi đi kèm khuyến mãi. */
  unitPrice?: number;
  /** Chiết khấu nhập tay cho dòng; bỏ qua khi đơn có `appliedPromotions`. */
  discountAmount?: number;
  /** SKU theo dõi từng chiếc: serial quét (không bắt buộc), chiếc chưa quét BE tự gán. */
  serials?: string[];
  /** Dòng combo: serial quét cho từng thành phần theo dõi từng chiếc (không bắt buộc). */
  componentSerials?: { productItemId: string; serials: string[] }[];
}

/** Người chọn được làm nhân viên bán hàng (`GET /orders/sellers`), chỉ tên. */
export interface SellerOption {
  id: string;
  systemRole: string;
  phoneNumber: string;
  profile: { firstName: string | null; lastName: string | null };
}

/** Serial vừa quét ở quầy (`GET /orders/pos/serials/:serial`). */
export interface PosSerialLookup {
  serialCode: string;
  productItemId: string;
  available: boolean;
  problem: "NOT_IN_STOCK" | "OTHER_BRANCH" | "DAMAGED" | "MADE_FOR_ORDER" | null;
}

/** Gợi ý serial bán được ở quầy (`GET /orders/pos/serials`). */
export interface PosSerialSuggestion {
  serialCode: string;
  productItemId: string;
  storageNodeCode: string | null;
}

/** Body tạo đơn quầy. */
export type OrderCreatePayload = {
  customerId?: string;
  /** Nhân viên bán hàng (tính doanh số), bỏ trống là người thu ngân. */
  sellerId?: string;
  branchId: string;
  paymentMethod: OrderPaymentMethod;
  items: OrderItemPayload[];
  customerPay?: number;
  note?: string;
} & (
  | { discountType: "ORDER"; discountValue: number; appliedPromotions?: never }
  | { appliedPromotions: { promotionId: string }[]; discountType?: never; discountValue?: never }
  | { discountType?: never; discountValue?: never; appliedPromotions?: never }
);

export interface OrderItem {
  productItemId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  id: string;
}

export type PaymentKind = 'DEPOSIT' | 'BALANCE' | 'FULL' | 'REFUND' | 'CHANGE';
export type PaymentRecordStatus = 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED' | 'EXPIRED';

/** Một khoản tiền của đơn (sổ Payment). Quầy trả mảng này trong `order.payments[]`. */
export interface OrderPayment {
  id: string;
  kind: PaymentKind;
  status: PaymentRecordStatus;
  method: string;
  /** Tiền thực nhận (khoản QR chuyển thiếu thì nhỏ hơn `requestedAmount`). */
  amount: number;
  /** Số tiền mã QR đã yêu cầu; null với khoản không qua QR. */
  requestedAmount: number | null;
  paymentReference?: string | null;
  cancelledAt?: string | null;
  cancelledBy?: string | null;
  remittanceNote?: string | null;
  createdAt?: string;
}

/** Số đã thu / còn phải thu của đơn quầy. */
export function posPaymentTotals(order: { grandTotal: number; payments?: OrderPayment[] }): {
  paid: number;
  due: number;
} {
  let paid = 0;
  for (const p of order.payments ?? []) {
    if (p.status !== 'PAID') continue;
    if (p.kind === 'REFUND' || p.kind === 'CHANGE') paid -= p.amount;
    else paid += p.amount;
  }
  paid = Math.max(0, paid);
  return { paid, due: Math.max(0, order.grandTotal - paid) };
}

export interface Order {
  id: string;
  tenantId: string;
  branchId: string;
  customerId: string;
  status: OrderStatus;
  userId: string;
  paymentMethod: OrderPaymentMethod;
  paymentReference?: string;
  sepayTransactionId?: number;
  grandTotal: number;
  customerPay?: number;
  change?: number;
  note?: string;
  items: OrderItem[];
  /** Các khoản tiền của đơn; chỉ có ở phản hồi của quầy (POS). */
  payments?: OrderPayment[];
  discountType?: "ORDER" | "PROMOTION" | null;
  discountValue?: number;
  appliedPromotions?: {
    promotionId: string;
    promoName: string;
    discountAmount: number;
    id?: string;
  }[] | null;
  /** Lúc đơn hoàn thành (null khi chưa hoàn thành). */
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderCreateResponse {
  success: boolean;
  message: string;
  data: {
    order: Order;
    /** Null khi không thu QR, hoặc mã đã hết hạn. Không bao giờ vẽ <img> khi null. */
    qrUrl?: string | null;
    /** Hạn mã QR do server tính (nguồn sự thật cho đồng hồ đếm ngược). */
    qrExpiresAt?: string | null;
  };
}

/** `POST /orders/pos/:id/qr`: mã QR cho số còn phải thu của đơn quầy. */
export interface PosQrResponse {
  order: Order;
  qrUrl: string | null;
  qrExpiresAt: string | null;
  /** Số tiền mã yêu cầu = số còn phải thu. */
  amount: number;
}

/** Payload của socket `order:paid` (room tenant). `partial` = khách chuyển thiếu, đơn chưa hoàn thành. */
export interface OrderPaidEvent {
  orderId?: string;
  status?: string;
  paidAmount?: number;
  paymentMethod?: string;
  partial?: boolean;
  due?: number;
  paymentStatus?: string;
}

/** Hoàn tiền khi huỷ đơn quầy đã giữ tiền. */
export interface CancelPosSaleOptions {
  reason?: string;
  /** 0 = shop giữ hết. Bắt buộc khi đơn đang giữ tiền. */
  refundAmount?: number;
  refundMethod?: 'CASH' | 'BANK_TRANSFER';
}
