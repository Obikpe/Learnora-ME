"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Building2, CheckCircle2, Clock3, FileText, RefreshCw, Send, ShieldCheck, Users } from "lucide-react";
import { teamMe } from "../../lib/api";
import { publishStaffAssistantContext } from "../../lib/staff-assistant-context";
import { organisations, organisationMembers, memberSummary, organisationCapacity, organisationContract, contractPreparation, contractRules, organisationRequests, saveContractPreparation, generateContractDraft, reviewOrganisationContractDraft, sendOrganisationContract, approveOrganisationContract, activateOrganisationContract, verifyOrganisationPayment, confirmOrganisationSlot, createOrganisation, updateOrganisation, updateOrganisationRequest } from "../../lib/operations";
import Shell from "../../components/Shell";
import EmptyState from "../../components/EmptyState";

const inputClass = "mt-2 w-full rounded-xl border border-white/10 bg-[#090c10] px-3 py-3 text-sm text-white outline-none focus:border-[#d7ad35]/50";
const emptyForm = {
  contract_number: "", currency: "NGN", start_date: "", end_date: "",
  payment_terms: "", pricing_summary: "", learner_capacity: "",
  instructor_capacity: "", cohort_capacity: "", custom_requirements: "", notes: "",
};
const emptyOrganisationForm = {
  name: "", slug: "", organisation_type: "academy", template: "academy",
  description: "", logo_url: "", brand_primary: "", brand_secondary: "", request_id: "",
};
const manualRequestStatuses = ["submitted", "under_review", "discussion", "contract_preparation", "declined", "closed"];

