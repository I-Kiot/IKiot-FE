"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { Search, AlertCircle, ShoppingBag, Camera } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  SerialCameraDialog,
  type CameraScanFeedback,
} from "@/app/(protected)/exchange/shared/serial-camera-dialog";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  useCheckoutProducts,
  type CheckoutLocation,
} from "../_hooks/use-checkout-products";
import type {
  MadeToOrderComponent,
  Product as ApiProduct,
} from "@/types/product";
import { useAuthStore } from "@/store/auth-store";
import { getCachedUser } from "@/lib/auth";

export interface Product {
  id: string;
  productCode: string;
  sku: string;
  barcode: string;
  name: string;
  categoryName: string;
  brandName: string;
  retailPrice: number;
  costPrice: number;
  vat: number;
  /** Tồn tại chi nhánh đang bán (hoặc toàn hệ thống khi chưa chọn chi nhánh). */
  stock: number;
  /** Tổng tồn ở mọi kho/chi nhánh. */
  stockAllLocations: number;
  /** Số bán được ngay (tồn trên kệ; combo = số bộ). Quầy chặn thêm giỏ theo số này. */
  availableStock: number;
  status: string;
  imageUrl?: string;
  /** Sản phẩm bật "Có thể sản xuất" (đơn tay dùng để cho phép làm riêng). */
  isManufacturable: boolean;
  /** Combo: các món làm riêng được. */
  madeToOrderComponents?: MadeToOrderComponent[];
  /** SERIAL = quét được serial lúc bán (không bắt buộc). */
  trackingMode?: "NONE" | "SERIAL";
  /** Combo: các món theo dõi serial. */
  serialComponents?: MadeToOrderComponent[];
}

interface ProductSearchProps {
  onProductSelect: (product: Product) => void;
  /** Xem `useCheckoutProducts`: undefined giữ chi nhánh của đơn bán. */
  location?: CheckoutLocation | null;
  /** Đơn tay vẫn nhận hàng dù không có trên kệ. */
  allowOutOfStock?: boolean;
  /**
   * Quầy: Enter với một mã không phải đúng mã hàng thì thử như serial trước. Trả true khi đã xử lý (thêm vào giỏ
   * hoặc đã báo lỗi), false khi không có serial đó - lúc ấy ô tìm chọn hàng như cũ.
   */
  onSerialScan?: (code: string) => Promise<boolean>;
  /** Có thì hiện nút camera cạnh ô tìm: quét QR nhãn chiếc liên tục, mỗi serial thêm một chiếc vào giỏ. */
  onCameraSerial?: (code: string) => Promise<CameraScanFeedback>;
}

