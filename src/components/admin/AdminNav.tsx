"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/admin/login/actions";

const I = {
  today:
    "M12 3v2m0 14v2m9-9h-2M5 12H3m15.4-6.4-1.4 1.4M7 17l-1.4 1.4m12.8 0L17 17M7 7 5.6 5.6M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  drops: "M4 8h16v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V8Zm0 0 2-4h12l2 4M9 12h6",
  orders: "M6 3h12v18l-3-2-3 2-3-2-3 2V3Zm3 5h6m-6 4h6m-6 4h3",
  menu: "M7 3c3 0 5 2 5 5 0-3 2-5 5-5M5 9h14l-1 11H6L5 9Zm4 4v3m3-3v3m3-3v3",
  people:
    "M16 19v-1a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v1m16 0v-1a4 4 0 0 0-3-3.9M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm6-6a3 3 0 0 1 0 6",
};

export const TABS = [
  { href: "/admin", label: "Today", icon: I.today },
  { href: "/admin/drops", label: "Drops", icon: I.drops },
  { href: "/admin/orders", label: "Orders", icon: I.orders },
  { href: "/admin/menu", label: "Menu", icon: I.menu },
  { href: "/admin/people", label: "People", icon: I.people },
];
const MORE = [
  { href: "/admin/bake", label: "Bake list" },
  { href: "/admin/quotes", label: "Quotes" },
  { href: "/admin/settings", label: "Settings" },
];

const active = (path: string, href: string) =>
  href === "/admin" ? path === "/admin" : path.startsWith(href);

export function AdminNav({ newQuotes }: { newQuotes: number }) {
  const path = usePathname();
  const quoteBadge =
    newQuotes > 0 ? (
      <span className="bg-wheat-ink text-flour ml-1.5 rounded-full px-1.5 text-xs font-bold">
        {newQuotes}
        <span className="sr-only"> new</span>
      </span>
    ) : null;
  return (
    <>
      <header
        data-admin-chrome
        className="bg-flour/95 sticky top-0 z-40 shadow-[0_1px_0_rgb(91_58_36/0.1)] backdrop-blur"
      >
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <Link href="/admin" className="font-display text-crust mr-auto text-xl whitespace-nowrap">
            Pearl<span className="hidden italic sm:inline"> dashboard</span>
          </Link>
          <nav aria-label="Dashboard" className="hidden items-center gap-1 md:flex">
            {[...TABS, ...MORE].map((t) => (
              <Link
                key={t.href}
                href={t.href}
                aria-current={active(path, t.href) ? "page" : undefined}
                className="aria-[current=page]:bg-crust aria-[current=page]:text-flour hover:bg-parchment flex min-h-11 items-center rounded-full px-3.5 text-[0.95rem] font-semibold"
              >
                {t.label}
                {t.href === "/admin/quotes" ? quoteBadge : null}
              </Link>
            ))}
          </nav>
          <nav aria-label="More" className="flex items-center gap-1 md:hidden">
            {MORE.map((t) => (
              <Link
                key={t.href}
                href={t.href}
                aria-current={active(path, t.href) ? "page" : undefined}
                className="aria-[current=page]:bg-crust aria-[current=page]:text-flour flex min-h-11 items-center rounded-full px-2.5 text-sm font-semibold whitespace-nowrap"
              >
                {t.label}
                {t.href === "/admin/quotes" ? quoteBadge : null}
              </Link>
            ))}
          </nav>
          <form action={signOut} className="hidden md:block">
            <button className="text-crust-soft hover:text-crust min-h-11 px-2 text-sm underline underline-offset-2">
              Sign out
            </button>
          </form>
        </div>
      </header>
      <nav
        data-admin-chrome
        aria-label="Dashboard tabs"
        className="bg-flour fixed inset-x-0 bottom-0 z-40 border-t border-[rgb(91_58_36/0.12)] pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="grid grid-cols-5">
          {TABS.map((t) => (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active(path, t.href) ? "page" : undefined}
                className="text-crust-soft aria-[current=page]:text-crust flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold"
              >
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden
                  className="size-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.7}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d={t.icon} />
                </svg>
                <span className="in-aria-[current=page]:border-crust border-b-2 border-transparent">
                  {t.label}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
