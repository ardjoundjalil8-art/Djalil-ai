import { motion } from 'motion/react';
import { Globe, LogOut, Shield, Sparkles } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext.tsx';
import { t } from '../lib/i18n.ts';
import type { Language } from '../types/index.ts';

export function SettingsPage() {
  const { user, profile, lang, setLang, updatePreferences, handleSignOut } = usePlatform();

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6 max-w-3xl"
    >
      <div className="border-b border-white/[0.08] pb-5">
        <h2 className="font-display text-2xl font-bold text-white">{t(lang, 'settingsTitle')}</h2>
        <p className="text-sm text-slate-400">{t(lang, 'settingsSubtitle')}</p>
      </div>

      {/* Language & RTL/LTR */}
      <section className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-base font-semibold text-white">
          <Globe className="w-4 h-4 text-blue-400" />
          <span>{t(lang, 'languageLabel')}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {([
            { code: 'ar', label: 'العربية (RTL)' },
            { code: 'fr', label: 'Français (LTR)' },
            { code: 'en', label: 'English (LTR)' },
          ] as Array<{ code: Language; label: string }>).map((opt) => (
            <button
              key={opt.code}
              type="button"
              onClick={() => void setLang(opt.code)}
              className={`px-4 py-3 rounded-lg text-sm font-medium border transition-colors ${
                lang === opt.code
                  ? 'bg-blue-600/20 border-blue-500 text-white'
                  : 'bg-[#070A10] border-white/[0.08] text-slate-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* Visual Effects */}
      <section className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-base font-semibold text-white">
          <Sparkles className="w-4 h-4 text-blue-400" />
          <span>{t(lang, 'visualEffects')}</span>
        </div>
        <div className="divide-y divide-white/[0.06]">
          <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
            <span className="text-sm text-slate-200">{t(lang, 'glowLabel')}</span>
            <input
              type="checkbox"
              checked={profile?.glowEnabled ?? true}
              onChange={(e) => void updatePreferences({ glowEnabled: e.target.checked })}
              className="w-4 h-4 accent-blue-600"
            />
          </label>
          <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
            <span className="text-sm text-slate-200">{t(lang, 'particlesLabel')}</span>
            <input
              type="checkbox"
              checked={profile?.particlesEnabled ?? true}
              onChange={(e) => void updatePreferences({ particlesEnabled: e.target.checked })}
              className="w-4 h-4 accent-blue-600"
            />
          </label>
        </div>
      </section>

      {/* Central Brain Behavior */}
      <section className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-base font-semibold text-white">
          <Shield className="w-4 h-4 text-red-400" />
          <span>{t(lang, 'brainPreferences')}</span>
        </div>
        <div className="divide-y divide-white/[0.06]">
          <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
            <span className="text-sm text-slate-200">{t(lang, 'autoSaveMemLabel')}</span>
            <input
              type="checkbox"
              checked={profile?.autoSaveMemories ?? true}
              onChange={(e) => void updatePreferences({ autoSaveMemories: e.target.checked })}
              className="w-4 h-4 accent-blue-600"
            />
          </label>
          <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
            <span className="text-sm text-slate-200">{t(lang, 'requireApprovalLabel')}</span>
            <input
              type="checkbox"
              checked={profile?.requireApproval ?? true}
              onChange={(e) => void updatePreferences({ requireApproval: e.target.checked })}
              className="w-4 h-4 accent-blue-600"
            />
          </label>
        </div>
      </section>

      {/* Account */}
      <section className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-white">{t(lang, 'accountSection')}</h3>
          <p className="text-xs text-slate-400 mt-1">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-600/20 hover:bg-red-600/30 border border-red-500/30 text-red-200 text-xs font-semibold rounded-lg self-start"
        >
          <LogOut className="w-4 h-4" />
          <span>{t(lang, 'signOut')}</span>
        </button>
      </section>
    </motion.div>
  );
}
