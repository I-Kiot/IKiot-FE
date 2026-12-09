"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { Skeleton } from "@/components/ui/skeleton";
import { getCachedUser } from "@/lib/auth";
import { parseLocationKey } from "@/lib/location-key";
import { useAuthStore } from "@/store/auth-store";

/**
 * Cất hàng / đổi ô đã gộp vào màn sơ đồ kho (panel bên phải, cùng màn với sắp xếp sơ đồ).
 * Giữ URL cũ: mở thẳng sơ đồ của nơi đang chọn ở thanh bên (hoặc nơi được gán), không thì về danh sách sơ đồ.
 */
export default function PutawayRedirectPage() {
  const router = useRouter();
  const locationKey = useAuthStore((s) => s.locationKey);

  useEffect(() => {
    const parsed = parseLocationKey(locationKey);
    const user = getCachedUser();
    const target = parsed
      ? { id: parsed.locationId, type: parsed.locationType === "BRANCH" ? "branch" : "warehouse" }
      : user?.warehouseId
        ? { id: user.warehouseId, type: "warehouse" }
        : user?.branchId
          ? { id: user.branchId, type: "branch" }
          : null;
    router.replace(
      target ? `/exchange/warehouse-layout/${target.id}?type=${target.type}` : "/exchange/warehouse-layout",
    );
  }, [locationKey, router]);

  return (
    <div className="px-4 lg:px-6">
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
