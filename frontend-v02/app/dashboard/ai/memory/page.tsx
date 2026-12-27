"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BrainCircuit, Check, Pencil, Trash2 } from "lucide-react";
import Shell from "../../../../components/dashboard/Shell";
import {
  clearLearnerMemory,
  deleteLearnerMemory,
  learnerMemory,
  updateLearnerMemory,
} from "../../../../lib/api/ai";

type Memory = {
  id: string;
  category: string;
  content: string;
  provenance: "explicit" | "observed";
  confidence: number;
  updated_at: string;
};

const categoryLabel: Record<string, string> = {
  goal: "Learning goal",
  preference: "Learning preference",
  learning_need: "Learning need",
  prior_knowledge: "Prior knowledge",
  project: "Project",
  constraint: "Learning constraint",
  other: "Other",
};

export default function PheonixMemoryPage() {
  const [items, setItems] = useState<Memory[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await learnerMemory();
      const rows = Array.isArray(result.memories) ? result.memories : [];
      setItems(rows);
      setDrafts(Object.fromEntries(rows.map((item: Memory) => [item.id, item.content])));
    } catch (cause: any) {
      setError(cause?.message || "Your saved memories could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function save(item: Memory) {
    const content = (drafts[item.id] || "").trim();
    if (!content || busy) return;
    setBusy(item.id);
    setError("");
    setNotice("");
    try {
      const result = await updateLearnerMemory(item.id, content);
      setItems(current => current.map(row => row.id === item.id ? result.memory : row));
      setEditing(null);
      setNotice("Memory updated.");
    } catch (cause: any) {
      setError(cause?.message || "This memory could not be updated.");
    } finally {
      setBusy(null);
    }
  }

  async function remove(item: Memory) {
    if (busy || !window.confirm("Delete this saved memory? Pheonix will no longer use it in future conversations.")) return;
    setBusy(item.id);
    setError("");
    setNotice("");
    try {
      await deleteLearnerMemory(item.id);
      setItems(current => current.filter(row => row.id !== item.id));
      setNotice("Memory deleted.");
    } catch (cause: any) {
      setError(cause?.message || "This memory could not be deleted.");
    } finally {
      setBusy(null);
    }
  }

  async function clearAll() {
    if (busy || !items.length || !window.confirm("Clear all saved Pheonix memories? Your conversation transcripts will remain saved.")) return;
    setBusy("all");
    setError("");
    setNotice("");
    try {
      await clearLearnerMemory();
      setItems([]);
      setDrafts({});
      setEditing(null);
      setNotice("All saved memories have been cleared. Your conversations remain intact.");
    } catch (cause: any) {
      setError(cause?.message || "Saved memories could not be cleared.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Shell active="ai">
      <div className="mx-auto max-w-4xl">
        <Link href="/dashboard/ai" className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white">
          <ArrowLeft size={16}/> Back to Pheonix
        </Link>
        <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-2xl border border-[#d7ad35]/20 bg-[#d7ad35]/[.08] text-[#e4bd50]"><BrainCircuit size={21}/></span>
              <div>
                <h1 className="font-display text-3xl sm:text-4xl">Pheonix memory</h1>
                <p className="mt-1 text-sm text-slate-400">Review what Pheonix can remember across your conversations.</p>
              </div>
            </div>
          </div>
          <button type="button" onClick={() => void clearAll()} disabled={!items.length || Boolean(busy)} className="inline-flex items-center gap-2 rounded-xl border border-red-300/20 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-300/[.06] disabled:opacity-40">
            <Trash2 size={14}/> Clear all memories
          </button>
        </div>

        <div className="mt-6 rounded-2xl border border-white/[.08] bg-[#0e1319] p-4 text-sm leading-6 text-slate-400">
          Pheonix uses relevant saved goals, preferences and learning context to personalise explanations and recommendations without loading every past message. Deleting a saved memory stops that item from being used for cross-conversation personalisation, but it does not erase the original chat or its conversation summary. Delete the source conversation as well if you want that chat context removed. Clearing all memories leaves your conversation transcripts intact.
        </div>

        {error && <p role="alert" className="mt-4 rounded-xl border border-red-300/20 bg-red-300/[.05] p-3 text-sm text-red-200">{error}</p>}
        {notice && <p role="status" className="mt-4 rounded-xl border border-emerald-300/20 bg-emerald-300/[.05] p-3 text-sm text-emerald-200">{notice}</p>}

        <div className="mt-6 space-y-3">
          {loading ? (
            <div className="rounded-2xl border border-white/[.08] bg-[#0e1319] p-8 text-center text-sm text-slate-500">Loading saved memories…</div>
          ) : !items.length ? (
            <div className="rounded-2xl border border-white/[.08] bg-[#0e1319] p-8 text-center">
              <BrainCircuit className="mx-auto text-slate-500" size={28}/>
              <h2 className="mt-3 font-semibold">No saved memories yet</h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">As you use Pheonix, it may save useful learning goals and preferences here. Your chat history is stored separately.</p>
            </div>
          ) : items.map(item => (
            <article key={item.id} className="rounded-2xl border border-white/[.08] bg-[#0e1319] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-[#d7ad35]/20 bg-[#d7ad35]/[.06] px-3 py-1 text-xs font-medium text-[#e4bd50]">{categoryLabel[item.category] || "Saved memory"}</span>
                  <span className="text-[11px] text-slate-500">{item.provenance === "explicit" ? "You stated this" : "Inferred pattern"}</span>
                </div>
                <div className="flex items-center gap-2">
                  {editing === item.id ? (
                    <button type="button" onClick={() => void save(item)} disabled={busy === item.id} className="inline-flex items-center gap-1 rounded-lg bg-[#d7ad35] px-3 py-2 text-xs font-semibold text-black disabled:opacity-50"><Check size={14}/> Save</button>
                  ) : (
                    <button type="button" onClick={() => { setEditing(item.id); setDrafts(current => ({ ...current, [item.id]: item.content })); }} disabled={Boolean(busy)} className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/[.04] disabled:opacity-50"><Pencil size={13}/> Edit</button>
                  )}
                  <button type="button" onClick={() => void remove(item)} disabled={Boolean(busy)} aria-label="Delete memory" className="grid size-9 place-items-center rounded-lg border border-white/10 text-slate-400 hover:border-red-300/20 hover:text-red-200 disabled:opacity-50"><Trash2 size={14}/></button>
                </div>
              </div>
              {editing === item.id ? (
                <textarea value={drafts[item.id] || ""} onChange={event => setDrafts(current => ({ ...current, [item.id]: event.target.value }))} maxLength={1000} rows={3} className="mt-4 w-full rounded-xl border border-white/10 bg-black/20 p-3 text-sm leading-6 text-slate-200 outline-none focus:border-[#d7ad35]/40"/>
              ) : (
                <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-slate-200">{item.content}</p>
              )}
              <p className="mt-3 text-[11px] text-slate-600">Updated {new Date(item.updated_at).toLocaleDateString()}</p>
            </article>
          ))}
        </div>
      </div>
    </Shell>
  );
}
