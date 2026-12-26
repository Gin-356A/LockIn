import type { ReactNode } from "react";

interface PageShellProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}

export function PageShell({
  title,
  subtitle,
  actions,
  wide = false,
  children,
}: PageShellProps) {
  return (
    <div className="flex-1 overflow-y-auto px-6 py-8 sm:px-10 sm:py-10">
      <div className={`mx-auto w-full ${wide ? "max-w-[1060px]" : "max-w-[860px]"}`}>
        <header className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
          <div className="min-w-0">
            <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-ink">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1 text-[13px] text-ink-muted">{subtitle}</p>
            )}
          </div>
          {actions && (
            <div className="flex flex-wrap items-center gap-2">{actions}</div>
          )}
        </header>
        {children}
      </div>
    </div>
  );
}
