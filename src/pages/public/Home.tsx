import { Link } from "react-router-dom";
import { Container, DarkEmpty, EventRow, PublicState, SectionHeading, ShowCard } from "@/components/PublicBits";
import { Icon } from "@/components/Icon";
import { supabase, unwrap } from "@/lib/supabase";
import { useAsync } from "@/lib/useAsync";
import { fmtDate, type Row } from "@/lib/utils";
import { HERO_IMG } from "../Login";

export default function Home() {
  const { data, loading, error } = useAsync(async () => {
    const now = new Date().toISOString();
    const [productions, films, events, announcements, tagline] = await Promise.all([
      unwrap(supabase.from("productions").select("*").eq("is_published", true).in("status", ["now_showing", "upcoming"]).order("opens_at", { ascending: true }).limit(3)),
      unwrap(supabase.from("films").select("*").eq("is_published", true).in("status", ["screening", "upcoming"]).order("screening_at", { ascending: true }).limit(3)),
      unwrap(supabase.from("events").select("*").eq("is_published", true).eq("visibility", "public").gte("starts_at", now).order("starts_at", { ascending: true }).limit(4)),
      unwrap(supabase.from("announcements").select("*").eq("is_published", true).eq("audience", "public").lte("published_at", now).order("is_pinned", { ascending: false }).order("published_at", { ascending: false }).limit(3)),
      supabase.from("site_content").select("title,body").eq("key", "hero_tagline").maybeSingle().then(({ data }) => data as Row | null),
    ]);
    return { productions, films, events, announcements, tagline };
  }, []);

  return (
    <>
      <section className="relative isolate overflow-hidden">
        <img src={HERO_IMG} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover" fetchPriority="high" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-ink-950/70 via-ink-950/60 to-ink-950" />
        <div className="spotlight absolute inset-0 -z-10" />
        <div className="mx-auto flex min-h-[78svh] max-w-7xl flex-col justify-center px-4 py-16 sm:px-6 lg:px-8">
          <p className="fade-up mb-4 text-xs font-semibold uppercase tracking-[0.35em] text-gold-400 sm:text-sm">Theater · Film · Community</p>
          <h1 className="fade-up max-w-3xl font-display text-4xl font-extrabold leading-[1.08] text-white sm:text-6xl lg:text-7xl">
            {data?.tagline?.title || "Circulo De Entablado"}
          </h1>
          <p className="fade-up mt-5 max-w-xl text-base leading-relaxed text-stone-200 sm:text-lg">
            {data?.tagline?.body || "Stories for the stage and the screen. Explore our productions, film screenings and events — and join the company."}
          </p>
          <div className="fade-up mt-8 flex flex-col gap-3 sm:flex-row">
            <Link to="/theater" className="inline-flex min-h-12 items-center justify-center rounded-lg bg-gold-400 px-6 font-semibold text-ink-950 hover:bg-gold-300">Explore Theater</Link>
            <Link to="/film" className="inline-flex min-h-12 items-center justify-center rounded-lg border border-white/30 px-6 font-semibold text-white hover:bg-white/10">Watch Film</Link>
            <Link to="/join" className="inline-flex min-h-12 items-center justify-center rounded-lg border border-white/30 px-6 font-semibold text-white hover:bg-white/10">Join Us</Link>
          </div>
        </div>
      </section>

      <Container>
        <PublicState loading={loading} error={error}>
          {data && (
            <div className="space-y-16 sm:space-y-20">
              <section>
                <div className="flex items-end justify-between gap-4">
                  <SectionHeading eyebrow="On Stage" title="Theater productions" />
                  <Link to="/theater" className="mb-8 shrink-0 text-sm font-semibold text-gold-400 hover:underline sm:mb-10">View all →</Link>
                </div>
                {data.productions.length ? (
                  <div className="grid gap-5 min-[480px]:grid-cols-2 lg:grid-cols-3">{data.productions.map((p: any) => <ShowCard key={p.id} item={p} kind="theater" />)}</div>
                ) : <DarkEmpty title="No productions announced yet">Check back soon for our upcoming theater productions.</DarkEmpty>}
              </section>

              <section>
                <div className="flex items-end justify-between gap-4">
                  <SectionHeading eyebrow="On Screen" title="Film screenings" />
                  <Link to="/film" className="mb-8 shrink-0 text-sm font-semibold text-gold-400 hover:underline sm:mb-10">View all →</Link>
                </div>
                {data.films.length ? (
                  <div className="grid gap-5 min-[480px]:grid-cols-2 lg:grid-cols-3">{data.films.map((f: any) => <ShowCard key={f.id} item={f} kind="film" />)}</div>
                ) : <DarkEmpty title="No screenings announced yet">Film screenings will appear here once published.</DarkEmpty>}
              </section>

              <div className="grid gap-12 lg:grid-cols-2">
                <section>
                  <div className="flex items-end justify-between gap-4">
                    <SectionHeading eyebrow="Mark your calendar" title="Upcoming events" />
                    <Link to="/events" className="mb-8 shrink-0 text-sm font-semibold text-gold-400 hover:underline sm:mb-10">Calendar →</Link>
                  </div>
                  {data.events.length ? <ul className="space-y-3">{data.events.map((e: any) => <li key={e.id}><EventRow ev={e} /></li>)}</ul> : <DarkEmpty title="No upcoming events" />}
                </section>
                <section>
                  <div className="flex items-end justify-between gap-4">
                    <SectionHeading eyebrow="Backstage news" title="Announcements" />
                    <Link to="/announcements" className="mb-8 shrink-0 text-sm font-semibold text-gold-400 hover:underline sm:mb-10">All news →</Link>
                  </div>
                  {data.announcements.length ? (
                    <ul className="space-y-3">
                      {data.announcements.map((a: any) => (
                        <li key={a.id} className="rounded-xl border border-white/10 bg-ink-800 p-4">
                          <p className="text-xs text-gold-400">{fmtDate(a.published_at)}{a.is_pinned && " · Pinned"}</p>
                          <h3 className="mt-1 break-words font-semibold text-white">{a.title}</h3>
                          <p className="mt-1 line-clamp-3 whitespace-pre-line break-words text-sm text-stone-300">{a.body}</p>
                        </li>
                      ))}
                    </ul>
                  ) : <DarkEmpty title="No announcements yet" />}
                </section>
              </div>

              <section className="overflow-hidden rounded-2xl border border-gold-400/30 bg-gradient-to-br from-crimson-800 to-ink-900 p-6 text-center sm:p-12">
                <Icon name="star" className="mx-auto h-8 w-8 text-gold-300" />
                <h2 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">Take your place on the stage</h2>
                <p className="mx-auto mt-3 max-w-xl text-stone-200">Read the membership requirements and send in your application. Our officers review every request.</p>
                <Link to="/join" className="mt-6 inline-flex min-h-12 items-center justify-center rounded-lg bg-gold-400 px-6 font-semibold text-ink-950 hover:bg-gold-300">Apply for membership</Link>
                <p className="mt-3 text-xs text-stone-300">Applications are reviewed by authorized administrators. Submitting an application does not create a login account.</p>
              </section>
            </div>
          )}
        </PublicState>
      </Container>
    </>
  );
}
