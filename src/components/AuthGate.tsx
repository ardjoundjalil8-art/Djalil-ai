import { useState } from 'react';
import { ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext.tsx';
import { t } from '../lib/i18n.ts';
import { DjalilEmblem } from './Shell.tsx';
import type { Language } from '../types/index.ts';

export function AuthGate() {
  const { lang, setLang, handleSignIn } = usePlatform();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      await handleSignIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const ArrowIcon = lang === 'ar' ? ArrowLeft : ArrowRight;

  return (
    <div className="relative z-10 min-h-dvh flex flex-col justify-between p-6 lg:p-12 max-w-[1200px] mx-auto">
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <DjalilEmblem size={32} />
          <span className="font-display text-xl font-bold tracking-tight text-white">
            {t(lang, 'brandName')}
          </span>
        </div>
        <div className="flex items-center gap-1 p-1 bg-[#0D111A] border border-white/[0.08] rounded-lg">
          {(['ar', 'fr', 'en'] as Language[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => void setLang(code)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                lang === code ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {code === 'ar' ? 'العربية' : code === 'fr' ? 'Français' : 'English'}
            </button>
          ))}
        </div>
      </header>

      <main className="my-auto py-12 grid lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-6">
          <p className="text-xs font-medium text-blue-400 tracking-wide">
            {t(lang, 'brandTagline')}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold text-white leading-tight [text-wrap:balance]">
            {t(lang, 'signInTitle')}
          </h1>
          <p className="text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
            {t(lang, 'signInSubtitle')}
          </p>

          {error && (
            <div className="p-3.5 bg-red-950/60 border border-red-500/40 rounded-lg text-sm text-red-200">
              {error}
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => void onLogin()}
              disabled={loading}
              className="inline-flex items-center gap-3 px-6 py-3.5 bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 disabled:opacity-60 text-white text-sm font-semibold rounded-xl shadow-[0_0_28px_-4px_rgba(37,99,235,0.6)] transition-all"
            >
              <span>{loading ? t(lang, 'signingIn') : t(lang, 'signInBtn')}</span>
              <ArrowIcon className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <ShieldCheck className="w-4 h-4 text-red-400" />
              <span>{t(lang, 'apiKeyNotice')}</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#0C1019]/90 border border-white/[0.08] rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
            <span className="text-sm font-semibold text-white">{t(lang, 'brandName')}</span>
            <span className="text-xs text-slate-400 font-mono-tabular">10 Modules</span>
          </div>
          <div className="divide-y divide-white/[0.06] text-sm">
            {[
              t(lang, 'nav_chat'),
              t(lang, 'nav_bots'),
              t(lang, 'nav_projects'),
              t(lang, 'nav_memory'),
              t(lang, 'nav_devcenter'),
              t(lang, 'nav_servers'),
            ].map((item, idx) => (
              <div key={item} className="py-2.5 flex items-center justify-between text-slate-300">
                <span>{item}</span>
                <span className="font-mono-tabular text-xs text-blue-400">0{idx + 1}</span>
              </div>
            ))}
          </div>
        </div>
      </main>

      <footer className="text-xs text-slate-500 flex items-center justify-between border-t border-white/[0.06] pt-4">
        <span>DJALIL AI Platform</span>
        <span>Arabic · Français · English</span>
      </footer>
    </div>
  );
}
