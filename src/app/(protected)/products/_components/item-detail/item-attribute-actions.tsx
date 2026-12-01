"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PermissionButton } from "@/components/permission-button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { productApi } from "@/lib/api/product";
import { getApiErrorBody } from "@/lib/api/error-codes";
import type { Product, ProductDetail, ProductItem } from "@/types/product";

const sameName = (a: string, b: string) =>
  a.normalize("NFC").trim().toLocaleLowerCase("vi") ===
  b.normalize("NFC").trim().toLocaleLowerCase("vi");

/**
 * Nút "+" cạnh tiêu đề Thuộc tính: thêm nhanh một thuộc tính (tên, giá trị, đơn vị) cho phiên bản.
 * Ghi giá trị trước (`PATCH /products/items/:id`: BE tạo thuộc tính theo tên nếu chưa có, trong một
 * transaction), rồi mới đặt đơn vị qua `POST /products/:id/attributes` như các chỗ thêm thuộc tính
 * khác. Thứ tự này để bước có thể lỗi giữa chừng là bước phụ: lỗi ở bước đầu thì không có gì đổi;
 * lỗi ở bước đơn vị thì giá trị đã lưu, màn báo rõ và vẫn tải lại. Tên đã có trên phiên bản thì
 * thay giá trị.
 */
