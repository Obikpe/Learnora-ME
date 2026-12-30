"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeContent: "center", padding: "32px 20px", background: "#090b0e", color: "#f3f1eb", fontFamily: "Inter, Arial, sans-serif", textAlign: "center" }}>
      <div style={{ maxWidth: 600 }}>
        <p style={{ color: "#f0d58b", fontSize: 12, fontWeight: 700, letterSpacing: "0.18em", textTransform: "uppercase" }}>Learnora Team</p>
        <h1 style={{ fontSize: "clamp(30px, 5vw, 44px)", lineHeight: 1.12, margin: "18px 0" }}>We couldn’t load this workspace page.</h1>
        <p style={{ color: "#a2aab4", fontSize: 15, lineHeight: 1.7 }}>A service may have been interrupted. Try again. If you were saving a change, check whether it was saved before submitting it again.</p>
        <button type="button" onClick={() => reset()} style={{ marginTop: 22, minHeight: 44, border: 0, borderRadius: 9, padding: "0 20px", background: "#d5b15b", color: "#16140f", fontWeight: 700, cursor: "pointer" }}>Try again</button>
        <p style={{ marginTop: 22 }}><Link href="/" style={{ color: "#f0d58b", fontWeight: 600 }}>Return to workspace home</Link></p>
      </div>
    </main>
  );
}
