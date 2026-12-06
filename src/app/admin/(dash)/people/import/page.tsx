import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { PageTitle } from "@/components/admin/bits";
import { CsvImport } from "@/components/admin/CsvImport";

export const metadata = { title: "Import people" };

export default async function ImportPage() {
  await requireAdmin();
  return (
    <>
      <p className="mb-2">
        <Link href="/admin/people" className="underline underline-offset-2">
          People
        </Link>
      </p>
      <PageTitle title="Import people" sub="Bring in customers from a spreadsheet." />
      <CsvImport />
    </>
  );
}
