"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole } from "lucide-react";
import Logo from "../../components/brand/Logo";
import Image from "next/image";
import { IMAGES } from "../../lib/constants";
import Toast from "../../components/feedback/Toast";
import GoogleSignIn from "../../components/auth/GoogleSignIn";

const GOOGLE_SIGN_IN_ENABLED = Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);
import { login,setToken,currentUser,organisationContext,setOrganisationContext,clearOrganisationContext,clearToken } from "../../lib/api";
import { request } from "../../lib/api/client";

export default function Login() {
  const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[showPassword,setShowPassword]=useState(false);
  const [busyLabel,setBusyLabel]=useState("Signing in…");
  const [deactivated,setDeactivated]=useState(false);
  const router=useRouter();
  async function submit(e:any) {
    e.preventDefault();setError("");setBusy(true);setBusyLabel("Signing in…");
    try {
      const result:any=await login(email,password);setToken(result.token||result.access_token||"cookie-session");
      let me:any;
      try {
        me=await currentUser();
      } catch (cause: any) {
        if (Number(cause?.status) === 401) {
          await clearToken();
          throw new Error("Your sign-in could not be confirmed. Please try again.");
        }
        throw new Error("Your sign-in was accepted, but Learnora could not load your account details because the connection is unavailable. Your sign-in has been kept; check your connection and reload this page.");
      }
      const requestedNext = new URLSearchParams(window.location.search).get("next") || "";
      let safeNext = "";
      if (requestedNext.startsWith("/") && !requestedNext.startsWith("//") && !requestedNext.includes("\\")) {
        try {
          const nextUrl = new URL(requestedNext, window.location.origin);
          if (nextUrl.origin === window.location.origin) safeNext = nextUrl.pathname + nextUrl.search + nextUrl.hash;
        } catch {}
      }
      if(me.account_type==="admin"){if(["super_admin","staff_admin"].includes(me.role)){clearOrganisationContext();router.push("https://teamslearnora.vercel.app/login");return;}clearToken();setError("This administrator account is not configured for learner sign-in. Please contact your organisation administrator.");return;}
      if (safeNext === "/login" || safeNext.startsWith("/login?")) safeNext = "";
      if(me.account_type==="cohort"){clearOrganisationContext();router.push(safeNext || "/dashboard/cohort");return;}
      const memberships=me.organisation_memberships||[];
      const activeMemberships=memberships.filter((membership:any)=>membership.status==="active");
      const organisationIds=Array.from(new Set(activeMemberships.map((membership:any)=>String(membership.organisation_id||"")).filter(Boolean)));
      if(organisationIds.length>1){clearToken();throw new Error("This account is linked to more than one active organisation. Contact Learnora support to resolve the account before continuing.");}
      const privilegedMembership=activeMemberships.find((m:any)=>["owner","admin"].includes(m.role));
      const privileged=privilegedMembership?[privilegedMembership]:[];
      const savedId=organisationContext();
      const selected=(me.organisation_id?(activeMemberships.find((m:any)=>String(m.organisation_id)===String(me.organisation_id)&&["owner","admin"].includes(m.role))||activeMemberships.find((m:any)=>String(m.organisation_id)===String(me.organisation_id))):null)||(savedId?activeMemberships.find((m:any)=>String(m.organisation_id)===String(savedId)&&["owner","admin"].includes(m.role)):null)||(privileged.length===1?privileged[0]:null);
      if (me.account_type === "learner" && safeNext) {
        if (selected && ["owner", "admin"].includes(selected.role)) setOrganisationContext(String(selected.organisation_id));
        else clearOrganisationContext();
        router.push(safeNext);
        return;
      }
      if(selected&&["owner","admin"].includes(selected.role))setOrganisationContext(String(selected.organisation_id));else clearOrganisationContext();
      const destination = me.role==="organisation_prospect"
        ? "/organisation-portal"
        : selected&&["owner","admin"].includes(selected.role)
          ? "/dashboard/organisation"
          : "/dashboard/home";
      router.push(destination);
    } catch(e:any) {
      const message=e.message||"We could not sign you in. Check your details and try again.";
      if(message.startsWith("ACCOUNT_RESTRICTED:")){
        try {
          const notice = JSON.parse(message.slice("ACCOUNT_RESTRICTED:".length));
          sessionStorage.setItem("learnora_account_restriction_notice", JSON.stringify(notice));
          router.push("/account-restricted");
          return;
        } catch {
          setError("This account has been restricted. Open the appeal link sent to your email to submit an appeal.");
          return;
        }
      }
      if(message.startsWith("ACCOUNT_DEACTIVATED:")){
        setDeactivated(true);
        setError("");
        return;
      }
      setError(message);
    }
    finally {setBusy(false);}
  }
  async function reactivateAccount() {
    if (!email.trim() || !password || busy) return;
    setBusy(true);
    setBusyLabel("Reactivating account…");
    setError("");
    try {
      await request("/account-lifecycle/reactivate-with-password", {
        method: "POST",
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });
      setDeactivated(false);
      const result:any = await login(email, password);
      setToken(result.token || result.access_token || "cookie-session");
      const me:any = await currentUser();
      if (me.account_type !== "learner" || me.role !== "normal") {
        await clearToken();
        throw new Error("Your account was reactivated, but it could not be opened through individual learner sign-in.");
      }
      clearOrganisationContext();
      router.push("/dashboard/home");
    } catch (cause:any) {
      setError(cause?.message || "Your account could not be reactivated. Please try again.");
    } finally {
      setBusy(false);
      setBusyLabel("Signing in…");
    }
  }

  return <main id="main-content" tabIndex={-1} className="grid min-h-screen bg-[var(--bg)] lg:grid-cols-[1fr_.92fr]">
    <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:bg-[var(--card)] focus:px-4 focus:py-3 focus:text-[var(--text-heading)]">Skip to content</a>
    <aside className="login-hero relative hidden min-h-screen overflow-hidden border-r border-white/[.1] bg-[#11171e] lg:block">
      <Image src={IMAGES.login} alt="A quiet study space ready for focused learning" fill sizes="(max-width: 1024px) 100vw, 50vw" priority className="object-cover"/>
      <div className="absolute inset-0 bg-[#090b0e]/65"/>
      <div className="absolute inset-x-0 bottom-0 p-12 xl:p-16"><p className="mt-5 max-w-md text-sm leading-7 text-slate-300">Pick up where you left off. Keep practising, building and collecting evidence of your progress.</p><div className="mt-8 flex items-center gap-3 text-xs text-slate-400"><span className="grid size-9 place-items-center border border-white/20"><LockKeyhole size={15}/></span><span>Secure access to your learning workspace</span></div></div>
    </aside>
    <section className="flex min-h-screen items-center px-5 py-12 sm:px-8 lg:px-12 xl:px-20">
      <div className="mx-auto w-full max-w-md">
        <a href="/" className="inline-flex items-center gap-2 text-xs text-slate-500 transition-colors hover:text-slate-200"><ArrowLeft size={14}/> Back to Learnora</a>
        <div className="mt-8"><Logo/></div>
        
        <h1 className="mt-4 font-display text-5xl leading-tight tracking-[-.04em] sm:text-6xl">Sign in</h1>
        {GOOGLE_SIGN_IN_ENABLED && <>
          <div className="mt-6"><GoogleSignIn/></div>
          <div className="my-6 flex items-center gap-3 text-[10px] uppercase tracking-[.14em] text-slate-600"><span className="h-px flex-1 bg-white/10"/><span>or sign in with email</span><span className="h-px flex-1 bg-white/10"/></div>
        </>}
        <form onSubmit={submit} className="mt-8 grid gap-5">
          <label htmlFor="login-email" className="grid gap-2 text-xs font-medium text-slate-300">Email address<input id="login-email" value={email} onChange={e=>setEmail(e.target.value)} type="email" required autoComplete="email" aria-invalid={Boolean(error)} aria-describedby={error ? "login-form-error" : undefined} className="field" placeholder="you@example.com"/></label>
          <label htmlFor="login-password" className="grid gap-2 text-xs font-medium text-slate-300">Password<span className="relative block"><input id="login-password" value={password} onChange={e=>setPassword(e.target.value)} type={showPassword?"text":"password"} required autoComplete="current-password" aria-invalid={Boolean(error)} aria-describedby={error ? "login-form-error" : undefined} className="field pr-12" placeholder="Enter your password"/><button type="button" aria-label={showPassword?"Hide password":"Show password"} aria-pressed={showPassword} onClick={()=>setShowPassword(v=>!v)} className="absolute inset-y-0 right-0 grid w-12 place-items-center text-slate-500 hover:text-slate-200">{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></span></label>
          <button disabled={busy} className="mt-1 inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-wait disabled:opacity-60">{busy?busyLabel:"Sign in"}{!busy&&<ArrowRight size={16}/>}</button>
        </form>
        {deactivated && <section role="status" className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--bg-soft)] p-4">
          <h2 className="text-sm font-semibold text-[var(--text-heading)]">Your account is temporarily deactivated</h2>
          <p className="mt-2 text-xs leading-6 text-[var(--text-muted)]">You can restore your account and learning history within 30 days. Select Reactivate account to continue. After the recovery period, the account will be permanently deleted and retained in Learnora's account archive.</p>
          <button type="button" onClick={() => void reactivateAccount()} disabled={busy || !email.trim() || !password} className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:cursor-not-allowed disabled:opacity-50">{busy ? busyLabel : "Reactivate account"}</button>
        </section>}
        <div className="mt-6 text-xs text-slate-500"><a className="gold hover:underline" href="/forgot-password">Forgot password?</a></div>
        <div className="mt-8 border-t border-white/[.1] pt-6 text-sm text-slate-500">New to Learnora? <a className="ml-1 font-semibold gold hover:underline" href="/register">Create an account</a></div>
        <div className="mt-4 text-xs text-slate-500">Joining through an organisation cohort? <a className="ml-1 font-semibold gold hover:underline" href="/cohort-login">Cohort learner sign in</a></div>
      </div>
    </section>
    {error&&<Toast title="Sign in failed" message={error} type="error" onClose={()=>setError("")}/>}
  </main>;
}
