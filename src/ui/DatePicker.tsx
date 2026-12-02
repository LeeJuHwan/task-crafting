import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  IconCalendar,
  IconChevronLeft,
  IconChevronRight,
} from "@tabler/icons-react";
import { monthDayWd, t, weekday, yearMonth, yearPrefix } from "../i18n";

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
};
const addDays = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export function fmtDue(s: string): string {
  const d = parse(s);
  if (!d) return "";
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return `${thisYear ? "" : yearPrefix(d)}${monthDayWd(d)}`;
}

export function DatePicker({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const today = new Date();
  const todayIso = iso(today);
  const sel = parse(value);
  const [view, setView] = useState(() => {
    const b = sel ?? today;
    return new Date(b.getFullYear(), b.getMonth(), 1);
  });
  const wrap = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!open) return setPos(null);
    const btn = wrap.current?.getBoundingClientRect();
    const el = pop.current;
    if (!btn || !el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const below = window.innerHeight - btn.bottom - 8;
    const top =
      below >= h + 6 || btn.top < h + 14 ? btn.bottom + 6 : btn.top - h - 6;
    const left = Math.max(
      8,
      Math.min(btn.right - w, window.innerWidth - w - 8),
    );
    setPos({ top, left });
  }, [open, view]);

  useEffect(() => {
    if (!open) return;
    const b = parse(value) ?? new Date();
    setView(new Date(b.getFullYear(), b.getMonth(), 1));
    const onDown = (e: MouseEvent) =>
      !wrap.current?.contains(e.target as Node) &&
      !pop.current?.contains(e.target as Node) &&
      setOpen(false);
    const onScroll = (e: Event) =>
      !pop.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, value]);

  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
  };

  const first = addDays(view, -view.getDay());
  const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  const rows = cells[35].getMonth() === view.getMonth() ? 6 : 5;
  const toFri = (5 - today.getDay() + 7) % 7;
  const quick: [string, Date][] = [
    [t("오늘"), today],
    [t("내일"), addDays(today, 1)],
    [t("이번 주 금"), addDays(today, toFri)],
    [t("다음 주 월"), addDays(today, (8 - today.getDay()) % 7 || 7)],
  ];

  return (
    <div className="dp" ref={wrap}>
      <button
        id={id}
        type="button"
        className={`gf-inp dp-btn ${value ? "" : "empty"}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <IconCalendar size={15} stroke={1.8} aria-hidden="true" />
        <span>{value ? fmtDue(value) : t("없음")}</span>
      </button>
      {open &&
        createPortal(
          <div
            ref={pop}
            className="dp-pop"
            role="dialog"
            aria-label={t("날짜 고르기")}
            style={
              pos ? { top: pos.top, left: pos.left } : { visibility: "hidden" }
            }
          >
            <div className="dp-quick">
              {quick.map(([label, d]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={iso(d) === value}
                  onClick={() => pick(iso(d))}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="dp-head">
              <button
                type="button"
                aria-label={t("이전 달")}
                onClick={() =>
                  setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))
                }
              >
                <IconChevronLeft size={16} />
              </button>
              <b>
                {yearMonth(view)}
              </b>
              <button
                type="button"
                aria-label={t("다음 달")}
                onClick={() =>
                  setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))
                }
              >
                <IconChevronRight size={16} />
              </button>
            </div>
            <div className="dp-grid" role="grid">
              {[0, 1, 2, 3, 4, 5, 6].map((i) => weekday(i)).map((w, i) => (
                <span
                  key={w}
                  className={`dp-wd ${i === 0 ? "sun" : i === 6 ? "sat" : ""}`}
                >
                  {w}
                </span>
              ))}
              {cells.slice(0, rows * 7).map((d) => {
                const s = iso(d);
                const out = d.getMonth() !== view.getMonth();
                return (
                  <button
                    key={s}
                    type="button"
                    className={`dp-d ${out ? "out" : ""} ${s === todayIso ? "today" : ""} ${d.getDay() === 0 ? "sun" : d.getDay() === 6 ? "sat" : ""}`}
                    aria-pressed={s === value}
                    aria-label={fmtDue(s)}
                    onClick={() => pick(s)}
                  >
                    {d.getDate()}
                  </button>
                );
              })}
            </div>
            {value && (
              <button
                type="button"
                className="dp-clear"
                onClick={() => pick("")}
              >
                {t("지우기@clear")}
              </button>
            )}
          </div>,
          wrap.current?.closest(".flow") ?? document.body,
        )}
    </div>
  );
}
