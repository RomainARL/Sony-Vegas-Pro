import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { v4 as uuid } from "uuid";
import { db } from "../../lib/db";
import type { ScheduleEntry } from "../../lib/types";

const DAY_NAMES = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

export default function ScheduleBoard() {
  const entries = useLiveQuery(() => db.schedule.toArray(), []) ?? [];
  const [weekView, setWeekView] = useState(false);
  const todayIndex = (new Date().getDay() + 6) % 7; // Monday = 0

  const [form, setForm] = useState({ day: todayIndex, startTime: "09:00", endTime: "10:00", label: "" });

  const addEntry = async () => {
    if (!form.label.trim()) return;
    const entry: ScheduleEntry = { id: uuid(), ...form };
    await db.schedule.put(entry);
    setForm((f) => ({ ...f, label: "" }));
  };

  const removeEntry = (id: string) => db.schedule.delete(id);

  const daysToShow = weekView ? DAY_NAMES.map((_, i) => i) : [todayIndex];
  const grouped = daysToShow.map((day) => ({
    day,
    items: entries
      .filter((e) => e.day === day)
      .sort((a, b) => a.startTime.localeCompare(b.startTime)),
  }));

  return (
    <div className="w-full max-w-2xl">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-medium">Emploi du temps</h2>
        <button
          onClick={() => setWeekView((v) => !v)}
          className="text-xs text-neutral-500 underline decoration-dotted"
        >
          {weekView ? "voir aujourd'hui" : "voir la semaine"}
        </button>
      </div>

      <div className="flex flex-col gap-4">
        {grouped.map(({ day, items }) => (
          <div key={day}>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">
              {DAY_NAMES[day]}
              {day === todayIndex && !weekView ? "" : day === todayIndex ? " (aujourd'hui)" : ""}
            </p>
            {items.length === 0 ? (
              <p className="text-sm text-neutral-400">Rien de prévu</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between rounded border border-neutral-200 px-3 py-1.5 text-sm dark:border-neutral-700"
                  >
                    <span>
                      <span className="font-mono text-neutral-500">
                        {item.startTime}–{item.endTime}
                      </span>{" "}
                      {item.label}
                    </span>
                    <button
                      onClick={() => removeEntry(item.id)}
                      className="text-neutral-400 hover:text-red-500"
                      aria-label="Supprimer"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 rounded border border-dashed border-neutral-300 p-3 dark:border-neutral-700">
        <select
          value={form.day}
          onChange={(e) => setForm((f) => ({ ...f, day: Number(e.target.value) }))}
          className="rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-600"
        >
          {DAY_NAMES.map((d, i) => (
            <option key={i} value={i}>
              {d}
            </option>
          ))}
        </select>
        <input
          type="time"
          value={form.startTime}
          onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))}
          className="rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-600"
        />
        <input
          type="time"
          value={form.endTime}
          onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))}
          className="rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-600"
        />
        <input
          type="text"
          placeholder="Matière / activité"
          value={form.label}
          onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
          onKeyDown={(e) => e.key === "Enter" && addEntry()}
          className="min-w-[140px] flex-1 rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-600"
        />
        <button onClick={addEntry} className="rounded bg-neutral-900 px-3 py-1 text-sm text-white dark:bg-neutral-100 dark:text-neutral-900">
          Ajouter
        </button>
      </div>
    </div>
  );
}
