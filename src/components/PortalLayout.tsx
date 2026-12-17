import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { adminNav, memberBottomNav, memberNav, type NavGroup } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { Icon } from "./Icon";
import { Logo } from "./Logo";

function NavList({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  return (
    <nav aria-label="Portal navigation" className="space-y-5">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="mb-1.5 px-3 text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-white/40">{g.title}</p>
          <ul className="space-y-0.5">
            {g.items.map((it) => (
              <li key={it.to}>
                <NavLink
                  to={it.to}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                      isActive ? "bg-gold-400/15 text-gold-300" : "text-white/75 hover:bg-white/5 hover:text-white",
                    )
                  }
                >
                  <Icon name={it.icon} className="h-[1.15rem] w-[1.15rem] shrink-0" />
                  <span className="truncate">{it.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function SidebarBody({ kind, groups, onNavigate }: { kind: "admin" | "member"; groups: NavGroup[]; onNavigate?: () => void }) {
  const { access, signOut } = useAuth();
  const navigate = useNavigate();
  const roleNames = access?.roles.filter((r) => (kind === "admin" ? r.is_admin : true)).map((r) => r.name).join(", ");
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="px-4 pb-4 pt-5">
        <Link to="/" onClick={onNavigate} aria-label="Circulo De Entablado home">
          <Logo />
        </Link>
        <p className="mt-3 inline-block rounded-full bg-gold-400/15 px-2.5 py-0.5 text-[0.68rem] font-semibold uppercase tracking-wider text-gold-300">
          {kind === "admin" ? "Admin Portal" : "Member Portal"}
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        <NavList groups={groups} onNavigate={onNavigate} />
        <div className="mt-5 border-t border-white/10 pt-4">
          <ul className="space-y-0.5 text-sm">
            {kind === "admin" && access?.is_member && (
              <li>
                <Link to="/member/dashboard" onClick={onNavigate} className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-white/75 hover:bg-white/5">
                  <Icon name="user" className="h-[1.15rem] w-[1.15rem]" /> Member Portal
                </Link>
              </li>
            )}
            {kind === "member" && access?.is_admin && (
              <li>
                <Link to="/admin/dashboard" onClick={onNavigate} className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-white/75 hover:bg-white/5">
                  <Icon name="shield" className="h-[1.15rem] w-[1.15rem]" /> Admin Portal
                </Link>
              </li>
            )}
            <li>
              <Link to="/" onClick={onNavigate} className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-white/75 hover:bg-white/5">
                <Icon name="external" className="h-[1.15rem] w-[1.15rem]" /> Public website
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="safe-bottom border-t border-white/10 p-3">
        <div className="mb-2 flex items-center gap-3 px-1">
          <Avatar name={access?.full_name} url={access?.avatar_url} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{access?.full_name}</p>
            <p className="truncate text-xs text-white/50">{roleNames}</p>
          </div>
        </div>
        <button
          onClick={async () => {
            await signOut();
            navigate("/login", { replace: true });
          }}
          className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-white/75 hover:bg-white/5 hover:text-white"
        >
          <Icon name="logout" className="h-[1.15rem] w-[1.15rem]" /> Sign out
        </button>
      </div>
    </div>
  );
}

export function Avatar({ name, url, size = "h-9 w-9" }: { name?: string | null; url?: string | null; size?: string }) {
  const initials = (name ?? "?").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
  return url ? (
    <img src={url} alt="" className={cn("shrink-0 rounded-full object-cover", size)} />
  ) : (
    <span className={cn("flex shrink-0 items-center justify-center rounded-full bg-crimson-600 text-sm font-bold text-white", size)}>{initials}</span>
  );
}

export function PortalLayout({ kind }: { kind: "admin" | "member" }) {
  const { access, can } = useAuth();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const location = useLocation();

  const groups =
    kind === "admin"
      ? adminNav
          .map((g) => ({ ...g, items: g.items.filter((i) => !i.perm || can(i.perm)) }))
          .filter((g) => g.items.length)
      : memberNav;

  useEffect(() => setOpen(false), [location.pathname]);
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
  useEffect(() => window.scrollTo({ top: 0 }), [location.pathname]);

  // Unread notifications (realtime)
  useEffect(() => {
    if (kind !== "member") return;
    const load = () =>
      supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null).then(({ count }) => setUnread(count ?? 0));
    load();
    const ch = supabase
      .channel("portal-notifications")
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications" }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [kind]);

  return (
    <div className="min-h-dvh bg-stone-100">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 bg-ink-900 lg:block xl:w-72">
        <SidebarBody kind={kind} groups={groups} />
      </aside>

      {/* Mobile / tablet top bar */}
      <header className="safe-top sticky top-0 z-40 flex h-14 items-center justify-between border-b border-white/10 bg-ink-900 px-3 sm:px-5 lg:hidden">
        <button onClick={() => setOpen(true)} aria-label="Open navigation menu" aria-expanded={open} className="flex h-11 w-11 items-center justify-center rounded-lg text-white hover:bg-white/10">
          <Icon name="menu" />
        </button>
        <Link to="/" aria-label="Circulo De Entablado home">
          <Logo compact />
        </Link>
        {kind === "member" ? (
          <Link to="/member/dashboard" aria-label={`Notifications, ${unread} unread`} className="relative flex h-11 w-11 items-center justify-center rounded-lg text-white hover:bg-white/10">
            <Icon name="bell" />
            {unread > 0 && <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-crimson-500 px-1 text-[0.65rem] font-bold">{unread > 9 ? "9+" : unread}</span>}
          </Link>
        ) : (
          <Avatar name={access?.full_name} url={access?.avatar_url} size="h-9 w-9" />
        )}
      </header>

      {/* Drawer */}
      {open && (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="drawer-in-left absolute inset-y-0 left-0 w-[85%] max-w-xs bg-ink-900 shadow-2xl" role="dialog" aria-modal="true" aria-label="Navigation">
            <button onClick={() => setOpen(false)} aria-label="Close navigation menu" className="absolute right-2 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-lg text-white/80 hover:bg-white/10">
              <Icon name="x" />
            </button>
            <SidebarBody kind={kind} groups={groups} onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}

      <main className={cn("lg:pl-64 xl:pl-72", kind === "member" && "pb-24 lg:pb-0")}>
        {/* Desktop top strip */}
        <div className="hidden h-14 items-center justify-end gap-4 border-b border-stone-200 bg-white px-8 lg:flex">
          {kind === "member" && (
            <Link to="/member/dashboard" className="relative flex h-10 w-10 items-center justify-center rounded-full text-stone-600 hover:bg-stone-100" aria-label={`Notifications, ${unread} unread`}>
              <Icon name="bell" />
              {unread > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-crimson-600 px-1 text-[0.65rem] font-bold text-white">{unread > 9 ? "9+" : unread}</span>}
            </Link>
          )}
          <div className="flex items-center gap-2">
            <Avatar name={access?.full_name} url={access?.avatar_url} />
            <span className="text-sm font-medium text-stone-800">{access?.full_name}</span>
          </div>
        </div>
        <div className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
          <Outlet />
        </div>
      </main>

      {/* Member bottom navigation (one-handed use) */}
      {kind === "member" && (
        <nav aria-label="Quick navigation" className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-ink-900 lg:hidden">
          <ul className="mx-auto grid max-w-xl grid-cols-5">
            {memberBottomNav.map((it) => (
              <li key={it.to}>
                <NavLink
                  to={it.to}
                  className={({ isActive }) =>
                    cn("flex min-h-14 flex-col items-center justify-center gap-0.5 text-[0.68rem] font-medium", isActive ? "text-gold-300" : "text-white/60")
                  }
                >
                  <Icon name={it.icon} className="h-5 w-5" />
                  {it.label}
                </NavLink>
              </li>
            ))}
            <li>
              <button onClick={() => setOpen(true)} className="flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-[0.68rem] font-medium text-white/60">
                <Icon name="menu" className="h-5 w-5" />
                More
              </button>
            </li>
          </ul>
        </nav>
      )}
    </div>
  );
}
