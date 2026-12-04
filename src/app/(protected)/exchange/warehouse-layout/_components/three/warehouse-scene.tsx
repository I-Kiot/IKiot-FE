"use client";

import { useEffect, useMemo } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Bounds, OrbitControls, useBounds } from "@react-three/drei";
import * as THREE from "three";

import type { NodeOccupancy, StorageNodeDto } from "@/types/warehouse-layout";
import { BinInstances } from "./bin-instances";
import { RackFrame } from "./rack-frame";
import { buildSceneModel, type SceneModel } from "./scene-model";
import { ZonePlanes } from "./zone-plane";

export interface WarehouseSceneProps {
  /** Kích thước mặt bằng (m). */
  layout: { width: number; depth: number; height: number; gridStep?: number };
  nodes: StorageNodeDto[];
  occupancy: NodeOccupancy[];
  selectedNodeId?: string | null;
  onSelect?: (nodeId: string) => void;
  onHover?: (nodeId: string | null) => void;
  /** Node sáng lên, các ô khác mờ đi. */
  highlightIds?: ReadonlySet<string>;
  /** Camera bay tới các node này; rỗng thì nhìn toàn kho. */
  focusNodeIds?: readonly string[];
}

/** Sàn + lưới theo kích thước mặt bằng. */
function Floor({ width, depth, step }: { width: number; depth: number; step: number }) {
  const grid = useMemo(() => {
    // Giới hạn số đường lưới để không quá dày.
    let s = step > 0 ? step : 1;
    while ((width / s + depth / s) * 2 > 400) s *= 2;
    const pts: number[] = [];
    for (let x = 0; x <= width + 1e-6; x += s) pts.push(x, 0, 0, x, 0, depth);
    for (let z = 0; z <= depth + 1e-6; z += s) pts.push(0, 0, z, width, 0, z);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, [width, depth, step]);
  useEffect(() => () => grid.dispose(), [grid]);

  return (
    <group>
      <mesh position={[width / 2, -0.002, depth / 2]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      <lineSegments geometry={grid} position={[0, 0.001, 0]} raycast={() => null}>
        <lineBasicMaterial color="#cbd5e1" />
      </lineSegments>
    </group>
  );
}

/** Viền hộp quanh node đang chọn. */
function SelectionOutline({ model, nodeId }: { model: SceneModel; nodeId?: string | null }) {
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), []);
  useEffect(() => () => edges.dispose(), [edges]);
  const pose = useMemo(() => {
    const m = nodeId ? model.boxMatrix.get(nodeId) : undefined;
    if (!m) return null;
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    m.decompose(p, q, s);
    return { p, q, s: s.multiplyScalar(1.03) };
  }, [model, nodeId]);
  if (!pose) return null;
  return (
    <lineSegments geometry={edges} position={pose.p} quaternion={pose.q} scale={pose.s} raycast={() => null}>
      <lineBasicMaterial color="#2563eb" />
    </lineSegments>
  );
}

/** Bay camera: tới các node cần tìm, hoặc toàn kho khi không có. */
function FitController({
  model,
  layout,
  focusNodeIds,
}: {
  model: SceneModel;
  layout: WarehouseSceneProps["layout"];
  focusNodeIds?: readonly string[];
}) {
  const bounds = useBounds();
  const invalidate = useThree((s) => s.invalidate);
  const focusKey = focusNodeIds?.join("|") ?? "";
  useEffect(() => {
    const box = new THREE.Box3();
    const unit = new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5));
    for (const id of focusKey ? focusKey.split("|") : []) {
      const m = model.boxMatrix.get(id);
      if (m) box.union(unit.clone().applyMatrix4(m));
    }
    if (box.isEmpty()) box.set(new THREE.Vector3(0, 0, 0), new THREE.Vector3(layout.width, layout.height, layout.depth));
    bounds.refresh(box).clip().fit();
    invalidate();
    // Chỉ bay khi đổi mục tiêu hoặc kích thước mặt bằng, không bay lại mỗi lần dữ liệu đổi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, layout.width, layout.depth, layout.height]);
  return null;
}

/** Cảnh 3D kho: sàn, khung kệ, ô theo độ đầy, vùng trên sàn. Chỉ để xem, không sửa. */
export default function WarehouseScene({
  layout,
  nodes,
  occupancy,
  selectedNodeId,
  onSelect,
  onHover,
  highlightIds,
  focusNodeIds,
}: WarehouseSceneProps) {
  const model = useMemo(() => buildSceneModel(nodes), [nodes]);
  const occMap = useMemo(() => new Map(occupancy.map((o) => [o.nodeId, o])), [occupancy]);
  const { width, depth, height } = layout;
  const reach = Math.max(width, depth);

  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 2]}
      camera={{ position: [width / 2 + reach * 0.7, Math.max(height, reach * 0.6), depth / 2 + reach * 0.9], fov: 45, near: 0.1, far: reach * 10 }}
      onPointerMissed={() => {}}
    >
      <color attach="background" args={["#eef2f7"]} />
      <ambientLight intensity={0.9} />
      <directionalLight position={[width, height * 3, depth * 0.2]} intensity={1.4} />
      <Bounds margin={1.25}>
        <FitController model={model} layout={layout} focusNodeIds={focusNodeIds} />
        <Floor width={width} depth={depth} step={layout.gridStep ?? 1} />
        <ZonePlanes zones={model.zones} occupancy={occMap} highlightIds={highlightIds} onSelect={onSelect} />
        <RackFrame racks={model.racks} />
        <BinInstances bins={model.bins} occupancy={occMap} highlightIds={highlightIds} onSelect={onSelect} onHover={onHover} />
        <SelectionOutline model={model} nodeId={selectedNodeId} />
      </Bounds>
      <OrbitControls makeDefault target={[width / 2, 0, depth / 2]} maxPolarAngle={Math.PI / 2 - 0.02} enableDamping={false} />
    </Canvas>
  );
}
