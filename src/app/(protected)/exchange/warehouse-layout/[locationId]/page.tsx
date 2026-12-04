import { Suspense } from "react";

import { LayoutWorkspace } from "../_components/layout-workspace";

export default async function WarehouseLayoutDetailPage({ params }: { params: Promise<{ locationId: string }> }) {
  const { locationId } = await params;
  return (
    // Suspense cho `useSearchParams` (đọc `?type=`).
    <Suspense fallback={null}>
      <LayoutWorkspace locationId={locationId} />
    </Suspense>
  );
}
