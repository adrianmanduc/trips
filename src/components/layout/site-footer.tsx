import { Logo } from "@/components/ui/logo";
import { useText } from "@/hooks/use-text";
import { brand } from "@/utils/brand";
import { cn } from "@/utils/styles";

type SiteFooterProps = {
  /**
   * `full` (member pages): the TRIPS lockup and motto on one side, the credit
   * on the other. `credit` (pages that already show the logo): the credit line alone.
   */
  variant?: "full" | "credit",
  className?: string
};

function Credit() {
  const t = useText("common.footer");

  return (
    <p className="text-sm text-muted-foreground">
      {t.rich("credit", {
        author: (name) => (
          <a
            className={`
              rounded-sm py-1 font-medium text-foreground underline decoration-border decoration-1 underline-offset-[5px]
              transition-colors hover:decoration-brand focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none
              motion-reduce:transition-none
            `}
            href={brand.author.url}
            rel="noopener"
            target="_blank"
          >
            {name}
          </a>
        ),
        name: brand.author.name,
        // A plain string: number formatting would print "2,026".
        year: String(new Date().getFullYear()),
      })}
    </p>
  );
}

/** The quiet end of every page: what this is, and who made it. */
export function SiteFooter({ className, variant = "full" }: SiteFooterProps) {
  const t = useText("common.footer");

  if (variant === "credit") {
    return (
      <footer className={cn("px-4 py-6 text-center", className)}>
        <Credit />
      </footer>
    );
  }

  return (
    <footer className={cn("border-t border-border/60", className)}>
      <div className="container mx-auto flex flex-col items-center gap-4 px-4 py-8 sm:flex-row sm:items-end sm:justify-between sm:px-5">
        <div className="flex flex-col items-center gap-1.5 sm:items-start">
          <Logo size="2xs" />
          <p className="text-sm text-muted-foreground">{t("motto")}</p>
        </div>
        <Credit />
      </div>
    </footer>
  );
}
