"use client";

import * as React from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import { Check, Copy } from "lucide-react";
import { cn, isSafeHttpUrl } from "@/lib/utils";

interface MarkdownRendererProps {
  content: string;
  className?: string;
  compact?: boolean;
}

function extractNodeText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractNodeText).join("");
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractNodeText(node.props.children);
  }
  return "";
}

function CodeBlock({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const [copied, setCopied] = React.useState(false);

  const languageMatch = /language-([\w-]+)/.exec(className ?? "");
  const language = languageMatch?.[1] ?? "code";
  const rawCode = extractNodeText(children).replace(/\n$/, "");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted contexts.
    }
  };

  return (
    <div
      dir="ltr"
      className="my-4 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 text-left shadow-sm"
    >
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-3.5 py-2">
        <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-slate-400">
          {language}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy code block"
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-mono text-[11px] text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <div className="overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-slate-100">
        <pre className="m-0 bg-transparent p-0">
          <code className={cn("font-mono", className)}>{children}</code>
        </pre>
      </div>
    </div>
  );
}

const markdownComponents: Components = {
  p({ children }) {
    return (
      <p dir="auto" className="my-2.5 leading-7 first:mt-0 last:mb-0">
        {children}
      </p>
    );
  },
  h1({ children }) {
    return (
      <h1
        dir="auto"
        className="mb-3 mt-6 border-b border-border pb-2 text-2xl font-semibold tracking-tight first:mt-0"
      >
        {children}
      </h1>
    );
  },
  h2({ children }) {
    return (
      <h2
        dir="auto"
        className="mb-2.5 mt-5 text-xl font-semibold tracking-tight first:mt-0"
      >
        {children}
      </h2>
    );
  },
  h3({ children }) {
    return (
      <h3
        dir="auto"
        className="mb-2 mt-4 text-lg font-semibold tracking-tight first:mt-0"
      >
        {children}
      </h3>
    );
  },
  ul({ children }) {
    return (
      <ul dir="auto" className="my-2.5 list-disc space-y-1.5 ps-6">
        {children}
      </ul>
    );
  },
  ol({ children }) {
    return (
      <ol dir="auto" className="my-2.5 list-decimal space-y-1.5 ps-6">
        {children}
      </ol>
    );
  },
  li({ children }) {
    return (
      <li dir="auto" className="leading-7">
        {children}
      </li>
    );
  },
  blockquote({ children }) {
    return (
      <blockquote
        dir="auto"
        className="my-3 border-s-2 border-indigo-500/60 bg-indigo-500/5 py-1.5 pe-3 ps-4 text-muted-foreground"
      >
        {children}
      </blockquote>
    );
  },
  a({ href, children }) {
    const safeExternal = isSafeHttpUrl(href);
    const safeRelative = Boolean(
      href && (href.startsWith("/") || href.startsWith("#"))
    );

    if (!safeExternal && !safeRelative) {
      return <span>{children}</span>;
    }

    return (
      <a
        href={href}
        target={safeExternal ? "_blank" : undefined}
        rel={safeExternal ? "noopener noreferrer" : undefined}
        className="font-medium text-indigo-500 underline decoration-indigo-500/40 underline-offset-4 transition-colors hover:text-indigo-400 dark:text-indigo-400"
      >
        {children}
      </a>
    );
  },
  table({ children }) {
    return (
      <div className="my-4 overflow-x-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-sm">{children}</table>
      </div>
    );
  },
  thead({ children }) {
    return <thead className="bg-muted/70 text-foreground">{children}</thead>;
  },
  th({ children }) {
    return (
      <th
        dir="auto"
        className="border-b border-border px-3.5 py-2 text-start font-semibold"
      >
        {children}
      </th>
    );
  },
  td({ children }) {
    return (
      <td dir="auto" className="border-b border-border/60 px-3.5 py-2 align-top">
        {children}
      </td>
    );
  },
  pre({ children }) {
    if (
      React.isValidElement<{ className?: string; children?: React.ReactNode }>(
        children
      )
    ) {
      return (
        <CodeBlock className={children.props.className}>
          {children.props.children}
        </CodeBlock>
      );
    }
    return <CodeBlock>{children}</CodeBlock>;
  },
  code({ className, children, ...props }) {
    const isBlock = Boolean(className?.includes("language-"));
    if (isBlock) {
      return (
        <code dir="ltr" className={className} {...props}>
          {children}
        </code>
      );
    }
    return (
      <code
        dir="ltr"
        className="inline-block rounded-md border border-border/70 bg-muted/80 px-1.5 py-0.5 font-mono text-[0.85em] text-indigo-600 dark:text-emerald-300"
        {...props}
      >
        {children}
      </code>
    );
  },
  hr() {
    return <hr className="my-5 border-border" />;
  },
};

export function MarkdownRenderer({
  content,
  className,
  compact = false,
}: MarkdownRendererProps) {
  return (
    <div
      dir="auto"
      className={cn(
        "prose max-w-none break-words text-foreground dark:prose-invert",
        compact ? "prose-sm text-sm" : "prose-slate text-[15px]",
        className
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={markdownComponents}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
