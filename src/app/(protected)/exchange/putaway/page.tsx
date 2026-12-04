import { PageHeader } from "@/components/page-header";
import { PutawayScanner } from "./_components/putaway-scanner";

export default function PutawayPage() {
  return (
    <div className="flex flex-col gap-4 px-4 lg:px-6">
      <PageHeader
        breadcrumbs={[{ label: "Trang chủ", href: "/dashboard" }, { label: "Giao dịch" }, { label: "Cất hàng / đổi ô" }]}
        title="Cất hàng / đổi ô"
        description="Quét mã ô rồi quét từng chiếc để cất vào ô hoặc đổi sang ô khác."
      />
      <PutawayScanner />
    </div>
  );
}
