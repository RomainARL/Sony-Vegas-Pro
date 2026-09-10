import { useEffect, useState } from "react";
import { updateSettings } from "../../lib/db";

function daysUntil(dateIso: string): number {
  const target = new Date(dateIso + "T00:00:00");
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((target.getTime() - startOfToday.getTime()) / (1000 * 60 * 60 * 24));
}

export default function Countdown({ examDate }: { examDate: string | null }) {
  const [editing, setEditing] = useState(!examDate);
  const [draft, setDraft] = useState(examDate ?? "");

  useEffect(() => {
    setEditing(!examDate);
    setDraft(examDate ?? "");
  }, [examDate]);

  if (editing) {
    return (
      <div className="flex flex-col items-center gap-3 py-10">
        <p className="text-sm uppercase tracking-widest text-neutral-500">Date de l'examen</p>
        <div className="flex gap-2">
          <input
            type="date"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="rounded border border-neutral-400 bg-transparent px-3 py-2 text-lg dark:border-neutral-600"
          />
          <button
            disabled={!draft}
            onClick={() => updateSettings({ examDate: draft })}
            className="rounded bg-neutral-900 px-4 py-2 text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900"
          >
            Valider
          </button>
        </div>
      </div>
    );
  }

  const days = daysUntil(examDate!);
  const label =
    days > 1 ? `jours avant l'examen` : days === 1 ? `jour avant l'examen` : days === 0 ? "C'est aujourd'hui" : "Examen passé";

  return (
    <div className="flex flex-col items-center gap-1 py-10 select-none">
      <div
        className="font-mono font-semibold tracking-tight text-neutral-900 dark:text-neutral-50"
        style={{ fontSize: "clamp(72px, 14vw, 160px)", lineHeight: 1 }}
      >
        {days >= 0 ? `J-${days}` : `J+${-days}`}
      </div>
      <p className="text-sm uppercase tracking-[0.2em] text-neutral-500">{label}</p>
      <button
        onClick={() => setEditing(true)}
        className="mt-2 text-xs text-neutral-400 underline decoration-dotted hover:text-neutral-600"
      >
        changer la date
      </button>
    </div>
  );
}
