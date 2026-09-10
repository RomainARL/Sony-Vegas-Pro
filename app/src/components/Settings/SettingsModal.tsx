import { useEffect, useState } from "react";
import { getSettings, updateSettings } from "../../lib/db";
import type { AppSettings } from "../../lib/types";

const MODEL_OPTIONS = [
  { id: "claude-sonnet-5", label: "Claude Sonnet 5 (recommandé)" },
  { id: "claude-opus-5", label: "Claude Opus 5 (plus lent, plus précis)" },
  { id: "claude-haiku-4-5-20251001", label: "Claude Haiku 4.5 (rapide, économique)" },
];

export default function SettingsModal({ onClose }: { onClose: () => void }) {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [apiKeyDraft, setApiKeyDraft] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getSettings().then((s) => {
      setSettings(s);
      setApiKeyDraft(s.apiKey ?? "");
    });
  }, []);

  if (!settings) return null;

  const save = async (patch: Partial<AppSettings>) => {
    const next = await updateSettings(patch);
    setSettings(next);
    setSaved(true);
    setTimeout(() => setSaved(false), 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-lg dark:bg-neutral-900"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-medium">Réglages</h2>
          <button onClick={onClose} className="text-neutral-400 hover:text-neutral-700">
            ×
          </button>
        </div>

        <label className="mb-1 block text-sm font-medium">Clé API Anthropic</label>
        <p className="mb-2 text-xs text-neutral-500">
          Stockée uniquement dans ton navigateur (IndexedDB), utilisée pour appeler directement l'API Claude.
        </p>
        <div className="mb-4 flex gap-2">
          <input
            type="password"
            value={apiKeyDraft}
            onChange={(e) => setApiKeyDraft(e.target.value)}
            placeholder="sk-ant-…"
            className="min-w-0 flex-1 rounded border border-neutral-300 bg-transparent px-2 py-1.5 text-sm dark:border-neutral-600"
          />
          <button
            onClick={() => save({ apiKey: apiKeyDraft || null })}
            className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white dark:bg-neutral-100 dark:text-neutral-900"
          >
            Enregistrer
          </button>
        </div>

        <label className="mb-1 block text-sm font-medium">Modèle</label>
        <select
          value={settings.model}
          onChange={(e) => save({ model: e.target.value })}
          className="mb-4 w-full rounded border border-neutral-300 bg-transparent px-2 py-1.5 text-sm dark:border-neutral-600"
        >
          {MODEL_OPTIONS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>

        <label className="mb-1 block text-sm font-medium">Date de l'examen</label>
        <input
          type="date"
          value={settings.examDate ?? ""}
          onChange={(e) => save({ examDate: e.target.value || null })}
          className="w-full rounded border border-neutral-300 bg-transparent px-2 py-1.5 text-sm dark:border-neutral-600"
        />

        {saved && <p className="mt-3 text-xs text-green-600">Enregistré.</p>}
      </div>
    </div>
  );
}
