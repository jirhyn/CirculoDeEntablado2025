import { useState, type FormEvent } from "react";
import { Container, PageHero } from "@/components/PublicBits";
import { Alert, Button, Field, inputCls } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { supabase } from "@/lib/supabase";
import { useAsync } from "@/lib/useAsync";
import { errorMessage } from "@/lib/supabase";
import { isEmail, type Row } from "@/lib/utils";

type Errors = Record<string, string>;

export function JoinUs() {
  const { data } = useAsync(async () => {
    const [content, committees] = await Promise.all([
      supabase.from("site_content").select("key,title,body").in("key", ["join_requirements", "join_benefits"]).eq("is_published", true).then((r) => (r.data ?? []) as Row[]),
      supabase.from("committees").select("id,name").order("name").then((r) => (r.data ?? []) as Row[]),
    ]);
    return { content, committees };
  }, []);
  const blank = { full_name: "", email: "", contact_number: "", student_number: "", college: "", course: "", year_level: "", preferred_committee: "", reason: "", website: "" };
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  const req = data?.content.find((c) => c.key === "join_requirements");
  const ben = data?.content.find((c) => c.key === "join_benefits");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const er: Errors = {};
    if (f.full_name.trim().length < 2) er.full_name = "Enter your full name.";
    if (!isEmail(f.email)) er.email = "Enter a valid email address.";
    if (f.reason.length > 2000) er.reason = "Please keep this under 2000 characters.";
    setErrors(er);
    if (Object.keys(er).length) return;
    if (f.website) return setDone(true); // honeypot: silently drop bots
    setBusy(true);
    const nz = (s: string) => (s.trim() ? s.trim() : null);
    const { error } = await supabase.from("membership_applications").insert({
      full_name: f.full_name.trim(), email: f.email.trim().toLowerCase(), contact_number: nz(f.contact_number), student_number: nz(f.student_number),
      college: nz(f.college), course: nz(f.course), year_level: nz(f.year_level), preferred_committee: nz(f.preferred_committee), reason: nz(f.reason),
    });
    setBusy(false);
    if (error) {
      if (error.code === "23505") return setFormError("An application for this email address is already being reviewed.");
      return setFormError(errorMessage(new Error(error.message)));
    }
    setDone(true);
    setF(blank);
  };

  return (
    <>
      <PageHero eyebrow="Join Us" title="Become part of Circulo De Entablado">Read the membership information, then send us your application.</PageHero>
      <Container className="grid gap-8 lg:grid-cols-[1fr_minmax(0,34rem)] lg:gap-12">
        <div className="space-y-6">
          <div className="rounded-xl border border-white/10 bg-ink-800 p-6">
            <h2 className="font-display text-xl font-bold text-gold-300">{req?.title || "Membership requirements"}</h2>
            {req?.body ? <p className="mt-3 whitespace-pre-line break-words leading-relaxed text-stone-300">{req.body}</p> : <p className="mt-3 text-sm text-stone-500">Requirements have not been published yet. You may still submit an application below.</p>}
          </div>
          {ben?.body && (
            <div className="rounded-xl border border-white/10 bg-ink-800 p-6">
              <h2 className="font-display text-xl font-bold text-gold-300">{ben.title || "Membership benefits"}</h2>
              <p className="mt-3 whitespace-pre-line break-words leading-relaxed text-stone-300">{ben.body}</p>
            </div>
          )}
          <div className="rounded-xl border border-gold-400/30 bg-gold-400/5 p-6">
            <h2 className="font-display text-lg font-bold text-white">How it works</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-stone-300">
              <li>Submit your application. It is saved as <strong>Pending</strong>.</li>
              <li>Authorized officers review it and may approve, decline, or ask for more information.</li>
              <li>If approved, an administrator creates your member account and emails you a secure setup link.</li>
              <li>You set your own password and sign in from the Login page.</li>
            </ol>
            <p className="mt-3 text-xs text-stone-400">Submitting an application does not create an account or grant portal access.</p>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-xl sm:p-7">
          {done ? (
            <div className="py-6 text-center">
              <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><Icon name="check" className="h-7 w-7" /></span>
              <h2 className="font-display text-2xl font-bold text-stone-900">Application received</h2>
              <p className="mt-2 text-sm text-stone-600">Thank you! Your application is now pending review. We'll contact you at the email you provided.</p>
              <Button className="mt-5" variant="secondary" onClick={() => setDone(false)}>Submit another application</Button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="space-y-4">
              <h2 className="font-display text-2xl font-bold text-stone-900">Membership application</h2>
              {formError && <Alert tone="error">{formError}</Alert>}
              <Field label="Full name" htmlFor="j-name" error={errors.full_name} required><input id="j-name" className={inputCls} value={f.full_name} onChange={set("full_name")} autoComplete="name" maxLength={120} /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Email address" htmlFor="j-email" error={errors.email} required><input id="j-email" type="email" inputMode="email" className={inputCls} value={f.email} onChange={set("email")} autoComplete="email" /></Field>
                <Field label="Contact number" htmlFor="j-phone"><input id="j-phone" type="tel" className={inputCls} value={f.contact_number} onChange={set("contact_number")} autoComplete="tel" maxLength={30} /></Field>
                <Field label="Student number" htmlFor="j-sn"><input id="j-sn" className={inputCls} value={f.student_number} onChange={set("student_number")} maxLength={40} /></Field>
                <Field label="Year level" htmlFor="j-yl"><input id="j-yl" className={inputCls} value={f.year_level} onChange={set("year_level")} maxLength={40} /></Field>
                <Field label="College / Department" htmlFor="j-col"><input id="j-col" className={inputCls} value={f.college} onChange={set("college")} maxLength={120} /></Field>
                <Field label="Course" htmlFor="j-course"><input id="j-course" className={inputCls} value={f.course} onChange={set("course")} maxLength={120} /></Field>
              </div>
              <Field label="Preferred committee" htmlFor="j-com">
                <select id="j-com" className={inputCls} value={f.preferred_committee} onChange={set("preferred_committee")}>
                  <option value="">No preference</option>
                  {data?.committees.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Why do you want to join?" htmlFor="j-why" error={errors.reason}><textarea id="j-why" rows={4} className={inputCls} value={f.reason} onChange={set("reason")} maxLength={2000} /></Field>
              <div className="absolute -left-[9999px]" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} /></label></div>
              <Button type="submit" size="lg" className="w-full" loading={busy}>Submit application</Button>
            </form>
          )}
        </div>
      </Container>
    </>
  );
}

