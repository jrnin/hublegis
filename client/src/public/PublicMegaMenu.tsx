import React from "react";
import { Link } from "wouter";
import { ChevronRight } from "lucide-react";

export interface PublicMenuItem {
  name: string;
  description: string;
  href: string;
  external: boolean;
  newTab?: boolean;
  icon?: React.ComponentType<{ size?: number; className?: string }>;
}

export interface PublicMenuCategory {
  category: string;
  items: PublicMenuItem[];
  icon?: React.ComponentType<{ size?: number; className?: string }>;
}

interface PublicMegaMenuProps {
  title: string;
  categories: PublicMenuCategory[];
  selectedCategory: number;
  onSelectCategory: (index: number) => void;
  onNavigate: () => void;
  compact?: boolean;
  dark?: boolean;
}

export default function PublicMegaMenu({
  title,
  categories,
  selectedCategory,
  onSelectCategory,
  onNavigate,
  compact = false,
  dark = false,
}: PublicMegaMenuProps) {
  const menuId = React.useId();
  const categoryId = (index: number) => `public-menu-${menuId}-category-${index}`;
  const panelId = `public-menu-${menuId}-panel`;
  const activeCategory = categories[selectedCategory] ?? categories[0];

  const selectByKeyboard = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex = index;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") nextIndex = (index + 1) % categories.length;
    else if (event.key === "ArrowUp" || event.key === "ArrowLeft") nextIndex = (index - 1 + categories.length) % categories.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = categories.length - 1;
    else return;
    event.preventDefault();
    onSelectCategory(nextIndex);
    document.getElementById(categoryId(nextIndex))?.focus();
  };

  if (!activeCategory) return null;

  return (
    <section
      aria-label={`${title} — navegação por categoria`}
      className={`public-mega-menu dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${compact ? "max-h-[min(60dvh,560px)] overflow-y-auto" : "overflow-hidden"} rounded-2xl border shadow-[0_22px_60px_-28px_rgba(20,39,68,.35)] ${
        dark ? "border-slate-700 bg-slate-900 text-slate-100" : "border-slate-200 bg-white text-slate-800"
      } ${compact ? "w-full" : "w-[calc(100vw-2rem)] max-w-[1000px]"}`}
    >
      <header className={`flex min-h-[64px] items-center gap-4 border-b px-5 py-3 sm:px-7 dark:border-slate-700 ${dark ? "border-slate-700" : "border-slate-200"}`}>
        <span className="h-6 w-[5px] shrink-0 rounded-full bg-[#0B663C]" aria-hidden="true" />
        <h2 className="text-[17px] font-semibold tracking-[-0.02em]">{title}</h2>
      </header>
      <div className={`grid min-h-[300px] ${compact ? "grid-cols-1 max-h-[min(60dvh,560px)]" : "grid-cols-1 sm:grid-cols-[minmax(220px,30%)_1fr] max-h-[min(68vh,620px)]"}`}>
        <div className={`${compact ? "border-b p-3" : "border-b p-3 sm:border-b-0 sm:border-r sm:p-4"} overflow-y-auto dark:border-slate-700 dark:bg-slate-800/70 ${dark ? "border-slate-700 bg-slate-800/70" : "border-slate-200 bg-slate-50/80"}`}>
          <div role="tablist" aria-label={`${title}: categorias`} aria-orientation={compact ? "horizontal" : "vertical"} className={compact ? "flex gap-2 overflow-x-auto pb-1" : "flex gap-2 overflow-x-auto pb-1 sm:block sm:space-y-2 sm:overflow-visible sm:pb-0"}>
            {categories.map((category, index) => {
              const selected = selectedCategory === index;
              const CategoryIcon = category.icon;
              return (
                <button
                  key={category.category}
                  id={categoryId(index)}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={panelId}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => onSelectCategory(index)}
                  onKeyDown={(event) => selectByKeyboard(event, index)}
                  className={`flex min-h-14 ${compact ? "min-w-[210px]" : "min-w-[210px] sm:min-w-0"} w-full items-center justify-between gap-3 rounded-[16px] px-4 py-2.5 text-left text-[15px] font-medium leading-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#169E58] focus-visible:ring-offset-2 ${
                    selected
                      ? dark ? "bg-slate-700 text-white shadow-sm" : "bg-white text-[#0B663C] shadow-sm ring-1 ring-slate-200 dark:bg-slate-700 dark:text-white dark:ring-slate-600"
                      : dark ? "text-slate-300 hover:bg-slate-700/70" : "text-slate-600 hover:bg-white/80 hover:text-[#0B663C] dark:text-slate-300 dark:hover:bg-slate-700/70 dark:hover:text-white"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">{CategoryIcon && <CategoryIcon size={16} className="shrink-0 text-[#0B663C]" aria-hidden="true" />}<span className="truncate">{category.category}</span></span>
                  <span className={`flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-2 text-xs font-medium ${
                    selected ? "bg-green-100 text-[#0B663C]" : dark ? "bg-slate-700 text-slate-300" : "bg-slate-200/70 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                  }`}>{category.items.length}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div
          id={panelId}
          role="tabpanel"
          aria-labelledby={categoryId(selectedCategory)}
          className="overflow-y-auto px-5 py-5 sm:px-6 sm:py-6"
        >
          <h3 className={`border-b pb-3 text-[15px] font-semibold tracking-[-0.015em] dark:border-slate-700 ${dark ? "border-slate-700" : "border-slate-200"}`}>
            {activeCategory.category}
          </h3>
          <div className={`grid grid-cols-1 gap-x-4 ${compact ? "" : "sm:grid-cols-2"}`}>
            {activeCategory.items.map((item) => {
              const ItemIcon = item.icon;
              const contents = (
                <>
                  {ItemIcon && <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] ${
                    dark ? "bg-green-950/80 text-green-200" : "bg-green-50 text-[#0B663C] dark:bg-green-950/80 dark:text-green-200"
                  }`}>
                    <ItemIcon size={20} aria-hidden="true" />
                  </span>}
                  <span className="min-w-0 flex-1 text-[15px] font-medium leading-5">{item.name}</span>
                  <ChevronRight size={17} className={`shrink-0 ${dark ? "text-slate-400" : "text-slate-400"}`} aria-hidden="true" />
                </>
              );
              const className = `group flex min-h-[76px] min-w-0 items-center gap-3 rounded-xl px-2 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#169E58] ${
                dark ? "hover:bg-slate-800" : "hover:bg-slate-50 dark:hover:bg-slate-800"
              }`;
              return item.external || item.newTab ? (
                <a
                  key={item.name}
                  href={item.href}
                  target={item.newTab ? "_blank" : undefined}
                  rel={item.newTab ? "noopener noreferrer" : undefined}
                  className={className}
                  onClick={onNavigate}
                >
                  {contents}
                </a>
              ) : (
                <Link key={item.name} href={item.href} className={className} onClick={onNavigate}>
                  {contents}
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}