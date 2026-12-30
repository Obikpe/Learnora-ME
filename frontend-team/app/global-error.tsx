"use client";

import Link from "next/link";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, background: "#090b0e", color: "#f3f1eb", fontFamily: "Inter, Arial, sans-serif" }}>
        <main style={{ minHeight: "100vh", display: "grid", placeContent: "center", padding: "32px 20px", textAlign: "center" }}>
          <div style={{ maxWidth: 560 }}>
            <p style={{ color: "#f0d58b", fontSize: 12, fontWeight: 700, letterSpacing: "0.18em", textTransform: "uppercase" }}>Learnora Team</p>
            <h1 style={{ fontSize: "clamp(30px, 5vw, 44px)", lineHeight: 1.12, margin: "18px 0" }}>The workspace couldn’t start.</h1>
            <p style={{ color: "#a2aab4", fontSize: 15, lineHeight: 1.7 }}>An unexpected application error interrupted this page. Try again, or return to the workspace sign-in page.</p>
            <button type="button" onClick={() => reset()} style={{ marginTop: 22, minHeight: 44, border: 0, borderRadius: 9, padding: "0 20px", background: "#d5b15b", color: "#16140f", fontWeight: 700, cursor: "pointer" }}>Try again</button>
            <p style={{ marginTop: 22 }}><Link href="/login" style={{ color: "#f0d58b", fontWeight: 600 }}>Go to sign in</Link></p>
          </div>
        </main>
      </body>
    </html>
  );
}
