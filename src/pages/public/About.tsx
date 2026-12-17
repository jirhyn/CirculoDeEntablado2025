import { Container, DarkEmpty, PageHero, Poster, PublicState, SectionHeading } from "@/components/PublicBits";
import { supabase, unwrap } from "@/lib/supabase";
import { useAsync } from "@/lib/useAsync";
import { safeUrl, type Row } from "@/lib/utils";

export default function About() {
  const { data, loading, error } = useAsync(async () => {
    const [content, officers, timeline] = await Promise.all([
      unwrap(supabase.from("site_content").select("*").in("key", ["about", "mission", "vision"]).eq("is_published", true)),
      unwrap(supabase.from("org_officers").select("*").eq("is_published", true).order("sort_order").order("name")),
      unwrap(supabase.from("timeline_items").select("*").eq("is_published", true).order("sort_order").order("year")),
    ]);
    return { content: content as Row[], officers: officers as Row[], timeline: timeline as Row[] };
  }, []);
  const get = (k: string) => data?.content.find((c) => c.key === k);

  return (
    <>
      <PageHero eyebrow="About" title="The organization behind the curtain">Who we are, what we believe in, and the people who lead us.</PageHero>
      <Container>
        <PublicState loading={loading} error={error}>
          {data && (
            <div className="space-y-16 sm:space-y-20">
              <section className="grid gap-6 lg:grid-cols-3">
                {(["about", "mission", "vision"] as const).map((k) => {
                  const c = get(k);
                  return (
                    <div key={k} className="rounded-xl border border-white/10 bg-ink-800 p-6">
                      <h2 className="font-display text-xl font-bold capitalize text-gold-300">{c?.title || (k === "about" ? "Who we are" : k)}</h2>
                      {c?.body ? <p className="mt-3 whitespace-pre-line break-words leading-relaxed text-stone-300">{c.body}</p> : <p className="mt-3 text-sm text-stone-500">Not published yet.</p>}
                    </div>
                  );
                })}
              </section>

              <section>
                <SectionHeading eyebrow="Leadership" title="Our officers" />
                {data.officers.length ? (
                  <ul className="grid gap-5 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {data.officers.map((o) => (
                      <li key={o.id} className="overflow-hidden rounded-xl border border-white/10 bg-ink-800">
                        <div className="aspect-square">{safeUrl(o.photo_url) ? <img src={safeUrl(o.photo_url)} alt={o.name} loading="lazy" className="h-full w-full object-cover" /> : <Poster title={o.name} />}</div>
                        <div className="p-4">
                          <h3 className="break-words font-semibold text-white">{o.name}</h3>
                          <p className="text-sm font-medium text-gold-400">{o.position}</p>
                          {o.bio && <p className="mt-2 line-clamp-4 break-words text-sm text-stone-400">{o.bio}</p>}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : <DarkEmpty title="Officers will be listed here" />}
              </section>

              <section>
                <SectionHeading eyebrow="History" title="Our timeline" />
                {data.timeline.length ? (
                  <ol className="relative ml-3 space-y-8 border-l border-gold-400/40 pl-6 sm:ml-4 sm:pl-8">
                    {data.timeline.map((t) => (
                      <li key={t.id} className="relative">
                        <span className="absolute -left-[1.95rem] top-1.5 h-3 w-3 rounded-full bg-gold-400 ring-4 ring-ink-950 sm:-left-[2.45rem]" aria-hidden="true" />
                        <p className="font-display text-lg font-bold text-gold-300">{t.year}</p>
                        <h3 className="font-semibold text-white">{t.title}</h3>
                        {t.description && <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-stone-400">{t.description}</p>}
                      </li>
                    ))}
                  </ol>
                ) : <DarkEmpty title="Timeline coming soon" />}
              </section>
            </div>
          )}
        </PublicState>
      </Container>
    </>
  );
}
