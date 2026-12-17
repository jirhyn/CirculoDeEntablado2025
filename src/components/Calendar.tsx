import { useMemo, useState, type ReactNode } from "react";
import { cn, label, fmtTime, type Row } from "@/lib/utils";
import { Icon } from "./Icon";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/**
 * Month calendar that works from 320px up: compact day cells with dots, plus an agenda list below
 * (the list is the primary experience on phones).
 */
export function Calendar({
  events,
  dark = false,
  renderEvent,
}: {
  events: Row[];
  dark?: boolean;
  renderEvent: (ev: Row) => ReactNode;
}) {
  const [cursor, setCursor] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const [selected, setSelected] = useState<Date | null>(null);

  const byDay = useMemo(() => {
    const m = new Map<string, Row[]>();
    events.forEach((e) => {
      const k = key(new Date(e.starts_at));
      m.set(k, [...(m.get(k) ?? []), e]);
    });
    return m;
  }, [events]);

  const cells = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const start = new Date(first);
    start.setDate(1 - first.getDay());
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [cursor]);

  const today = key(new Date());
  const monthEvents = events.filter((e) => {
    const d = new Date(e.starts_at);
    return d.getMonth() === cursor.getMonth() && d.getFullYear() === cursor.getFullYear();
  });
  const listed = selected ? byDay.get(key(selected)) ?? [] : monthEvents;
  const heading = selected
    ? selected.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })
    : `All events in ${cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" })}`;

  const shift = (n: number) => {
    setSelected(null);
    setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + n, 1));
  };

  const txt = dark ? "text-white" : "text-stone-900";
  const muted = dark ? "text-stone-400" : "text-stone-500";
  const btn = dark ? "text-white hover:bg-white/10" : "text-stone-700 hover:bg-stone-200";

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_1fr] lg:items-start">
      <div className={cn("rounded-xl border p-3 sm:p-4", dark ? "border-white/10 bg-ink-800" : "border-stone-200 bg-white")}>
        <div className="mb-3 flex items-center justify-between">
          <button onClick={() => shift(-1)} aria-label="Previous month" className={cn("flex h-11 w-11 items-center justify-center rounded-lg", btn)}>
            <Icon name="chevronLeft" />
          </button>
          <div className="text-center">
            <p className={cn("font-display text-lg font-bold", txt)}>{cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p>
            <button
              onClick={() => {
                const n = new Date();
                setCursor(new Date(n.getFullYear(), n.getMonth(), 1));
                setSelected(null);
              }}
              className="text-xs font-semibold text-gold-500 hover:underline"
            >
              Today
            </button>
          </div>
          <button onClick={() => shift(1)} aria-label="Next month" className={cn("flex h-11 w-11 items-center justify-center rounded-lg", btn)}>
            <Icon name="chevronRight" />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center" role="grid" aria-label="Calendar">
          {WEEKDAYS.map((w) => (
            <div key={w} className={cn("py-1 text-[0.65rem] font-semibold uppercase sm:text-xs", muted)}>{w}</div>
          ))}
          {cells.map((d) => {
            const k = key(d);
            const list = byDay.get(k) ?? [];
            const inMonth = d.getMonth() === cursor.getMonth();
            const isSel = selected && key(selected) === k;
            return (
              <button
                key={k}
                onClick={() => setSelected(isSel ? null : d)}
                aria-label={`${d.toDateString()}${list.length ? `, ${list.length} event${list.length > 1 ? "s" : ""}` : ""}`}
                aria-pressed={!!isSel}
                className={cn(
                  "relative flex aspect-square min-h-10 flex-col items-center justify-center rounded-lg text-sm transition-colors",
                  !inMonth && "opacity-30",
                  isSel ? "bg-gold-400 font-bold text-ink-950" : dark ? "text-stone-200 hover:bg-white/10" : "text-stone-800 hover:bg-stone-100",
                  k === today && !isSel && "ring-1 ring-gold-400",
                )}
              >
                {d.getDate()}
                {list.length > 0 && (
                  <span className="absolute bottom-1 flex gap-0.5">
                    {list.slice(0, 3).map((_, i) => (
                      <span key={i} className={cn("h-1 w-1 rounded-full", isSel ? "bg-ink-950" : "bg-crimson-500")} />
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="min-w-0">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className={cn("font-display text-lg font-bold", txt)}>{heading}</h3>
          {selected && (
            <button onClick={() => setSelected(null)} className="text-sm font-semibold text-gold-500 hover:underline">
              Show month
            </button>
          )}
        </div>
        {listed.length === 0 ? (
          <p className={cn("rounded-xl border border-dashed p-6 text-center text-sm", dark ? "border-white/15 text-stone-400" : "border-stone-300 text-stone-500")}>
            No events {selected ? "on this day" : "this month"}.
          </p>
        ) : (
          <ul className="space-y-3">{[...listed].sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map((e) => <li key={e.id} className="list-none">{renderEvent(e)}</li>)}</ul>
        )}
      </div>
    </div>
  );
}

export function EventLine({ ev }: { ev: Row }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="break-words font-semibold text-stone-900">{ev.title}</h4>
        <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-600">{label(ev.event_type)}</span>
      </div>
      <p className="mt-1 text-sm text-stone-600">
        {new Date(ev.starts_at).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · {fmtTime(ev.starts_at)}
        {ev.ends_at ? ` – ${fmtTime(ev.ends_at)}` : ""}
        {ev.venue ? ` · ${ev.venue}` : ""}
      </p>
      {ev.description && <p className="mt-1.5 whitespace-pre-line break-words text-sm text-stone-600">{ev.description}</p>}
    </div>
  );
}
