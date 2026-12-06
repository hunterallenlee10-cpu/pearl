import { requireAdmin } from "@/lib/admin";
import { countNewQuotes } from "@/lib/admin-data";
import { AdminNav } from "@/components/admin/AdminNav";

export const dynamic = "force-dynamic";

export default async function DashLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const newQuotes = await countNewQuotes().catch(() => 0);
  return (
    <>
      <AdminNav newQuotes={newQuotes} />
      <div className="mx-auto max-w-6xl px-4 pt-6 pb-28 md:pb-16">{children}</div>
    </>
  );
}
