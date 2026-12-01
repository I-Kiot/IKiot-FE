import { ProductsProvider } from "./_context/products-provider";
import { ProductsDialogs } from "./_components/dialogs/products-dialogs";
import { ProductsScreenPage } from "./_components/products-screen-page";
import { PRODUCTS_SCREEN } from "./_constants/product-screen";

// Provider (danh sách hàng hoá, chỉ mục SKU, thương hiệu, danh mục...) chỉ bọc trang danh sách, không bọc
// layout: trang chi tiết phiên bản `[productId]/items/[itemId]` không cần những dữ liệu đó.
export default function ProductsPage() {
  return (
    <ProductsProvider screen={PRODUCTS_SCREEN}>
      <ProductsScreenPage />
      <ProductsDialogs />
    </ProductsProvider>
  );
}
