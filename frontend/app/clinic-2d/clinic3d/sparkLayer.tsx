"use client";

/**
 * sparkLayer.tsx — lớp Gaussian splat TUY CHON, tach chunk lazy (R3F)
 * ====================================================================
 * Lane spark-split: component nay TRUOC DAY nam o cuoi cameraRig.tsx kem
 * static import { SparkRenderer, SplatMesh } "@sparkjsdev/spark". Package
 * spark (~2,8MB raw / ~983KB gzip tren dist, do truc tiep — SPARK.md muc 0)
 * vi the bi keo vao chunk ClinicScene ngay ca khi enabled=false.
 *
 * File nay chi chua: contract + effect dynamic import. @sparkjsdev/spark
 * KHONG duoc import tinh o day (webpack tach chunk rieng, chi tai khi
 * enabled=true that). enabled=false -> return null ngay, khong import,
 * khong fetch .spz, khong tao object.
 *
 * API spark da xac minh (SPARK.md muc 1-3): SparkRenderer({renderer: gl})
 * la THREE.Mesh them bang <primitive>; SplatMesh({url, onLoad});
 * SplatMeshOptions KHONG co onError — loi tai/decode bat qua
 * mesh.initialized.catch(...); dispose() tren ca hai.
 */

import { useEffect, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";

export const DEFAULT_SPLAT_URL = "/clinic3d/splats.spz";

export interface SparkLayerProps {
  /**
   * Chi bat khi file splat THAT da nam o public/clinic3d/ (mac dinh
   * /clinic3d/splats.spz). Chua co file thi PHAI de false — khi do
   * component render null ngay va khong tai module spark.
   */
  enabled: boolean;
  url?: string;
  /** Vi tri dat splat trong world (m). Mac dinh tam san [0, 0, 0]. */
  position?: [number, number, number];
  /** Goi dung MOT lan khi tao/load splat loi; layer tu render null sau do. */
  onError?: (error: unknown) => void;
  onLoad?: () => void;
  /** Alias cua onLoad theo hop dong root chot (goi khi splat tai xong). */
  onReady?: () => void;
}

/** Kieu toi thieu cho objects lazy-load (tranh import tinh @sparkjsdev/spark). */
interface LoadedSparkObjects {
  renderer: { dispose: () => void };
  mesh: { dispose: () => void; position: { set: (x: number, y: number, z: number) => void }; initialized: Promise<unknown> };
}

export function SparkLayer({
  enabled,
  url = DEFAULT_SPLAT_URL,
  position = [0, 0, 0],
  onError,
  onLoad,
  onReady,
}: SparkLayerProps) {
  const gl = useThree((s) => s.gl);
  // D3 (PERF-OPT 4.2 / SPARK.md muc 4): SparkRenderer ban onDirty khi sort/LoD
  // xong; noi vao invalidate() de demand xin them mot frame. onDirty khong tu
  // ve vi duoc goi nhieu lan/frame — invalidate() cua R3F tu gop lai (idempotent).
  const invalidate = useThree((s) => s.invalidate);
  const [objs, setObjs] = useState<LoadedSparkObjects | null>(null);
  const [failed, setFailed] = useState(false);
  const errorReportedRef = useRef(false);

  // Callbacks moi nhat, tranh stale closure trong effect tai async.
  const callbacksRef = useRef({ onError, onLoad, onReady });
  useEffect(() => { callbacksRef.current = { onError, onLoad, onReady }; });

  useEffect(() => {
    if (!enabled) return;

    errorReportedRef.current = false;
    setFailed(false);
    setObjs(null);

    let disposed = false;
    let renderer: LoadedSparkObjects["renderer"] | undefined;
    let mesh: LoadedSparkObjects["mesh"] | undefined;

    const disposeAll = () => {
      // Audit vòng53(b): moi object chi dispose MOT lan. Truoc day fail() dispose roi
      // cleanup unmount dispose lai (double-dispose) va nhanh disposed sau await cung vay.
      // Lay ra + xoa ref truoc khi dispose de lan goi sau la no-op.
      const pendingMesh = mesh;
      const pendingRenderer = renderer;
      mesh = undefined;
      renderer = undefined;
      try {
        pendingMesh?.dispose();
      } catch {
        /* dispose lang — khong vo cay scene khi unmount */
      }
      try {
        pendingRenderer?.dispose();
      } catch {
        /* nhu tren */
      }
    };

    const fail = (error: unknown) => {
      if (disposed || errorReportedRef.current) return;
      errorReportedRef.current = true;
      setFailed(true);
      setObjs(null);
      disposeAll(); // tránh giữ GPU resource khi load/decode fail (mesh+renderer lại tải lần sau nếu enabled bật lại)
      callbacksRef.current.onError?.(error);
    };

    void (async () => {
      try {
        // Dynamic import TRONG effect: webpack tach chunk spark rieng,
        // chi tai khi enabled=true that (khong tai khi render null).
        const { SparkRenderer, SplatMesh } = await import("@sparkjsdev/spark");
        if (disposed) return;

        const sparkRenderer = new SparkRenderer({ renderer: gl, onDirty: () => invalidate() });
        const splatMesh = new SplatMesh({
          url,
          onLoad: () => {
            if (!disposed) {
              callbacksRef.current.onLoad?.();
              callbacksRef.current.onReady?.();
            }
          },
        });
        renderer = sparkRenderer;
        mesh = splatMesh;
        splatMesh.position.set(position[0], position[1], position[2]);

        // SplatMeshOptions khong co onError: bat loi tai/decode qua
        // promise `initialized` (404 khi chua co file splat cung roi vao day).
        splatMesh.initialized.catch(fail);

        if (disposed) {
          disposeAll();
          return;
        }
        setObjs({ renderer: sparkRenderer, mesh: splatMesh });
      } catch (error) {
        // Import fail hoac constructor throw: fail() tu chan khi disposed.
        fail(error);
      }
    })();

    return () => {
      disposed = true;
      disposeAll();
    };
    // position doc tai thoi diem bat layer; muon doi cho thi tat/bat lai.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, gl, url, invalidate]);

  if (!enabled || failed || !objs) return null;
  return (
    <>
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <primitive object={objs.renderer as any} />
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <primitive object={objs.mesh as any} />
    </>
  );
}

/** Alias theo hop dong root chot — hai ten cung mot component. */
export const SparkSplat = SparkLayer;
