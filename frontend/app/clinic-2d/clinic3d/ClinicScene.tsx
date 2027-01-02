"use client";

import Link from "next/link";
import { Component, type ReactNode, type RefObject } from "react";
import { useI18n } from "@/lib/i18n";
import type { RouteResult } from "@/lib/clinic2d-data";
import type { ClinicMode } from "./controls";

export type ModeRequestReason = "key1" | "key2" | "escape" | "home" | "button" | "stepper";

export interface ClinicSceneHandle {
  flyToRoom(roomId: string, opts?: { instant?: boolean }): void;
  enterWalk(): void;
  respawnAtOrigin(): void;
  goHomeOverview(exterior?:boolean): void;
  orbitStep(deltaDeg: number): void;
  dollyBy(factor: number): void;
  setTouchMove(v: { forward: number; strafe: number }): void;
  setTouchTurn(v: -1 | 0 | 1): void;
  focusWrapper(): void;
}

export interface ClinicSceneProps {
  level: import('./levels').LevelState;
  preferences: import('../MapSettings').Preferences;
  exterior:boolean;
  night:boolean;
  climate:ReturnType<typeof import('../WeatherBar').climate>;
  weather:import('../WeatherBar').WeatherKind;
  reached: boolean;
  seated: boolean;
  wheelchair: boolean;
  target:import('./furnitureSpec').FurnitureObject|null;
  onTarget(item:import('./furnitureSpec').FurnitureObject|null):void;
  selectedId: string;
  matchIds: ReadonlySet<string>;
  filtering: boolean;
  route: RouteResult | null;
  showRoute: boolean;
  mode: ClinicMode;
  speed: 1 | 3 | 5;
  preview?: { narrow: boolean; station: "kiosk" | "counter" | "waiting" | "chair" | "ambulance" | "locker" } | { station: "inside" | "outside"; roomId: string };
  busyRooms: ReadonlySet<string>;
  lines: readonly import('../LiveBoard').BoardLine[];
  boardState:'loading'|'failed'|'ready';
  calls: readonly { code: string; token: number; department?:string }[];
  doorOpen: boolean;
  onClear:(id:string)=>void;
  allowed:(id:string)=>boolean;
  wingOpen:string;
  wingReady:(code:string)=>void;
  onWing:(code:string)=>void;
  onWardSeat:(code:string, number:number)=>void;
  values:Record<string,boolean>;
  onItem:(id:string)=>void;
  onDoor(id: string, exiting: boolean): void;
  onAsset(item: import("./furnitureSpec").FurnitureObject): void;
  reducedMotion: boolean;
  initialRoomId: string | null;
  journeyWalkActive: boolean;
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

export class SceneBoundary extends Component<
  { onError: (error: unknown) => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    this.props.onError(error);
  }

  render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

export function ClassicMapLink({ selectedId }: { selectedId: string }) {
  const { t } = useI18n();
  return (
    <Link
      href={`/clinic-2d/classic?room=${encodeURIComponent(selectedId)}`}
      prefetch={false}
      className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
    >
      {t("clinic.map2dLabel")}
    </Link>
  );
}
