import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Container, DarkEmpty, EventRow, PageHero, Poster, PublicState, ShowCard } from "@/components/PublicBits";
import { Icon } from "@/components/Icon";
import { supabase, unwrap } from "@/lib/supabase";
import { useAsync } from "@/lib/useAsync";
import { cn, fmtDate, fmtDateTime, fmtMoney, label, safeUrl, type Row } from "@/lib/utils";

type Kind = "theater" | "film";
const filters = [
  { id: "all", label: "All" },
  { id: "current", label: "Now showing & upcoming" },
  { id: "past", label: "Past" },
];

export function ShowsPage({ kind }: { kind: Kind }) {
  const table = kind === "theater" ? "productions" : "films";
  const [filter, setFilter] = useState("all");
  const { data, loading, error } = useAsync(
    () => unwrap(supabase.from(table).select("*").eq("is_published", true).order(kind === "theater" ? "opens_at" : "screening_at", { ascending: false })),
    [table],
  );
  const past = (r: Row) => ["completed", "cancelled", "archived"].includes(r.status);
  const list = (data ?? []).filter((r: Row) => (filter === "all" ? true : filter === "past" ? past(r) : !past(r)));

  return (
    <>
      <PageHero eyebrow={kind === "theater" ? "Theater" : "Film"} title={kind === "theater" ? "Productions on our stage" : "Films & screenings"}>
        {kind === "theater" ? "Browse current, upcoming and past theater productions." : "Browse our film screenings, premieres and archive."}
      </PageHero>
      <Container>
        <div className="mb-6 flex flex-wrap gap-2" role="tablist" aria-label="Filter">
          {filters.map((f) => (
            <button key={f.id} role="tab" aria-selected={filter === f.id} onClick={() => setFilter(f.id)}
              className={cn("min-h-10 rounded-full px-4 text-sm font-semibold", filter === f.id ? "bg-gold-400 text-ink-950" : "bg-white/10 text-stone-200 hover:bg-white/15")}>
              {f.label}
            </button>
          ))}
        </div>
        <PublicState loading={loading} error={error}>
          {list.length ? (
            <div className="grid gap-5 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{list.map((r: Row) => <ShowCard key={r.id} item={r} kind={kind} />)}</div>
          ) : <DarkEmpty title={`No ${kind === "theater" ? "productions" : "films"} to show`}>Nothing has been published in this category yet.</DarkEmpty>}
        </PublicState>
      </Container>
    </>
  );
}

export function ShowDetail({ kind }: { kind: Kind }) {
  const { id } = useParams();
  const table = kind === "theater" ? "productions" : "films";
  const { data, loading, error } = useAsync(async () => {
    const item = await unwrap(supabase.from(table).select("*").eq("id", id!).eq("is_published", true).maybeSingle());
    if (!item) return null;
    const fk = kind === "theater" ? "production_id" : "film_id";
    const [tickets, events] = await Promise.all([
      unwrap(supabase.from("ticket_types").select("*").eq("is_published", true).eq(fk, id!).order("price")),
      kind === "theater"
        ? unwrap(supabase.from("events").select("*").eq("is_published", true).eq("visibility", "public").eq("production_id", id!).order("starts_at"))
        : Promise.resolve([] as Row[]),
    ]);
    return { item: item as Row, tickets: tickets as Row[], events: events as Row[] };
  }, [id, table]);

  return (
    <Container>
      <Link to={`/${kind}`} className="mb-6 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-gold-400 hover:underline">
        <Icon name="chevronLeft" className="h-4 w-4" /> Back to {kind === "theater" ? "theater" : "films"}
      </Link>
      <PublicState loading={loading} error={error}>
        {!data ? (
          <DarkEmpty title="Not found">This title is not published or no longer exists.</DarkEmpty>
        ) : (
          <div className="grid gap-8 md:grid-cols-[minmax(0,18rem)_1fr] lg:grid-cols-[minmax(0,22rem)_1fr] lg:gap-12">
            <div className="mx-auto w-full max-w-xs overflow-hidden rounded-xl border border-white/10 md:max-w-none">
              <div className="aspect-[2/3]"><Poster url={data.item.poster_url} title={data.item.title} /></div>
            </div>
            <div className="min-w-0">
              <span className="rounded-full bg-gold-400/15 px-3 py-1 text-xs font-semibold text-gold-300">{label(data.item.status)}</span>
              <h1 className="mt-3 break-words font-display text-3xl font-bold text-white sm:text-5xl">{data.item.title}</h1>
              <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
                {[
                  ["Genre", data.item.genre],
                  [kind === "theater" ? "Director" : "Directed by", data.item.director],
                  ["Venue", data.item.venue],
                  kind === "theater" ? ["Run", data.item.opens_at ? `${fmtDate(data.item.opens_at)}${data.item.closes_at ? " – " + fmtDate(data.item.closes_at) : ""}` : null] : ["Screening", data.item.screening_at ? fmtDateTime(data.item.screening_at) : null],
                  kind === "film" ? ["Runtime", data.item.runtime_minutes ? `${data.item.runtime_minutes} minutes` : null] : ["Schedule notes", data.item.schedule_notes],
                ].filter(([, v]) => v).map(([k, v]) => (
                  <div key={k as string} className="rounded-lg bg-white/5 p-3"><dt className="text-xs uppercase tracking-wider text-stone-400">{k}</dt><dd className="mt-0.5 break-words text-stone-100">{v}</dd></div>
                ))}
              </dl>
              {data.item.synopsis && (<><h2 className="mt-8 font-display text-xl font-bold text-white">Synopsis</h2><p className="mt-2 whitespace-pre-line break-words leading-relaxed text-stone-300">{data.item.synopsis}</p></>)}
              {kind === "film" && safeUrl(data.item.trailer_url) && (
                <a href={safeUrl(data.item.trailer_url)} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/30 px-4 text-sm font-semibold text-white hover:bg-white/10"><Icon name="film" className="h-4 w-4" /> Watch trailer</a>
              )}
              <h2 className="mt-8 font-display text-xl font-bold text-white">Tickets</h2>
              {data.tickets.length ? <TicketList tickets={data.tickets} /> : <p className="mt-2 text-sm text-stone-400">Ticket information has not been published yet.</p>}
              {data.events.length > 0 && (<><h2 className="mt-8 font-display text-xl font-bold text-white">Schedule</h2><ul className="mt-3 space-y-3">{data.events.map((e) => <li key={e.id}><EventRow ev={e} /></li>)}</ul></>)}
            </div>
          </div>
        )}
      </PublicState>
    </Container>
  );
}