const formatVND = (value: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(
    value,
  );

function normalizeSearchText(value: string): string {
  return value.normalize("NFC").toLocaleLowerCase("vi").trim();
}

/** Mức khớp với từ khoá, nhỏ hơn là sát hơn. */
function matchRank(
  p: { productName: string; productCode: string; sku: string; barcode: string },
  q: string,
): number {
  if (!q) return 0;
  const codes = [p.productCode, p.sku, p.barcode]
    .map((c) => normalizeSearchText(c || ""))
    .filter(Boolean);
  const name = normalizeSearchText(p.productName || "");
  if (codes.some((c) => c === q)) return 0;
  if (name === q) return 1;
  if (codes.some((c) => c.startsWith(q))) return 2;
  if (name.startsWith(q)) return 3;
  if (name.includes(q)) return 4;
  return 5;
}

/** Một phiên bản của kết quả `/products/search` thành dòng chọn được ở ô tìm (dùng chung với quét serial). */
export function toSearchProduct(
  product: ApiProduct,
  item: NonNullable<ApiProduct["items"]>[number],
): Product & { productName: string } {
  return {
    productName: product.name,
    id: item.id,
    productCode: item.productCode,
    sku: item.sku,
    barcode: item.barcode || "",
    name: `${product.name} (${item.sku})`,
    categoryName: product.categoryName || "",
    brandName: "",
    retailPrice: item.retailPrice,
    costPrice: item.costPrice,
    vat: item.vat || 0,
    stock: item.stock || 0,
    stockAllLocations: item.stockAllLocations ?? item.stock ?? 0,
    availableStock: item.availableStock ?? item.stock ?? 0,
    status: product.status,
    isManufacturable: product.isManufacturable ?? false,
    madeToOrderComponents: item.madeToOrderComponents,
    trackingMode: item.trackingMode,
    serialComponents: item.serialComponents,
    imageUrl: (
      item.images?.find((img) => img.isThumbnail) ||
      item.images?.[0] ||
      product.images?.find((img) => img.isThumbnail) ||
      product.images?.[0]
    )?.url,
  };
}

/** Chi nhánh phạm vi bán: chi nhánh gán cho tài khoản, nếu không thì theo switcher sidebar. */
function resolveBranchId(): string {
  const cachedUser = getCachedUser() as { branchId?: string } | null;
  if (cachedUser?.branchId) return cachedUser.branchId;
  if (typeof window !== "undefined") {
    const activeSwitcherItemId = localStorage.getItem("activeSwitcherItemId");
    const activeSwitcherItemType = localStorage.getItem(
      "activeSwitcherItemType",
    );
    if (
      activeSwitcherItemId &&
      activeSwitcherItemType === "branch" &&
      activeSwitcherItemId !== "all-branches"
    ) {
      return activeSwitcherItemId;
    }
  }
  return "";
}

export function ProductSearch({
  onProductSelect,
  location,
  allowOutOfStock = false,
  onSerialScan,
  onCameraSerial,
}: ProductSearchProps) {
  const [query, setQuery] = useState("");
  // Các lần quét serial chạy lần lượt: quét liên tiếp không lần nào bị bỏ hay rơi vào "chọn kết quả đầu".
  const scanQueue = useRef<Promise<void>>(Promise.resolve());
  const [isOpen, setIsOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  // Số chiếc đã thêm trong lần mở camera này, hiện ở đầu dialog.
  const [cameraAdded, setCameraAdded] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const { products, loading } = useCheckoutProducts(query, location);
  const locationKey = useAuthStore((state) => state.locationKey);
  // `stock` là tồn của một chi nhánh hay của toàn shop; quyết định cách ghi nhãn tồn trên badge.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const hasBranchScope = useMemo(
    () =>
      location !== undefined ? Boolean(location) : Boolean(resolveBranchId()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locationKey, location?.id],
  );

  const results = useMemo(() => {
    const flattened = products.flatMap((product) =>
      (product.items || []).map((item) => toSearchProduct(product, item)),
    );
    // Sắp lại: khớp sát trước, hàng bán được lên trên.
    const q = normalizeSearchText(query);
    return flattened
      .map((p) => ({
        p,
        rank: matchRank(p, q),
        sellable: p.status === "ACTIVE" && p.availableStock > 0,
      }))
      .sort(
        (a, b) => a.rank - b.rank || Number(b.sellable) - Number(a.sellable),
      )
      .map(({ p }) => p);
  }, [products, query]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (query.trim()) {
      setIsOpen(true);
      setSelectedIndex(-1);
    } else {
      setIsOpen(false);
    }
  }, [query]);

  // Quét mã vạch: nếu khớp đúng barcode/mã thì thêm ngay, không cần chọn.
  useEffect(() => {
    if (!query.trim()) return;

    const lowerQuery = query.toLowerCase().trim();
    const exactMatch = results.find(
      (p) =>
        p.barcode === lowerQuery ||
        p.productCode.toLowerCase() === lowerQuery ||
        p.sku.toLowerCase() === lowerQuery,
    );

    if (
      exactMatch &&
      exactMatch.status === "ACTIVE" &&
      (allowOutOfStock || exactMatch.availableStock > 0)
    ) {
      onProductSelect(exactMatch);
      setQuery("");
      setIsOpen(false);
    }
  }, [results, query, onProductSelect]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        inputRef.current &&
        !inputRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (isOpen && selectedIndex >= 0 && selectedIndex < results.length) {
        handleSelect(results[selectedIndex]);
        return;
      }
      // Máy quét gõ cả mã rồi Enter: mã hàng đúng đã được thêm ở effect trên, còn lại thử như serial.
      const code = query.trim();
      if (code && onSerialScan) {
        // Xoá ô ngay để lần quét sau gõ vào ô trống; kết quả tìm lúc này giữ lại để chọn nếu không phải serial.
        const fallback = results;
        setQuery("");
        setIsOpen(false);
        scanQueue.current = scanQueue.current.then(() =>
          scanSerial(code, fallback),
        );
        return;
      }
      if (results.length > 0) handleSelect(results[0]);
      return;
    }
    if (!isOpen) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < results.length - 1 ? prev + 1 : prev));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : 0));
    } else if (e.key === "Escape") {
      setIsOpen(false);
    }
  };

  const scanSerial = async (code: string, fallback: typeof results) => {
    try {
      if (await onSerialScan!(code)) return;
      if (fallback.length > 0) handleSelect(fallback[0]);
      else toast.warning(`Không tìm thấy hàng hay serial "${code}"`);
    } catch {
      toast.error(`Không kiểm tra được "${code}"`);
    }
  };

  const handleSelect = (product: Product) => {
    if (product.status !== "ACTIVE") {
      return;
    }
    // Chỉ thêm hàng có trên kệ vào giỏ.
    if (!allowOutOfStock && product.availableStock <= 0) {
      toast.warning(`${product.name} đã hết hàng`);
      return;
    }
    onProductSelect(product);
    setQuery("");
    setIsOpen(false);
  };

  const openCamera = () => {
    setCameraAdded(0);
    setCameraOpen(true);
  };

  const detectFromCamera = async (
    code: string,
  ): Promise<CameraScanFeedback> => {
    const result = await onCameraSerial!(code);
    if (result.ok) setCameraAdded((n) => n + 1);
    return result;
  };

  return (
    <div className="space-y-3 w-full">
      <div className="flex w-full gap-2">
        <div className="relative w-full min-w-0 flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={inputRef}
            type="text"
            placeholder={
              onSerialScan
                ? "Tìm sản phẩm [F2] (Nhập mã, tên, quét mã vạch hoặc serial)..."
                : "Tìm sản phẩm [F2] (Nhập mã, tên hoặc quét mã vạch)..."
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            className="pl-9 h-12 w-full text-lg font-bold border-primary/20 focus-visible:ring-primary shadow-xs"
          />

          {isOpen && query.trim() !== "" && (
            <div
              ref={dropdownRef}
              className="absolute top-full left-0 right-0 mt-1 z-50 bg-popover text-popover-foreground border rounded-lg shadow-lg max-h-[320px] overflow-y-auto w-full divide-y scrollbar-thin"
            >
              {loading ? (
                <div className="p-4 text-center text-muted-foreground flex items-center justify-center gap-2">
                  <span className="animate-spin size-4 border-2 border-primary border-t-transparent rounded-full" />
                  <span>Đang tìm kiếm sản phẩm...</span>
                </div>
              ) : results.length > 0 ? (
                results.map((product, index) => {
                  const isSelected = index === selectedIndex;
                  const isOutOfStock = product.availableStock <= 0;
                  const isInactive = product.status !== "ACTIVE";

                  return (
                    <div
                      key={product.id}
                      onClick={() => handleSelect(product)}
                      className={cn(
                        "flex items-center gap-3 p-2.5 cursor-pointer text-base transition-colors duration-150",
                        isSelected && "bg-primary/10 dark:bg-primary/20",
                        ((isOutOfStock && !allowOutOfStock) || isInactive) &&
                          "opacity-60 cursor-not-allowed",
                        product.status === "ACTIVE" &&
                          (allowOutOfStock || !isOutOfStock) &&
                          !isOutOfStock &&
                          "hover:bg-muted/60",
                      )}
                    >
                      <div className="size-10 rounded border overflow-hidden bg-muted flex items-center justify-center shrink-0">
                        {product.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={product.imageUrl}
                            alt={product.name}
                            className="object-cover size-full"
                          />
                        ) : (
                          <ShoppingBag className="size-5 text-muted-foreground" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-foreground text-base truncate">
                          {product.name}
                        </div>
                        <div className="flex gap-2 text-sm text-muted-foreground font-mono mt-0.5">
                          <span>{product.sku}</span>
                          <span>•</span>
                          <span>Mã vạch: {product.barcode || "-"}</span>
                        </div>
                      </div>

                      <div className="text-right shrink-0 space-y-1">
                        <div className="font-bold text-foreground text-lg">
                          {formatVND(product.retailPrice)}
                        </div>
                        <div>
                          {isInactive ? (
                            <span className="text-sm px-2 py-0.5 bg-red-100 text-red-700 rounded font-medium">
                              Ngừng bán
                            </span>
                          ) : isOutOfStock ? (
                            <span className="text-sm px-2 py-0.5 bg-red-100 text-red-700 rounded font-medium">
                              Hết hàng
                              {hasBranchScope &&
                                product.stockAllLocations > 0 && (
                                  <span className="ml-1 text-xs font-normal">
                                    (tổng: {product.stockAllLocations})
                                  </span>
                                )}
                            </span>
                          ) : (
                            <span className="text-sm px-2 py-0.5 bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 rounded font-medium">
                              {hasBranchScope
                                ? `Tồn CN: ${product.availableStock} / Tổng: ${product.stockAllLocations}`
                                : `Tồn: ${product.stockAllLocations}`}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="p-4 text-center text-base text-muted-foreground flex flex-col items-center justify-center gap-1.5">
                  <AlertCircle className="size-5 text-yellow-500" />
                  <span>
                    Không tìm thấy sản phẩm nào khớp với từ khóa "{query}"
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
        {onCameraSerial && (
          <Button
            type="button"
            variant="outline"
            className="h-12 shrink-0 gap-2"
            onClick={openCamera}
            aria-label="Quét serial bằng camera"
            title="Quét QR nhãn chiếc bằng camera"
          >
            <Camera className="size-5" />
            <span className="hidden sm:inline">Quét serial</span>
          </Button>
        )}
      </div>
      {onCameraSerial && (
        <SerialCameraDialog
          open={cameraOpen}
          onOpenChange={setCameraOpen}
          title="Thêm vào giỏ theo serial"
          scanned={cameraAdded}
          onDetected={detectFromCamera}
        />
      )}
    </div>
  );
}
