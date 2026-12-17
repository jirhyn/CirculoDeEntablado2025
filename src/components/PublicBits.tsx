import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn, fmtDate, fmtDateTime, label, safeUrl, type Row } from "@/lib/utils";
import { Icon } from "./Icon";
import { Alert, SetupNotice, Spinner } from "./ui";

export function SectionHeading({ eyebrow, title, children, align = "left" }: { eyebrow?: string; title: string; children?: ReactNode; align?: "left" | "center" }) {
  return (
    <div className={cn("mb-8 max-w-2xl sm:mb-10", align === "center" && "mx-auto text-center")}>
      {eyebrow && <p className="mb-2 text-xs font-semibold uppercase tracking-[0.25em] text-gold-400">{eyebrow}</p>}
      <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">{title}</h2>
      {children && <p className="mt-3 text-base leading-relaxed text-stone-400">{children}</p>}
    </div>
  );
}

export function PageHero({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <section className="spotlight border-b border-white/10">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.3em] text-gold-400">{eyebrow}</p>
        <h1 className="font-display text-4xl font-bold text-white sm:text-5xl">{title}</h1>
        {children && <p className="mt-4 max-w-2xl text-base leading-relaxed text-stone-300 sm:text-lg">{children}</p>}
      </div>
    </section>
  );
}

export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8", className)}>{children}</div>;
}

export function DarkEmpty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] px-4 py-10 text-center">
      <p className="font-semibold text-stone-200">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-sm text-stone-400">{children}</p>}
    </div>
  );
}

/** Loading / error wrapper styled for the dark public site */
export function PublicState({ loading, error, children }: { loading: boolean; error: string | null; children: ReactNode }) {
  if (loading)
    return (
      <div className="flex justify-center py-16 text-gold-400" role="status" aria-label="Loading">
        <Spinner className="h-7 w-7" />
      </div>
    );
  if (error === "not_configured") return <SetupNotice />;
  if (error) return <Alert tone="error" title="We couldn't load this content">{error}</Alert>;
  return <>{children}</>;
}

export function Poster({ url, title, className }: { url?: string | null; title: string; className?: string }) {
  const src = safeUrl(url);
  return src ? (
    <img src={src} alt={`Poster for ${title}`} loading="lazy" className={cn("h-full w-full object-cover", className)} />
  ) : (
    <div className={cn("flex h-full w-full items-center justify-center bg-gradient-to-br from-crimson-800 via-ink-800 to-ink-950 p-4 text-center", className)} aria-hidden="true">
      <span className="font-display text-xl font-bold text-gold-300/90">{title}</span>
    </div>
  );
}

export function ShowCard({ item, kind }: { item: Row; kind: "theater" | "film" }) {
  const when = kind === "theater" ? (item.opens_at ? `${fmtDate(item.opens_at)}${item.closes_at ? " – " + fmtDate(item.closes_at) : ""}` : null) : item.screening_at ? fmtDateTime(item.screening_at) : null;
  return (
    <Link to={`/${kind === "theater" ? "theater" : "film"}/${item.id}`} className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-ink-800 transition hover:-translate-y-1 hover:border-gold-400/50">
      <div className="aspect-[3/4] overflow-hidden bg-ink-900 sm:aspect-[2/3]">
        <Poster url={item.poster_url} title={item.title} className="transition duration-500 group-hover:scale-105" />
      </div>
      <div className="flex flex-1 flex-col p-4">
        <span className="mb-2 inline-block w-fit rounded-full bg-gold-400/15 px-2.5 py-0.5 text-xs font-semibold text-gold-300">{label(item.status)}</span>
        <h3 className="font-display text-lg font-bold text-white">{item.title}</h3>
        {when && <p className="mt-1 flex items-center gap-1.5 text-sm text-stone-400"><Icon name="calendar" className="h-4 w-4 shrink-0" />{when}</p>}
        {item.venue && <p className="mt-0.5 flex items-center gap-1.5 text-sm text-stone-400"><Icon name="pin" className="h-4 w-4 shrink-0" /><span className="truncate">{item.venue}</span></p>}
      </div>
    </Link>
  );
}

export function EventRow({ ev }: { ev: Row }) {
  const d = new Date(ev.starts_at);
  return (
    <div className="flex gap-4 rounded-xl border border-white/10 bg-ink-800 p-4">
      <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-lg bg-crimson-700 text-white">
        <span className="text-[0.65rem] font-semibold uppercase tracking-wider">{d.toLocaleDateString(undefined, { month: "short" })}</span>
        <span className="text-2xl font-bold leading-none">{d.getDate()}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="break-words font-semibold text-white">{ev.title}</h3>
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs text-stone-300">{label(ev.event_type)}</span>
          {ev.visibility === "members" && <span className="rounded-full bg-gold-400/20 px-2 py-0.5 text-xs text-gold-300">Members</span>}
        </div>
        <p className="mt-1 text-sm text-stone-400">
          {fmtDateTime(ev.starts_at)}
          {ev.venue ? ` · ${ev.venue}` : ""}
        </p>
        {ev.description && <p className="mt-1.5 line-clamp-3 whitespace-pre-line break-words text-sm text-stone-300">{ev.description}</p>}
      </div>
    </div>
  );
}