function TicketList({ tickets }: { tickets: Row[] }) {
  return (
    <ul className="mt-3 grid gap-3 sm:grid-cols-2">
      {tickets.map((t) => (
        <li key={t.id} className="rounded-xl border border-gold-400/30 bg-ink-800 p-4">
          <div className="flex items-start justify-between gap-3">
            <h3 className="break-words font-semibold text-white">{t.name}</h3>
            <span className="shrink-0 font-display text-lg font-bold text-gold-300">{Number(t.price) === 0 ? "Free" : fmtMoney(t.price)}</span>
          </div>
          {(t.sales_start || t.sales_end) && <p className="mt-1 text-xs text-stone-400">Sales: {t.sales_start ? fmtDate(t.sales_start) : "now"} – {t.sales_end ? fmtDate(t.sales_end) : "until sold out"}</p>}
          {t.purchase_info && <p className="mt-2 whitespace-pre-line break-words text-sm text-stone-300">{t.purchase_info}</p>}
        </li>
      ))}
    </ul>
  );
}

export function TicketsPage() {
  const { data, loading, error } = useAsync(
    () => unwrap(supabase.from("ticket_types").select("*, productions(id,title), films(id,title)").eq("is_published", true).order("created_at", { ascending: false })),
    [],
  );
  return (
    <>
      <PageHero eyebrow="Tickets" title="Ticket information">Prices, sales periods and how to get your seat or screening pass.</PageHero>
      <Container>
        <PublicState loading={loading} error={error}>
          {data && data.length ? (
            <ul className="grid gap-4 md:grid-cols-2">
              {(data as Row[]).map((t) => {
                const parent = t.productions ?? t.films;
                const link = t.productions ? `/theater/${t.productions.id}` : t.films ? `/film/${t.films.id}` : null;
                return (
                  <li key={t.id} className="rounded-xl border border-gold-400/30 bg-ink-800 p-5">
                    {parent && link && <Link to={link} className="text-xs font-semibold uppercase tracking-wider text-gold-400 hover:underline">{parent.title}</Link>}
                    <div className="mt-1 flex items-start justify-between gap-3">
                      <h3 className="break-words font-display text-lg font-bold text-white">{t.name}</h3>
                      <span className="shrink-0 font-display text-xl font-bold text-gold-300">{Number(t.price) === 0 ? "Free" : fmtMoney(t.price)}</span>
                    </div>
                    {(t.sales_start || t.sales_end) && <p className="mt-1 text-xs text-stone-400">Sales: {t.sales_start ? fmtDate(t.sales_start) : "now"} – {t.sales_end ? fmtDate(t.sales_end) : "until sold out"}</p>}
                    {t.purchase_info && <p className="mt-3 whitespace-pre-line break-words text-sm text-stone-300">{t.purchase_info}</p>}
                  </li>
                );
              })}
            </ul>
          ) : <DarkEmpty title="No ticket information published yet">Ticket details appear here when productions and screenings go on sale.</DarkEmpty>}
        </PublicState>
      </Container>
    </>
  );
}
