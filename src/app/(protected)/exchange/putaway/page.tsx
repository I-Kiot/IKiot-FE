import { PageHeader } from "@/components/page-header";

// Trang cất hàng / đổi ô thật làm ở FE-10; hiện chỉ là route để menu không dẫn tới 404.
export default function PutawayPage() {
  return (
    <div className="flex flex-col gap-6 px-4 lg:px-6">
      <PageHeader
        breadcrumbs={[{ label: "Trang chủ", href: "/dashboard" }, { label: "Giao dịch" }, { label: "Cất hàng / đổi ô" }]}
        title="Cất hàng / đổi ô"
      />
      <p className="text-sm text-muted-foreground">Màn này đang được xây dựng.</p>
    </div>
  );
}
