import { ProductItemDetailScreen } from "../../../../products/_components/item-detail/product-item-detail-screen";
import { COMBOS_SCREEN } from "../../../../products/_constants/product-screen";

// Server component: chỉ chuyển id trên URL cho màn (client) bên dưới.
export default async function ProductItemDetailPage({
  params,
}: {
  params: Promise<{ productId: string; itemId: string }>;
}) {
  const { productId, itemId } = await params;
  return (
    <ProductItemDetailScreen
      screen={COMBOS_SCREEN}
      productId={productId}
      itemId={itemId}
    />
  );
}
