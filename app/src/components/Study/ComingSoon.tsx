export default function ComingSoon({ title, reason }: { title: string; reason: string }) {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-3 p-10 text-center">
      <h2 className="text-lg font-medium text-neutral-600 dark:text-neutral-300">{title}</h2>
      <p className="text-sm text-neutral-400">{reason}</p>
    </div>
  );
}
