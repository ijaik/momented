import CopyButton from "@/components/ui/CopyButton";

interface CodeBlockProps {
  code: string;
  language?: string;
  label?: string;
  className?: string;
}
export default function CodeBlock({
  code,
  language = "bash",
  label = "code snippet",
  className = "",
}: CodeBlockProps) {
  return (
    <div
      className={`group relative overflow-hidden rounded-lg border border-line/70 bg-surface/50 font-mono text-xs sm:text-sm ${className}`}
    >
      <div className="flex items-center justify-between border-b border-line/60 bg-paper/40 px-3.5 py-2 text-[11px] font-mono uppercase tracking-wider text-muted">
        <span>{language}</span>
        <CopyButton text={code} label={label} />
      </div>
      <pre className="overflow-x-auto p-4 text-[13px] leading-relaxed text-ink/90">
        <code>{code}</code>
      </pre>
    </div>
  );
}
