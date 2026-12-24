import { ProductsProvider } from "../products/_context/products-provider";
import { ProductsDialogs } from "../products/_components/dialogs/products-dialogs";
import { ProductsScreenPage } from "../products/_components/products-screen-page";
import { COMBOS_SCREEN } from "../products/_constants/product-screen";

/** Màn combo dùng lại toàn bộ màn hàng hoá, chỉ khác bộ lọc / loại tạo mới (COMBOS_SCREEN). */
export default function CombosPage() {
  return (
    <ProductsProvider screen={COMBOS_SCREEN}>
      <ProductsScreenPage />
      <ProductsDialogs />
    </ProductsProvider>
  );
}
