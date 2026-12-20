"use client";

import * as React from "react";
import { productApi } from "@/lib/api/product";
import type { OrderLineDraft } from "../new/components/order-lines-editor";

type StockLocation = { id: string; type: "BRANCH" | "WAREHOUSE" } | null;

/** Đọc lại tồn khi đổi nguồn hàng, và đọc cho những dòng chưa có số tồn. */
export function useLineStockAt(
  location: StockLocation,
  lines: readonly OrderLineDraft[],
  setLines: React.Dispatch<React.SetStateAction<OrderLineDraft[]>>,
) {
  const key = location ? `${location.type}:${location.id}` : "";
  const readKey = React.useRef(key);
  const hasUnread = lines.some((line) => line.stock === null && !line.stockFailed);

  React.useEffect(() => {
    const sourceChanged = key !== readKey.current;
    if (!location || lines.length === 0) {
      readKey.current = key;
      return;
    }
    if (!sourceChanged && !hasUnread) return;
    let stale = false;
    Promise.all(
      lines.map((line) =>
        productApi.search({
          q: line.sku,
          limit: 10,
          status: "ACTIVE",
          locationId: location.id,
          locationType: location.type,
        }),
      ),
    )
      .then((results) => {
        if (stale) return;
        // Chỉ ghi nhận nguồn đã đọc khi có kết quả, để lần đọc bị ngắt giữa chừng được làm lại.
        readKey.current = key;
        const stock = new Map(
          results.flatMap((res) =>
            res.data.flatMap((product) =>
              (product.items ?? []).map((item) => [item.id, item.stock ?? 0] as const),
            ),
          ),
        );
        setLines((current) =>
          current.map((line) => {
            const found = stock.get(line.productItemId);
            if (found === undefined) return { ...line, stockFailed: line.stock === null };
            return { ...line, stock: found, stockFailed: false };
          }),
        );
      })
      .catch(() => {
        // Tồn chỉ để tham khảo; đọc lỗi thì giữ số cũ, dòng chưa có số thì ghi là chưa rõ.
        if (stale) return;
        readKey.current = key;
        setLines((current) =>
          current.map((line) => (line.stock === null ? { ...line, stockFailed: true } : line)),
        );
      });
    return () => {
      stale = true;
    };
    // Chỉ đọc khi đổi nguồn hoặc có dòng chưa đọc; `location` và `lines` là giá trị tại lúc đó.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, hasUnread]);
}
