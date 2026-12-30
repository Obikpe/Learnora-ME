import PublicNav from "./PublicNav";
import PublicFooter from "./PublicFooter";

export default function LegalPage({title,updated,children}:{title:string;updated:string;children:React.ReactNode}) {
 return <><PublicNav/><main className="public-static-page min-h-screen bg-[var(--bg)] px-5 pb-20 pt-28 text-slate-300 lg:px-8"><article className="mx-auto max-w-4xl"><h1 className="mt-4 font-display text-4xl leading-tight text-white sm:text-5xl">{title}</h1><p className="mt-4 text-sm text-slate-500">Effective date: 18 November 2026 · Last updated: 18 November 2026</p><p className="mt-2 text-xs leading-6 text-slate-600">{updated}</p><div className="mt-10 space-y-8 text-sm leading-7 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-white [&_h3]:mb-2 [&_h3]:font-semibold [&_h3]:text-slate-100 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6 [&_a]:text-[#f2d477]">{children}</div></article></main><PublicFooter/></>
}