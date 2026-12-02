import React from 'react';
import { ExternalLink } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="no-print bg-white border-t border-slate-200 mt-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <h3 className="font-display text-base font-bold text-[#102C54]">
              আনসার ও ভিডিপি – উপজেলা প্রশিক্ষক প্রস্তুতি
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed">
              এটি একটি স্বাধীন শিক্ষামূলক মডেল টেস্ট প্ল্যাটফর্ম। এটি বাংলাদেশ আনসার ও ভিডিপির সরকারি ওয়েবসাইট নয়।
            </p>
            <p className="text-xs text-slate-500 leading-relaxed">
              এখানে প্রদত্ত প্রশ্নবণ্টন ও অনুশীলনী প্রশ্নসমূহ কেবল পরীক্ষার্থীদের প্রস্তুতির সহায়তার জন্য; প্রকৃত নিয়োগ পরীক্ষায় এসব প্রশ্ন হুবহু আসার কোনো নিশ্চয়তা নেই।
            </p>
          </div>

          <div className="space-y-2 text-sm">
            <div className="font-semibold text-slate-800">তথ্যসূত্র ও সহায়তা</div>
            <a
              href="https://ansarvdp.gov.bd/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[#102C54] hover:text-[#16834A] hover:underline underline-offset-4 transition-colors"
            >
              <span>বাংলাদেশ আনসার ও ভিডিপি প্রাতিষ্ঠানিক ওয়েবসাইট</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <p className="text-xs text-slate-500">
              সর্বজনীন অনুশীলন প্ল্যাটফর্ম · কোনো নিবন্ধন বা লগইন প্রয়োজন নেই
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
};
