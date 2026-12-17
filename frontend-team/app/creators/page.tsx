"use client";

import { useEffect, useMemo, useState } from "react";
import Shell from "../../components/Shell";
import EmptyState from "../../components/EmptyState";
import { teamMe } from "../../lib/api";
import { creatorApplications, creatorPayouts, processCreatorPayout, reviewCreatorApplication } from "../../lib/operations";
import { publishStaffAssistantContext } from "../../lib/staff-assistant-context";

function money(minor: number | null | undefined, currency = "NGN") {
  if (minor == null) return "—";
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(Number(minor) / 100);
}

export default function CreatorsPage() {
  const [user, setUser] = useState<any>(null);
  const [applications, setApplications] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [error, setError] = useState("");
  const [reviewing, setReviewing] = useState<"approved" | "declined" | null>(null);
  const [reviewError, setReviewError] = useState("");
  const [payoutBusy, setPayoutBusy] = useState("");
  const [payoutError, setPayoutError] = useState("");
  const [payoutNotice, setPayoutNotice] = useState("");

  useEffect(() => {
    teamMe().then(setUser).catch(() => { location.href = "/login"; });
  }, []);

  useEffect(() => {
    if (!user) return;
    const permissions: string[] = user.permissions || [];
    Promise.all([
      permissions.includes("users.view") ? creatorApplications() : Promise.resolve({ applications: [] }),
      permissions.includes("creator_payouts.process") ? creatorPayouts() : Promise.resolve({ payouts: [] }),
    ])
      .then(([a, p]) => {
        setApplications(a.applications || []);
        setPayouts(p.payouts || []);
      })
      .catch((e) => setError(e?.message || "Unable to load creator operations."));
  }, [user]);

  const pending = useMemo(
    () => applications.filter((x) => ["submitted", "under_review"].includes(x.status)).length,
    [applications]
  );
  const requested = useMemo(
    () => payouts.filter((x) => ["requested", "processing"].includes(x.status)).length,
    [payouts]
  );
  const canViewApplications = (user?.permissions || []).includes("users.view");
  const canReviewApplications = (user?.permissions || []).includes("users.update");
  const canProcessPayouts = (user?.permissions || []).includes("creator_payouts.process");

  async function review(status: "approved" | "declined") {
    if (!selected || reviewing) return;
    setReviewing(status);
    setReviewError("");
    try {
      await reviewCreatorApplication(String(selected.id), status);
      const response = await creatorApplications();
      const next = response.applications || [];
      setApplications(next);
      setSelected(next.find((item: any) => String(item.id) === String(selected.id)) || null);
    } catch (e: any) {
      setReviewError(e?.message || "Unable to update creator application.");
    } finally {
      setReviewing(null);
    }
  }

  async function processPayout(payout: any, status: "processing" | "paid" | "failed" | "cancelled") {
    if (!payout?.id || payoutBusy) return;
    const confirmation = status === "paid"
      ? "Only mark this payout as paid after the transfer has been completed and independently verified. This records the payout in the creator ledger. Continue?"
      : status === "failed"
        ? "Record this payout attempt as failed? The creator balance will remain unpaid."
        : status === "cancelled"
          ? "Cancel this payout request? This does not transfer funds."
          : "Move this payout into processing? Confirm that the finance team has taken ownership of the request.";
    if (!window.confirm(confirmation)) return;
    setPayoutBusy(String(payout.id));
    setPayoutError("");
    setPayoutNotice("");
    try {
      await processCreatorPayout(String(payout.id), status);
      const response = await creatorPayouts();
      setPayouts(response.payouts || []);
      setPayoutNotice(status === "paid"
        ? "Payout marked as paid and recorded in the creator ledger."
        : "Payout status updated.");
    } catch (e: any) {
      setPayoutError(e?.message || "Unable to update payout status.");
    } finally {
      setPayoutBusy("");
    }
  }

  useEffect(() => {
    const applicationStates: Record<string, number> = {};
    const payoutStates: Record<string, number> = {};
    for (const row of applications) { const key = String(row.status || "unknown"); applicationStates[key] = (applicationStates[key] || 0) + 1; }
    for (const row of payouts) { const key = String(row.status || "unknown"); payoutStates[key] = (payoutStates[key] || 0) + 1; }
    publishStaffAssistantContext("Creators", JSON.stringify({
      selected_application: selected ? {
        status: selected.status || null,
        creator_type: selected.creator_type || null,
        submitted_at: selected.created_at || selected.submitted_at || null,
        review_status: selected.review_status || null,
      } : null,
      application_status_counts: applicationStates,
      payout_status_counts: payoutStates,
      note: "Creator contact details, bank information and individual payout amounts are excluded from copilot context."
    }));
  }, [selected, applications, payouts]);

  if (!user) return <div className="p-10">Loading secure workspace…</div>;

  return (
    <Shell roles={user.roles || []} active="creators">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[#d7ad35]">Creator economy</p>
          <h1 className="mt-3 font-display text-4xl tracking-tight sm:text-5xl">Creators</h1>
          <p className="mt-2 max-w-2xl text-slate-500">
            Review creator applications and monitor payout operations from live platform records.
          </p>
        </div>
      </div>

      {error && (
        <div className="mt-6 rounded-2xl border border-red-400/20 bg-red-400/5 p-4 text-sm text-red-200">
          {error}
        </div>
      )}

      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {canViewApplications && <Metric label="Applications" value={applications.length} />}
        {canViewApplications && <Metric label="Awaiting review" value={pending} />}
        {canProcessPayouts && <Metric label="Payouts awaiting processing" value={requested} />}
      </div>

      {canViewApplications && <section className="mt-8 border border-white/[.1] bg-[#11171e]">
        <div className="border-b border-white/[.06] p-5">
          <h2 className="font-semibold">Creator applications</h2>
          <p className="mt-1 text-sm text-slate-500">Every row below comes from the creator application store.</p>
        </div>
        {applications.length === 0 ? (
          <EmptyState title="No creator applications" message="There are no live creator applications to review." />
        ) : (
          <div className="divide-y divide-white/[.05]">
            {applications.map((item) => (
              <button
                key={item.id}
                onClick={() => setSelected(item)}
                className={"block w-full p-5 text-left transition hover:bg-white/[.025] " + (selected?.id === item.id ? "bg-[#d7ad35]/[.06]" : "")}
              >
                <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
                  <div>
                    <p className="font-medium">{item.application_data?.display_name || item.application_data?.name || item.user_id}</p>
                    <p className="mt-1 text-xs text-slate-600">Submitted {item.created_at || "—"}</p>
                  </div>
                  <Status value={item.status} />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>}

      {canViewApplications && selected && (
        <section className="mt-5 border border-white/[.1] bg-[#0e1319] p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-semibold">Application detail</h2>
              <p className="mt-1 text-sm text-slate-500">{selected.id}</p>
            </div>
            <Status value={selected.status} />
          </div>
          {canReviewApplications && ["submitted", "under_review"].includes(selected.status) && (
            <div className="mt-5 rounded-xl border border-white/[.07] bg-black/20 p-4">
              <p className="text-sm text-slate-400">Review this application before activating creator access.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button disabled={!!reviewing} onClick={() => review("approved")} className="rounded-lg bg-[#d7ad35] px-4 py-2 text-sm font-medium text-black disabled:opacity-50">
                  {reviewing === "approved" ? "Approving…" : "Approve creator"}
                </button>
                <button disabled={!!reviewing} onClick={() => review("declined")} className="rounded-lg border border-red-400/30 px-4 py-2 text-sm text-red-200 disabled:opacity-50">
                  {reviewing === "declined" ? "Declining…" : "Decline application"}
                </button>
              </div>
              {reviewError && <p className="mt-3 text-sm text-red-200">{reviewError}</p>}
            </div>
          )}

          <pre className="mt-5 max-h-96 overflow-auto rounded-xl bg-black/20 p-4 text-xs leading-6 text-slate-400">
            {JSON.stringify(selected.application_data || selected, null, 2)}
          </pre>
        </section>
      )}

      {canProcessPayouts && <section className="mt-8 rounded-2xl border border-white/[.07] bg-[#0e1319]">
        <div className="border-b border-white/[.06] p-5">
          <h2 className="font-semibold">Payout operations</h2>
          <p className="mt-1 text-sm text-slate-500">Live creator payout requests. Mark a request as paid only after the transfer is complete and verified; that action writes the payout ledger entry.</p>
        </div>
        {payouts.length === 0 ? (
          <EmptyState title="No payout requests" message="No creator payout requests exist yet." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="px-5 py-4">Creator</th>
                  <th className="px-5 py-4">Amount</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Requested</th>
                  <th className="px-5 py-4">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[.05]">
                {payouts.map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-4 text-slate-300">{p.creator_id}</td>
                    <td className="px-5 py-4">{money(p.amount_minor, p.currency)}</td>
                    <td className="px-5 py-4"><Status value={p.status} /></td>
                    <td className="px-5 py-4 text-slate-500">{p.requested_at || "—"}</td>
                    <td className="px-5 py-4">
                      {p.status === "requested" && <button type="button" disabled={Boolean(payoutBusy)} onClick={() => void processPayout(p, "processing")} className="mini text-xs disabled:opacity-50">{payoutBusy === String(p.id) ? "Updating…" : "Start processing"}</button>}
                      {p.status === "processing" && <div className="flex flex-wrap gap-2">
                        <button type="button" disabled={Boolean(payoutBusy)} onClick={() => void processPayout(p, "paid")} className="mini text-xs disabled:opacity-50">Mark paid</button>
                        <button type="button" disabled={Boolean(payoutBusy)} onClick={() => void processPayout(p, "failed")} className="mini text-xs text-red-200 disabled:opacity-50">Mark failed</button>
                        <button type="button" disabled={Boolean(payoutBusy)} onClick={() => void processPayout(p, "cancelled")} className="mini text-xs disabled:opacity-50">Cancel</button>
                      </div>}
                      {p.status === "failed" && <button type="button" disabled={Boolean(payoutBusy)} onClick={() => void processPayout(p, "processing")} className="mini text-xs disabled:opacity-50">Retry processing</button>}
                      {["paid", "cancelled"].includes(p.status) && <span className="text-xs text-slate-600">Final state</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>}
      {payoutError && <p role="alert" className="mt-4 border border-red-300/20 bg-red-300/[.04] p-3 text-sm text-red-200">{payoutError}</p>}
      {payoutNotice && <p role="status" className="mt-4 border border-emerald-300/20 bg-emerald-300/[.04] p-3 text-sm text-emerald-100">{payoutNotice}</p>}
    </Shell>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return <div className="rounded-2xl border border-white/[.07] bg-[#0e1319] p-5">
    <p className="text-xs uppercase tracking-[.15em] text-slate-600">{label}</p>
    <p className="mt-3 text-3xl font-semibold">{value}</p>
  </div>;
}

function Status({ value }: { value: any }) {
  return <span className="rounded-full border border-white/[.08] px-3 py-1 text-xs text-slate-400">{String(value || "unknown").replaceAll("_", " ")}</span>;
}
