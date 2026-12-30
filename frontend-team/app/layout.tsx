import "./globals.css";
import SessionGuard from "../components/SessionGuard";
import StaffAssistant from "../components/StaffAssistant";

export const metadata = {
  title: "Learnora Teams",
  description: "The internal Learnora operations and AI-assisted production workspace.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SessionGuard />
        {children}
        <StaffAssistant />
      </body>
    </html>
  );
}
