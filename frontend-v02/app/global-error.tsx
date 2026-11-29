"use client";

import { useEffect } from "react";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Learnora application error");
  }, []);

  return (
    <html lang="en">
      <body style={{ margin: 0, background: "#f8fafc", color: "#172033", fontFamily: "Arial, sans-serif" }}>
        <main style={{ minHeight: "100vh", display: "grid", placeContent: "center", padding: "32px 20px", textAlign: "center" }}>
          <div style={{ maxWidth: 560 }}>
            <p style={{ color: "#9a6a12", fontSize: 12, fontWeight: 700, letterSpacing: "0.18em", textTransform: "uppercase" }}>Learnora ME</p>
            <h1 style={{ fontSize: "clamp(30px, 5vw, 44px)", lineHeight: 1.12, margin: "18px 0" }}>We’re having trouble opening Learnora.</h1>
            <p style={{ color: "#586174", fontSize: 16, lineHeight: 1.7 }}>An unexpected application error interrupted this page. Try loading it again. If the problem continues, return later or contact Learnora support.</p>
            <button type="button" onClick={() => reset()} style={{ marginTop: 18, minHeight: 46, border: 0, borderRadius: 8, padding: "0 22px", background: "#9a6a12", color: "#fff", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>Try again</button>
            <p style={{ marginTop: 24 }}><a href="/" style={{ color: "#76500d", fontWeight: 600 }}>Return to Learnora home</a></p>
          </div>
        </main>
      </body>
    </html>
  );
}
