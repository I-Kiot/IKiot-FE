"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { PermissionButton } from "@/components/permission-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { productApi } from "@/lib/api/product";
import { inventoryApi } from "@/lib/api/inventory";
import { getCachedUser } from "@/lib/auth";
import { useAuthStore } from "@/store/auth-store";
import { useLiveTick } from "@/hooks/use-live-refresh";
import { CHANGE_RESOURCES } from "@/types/change-feed";
import type { ProductDetailResponse, ProductItem } from "@/types/product";
import {
  canDeleteProduct,
  canUpdateProduct,
  canViewProducts,
} from "@/components/sidebar/constants/role-permissions";
import type { ProductScreen } from "../../_constants/product-screen";
import { STATUS_MAP } from "../../_constants/product.constants";
import { ProductsItemMutateDialog } from "../dialogs/products-item-mutate-dialog";
import {
  ConfirmDeleteItemDialog,
  ProductItemDetailBody,
} from "./product-item-detail-body";

// Tồn của phiên bản đổi khi có nhập / xuất / khoá ở nơi khác.
const LIVE_RESOURCES = [CHANGE_RESOURCES.INVENTORIES, CHANGE_RESOURCES.STOCK_UNITS] as const;

type Props = {
  /** Màn danh sách cha (hàng hoá / combo): đường dẫn, breadcrumb, danh từ. */
  screen: ProductScreen;
  productId: string;
  itemId: string;
};

