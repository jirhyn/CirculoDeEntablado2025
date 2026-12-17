import { cn } from "@/lib/utils";

export function LogoMark({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" role="img" aria-label="Circulo De Entablado logo">
      <defs>
        <linearGradient id="ce-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6e3b4" />
          <stop offset="1" stopColor="#c99a3b" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="#0a0a0f" stroke="url(#ce-gold)" strokeWidth="2.5" />
      <path d="M13 47V30a19 19 0 0 1 38 0v17z" fill="#a01f25" />
      <path d="M13 47V30a19 19 0 0 1 8-15.5C20 24 21 38 24 47z" fill="#7f181d" />
      <path d="M51 47V30a19 19 0 0 0-8-15.5C44 24 43 38 40 47z" fill="#7f181d" />
      <path d="M24 47c0-12 3-24 8-30 5 6 8 18 8 30z" fill="#0a0a0f" opacity=".85" />
      <path d="M32 17l2 4.2 4.6.6-3.3 3.2.8 4.6L32 27.4l-4.1 2.2.8-4.6-3.3-3.2 4.6-.6z" fill="url(#ce-gold)" />
      <rect x="10" y="47" width="44" height="3.5" rx="1.5" fill="url(#ce-gold)" />
    </svg>
  );
}

export function Logo({ className, compact = false, light = true }: { className?: string; compact?: boolean; light?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark className="h-9 w-9 shrink-0 sm:h-10 sm:w-10" />
      <span className={cn("font-display leading-none", light ? "text-white" : "text-ink-900")}>
        <span className={cn("block font-bold tracking-wide", compact ? "text-sm" : "text-base sm:text-lg")}>
          Circulo De
        </span>
        <span className="block text-[0.7rem] font-semibold uppercase tracking-[0.28em] text-gold-400 sm:text-xs">
          Entablado
        </span>
      </span>
    </span>
  );
}
