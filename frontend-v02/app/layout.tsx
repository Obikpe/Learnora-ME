import "./globals.css";
import "./landing.css";
import "./organisation.css";
import "./motion.css";
import type { Metadata, Viewport } from "next";
import { getSiteUrl } from "../lib/server/catalogue";
import CookieConsent from "../components/public/CookieConsent";
import RouteScrollReset from "../components/RouteScrollReset";
import MotionEffects from "../components/motion/MotionEffects";
import { ThemeProvider } from "../components/providers/ThemeProvider";
import { Manrope, DM_Serif_Display, JetBrains_Mono } from "next/font/google";

const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });
const dmSerif = DM_Serif_Display({ subsets: ["latin"], weight: "400", variable: "--font-dm-serif", display: "swap" });
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains-mono", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: "Learnora ME — Learn. Practise. Build. Prove.",
    template: "%s | Learnora ME",
  },
  description: "Explore practical courses and structured learning tracks. Learn useful skills, practise, build real projects and keep evidence of your progress.",
  applicationName: "Learnora ME",
  icons: { icon: "/icon.svg", shortcut: "/icon.svg" },
  openGraph: {
    type: "website",
    siteName: "Learnora ME",
    title: "Learnora ME — Learn. Practise. Build. Prove.",
    description: "Connect learning with practice, projects, feedback and skills evidence.",
    url: "/",
    images: [{ url: "/og?title=Learn%20skills.%20Build%20real%20projects.&kind=Learnora%20ME", width: 1200, height: 630, alt: "Learnora ME — Learn, practise, build and prove" }],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/og?title=Learn%20skills.%20Build%20real%20projects.&kind=Learnora%20ME"],
    title: "Learnora ME — Learn. Practise. Build. Prove.",
    description: "Connect learning with practice, projects, feedback and skills evidence.",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  colorScheme: "light dark",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: '(function(){try{var c=JSON.parse(localStorage.getItem("learnora_cookie_consent_v1")||"null");var ok=c&&c.version===1&&c.functional===true;var t=ok?localStorage.getItem("learnora_theme"):null;if(!ok)localStorage.removeItem("learnora_theme");document.documentElement.dataset.theme=t==="dark"?"dark":"light"}catch(e){document.documentElement.dataset.theme="light"}})();' }} /></head><body className={`${manrope.variable} ${dmSerif.variable} ${jetbrainsMono.variable}`}><ThemeProvider><RouteScrollReset /><MotionEffects />{children}<CookieConsent /></ThemeProvider></body></html>;
}
