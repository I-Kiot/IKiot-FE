"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PermissionButton } from "@/components/permission-button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useProducts } from "../../_context/products-provider";
import {
  formatVND,
  safeImageSrc,
  STATUS_MAP,
} from "../../_constants/product.constants";
import type {
  Product,
  ProductDetailResponse,
  ProductItem,
} from "@/types/product";
import { productApi } from "@/lib/api/product";
import { inventoryApi } from "@/lib/api/inventory";
import Image from "next/image";
import { ProductsEmpty } from "../products-empty";
import { ComboStockList } from "../combo-stock-list";
import { ProductsItemMutateDialog } from "../dialogs/products-item-mutate-dialog";
import { ImageGalleryDialog } from "../image-gallery-dialog";
import { ProductsItemDetailSheet } from "../dialogs/products-item-detail-sheet";
import { CopyableText } from "../copyable-text";
import { StockLocationsPopover } from "./stock-locations-popover";
import { anchorElement } from "./list-snapshot";
import { getCachedUser } from "@/lib/auth";
import { useAuthStore } from "@/store/auth-store";
import {
  canUpdateProduct,
  canDeleteProduct,
  canCreateProduct,
} from "@/components/sidebar/constants/role-permissions";

type ProductsExpandedPanelProps = {
  product: Product;
  isExpanded: boolean;
  isLastRow?: boolean;
  /** Từ khoá tìm kiếm (chữ thường): phiên bản có SKU / mã hàng chứa nó được viền nổi bật. */
  highlightTerm?: string;
  /** Dòng đầu tiên tự mở khi tìm: cuộn tới phiên bản khớp đầu tiên. */
  scrollToMatch?: boolean;
  /** Quay lại từ trang chi tiết: đưa phiên bản này về đúng vị trí lúc bấm. */
  restoreTo?: { itemId: string; offsetTop: number };
  /** Bấm một link vào trang chi tiết phiên bản: bảng lưu vị trí để quay lại. */
  onOpenDetail?: (itemId: string, element: HTMLElement) => void;
};

