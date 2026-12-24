"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

import type { RackModel } from "./scene-model";

const POST = 0.06;
const BEAM = 0.05;

/** Khung kệ: cột đứng ở ranh khoang và dầm ở cao độ từng tầng, gộp mọi kệ vào hai InstancedMesh. */
export function RackFrame({ racks }: { racks: RackModel[] }) {
  const invalidate = useThree((s) => s.invalidate);
  const postsRef = useRef<THREE.InstancedMesh>(null);
  const beamsRef = useRef<THREE.InstancedMesh>(null);

  const { posts, beams } = useMemo(() => {
    const posts: THREE.Matrix4[] = [];
    const beams: THREE.Matrix4[] = [];
    const tmp = new THREE.Matrix4();
    for (const r of racks) {
      const { spec } = r;
      // Một cột / dầm là hộp đơn vị đặt trong khung kệ rồi nhân ma trận kệ.
      const put = (out: THREE.Matrix4[], cx: number, cy: number, cz: number, sx: number, sy: number, sz: number) => {
        tmp.compose(new THREE.Vector3(cx, cy, cz), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz));
        out.push(new THREE.Matrix4().multiplyMatrices(r.matrix, tmp));
      };
      for (let k = 0; k <= spec.sides; k++) {
        const z = Math.min(k * spec.depth, r.depth);
        for (let i = 0; i <= spec.bays; i++) {
          put(posts, i * spec.bayWidth, r.height / 2, z, POST, r.height, POST);
        }
        let h = 0;
        for (let l = 0; l <= spec.levels; l++) {
          put(beams, r.width / 2, h, z, r.width, BEAM, BEAM);
          h += spec.levelHeights[l] ?? 0;
        }
      }
    }
    return { posts, beams };
  }, [racks]);

  useLayoutEffect(() => {
    posts.forEach((m, i) => postsRef.current?.setMatrixAt(i, m));
    beams.forEach((m, i) => beamsRef.current?.setMatrixAt(i, m));
    for (const mesh of [postsRef.current, beamsRef.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    invalidate();
  }, [posts, beams, invalidate]);

  if (racks.length === 0) return null;
  return (
    <>
      <instancedMesh key={`p${posts.length}`} ref={postsRef} args={[undefined, undefined, posts.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#475569" />
      </instancedMesh>
      <instancedMesh key={`b${beams.length}`} ref={beamsRef} args={[undefined, undefined, beams.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#f59e0b" />
      </instancedMesh>
    </>
  );
}