export function Contact() {
  const { data: info } = useAsync(async () => (await supabase.from("site_content").select("title,body").eq("key", "contact_info").maybeSingle()).data as Row | null, []);
  const blank = { name: "", email: "", subject: "", message: "", website: "" };
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const er: Errors = {};
    if (f.name.trim().length < 2) er.name = "Enter your name.";
    if (!isEmail(f.email)) er.email = "Enter a valid email address.";
    if (f.subject.trim().length < 2) er.subject = "Enter a subject.";
    if (f.message.trim().length < 5) er.message = "Write a short message.";
    setErrors(er);
    if (Object.keys(er).length) return;
    if (f.website) return setDone(true);
    setBusy(true);
    const { error } = await supabase.from("inquiries").insert({ name: f.name.trim(), email: f.email.trim(), subject: f.subject.trim(), message: f.message.trim() });
    setBusy(false);
    if (error) return setFormError(errorMessage(new Error(error.message)));
    setDone(true);
    setF(blank);
  };

  return (
    <>
      <PageHero eyebrow="Contact" title="Get in touch">Questions about productions, screenings or collaborations? Send us a message.</PageHero>
      <Container className="grid gap-8 lg:grid-cols-[1fr_minmax(0,34rem)] lg:gap-12">
        <div className="rounded-xl border border-white/10 bg-ink-800 p-6 lg:self-start">
          <h2 className="font-display text-xl font-bold text-gold-300">{info?.title || "Contact information"}</h2>
          {info?.body ? <p className="mt-3 whitespace-pre-line break-words leading-relaxed text-stone-300">{info.body}</p> : <p className="mt-3 text-sm text-stone-400">Use the form and our officers will get back to you.</p>}
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-xl sm:p-7">
          {done ? (
            <div className="py-6 text-center">
              <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><Icon name="check" className="h-7 w-7" /></span>
              <h2 className="font-display text-2xl font-bold text-stone-900">Message sent</h2>
              <p className="mt-2 text-sm text-stone-600">Thank you for reaching out. We'll reply by email.</p>
              <Button className="mt-5" variant="secondary" onClick={() => setDone(false)}>Send another message</Button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="space-y-4">
              <h2 className="font-display text-2xl font-bold text-stone-900">Send a message</h2>
              {formError && <Alert tone="error">{formError}</Alert>}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Your name" htmlFor="c-name" error={errors.name} required><input id="c-name" className={inputCls} value={f.name} onChange={set("name")} autoComplete="name" maxLength={120} /></Field>
                <Field label="Email address" htmlFor="c-email" error={errors.email} required><input id="c-email" type="email" inputMode="email" className={inputCls} value={f.email} onChange={set("email")} autoComplete="email" /></Field>
              </div>
              <Field label="Subject" htmlFor="c-sub" error={errors.subject} required><input id="c-sub" className={inputCls} value={f.subject} onChange={set("subject")} maxLength={160} /></Field>
              <Field label="Message" htmlFor="c-msg" error={errors.message} required><textarea id="c-msg" rows={5} className={inputCls} value={f.message} onChange={set("message")} maxLength={4000} /></Field>
              <div className="absolute -left-[9999px]" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} /></label></div>
              <Button type="submit" size="lg" className="w-full" loading={busy}>Send message</Button>
            </form>
          )}
        </div>
      </Container>
    </>
  );
}
