"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useCursor } from "@react-three/drei";
import * as THREE from "three";

import type { NodeOccupancy } from "@/types/warehouse-layout";
import { BIN_COLORS, composeBox, fillColor, type BinModel } from "./scene-model";

interface Props {
  bins: BinModel[];
  occupancy: Map<string, NodeOccupancy>;
  highlightIds?: ReadonlySet<string>;
  onSelect?: (nodeId: string) => void;
  onHover?: (nodeId: string | null) => void;
}

// Thu nhỏ một chút để thấy khe giữa các ô.
const SHRINK = 0.92;
const HIGHLIGHT_GROW = 1.06;

/** Mọi ô (BIN) trong một InstancedMesh; màu theo độ đầy, hover / sáng / mờ đặt bằng màu từng thể hiện. */
export function BinInstances({ bins, occupancy, highlightIds, onSelect, onHover }: Props) {
  const invalidate = useThree((s) => s.invalidate);
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const markerRef = useRef<THREE.InstancedMesh>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  useCursor(hovered !== null);

  const dimOthers = !!highlightIds && highlightIds.size > 0;
  const color = useMemo(() => new THREE.Color(), []);

  // Các ô có hàng hỏng: chấm đỏ trên nóc ô.
  const damagedIdx = useMemo(
    () => bins.map((b, i) => ((occupancy.get(b.node.id)?.damagedCount ?? 0) > 0 ? i : -1)).filter((i) => i >= 0),
    [bins, occupancy],
  );

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    bins.forEach((b, i) => {
      const lit = highlightIds?.has(b.node.id) ?? false;
      mesh.setMatrixAt(i, lit ? composeBox(b.rack.matrix, b.box, HIGHLIGHT_GROW) : composeBox(b.rack.matrix, b.box, SHRINK));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
    invalidate();
  }, [bins, highlightIds, invalidate]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    bins.forEach((b, i) => {
      const id = b.node.id;
      if (highlightIds?.has(id)) color.set(BIN_COLORS.highlight);
      else if (i === hovered) color.set(BIN_COLORS.hover);
      else {
        color.set(fillColor(occupancy.get(id)));
        if (dimOthers) color.lerp(new THREE.Color(BIN_COLORS.dim), 0.8);
      }
      mesh.setColorAt(i, color);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    invalidate();
  }, [bins, occupancy, highlightIds, dimOthers, hovered, color, invalidate]);

  useLayoutEffect(() => {
    const mesh = markerRef.current;
    if (!mesh) return;
    damagedIdx.forEach((bi, i) => {
      const b = bins[bi];
      const s = 0.14;
      mesh.setMatrixAt(
        i,
        composeBox(b.rack.matrix, {
          x: b.box.x + b.box.w / 2 - s / 2,
          y: b.box.y + b.box.d / 2 - s / 2,
          z: b.box.z + b.box.h,
          w: s,
          d: s,
          h: s,
        }),
      );
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    invalidate();
  }, [bins, damagedIdx, invalidate]);

  const move = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const idx = e.instanceId ?? null;
    if (idx !== hovered) {
      setHovered(idx);
      onHover?.(idx === null ? null : (bins[idx]?.node.id ?? null));
    }
  };
  const leave = () => {
    setHovered(null);
    onHover?.(null);
  };

  if (bins.length === 0) return null;
  return (
    <>
      <instancedMesh
        key={`bin${bins.length}`}
        ref={meshRef}
        args={[undefined, undefined, bins.length]}
        frustumCulled={false}
        onPointerMove={move}
        onPointerOut={leave}
        onClick={(e) => {
          e.stopPropagation();
          const b = e.instanceId == null ? null : bins[e.instanceId];
          if (b) onSelect?.(b.node.id);
        }}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" />
      </instancedMesh>
      {damagedIdx.length > 0 ? (
        <instancedMesh key={`dmg${damagedIdx.length}`} ref={markerRef} args={[undefined, undefined, damagedIdx.length]} frustumCulled={false}>
          <boxGeometry args={[1, 1, 1]} />
          <meshBasicMaterial color={BIN_COLORS.damaged} />
        </instancedMesh>
      ) : null}
    </>
  );
}
