import { useLiveQuery } from "dexie-react-hooks";
import { Link } from "react-router-dom";
import Countdown from "../components/Home/Countdown";
import ScheduleBoard from "../components/Home/ScheduleBoard";
import { db } from "../lib/db";

export default function HomePage() {
  const settings = useLiveQuery(() => db.settings.get("singleton"), []);

  return (
    <div className="mx-auto flex min-h-screen max-w-3xl flex-col items-center gap-8 px-4 py-10">
      <Countdown examDate={settings?.examDate ?? null} />
      <ScheduleBoard />
      <Link
        to={settings?.lastDocumentId ? `/app/document/${settings.lastDocumentId}` : "/app"}
        className="mt-4 rounded-full bg-neutral-900 px-8 py-3 text-base font-medium text-white shadow-sm transition hover:opacity-90 dark:bg-neutral-100 dark:text-neutral-900"
      >
        {settings?.lastDocumentId ? "Reprendre la révision" : "Commencer à réviser"}
      </Link>
      <Link to="/app" className="text-xs text-neutral-400 underline decoration-dotted">
        Réglages et documents
      </Link>
    </div>
  );
}
