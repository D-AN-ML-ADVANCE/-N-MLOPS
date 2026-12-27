"use client";

import type { RefObject } from "react";
import type { RouteResult } from "@/lib/clinic2d-data";
import type { ClinicMode } from "./controls";

export type ModeRequestReason = "key1" | "key2" | "escape" | "home" | "button" | "stepper";

export interface ClinicSceneHandle {
  flyToRoom(roomId: string, opts?: { instant?: boolean }): void;
  enterWalk(): void;
  respawnAtOrigin(): void;
  goHomeOverview(): void;
  orbitStep(deltaDeg: number): void;
  dollyBy(factor: number): void;
  setTouchMove(v: { forward: number; strafe: number }): void;
  setTouchTurn(v: -1 | 0 | 1): void;
  focusWrapper(): void;
}

export interface ClinicSceneProps {
  selectedId: string;
  matchIds: ReadonlySet<string>;
  filtering: boolean;
  route: RouteResult | null;
  showRoute: boolean;
  mode: ClinicMode;
  reducedMotion: boolean;
  initialRoomId: string | null;
  journeyWalkActive: boolean;
  routeFromRoomId: string | null;
  /** Localized "long wait" label drawn on the 3D room label atlas. */
  longWaitLabel: string;
  /** Active UI locale: room sprite lines and the 5 area signs follow it (v125). */
  locale?: string;
  wrapperRef: RefObject<HTMLDivElement | null>;
  onSelectRoom(id: string, source: "mesh" | "keyboard"): void;
  onModeChange(mode: ClinicMode, reason?: ModeRequestReason): void;
  onZoomLimitChange(limits: { atMin: boolean; atMax: boolean }): void;
  announce(msg: string): void;
  onReady(): void;
  onError(error: unknown): void;
  /** The GPU context was lost; the scene is attempting to recover. */
  onContextLost?(): void;
  /** The GPU context came back and rendering can resume. */
  onContextRestored?(): void;
}
