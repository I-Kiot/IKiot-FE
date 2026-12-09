import { getApiErrorBody } from "@/lib/api/error-codes";
import { getApiErrorMessage } from "@/lib/api/staff-mapper";
import { spaceConflictText } from "./layout-geometry";

/**
 * Câu báo lỗi của sơ đồ kho: lỗi không gian thì nói rõ vật nào, đè lên vật nào (BE gửi kèm mã vị trí);
 * lỗi khác thì như mọi màn hình.
 */
export function layoutErrorMessage(error: unknown): string {
  const body = getApiErrorBody(error);
  const code = body?.nodeCode;
  switch (body?.code) {
    case "STORAGE_NODE_OVERLAP":
      if (code && body.conflictCode) return spaceConflictText({ reason: "OVERLAP", code, withCode: body.conflictCode });
      break;
    case "STORAGE_NODE_OUTSIDE_FLOOR":
      if (code) return spaceConflictText({ reason: "OUTSIDE_FLOOR", code });
      break;
    case "STORAGE_NODE_TOO_TALL":
      if (code && body.height != null && body.maxHeight != null) {
        return spaceConflictText({ reason: "TOO_TALL", code, height: body.height, maxHeight: body.maxHeight });
      }
      break;
    case "STORAGE_NODE_TOO_BIG":
      if (code && body.width != null && body.depth != null && body.maxWidth != null && body.maxDepth != null) {
        return spaceConflictText({
          reason: "TOO_BIG",
          code,
          width: body.width,
          depth: body.depth,
          maxWidth: body.maxWidth,
          maxDepth: body.maxDepth,
        });
      }
      break;
    case "STORAGE_LAYOUT_TOO_SMALL":
      if (body.nodeCodes?.length) return cutText(body.nodeCodes);
      break;
  }
  return getApiErrorMessage(error);
}

/** "Mặt bằng mới cắt mất A-01, A-02 và 3 vị trí khác". */
export function cutText(codes: string[]): string {
  const shown = codes.slice(0, 3).join(", ");
  const more = codes.length > 3 ? ` và ${codes.length - 3} vị trí khác` : "";
  return `Mặt bằng mới cắt mất ${shown}${more}. Dời hoặc thu nhỏ chúng trước.`;
}
