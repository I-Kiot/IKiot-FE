"use client";

import { Trash2, Plus, Minus, ShoppingCart, ScanLine } from "lucide-react";
import { hasSerialSlots, serialProgress, type CartSerialLine } from "./cart-serial-dialog";
import { MoneyInput } from "@/app/(protected)/exchange/shared/form-fields";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";

interface CartItem extends CartSerialLine {
  productItemId: string;
  productCode: string;
  sku: string;
  barcode: string;
  name: string;
  quantity: number;
  /** Đơn giá bán, thu ngân sửa được (giá thoả thuận). */
  unitPrice: number;
  /** Giá niêm yết lúc thêm vào giỏ. */
  retailPrice: number;
  discountAmount: number;
  imageUrl?: string;
  stock: number;
  stockAllLocations: number;
  /** Số bán được ngay (tồn trên kệ; combo = số bộ): trần của số lượng trong giỏ. */
  availableStock: number;
}

/**
 * Đơn giá và giảm tay thực sự tính tiền của một dòng. Đang áp khuyến mãi thì dòng tính ở giá niêm yết, không giảm
 * tay: BE từ chối giá thoả thuận đi kèm khuyến mãi và tự phân bổ khuyến mãi lên dòng (giống form tạo đơn).
 */
export function pricedLine<T extends Pick<CartItem, "unitPrice" | "retailPrice" | "discountAmount">>(
  item: T,
  promoted: boolean,
): T {
  return promoted ? { ...item, unitPrice: item.retailPrice, discountAmount: 0 } : item;
}

interface CartItemsProps {
  items: CartItem[];
  /** Đang áp khuyến mãi: khoá đơn giá và giảm tay, dòng tính theo giá niêm yết. */
  priceLocked?: boolean;
  onQuantityChange: (productItemId: string, quantity: number) => void;
  onUnitPriceChange: (productItemId: string, price: number) => void;
  onDiscountChange: (productItemId: string, discount: number) => void;
  onItemRemove: (productItemId: string) => void;
  /** Mở dialog quét serial (không bắt buộc) của dòng. */
  onSerialOpen: (productItemId: string) => void;
}

