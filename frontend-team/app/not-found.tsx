import Link from "next/link";
export default function NotFound() {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeContent: "center", padding: "32px 20px", background: "#090b0e", color: "#f3f1eb", fontFamily: "Inter, Arial, sans-serif", textAlign: "center" }}>
      <div style={{ maxWidth: 560 }}>
        <p style={{ color: "#f0d58b", fontSize: 12, fontWeight: 700, letterSpacing: "0.18em", textTransform: "uppercase" }}>Learnora Team · 404</p>
        <h1 style={{ fontSize: "clamp(30px, 5vw, 44px)", lineHeight: 1.12, margin: "18px 0" }}>This workspace page isn’t available.</h1>
        <p style={{ color: "#a2aab4", fontSize: 15, lineHeight: 1.7 }}>The address may be incorrect, the page may have moved, or your workspace access may have changed.</p>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 12, marginTop: 24 }}>
          <Link href="/" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, borderRadius: 9, padding: "0 18px", background: "#d5b15b", color: "#16140f", fontWeight: 700 }}>Workspace home</Link>
          <Link href="/login" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, border: "1px solid rgba(233,229,216,.2)", borderRadius: 9, padding: "0 18px", color: "#f3f1eb", fontWeight: 600 }}>Sign in</Link>
        </div>
      </div>
    </main>
  );
}
