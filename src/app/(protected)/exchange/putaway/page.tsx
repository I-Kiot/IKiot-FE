"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { Skeleton } from "@/components/ui/skeleton";
import { useAuthStore } from "@/store/auth-store";
import { LAYOUT_LIST_HREF, layoutDetailHref } from "../warehouse-layout/_components/layout-href";

/**
 * Cất hàng / đổi ô đã gộp vào màn sơ đồ kho (panel bên phải, cùng màn với sắp xếp sơ đồ).
 * Giữ URL cũ: mở thẳng sơ đồ của nơi đang chọn ở thanh bên, không thì ("Tổng") về danh sách sơ đồ.
 * Nhân viên không cần nhánh riêng: `locationKey` của họ luôn là nơi được gán.
 */
export default function PutawayRedirectPage() {
  const router = useRouter();
  const locationKey = useAuthStore((s) => s.locationKey);

  useEffect(() => {
    router.replace(layoutDetailHref(locationKey) ?? LAYOUT_LIST_HREF);
  }, [locationKey, router]);

  return (
    <div className="px-4 lg:px-6">
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
