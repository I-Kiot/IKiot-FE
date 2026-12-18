"use client";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import type { InvoiceLineComponent } from "@/types/invoice";

/** Tên món con kèm SKU; thiếu cái nào thì bỏ cái đó. */
export function componentTitle(component: InvoiceLineComponent): string {
  const { productName, sku } = component;
  if (productName && sku) return `${productName} (${sku})`;
  return productName ?? sku ?? "-";
}

/**
 * Chi tiết combo của một dòng hoá đơn: bấm mở ra từng món bên trong, món nào đã có serial thì hiện serial.
 * Dùng ở bảng hoá đơn và trang khách xem hoá đơn, nên không phụ thuộc kiểu của bảng nào.
 */
export function ComboComponentsAccordion({
  components,
}: {
  components: readonly InvoiceLineComponent[];
}) {
  if (components.length === 0) return null;
  return (
    <Accordion type="single" collapsible className="mt-1 max-w-md">
      <AccordionItem value="components" className="border-b-0">
        <AccordionTrigger className="py-1 text-xs font-normal text-muted-foreground">
          Gồm {components.length} sản phẩm trong combo
        </AccordionTrigger>
        <AccordionContent className="pb-1">
          <ul className="space-y-1.5 border-l pl-3">
            {components.map((component) => (
              <li key={component.id} className="text-xs font-normal">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-foreground">{componentTitle(component)}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    x{Math.abs(component.quantity)}
                  </span>
                </div>
                {component.serials.length > 0 && (
                  <div className="mt-0.5 text-muted-foreground">
                    Serial:{" "}
                    <span className="font-mono">
                      {component.serials.map((serial) => serial.serialCode).join(", ")}
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
