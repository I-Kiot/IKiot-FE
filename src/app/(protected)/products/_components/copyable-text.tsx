"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

/**
 * Chữ có nút copy hiện khi rê chuột. Có `href` thì chữ là link (vào trang chi tiết phiên bản).
 * Chỉ nút copy và link chặn click lan ra ngoài (ô nằm trong dòng bảng, click vào dòng là mở / đóng
 * dòng): bấm vào chữ thường vẫn mở / đóng dòng như trước.
 */
export function CopyableText({
  value,
  href,
  children,
  className,
  label,
}: {
  /** Chuỗi được chép; rỗng thì không hiện nút copy. */
  value: string | null | undefined;
  href?: string;
  /** Mặc định hiện chính `value`. */
  children?: ReactNode;
  className?: string;
  /** Tên trường trong thông báo, vd "Mã hàng". */
  label?: string;
}) {
  const text = value?.trim() ?? "";
  const content = children ?? (text || "-");

  async function copy(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
      toast.success(label ? `Đã sao chép ${label}` : "Đã sao chép");
    } catch {
      toast.error("Không sao chép được");
    }
  }

  return (
    <span
      className={cn(
        "group/copy inline-flex min-w-0 items-center gap-1",
        className,
      )}
    >
      {href ? (
        <Link
          href={href}
          className="truncate text-primary underline-offset-2 hover:underline"
          title="Mở trang chi tiết"
          onClick={(e) => e.stopPropagation()}
        >
          {content}
        </Link>
      ) : (
        <span className="truncate">{content}</span>
      )}
      {text && (
        <button
          type="button"
          onClick={copy}
          aria-label={label ? `Sao chép ${label}` : "Sao chép"}
          title="Sao chép"
          className="shrink-0 cursor-pointer rounded p-0.5 text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground focus-visible:opacity-100 group-hover/copy:opacity-100"
        >
          <Copy className="size-3.5" />
        </button>
      )}
    </span>
  );
}
