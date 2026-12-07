"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { SalesBranch, SalesPlace } from "@/app/(protected)/check-out/_hooks/use-sales-branch";
import { orderJourneyApi } from "@/lib/api/order-journey";
import { parseLocationKey } from "@/lib/location-key";
import { useAuthStore } from "@/store/auth-store";

/** Nơi bán của màn tạo đơn. */
export function useOrderSalesPlace(): SalesBranch {
  const locationKey = useAuthStore((state) => state.locationKey);
  const [places, setPlaces] = useState<SalesPlace[]>([]);
  const [ready, setReady] = useState(false);
  const [picked, setPicked] = useState("");
  // Nơi ghim ở ô chọn nơi, chi nhánh hay kho (nhân viên luôn bị ghim vào nơi được gán). Rỗng khi xem toàn chuỗi.
  const pinned = parseLocationKey(locationKey)?.locationId ?? "";
  const locked = places.some((place) => place.id === pinned) ? pinned : "";

  useEffect(() => {
    let stale = false;
    orderJourneyApi
      .sourceLocations()
      .then((locations) => {
        if (!stale) setPlaces(locations);
      })
      .catch(() => toast.error("Không tải được danh sách nơi bán"))
      .finally(() => {
        if (!stale) setReady(true);
      });
    return () => {
      stale = true;
    };
  }, []);

  const setBranchId = useCallback(
    (id: string) => {
      if (!locked) setPicked(id);
    },
    [locked],
  );

  return {
    branchId: locked || picked || (places.length === 1 ? places[0].id : ""),
    locked: Boolean(locked),
    branches: places,
    ready,
    setBranchId,
  };
}
