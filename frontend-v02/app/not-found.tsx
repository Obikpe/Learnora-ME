import Link from "next/link";
import PublicNav from "../components/public/PublicNav";
import PublicFooter from "../components/public/PublicFooter";

export default function NotFound() {
  return (
    <>
      <PublicNav />
      <main id="main-content" tabIndex={-1} className="mx-auto grid min-h-[65vh] max-w-2xl place-content-center gap-5 px-5 pb-16 pt-32 text-center">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-[var(--primary)]">404 · Page not found</p>
        <h1 className="font-display text-3xl leading-tight sm:text-4xl">This page isn’t available.</h1>
        <p className="text-base leading-7 text-[var(--text-muted)]">The address may be incorrect, the page may have moved, or the content may no longer be published. Check the link or continue exploring Learnora.</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]" href="/courses">Explore courses</Link>
          <Link className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border)] px-5 text-sm font-semibold text-[var(--text-heading)]" href="/tracks">Explore tracks</Link>
          <Link className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border)] px-5 text-sm font-semibold text-[var(--text-heading)]" href="/">Go home</Link>
        </div>
        <p className="text-sm text-[var(--text-muted)]">Still need help? <Link className="font-semibold text-[var(--primary)] underline underline-offset-4" href="/help">Visit the help centre</Link>.</p>
      </main>
      <PublicFooter />
    </>
  );
}
