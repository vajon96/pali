import React, { useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import { copyToClipboard } from '../utils/bengali';

interface ShareActionsProps {
  url: string;
  shareText: string;
  copyLabel?: string;
}

export const ShareActions: React.FC<ShareActionsProps> = ({
  url,
  shareText,
  copyLabel = 'লিংক কপি করুন',
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyToClipboard(url);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'আনসার ও ভিডিপি – উপজেলা প্রশিক্ষক প্রস্তুতি',
          text: shareText,
          url,
        });
      } catch {
        // User cancelled share sheet
      }
    }
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${url}`)}`;
  const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#102C54] text-white text-sm font-medium hover:bg-[#0B2040] transition-colors cursor-pointer whitespace-nowrap"
      >
        {copied ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
        <span>{copied ? 'লিংক কপি হয়েছে' : copyLabel}</span>
      </button>

      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#16834A] text-white text-sm font-medium hover:bg-[#126B3C] transition-colors whitespace-nowrap"
      >
        <span>WhatsApp</span>
      </a>

      <a
        href={facebookUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
      >
        <span>Facebook</span>
      </a>

      {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
        <button
          type="button"
          onClick={handleNativeShare}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Share2 className="w-4 h-4" />
          <span>শেয়ার করুন</span>
        </button>
      )}
    </div>
  );
};
