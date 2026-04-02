"use client"

import { memo } from "react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import type { Components } from "react-markdown"

// ── Custom renderers styled for the dark chat bubble palette ───────────────

const components: Components = {
  p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
  strong: ({ children }) => (
    <strong className="font-semibold text-[#e8f4f8]">{children}</strong>
  ),
  em: ({ children }) => <em className="text-[#b8d4da] italic">{children}</em>,
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-[#01aa99] underline decoration-[#01aa99]/40 underline-offset-2 hover:text-[#2ad3c2] hover:decoration-[#2ad3c2]/60"
    >
      {children}
    </a>
  ),
  ul: ({ children }) => (
    <ul className="mb-2 ml-4 list-disc space-y-0.5 marker:text-[#5a7a82] last:mb-0">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="mb-2 ml-4 list-decimal space-y-0.5 marker:text-[#5a7a82] last:mb-0">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="pl-0.5">{children}</li>,
  code: ({ className, children }) => {
    // Fenced code blocks get a className like "language-js"
    const isBlock =
      typeof className === "string" && className.startsWith("language-")
    if (isBlock) {
      return (
        <code className="block overflow-x-auto rounded-lg border border-white/8 bg-black/30 px-3 py-2 text-[12px] leading-5 text-[#c9dfe6]">
          {children}
        </code>
      )
    }
    // Inline code
    return (
      <code className="rounded-[5px] border border-white/8 bg-black/25 px-1.5 py-0.5 text-[12px] text-[#7fdbcf]">
        {children}
      </code>
    )
  },
  pre: ({ children }) => <pre className="mb-2 last:mb-0">{children}</pre>,
  blockquote: ({ children }) => (
    <blockquote className="mb-2 border-l-2 border-[#01aa99]/50 pl-3 text-[#a0bcc3] italic last:mb-0">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-3 border-white/10" />,
  h1: ({ children }) => (
    <p className="mb-1 text-[14px] font-bold text-[#e8f4f8]">{children}</p>
  ),
  h2: ({ children }) => (
    <p className="mb-1 text-[13.5px] font-bold text-[#e8f4f8]">{children}</p>
  ),
  h3: ({ children }) => (
    <p className="mb-1 text-[13px] font-semibold text-[#e8f4f8]">{children}</p>
  ),
  table: ({ children }) => (
    <div className="mb-2 overflow-x-auto last:mb-0">
      <table className="w-full border-collapse text-[12px]">{children}</table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="border-b border-white/12 text-[#a8c0c8]">
      {children}
    </thead>
  ),
  th: ({ children }) => (
    <th className="px-2 py-1 text-left font-semibold">{children}</th>
  ),
  td: ({ children }) => (
    <td className="border-t border-white/6 px-2 py-1">{children}</td>
  ),
}

// ── ChatMarkdown ──────────────────────────────────────────────────────────

type ChatMarkdownProps = {
  content: string
}

export const ChatMarkdown = memo(function ChatMarkdown({
  content,
}: ChatMarkdownProps) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {content}
    </ReactMarkdown>
  )
})
