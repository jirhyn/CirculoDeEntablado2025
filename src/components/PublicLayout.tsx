import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { publicNav } from "@/lib/nav";
import { useAuth } from "@/context/AuthContext";
import { useAsync } from "@/lib/useAsync";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { SetupNotice } from "./ui";

export function PublicLayout() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { access, home, configured } = useAuth();
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  const { data: contact } = useAsync(async () => {
    const { data } = await supabase.from("site_content").select("title,body").eq("key", "contact_info").maybeSingle();
    return data;
  }, []);

  const linkCls = ({ isActive }: { isActive: boolean }) =>
    cn(
      "rounded-md px-3 py-2 text-sm font-medium transition-colors",
      isActive ? "text-gold-300" : "text-white/80 hover:text-white",
    );

  return (
    <div className="flex min-h-dvh flex-col bg-ink-950 text-stone-200">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[100] focus:rounded focus:bg-gold-400 focus:px-3 focus:py-2 focus:text-ink-950">
        Skip to content
      </a>
      <header
        className={cn(
          "safe-top sticky top-0 z-50 border-b transition-colors",
          scrolled || open ? "border-white/10 bg-ink-950/95 backdrop-blur" : "border-transparent bg-ink-950/70 backdrop-blur-sm",
        )}
      >
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link to="/" aria-label="Circulo De Entablado — home" className="shrink-0">
            <Logo />
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-0.5 xl:flex">
            {publicNav.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === "/"} className={linkCls}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link
              to={access ? home : "/login"}
              aria-label={access ? "Go to dashboard" : "Member and administrator login"}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-gold-400 px-3 text-sm font-semibold text-ink-950 hover:bg-gold-300 sm:px-4"
            >
              <Icon name={access ? "grid" : "lock"} className="h-4 w-4" />
              <span className="hidden min-[400px]:inline">{access ? "Dashboard" : "Login"}</span>
            </Link>
            <button
              onClick={() => setOpen(true)}
              aria-label="Open menu"
              aria-expanded={open}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-white hover:bg-white/10 xl:hidden"
            >
              <Icon name="menu" />
            </button>
          </div>
        </div>
      </header>

      {open && (
        <div className="fixed inset-0 z-[60] xl:hidden">
          <div className="absolute inset-0 bg-black/70" onClick={() => setOpen(false)} aria-hidden="true" />
          <div role="dialog" aria-modal="true" aria-label="Menu" className="drawer-in-right safe-top absolute inset-y-0 right-0 flex w-[85%] max-w-sm flex-col bg-ink-900 shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
              <Logo compact />
              <button onClick={() => setOpen(false)} aria-label="Close menu" className="flex h-11 w-11 items-center justify-center rounded-lg text-white hover:bg-white/10">
                <Icon name="x" />
              </button>
            </div>
            <nav aria-label="Mobile" className="flex-1 overflow-y-auto p-3">
              <ul className="space-y-1">
                {publicNav.map((n) => (
                  <li key={n.to}>
                    <NavLink
                      to={n.to}
                      end={n.to === "/"}
                      className={({ isActive }) =>
                        cn("flex min-h-12 items-center rounded-lg px-4 text-base font-medium", isActive ? "bg-gold-400/15 text-gold-300" : "text-white/85 hover:bg-white/5")
                      }
                    >
                      {n.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="safe-bottom border-t border-white/10 p-4">
              <Link to={access ? home : "/login"} className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-gold-400 font-semibold text-ink-950">
                <Icon name="lock" className="h-4 w-4" /> {access ? "Go to my dashboard" : "Member & Admin Login"}
              </Link>
            </div>
          </div>
        </div>
      )}

      <main id="main" className="flex-1">
        {!configured && (
          <div className="mx-auto max-w-4xl px-4 pt-6">
            <SetupNotice />
          </div>
        )}
        <Outlet />
      </main>

      <footer className="border-t border-white/10 bg-ink-900">
        <div className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          <div className="sm:col-span-2 lg:col-span-1">
            <Logo />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-stone-400">
              A theater and film organization bringing stories to the stage and screen.
            </p>
          </div>
          <div>
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-gold-400">Explore</h3>
            <ul className="space-y-2 text-sm">
              {[["/theater", "Theater"], ["/film", "Film"], ["/events", "Events & Schedules"], ["/tickets", "Ticket Information"]].map(([to, l]) => (
                <li key={to}><Link className="text-stone-300 hover:text-white" to={to}>{l}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-gold-400">Organization</h3>
            <ul className="space-y-2 text-sm">
              {[["/about", "About & Officers"], ["/announcements", "Announcements"], ["/gallery", "Gallery"], ["/join", "Join Us"], ["/contact", "Contact"]].map(([to, l]) => (
                <li key={to}><Link className="text-stone-300 hover:text-white" to={to}>{l}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-gold-400">{contact?.title || "Contact"}</h3>
            {contact?.body ? (
              <p className="whitespace-pre-line break-words text-sm text-stone-300">{contact.body}</p>
            ) : (
              <p className="text-sm text-stone-400">
                Reach us through the <Link to="/contact" className="underline hover:text-white">contact form</Link>.
              </p>
            )}
          </div>
        </div>
        <div className="border-t border-white/10 px-4 py-4 text-center text-xs text-stone-500">
          © {new Date().getFullYear()} Circulo De Entablado. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