export function ProductsExpandedPanel({
  product,
  isExpanded,
  isLastRow,
  highlightTerm = "",
  scrollToMatch = false,
  restoreTo,
  onOpenDetail,
}: ProductsExpandedPanelProps) {
  const { setOpen, setCurrentRow, screen, detailVersionOf, reloadProducts } =
    useProducts();
  // Tăng sau mỗi lần sửa hàng hoá thành công (xem handleEditWrapper trong provider).
  const detailVersion = detailVersionOf(product.id);
  const locationKey = useAuthStore((s) => s.locationKey);
  const role = getCachedUser()?.role;
  const canEdit = canUpdateProduct(role);
  const canDelete = canDeleteProduct(role);
  const canAdd = canCreateProduct(role);
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<ProductDetailResponse | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  // Nút mắt: xem nhanh trong khung trượt (sửa / xoá / hàng hỏng ngay tại đó). Nút "Chi tiết" mở trang riêng.
  const [viewingItem, setViewingItem] = useState<ProductItem | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ProductItem | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  // Phiên bản đang xem ảnh trong lightbox; null = đóng.
  const [galleryItem, setGalleryItem] = useState<ProductItem | null>(null);
  // Lần nạp chi tiết gần nhất.
  const fetchedRef = useRef<{
    productId: string;
    locationKey: string | null;
    version: number;
  } | null>(null);

  useEffect(() => {
    if (!isExpanded) return;

    const previous = fetchedRef.current;
    const isSameProduct =
      previous !== null && previous.productId === product.id;
    const isSameLocation =
      isSameProduct && previous.locationKey === locationKey;
    if (isSameLocation && previous.version === detailVersion) return;

    const isLocationChange =
      previous !== null && previous.locationKey !== locationKey;
    // Nạp lại ngầm khi chỉ đổi phiên bản.
    const isRefreshOnly = isSameLocation;
    fetchedRef.current = {
      productId: product.id,
      locationKey,
      version: detailVersion,
    };

    let cancelled = false;
    let finished = false;
    const fetchDetail = async () => {
      // Đổi nơi xem: số tồn trong khung trượt không còn đúng, đóng lại.
      if (isLocationChange) {
        setViewOpen(false);
        setViewingItem(null);
        setEditOpen(false);
        setEditingItem(null);
      }
      if (!isRefreshOnly) setLoading(true);
      try {
        const res = await productApi.getById(product.id);
        if (!cancelled) setDetail({ ...res, items: res.items ?? [] });
      } catch {
        if (!cancelled) toast.error("Không tải được chi tiết hàng hoá");
      } finally {
        finished = true;
        if (!cancelled && !isRefreshOnly) setLoading(false);
      }
    };

    fetchDetail();
    return () => {
      cancelled = true;
      // Bị huỷ giữa chừng (Strict Mode chạy effect hai lần lúc mount, hoặc deps đổi khi đang nạp):
      // trả lại mốc cũ để lần chạy sau nạp lại thay vì tưởng đã nạp xong và kẹt ở skeleton.
      if (!finished) {
        fetchedRef.current = previous;
        if (!isRefreshOnly) setLoading(false);
      }
    };
  }, [isExpanded, product.id, locationKey, detailVersion]);

  // Tên phiên bản chỉ tính khi tên hàng hoá không khớp (phiên bản thường mang tên hàng hoá).
  const nameCounts = !product.name.toLowerCase().includes(highlightTerm);
  const isMatch = (item: ProductItem) =>
    highlightTerm !== "" &&
    ([item.sku, item.productCode].some((code) =>
      code?.toLowerCase().includes(highlightTerm),
    ) ||
      (nameCounts && item.productName.toLowerCase().includes(highlightTerm)));
  const firstMatchId = detail?.items.find(isMatch)?.id;
  const firstMatchRef = useRef<HTMLDivElement | null>(null);
  // Mỗi từ khoá chỉ cuộn một lần: nạp lại chi tiết (sửa, tồn đổi ở tab khác) không kéo trang về đây nữa.
  const scrolledTermRef = useRef<string | null>(null);

  useEffect(() => {
    if (!highlightTerm) {
      scrolledTermRef.current = null;
      return;
    }
    if (!scrollToMatch || !firstMatchId) return;
    if (scrolledTermRef.current === highlightTerm) return;
    // Chờ hiệu ứng mở dòng (300ms) xong, vị trí phiên bản mới đúng.
    const timer = setTimeout(() => {
      scrolledTermRef.current = highlightTerm;
      firstMatchRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 320);
    return () => clearTimeout(timer);
  }, [highlightTerm, scrollToMatch, firstMatchId]);

  const restoreRef = useRef<HTMLDivElement | null>(null);
  const restoredRef = useRef(false);
  const restoreItemId = restoreTo?.itemId;
  const restoreOffset = restoreTo?.offsetTop;
  const restoreReady = detail?.items.some((i) => i.id === restoreItemId) ?? false;

  useEffect(() => {
    if (restoredRef.current || !restoreReady || restoreOffset === undefined) return;
    let stop: (() => void) | undefined;
    // Chờ hiệu ứng mở dòng (300ms) xong rồi mới đặt vị trí.
    const timer = setTimeout(() => {
      if (!restoreRef.current) return;
      restoredRef.current = true;
      stop = anchorElement(restoreRef.current, restoreOffset);
    }, 320);
    return () => {
      clearTimeout(timer);
      stop?.();
    };
  }, [restoreReady, restoreOffset]);

  const detailHref = (item: ProductItem) =>
    `${screen.path}/${product.id}/items/${item.id}`;

  function handleItemAdded(newItem: ProductItem) {
    setDetail((prev) => {
      if (!prev) return prev;
      return { ...prev, items: [...prev.items, newItem] };
    });
  }

  function handleItemUpdated(updated: ProductItem) {
    setDetail((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        // Giữ NCC và tồn đang hiện: kết quả PATCH tính tồn cho toàn chuỗi, không theo nơi đang xem.
        items: prev.items.map((i) =>
          i.id === updated.id
            ? {
                ...updated,
                suppliers: i.suppliers,
                stock: i.stock,
                stockAllLocations: i.stockAllLocations,
                stockDetails: i.stockDetails,
              }
            : i,
        ),
      };
    });
  }

  async function handleItemDelete(itemId: string) {
    try {
      await productApi.removeItem(itemId);
      setDetail((prev) => {
        if (!prev) return prev;
        return { ...prev, items: prev.items.filter((i) => i.id !== itemId) };
      });
      toast.success("Xóa phiên bản thành công");
    } catch {
      toast.error("Xóa phiên bản thất bại");
    }
  }

  async function handleLocationRemove(itemId: string, inventoryId: string) {
    try {
      await inventoryApi.removeLocation(inventoryId);
      const stripLocation = (i: ProductItem) =>
        i.id === itemId
          ? {
              ...i,
              stockDetails: (i.stockDetails ?? []).filter(
                (sd) => sd.inventoryId !== inventoryId,
              ),
            }
          : i;
      setDetail((prev) =>
        prev ? { ...prev, items: prev.items.map(stripLocation) } : prev,
      );
      setViewingItem((prev) => (prev ? stripLocation(prev) : prev));
      toast.success("Đã gỡ vị trí khỏi phiên bản");
    } catch (err) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Gỡ vị trí thất bại";
      toast.error(message);
    }
  }

  /** Nạp lại sau khi xử lý hàng hỏng. */
  async function handleDamagedChanged() {
    try {
      const res = await productApi.getById(product.id);
      const items = res.items ?? [];
      setDetail({ ...res, items });
      setViewingItem((prev) =>
        prev ? (items.find((i) => i.id === prev.id) ?? prev) : prev,
      );
    } catch {
      toast.error("Không tải lại được tồn kho");
    }
    reloadProducts();
  }

  if (loading || (isExpanded && !detail)) {
    return (
      <div
        className={cn(
          "bg-background px-6 py-4 space-y-4",
          !isLastRow && "border-b",
        )}
      >
        <div className="flex gap-6">
          <Skeleton className="size-20 rounded-lg shrink-0" />
          <div className="flex-1 grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex flex-col gap-1.5">
                <Skeleton className="h-3 w-12" />
                <Skeleton className="h-4 w-24" />
              </div>
            ))}
          </div>
        </div>
        <Separator />
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-16 rounded-md" />
          <Skeleton className="h-8 w-28 rounded-md" />
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        className={cn(
          "bg-background px-6 py-4 animate-in fade-in-0 duration-200",
          !isLastRow && "border-b",
        )}
      >
        {detail?.items?.length ? (
          <div className="space-y-3">
            {detail.items.map((item) => (
              <div
                key={item.id ?? item.sku}
                ref={(node) => {
                  if (item.id === firstMatchId) firstMatchRef.current = node;
                  if (item.id === restoreItemId) restoreRef.current = node;
                }}
                // Pha capture: các link bên trong tự chặn nổi bọt (stopPropagation) nên onClick ở đây không nhận được.
                onClickCapture={(e) => {
                  const link = (e.target as HTMLElement).closest("a");
                  if (link?.getAttribute("href") === detailHref(item)) {
                    onOpenDetail?.(item.id, e.currentTarget);
                  }
                }}
              >
                <div
                  className={cn(
                    "relative flex gap-6 rounded-lg px-4 pb-4",
                    isMatch(item) &&
                      "mb-1 bg-primary/5 pt-4 ring-2 ring-primary ring-offset-2 ring-offset-background",
                  )}
                >
                  <div className="absolute top-2 right-2 flex gap-1">
                    <Button
                      size="icon"
                      variant="outline"
                      className="size-7 cursor-pointer"
                      aria-label="Xem nhanh"
                      title="Xem nhanh"
                      onClick={(e) => {
                        e.stopPropagation();
                        setViewingItem(item);
                        setViewOpen(true);
                      }}
                    >
                      <Eye className="size-4" />
                    </Button>
                    <Button
                      asChild
                      size="sm"
                      variant="outline"
                      className="h-7 cursor-pointer"
                    >
                      <Link
                        href={detailHref(item)}
                        onClick={(e) => e.stopPropagation()}
                      >
                        Chi tiết
                      </Link>
                    </Button>
                  </div>

                  <ItemThumbnailButton
                    item={item}
                    alt={product.name}
                    onOpen={() => setGalleryItem(item)}
                  />

                  <div className="flex-1 grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-4 auto-rows-min">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs text-muted-foreground">
                        Mã hàng
                      </span>
                      <CopyableText
                        value={item.productCode}
                        href={detailHref(item)}
                        label="mã hàng"
                        className="font-mono font-medium"
                      />
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs text-muted-foreground">SKU</span>
                      <CopyableText
                        value={item.sku}
                        label="SKU"
                        className="font-mono"
                      />
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs text-muted-foreground">
                        Mã vạch
                      </span>
                      <CopyableText
                        value={item.barcode}
                        label="mã vạch"
                        className="font-mono"
                      />
                    </div>

                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs text-muted-foreground">
                        Giá bán
                      </span>
                      <span className="tabular-nums font-medium text-primary">
                        {formatVND(item.retailPrice)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs text-muted-foreground">
                        Tên phiên bản
                      </span>
                      <span className="flex min-w-0 items-center gap-2 font-medium">
                        <CopyableText
                          value={item.productName}
                          href={detailHref(item)}
                          label="tên phiên bản"
                        />
                        {item.itemType === "COMBO" && (
                          <Badge variant="secondary">Combo</Badge>
                        )}
                      </span>
                    </div>
                    {/* Số bộ combo bán được. */}
                    {item.itemType === "COMBO" && (
                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs text-muted-foreground">
                          Thành phần
                        </span>
                        <span className="font-semibold">
                          {item.comboComponents?.length ?? 0} món
                        </span>
                      </div>
                    )}
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs text-muted-foreground">
                        {item.itemType === "COMBO"
                          ? "Tồn kho (số bộ)"
                          : "Tồn kho"}
                      </span>
                      <span className="flex items-center gap-0.5">
                        <span
                          className={cn(
                            "font-semibold",
                            (item.stock ?? 0) === 0
                              ? "text-destructive"
                              : (item.stock ?? 0) < 10
                                ? "text-orange-500 dark:text-orange-400"
                                : "text-emerald-600 dark:text-emerald-400",
                          )}
                        >
                          {item.stock ?? 0}
                        </span>
                        {item.itemType !== "COMBO" && (
                          <StockLocationsPopover
                            productId={product.id}
                            itemId={item.id}
                          />
                        )}
                      </span>
                    </div>
                    {item.warrantyPeriod && (
                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs text-muted-foreground">
                          Bảo hành
                        </span>
                        <span>{item.warrantyPeriod}</span>
                      </div>
                    )}
                    {/* Ô thứ 4 của hàng 2 (dưới Giá bán, cạnh Bảo hành) với phiên bản thường. */}
                    {item.trackingMode === "SERIAL" && (
                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs text-muted-foreground">
                          Theo dõi
                        </span>
                        <span>
                          <Badge
                            variant="outline"
                            title="Mỗi chiếc nhập về được cấp một mã serial riêng"
                          >
                            Qua Serial
                          </Badge>
                        </span>
                      </div>
                    )}
                    {item.productDetails && item.productDetails.length > 0 && (
                      <div className="col-span-2 flex flex-col gap-0.5">
                        <span className="text-xs text-muted-foreground">
                          Thuộc tính
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {item.productDetails.map((d, idx) => (
                            <Badge
                              key={idx}
                              variant="outline"
                              className="max-w-[200px] justify-start text-xs font-normal"
                              title={`${d.name}: ${d.value}`}
                            >
                              {/* Badge căn giữa: chữ dài bị cắt cả hai đầu. Cắt trong span con để chỉ ra "…" ở cuối. */}
                              <span className="truncate">
                                {d.name}: {d.value}
                              </span>
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    {/* Cài đặt chung của hàng hoá; combo và dịch vụ không bật được nên không hiện. */}
                    {(product.productType ?? "PRODUCT") === "PRODUCT" && (
                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs text-muted-foreground">
                          Có thể sản xuất
                        </span>
                        <span>
                          {product.isManufacturable ? (
                            <Badge>Có</Badge>
                          ) : (
                            <Badge variant="outline">Không</Badge>
                          )}
                        </span>
                      </div>
                    )}
                    {item.itemType === "COMBO" &&
                    item.comboComponents?.length ? (
                      <div className="col-span-full flex flex-col gap-1.5">
                        <span className="text-xs text-muted-foreground">
                          Tồn kho thành phần
                        </span>
                        <ComboStockList components={item.comboComponents} />
                      </div>
                    ) : null}
                  </div>
                </div>
                <Separator />
              </div>
            ))}
          </div>
        ) : (
          <div>
            <ProductsEmpty /> <Separator />
          </div>
        )}

        <div className="flex items-center justify-between mt-3">
          {product.status !== "DISCONTINUED" ? (
            <PermissionButton
              allowed={canDelete}
              permission="products:delete"
              variant="destructive"
              size="sm"
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                setCurrentRow(product);
                setOpen("delete");
              }}
            >
              <Trash2 className="mr-2 size-4" />
              Xóa {screen.noun}
            </PermissionButton>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <PermissionButton
              allowed={canAdd}
              permission="products:create"
              size="sm"
              variant="outline"
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                setAddOpen(true);
              }}
            >
              <Plus className="mr-2 size-4" />
              Thêm phiên bản
            </PermissionButton>
            <PermissionButton
              allowed={canEdit}
              permission="products:update"
              size="sm"
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                setCurrentRow(product);
                setOpen("edit");
              }}
            >
              <Pencil className="mr-2 size-4" />
              Chỉnh sửa
            </PermissionButton>
          </div>
        </div>
      </div>

      <ProductsItemDetailSheet
        product={product}
        item={viewingItem}
        open={viewOpen}
        onOpenChange={(v) => {
          setViewOpen(v);
          if (!v) setViewingItem(null);
        }}
        isSubDialogOpen={editOpen}
        onEdit={() => {
          setEditingItem(viewingItem);
          setEditOpen(true);
        }}
        onDelete={() => {
          if (viewingItem) {
            setViewOpen(false);
            handleItemDelete(viewingItem.id);
          }
        }}
        onRemoveLocation={(inventoryId) => {
          if (viewingItem) {
            handleLocationRemove(viewingItem.id, inventoryId);
          }
        }}
        onDamagedChanged={handleDamagedChanged}
      />

      {editingItem && (
        <ProductsItemMutateDialog
          mode="edit"
          item={editingItem}
          open={editOpen}
          onOpenChange={(v) => {
            setEditOpen(v);
            if (!v) setEditingItem(null);
          }}
          onSuccess={(updated) => {
            handleItemUpdated(updated);
            setEditOpen(false);
            setEditingItem(null);
            setViewOpen(false);
            setViewingItem(null);
          }}
        />
      )}

      <ProductsItemMutateDialog
        mode="create"
        productId={product.id}
        productName={product.name}
        productType={product.productType ?? "PRODUCT"}
        open={addOpen}
        onOpenChange={setAddOpen}
        onSuccess={handleItemAdded}
      />

      {galleryItem && (
        <ImageGalleryDialog
          key={galleryItem.id}
          images={galleryItem.images ?? []}
          open
          onOpenChange={(v) => {
            if (!v) setGalleryItem(null);
          }}
          alt={galleryItem.productName || product.name}
        />
      )}
    </>
  );
}

// Ảnh đại diện của phiên bản, bấm mở lightbox.
function ItemThumbnailButton({
  item,
  alt,
  onOpen,
}: {
  item: ProductItem;
  alt: string;
  onOpen: () => void;
}) {
  const images = item.images ?? [];
  const hasImages = images.length > 0;
  const extraCount = images.length - 1;

  return (
    <button
      type="button"
      disabled={!hasImages}
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      aria-label="Xem ảnh phiên bản"
      className={cn(
        "relative w-24 h-24 shrink-0 rounded-lg border overflow-hidden",
        hasImages && "cursor-zoom-in hover:opacity-90",
      )}
    >
      <Image
        src={safeImageSrc(images[0]?.url)}
        alt={alt}
        width={96}
        height={96}
        className="w-24 h-24 object-contain"
      />
      {extraCount > 0 && (
        <span className="absolute bottom-1 right-1 rounded bg-background/90 px-1.5 text-xs font-medium shadow">
          +{extraCount}
        </span>
      )}
    </button>
  );
}
