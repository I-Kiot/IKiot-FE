"use client";

import { useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import { useCursor } from "@react-three/drei";

import type { NodeOccupancy, StorageNodeDto } from "@/types/warehouse-layout";
import { BIN_COLORS, fillColor, rootFrame } from "./scene-model";
import * as THREE from "three";

const STYLE: Record<string, { color: string; opacity: number; y: number }> = {
  AREA: { color: "#93c5fd", opacity: 0.3, y: 0.004 },
  AISLE: { color: "#e2e8f0", opacity: 0.6, y: 0.006 },
  FLOOR_ZONE: { color: "#fcd34d", opacity: 0.55, y: 0.008 },
  DISPLAY_ZONE: { color: "#c4b5fd", opacity: 0.55, y: 0.008 },
};

interface Props {
  zones: StorageNodeDto[];
  occupancy: Map<string, NodeOccupancy>;
  highlightIds?: ReadonlySet<string>;
  onSelect?: (nodeId: string) => void;
}

/** Vùng trên sàn là mặt phẳng tô màu; vùng chứa hàng có thêm khối cao theo số lượng. */
export function ZonePlanes({ zones, occupancy, highlightIds, onSelect }: Props) {
  return (
    <>
      {zones.map((z) => (
        <ZonePlane key={z.id} zone={z} occ={occupancy.get(z.id)} lit={highlightIds?.has(z.id) ?? false} onSelect={onSelect} />
      ))}
    </>
  );
}

function ZonePlane({
  zone,
  occ,
  lit,
  onSelect,
}: {
  zone: StorageNodeDto;
  occ: NodeOccupancy | undefined;
  lit: boolean;
  onSelect?: (nodeId: string) => void;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const [hover, setHover] = useState(false);
  useCursor(hover);
  const style = STYLE[zone.type] ?? STYLE.AREA;
  const holds = zone.type === "FLOOR_ZONE" || zone.type === "DISPLAY_ZONE";

  // Tách ma trận khung thành vị trí / góc để đặt lên group.
  const pose = useMemo(() => {
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    rootFrame(zone, zone.width, zone.depth).decompose(p, q, new THREE.Vector3());
    return { p, q };
  }, [zone]);

  const count = occ?.unitCount ?? 0;
  const maxH = Math.max(zone.height || 1.5, 0.3);
  const stackH = Math.min(maxH, 0.2 + count * 0.1);

  return (
    <group position={pose.p} quaternion={pose.q}>
      <mesh
        position={[zone.width / 2, style.y, zone.depth / 2]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect?.(zone.id);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
          invalidate();
        }}
        onPointerOut={() => {
          setHover(false);
          invalidate();
        }}
      >
        <planeGeometry args={[zone.width, zone.depth]} />
        <meshStandardMaterial
          color={lit ? BIN_COLORS.highlight : hover ? BIN_COLORS.hover : style.color}
          transparent
          opacity={lit || hover ? 0.75 : style.opacity}
          depthWrite={false}
        />
      </mesh>
      {holds && count > 0 ? (
        <mesh position={[zone.width / 2, stackH / 2, zone.depth / 2]} raycast={() => null}>
          <boxGeometry args={[zone.width * 0.8, stackH, zone.depth * 0.8]} />
          <meshStandardMaterial color={occ?.fill == null ? BIN_COLORS.low : fillColor(occ)} />
        </mesh>
      ) : null}
      {holds && (occ?.damagedCount ?? 0) > 0 ? (
        <mesh position={[zone.width / 2, stackH + 0.12, zone.depth / 2]} raycast={() => null}>
          <boxGeometry args={[0.18, 0.18, 0.18]} />
          <meshBasicMaterial color={BIN_COLORS.damaged} />
        </mesh>
      ) : null}
    </group>
  );
}
