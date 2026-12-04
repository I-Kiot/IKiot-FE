"use client";

import { createContext, useContext, useEffect, useState } from "react";
import Image from "next/image";
import { History, MoreHorizontal, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PermissionButton } from "@/components/permission-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { DamagedAction } from "@/lib/api/inventory";
import type { Product, ProductItem, StockDetail } from "@/types/product";
import { getCachedUser } from "@/lib/auth";
import {
  allows,
  canRemoveInventoryLocation,
  canManageDamaged,
  canUpdateProduct,
} from "@/components/sidebar/constants/role-permissions";
import { DamagedStockDialog } from "../dialogs/damaged-stock-dialog";
import { ProductsPriceHistoryDialog } from "../dialogs/products-price-history-dialog";
import { ImageGalleryDialog } from "../image-gallery-dialog";
import { ComboComponentsTree } from "../combo-components-tree";
import { ProductItemSalesChart } from "./product-item-sales-chart";
import { ProductItemActivity } from "./product-item-activity";
import { ProductItemUnits } from "./product-item-units";
import {
  QuickAddAttribute,
  RemoveAttributeButton,
} from "./item-attribute-actions";
import {
  DETAIL_ROW,
  DetailBlock,
  ScrollTableFrame,
  TableMessageRow,
} from "./detail-table-section";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import {
  formatVND,
  safeImageSrc,
  STATUS_MAP,
} from "../../_constants/product.constants";

const formatDate = (iso?: string) => {
  if (!iso) return "-";
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(
    new Date(iso),
  );
};

/** Màn riêng dùng dòng thấp hơn khung trượt để vừa một màn hình. */
const DenseContext = createContext(false);

function InfoRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  const dense = useContext(DenseContext);
  const padding = dense ? "py-1.5" : "py-2.5";
  // Vạch dọc ngăn nhãn | giá trị, cao hết dòng nên đệm nằm ở hai ô chứ không ở dòng.
  return (
    <div className="flex items-stretch">
      <span
        className={cn(
          "shrink-0 border-r pr-3 text-sm text-muted-foreground",
          padding,
          dense ? "w-2/5" : "w-36",
        )}
      >
        {label}
      </span>
      <span
        className={cn("flex-1 pl-3 text-right text-sm font-medium", padding)}
      >
        {children}
      </span>
    </div>
  );
}

function Section({
  title,
  children,
  grow = false,
}: {
  title: string;
  children: React.ReactNode;
  /** Khung giãn hết chỗ còn lại, để hai khối đặt cạnh nhau bằng đáy. */
  grow?: boolean;
}) {
  return (
    <div className={cn("flex flex-col", grow && "flex-1")}>
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground/70">
        {title}
      </p>
      <div className={cn("rounded-lg border divide-y", grow && "flex-1")}>
        {children}
      </div>
    </div>
  );
}

type Props = {
  product: Product;
  item: ProductItem;
  /** `sheet`: một cột hẹp trong khung trượt. `page`: màn riêng, hai cột. */
  variant: "sheet" | "page";
  /** Không truyền thì không hiện nút gỡ vị trí (vd. xem từ chi nhánh khác). */
  onRemoveLocation?: (inventoryId: string) => void;
  /** Sau khi đánh dấu hỏng / sửa xong / huỷ: nạp lại tồn của phiên bản. */
  onDamagedChanged?: () => void;
  /** Báo khi có hộp thoại con đang mở, để khung chứa không tự đóng theo. */
  onSubDialogChange?: (open: boolean) => void;
  /** Sau khi thêm / xoá thuộc tính ở màn riêng: nạp lại hàng hoá (thuộc tính, đơn vị, giá trị). */
  onAttributesChanged?: () => void;
};

