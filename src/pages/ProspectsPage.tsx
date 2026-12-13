import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Bookmark, Check, Copy, Globe2, Instagram, LoaderCircle, Search, ShieldCheck, Sparkles, Target, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { usePlatform } from '../context/PlatformContext.tsx';

type Lead = {
  businessName: string;
  handle: string;
  profileUrl: string;
  country: string;
  category: string;
  websiteStatus: 'not_found_in_public_search' | 'unknown';
  evidence: string;
  confidence: 'high' | 'medium' | 'low';
  personalizedMessage: string;
  sourceUrls?: string[];
};
type SearchResult = { leads: Lead[]; sources: Array<{ title: string; uri: string }>; summary?: string };

const STORAGE_KEY = 'djalil-client-hunter-saved-v1';

export function ProspectsPage() {
  const { lang } = usePlatform();
  const [keyword, setKeyword] = useState('independent clothing stores, streetwear brands and fashion boutiques');
  const [country, setCountry] = useState('');
  const [maxResults, setMaxResults] = useState('6');
  const [results, setResults] = useState<SearchResult | null>(null);
  const [saved, setSaved] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setSaved(JSON.parse(raw) as Lead[]);
    } catch { /* Ignore invalid local cache. */ }
  }, []);

  const isArabic = lang === 'ar';
  const labels = isArabic ? {
    title: 'صائد العملاء المحتملين', subtitle: 'اكتشف متاجر الملابس العامة التي قد تحتاج إلى موقع إلكتروني.',
    keyword: 'نوع النشاط أو كلمات البحث', country: 'الدولة (اختياري)', worldwide: 'كل العالم',
    search: 'ابدأ البحث', searching: 'جاري البحث في المصادر العامة...', leads: 'العملاء المحتملون',
    saved: 'القائمة المحفوظة', noResults: 'لا توجد نتائج بعد. ابدأ بحثاً جديداً.',
    noWebsite: 'لم يُعثر على موقع في نتائج البحث', unknown: 'حالة الموقع غير مؤكدة',
    evidence: 'سبب الترشيح', message: 'رسالة مقترحة', copy: 'نسخ الرسالة', copied: 'تم النسخ',
    save: 'حفظ العميل', savedOne: 'محفوظ', open: 'فتح Instagram', remove: 'إزالة',
    notice: 'يعتمد البحث على صفحات عامة مفهرسة ومصادر الويب المتاحة. لا يتصفح التطبيق Reels داخل Instagram ولا يؤكد غياب الموقع بنسبة 100%. الرسائل للمراجعة والنسخ فقط؛ لا يوجد إرسال تلقائي.',
    sources: 'المصادر', confidence: 'درجة الثقة', medium: 'متوسطة', high: 'مرتفعة', low: 'منخفضة',
    count: 'عدد النتائج', summary: 'ملخص البحث', emptySaved: 'لم تحفظ أي عميل بعد.',
  } : lang === 'fr' ? {
    title: 'Client Hunter', subtitle: 'Trouvez des boutiques de vêtements publiques susceptibles d’avoir besoin d’un site web.',
    keyword: 'Secteur ou mots-clés', country: 'Pays (facultatif)', worldwide: 'Monde entier',
    search: 'Lancer la recherche', searching: 'Recherche dans les sources publiques…', leads: 'Prospects',
    saved: 'Prospects enregistrés', noResults: 'Aucun résultat. Lancez une recherche.',
    noWebsite: 'Aucun site trouvé dans les résultats', unknown: 'Site web non vérifié',
    evidence: 'Pourquoi ce prospect ?', message: 'Message personnalisé', copy: 'Copier le message', copied: 'Copié',
    save: 'Enregistrer', savedOne: 'Enregistré', open: 'Ouvrir Instagram', remove: 'Retirer',
    notice: 'Recherche basée sur des pages publiques indexées. L’application ne parcourt pas les Reels Instagram et ne peut pas confirmer à 100 % l’absence d’un site. Les messages sont à vérifier et copier manuellement.',
    sources: 'Sources', confidence: 'Confiance', medium: 'Moyenne', high: 'Élevée', low: 'Faible',
    count: 'Nombre de résultats', summary: 'Résumé', emptySaved: 'Aucun prospect enregistré.',
  } : {
    title: 'Client Hunter', subtitle: 'Find public clothing stores that may benefit from having a website.',
    keyword: 'Business type or search keywords', country: 'Country (optional)', worldwide: 'Worldwide',
    search: 'Start search', searching: 'Searching public sources…', leads: 'Potential clients',
    saved: 'Saved leads', noResults: 'No results yet. Start a search.',
    noWebsite: 'No website found in public results', unknown: 'Website status not verified',
    evidence: 'Why this lead?', message: 'Personalized message', copy: 'Copy message', copied: 'Copied',
    save: 'Save lead', savedOne: 'Saved', open: 'Open Instagram', remove: 'Remove',
    notice: 'Search uses public indexed pages and available web sources. It does not browse Instagram Reels directly and cannot prove that a business has no website. Messages are drafts for manual review and copying; no automatic sending.',
    sources: 'Sources', confidence: 'Confidence', medium: 'Medium', high: 'High', low: 'Low',
    count: 'Result count', summary: 'Search summary', emptySaved: 'No saved leads yet.',
  };

  const saveLead = (lead: Lead) => {
    const next = [lead, ...saved.filter((item) => item.profileUrl !== lead.profileUrl)];
    setSaved(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };
  const removeLead = (url: string) => {
    const next = saved.filter((item) => item.profileUrl !== url);
    setSaved(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };
  const copyMessage = async (lead: Lead) => {
    try {
      await navigator.clipboard.writeText(lead.personalizedMessage);
      setCopied(lead.profileUrl);
      window.setTimeout(() => setCopied(''), 1800);
    } catch { setError('Clipboard access was blocked. Select and copy the message manually.'); }
  };
  const runSearch = async () => {
    setLoading(true); setError(''); setResults(null);
    try {
      const response = await authFetch('/api/prospects/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword, country, maxResults: Number(maxResults), language: lang }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Search failed.');
      setResults(data as SearchResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally { setLoading(false); }
  };

  const displayed = useMemo(() => results?.leads ?? [], [results]);
  const LeadCard = ({ lead, isSaved = false }: { lead: Lead; isSaved?: boolean }) => (
    <article key={lead.profileUrl} className="rounded-2xl border border-white/[0.09] bg-[#0B101A]/95 p-4 sm:p-5 space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-500/20 to-red-500/10 border border-white/10 flex items-center justify-center shrink-0">
          <Instagram className="w-5 h-5 text-blue-300" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-white">{lead.businessName}</h3>
            <span className="text-xs text-slate-500">@{lead.handle.replace(/^@/, '')}</span>
          </div>
          <p className="text-xs text-slate-400 mt-1">{lead.category} · {lead.country}</p>
        </div>
        <span className="text-[10px] px-2 py-1 rounded-full border border-amber-400/20 bg-amber-400/10 text-amber-200 whitespace-nowrap">
          {lead.websiteStatus === 'not_found_in_public_search' ? labels.noWebsite : labels.unknown}
        </span>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="rounded-xl bg-white/[0.025] border border-white/[0.06] p-3">
          <p className="text-[11px] text-slate-500 mb-1">{labels.evidence}</p>
          <p className="text-xs leading-6 text-slate-300">{lead.evidence}</p>
        </div>
        <div className="rounded-xl bg-white/[0.025] border border-white/[0.06] p-3">
          <p className="text-[11px] text-slate-500 mb-1">{labels.confidence}</p>
          <p className="text-xs text-slate-300">{lead.confidence === 'high' ? labels.high : lead.confidence === 'medium' ? labels.medium : labels.low}</p>
        </div>
      </div>
      <div className="rounded-xl border border-blue-400/15 bg-blue-500/[0.055] p-3.5 space-y-2">
        <p className="text-[11px] font-semibold text-blue-200">{labels.message}</p>
        <p className="text-sm leading-7 text-slate-200 whitespace-pre-wrap">{lead.personalizedMessage}</p>
        <button onClick={() => void copyMessage(lead)} className="inline-flex items-center gap-2 text-xs font-semibold text-blue-300 hover:text-white">
          {copied === lead.profileUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied === lead.profileUrl ? labels.copied : labels.copy}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <a href={lead.profileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-500 px-3 py-2 text-xs font-semibold text-white">
          <Instagram className="w-3.5 h-3.5" /> {labels.open} <ArrowUpRight className="w-3 h-3" />
        </a>
        {isSaved ? (
          <button onClick={() => removeLead(lead.profileUrl)} className="inline-flex items-center gap-2 rounded-lg border border-red-500/20 px-3 py-2 text-xs text-red-300 hover:bg-red-500/10">
            <Trash2 className="w-3.5 h-3.5" /> {labels.remove}
          </button>
        ) : (
          <button onClick={() => saveLead(lead)} disabled={saved.some((item) => item.profileUrl === lead.profileUrl)} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-200 hover:bg-white/5 disabled:opacity-50">
            <Bookmark className="w-3.5 h-3.5" /> {saved.some((item) => item.profileUrl === lead.profileUrl) ? labels.savedOne : labels.save}
          </button>
        )}
      </div>
    </article>
  );

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-blue-400/15 bg-gradient-to-br from-[#101A2C] via-[#0B101A] to-[#160D15] p-5 sm:p-7">
        <div className="flex items-center gap-2 text-blue-300 text-xs font-semibold tracking-wider uppercase"><Target className="w-4 h-4" /> DJALIL AI · SALES INTELLIGENCE</div>
        <h2 className="text-2xl sm:text-3xl font-bold text-white mt-3">{labels.title}</h2>
        <p className="text-sm text-slate-400 mt-2 max-w-2xl">{labels.subtitle}</p>
        <div className="flex flex-wrap gap-2 mt-4">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/20 bg-blue-400/10 px-3 py-1.5 text-xs text-blue-200"><Globe2 className="w-3.5 h-3.5" /> {labels.worldwide}</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-300"><ShieldCheck className="w-3.5 h-3.5" /> Public sources only</span>
        </div>
      </header>

      <section className="rounded-2xl border border-white/[0.09] bg-[#0B1018] p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2 text-white font-semibold"><Search className="w-4 h-4 text-blue-300" /> {labels.search}</div>
        <label className="block space-y-2">
          <span className="text-xs text-slate-400">{labels.keyword}</span>
          <input value={keyword} onChange={(e) => setKeyword(e.target.value)} className="w-full rounded-xl border border-white/10 bg-[#070A11] px-4 py-3 text-sm text-white outline-none focus:border-blue-400/50" placeholder="streetwear, boutique, clothing store..." />
        </label>
        <div className="grid sm:grid-cols-[1fr_150px] gap-3">
          <label className="block space-y-2">
            <span className="text-xs text-slate-400">{labels.country}</span>
            <input value={country} onChange={(e) => setCountry(e.target.value)} className="w-full rounded-xl border border-white/10 bg-[#070A11] px-4 py-3 text-sm text-white outline-none focus:border-blue-400/50" placeholder={labels.worldwide} />
          </label>
          <label className="block space-y-2">
            <span className="text-xs text-slate-400">{labels.count}</span>
            <select value={maxResults} onChange={(e) => setMaxResults(e.target.value)} className="w-full rounded-xl border border-white/10 bg-[#070A11] px-4 py-3 text-sm text-white outline-none">
              <option value="4">4</option><option value="6">6</option><option value="8">8</option>
            </select>
          </label>
        </div>
        <button onClick={() => void runSearch()} disabled={loading || !keyword.trim()} className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-5 py-3 text-sm font-bold text-white">
          {loading ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {loading ? labels.searching : labels.search}
        </button>
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        <p className="text-[11px] leading-5 text-slate-500">{labels.notice}</p>
      </section>

      {results && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div><h3 className="text-lg font-bold text-white">{labels.leads}</h3><p className="text-xs text-slate-500 mt-1">{results.leads.length} prospects</p></div>
            <span className="text-xs text-slate-400">{results.sources.length} {labels.sources}</span>
          </div>
          {results.summary && <p className="text-sm text-slate-400 rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">{results.summary}</p>}
          {displayed.length ? <div className="grid xl:grid-cols-2 gap-4">{displayed.map((lead) => <LeadCard key={lead.profileUrl} lead={lead} />)}</div> : <p className="text-sm text-slate-500 rounded-xl border border-white/10 p-5">{labels.noResults}</p>}
          {results.sources.length > 0 && <div className="flex flex-wrap gap-2">{results.sources.map((source) => <a key={source.uri} href={source.uri} target="_blank" rel="noreferrer" className="text-[11px] text-blue-300 hover:text-white underline underline-offset-2">{source.title || source.uri}</a>)}</div>}
        </section>
      )}

      <section className="space-y-4">
        <div className="flex items-center justify-between"><h3 className="text-lg font-bold text-white">{labels.saved}</h3><span className="text-xs text-slate-500">{saved.length}</span></div>
        {saved.length ? <div className="grid xl:grid-cols-2 gap-4">{saved.map((lead) => <LeadCard key={lead.profileUrl} lead={lead} isSaved />)}</div> : <p className="rounded-xl border border-dashed border-white/10 p-5 text-sm text-slate-500">{labels.emptySaved}</p>}
      </section>
    </div>
  );
}
