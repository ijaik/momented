"use client";
import { Check, Copy } from "lucide-react";
import { useCopyToClipboard } from "@/lib/hooks/useCopyToClipboard";

interface CopyButtonProps {
  text: string;
  label: string;
  className?: string;
}
export default function CopyButton({
  text,
  label,
  className = "",
}: CopyButtonProps) {
  const { copied, copy } = useCopyToClipboard();
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <span
        className="text-[11px] font-mono text-ink transition-opacity duration-150"
        role="status"
        aria-live="polite"
      >
        {copied ? "Copied" : ""}
      </span>
      <button
        type="button"
        onClick={() => {
          void copy(text);
        }}
        aria-label={`Copy ${label}`}
        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-sm text-muted transition-colors hover:bg-soft hover:text-ink focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ink"
      >
        {copied ? (
          <Check size={13} className="text-ink" aria-hidden="true" />
        ) : (
          <Copy size={13} aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
