"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Pencil, Trash2 } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PermissionButton } from "@/components/permission-button";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import type { Product, ProductItem } from "@/types/product";
import { getCachedUser } from "@/lib/auth";
import {
  canUpdateProduct,
  canDeleteProduct,
} from "@/components/sidebar/constants/role-permissions";
import {
  ConfirmDeleteItemDialog,
  ProductItemDetailBody,
} from "../item-detail/product-item-detail-body";

type Props = {
  product: Product;
  item: ProductItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Không truyền thì không hiện nút sửa / xoá (vd. xem từ chi nhánh khác). */
  onEdit?: () => void;
  onDelete?: () => void;
  onRemoveLocation?: (inventoryId: string) => void;
  /** Sau khi đánh dấu hỏng / sửa xong / huỷ: nạp lại tồn của phiên bản. */
  onDamagedChanged?: () => void;
  isSubDialogOpen?: boolean;
};

/** Xem nhanh một phiên bản trong khung trượt. Màn đầy đủ là `/products/[id]/items/[itemId]`. */
export function ProductsItemDetailSheet({
  product,
  item,
  open,
  onOpenChange,
  onEdit,
  onDelete,
  onRemoveLocation,
  onDamagedChanged,
  isSubDialogOpen,
}: Props) {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [bodyDialogOpen, setBodyDialogOpen] = useState(false);
  const role = getCachedUser()?.role;
  const canEdit = canUpdateProduct(role);
  const canDelete = canDeleteProduct(role);

  if (!item) return null;

  const hasLocations = (item.stockDetails?.length ?? 0) > 0;
  const blockClose = confirmDeleteOpen || isSubDialogOpen || bodyDialogOpen;
  const hasFooter = !!onEdit || !!onDelete;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-[36vw] sm:max-w-[36vw] p-0 flex flex-col overflow-hidden"
        onInteractOutside={(e) => {
          if (blockClose) e.preventDefault();
        }}
        onEscapeKeyDown={(e) => {
          if (blockClose) e.preventDefault();
        }}
      >
        <SheetHeader className="px-6 pt-2 pb-4 border-b shrink-0">
          <SheetTitle className="text-base">{product.name}</SheetTitle>
          <SheetDescription className="font-mono text-xs">
            {item.sku}
          </SheetDescription>
        </SheetHeader>

        <ScrollArea className="flex-1 min-h-0">
          <div className="px-6 py-5">
            <ProductItemDetailBody
              product={product}
              item={item}
              variant="sheet"
              onRemoveLocation={onRemoveLocation}
              onDamagedChanged={onDamagedChanged}
              onSubDialogChange={setBodyDialogOpen}
            />
          </div>
        </ScrollArea>

        {hasFooter && (
          <SheetFooter className="px-6 py-4 border-t shrink-0 grid grid-cols-[auto_0.5fr_auto] items-center">
            {onDelete ? (
              <PermissionButton
                allowed={canDelete}
                permission="products:delete"
                variant="destructive"
                onClick={() => {
                  if (hasLocations) {
                    toast.error(
                      "Chỉ có thể xóa phiên bản khi đã gỡ khỏi mọi vị trí",
                    );
                    return;
                  }
                  setConfirmDeleteOpen(true);
                }}
              >
                <Trash2 className="size-4" />
                Xóa phiên bản
              </PermissionButton>
            ) : (
              <div />
            )}
            <div />
            {onEdit ? (
              <PermissionButton
                allowed={canEdit}
                permission="products:update"
                variant="outline"
                onClick={onEdit}
              >
                <Pencil className="size-4" />
                Chỉnh sửa
              </PermissionButton>
            ) : (
              <div />
            )}
          </SheetFooter>
        )}

        {canDelete && (
          <ConfirmDeleteItemDialog
            sku={item.sku}
            open={confirmDeleteOpen}
            onOpenChange={setConfirmDeleteOpen}
            onConfirm={() => onDelete?.()}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
