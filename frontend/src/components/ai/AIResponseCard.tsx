import React, { useState } from 'react';
import { Copy, Check, Sparkles, AlertTriangle } from 'lucide-react';
import { TokenUsage } from '../../services/ai.service';

interface AIResponseCardProps {
  title: string;
  subtitle?: string;
  model?: string;
  usage?: TokenUsage;
  disclaimer?: string;
  copyText?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}

export const AIResponseCard: React.FC<AIResponseCardProps> = ({
  title,
  subtitle,
  model,
  usage,
  disclaimer,
  copyText,
  headerRight,
  children,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!copyText) return;
    navigator.clipboard.writeText(copyText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-xs overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#101C2C] text-[#14B8A6]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#101C2C]">{title}</h3>
            {subtitle && <p className="text-[11px] text-[#64748B]">{subtitle}</p>}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {model && (
            <span className="rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0D9488]">
              {model}
            </span>
          )}
          {usage?.totalTokens !== undefined && (
            <span className="rounded-md border border-[#E2E8F0] bg-white px-2 py-0.5 font-mono text-[10px] text-[#64748B]">
              {usage.totalTokens} tokens
            </span>
          )}
          {headerRight}
          {copyText && (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] transition-colors"
              title="Copy generated output"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                  <span className="text-[#16A34A]">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#64748B]" />
                  <span>Copy</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Advisory / Verification Banner */}
      {disclaimer && (
        <div className="flex items-start gap-2.5 border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-xs text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B] mt-0.5" />
          <span>{disclaimer}</span>
        </div>
      )}

      {/* Body */}
      <div className="p-5">{children}</div>
    </div>
  );
};
