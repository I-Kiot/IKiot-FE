"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { stockMovementApi } from "@/lib/api/stock-movement";
import type { StockMovement } from "@/types/stock-movement";
import { FOCUS_MOVEMENT_PARAM } from "@/app/(protected)/exchange/shared/use-focus-movement-row";

/** Màn danh sách chứa chi tiết của từng loại phiếu (chi tiết là dòng mở rộng trong danh sách). */
function listPathOf(movement: StockMovement): string {
  switch (movement.movementType) {
    case "IMPORT":
      return "/exchange/imports?source=SUPPLIER";
    case "ADJUST":
      return "/exchange/adjustments";
    default:
      return "/exchange/exports";
  }
}

/**
 * Link thông báo phiếu kho (`/stock-movements/:id`, do BE sinh): tải phiếu để biết loại,
 * rồi chuyển sang đúng màn danh sách và mở chi tiết phiếu đó.
 */
export default function StockMovementLinkPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stale = false;
    stockMovementApi
      .getById(id)
      .then((movement) => {
        if (stale) return;
        const path = listPathOf(movement);
        const sep = path.includes("?") ? "&" : "?";
        router.replace(`${path}${sep}${FOCUS_MOVEMENT_PARAM}=${encodeURIComponent(id)}`);
      })
      .catch(() => {
        if (!stale) setFailed(true);
      });
    return () => {
      stale = true;
    };
  }, [id, router]);

  if (!failed) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground">
        Đang mở phiếu...
      </div>
    );
  }

  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-center">
      <h2 className="text-lg font-semibold">Không mở được phiếu</h2>
      <p className="max-w-md text-sm text-muted-foreground">
        Phiếu không tồn tại hoặc bạn không có quyền xem phiếu này.
      </p>
      <Link href="/dashboard" className="text-sm font-medium underline">
        Về trang chủ
      </Link>
    </div>
  );
}
