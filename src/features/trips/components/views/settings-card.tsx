import type { ReactNode } from "react";

/** One card of Trip settings: a heading, an optional action at its end, and its content. */
export function SettingsCard({
  action, children, title,
}: { title: string, action?: ReactNode, children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-4 rounded-2xl border border-border bg-card px-4 py-5 shadow-xs sm:px-5">
      <div className="flex items-center gap-3">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {action && <div className="ms-auto">{action}</div>}
      </div>
      {children}
    </section>
  );
}
