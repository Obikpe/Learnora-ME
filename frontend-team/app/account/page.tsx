"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import Shell from "../../components/Shell";
import { teamChangePassword, teamMe } from "../../lib/api";

export default function AccountSecurityPage() {
  const [user, setUser] = useState<any>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    teamMe().then(setUser).catch((reason: unknown) => {
      if ((reason as { status?: number })?.status === 401) window.location.assign("/login");
      else setError(reason instanceof Error ? reason.message : "Account details could not be loaded.");
    });
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await teamChangePassword({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      if (result.staff) setUser(result.staff);
      window.dispatchEvent(new Event("learnora:staff-session-updated"));
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setNotice(result.message || "Password changed successfully. Other sessions have been signed out.");
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Password could not be changed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell roles={user?.roles || []} active="account">
      <header className="border-b border-white/[.1] pb-6">
        <p className="section-kicker">My account / Security</p>
        <h1 className="mt-3 font-display text-4xl tracking-tight">Account security</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">Change your internal staff password. New staff accounts must complete this step before any other Teams operation is available. A successful change invalidates older staff sessions, including sessions on other devices.</p>
      </header>
      {user?.status === "pending_activation" && <p role="status" className="mt-5 border border-amber-300/20 p-3 text-sm text-amber-100">Your account is pending activation. Change the initial password to activate your internal staff access.</p>}
      {error && <p role="alert" className="mt-5 border border-red-300/20 p-3 text-sm text-red-200">{error}</p>}
      {notice && <p role="status" className="mt-5 border border-emerald-300/20 p-3 text-sm text-emerald-100">{notice}</p>}
      <section className="mt-6 max-w-2xl border border-white/[.1] bg-[#11171e] p-5">
        <div className="flex items-center gap-3"><ShieldCheck size={20} className="text-[var(--gold2)]"/><div><h2 className="text-sm font-semibold text-white">Change password</h2><p className="mt-1 text-xs text-slate-500">{user?.email || "Signed-in staff account"}</p></div></div>
        <form onSubmit={submit} className="mt-5 grid gap-4">
          <label className="text-xs text-slate-400">Current password<input required type="password" autoComplete="current-password" className="mt-2 w-full border border-white/[.12] bg-[#0b0f14] px-3 py-3 text-sm text-slate-100 outline-none focus:border-[var(--gold)]" value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} /></label>
          <label className="text-xs text-slate-400">New password<input required type="password" autoComplete="new-password" className="mt-2 w-full border border-white/[.12] bg-[#0b0f14] px-3 py-3 text-sm text-slate-100 outline-none focus:border-[var(--gold)]" value={newPassword} onChange={event => setNewPassword(event.target.value)} /></label>
          <label className="text-xs text-slate-400">Confirm new password<input required type="password" autoComplete="new-password" className="mt-2 w-full border border-white/[.12] bg-[#0b0f14] px-3 py-3 text-sm text-slate-100 outline-none focus:border-[var(--gold)]" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} /></label>
          <p className="text-xs leading-5 text-slate-500">Use at least 12 characters. The backend also rejects common or breached passwords; do not reuse a password from another service.</p>
          <button type="submit" disabled={busy || !currentPassword || !newPassword || !confirmPassword} className="action min-h-10 w-fit px-4 text-xs disabled:opacity-50">{busy ? "Changing password…" : "Change password"}</button>
        </form>
      </section>
    </Shell>
  );
}
