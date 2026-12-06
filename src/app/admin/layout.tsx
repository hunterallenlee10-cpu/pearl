import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Dashboard", template: "%s · Pearl Bakery dashboard" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return (
    <div data-admin-shell className="bg-parchment text-espresso min-h-dvh">
      {children}
    </div>
  );
}