/** Nội dung chi tiết một phiên bản hàng hoá, kèm các hộp thoại con (ảnh, lịch sử giá, hàng hỏng, gỡ vị trí). */
export function ProductItemDetailBody({
  product,
  item,
  variant,
  onRemoveLocation,
  onDamagedChanged,
  onSubDialogChange,
  onAttributesChanged,
}: Props) {
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [priceHistoryOpen, setPriceHistoryOpen] = useState(false);
  const [removingLocation, setRemovingLocation] = useState<StockDetail | null>(
    null,
  );
  const [damagedTask, setDamagedTask] = useState<{
    action: DamagedAction;
    detail: StockDetail;
  } | null>(null);
  const role = getCachedUser()?.role;
  const canRemoveLocation = canRemoveInventoryLocation(role);
  const canDamaged = canManageDamaged(role);
  const canEditAttributes = canUpdateProduct(role);
  const attributesChanged = () => onAttributesChanged?.();

  const subDialogOpen =
    galleryOpen || priceHistoryOpen || !!removingLocation || !!damagedTask;
  useEffect(() => {
    onSubDialogChange?.(subDialogOpen);
  }, [subDialogOpen, onSubDialogChange]);

  const supplierNames =
    item.suppliers && item.suppliers.length > 0
      ? item.suppliers.map((s) => s.supplierName).join(", ")
      : "-";
  const profit = item.retailPrice - item.costPrice;
  // Phiên bản chưa có ảnh riêng thì dùng ảnh của hàng hóa; ảnh đầu tiên là ảnh đại diện.
  const itemImages = item.images ?? [];
  const galleryImages =
    itemImages.length > 0 ? itemImages : (product.images ?? []);
  const hasImages = galleryImages.length > 0;
  const extraImageCount = galleryImages.length - 1;
  const stock = item.stock ?? 0;

  const imageButton = (
    <button
      type="button"
      disabled={!hasImages}
      onClick={() => setGalleryOpen(true)}
      aria-label="Xem ảnh phiên bản"
      className={cn(
        "relative rounded-xl overflow-hidden border shadow-sm",
        // Cao theo màn hình thay vì vuông theo bề ngang, để không đẩy phần dưới ra khỏi màn.
        variant === "page" && "h-[30vh] w-full bg-muted/20",
        hasImages && "cursor-zoom-in hover:opacity-90",
      )}
    >
      <Image
        src={safeImageSrc(galleryImages[0]?.url)}
        alt={product.name}
        fill
        className="object-contain"
      />
      {extraImageCount > 0 && (
        <span className="absolute bottom-2 right-2 rounded bg-background/90 px-1.5 text-xs font-medium shadow">
          +{extraImageCount}
        </span>
      )}
    </button>
  );

  const basicInfo = (
    <Section title="Thông tin cơ bản" grow>
      <div className="px-3">
        <InfoRow label="Mã hàng">
          <span className="font-mono text-xs">{item.productCode}</span>
        </InfoRow>
      </div>
      <div className="px-3">
        <InfoRow label="SKU">
          <span className="font-mono text-xs">{item.sku}</span>
        </InfoRow>
      </div>
      <div className="px-3">
        <InfoRow label="Mã vạch">
          <span className="font-mono text-xs">{item.barcode || "-"}</span>
        </InfoRow>
      </div>
      <div className="px-3">
        <InfoRow label="Trạng thái">
          <Badge
            variant="secondary"
            className={cn("text-xs", STATUS_MAP[product.status].className)}
          >
            {STATUS_MAP[product.status].label}
          </Badge>
        </InfoRow>
      </div>
      {item.warrantyPeriod && (
        <div className="px-3">
          <InfoRow label="Bảo hành">{item.warrantyPeriod}</InfoRow>
        </div>
      )}
      <div className="px-3">
        <InfoRow label="Nhà cung cấp">{supplierNames}</InfoRow>
      </div>
    </Section>
  );

  const nameSection = item.productName ? (
    <Section title="Tên phiên bản">
      <div className="px-4 py-3">
        <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
          {item.productName}
        </p>
      </div>
    </Section>
  ) : null;

  const priceSection = (
    <Section title="Giá cả">
      <div className="px-4">
        <InfoRow label="Giá vốn">
          <span className="tabular-nums">{formatVND(item.costPrice)}</span>
        </InfoRow>
      </div>
      <div className="px-4">
        <InfoRow label="Giá bán">
          <span className="tabular-nums font-semibold text-primary">
            {formatVND(item.retailPrice)}
          </span>
        </InfoRow>
      </div>
      <div className="px-4">
        <InfoRow label="Lợi nhuận">
          <span
            className={cn(
              "tabular-nums font-semibold",
              profit >= 0
                ? "text-green-600 dark:text-green-400"
                : "text-destructive",
            )}
          >
            {formatVND(profit)}
          </span>
        </InfoRow>
      </div>
      <div className="px-4">
        <InfoRow label="VAT">{item.vat ?? 0}%</InfoRow>
      </div>
      {/* Màn riêng tạm ẩn nút này để khối giá gọn, đứng cạnh thông tin cơ bản. */}
      {variant === "sheet" && allows(role, "products", "read") && (
        <div className="px-4 py-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="cursor-pointer"
            onClick={() => setPriceHistoryOpen(true)}
          >
            <History className="size-4" />
            Lịch sử giá
          </Button>
        </div>
      )}
    </Section>
  );

  // Combo không có tồn riêng - đơn tách thành từng món và trừ kho theo món.
  // Số tồn, nhãn hàng hỏng và các thao tác của một vị trí: dùng chung cho khung trượt và màn riêng.
  const damagedBadge = (sd: StockDetail) =>
    (sd.damagedQuantity ?? 0) > 0 && (
      <Badge
        variant="outline"
        className="border-destructive/40 text-destructive tabular-nums"
        title="Hàng hỏng tại đây, không tính vào tồn bán được"
      >
        Hỏng {sd.damagedQuantity}
      </Badge>
    );

  const locationButtons = (sd: StockDetail) => (
    <>
      {!canDamaged ? (
        // Thấy nhưng không làm được: bấm thì báo thiếu quyền nào, không mở menu.
        <PermissionButton
          allowed={false}
          permission="inventory:manage_damaged"
          size="icon"
          variant="ghost"
          className="size-6 cursor-pointer text-muted-foreground"
          aria-label={`Xử lý hàng hỏng tại ${sd.location.name}`}
        >
          <MoreHorizontal className="size-3.5" />
        </PermissionButton>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              className="size-6 cursor-pointer text-muted-foreground"
              aria-label={`Xử lý hàng hỏng tại ${sd.location.name}`}
            >
              <MoreHorizontal className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              disabled={(sd.shelf ?? sd.stock) === 0}
              onSelect={() => setDamagedTask({ action: "mark", detail: sd })}
            >
              Đánh dấu hỏng
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={(sd.damagedQuantity ?? 0) === 0}
              onSelect={() => setDamagedTask({ action: "repair", detail: sd })}
            >
              Sửa xong
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              disabled={(sd.damagedQuantity ?? 0) === 0}
              onSelect={() =>
                setDamagedTask({ action: "writeOff", detail: sd })
              }
            >
              Huỷ hàng hỏng
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {onRemoveLocation &&
        sd.stock === 0 &&
        (sd.damagedQuantity ?? 0) === 0 && (
          <PermissionButton
            allowed={canRemoveLocation}
            permission="inventory:delete"
            size="icon"
            variant="ghost"
            className="size-6 cursor-pointer text-muted-foreground hover:text-destructive"
            onClick={() => setRemovingLocation(sd)}
          >
            <Trash2 className="size-3.5" />
          </PermissionButton>
        )}
    </>
  );

  const locationActions = (sd: StockDetail) => (
    <>
      <span className="font-semibold tabular-nums">{sd.stock}</span>
      {damagedBadge(sd)}
      {locationButtons(sd)}
    </>
  );

  const stockTotals = (
    <>
      <div className="px-4">
        <InfoRow label="Tổng tồn kho">
          <span
            className={cn(
              "font-semibold tabular-nums",
              stock === 0
                ? "text-destructive"
                : stock < 10
                  ? "text-orange-500 dark:text-orange-400"
                  : "text-emerald-600 dark:text-emerald-400",
            )}
          >
            {stock}
          </span>
        </InfoRow>
      </div>
      {/* Tồn tại nơi đang xem và toàn chuỗi. */}
      {item.stockAllLocations !== undefined &&
        item.stockAllLocations !== stock && (
          <div className="px-4">
            <InfoRow label="Tồn toàn chuỗi">
              <span className="font-semibold tabular-nums text-muted-foreground">
                {item.stockAllLocations}
              </span>
            </InfoRow>
          </div>
        )}
    </>
  );

  const stockSection =
    item.itemType === "COMBO" ? (
      <Section title="Thành phần combo">
        <div className="px-3 py-2">
          {item.comboComponents?.length ? (
            <ComboComponentsTree components={item.comboComponents} />
          ) : (
            <p className="text-sm text-muted-foreground">Chưa có thành phần</p>
          )}
        </div>
      </Section>
    ) : (
      <Section title="Tồn kho">
        {stockTotals}
        {item.stockDetails && item.stockDetails.length > 0 && (
          <div className="px-4 py-2.5 space-y-1.5">
            <span className="text-sm text-muted-foreground">
              Chi tiết theo vị trí
            </span>
            <div className="flex flex-col gap-1.5 pt-1">
              {item.stockDetails.map((sd, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between text-sm rounded-md bg-muted/40 px-3 py-1.5"
                >
                  <span className="text-muted-foreground">
                    {sd.location.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {locationActions(sd)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Section>
    );

  const descriptionSection = item.description ? (
    <Section title="Mô tả">
      <div className="px-4 py-3">
        <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
          {item.description}
        </p>
      </div>
    </Section>
  ) : null;

  const attributesSection =
    item.productDetails && item.productDetails.length > 0 ? (
      <Section title="Thuộc tính">
        {item.productDetails.map((d, idx) => (
          <div key={idx} className="px-4">
            <InfoRow label={d.name}>{d.value}</InfoRow>
          </div>
        ))}
      </Section>
    ) : null;

  // Màn riêng: tồn kho và thuộc tính đứng cạnh nhau, cùng kiểu bảng với đơn hàng / lịch sử giá
  // (tiêu đề cột dính, cao cố định 5 dòng, nhiều hơn thì cuộn).
  const stockTone =
    stock === 0
      ? "text-destructive"
      : stock < 10
        ? "text-orange-500 dark:text-orange-400"
        : "text-emerald-600 dark:text-emerald-400";
  const showChainStock =
    item.stockAllLocations !== undefined && item.stockAllLocations !== stock;

  const pageStockSection =
    item.itemType === "COMBO" ? (
      <DetailBlock title="Thành phần combo">
        <ScrollTableFrame>
          <div className="px-3 py-2">
            {item.comboComponents?.length ? (
              <ComboComponentsTree components={item.comboComponents} />
            ) : (
              <p className="text-sm text-muted-foreground">
                Chưa có thành phần
              </p>
            )}
          </div>
        </ScrollTableFrame>
      </DetailBlock>
    ) : (
      <DetailBlock
        title={<>Tồn kho</>}
        aside={
          // Tổng tồn là số người xem cần thấy trước tiên: chữ to, đậm.
          <span className="flex items-baseline gap-1.5 text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">Tổng</span>
            <span className={cn("text-base font-bold tabular-nums", stockTone)}>
              {stock}
            </span>
            {showChainStock && (
              <span className="text-xs">
                · Toàn chuỗi{" "}
                <span className="font-semibold tabular-nums text-foreground">
                  {item.stockAllLocations}
                </span>
              </span>
            )}
          </span>
        }
      >
        <ScrollTableFrame
          columns={["", "w-14", "w-14", "w-16"]}
          header={
            <TableRow>
              <TableHead className="border-r">Vị trí</TableHead>
              <TableHead className="text-right">Tồn</TableHead>
              <TableHead className="text-right">Hỏng</TableHead>
              <TableHead />
            </TableRow>
          }
        >
          {item.stockDetails?.length ? (
            item.stockDetails.map((sd, idx) => (
              <TableRow key={idx} className={DETAIL_ROW}>
                <TableCell className="truncate border-r py-1">
                  {sd.location.name}
                </TableCell>
                <TableCell className="py-1 text-right font-semibold tabular-nums">
                  {sd.stock}
                </TableCell>
                <TableCell className="py-1 text-right tabular-nums">
                  {(sd.damagedQuantity ?? 0) > 0 ? (
                    <span className="text-destructive">
                      {sd.damagedQuantity}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">-</span>
                  )}
                </TableCell>
                <TableCell className="py-1">
                  <div className="flex items-center justify-end gap-0.5">
                    {locationButtons(sd)}
                  </div>
                </TableCell>
              </TableRow>
            ))
          ) : (
            <TableMessageRow colSpan={4}>
              Chưa có tồn ở vị trí nào
            </TableMessageRow>
          )}
        </ScrollTableFrame>
      </DetailBlock>
    );

  // Đơn vị nằm ở thuộc tính của sản phẩm, giá trị nằm ở SKU: tra theo attributeId (dòng ghi tự do thì theo tên).
  const unitOf = (detail: { attributeId?: string | null; name: string }) =>
    product.attributes?.find((attr) =>
      detail.attributeId
        ? attr.id === detail.attributeId
        : attr.name === detail.name,
    )?.unit || null;

  const pageAttributesSection = (
    <DetailBlock
      title={
        <span className="flex items-center gap-1">
          Thuộc tính
          <QuickAddAttribute
            product={product}
            item={item}
            allowed={canEditAttributes}
            onChanged={attributesChanged}
          />
        </span>
      }
    >
      <ScrollTableFrame
        columns={["w-2/5", "", "w-16", "w-9"]}
        header={
          <TableRow>
            <TableHead className="border-r">Tên</TableHead>
            <TableHead>Giá trị</TableHead>
            <TableHead>Đơn vị</TableHead>
            <TableHead />
          </TableRow>
        }
      >
        {item.productDetails?.length ? (
          item.productDetails.map((d, idx) => (
            <TableRow key={idx} className={DETAIL_ROW}>
              <TableCell className="truncate border-r py-1 text-muted-foreground">
                {d.name}
              </TableCell>
              <TableCell className="whitespace-normal break-words py-1 font-medium">
                {d.value}
              </TableCell>
              <TableCell className="truncate py-1 text-muted-foreground">
                {unitOf(d) ?? "-"}
              </TableCell>
              <TableCell className="px-1 py-1">
                <RemoveAttributeButton
                  product={product}
                  item={item}
                  detail={d}
                  allowed={canEditAttributes}
                  onChanged={attributesChanged}
                />
              </TableCell>
            </TableRow>
          ))
        ) : (
          <TableMessageRow colSpan={4}>Chưa có thuộc tính</TableMessageRow>
        )}
      </ScrollTableFrame>
    </DetailBlock>
  );

  const timeSection = (
    <Section title="Thời gian" grow={variant === "page"}>
      <div className="px-4">
        <InfoRow label="Ngày tạo">{formatDate(item.createdAt)}</InfoRow>
      </div>
      <div className="px-4">
        <InfoRow label="Cập nhật lần cuối">
          {formatDate(item.updatedAt)}
        </InfoRow>
      </div>
    </Section>
  );

  return (
    <>
      {variant === "sheet" ? (
        <div className="space-y-5">
          <div className="grid grid-cols-[3fr_7fr] gap-4">
            {imageButton}
            {basicInfo}
          </div>
          <div className="h-px bg-border" />
          {nameSection}
          {priceSection}
          {stockSection}
          {descriptionSection}
          {attributesSection}
          {timeSection}
        </div>
      ) : (
        <DenseContext.Provider value>
          {/* 40% / 60% bề ngang; màn hẹp thì xếp một cột. */}
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <div className="space-y-4">
              {imageButton}
              {/* Hai khối ngắn, số dòng cố định: chia đôi bề ngang thay vì xếp chồng. */}
              <div className="grid gap-4 sm:grid-cols-2">
                {basicInfo}
                <div className="flex flex-col gap-4">
                  {priceSection}
                  {timeSection}
                </div>
              </div>
              {/* Số bán ra là số liệu báo cáo: cần quyền xem báo cáo như trang Thống kê. */}
              {allows(role, "reports", "read") && (
                <ProductItemSalesChart itemId={item.id} />
              )}
            </div>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                {pageStockSection}
                {pageAttributesSection}
              </div>
              <ProductItemActivity
                itemId={item.id}
                version={item.updatedAt ?? ""}
                canReadOrders={allows(role, "orders", "read")}
                canReadPrices={allows(role, "products", "read")}
              />
              {/* Từng chiếc (serial): chỉ hàng hoá thường và người có quyền xem chiếc. */}
              {item.itemType === "PRODUCT" &&
                allows(role, "stock_units", "read") && (
                  <ProductItemUnits
                    itemId={item.id}
                    trackingMode={item.trackingMode ?? "NONE"}
                    locations={(item.stockDetails ?? []).map((d) => ({
                      id: d.location.id,
                      name: d.location.name,
                    }))}
                  />
                )}
              {descriptionSection}
            </div>
          </div>
        </DenseContext.Provider>
      )}

      <Dialog
        open={!!removingLocation}
        onOpenChange={(v) => !v && setRemovingLocation(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Gỡ vị trí khỏi phiên bản</DialogTitle>
            <DialogDescription>
              Bạn có chắc muốn gỡ{" "}
              <strong className="text-foreground">
                {removingLocation?.location.name}
              </strong>{" "}
              khỏi phiên bản này? Tồn kho tại vị trí này đang bằng 0.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setRemovingLocation(null)}>
              Hủy
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (removingLocation) {
                  onRemoveLocation?.(removingLocation.inventoryId);
                }
                setRemovingLocation(null);
              }}
            >
              <Trash2 className="size-4" />
              Gỡ vị trí
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {damagedTask && (
        <DamagedStockDialog
          open
          onOpenChange={(v) => !v && setDamagedTask(null)}
          action={damagedTask.action}
          detail={damagedTask.detail}
          itemLabel={item.sku || item.productName || product.name}
          onDone={() => onDamagedChanged?.()}
        />
      )}

      {priceHistoryOpen && (
        <ProductsPriceHistoryDialog
          itemId={item.id}
          sku={item.sku}
          open
          onOpenChange={setPriceHistoryOpen}
        />
      )}

      {galleryOpen && (
        <ImageGalleryDialog
          images={galleryImages}
          open
          onOpenChange={setGalleryOpen}
          alt={item.productName || product.name}
        />
      )}
    </>
  );
}

/** Hộp thoại xác nhận xoá phiên bản. */
export function ConfirmDeleteItemDialog({
  sku,
  open,
  onOpenChange,
  onConfirm,
}: {
  sku: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Xóa phiên bản</DialogTitle>
          <DialogDescription>
            Bạn có chắc muốn xóa phiên bản{" "}
            <strong className="text-foreground">{sku}</strong>? Hành động này
            không thể hoàn tác.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              onOpenChange(false);
              onConfirm();
            }}
          >
            <Trash2 className="size-4" />
            Xóa phiên bản
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
