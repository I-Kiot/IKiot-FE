"use client";

import Link from "next/link";
import { ArrowRight, Play, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DotPattern } from "@/components/dot-pattern";
import { useLandingSession } from "../hooks/use-landing-session";

export function HeroSection() {
  const { user, homeHref } = useLandingSession();
  return (
    <section
      id="hero"
      className="relative flex min-h-[calc(100svh-4rem)] items-center overflow-hidden bg-gradient-to-b from-background to-background/80 py-24 sm:py-32"
    >
      <div className="absolute inset-0">
        <DotPattern className="opacity-100" size="md" fadeStyle="ellipse" />
      </div>

      <div className="container mx-auto px-4 sm:px-6 lg:px-8 relative">
        <div className="mx-auto max-w-5xl text-center">
          <div className="mb-8 flex justify-center">
            <Badge variant="outline" className="px-4 py-2 border-foreground">
              <Star className="w-3 h-3 mr-2 fill-current" />
              iKiot - Giải pháp Quản lý Chuỗi Cửa hàng thế hệ mới
              <ArrowRight className="w-3 h-3 ml-2" />
            </Badge>
          </div>

          <h1 className="mb-6 text-5xl font-bold tracking-tight sm:text-7xl lg:text-8xl">
            Thiết lập chuỗi cửa hàng nhanh gọn, chi phí tối ưu
          </h1>

          <p className="mx-auto mb-10 max-w-4xl text-xl leading-relaxed text-muted-foreground sm:text-2xl">
            Đồng bộ hóa bán hàng POS, quản lý tồn kho real-time giữa các chi
            nhánh, theo dõi đơn hàng từ lúc đặt đến khi giao tận tay khách và
            báo cáo doanh thu trực quan.
          </p>

          <div className="flex flex-col gap-4 sm:flex-row sm:justify-center">
            <Button size="lg" className="text-base cursor-pointer" asChild>
              <Link href={user ? homeHref : "/sign-up"}>
                {user ? "Vào trang quản lý" : "Bắt đầu dùng thử"}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="text-base cursor-pointer"
              asChild
            >
              <a href="#features">
                <Play className="mr-2 h-4 w-4" />
                Khám phá tính năng
              </a>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
