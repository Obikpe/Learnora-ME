"use client";

import { lessonContentToHtml } from "../../lib/rich-content";

export default function MarkdownMessage({ content, removeSvg = false }: { content: string; removeSvg?: boolean }) {
  const displayContent = removeSvg
    ? content
        .replace(/```svg\\b[\\s\\S]*?(?:```|$)/gi, "")
        .replace(/<svg\\b[\\s\\S]*?(?:<\\/svg>|$)/gi, "")
        .replace(/^\\s*svg\\s*$/gim, "")
        .trim()
    : content;
  return (
    <div
      className="ai-markdown-content min-w-0 space-y-2 break-words [&_h1]:mb-2 [&_h1]:mt-3 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:mt-3 [&_h2]:text-base [&_h2]:font-bold [&_h3]:mb-1 [&_h3]:mt-2 [&_h3]:text-sm [&_h3]:font-bold [&_p]:mb-2 [&_p:last-child]:mb-0 [&_ul]:mb-2 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_ol]:mb-2 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_li]:pl-0.5 [&_strong]:font-semibold [&_em]:italic [&_a]:font-medium [&_a]:text-[var(--primary)] [&_a]:underline [&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:border-[var(--primary)] [&_blockquote]:pl-3 [&_blockquote]:italic [&_pre]:my-2 [&_pre]:max-w-full [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-[var(--bg)] [&_pre]:p-3 [&_pre]:text-xs [&_code]:rounded [&_code]:bg-[var(--bg)] [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_hr]:my-3 [&_table]:my-2 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-[var(--border)] [&_th]:bg-[var(--bg)] [&_th]:p-2 [&_th]:text-left [&_td]:border [&_td]:border-[var(--border)] [&_td]:p-2 [&_img]:my-2 [&_img]:max-w-full [&_img]:rounded-lg"
      dangerouslySetInnerHTML={{ __html: lessonContentToHtml(displayContent || (removeSvg && content.trim() ? "I couldn’t display that visual response. Ask me to explain it in text." : "")) }}
    />
  );
}
