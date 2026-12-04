export default function Loading() {
  return (
    <div className="mx-auto max-w-[1180px] animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="h-12 w-64 rounded-xl bg-muted" />
      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-5">{Array.from({ length: 5 }, (_, i) => <div key={i} className="h-28 rounded-xl bg-muted" />)}</div>
      <div className="mt-6 h-64 rounded-xl bg-muted" />
    </div>
  );
}
