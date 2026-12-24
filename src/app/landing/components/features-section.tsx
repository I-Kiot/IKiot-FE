"use client";

import {
  BarChart3,
  Zap,
  Users,
  ArrowRight,
  Package,
  Layout,
  UserCheck,
  Percent,
  RefreshCw,
  CreditCard,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Image3D } from "@/components/image-3d";
import { useLandingSession } from "../hooks/use-landing-session";

const firstGroupFeatures = [
  {
    icon: Package,
    title: "Quản lý sản phẩm",
    description:
      "Thông số thương hiệu, nhà cung cấp, bảo hành, VAT, giá mua/giá bán đầy đủ.",
  },
  {
    icon: RefreshCw,
    title: "Quản lý tồn kho",
    description:
      "Theo dõi tồn kho thực tế chi nhánh & kho tổng thời gian thực sau nhập/xuất hoặc bán hàng.",
  },
  {
    icon: Zap,
    title: "Bán hàng & POS",
    description:
      "POS quầy bán hàng tạo đơn nhanh, tính khuyến mãi, VAT & thanh toán linh hoạt.",
  },
  {
    icon: Layout,
    title: "Nhập xuất kho",
    description:
      "Theo dõi đơn nhập nhà cung cấp, xuất kho chi nhánh, chuyển kho và trạng thái đơn.",
  },
  {
    icon: CreditCard,
    title: "Quản lý gói dịch vụ",
    description:
      "Đăng ký các gói dịch vụ theo tháng/năm, thanh toán subscription và lịch sử đăng ký.",
  },
];

const secondGroupFeatures = [
  {
    icon: Users,
    title: "Quản lý khách hàng",
    description:
      "Lưu hồ sơ khách hàng, số điện thoại, email, lịch sử mua hàng, tổng chi tiêu chăm sóc tối ưu.",
  },
  {
    icon: UserCheck,
    title: "Nhân viên & Ca làm",
    description:
      "Quản lý thông tin nhân viên, phân ca làm việc, trạng thái làm việc tại từng chi nhánh.",
  },
  {
    icon: Percent,
    title: "Quản lý khuyến mãi",
    description:
      "Thiết lập chương trình giảm giá tự động theo sản phẩm hoặc chi nhánh linh hoạt.",
  },
  {
    icon: BarChart3,
    title: "Báo cáo & Thống kê",
    description:
      "Phân tích doanh thu, chi phí qua dashboard trực quan và xuất file báo cáo Excel.",
  },
];

export function FeaturesSection() {
  const { user, homeHref } = useLandingSession();
  return (
    <section id="features" className="py-24 sm:py-32 bg-muted/30">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center mb-16">
          <Badge variant="outline" className="mb-4">
            Hệ sinh thái tính năng
          </Badge>
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl mb-4">
            Đầy đủ mọi module cần thiết để quản trị chuỗi cửa hàng
          </h2>
          <p className="text-lg text-muted-foreground">
            iKiot tích hợp sẵn các công cụ quản lý bán lẻ mạnh mẽ giúp bạn kiểm
            soát toàn bộ chuỗi cửa hàng chỉ trên một nền tảng duy
            nhất.
          </p>
        </div>

        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-8 xl:gap-16 mb-24">
          <Image3D
            lightSrc="/quan-ly-ton-kho-1.jpg"
            darkSrc="/quan-ly-ton-kho-1.jpg"
            alt="Vận hành cửa hàng và tồn kho"
            direction="left"
          />
          <div className="space-y-6">
            <div className="space-y-4">
              <h3 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
                Quản lý vận hành & tồn kho thời gian thực
              </h3>
              <p className="text-muted-foreground text-base text-pretty">
                Tối ưu hóa các quy trình cốt lõi tại cửa hàng. Mọi giao dịch
                nhập, xuất, bán hàng đều được tự động đồng bộ hóa kho tức thì.
              </p>
            </div>

            <ul className="grid gap-4 sm:grid-cols-2">
              {firstGroupFeatures.map((feature, index) => (
                <li
                  key={index}
                  className="group hover:bg-accent/5 flex items-start gap-3 p-2 rounded-lg transition-colors"
                >
                  <div className="mt-0.5 flex shrink-0 items-center justify-center">
                    <feature.icon
                      className="size-5 text-primary"
                      aria-hidden="true"
                    />
                  </div>
                  <div>
                    <h3 className="text-foreground font-medium">
                      {feature.title}
                    </h3>
                    <p className="text-muted-foreground mt-1 text-sm">
                      {feature.description}
                    </p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="flex flex-col sm:flex-row gap-4 pe-4 pt-2">
              <Button size="lg" className="cursor-pointer" asChild>
                <a href={user ? homeHref : "/sign-up"} className="flex items-center">
                  {user ? "Vào trang quản lý" : "Dùng thử ngay"}
                  <ArrowRight className="ms-2 size-4" aria-hidden="true" />
                </a>
              </Button>
            </div>
          </div>
        </div>

        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-8 xl:gap-16 mb-24">
          <div className="space-y-6 order-2 lg:order-1">
            <div className="space-y-4">
              <h3 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
                Quản trị chuỗi, nhân viên & chăm sóc khách hàng
              </h3>
              <p className="text-muted-foreground text-base text-pretty">
                Kết nối toàn bộ nhân lực và giữ chân khách hàng. Theo dõi lịch
                sử mua hàng, chi tiêu và phân ca làm việc chi nhánh chuẩn xác.
              </p>
            </div>

            <ul className="grid gap-4 sm:grid-cols-2">
              {secondGroupFeatures.map((feature, index) => (
                <li
                  key={index}
                  className="group hover:bg-accent/5 flex items-start gap-3 p-2 rounded-lg transition-colors"
                >
                  <div className="mt-0.5 flex shrink-0 items-center justify-center">
                    <feature.icon
                      className="size-5 text-primary"
                      aria-hidden="true"
                    />
                  </div>
                  <div>
                    <h3 className="text-foreground font-medium">
                      {feature.title}
                    </h3>
                    <p className="text-muted-foreground mt-1 text-sm">
                      {feature.description}
                    </p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="flex flex-col sm:flex-row gap-4 pe-4 pt-2">
              <Button size="lg" className="cursor-pointer" asChild>
                <a href="#pricing" className="flex items-center">
                  Xem bảng giá gói
                  <ArrowRight className="ms-2 size-4" aria-hidden="true" />
                </a>
              </Button>
            </div>
          </div>

          <Image3D
            lightSrc="/bo-phan-cham-soc-khach-hang.jpg"
            darkSrc="/bo-phan-cham-soc-khach-hang.jpg"
            alt="Quản trị khách hàng và báo cáo"
            direction="right"
            className="order-1 lg:order-2"
          />
        </div>

      </div>
    </section>
  );
}
