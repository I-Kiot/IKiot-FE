"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

// Chân bảng cho thanh phân trang: hiển thị tại chỗ, ngay dưới bảng (không cố định ở đáy trang).
export function PageFooter({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div data-slot="page-footer" className={cn(className)}>
      {children}
    </div>
  );
}
