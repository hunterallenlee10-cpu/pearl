"use client";

import { useActionState } from "react";
import { setDropStatus } from "@/app/admin/actions/drops";
import { Status, Submit } from "./ui";

const LABEL: Record<string, string> = {
  open: "Open now",
  close: "Close now",
  schedule: "Schedule",
  draft: "Back to draft",
  archive: "Archive",
  unarchive: "Bring back",
};

export function DropStatusButtons({ id, moves }: { id: string; moves: string[] }) {
  const [state, run] = useActionState(setDropStatus, null);
  return (
    <form action={run}>
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap gap-2">
        {moves.map((m, i) => (
          <Submit
            key={m}
            name="to"
            value={m}
            className={`btn ${i === 0 ? "btn-primary" : "btn-secondary"}`}
            pending="…"
          >
            {LABEL[m]}
          </Submit>
        ))}
      </div>
      <Status state={state} />
    </form>
  );
}