export default function Organisations() {
  const [user, setUser] = useState<any>(null);
  const [orgs, setOrgs] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [detail, setDetail] = useState<any>(null);
  const [form, setForm] = useState<any>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [paymentForm, setPaymentForm] = useState({ provider: "", reference: "", evidence_reference: "", amount: "", currency: "NGN", verification_note: "" });
  const [slotForm, setSlotForm] = useState({ slot_reference: "", capacity_reviewed: false, entitlements_reviewed: false, confirmation_note: "" });
  const [orgEditorMode, setOrgEditorMode] = useState<"create" | "edit" | null>(null);
  const [orgForm, setOrgForm] = useState<any>(emptyOrganisationForm);
  const [orgBusy, setOrgBusy] = useState(false);
  const [requestBusyId, setRequestBusyId] = useState("");
  const [reviewNote, setReviewNote] = useState("");

  async function loadBase() {
    setLoading(true);
    setError("");
    try {
      const [me, orgResponse, requestResponse] = await Promise.all([
        teamMe(), organisations(), organisationRequests(),
      ]);
      setUser(me);
      setOrgs(orgResponse.organisations || []);
      setRequests(requestResponse.requests || []);
      const loadedOrgs = orgResponse.organisations || [];
      const loadedRequests = requestResponse.requests || [];
      publishStaffAssistantContext("Organisation workspace", JSON.stringify({
        organisations_returned: loadedOrgs.length,
        active_organisations: loadedOrgs.filter((item: any) => item.is_active === true).length,
        inactive_or_pending_workspaces: loadedOrgs.filter((item: any) => item.is_active !== true).length,
        request_status_counts: loadedRequests.reduce((counts: Record<string, number>, item: any) => {
          const status = String(item.status || "unknown");
          counts[status] = (counts[status] || 0) + 1;
          return counts;
        }, {}),
        note: "Counts only. No prospect names, emails, contract terms or personal records are sent to the AI copilot.",
      }));
      return { organisations: loadedOrgs, requests: loadedRequests };
    } catch (e: any) {
      setError(e.message || "Unable to load organisation operations.");
      return { organisations: [], requests: [] };
    } finally {
      setLoading(false);
    }
  }

  async function inspect(org: any) {
    setSelected(org);
    setError("");
    setNotice("");
    setDetail(null);
    try {
      const [membersResponse, summaryResponse, contractResponse, capacityResponse, preparation, rules] = await Promise.all([
        organisationMembers(org.id),
        memberSummary(org.id),
        organisationContract(org.id),
        organisationCapacity(org.id),
        contractPreparation(org.id),
        contractRules(org.id),
      ]);
      const versions = preparation.versions || [];
      const latest = versions[0] || null;
      let terms: any = {};
      try {
        terms = latest?.terms ? JSON.parse(latest.terms) : {};
      } catch {
        terms = {};
      }
      setPaymentForm({ provider: "", reference: "", evidence_reference: "", amount: "", currency: preparation.contract?.currency || "NGN", verification_note: "" });
      setSlotForm({ slot_reference: "", capacity_reviewed: false, entitlements_reviewed: false, confirmation_note: "" });
      setDetail({
        members: membersResponse.members || [],
        summary: summaryResponse.summary || {},
        contract: contractResponse.contract || null,
        capacity: capacityResponse,
        preparation,
        rules,
        versions,
        latest,
      });
      setReviewNote("");
      const linkedRequest = preparation.request || requests.find((item: any) => String(item.organisation_id || "") === String(org.id));
      publishStaffAssistantContext("Organisation workspace", JSON.stringify({
        selected_organisation: {
          name: org.name,
          type: org.organisation_type,
          active: org.is_active === true,
        },
        membership_summary: summaryResponse.summary || {},
        contract_status: preparation.contract?.status || contractResponse.contract?.status || "No signed/active contract returned",
        contract_signature_version: preparation.contract?.signed_version_number ?? "Not recorded",
        payment_verification_status: preparation.contract?.payment_verified_at ? "verified" : "pending",
        service_slot_status: preparation.contract?.slot_confirmed_at ? "confirmed" : "pending",
        request_status: linkedRequest?.status || "No linked request returned",
        contract_document_versions: versions.length,
        latest_contract_review_status: latest?.review_status || "not reviewed",
        capacity_entitlement_records: Array.isArray(capacityResponse.capacity) ? capacityResponse.capacity.length : 0,
        note: "No contact names, email addresses, payment details or commercial pricing values are included.",
      }));
      const contractNumber = preparation.contract?.status === "draft" && preparation.contract?.contract_number
        ? preparation.contract.contract_number
        : "LR-" + String(org.slug || org.id).slice(0, 8).toUpperCase() + "-" + String(Date.now()).slice(-6);
      setForm({
        ...emptyForm,
        contract_number: contractNumber,
        currency: terms.currency || "NGN",
        start_date: terms.start_date || "",
        end_date: terms.end_date || "",
        payment_terms: terms.payment_terms || "",
        pricing_summary: terms.pricing_summary || "",
        learner_capacity: terms.learner_capacity == null ? "" : String(terms.learner_capacity),
        instructor_capacity: terms.instructor_capacity == null ? "" : String(terms.instructor_capacity),
        cohort_capacity: terms.cohort_capacity == null ? "" : String(terms.cohort_capacity),
        custom_requirements: (terms.custom_requirements || []).join("\n"),
        notes: terms.notes || "",
      });
    } catch (e: any) {
      setError(e.message || "Could not inspect this organisation.");
    }
  }

  async function refresh() {
    const refreshed = await loadBase();
    if (selected) {
      const found = refreshed.organisations.find((org: any) => String(org.id) === String(selected.id));
      if (found) await inspect(found);
    }
  }

  useEffect(() => { void Promise.resolve().then(() => loadBase()); }, []);

  async function save(e: any) {
    e.preventDefault();
    if (!selected) return;
    if (!detail?.preparation?.ready_for_terms) {
      setError("Link an eligible organisation request to this workspace before saving contract terms.");
      return;
    }
    if (detail?.preparation?.contract && detail.preparation.contract.status !== "draft") {
      setError("Commercial terms are read-only after the contract enters handoff or signature.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await saveContractPreparation(String(selected.id), {
        contract_number: form.contract_number,
        currency: form.currency,
        start_date: form.start_date || null,
        end_date: form.end_date || null,
        payment_terms: form.payment_terms || null,
        pricing_summary: form.pricing_summary || null,
        learner_capacity: form.learner_capacity === "" ? null : Number(form.learner_capacity),
        instructor_capacity: form.instructor_capacity === "" ? null : Number(form.instructor_capacity),
        cohort_capacity: form.cohort_capacity === "" ? null : Number(form.cohort_capacity),
        custom_requirements: form.custom_requirements.split("\n").map((line: string) => line.trim()).filter(Boolean),
        notes: form.notes || null,
      });
      await inspect(selected);
      setNotice("Commercial terms saved as a new contract version.");
    } catch (e: any) {
      setError(e.message || "Contract preparation could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function draft() {
    if (!selected) return;
    if (!detail?.preparation?.ready_for_draft || detail?.preparation?.contract?.status !== "draft") {
      setError("Save eligible commercial terms and keep the contract in draft state before generating a new version.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await generateContractDraft(String(selected.id));
      await inspect(selected);
      setNotice(result.qa?.status === "pass"
        ? "Draft generated and quality checks passed. Review the text before approving it for handoff."
        : "Draft generated, but it requires correction before it can be approved.");
    } catch (e: any) {
      setError(e.message || "Contract draft could not be generated.");
    } finally {
      setBusy(false);
    }
  }

  function startCreateOrganisation(request?: any) {
    const name = String(request?.organisation_name || "").trim();
    setOrgForm({
      ...emptyOrganisationForm,
      name,
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
      description: String(request?.message || request?.requirements || ""),
      request_id: request?.id || "",
    });
    setOrgEditorMode("create");
    setError("");
    setNotice("");
  }

  function startEditOrganisation() {
    if (!selected) return;
    setOrgForm({
      ...emptyOrganisationForm,
      name: selected.name || "",
      slug: selected.slug || "",
      organisation_type: selected.organisation_type || "academy",
      template: selected.template || "academy",
      description: selected.description || "",
      logo_url: selected.logo_url || "",
      brand_primary: selected.brand_primary || "",
      brand_secondary: selected.brand_secondary || "",
    });
    setOrgEditorMode("edit");
    setError("");
    setNotice("");
  }

  async function saveOrganisation(event: any) {
    event.preventDefault();
    setOrgBusy(true);
    setError("");
    setNotice("");
    try {
      const payload = { ...orgForm, request_id: orgForm.request_id || undefined };
      const result = orgEditorMode === "create"
        ? await createOrganisation(payload)
        : await updateOrganisation(String(selected.id), (({ request_id, ...rest }: any) => rest)(payload));
      setOrgEditorMode(null);
      const successMessage = orgEditorMode === "create" ? "Organisation workspace created." : "Organisation workspace updated.";
      const refreshed = await loadBase();
      const target = result.organisation || refreshed.organisations.find((item: any) => String(item.id) === String(selected?.id));
      if (target) await inspect(target);
      setNotice(successMessage);
    } catch (reason: any) {
      setError(reason.message || "Organisation workspace could not be saved.");
    } finally {
      setOrgBusy(false);
    }
  }

  async function changeRequestStatus(requestId: string, status: string) {
    setRequestBusyId(requestId);
    setError("");
    try {
      const result = await updateOrganisationRequest(requestId, status);
      setRequests(previous => previous.map(item => String(item.id) === requestId ? result.request : item));
      setNotice("Organisation request status updated.");
    } catch (reason: any) {
      setError(reason.message || "Request status could not be updated.");
    } finally {
      setRequestBusyId("");
    }
  }

  async function runContractAction(fn: () => Promise<any>, successMessage: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      const refreshed = await loadBase();
      const found = refreshed.organisations.find((org: any) => String(org.id) === String(selected?.id)) || selected;
      if (found) await inspect(found);
      setNotice(successMessage);
    } catch (e: any) {
      setError(e.message || "The contract action could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  const isPlatformAdmin = (user?.roles || []).some((role: string) => ["super_admin", "platform_admin"].includes(role));
  const canCreateOrg = (user?.permissions || []).includes("organisations.create");
  const canUpdateOrg = (user?.permissions || []).includes("organisations.update");
  const currentRequest = requests.find((request: any) => String(request.organisation_id || "") === String(selected?.id));
  const contract = detail?.preparation?.contract || detail?.contract;
  const latest = detail?.latest;
  const qa = latest?.qa_result || {};
  const activationGatesAvailable = detail?.preparation?.activation_gates_available === true;

  return (
    <Shell roles={user?.roles || []} active="organisations">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.2em] text-[#d7ad35]">Learnora control plane</p>
          <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">Organisation operations</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">Inspect customer workspaces, prepare commercial terms, review contract drafts and follow the explicit draft review → manual handoff → sign → approve → payment verification → slot confirmation → activate sequence.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canCreateOrg && <button onClick={() => startCreateOrganisation()} className="inline-flex items-center gap-2 rounded-xl bg-[#d7ad35] px-4 py-3 text-sm font-bold text-black"><Building2 size={15} /> New workspace</button>}
          <button onClick={() => void refresh()} className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-sm text-slate-300"><RefreshCw size={15} /> Refresh</button>
        </div>
      </div>

      {error && <div role="alert" className="mt-6 rounded-xl border border-red-400/20 bg-red-400/[.05] p-4 text-sm text-red-200">{error}</div>}
      {notice && <div role="status" className="mt-6 rounded-xl border border-emerald-400/20 bg-emerald-400/[.05] p-4 text-sm text-emerald-200">{notice}</div>}

      {orgEditorMode && <section className="mt-6 rounded-2xl border border-[#d7ad35]/20 bg-[#0e1319] p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3"><div><p className="text-xs uppercase tracking-[.18em] text-[#d7ad35]">{orgEditorMode === "create" ? "Create workspace" : "Edit workspace"}</p><h2 className="mt-2 text-xl font-semibold">{orgEditorMode === "create" ? "Organisation details" : "Update organisation details"}</h2>{orgForm.request_id && <p className="mt-2 text-xs text-slate-500">This workspace will be linked to request {orgForm.request_id} and moved to contract preparation.</p>}</div><button type="button" onClick={() => setOrgEditorMode(null)} className="text-xs text-slate-500">Close</button></div>
        <form onSubmit={saveOrganisation} className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Organisation name"><input required minLength={2} maxLength={150} value={orgForm.name} onChange={e=>setOrgForm((old:any)=>({...old,name:e.target.value,slug:old.slug||e.target.value.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")}))} className={inputClass}/></Field>
          <Field label="Workspace slug"><input required minLength={2} maxLength={100} value={orgForm.slug} onChange={e=>setOrgForm((old:any)=>({...old,slug:e.target.value}))} className={inputClass}/></Field>
          <Field label="Organisation type"><select value={orgForm.organisation_type} onChange={e=>setOrgForm((old:any)=>({...old,organisation_type:e.target.value}))} className={inputClass}>{["academy","corporate","school","community","nonprofit"].map(value=><option key={value} value={value}>{value}</option>)}</select></Field>
          <Field label="Workspace template"><select value={orgForm.template} onChange={e=>setOrgForm((old:any)=>({...old,template:e.target.value}))} className={inputClass}>{["academy","corporate","school"].map(value=><option key={value} value={value}>{value}</option>)}</select></Field>
          <Field label="Logo URL"><input maxLength={1000} value={orgForm.logo_url} onChange={e=>setOrgForm((old:any)=>({...old,logo_url:e.target.value}))} className={inputClass}/></Field>
          <Field label="Description"><input maxLength={2000} value={orgForm.description} onChange={e=>setOrgForm((old:any)=>({...old,description:e.target.value}))} className={inputClass}/></Field>
          <Field label="Primary brand colour"><input maxLength={50} value={orgForm.brand_primary} onChange={e=>setOrgForm((old:any)=>({...old,brand_primary:e.target.value}))} className={inputClass} placeholder="#123456"/></Field>
          <Field label="Secondary brand colour"><input maxLength={50} value={orgForm.brand_secondary} onChange={e=>setOrgForm((old:any)=>({...old,brand_secondary:e.target.value}))} className={inputClass} placeholder="#FFFFFF"/></Field>
          <div className="flex flex-wrap gap-2 sm:col-span-2"><button disabled={orgBusy} className="rounded-xl bg-[#d7ad35] px-4 py-3 text-sm font-bold text-black disabled:opacity-50">{orgBusy ? "Saving…" : orgEditorMode === "create" ? "Create workspace" : "Save changes"}</button><button type="button" onClick={()=>setOrgEditorMode(null)} className="rounded-xl border border-white/10 px-4 py-3 text-sm text-slate-300">Cancel</button></div>
        </form>
      </section>}

      {loading ? (
        <div className="mt-8 rounded-2xl border border-white/10 p-8 text-sm text-slate-500">Loading live organisation records…</div>
      ) : (
        <div className="mt-8 grid gap-6 xl:grid-cols-[.7fr_1.3fr]">
          <aside className="space-y-5">
            <section className="rounded-2xl border border-white/[.08] bg-[#0e1319] p-4">
              <div className="flex items-center gap-3 px-2 pb-3"><Building2 className="text-[#d7ad35]" size={19} /><div><h2 className="font-semibold">Workspaces</h2><p className="text-xs text-slate-500">{orgs.length} organisation records</p></div></div>
              <div className="space-y-2">
                {orgs.map((org) => (
                  <button key={org.id} onClick={() => void inspect(org)} className={"w-full rounded-xl border p-4 text-left transition " + (String(selected?.id) === String(org.id) ? "border-[#d7ad35]/30 bg-[#d7ad35]/[.07]" : "border-white/[.06] hover:border-white/15 hover:bg-white/[.02]")}>
                    <div className="flex items-start justify-between gap-3"><p className="font-medium">{org.name}</p><span className={"rounded-full px-2 py-1 text-[10px] " + (org.is_active ? "bg-emerald-300/10 text-emerald-200" : "bg-amber-300/10 text-amber-200")}>{org.is_active ? "Active" : "Inactive"}</span></div>
                    <p className="mt-1 text-xs text-slate-500">{org.organisation_type} · {org.template}</p>
                  </button>
                ))}
                {!orgs.length && <EmptyState title="No organisations" message="No live organisation records are available." />}
              </div>
            </section>

            <section className="rounded-2xl border border-white/[.08] bg-[#0e1319] p-4">
              <div className="flex items-center gap-3 px-2 pb-3"><Clock3 className="text-[#d7ad35]" size={19} /><div><h2 className="font-semibold">Recent requests</h2><p className="text-xs text-slate-500">Onboarding lifecycle</p></div></div>
              <div className="space-y-2">
                {requests.slice(0, 8).map((request) => (
                  <div key={request.id} className="rounded-xl border border-white/[.06] p-3">
                    <div className="flex items-start justify-between gap-2"><p className="text-sm font-medium">{request.organisation_name}</p><span className="text-[10px] uppercase tracking-wider text-slate-500">{String(request.status || "submitted").replaceAll("_", " ")}</span></div>
                    <p className="mt-1 text-xs text-slate-500">{request.contact_name} · {request.email}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {request.organisation_id && <button onClick={() => { const org = orgs.find((item) => String(item.id) === String(request.organisation_id)); if (org) void inspect(org); }} className="text-xs font-semibold text-[#d7ad35]">Inspect linked workspace →</button>}
                      {!request.organisation_id && canCreateOrg && ["submitted","under_review","discussion","contract_preparation"].includes(request.status || "submitted") && <button onClick={() => startCreateOrganisation(request)} className="text-xs font-semibold text-[#d7ad35]">Create workspace from request →</button>}
                      {canUpdateOrg && manualRequestStatuses.includes(request.status || "submitted") && <select disabled={requestBusyId===String(request.id)} value={request.status||"submitted"} onChange={e=>void changeRequestStatus(String(request.id),e.target.value)} className="rounded-lg border border-white/10 bg-[#090c10] px-2 py-1.5 text-[11px] text-slate-300">{manualRequestStatuses.filter(status=>status!=="contract_preparation"||Boolean(request.organisation_id)).map(status=><option key={status} value={status}>{status.replaceAll("_"," ")}</option>)}{request.status==="contract_preparation"&&!request.organisation_id&&<option value="contract_preparation" disabled>contract preparation (requires workspace)</option>}</select>}
                    </div>
                  </div>
                ))}
                {!requests.length && <EmptyState title="No requests" message="New organisation enquiries appear here." />}
              </div>
            </section>
          </aside>

          <main>
            {selected && detail ? (
              <div className="space-y-5">
                <section className="rounded-2xl border border-white/[.08] bg-[#0e1319] p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div><p className="text-xs uppercase tracking-[.18em] text-[#d7ad35]">Selected organisation</p><h2 className="mt-2 text-2xl font-semibold">{selected.name}</h2><p className="mt-1 text-sm text-slate-500">{selected.slug} · {selected.organisation_type} · {selected.is_active ? "Active workspace" : "Inactive workspace"}</p>{canUpdateOrg&&<button type="button" onClick={startEditOrganisation} className="mt-3 text-xs font-semibold text-[#d7ad35]">Edit workspace details</button>}</div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3"><Metric label="Members" value={detail.summary.total} /><Metric label="Learners" value={detail.summary.learners} /><Metric label="Contract" value={contract?.status || "None"} /></div>
                  </div>
                  {currentRequest && <p className="mt-4 rounded-xl border border-white/[.06] bg-black/20 p-3 text-xs leading-5 text-slate-400">Linked request: {currentRequest.id} · {String(currentRequest.status).replaceAll("_", " ")}</p>}
                  <div className="mt-5 grid gap-3 sm:grid-cols-2"><Info label="Capacity records" value={JSON.stringify(detail.capacity?.capacity || [])} /><Info label="Required contract sections" value={(detail.rules?.required_sections || []).join(", ") || "—"} /></div>
                </section>

                <section className="rounded-2xl border border-white/[.08] bg-[#0e1319] p-5 sm:p-6">
                  <div className="flex items-center gap-3"><FileText className="text-[#d7ad35]" size={20} /><div><h2 className="font-semibold">Contract preparation</h2><p className="mt-1 text-xs text-slate-500">Commercial terms are versioned. Drafts must pass QA and be reviewed before they are sent.</p></div></div>
                  {(!contract || contract.status === "draft") ? <form onSubmit={save} className="mt-6 space-y-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Contract number"><input required value={form.contract_number} onChange={(e) => setForm((old: any) => ({ ...old, contract_number: e.target.value }))} className={inputClass} /></Field>
                      <Field label="Currency"><select value={form.currency} onChange={(e) => setForm((old: any) => ({ ...old, currency: e.target.value }))} className={inputClass}><option>NGN</option><option>USD</option><option>GBP</option><option>EUR</option><option>CAD</option></select></Field>
                      <Field label="Start date"><input type="date" value={form.start_date} onChange={(e) => setForm((old: any) => ({ ...old, start_date: e.target.value }))} className={inputClass} /></Field>
                      <Field label="End date"><input type="date" value={form.end_date} onChange={(e) => setForm((old: any) => ({ ...old, end_date: e.target.value }))} className={inputClass} /></Field>
                      <Field label="Learner capacity"><input type="number" min="0" value={form.learner_capacity} onChange={(e) => setForm((old: any) => ({ ...old, learner_capacity: e.target.value }))} className={inputClass} /></Field>
                      <Field label="Instructor capacity"><input type="number" min="0" value={form.instructor_capacity} onChange={(e) => setForm((old: any) => ({ ...old, instructor_capacity: e.target.value }))} className={inputClass} /></Field>
                      <Field label="Cohort capacity"><input type="number" min="0" value={form.cohort_capacity} onChange={(e) => setForm((old: any) => ({ ...old, cohort_capacity: e.target.value }))} className={inputClass} /></Field>
                      <Field label="Pricing summary"><input value={form.pricing_summary} onChange={(e) => setForm((old: any) => ({ ...old, pricing_summary: e.target.value }))} className={inputClass} placeholder="Fees, billing cycle, included services" /></Field>
                    </div>
                    <Field label="Payment terms"><textarea rows={3} value={form.payment_terms} onChange={(e) => setForm((old: any) => ({ ...old, payment_terms: e.target.value }))} className={inputClass} /></Field>
                    <Field label="Custom requirements (one per line)"><textarea rows={3} value={form.custom_requirements} onChange={(e) => setForm((old: any) => ({ ...old, custom_requirements: e.target.value }))} className={inputClass} /></Field>
                    <Field label="Internal notes"><textarea rows={3} value={form.notes} onChange={(e) => setForm((old: any) => ({ ...old, notes: e.target.value }))} className={inputClass} /></Field>
                    {!detail.preparation?.ready_for_terms && <p className="text-xs text-amber-200">Link an eligible organisation request to this workspace before saving commercial terms.</p>}
                    <button disabled={busy || !detail.preparation?.ready_for_terms} className="inline-flex items-center gap-2 rounded-xl bg-[#d7ad35] px-4 py-3 text-sm font-bold text-black disabled:opacity-50">{busy ? "Saving…" : "Save commercial terms"}<ArrowRight size={15} /></button>
                  </form> : <p className="mt-5 rounded-xl border border-white/[.08] bg-black/20 p-4 text-xs leading-5 text-slate-400">Commercial terms are locked because this contract has entered the handoff or signature lifecycle. Create a separate renewal workflow before changing an active agreement.</p>}
                </section>

                <section className="rounded-2xl border border-white/[.08] bg-[#0e1319] p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">Contract draft review</h2><p className="mt-1 text-xs text-slate-500">AI-generated content is a draft, not legal advice. Human review is required before sending.</p></div><button disabled={busy || !latest || !detail.preparation?.ready_for_draft || contract?.status !== "draft"} onClick={() => void draft()} className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm disabled:opacity-50"><RefreshCw size={14} /> Generate / regenerate draft</button></div>
                  {latest?.draft_content ? (
                    <>
                      <div className="mt-4 flex flex-wrap items-center gap-3"><span className={"rounded-full px-3 py-1.5 text-xs " + (qa.status === "pass" ? "bg-emerald-300/10 text-emerald-200" : "bg-amber-300/10 text-amber-200")}>QA: {qa.status || "not recorded"}</span><span className="text-xs text-slate-500">Review state: {latest.review_status || "draft"} · Version {latest.version_number}</span></div>
                      <pre className="mt-4 max-h-[420px] overflow-auto whitespace-pre-wrap rounded-xl border border-white/[.06] bg-black/20 p-4 text-xs leading-6 text-slate-300">{latest.draft_content}</pre>
                      {qa.status !== "pass" && <p className="mt-3 text-xs leading-5 text-amber-200/70">This draft did not pass quality checks. Correct the commercial inputs and regenerate before sending.</p>}
                    </>
                  ) : <EmptyState title="No contract draft generated" message="Save commercial terms first, then generate a draft and review its QA result." />}
                  <div className="mt-5 flex flex-wrap gap-3">
                    {contract?.status === "draft" && latest?.draft_content && qa.status === "pass" && latest.review_status !== "approved" && canUpdateOrg && <form onSubmit={(event)=>{event.preventDefault();void runContractAction(()=>reviewOrganisationContractDraft(String(selected.id),{review_note:reviewNote}),"Human draft review recorded. The latest version is approved for manual handoff.");}} className="w-full rounded-xl border border-amber-300/20 bg-amber-300/[.035] p-4">
                      <p className="text-sm font-semibold text-amber-100">Human review required</p><p className="mt-1 text-xs leading-5 text-slate-400">Read the complete draft above. Approval applies only to this exact version; regenerating the draft requires another review.</p>
                      <Field label="Review note"><textarea required minLength={10} rows={2} value={reviewNote} onChange={e=>setReviewNote(e.target.value)} className={inputClass} placeholder="Record what you checked and any approved commercial/legal changes."/></Field>
                      <button disabled={busy||reviewNote.trim().length<10} className="mt-3 inline-flex items-center gap-2 rounded-xl border border-amber-300/25 bg-amber-300/[.1] px-4 py-3 text-sm font-semibold text-amber-100 disabled:opacity-40"><ShieldCheck size={14}/> Approve draft for handoff</button>
                    </form>}
                    {contract?.status === "draft" && latest?.draft_content && qa.status === "pass" && latest.review_status === "approved" && canUpdateOrg && <div className="w-full rounded-xl border border-emerald-300/15 bg-emerald-300/[.04] p-4"><p className="text-xs text-emerald-100">Human review recorded for version {latest.version_number}.</p><p className="mt-1 text-xs text-slate-400">The next step records a manual handoff only; it does not send email or provide an e-signature portal.</p><button disabled={busy} onClick={() => void runContractAction(() => sendOrganisationContract(String(selected.id)), "Contract handoff state recorded. Email delivery is not connected by this action.")} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#d7ad35] px-4 py-3 text-sm font-bold text-black disabled:opacity-50"><Send size={14} /> Record manual handoff</button></div>}
                    {contract?.status === "sent" && <p className="w-full rounded-xl border border-blue-300/10 bg-blue-300/[.04] px-4 py-3 text-sm leading-6 text-blue-100/70">Manual handoff recorded. Email delivery and an e-signature portal are not implemented; the organisation's signed copy must be captured through an approved external process and bound to the immutable contract version before internal approval.</p>}
                    {contract?.status === "signed" && !contract.approved_at && isPlatformAdmin && <button disabled={busy} onClick={() => void runContractAction(() => approveOrganisationContract(String(contract.id)), "Signed contract approved. Activate it separately when ready.")} className="inline-flex items-center gap-2 rounded-xl border border-emerald-300/20 bg-emerald-300/[.06] px-4 py-3 text-sm font-semibold text-emerald-200 disabled:opacity-50"><ShieldCheck size={14} /> Approve signed contract</button>}
                    {contract?.status === "signed" && contract.approved_at && isPlatformAdmin && activationGatesAvailable && !contract.payment_verified_at && (
                      <form onSubmit={(event) => { event.preventDefault(); void runContractAction(() => verifyOrganisationPayment(String(contract.id), {
                        provider: paymentForm.provider, reference: paymentForm.reference, evidence_reference: paymentForm.evidence_reference,
                        amount: Number(paymentForm.amount), currency: paymentForm.currency, verification_note: paymentForm.verification_note,
                      }), "Payment verification recorded. Review the service capacity and entitlements before reserving a slot."); }} className="w-full rounded-xl border border-amber-300/20 bg-amber-300/[.035] p-4">
                        <div className="mb-3"><p className="text-sm font-semibold text-amber-100">Verify organisation payment</p><p className="mt-1 text-xs leading-5 text-slate-400">Only submit after independently matching the payment against the signed contract and the external provider or bank record. This records a staff verification; it does not process a payment.</p></div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label="Payment channel / provider"><input required minLength={2} value={paymentForm.provider} onChange={(e) => setPaymentForm(old => ({ ...old, provider: e.target.value }))} className={inputClass} placeholder="Bank transfer, Paystack, etc." /></Field>
                          <Field label="Transaction reference"><input required minLength={3} value={paymentForm.reference} onChange={(e) => setPaymentForm(old => ({ ...old, reference: e.target.value }))} className={inputClass} /></Field>
                          <Field label="Evidence reference"><input required minLength={3} value={paymentForm.evidence_reference} onChange={(e) => setPaymentForm(old => ({ ...old, evidence_reference: e.target.value }))} className={inputClass} placeholder="Secure receipt ID or internal record" /></Field>
                          <div className="grid grid-cols-[1fr_100px] gap-2"><Field label="Verified amount"><input required type="number" min="0.01" step="0.01" value={paymentForm.amount} onChange={(e) => setPaymentForm(old => ({ ...old, amount: e.target.value }))} className={inputClass} /></Field><Field label="Currency"><input required maxLength={3} value={paymentForm.currency} onChange={(e) => setPaymentForm(old => ({ ...old, currency: e.target.value.toUpperCase() }))} className={inputClass} /></Field></div>
                        </div>
                        <Field label="Verification note"><textarea required minLength={10} rows={2} value={paymentForm.verification_note} onChange={(e) => setPaymentForm(old => ({ ...old, verification_note: e.target.value }))} className={inputClass} placeholder="State how the amount and reference were independently reconciled to the contract." /></Field>
                        <button disabled={busy || !paymentForm.provider.trim() || !paymentForm.reference.trim() || !paymentForm.evidence_reference.trim() || Number(paymentForm.amount) <= 0 || paymentForm.currency.length !== 3 || paymentForm.verification_note.trim().length < 10} className="mt-3 inline-flex items-center gap-2 rounded-xl border border-amber-300/25 bg-amber-300/[.1] px-4 py-3 text-sm font-semibold text-amber-100 disabled:opacity-40"><ShieldCheck size={14} /> Record verified payment</button>
                      </form>
                    )}
                    {contract?.payment_verified_at && isPlatformAdmin && <div className="w-full rounded-xl border border-emerald-300/15 bg-emerald-300/[.04] p-4 text-xs text-emerald-100/80"><p className="font-semibold">Payment verified</p><p className="mt-1 text-slate-400">{contract.payment_provider} · {contract.payment_reference} · {contract.payment_currency} {contract.payment_amount}</p><p className="mt-1 text-slate-500">Recorded {contract.payment_verified_at}</p></div>}
                    {contract?.status === "signed" && contract.approved_at && contract.payment_verified_at && !contract.slot_confirmed_at && isPlatformAdmin && activationGatesAvailable && (
                      <form onSubmit={(event) => { event.preventDefault(); void runContractAction(() => confirmOrganisationSlot(String(contract.id), slotForm), "Service slot confirmed. Workspace activation is now available."); }} className="w-full rounded-xl border border-sky-300/20 bg-sky-300/[.035] p-4">
                        <div className="mb-3"><p className="text-sm font-semibold text-sky-100">Confirm service slot</p><p className="mt-1 text-xs leading-5 text-slate-400">Confirm only after checking the contracted capacity, plan entitlements and actual service capacity. This is the explicit reservation step before provisioning.</p></div>
                        <Field label="Reserved slot reference"><input required minLength={2} value={slotForm.slot_reference} onChange={(e) => setSlotForm(old => ({ ...old, slot_reference: e.target.value }))} className={inputClass} placeholder="Internal capacity / reservation reference" /></Field>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          <label className="flex items-start gap-2 rounded-lg border border-white/[.08] p-3 text-xs text-slate-300"><input type="checkbox" required checked={slotForm.capacity_reviewed} onChange={(e) => setSlotForm(old => ({ ...old, capacity_reviewed: e.target.checked }))} className="mt-0.5 accent-[#d7ad35]" /> Contracted capacity has been reviewed and can be served.</label>
                          <label className="flex items-start gap-2 rounded-lg border border-white/[.08] p-3 text-xs text-slate-300"><input type="checkbox" required checked={slotForm.entitlements_reviewed} onChange={(e) => setSlotForm(old => ({ ...old, entitlements_reviewed: e.target.checked }))} className="mt-0.5 accent-[#d7ad35]" /> Contract entitlements match the approved plan.</label>
                        </div>
                        <Field label="Reservation note"><textarea required minLength={10} rows={2} value={slotForm.confirmation_note} onChange={(e) => setSlotForm(old => ({ ...old, confirmation_note: e.target.value }))} className={inputClass} placeholder="Record the capacity and operational checks completed." /></Field>
                        <button disabled={busy || !slotForm.slot_reference.trim() || !slotForm.capacity_reviewed || !slotForm.entitlements_reviewed || slotForm.confirmation_note.trim().length < 10} className="mt-3 inline-flex items-center gap-2 rounded-xl border border-sky-300/25 bg-sky-300/[.1] px-4 py-3 text-sm font-semibold text-sky-100 disabled:opacity-40"><CheckCircle2 size={14} /> Confirm service slot</button>
                      </form>
                    )}
                    {contract?.slot_confirmed_at && isPlatformAdmin && <div className="w-full rounded-xl border border-sky-300/15 bg-sky-300/[.04] p-4 text-xs text-sky-100/80"><p className="font-semibold">Service slot confirmed</p><p className="mt-1 text-slate-400">{contract.slot_reference} · {contract.slot_confirmed_at}</p></div>}
                    {contract?.status === "signed" && contract.approved_at && contract.payment_verified_at && contract.slot_confirmed_at && isPlatformAdmin && activationGatesAvailable && <button disabled={busy} onClick={() => void runContractAction(() => activateOrganisationContract(String(contract.id)), "Contract activated and organisation workspace enabled.")} className="inline-flex items-center gap-2 rounded-xl bg-emerald-300 px-4 py-3 text-sm font-bold text-black disabled:opacity-50"><CheckCircle2 size={14} /> Activate workspace</button>}
                    {contract?.status === "signed" && contract.approved_at && isPlatformAdmin && !activationGatesAvailable && <p role="status" className="w-full rounded-xl border border-amber-300/20 bg-amber-300/[.04] p-4 text-xs leading-5 text-amber-100/80">Paid activation controls are unavailable because the supporting database migrations have not been applied in this environment. Do not activate this organisation until the contract-version, payment-verification and slot-confirmation migrations are applied and verified.</p>}
                    {contract?.status === "active" && <p className="rounded-xl border border-emerald-300/20 bg-emerald-300/[.05] px-4 py-3 text-sm text-emerald-200">Contract active · workspace enabled</p>}
                  </div>
                </section>

                <section className="rounded-2xl border border-white/[.08] bg-[#0e1319] p-5 sm:p-6">
                  <div className="flex items-center gap-3"><Users className="text-[#d7ad35]" size={20} /><h2 className="font-semibold">Membership snapshot</h2></div>
                  <div className="mt-4 divide-y divide-white/[.06]">
                    {detail.members.slice(0, 12).map((member: any) => <div key={member.membership_id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><div><p>{member.user?.name || member.user?.email || "Member"}</p><p className="mt-1 text-xs text-slate-500">{member.user?.email}</p></div><span className="text-xs text-slate-400">{member.role} · {member.status}</span></div>)}
                    {!detail.members.length && <EmptyState title="No members" message="The workspace has no membership records." />}
                  </div>
                </section>
              </div>
            ) : <EmptyState title="Select a workspace" message="Choose an organisation from the list to inspect its membership and prepare a contract." />}
          </main>
        </div>
      )}
    </Shell>
  );
}

function Field({ label, children }: { label: string; children: any }) {
  return <label className="block text-xs text-slate-400">{label}{children}</label>;
}
function Metric({ label, value }: { label: string; value: any }) {
  return <div className="rounded-xl border border-white/[.06] bg-black/20 p-3"><p className="text-[10px] uppercase tracking-[.12em] text-slate-500">{label}</p><p className="mt-2 text-xl font-semibold">{String(value ?? "—")}</p></div>;
}
function Info({ label, value }: { label: string; value: any }) {
  return <div className="rounded-xl border border-white/[.06] bg-black/20 p-3"><p className="text-[10px] uppercase tracking-[.12em] text-slate-500">{label}</p><p className="mt-2 break-words text-xs leading-5 text-slate-300">{String(value ?? "—")}</p></div>;
}
