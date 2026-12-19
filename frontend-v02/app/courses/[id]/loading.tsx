export default function CourseLoading() {
  return (
    <main className="min-h-screen bg-[var(--bg)] px-5 py-10">
      <div className="mx-auto max-w-[82rem]">
        <section role="status" className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] px-5 py-4">
          <span className="size-2 animate-pulse rounded-full bg-[var(--primary)]" />
          <div>
            <p className="text-sm font-semibold text-[var(--text-heading)]">Opening your course</p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">Restoring your place and loading the course outline.</p>
          </div>
        </section>
        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="space-y-4">
            <div className="h-9 w-2/3 animate-pulse rounded-lg bg-[var(--bg-soft)]" />
            <div className="h-4 w-full animate-pulse rounded bg-[var(--bg-soft)]" />
            <div className="h-4 w-5/6 animate-pulse rounded bg-[var(--bg-soft)]" />
            <div className="mt-8 h-48 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--card)]" />
          </div>
          <aside className="hidden space-y-3 lg:block">
            <div className="h-6 w-2/3 animate-pulse rounded bg-[var(--bg-soft)]" />
            <div className="h-16 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--card)]" />
            <div className="h-16 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--card)]" />
            <div className="h-16 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--card)]" />
          </aside>
        </div>
      </div>
    </main>
  );
}
