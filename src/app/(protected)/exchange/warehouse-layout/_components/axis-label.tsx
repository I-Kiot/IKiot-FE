import { EDGE_COLORS } from "./layout-geometry";

/**
 * Nhãn ô nhập kích thước: «Rộng…» / «Dài…» có chấm màu trùng màu cạnh tương ứng trên sơ đồ 2D / 3D,
 * nhãn khác giữ nguyên.
 */
export function AxisLabel({ label }: { label: string }) {
  const axis = /^Rộng/.test(label) ? "width" : /^Dài/.test(label) ? "length" : null;
  return (
    <>
      {axis ? <span className="inline-block size-2 shrink-0 rounded-full" style={{ backgroundColor: EDGE_COLORS[axis] }} /> : null}
      {label}
    </>
  );
}
