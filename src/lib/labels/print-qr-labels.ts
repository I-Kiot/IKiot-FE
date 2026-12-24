import QRCode from "qrcode";

/** Một nhãn: QR mã hoá `code`, kèm dòng tên và dòng phụ. */
export interface QrLabel {
  /** Mã hiện trên nhãn và được mã hoá vào QR (serial hoặc mã ô). */
  code: string;
  title?: string | null;
  subtitle?: string | null;
}

export type QrLabelLayout = "label-50x30" | "a4-3x8";

const escapeHtml = (value: string | null | undefined) =>
  (value ?? "").replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

/** Sinh SVG của QR; bỏ phần khai báo XML đầu để nhúng thẳng vào HTML. */
async function qrSvg(code: string): Promise<string> {
  const svg = await QRCode.toString(code, { type: "svg", margin: 0 });
  return svg.replace(/<\?xml[^>]*\?>/, "");
}

function labelHtml(label: QrLabel, svg: string): string {
  return `<div class="label">
    <div class="qr">${svg}</div>
    <div class="text">
      <div class="code">${escapeHtml(label.code)}</div>
      ${label.title ? `<div class="title">${escapeHtml(label.title)}</div>` : ""}
      ${label.subtitle ? `<div class="sub">${escapeHtml(label.subtitle)}</div>` : ""}
    </div>
  </div>`;
}

const BASE_STYLE = `
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Inter', Arial, sans-serif; color: #000; }
  .label { display: flex; align-items: center; gap: 1.5mm; overflow: hidden; }
  .qr { flex: none; }
  .qr svg { display: block; width: 100%; height: 100%; }
  .text { min-width: 0; flex: 1; line-height: 1.2; }
  .code { font-family: 'Courier New', monospace; font-weight: bold; word-break: break-all; }
  .title { overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .sub { color: #333; }
`;

// Khổ 50x30 mm: mỗi nhãn một trang.
const STYLE_LABEL = `
  @page { size: 50mm 30mm; margin: 0; }
  .label { width: 50mm; height: 30mm; padding: 2mm; page-break-after: always; break-after: page; }
  .label:last-child { page-break-after: auto; break-after: auto; }
  .qr { width: 22mm; height: 22mm; }
  .code { font-size: 8pt; }
  .title { font-size: 7pt; }
  .sub { font-size: 6.5pt; }
`;

// A4 3 cột x 8 hàng: mỗi nhãn 70x37 mm.
const STYLE_A4 = `
  @page { size: A4; margin: 0; }
  .sheet { display: grid; grid-template-columns: repeat(3, 70mm); grid-auto-rows: 37mm; page-break-after: always; break-after: page; }
  .sheet:last-child { page-break-after: auto; break-after: auto; }
  .label { width: 70mm; height: 37mm; padding: 3mm; }
  .qr { width: 26mm; height: 26mm; }
  .code { font-size: 9pt; }
  .title { font-size: 8pt; }
  .sub { font-size: 7.5pt; }
`;

const A4_PER_PAGE = 24;

/**
 * In nhãn QR cho chiếc hoặc ô kho. Trả false nếu trình duyệt chặn cửa sổ mới hoặc không có nhãn.
 * Mọi chuỗi đều được escape.
 */
export async function printQrLabels(
  labels: QrLabel[],
  options: { layout?: QrLabelLayout; title?: string } = {},
): Promise<boolean> {
  if (labels.length === 0) return false;
  const layout = options.layout ?? "label-50x30";
  // Mở cửa sổ trước khi chờ sinh QR để không bị chặn popup.
  const win = window.open("", "_blank");
  if (!win) return false;

  try {
    const items = await Promise.all(labels.map(async (label) => labelHtml(label, await qrSvg(label.code))));
    let body: string;
    if (layout === "a4-3x8") {
      const sheets: string[] = [];
      for (let i = 0; i < items.length; i += A4_PER_PAGE) {
        sheets.push(`<div class="sheet">${items.slice(i, i + A4_PER_PAGE).join("")}</div>`);
      }
      body = sheets.join("");
    } else {
      body = items.join("");
    }

    win.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(options.title ?? "Nhãn QR")}</title>
    <style>${BASE_STYLE}${layout === "a4-3x8" ? STYLE_A4 : STYLE_LABEL}</style>
  </head>
  <body>${body}
    <script>window.onload = function () { window.print(); window.close(); };</script>
  </body>
</html>`);
    win.document.close();
    return true;
  } catch {
    win.close();
    return false;
  }
}