/** Màn chi tiết một phiên bản: `/products/[productId]/items/[itemId]` (và `/combos/...`). */
export function ProductItemDetailScreen({ screen, productId, itemId }: Props) {
  const router = useRouter();
  const locationKey = useAuthStore((s) => s.locationKey);
  const role = getCachedUser()?.role;
  const canView = canViewProducts(role);
  const canEdit = canUpdateProduct(role);
  const canDelete = canDeleteProduct(role);
  const liveTick = useLiveTick({ resources: LIVE_RESOURCES, enabled: canView });

  // Kèm khoá (sản phẩm + nơi đang xem) của lần nạp: đổi khoá thì hiện skeleton,
  // tick realtime cùng khoá thì nạp ngầm, không skeleton.
  const [loaded, setLoaded] = useState<{
    key: string;
    data: ProductDetailResponse | null;
  } | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const loadedKeyRef = useRef<string | null>(null);
  const loadKey = `${productId}|${locationKey ?? ""}`;
  const isLoading = loaded?.key !== loadKey;
  const detail = isLoading ? null : (loaded?.data ?? null);

  const setDetail = (
    update: (prev: ProductDetailResponse) => ProductDetailResponse,
  ) =>
    setLoaded((prev) =>
      prev?.data ? { ...prev, data: update(prev.data) } : prev,
    );

  const fetchDetail = useCallback(async () => {
    const res = await productApi.getById(productId);
    return { ...res, items: res.items ?? [] };
  }, [productId]);

  useEffect(() => {
    if (!canView) return;
    let cancelled = false;
    fetchDetail()
      .then((data) => {
        if (cancelled) return;
        loadedKeyRef.current = loadKey;
        setLoaded({ key: loadKey, data });
      })
      .catch(() => {
        if (cancelled) return;
        // Nạp ngầm hỏng thì giữ dữ liệu cũ, không báo.
        if (loadedKeyRef.current === loadKey) return;
        loadedKeyRef.current = loadKey;
        setLoaded({ key: loadKey, data: null });
        toast.error("Không tải được chi tiết hàng hoá");
      });
    return () => {
      cancelled = true;
    };
  }, [canView, fetchDetail, loadKey, liveTick]);

  const product = detail;
  const item: ProductItem | undefined = detail?.items.find(
    (i) => i.id === itemId,
  );
  const backToList = () => router.push(screen.path);

  async function reloadDetail() {
    try {
      const data = await fetchDetail();
      setDetail(() => data);
    } catch {
      toast.error("Không tải lại được tồn kho");
    }
  }

  async function handleDelete() {
    try {
      await productApi.removeItem(itemId);
      toast.success("Xóa phiên bản thành công");
      router.push(screen.path);
    } catch {
      toast.error("Xóa phiên bản thất bại");
    }
  }

  async function handleRemoveLocation(inventoryId: string) {
    try {
      await inventoryApi.removeLocation(inventoryId);
      setDetail((prev) => ({
        ...prev,
        items: prev.items.map((i) =>
          i.id === itemId
            ? {
                ...i,
                stockDetails: (i.stockDetails ?? []).filter(
                  (sd) => sd.inventoryId !== inventoryId,
                ),
              }
            : i,
        ),
      }));
      toast.success("Đã gỡ vị trí khỏi phiên bản");
    } catch (err) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Gỡ vị trí thất bại";
      toast.error(message);
    }
  }

  const listCrumbs = [
    { label: "Trang chủ", href: "/dashboard" },
    { label: "Quản lý bán hàng" },
    { label: screen.breadcrumb, href: screen.path },
  ];

  if (!canView) {
    return (
      <div className="flex flex-col gap-6 px-4 lg:px-6">
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-16 text-center">
          <h2 className="text-lg font-semibold">Không có quyền truy cập</h2>
          <p className="text-muted-foreground mt-2 max-w-md text-sm">
            Tài khoản của bạn không có quyền xem module hàng hóa. Vui lòng liên
            hệ quản trị viên.
          </p>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6 px-4 lg:px-6">
        <PageHeader
          breadcrumbs={[...listCrumbs, { label: "Chi tiết phiên bản" }]}
          onBack={backToList}
        />
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="space-y-4">
            <Skeleton className="h-[30vh] w-full rounded-xl" />
            <Skeleton className="h-[22vh] w-full rounded-lg" />
          </div>
          <div className="space-y-4">
            <Skeleton className="h-[22vh] w-full rounded-lg" />
            <Skeleton className="h-[26vh] w-full rounded-lg" />
          </div>
        </div>
      </div>
    );
  }

  if (!product || !item) {
    return (
      <div className="flex flex-col gap-6 px-4 lg:px-6">
        <PageHeader
          breadcrumbs={[...listCrumbs, { label: "Chi tiết phiên bản" }]}
          onBack={backToList}
        />
        <div className="flex flex-col items-center justify-center gap-4 rounded-lg border border-dashed px-6 py-16 text-center">
          <div>
            <h2 className="text-lg font-semibold">
              Không tìm thấy phiên bản hàng hoá
            </h2>
            <p className="text-muted-foreground mt-2 max-w-md text-sm">
              Phiên bản có thể đã bị xoá hoặc đường dẫn không đúng.
            </p>
          </div>
          <Button variant="outline" onClick={backToList}>
            Về danh sách {screen.noun}
          </Button>
        </div>
      </div>
    );
  }

  const hasLocations = (item.stockDetails?.length ?? 0) > 0;
  const status = STATUS_MAP[product.status];

  return (
    <div className="flex flex-col gap-6 px-4 lg:px-6">
      <PageHeader
        breadcrumbs={[...listCrumbs, { label: item.sku || product.name }]}
        onBack={backToList}
        title={item.productName || product.name}
        titleExtra={
          <div className="flex items-center gap-2">
            <Badge
              variant="secondary"
              className={cn("text-xs", status.className)}
            >
              {status.label}
            </Badge>
            {item.itemType === "COMBO" && (
              <Badge variant="secondary">Combo</Badge>
            )}
          </div>
        }
        description={
          item.productName && item.productName !== product.name
            ? `Phiên bản của ${product.name}`
            : undefined
        }
        actions={
          <div className="flex items-center gap-2">
            <PermissionButton
              allowed={canDelete}
              permission="products:delete"
              variant="destructive"
              className="cursor-pointer"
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
            <PermissionButton
              allowed={canEdit}
              permission="products:update"
              className="cursor-pointer"
              onClick={() => setEditOpen(true)}
            >
              <Pencil className="size-4" />
              Chỉnh sửa
            </PermissionButton>
          </div>
        }
      />

      <ProductItemDetailBody
        product={product}
        item={item}
        variant="page"
        onRemoveLocation={handleRemoveLocation}
        onDamagedChanged={reloadDetail}
        onAttributesChanged={reloadDetail}
      />

      {canDelete && (
        <ConfirmDeleteItemDialog
          sku={item.sku}
          open={confirmDeleteOpen}
          onOpenChange={setConfirmDeleteOpen}
          onConfirm={handleDelete}
        />
      )}

      {editOpen && (
        <ProductsItemMutateDialog
          mode="edit"
          item={item}
          open={editOpen}
          onOpenChange={setEditOpen}
          onSuccess={(updated) => {
            // Kết quả của PATCH tính tồn cho toàn chuỗi (BE `findItem` không nhận nơi đang xem): giữ tồn
            // và NCC đang hiện cho tới khi tải lại xong theo đúng nơi đang xem.
            setDetail((prev) => ({
              ...prev,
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
            }));
            setEditOpen(false);
            void reloadDetail();
          }}
        />
      )}
    </div>
  );
}
