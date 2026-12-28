"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUp,
  BadgeCheck,
  BriefcaseMedical,
  Clock3,
  FlaskConical,
  HeartPulse,
  Hospital,
  MapPin,
  Minus,
  Monitor,
  Plus,
} from "lucide-react";
import {
  CLINIC_ROOMS,
  FLOOR_H,
  FLOOR_W,
  routeBetweenRooms,
} from "@/lib/clinic2d-data";
import type { ReceptionVisit, RoomSnapshot, RoomSummary } from "@/lib/rooms";
import styles from "./DispatchMap.module.css";

type Props = {
  snapshot: RoomSnapshot;
  blocked: boolean;
  source?: number;
  visit: ReceptionVisit | null;
  filter: ReactNode;
  serviceName: string;
  onChoose: (room: RoomSummary) => void;
  onChangeVisit: () => void;
};

// The compact diagram illustrates connections, not building coordinates.
// The full view uses the shared clinic geometry and corridor graph.
const zones = [
  {
    code: "P102",
    name: "Tim mạch",
    icon: HeartPulse,
    x: 6,
    y: 18,
    w: 246,
    h: 170,
    door: 204,
  },
  {
    code: "P101",
    name: "Nội tổng quát",
    icon: Hospital,
    x: 259,
    y: 18,
    w: 302,
    h: 170,
    door: 500,
  },
  {
    code: "P706",
    name: "Khám tổng quát",
    icon: Clock3,
    x: 568,
    y: 18,
    w: 246,
    h: 170,
    door: 602,
  },
  {
    code: "P202",
    name: "Xét nghiệm",
    icon: FlaskConical,
    x: 6,
    y: 234,
    w: 234,
    h: 108,
    door: 240,
  },
  {
    code: "P304",
    name: "Siêu âm",
    icon: Monitor,
    x: 590,
    y: 234,
    w: 224,
    h: 108,
    door: 590,
  },
  {
    code: "P405",
    name: "Nhà thuốc",
    icon: BriefcaseMedical,
    x: 590,
    y: 370,
    w: 224,
    h: 123,
    door: 590,
  },
];
const minutes = (r: RoomSummary) => Math.ceil(r.estimated_wait_minutes);

function Lobby() {
  return (
    <>
      <path
        d="M6 18V493H361 M459 493H814V18"
        fill="none"
        stroke="#a6b8ce"
        strokeWidth="7"
      />
      {[26, 187].map((x) => (
        <g key={x} transform={`translate(${x} 417)`}>
          <circle r="12" fill="#b6d4de" />
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <ellipse
              key={a}
              transform={`rotate(${a})`}
              cx="0"
              cy="-9"
              rx="6"
              ry="11"
              fill={a % 120 ? "#50a76e" : "#80c380"}
            />
          ))}
        </g>
      ))}
      {[376, 426].map((y) => (
        <g key={y} transform={`translate(50 ${y})`}>
          <rect x="0" y="16" width="114" height="6" rx="3" fill="#8ea6bc" />
          {[4, 42, 80].map((x) => (
            <g key={x} transform={`translate(${x} 0)`}>
              <rect
                width="31"
                height="29"
                rx="7"
                fill="#c7d6e5"
                stroke="#9cb0c4"
              />
              <rect
                y="19"
                width="31"
                height="11"
                rx="4"
                fill="#e2ebf4"
                stroke="#a4b8d1"
              />
            </g>
          ))}
        </g>
      ))}
      <text x="107" y="480" fontSize="19">
        Khu chờ
      </text>
      <path
        d="M303 398Q373 418 443 398V427Q373 449 303 427Z"
        fill="#e5ecf4"
        stroke="#96acc7"
        strokeWidth="2"
      />
      <path
        d="M303 398V389Q373 409 443 389V398Q373 418 303 398Z"
        fill="#bbcee3"
        stroke="#96acc7"
      />
      <rect
        x="382"
        y="371"
        width="32"
        height="22"
        rx="3"
        fill="#9fb4cb"
        stroke="#748ba8"
      />
      <path d="M398 393v7m-10 0h20" stroke="#748ba8" strokeWidth="4" />
      <text x="373" y="457" fontSize="21" fill="#174bc3">
        Quầy lễ tân
      </text>
      <text x="373" y="480" fontSize="19" fill="#174bc3">
        P203
      </text>
      <ArrowUp
        x={393}
        y={484}
        width={34}
        height={34}
        color="#058458"
        strokeWidth={4}
      />
      <text x="410" y="537" fontSize="18">
        Lối vào
      </text>
    </>
  );
}

