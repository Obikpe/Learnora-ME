"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldAlert, Clock3, CheckCircle2, Mail } from "lucide-react";

type RestrictionNotice = {
  reason?: string;
  details?: string | null;
  appeal_deadline?: string | null;
  appealed?: boolean;
  appeal_window_closed?: boolean;
  appeal_token?: string | null;
};

const reasonLabels: Record<string, string> = {
  terms_violation: "Violation of Learnora's Terms and Conditions",
  fraudulent_activity: "Fraudulent or deceptive activity",
  harassment_or_abuse: "Harassment or abusive conduct",
  academic_integrity: "Academic integrity violation",
  spam_or_misuse: "Spam or misuse of Learnora services",
  security_or_privacy: "Security or privacy violation",
  other_policy_violation: "Other policy violation",
};

export default function AccountRestrictedPage() {
  const [notice, setNotice] = useState<RestrictionNotice | null>(null);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("learnora_account_restriction_notice");
      if (raw) setNotice(JSON.parse(raw));
    } catch {
      setNotice(null);
    }
  }, []);

  const deadline = notice?.appeal_deadline
    ? new Date(notice.appeal_deadline).toLocaleString()
    : null;

  return (
    <main className="grid min-h-screen place-items-center bg-[var(--bg)] px-4 py-12 text-[var(--text-body)]">
      <section className="w-full max-w-xl rounded-3xl border border-[var(--border)] bg-[var(--card)] p-7 sm:p-10">
        <Link href="/" className="font-display text-2xl text-[var(--text-heading)]">Learnora <span className="gold">ME</span></Link>
        <div className="mt-10 flex size-12 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--bg-soft)] text-[var(--error)]">
          <ShieldAlert size={24}/>
        </div>
        <h1 className="mt-5 font-display text-3xl tracking-tight text-[var(--text-heading)]">Your account has been restricted</h1>
        <p className="mt-3 text-sm leading-7 text-[var(--text-muted)]">Your Learnora account has been restricted because activity associated with it was found to violate our Terms and Conditions. You cannot access your learning account while this restriction is in place.</p>

        {notice ? <>
          <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--bg-soft)] p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[.14em] text-[var(--text-muted)]">Reason for restriction</p>
            <p className="mt-2 text-sm font-semibold text-[var(--text-heading)]">{reasonLabels[notice.reason || ""] || "Policy violation"}</p>
            {notice.details && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--text-muted)]">{notice.details}</p>}
            {deadline && <p className="mt-3 flex items-center gap-2 text-xs text-[var(--text-muted)]"><Clock3 size={14}/> Appeal deadline: {deadline}</p>}
          </div>

          {notice.appealed ? <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--success-tint)] p-4">
            <div className="flex items-center gap-2 text-[var(--success)]"><CheckCircle2 size={17}/><p className="text-sm font-semibold">Your appeal has been submitted</p></div>
            <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">The Learnora team is reviewing your appeal. Your account will remain restricted while the review is in progress. We will email you when a decision has been made.</p>
          </div> : notice.appeal_window_closed ? <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--bg-soft)] p-4">
            <p className="text-sm font-semibold text-[var(--error)]">The appeal period has ended</p>
            <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">The 30-day appeal period has closed. The account is awaiting permanent deletion. If permanently deleted, its email address cannot be used to register another Learnora account.</p>
          </div> : <div className="mt-6">
            <p className="text-sm leading-6 text-[var(--text-muted)]">If you believe this decision was made in error, you can submit an appeal before the deadline. If no appeal is received within 30 days, the account will be permanently deleted and its email address will no longer be eligible for Learnora registration.</p>
            {notice.appeal_token && <Link href={"/account-appeal#token=" + encodeURIComponent(notice.appeal_token)} className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-bold text-[var(--on-accent)] hover:bg-[var(--accent-hover)]">Submit an appeal</Link>}
          </div>
          }
        </> : <div className="mt-6 rounded-xl border border-[var(--border)] p-4">
          <div className="flex items-center gap-2 text-[var(--text-body)]"><Mail size={16}/><p className="text-sm font-semibold">Check your email for the restriction notice</p></div>
          <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">Sign in with your account credentials to view the reason and open the secure appeal form, or use the appeal link in the email Learnora sent you.</p>
        </div>}

        <p className="mt-8 text-xs text-[var(--text-muted)]">For further assistance, contact Learnora support.</p>
      </section>
    </main>
  );
}
