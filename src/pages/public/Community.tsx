import { useEffect, useState } from "react";
import { Calendar } from "@/components/Calendar";
import { Container, DarkEmpty, EventRow, PageHero, PublicState } from "@/components/PublicBits";
import { Icon } from "@/components/Icon";
import { supabase, unwrap } from "@/lib/supabase";
import { useAsync } from "@/lib/useAsync";
import { cn, fmtDate, safeUrl, type Row } from "@/lib/utils";

export function EventsPage() {
  const { data, loading, error } = useAsync(
    () => unwrap(supabase.from("events").select("*").eq("is_published", true).eq("visibility", "public").order("starts_at", { ascending: true })),
    [],
  );
  return (
    <>
      <PageHero eyebrow="Schedules" title="Events calendar">Performances, screenings, workshops and public activities.</PageHero>
      <Container>
        <PublicState loading={loading} error={error}>
          {data && data.length === 0 && <div className="mb-6"><DarkEmpty title="No public events published yet">The calendar will fill up as events are announced.</DarkEmpty></div>}
          <Calendar dark events={(data ?? []) as Row[]} renderEvent={(e) => <EventRow ev={e} />} />
        </PublicState>
      </Container>
    </>
  );
}

export function AnnouncementsPage() {
  const { data, loading, error } = useAsync(
    () => unwrap(supabase.from("announcements").select("*").eq("is_published", true).eq("audience", "public").lte("published_at", new Date().toISOString()).order("is_pinned", { ascending: false }).order("published_at", { ascending: false })),
    [],
  );
  return (
    <>
      <PageHero eyebrow="News" title="Announcements">Updates, call-outs and news from Circulo De Entablado.</PageHero>
      <Container className="max-w-4xl">
        <PublicState loading={loading} error={error}>
          {data && data.length ? (
            <ul className="space-y-4">
              {(data as Row[]).map((a) => (
                <li key={a.id} className="rounded-xl border border-white/10 bg-ink-800 p-5 sm:p-6">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gold-400">{fmtDate(a.published_at)}{a.is_pinned && " · Pinned"}</p>
                  <h2 className="mt-1 break-words font-display text-xl font-bold text-white sm:text-2xl">{a.title}</h2>
                  <p className="mt-3 whitespace-pre-line break-words leading-relaxed text-stone-300">{a.body}</p>
                </li>
              ))}
            </ul>
          ) : <DarkEmpty title="No announcements yet" />}
        </PublicState>
      </Container>
    </>
  );
}

export function GalleryGrid({ items, dark = true }: { items: Row[]; dark?: boolean }) {
  const [album, setAlbum] = useState("all");
  const [active, setActive] = useState<number | null>(null);
  const albums = Array.from(new Set(items.map((i) => i.album).filter(Boolean))) as string[];
  const shown = items.filter((i) => album === "all" || i.album === album);

  useEffect(() => {
    if (active === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActive(null);
      if (e.key === "ArrowRight") setActive((a) => (a === null ? a : (a + 1) % shown.length));
      if (e.key === "ArrowLeft") setActive((a) => (a === null ? a : (a - 1 + shown.length) % shown.length));
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [active, shown.length]);

  const cur = active !== null ? shown[active] : null;
  return (
    <>
      {albums.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          {["all", ...albums].map((a) => (
            <button key={a} onClick={() => setAlbum(a)} className={cn("min-h-10 rounded-full px-4 text-sm font-semibold", album === a ? "bg-gold-400 text-ink-950" : dark ? "bg-white/10 text-stone-200" : "bg-stone-200 text-stone-800")}>
              {a === "all" ? "All photos" : a}
            </button>
          ))}
        </div>
      )}
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {shown.map((it, i) => (
          <li key={it.id}>
            <button onClick={() => setActive(i)} className="group relative block aspect-square w-full overflow-hidden rounded-lg bg-ink-800" aria-label={`Open ${it.title}`}>
              <img src={safeUrl(it.image_url)} alt={it.caption || it.title} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-2 text-left text-xs font-medium text-white sm:p-3 sm:text-sm"><span className="line-clamp-1">{it.title}</span></span>
            </button>
          </li>
        ))}
      </ul>
      {cur && (
        <div className="fixed inset-0 z-[80] flex flex-col bg-black/95" role="dialog" aria-modal="true" aria-label={cur.title}>
          <div className="flex items-center justify-between p-3 text-white">
            <p className="min-w-0 truncate text-sm font-semibold">{cur.title}</p>
            <button onClick={() => setActive(null)} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"><Icon name="x" /></button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-2">
            <img src={safeUrl(cur.image_url)} alt={cur.caption || cur.title} className="max-h-full max-w-full object-contain" />
            {shown.length > 1 && (
              <>
                <button onClick={() => setActive((active! - 1 + shown.length) % shown.length)} aria-label="Previous photo" className="absolute left-1 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white sm:left-4"><Icon name="chevronLeft" /></button>
                <button onClick={() => setActive((active! + 1) % shown.length)} aria-label="Next photo" className="absolute right-1 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white sm:right-4"><Icon name="chevronRight" /></button>
              </>
            )}
          </div>
          {cur.caption && <p className="safe-bottom p-4 text-center text-sm text-stone-300">{cur.caption}</p>}
        </div>
      )}
    </>
  );
}

export function GalleryPage() {
  const { data, loading, error } = useAsync(
    () => unwrap(supabase.from("gallery_items").select("*").eq("is_published", true).eq("visibility", "public").order("created_at", { ascending: false })),
    [],
  );
  return (
    <>
      <PageHero eyebrow="Gallery" title="Moments from the stage & screen" />
      <Container>
        <PublicState loading={loading} error={error}>
          {data && data.length ? <GalleryGrid items={data as Row[]} /> : <DarkEmpty title="No photos published yet" />}
        </PublicState>
      </Container>
    </>
  );
}