export default function DispatchMap({
  snapshot,
  blocked,
  source,
  visit,
  filter,
  serviceName,
  onChoose,
  onChangeVisit,
}: Props) {
  const [selection, select] = useState<number>();
  const [overview, setOverview] = useState<boolean>();
  const [zoom, setZoom] = useState(1);
  const viewport = useRef<HTMLDivElement>(null);

  function changeZoom(next: number) {
    const panel = viewport.current;
    if (!panel) return;
    const x = (panel.scrollLeft + panel.clientWidth / 2) / panel.scrollWidth;
    const y = (panel.scrollTop + panel.clientHeight / 2) / panel.scrollHeight;
    setZoom(next);
    requestAnimationFrame(() => {
      if (panel !== viewport.current) return;
      panel.scrollLeft = next === 1 ? 0 : x * panel.scrollWidth - panel.clientWidth / 2;
      panel.scrollTop = next === 1 ? 0 : y * panel.scrollHeight - panel.clientHeight / 2;
    });
  }
  const choices = snapshot.eligible_rooms.filter((r) => r.room_id !== source);
  const best =
    choices.find((r) => r.code === snapshot.recommended_room_code) ??
    choices[0];
  const selected =
    selection == null ? best : choices.find((r) => r.room_id === selection);
  const code = selected?.code.toUpperCase();
  const zone = zones.find((z) => z.code === code);
  const full = overview ?? (!!code && !zone);
  const byCode = new Map(choices.map((r) => [r.code.toUpperCase(), r]));
  const route = code ? routeBetweenRooms("p203", code.toLowerCase()) : null;
  const saving =
    selected && choices.length > 1
      ? Math.min(...choices.filter((r) => r !== selected).map(minutes)) -
        minutes(selected)
      : 0;
  function pick(r: RoomSummary) {
    select(r.room_id);
    if (!zones.some((z) => z.code === r.code.toUpperCase())) setOverview(true);
  }
  function controls(r?: RoomSummary) {
    if (!r) return {};
    return {
      role: "button",
      tabIndex: 0,
      "aria-label": `${r.code} · ${r.name} · ${minutes(r)} phút`,
      "aria-pressed": selected?.room_id === r.room_id,
      onClick: () => pick(r),
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          pick(r);
        }
      },
    };
  }
  function colors(r?: RoomSummary) {
    const recommended = r && r === best;
    const slow = r && best && minutes(r) > minutes(best);
    return {
      fill: recommended ? "#d9fae9" : slow ? "#fff4df" : "#edf2f8",
      stroke:
        r && r === selected && !recommended
          ? "#205fe3"
          : recommended
            ? "#009867"
            : slow
              ? "#e7b660"
              : "#aabdd2",
    };
  }
  const end = zone && {
    x: zone.door,
    y: zone.y === 18 ? 189 : zone.y + zone.h / 2,
  };
  const top = zone?.y === 18;
  const path =
    end &&
    (top
      ? `M373 375V270Q373 256 387 256H396Q410 256 410 242V211H${end.x}V${end.y}`
      : `M373 375V${end.y}H${end.x}`);
  return (
    <div className={styles.grid}>
      <section className={styles.card} aria-label="Điều phối 2D">
        <a href="#chon-phong" className={styles.jump}>
          <span>{visit ? "Lượt #" + visit.token_number : "Chọn lượt khám"}</span>
          <span>{selected ? selected.code+" · "+minutes(selected)+" phút" : "Chọn phòng"} ↓</span>
        </a>
        <div className={styles.tools}>
          <h2>Sơ đồ tầng 1</h2>
          {filter}
          <div className={styles.zoom}>
            <button
              aria-label="Thu nhỏ"
              disabled={zoom <= 1}
              onClick={() => changeZoom(zoom - 0.5)}
            >
              <Minus />
            </button>
            <button
              aria-label="Phóng to"
              disabled={zoom >= 3}
              onClick={() => changeZoom(zoom + 0.5)}
            >
              <Plus />
            </button>
          </div>
        </div>
        <div
          ref={viewport}
          className={styles.viewport}
          data-fit={zoom === 1}
          key={String(full)}
        >
          <svg
            viewBox={full ? `0 0 ${FLOOR_W} ${FLOOR_H}` : "0 0 820 550"}
            style={{ width: zoom * 100 + "%" }}
            aria-label={
              full ? "Mặt bằng 48 vị trí" : "Sơ đồ rút gọn từ quầy P203"
            }
            textAnchor="middle"
            fontWeight="650"
            fill="#102441"
          >
            {full ? (
              <>
                {CLINIC_ROOMS.map((c) => {
                  const r = byCode.get(c.code);
                  const { x, y, w, h } = c.rect;
                  return (
                    <g key={c.id} {...controls(r)}>
                      <title>{c.nameVi}</title>
                      <rect
                        x={x}
                        y={y}
                        width={w}
                        height={h}
                        rx="6"
                        {...colors(r)}
                        strokeWidth={r === selected && r ? 5 : 2}
                      />
                      <text x={x + w / 2} y={y + h / 2 - 5} fontSize="22">
                        {c.code}
                      </text>
                      <text x={x + w / 2} y={y + h / 2 + 19} fontSize="17">
                        {r
                          ? minutes(r) + " phút"
                          : c.code === "P203"
                            ? "Lễ tân"
                            : ""}
                      </text>
                    </g>
                  );
                })}
                {route && (
                  <polyline
                    points={route.points.map((p) => p.x + "," + p.y).join(" ")}
                    stroke="#1257ee"
                    strokeWidth="6"
                    fill="none"
                    pointerEvents="none"
                  />
                )}
              </>
            ) : (
              <>
                <Lobby />
                {zones.map(
                  ({ code: k, name, icon: Icon, x, y, w, h, door }) => {
                    const r = byCode.get(k);
                    const big = y === 18;
                    const right = x > 300;
                    const mid = x + w / 2;
                    const label =
                      r?.name === "Khám sức khỏe tổng quát"
                        ? "Khám tổng quát"
                        : (r?.name ?? name);
                    const color =
                      r && r === best
                        ? "#007c54"
                        : r && minutes(r) > minutes(best)
                          ? "#a45807"
                          : "#213d59";
                    return (
                      <g key={k} {...controls(r)}>
                        <rect
                          x={x}
                          y={y}
                          width={w}
                          height={h}
                          {...colors(r)}
                          strokeWidth={
                            r && (r === selected || r === best) ? 6 : 5
                          }
                          rx="3"
                        />
                        <path
                          d={
                            big
                              ? `M${door - 18} 188h36`
                              : `M${door} ${y + h / 2 - 19}v38`
                          }
                          stroke="white"
                          strokeWidth="8"
                        />
                        {k !== code && (
                          <path
                            transform={
                              big
                                ? `translate(${door - 18} 188)`
                                : `translate(${door} ${y + h / 2 - 18}) rotate(${right ? 90 : -90}) scale(${right ? 1 : -1} 1)`
                            }
                            d="M0 0V-34A34 34 0 0 1 34 0"
                            stroke="#9cafc4"
                            strokeWidth="1.8"
                            fill="none"
                          />
                        )}
                        <Icon
                          x={big ? mid - 19 : x + (right ? 39 : 27)}
                          y={big ? y + 19 : y + h / 2 - 20}
                          width={39}
                          height={39}
                          color={color}
                          strokeWidth={1.8}
                        />
                        <text
                          x={big ? mid : mid + 24}
                          y={big ? y + 91 : y + h / 2 - (r ? 17 : 3)}
                          fontSize={big ? 30 : 24}
                          fontWeight="800"
                        >
                          {k}
                        </text>
                        <text
                          x={big ? mid : mid + 24}
                          y={big ? y + 119 : y + h / 2 + (r ? 6 : 23)}
                          fontSize={big ? 20 : 17}
                          textLength={
                            label.length > (big ? 19 : 13)
                              ? w - (big ? 24 : 86)
                              : undefined
                          }
                          lengthAdjust="spacingAndGlyphs"
                        >
                          {label}
                        </text>
                        {r && (
                          <g fill={color}>
                            <Clock3
                              x={mid - (big ? 48 : 24)}
                              y={y + h - (big ? 40 : 34)}
                              width={19}
                              height={19}
                              color={color}
                              fill="none"
                            />
                            <text
                              x={mid + (big ? 10 : 34)}
                              y={y + h - (big ? 24 : 18)}
                              fontSize="18"
                            >
                              {minutes(r)} phút
                            </text>
                          </g>
                        )}
                        {r && r === best && (
                          <g>
                            <rect
                              x={x + w - 93}
                              y={y - 15}
                              width="76"
                              height="30"
                              rx="10"
                              fill="#007b50"
                            />
                            <text
                              x={x + w - 55}
                              y={y + 6}
                              fontSize="17"
                              fill="white"
                            >
                              Gợi ý
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  },
                )}
                {end && (
                  <g pointerEvents="none">
                    <path
                      d={path}
                      fill="none"
                      stroke="#1257ee"
                      strokeWidth="7"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                    {top && (
                      <path
                        d="M361 318l12-19 12 19-12-5Z"
                        fill="#1257ee"
                        stroke="white"
                        strokeWidth="2"
                      />
                    )}
                    <circle cx="373" cy="375" r="19" fill="#cddfff" />
                    <circle
                      cx="373"
                      cy="375"
                      r="10"
                      fill="#1257ee"
                      stroke="white"
                      strokeWidth="3"
                    />
                    <MapPin
                      x={end.x - 17}
                      y={end.y - 29}
                      width={34}
                      height={34}
                      fill="#1257ee"
                      color="white"
                      strokeWidth={1.6}
                    />
                  </g>
                )}
              </>
            )}
          </svg>
        </div>
        {zoom > 1 && <button className={styles.reset} onClick={()=>changeZoom(1)}>
          Thu vừa khung · {Math.round(zoom*100)}%
        </button>}
        <div className={styles.legend}>
          <span>Phòng gợi ý</span>
          <span>Chờ lâu hơn</span>
          <span>Phòng khác</span>
          <button
            onClick={() => {
              setOverview(!full);
              setZoom(1);
            }}
          >
            {full ? "Sơ đồ rút gọn" : "Xem đủ 48 vị trí"}
          </button>
        </div>
        {code && (!route || (!full && !zone)) && (
          <p className="mt-2 text-sm">Phòng {code} chưa có trên sơ đồ này.</p>
        )}
      </section>
      <aside className={styles.card} id="chon-phong" tabIndex={-1}>
        <h2>{source ? "Đang chuyển phòng" : "Đang phân phòng"}</h2>
        <div className={styles.ticket}>
          <span>Số thứ tự</span>
          <strong>
            {visit ? String(visit.token_number).padStart(3, "0") : "—"}
          </strong>
          <b>{serviceName}</b>
          {visit && (
            <p>
              {visit.name}
              {source && " · " + visit.room_code}
            </p>
          )}
        </div>
        <h3>Chọn phòng</h3>
        {!visit && (
          <p className="text-slate-600">
            Chọn một lượt tại mục Tiếp nhận để phân phòng.
          </p>
        )}
        {choices.map((r) => (
          <label key={r.room_id} className={styles.option}>
            <input
              type="radio"
              name="destination"
              checked={selected === r}
              onChange={() => pick(r)}
            />
            <span>
              <b>{r.code}</b>
              <small>{r.waiting_count} người chờ</small>
            </span>
            <b>{minutes(r)} phút</b>
          </label>
        ))}
        {!choices.length && (
          <p className="my-4 text-slate-600">
            Chưa có phòng phù hợp đang nhận lượt.
          </p>
        )}
        {selection != null && !selected && (
          <p role="status" className="text-amber-800">
            Phòng vừa chọn đã ngừng nhận lượt. Vui lòng chọn phòng khác.
          </p>
        )}
        {saving > 0 && (
          <p className={styles.saved}>
            <BadgeCheck fill="#078355" color="white" size={27} /> Dự kiến chờ ít
            hơn {saving} phút
          </p>
        )}
        {visit && (
          <button
            className={styles.submit}
            disabled={blocked || !selected}
            onClick={() => selected && onChoose(selected)}
          >
            {selected
              ? (source ? "Chuyển đến " : "Phân vào ") + selected.code
              : "Chọn phòng"}{" "}
            <ArrowRight />
          </button>
        )}
        <button
          onClick={onChangeVisit}
          className={visit ? styles.change : styles.submit}
        >
          {visit ? "Đổi lượt khám" : "Chọn lượt khám"}
        </button>
      </aside>
    </div>
  );
}