export function QuickAddAttribute({
  product,
  item,
  allowed,
  onChanged,
}: {
  product: Product;
  item: ProductItem;
  allowed: boolean;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [unit, setUnit] = useState("");
  const [saving, setSaving] = useState(false);

  // Gõ trúng tên thuộc tính có sẵn của hàng hoá thì gợi ý đơn vị của nó.
  const known = product.attributes?.find((attr) => sameName(attr.name, name));
  const replacing = item.productDetails?.find((d) => sameName(d.name, name));

  const reset = () => {
    setName("");
    setValue("");
    setUnit("");
  };

  async function save() {
    const cleanName = name.trim();
    const cleanValue = value.trim();
    if (!cleanName || !cleanValue) return;
    // Trùng tên thuộc tính có sẵn (khác hoa / thường) thì giữ đúng cách viết đã có.
    const attrName = known?.name ?? cleanName;
    const cleanUnit = unit.trim();
    setSaving(true);
    try {
      const details: ProductDetail[] = [
        ...(item.productDetails ?? [])
          .filter((d) => !sameName(d.name, attrName))
          .map(({ name: n, value: v }) => ({ name: n, value: v })),
        { name: attrName, value: cleanValue },
      ];
      await productApi.updateItem(item.id, {
        productDetails: details,
        expectedUpdatedAt: item.updatedAt,
      });
    } catch (error) {
      // Bước đầu lỗi: chưa có gì được ghi.
      toast.error(
        getApiErrorBody(error)?.message ?? "Không thêm được thuộc tính",
      );
      setSaving(false);
      return;
    }

    let unitFailed = false;
    if (cleanUnit && cleanUnit !== (known?.unit ?? "")) {
      try {
        await productApi.addAttribute(product.id, {
          name: attrName,
          unit: cleanUnit,
        });
      } catch {
        unitFailed = true;
      }
    }

    if (unitFailed) {
      toast.warning(
        `Đã lưu "${attrName}" = ${cleanValue} nhưng chưa lưu được đơn vị "${cleanUnit}" - thử thêm lại đơn vị`,
      );
    } else {
      toast.success(
        replacing
          ? `Đã đổi "${attrName}" thành ${cleanValue}`
          : `Đã thêm thuộc tính "${attrName}"`,
      );
    }
    reset();
    setOpen(false);
    setSaving(false);
    onChanged();
  }

  if (!allowed) {
    return (
      <PermissionButton
        allowed={false}
        permission="products:update"
        size="icon"
        variant="ghost"
        className="size-6 cursor-pointer"
        aria-label="Thêm thuộc tính"
      >
        <Plus className="size-3.5" />
      </PermissionButton>
    );
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <PopoverTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          className="size-6 cursor-pointer"
          aria-label="Thêm thuộc tính"
        >
          <Plus className="size-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 space-y-3">
        <p className="text-sm font-medium">Thêm thuộc tính</p>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="space-y-1">
            <Label htmlFor="quick-attr-name" className="text-xs">
              Tên
            </Label>
            <Input
              id="quick-attr-name"
              autoFocus
              className="h-8"
              placeholder="VD: Chiều dài"
              list="quick-attr-names"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <datalist id="quick-attr-names">
              {product.attributes?.map((attr) => (
                <option key={attr.id ?? attr.name} value={attr.name} />
              ))}
            </datalist>
          </div>
          <div className="grid grid-cols-[1fr_6rem] gap-2">
            <div className="space-y-1">
              <Label htmlFor="quick-attr-value" className="text-xs">
                Giá trị
              </Label>
              <Input
                id="quick-attr-value"
                className="h-8"
                placeholder="VD: 120"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="quick-attr-unit" className="text-xs">
                Đơn vị
              </Label>
              <Input
                id="quick-attr-unit"
                className="h-8"
                placeholder={known?.unit || "cm"}
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
              />
            </div>
          </div>
          {replacing && (
            <p className="text-xs text-muted-foreground">
              Phiên bản đã có &quot;{replacing.name}&quot; = {replacing.value};
              lưu sẽ thay giá trị.
            </p>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setOpen(false)}
            >
              Huỷ
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={!name.trim() || !value.trim() || saving}
            >
              {saving ? "Đang lưu..." : "Lưu"}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Nút xoá một thuộc tính ở dòng của bảng. FE chặn trước khi phiên bản khác của hàng hoá còn giá trị
 * cho thuộc tính đó (nút mờ, rê chuột thấy SKU nào đang dùng); BE kiểm lại và trả
 * `PRODUCT_ATTRIBUTE_IN_USE` nếu dữ liệu trên màn đã cũ.
 */
export function RemoveAttributeButton({
  product,
  item,
  detail,
  allowed,
  onChanged,
}: {
  product: Product;
  item: ProductItem;
  detail: ProductDetail;
  allowed: boolean;
  onChanged: () => void;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [removing, setRemoving] = useState(false);

  // Dòng ghi tự do không gắn thuộc tính của hàng hoá: không có gì để xoá ở cấp hàng hoá.
  if (!detail.attributeId) return null;
  const attributeId = detail.attributeId;
  const usedBy = (product.items ?? [])
    .filter(
      (other) =>
        other.id !== item.id &&
        other.productDetails?.some((d) => d.attributeId === attributeId),
    )
    .map((other) => other.sku);

  if (!allowed) {
    return (
      <PermissionButton
        allowed={false}
        permission="products:update"
        size="icon"
        variant="ghost"
        className="size-6 cursor-pointer text-muted-foreground"
        aria-label={`Xoá thuộc tính ${detail.name}`}
      >
        <Trash2 className="size-3.5" />
      </PermissionButton>
    );
  }

  if (usedBy.length > 0) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          {/* span bọc ngoài: nút disabled không nhận rê chuột nên tooltip phải gắn vào span. */}
          <span className="inline-flex">
            <Button
              size="icon"
              variant="ghost"
              className="size-6 text-muted-foreground"
              disabled
              aria-label={`Không xoá được thuộc tính ${detail.name}`}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-64">
          Không xoá được: phiên bản {usedBy.slice(0, 3).join(", ")}
          {usedBy.length > 3
            ? ` và ${usedBy.length - 3} phiên bản khác`
            : ""}{" "}
          vẫn dùng thuộc tính này.
        </TooltipContent>
      </Tooltip>
    );
  }

  async function remove() {
    setRemoving(true);
    try {
      await productApi.removeAttribute(product.id, attributeId, item.id);
      toast.success(`Đã xoá thuộc tính "${detail.name}"`);
      setConfirmOpen(false);
      onChanged();
    } catch (error) {
      toast.error(
        getApiErrorBody(error)?.message ?? "Không xoá được thuộc tính",
      );
    } finally {
      setRemoving(false);
    }
  }

  return (
    <>
      <Button
        size="icon"
        variant="ghost"
        className="size-6 cursor-pointer text-muted-foreground hover:text-destructive"
        aria-label={`Xoá thuộc tính ${detail.name}`}
        onClick={() => setConfirmOpen(true)}
      >
        <Trash2 className="size-3.5" />
      </Button>
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Xoá thuộc tính</DialogTitle>
            <DialogDescription>
              Xoá thuộc tính{" "}
              <strong className="text-foreground">{detail.name}</strong> khỏi
              hàng hoá, kèm giá trị &quot;{detail.value}&quot; của phiên bản
              này? Không phiên bản nào khác đang dùng nó.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Huỷ
            </Button>
            <Button variant="destructive" disabled={removing} onClick={remove}>
              <Trash2 className="size-4" />
              {removing ? "Đang xoá..." : "Xoá thuộc tính"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
