import { Link } from "wouter";
import { ChevronRight } from "lucide-react";
import { getPublicBreadcrumbs } from "./publicBreadcrumbs";

interface PublicBreadcrumbProps {
  pathname: string;
}

export default function PublicBreadcrumb({ pathname }: PublicBreadcrumbProps) {
  const items = getPublicBreadcrumbs(pathname);
  if (items.length === 0) return null;

  return (
    <nav aria-label="Trilha de navegação" className="public-breadcrumb border-b border-emerald-950/10 bg-[hsl(var(--background))]">
      <ol className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-3 text-sm sm:px-6">
        {items.map((item, index) => {
          const isCurrent = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="inline-flex min-w-0 items-center gap-2">
              {index > 0 && (
                <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-900/45" />
              )}
              {isCurrent ? (
                <span aria-current="page" className="break-words font-medium text-foreground">
                  {item.label}
                </span>
              ) : (
                <Link
                  href={item.href || "/"}
                  className="rounded-sm text-emerald-900 underline-offset-4 transition-colors hover:text-emerald-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--ring))] dark:text-emerald-200 dark:hover:text-emerald-100"
                >
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
