import React, { useEffect, useState } from 'react';
import { BookOpen, Bug, Leaf, Search } from 'lucide-react';
import { useI18n } from '../i18n';
import { apiRequest } from '../services/api';

interface CatalogData {
  diseases: Array<{
    disease_key: string;
    crop_key: string;
    category: string;
    name: string;
    description: string;
    symptoms: string[];
    next_steps: string[];
    prevention: string[];
    source_reference: string;
  }>;
  pests: Array<{
    pest_key: string;
    name: string;
    affected_crops: string[];
    symptoms: string[];
    damage_summary: string;
    prevention: string[];
    ipm_steps: string[];
    source_reference: string;
  }>;
}

interface Article {
  id: number;
  slug: string;
  category: string;
  title: string;
  summary: string;
  content: string;
  source_citation: string;
}

export const KnowledgeCentrePage: React.FC = () => {
  const { language, t } = useI18n();
  const [tab, setTab] = useState<'articles' | 'diseases' | 'pests'>('articles');
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [catalog, setCatalog] = useState<CatalogData>({ diseases: [], pests: [] });
  const [articles, setArticles] = useState<Article[]>([]);

  useEffect(() => {
    apiRequest<CatalogData>(`/knowledge/catalog?language=${language}`)
      .then(setCatalog)
      .catch(() => {});
    apiRequest<Article[]>(`/knowledge/articles?language=${language}`)
      .then(setArticles)
      .catch(() => {});
  }, [language]);

  const q = search.trim().toLowerCase();
  const filteredArticles = articles.filter(
    (a) =>
      (!category || a.category === category) &&
      (!q || a.title.toLowerCase().includes(q) || a.summary.toLowerCase().includes(q) || a.content.toLowerCase().includes(q))
  );

  const filteredDiseases = catalog.diseases.filter(
    (d) =>
      !q || d.name.toLowerCase().includes(q) || d.description.toLowerCase().includes(q) || d.crop_key.toLowerCase().includes(q)
  );

  const filteredPests = catalog.pests.filter(
    (p) =>
      !q || p.name.toLowerCase().includes(q) || p.damage_summary.toLowerCase().includes(q)
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-1.5">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <BookOpen className="w-7 h-7 text-emerald-600" />
          <span>{t('nav_knowledge')}</span>
        </h1>
        <p className="text-slate-600 dark:text-slate-300">
          Verified multilingual crop care guides, disease encyclopedia, IPM pest library, and FAQs.
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'articles', label: 'Guides, Soil & FAQs', icon: BookOpen },
            { id: 'diseases', label: 'Crop Disease Library', icon: Leaf },
            { id: 'pests', label: 'Pest & IPM Library', icon: Bug },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as 'articles' | 'diseases' | 'pests')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold ${
                tab === item.id
                  ? 'bg-emerald-600 text-white'
                  : 'glass-panel text-slate-700 dark:text-slate-200'
              }`}
            >
              <item.icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('search_placeholder')}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm"
          />
        </div>
      </div>

      {tab === 'articles' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {['', 'best_practices', 'soil_health', 'prevention', 'seasonal', 'faq'].map((cat) => (
              <button
                key={cat || 'all'}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                  category === cat
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'border-slate-300 dark:border-emerald-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {cat ? cat.replace('_', ' ').toUpperCase() : t('all')}
              </button>
            ))}
          </div>
          <div className="grid md:grid-cols-2 gap-5">
            {filteredArticles.map((a) => (
              <article key={a.id} className="glass-panel rounded-2xl p-6 space-y-3">
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                  {a.category.replace('_', ' ')}
                </span>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">{a.title}</h2>
                <p className="text-sm font-medium text-emerald-800 dark:text-emerald-300">{a.summary}</p>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{a.content}</p>
                <div className="text-xs text-slate-500 pt-2 border-t border-slate-200/70 dark:border-emerald-800/40">
                  Source: {a.source_citation}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {tab === 'diseases' && (
        <div className="grid md:grid-cols-2 gap-5">
          {filteredDiseases.map((d) => (
            <div key={d.disease_key} className="glass-panel rounded-2xl p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">
                  {d.crop_key}
                </span>
                <span className="text-xs font-semibold text-slate-500">{d.category}</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">{d.name}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">{d.description}</p>
              <div className="text-xs space-y-1">
                <strong>Symptoms:</strong>
                <ul className="list-disc pl-5 space-y-0.5">
                  {d.symptoms.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
              <div className="text-xs space-y-1">
                <strong>Prevention:</strong>
                <ul className="list-disc pl-5 space-y-0.5">
                  {d.prevention.map((p, i) => <li key={i}>{p}</li>)}
                </ul>
              </div>
              <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-200/70 dark:border-emerald-800/40">
                Reference: {d.source_reference}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'pests' && (
        <div className="grid md:grid-cols-2 gap-5">
          {filteredPests.map((p) => (
            <div key={p.pest_key} className="glass-panel rounded-2xl p-6 space-y-3">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">{p.name}</h2>
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                {t('affected_crops_label')}: {p.affected_crops.join(', ')}
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300">{p.damage_summary}</p>
              <div className="text-xs space-y-1">
                <strong>{t('ipm_label')}:</strong>
                <ul className="list-decimal pl-5 space-y-0.5">
                  {p.ipm_steps.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
              <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-200/70 dark:border-emerald-800/40">
                Reference: {p.source_reference}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
