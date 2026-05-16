import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export function MarkdownView({ content }: { content: string }) {
  return (
    <div className="prose prose-sm max-w-none prose-headings:scroll-mt-20 prose-headings:font-semibold prose-h1:text-xl prose-h2:text-base prose-h2:uppercase prose-h2:tracking-wider prose-h2:text-[var(--foreground-muted)] prose-h3:text-sm prose-h3:font-semibold prose-p:leading-relaxed prose-blockquote:border-l-[var(--accent)] prose-blockquote:text-[var(--foreground-muted)] prose-strong:font-semibold prose-strong:text-[var(--foreground)] prose-li:marker:text-[var(--accent)] prose-hr:border-[var(--border)]">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
    </div>
  );
}