const formatVND = (value: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(
    value,
  );

export function CartItems({
  items,
  onQuantityChange,
  onUnitPriceChange,
  onDiscountChange,
  onItemRemove,
  onSerialOpen,
  priceLocked = false,
}: CartItemsProps) {
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4 rounded-xl border border-dashed bg-card/40 shadow-xs text-center space-y-4 select-none">
        <div className="size-16 rounded-full bg-primary/10 flex items-center justify-center text-primary animate-pulse">
          <ShoppingCart className="size-8" />
        </div>
        <div className="space-y-1 max-w-sm">
          <h3 className="text-lg font-bold text-foreground">
            Giỏ Hàng Đang Trống
          </h3>
          <p className="text-base text-muted-foreground leading-normal">
            Vui lòng nhập tên, mã sản phẩm hoặc quét mã vạch ở ô tìm kiếm phía
            trên để thêm sản phẩm vào đơn hàng.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border bg-card shadow-xs overflow-hidden">
      <Table>
        <TableHeader className="bg-muted/50">
          <TableRow>
            <TableHead className="w-12 text-center font-bold text-base">
              STT
            </TableHead>
            <TableHead className="font-bold text-base">Sản phẩm</TableHead>
            <TableHead className="w-32 text-center font-bold text-base">
              Số lượng
            </TableHead>
            <TableHead className="w-32 text-right font-bold text-base">
              Đơn giá
            </TableHead>
            <TableHead className="w-28 text-right font-bold text-base">
              Giảm giá
            </TableHead>
            <TableHead className="w-32 text-right font-bold text-base">
              Thành tiền
            </TableHead>
            <TableHead className="w-12 text-center"></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((raw, index) => {
            const item = pricedLine(raw, priceLocked);
            const negotiated = raw.unitPrice !== raw.retailPrice;
            // Giảm giá vượt đơn giá không bị cắt nữa: hiện 0 đ kèm cảnh báo, thanh toán sẽ bị chặn.
            const isOverDiscounted = item.discountAmount > item.unitPrice;
            const rowTotal = Math.max(
              0,
              item.quantity * (item.unitPrice - item.discountAmount),
            );
            // Tồn được đọc lại khi đổi nơi bán, nên số lượng đã chọn có thể vượt số còn ở nơi bán mới.
            const isShort = item.quantity > item.availableStock;

            return (
              <TableRow
                key={item.productItemId}
                className="group hover:bg-muted/30 transition-colors duration-150"
              >
                <TableCell className="text-center font-medium font-mono text-muted-foreground text-base">
                  {index + 1}
                </TableCell>

                <TableCell>
                  <div className="flex flex-col">
                    <span className="font-bold text-lg text-foreground">
                      {item.name}
                    </span>
                    <div className="flex gap-2 text-sm text-muted-foreground font-mono mt-0.5">
                      <span>{item.productCode}</span>
                      <span>|</span>
                      <span>SKU: {item.sku}</span>
                      <span>|</span>
                      <span>
                        Tồn CN: {item.availableStock ?? 0} / Tổng:{" "}
                        {item.stockAllLocations ?? 0}
                      </span>
                    </div>
                    {isShort && (
                      <span className="text-sm font-medium text-destructive mt-0.5">
                        Chỉ còn {item.availableStock} tại nơi bán
                      </span>
                    )}
                    {hasSerialSlots(item) && (() => {
                      const { scanned, total } = serialProgress(item);
                      return (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="mt-1 h-7 w-fit gap-1 px-2 text-xs"
                          onClick={() => onSerialOpen(item.productItemId)}
                          title="Quét serial (không bắt buộc) - chiếc chưa quét hệ thống tự gán"
                        >
                          <ScanLine className="size-3.5" />
                          Serial {scanned}/{total}
                          {scanned < total && (
                            <span className="text-muted-foreground">· còn lại tự gán</span>
                          )}
                        </Button>
                      );
                    })()}
                  </div>
                </TableCell>

                <TableCell>
                  <div className="flex items-center justify-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="size-9 shrink-0 cursor-pointer"
                      onClick={() =>
                        onQuantityChange(item.productItemId, item.quantity - 1)
                      }
                      disabled={item.quantity <= 1}
                    >
                      <Minus className="size-4" />
                    </Button>
                    <Input
                      type="number"
                      value={item.quantity}
                      onChange={(e) => {
                        const val = parseInt(e.target.value);
                        onQuantityChange(
                          item.productItemId,
                          isNaN(val) || val < 1 ? 1 : val,
                        );
                      }}
                      className="w-14 h-9 px-1 text-center font-bold text-base tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="size-9 shrink-0 cursor-pointer"
                      onClick={() =>
                        onQuantityChange(item.productItemId, item.quantity + 1)
                      }
                      disabled={item.quantity >= item.availableStock}
                    >
                      <Plus className="size-4" />
                    </Button>
                  </div>
                </TableCell>

                <TableCell>
                  <div className="flex justify-end">
                    <MoneyInput
                      value={item.unitPrice}
                      onChange={(val) => onUnitPriceChange(item.productItemId, val)}
                      disabled={priceLocked}
                      aria-label={`Đơn giá ${item.name}`}
                      className="w-28 h-9 text-right text-base font-bold tabular-nums px-1.5 focus-visible:ring-primary"
                    />
                  </div>
                  {negotiated && (
                    <div className="mt-0.5 text-right text-xs text-muted-foreground">
                      {priceLocked
                        ? "Đang áp khuyến mãi: tính giá niêm yết"
                        : `Niêm yết ${formatVND(raw.retailPrice)}`}
                    </div>
                  )}
                </TableCell>

                <TableCell>
                  <div className="flex flex-col items-end gap-0.5">
                    {/* Không giới hạn bằng `max`: cắt im lặng làm thu ngân không biết số mình gõ đã bị đổi. */}
                    <MoneyInput
                      value={item.discountAmount}
                      onChange={(val) => onDiscountChange(item.productItemId, val)}
                      disabled={priceLocked}
                      aria-label={`Giảm giá ${item.name}`}
                      className={cn(
                        "w-24 h-9 text-right text-base font-bold text-red-500 tabular-nums px-1.5 focus-visible:ring-primary",
                        isOverDiscounted && "border-destructive",
                      )}
                    />
                    {isOverDiscounted && (
                      <span className="text-xs font-medium text-destructive">
                        Giảm giá vượt thành tiền
                      </span>
                    )}
                  </div>
                </TableCell>

                <TableCell className="text-right font-bold text-lg tabular-nums text-foreground">
                  {formatVND(rowTotal)}
                </TableCell>

                <TableCell>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => onItemRemove(item.productItemId)}
                    className="size-9 hover:bg-red-50 text-muted-foreground hover:text-red-500 rounded-full opacity-60 group-hover:opacity-100 transition-all cursor-pointer"
                  >
                    <Trash2 className="size-4.5" />
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
