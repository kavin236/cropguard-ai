import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Bug,
  Camera,
  CheckCircle2,
  ChevronDown,
  CloudSun,
  Cpu,
  Database,
  Globe2,
  Leaf,
  ShieldAlert,
  Sparkles,
  Sprout,
  WifiOff,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { apiRequest } from '../services/api';

interface PublicStats {
  real_database_counts: {
    registered_accounts: number;
    registered_fields: number;
    crop_scans_completed: number;
    pest_scans_completed: number;
    supported_crops: number;
    disease_profiles: number;
    supported_languages: number;
  };
  sample_pilot_targets: {
    is_illustrative: boolean;
    crop_loss_savings_target_pct: number;
    income_growth_target_pct: number;
    pesticide_reduction_target_pct: number;
  };
}

export const HomePage: React.FC = () => {
  const { t, formatNumber } = useI18n();
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    apiRequest<PublicStats>('/public/stats')
      .then(setStats)
      .catch(() => {});
  }, []);

  const real = stats?.real_database_counts;
  const targets = stats?.sample_pilot_targets;

  const features = [
    { icon: Camera, title: t('feat_diag_t'), desc: t('feat_diag_d'), to: '/diagnosis' },
    { icon: Bug, title: t('feat_pest_t'), desc: t('feat_pest_d'), to: '/pest-detection' },
    { icon: CloudSun, title: t('feat_field_t'), desc: t('feat_field_d'), to: '/field-monitoring' },
    { icon: ShieldAlert, title: t('feat_risk_t'), desc: t('feat_risk_d'), to: '/risk-assessment' },
    { icon: Globe2, title: t('feat_lang_t'), desc: t('feat_lang_d'), to: '/knowledge' },
    { icon: WifiOff, title: t('feat_offline_t'), desc: t('feat_offline_d'), to: '/dashboard' },
  ];

  const faqs = [
    { q: t('faq_1_q'), a: t('faq_1_a') },
    { q: t('faq_2_q'), a: t('faq_2_a') },
    { q: t('faq_3_q'), a: t('faq_3_a') },
    { q: t('faq_4_q'), a: t('faq_4_a') },
  ];

  return (
    <div className="space-y-20 pb-12">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-emerald-950 text-white">
        <img
          src="/images/hero-farm.jpg"
          alt="Indian paddy and vegetable fields"
          className="absolute inset-0 w-full h-full object-cover opacity-40"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-emerald-950/95 via-emerald-950/80 to-emerald-900/45" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6 animate-fade-up">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-400/15 border border-emerald-300/30 text-emerald-200 text-xs font-semibold tracking-wide">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t('hero_badge')}</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-tight tracking-tight text-white">
              {t('hero_title')}
            </h1>

            <p className="text-base sm:text-lg text-emerald-100/90 max-w-2xl leading-relaxed">
              {t('hero_subtitle')}
            </p>

            <div className="flex flex-wrap gap-3.5 pt-2">
              <Link
                to="/diagnosis"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-emerald-950 font-bold shadow-lg shadow-emerald-950/40 transition-all"
              >
                <Camera className="w-5 h-5" />
                <span>{t('hero_cta_start')}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/features"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white font-semibold backdrop-blur-md transition-all"
              >
                <span>{t('hero_cta_features')}</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 hidden lg:block">
            <div className="rounded-2xl overflow-hidden border border-white/15 bg-white/10 backdrop-blur-md shadow-2xl">
              <img
                src="/images/smart-sensor.jpg"
                alt="Farmer inspecting crops"
                className="w-full h-64 object-cover"
              />
              <div className="p-5 space-y-2">
                <div className="flex items-center justify-between text-xs text-emerald-200 font-semibold uppercase tracking-wider">
                  <span>{t('brand_name')}</span>
                  <span>5 Languages • OpenCV + Keras</span>
                </div>
                <p className="text-sm text-emerald-50/90">{t('mission_tagline')}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Database Stats vs Illustrative Targets */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Real DB Counts */}
          <div className="glass-panel rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-bold text-sm uppercase tracking-wider">
              <Database className="w-4 h-4" />
              <span>{t('stats_real_title')}</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('stats_real_subtitle')}</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/40">
                <div className="text-2xl font-extrabold text-emerald-800 dark:text-emerald-200">
                  {real ? formatNumber(real.registered_accounts) : '—'}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{t('stat_accounts')}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/40">
                <div className="text-2xl font-extrabold text-emerald-800 dark:text-emerald-200">
                  {real ? formatNumber(real.registered_fields) : '—'}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{t('stat_fields')}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/40">
                <div className="text-2xl font-extrabold text-emerald-800 dark:text-emerald-200">
                  {real ? formatNumber(real.crop_scans_completed) : '—'}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{t('stat_scans')}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/40">
                <div className="text-2xl font-extrabold text-emerald-800 dark:text-emerald-200">
                  {real ? formatNumber(real.supported_languages) : '5'}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{t('stat_languages')}</div>
              </div>
            </div>
          </div>

          {/* Clearly Labelled Pilot Targets */}
          <div className="rounded-2xl p-6 space-y-4 bg-amber-50/70 dark:bg-amber-950/20 border border-amber-300/70 dark:border-amber-700/40">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold text-sm uppercase tracking-wider">
              <Activity className="w-4 h-4" />
              <span>{t('stats_targets_title')}</span>
            </div>
            <p className="text-xs text-amber-900/80 dark:text-amber-200/80">{t('stats_targets_subtitle')}</p>
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-white/80 dark:bg-emerald-950/50 border border-amber-200 dark:border-amber-800/40">
                <div className="text-2xl font-extrabold text-amber-700 dark:text-amber-300">
                  +{targets?.crop_loss_savings_target_pct ?? 30}%
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{t('target_loss')}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-white/80 dark:bg-emerald-950/50 border border-amber-200 dark:border-amber-800/40">
                <div className="text-2xl font-extrabold text-amber-700 dark:text-amber-300">
                  +{targets?.income_growth_target_pct ?? 25}%
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{t('target_income')}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-white/80 dark:bg-emerald-950/50 border border-amber-200 dark:border-amber-800/40">
                <div className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">
                  -{targets?.pesticide_reduction_target_pct ?? 45}%
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{t('target_pesticide')}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <h2 className="text-3xl font-bold text-slate-900 dark:text-white">{t('how_title')}</h2>
          <p className="text-slate-600 dark:text-slate-300">{t('how_subtitle')}</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { icon: Camera, title: t('how_step_1_t'), desc: t('how_step_1_d') },
            { icon: Cpu, title: t('how_step_2_t'), desc: t('how_step_2_d') },
            { icon: CloudSun, title: t('how_step_3_t'), desc: t('how_step_3_d') },
            { icon: Leaf, title: t('how_step_4_t'), desc: t('how_step_4_d') },
          ].map((step, i) => (
            <div key={i} className="glass-panel rounded-2xl p-6 space-y-3 hover:-translate-y-1 transition-transform">
              <div className="w-11 h-11 rounded-xl bg-emerald-600/10 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                <step.icon className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-lg text-slate-900 dark:text-white">{step.title}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <h2 className="text-3xl font-bold text-slate-900 dark:text-white">{t('features_title')}</h2>
            <p className="text-slate-600 dark:text-slate-300">{t('features_subtitle')}</p>
          </div>
          <Link to="/features" className="text-sm font-semibold text-emerald-700 dark:text-emerald-300 hover:underline inline-flex items-center gap-1">
            <span>{t('hero_cta_features')}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((f, idx) => (
            <Link
              key={idx}
              to={f.to}
              className="glass-panel rounded-2xl p-6 space-y-3 hover:border-emerald-500/50 transition-all group"
            >
              <div className="w-10 h-10 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                <f.icon className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-lg text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-300">
                {f.title}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">{f.desc}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Agricultural Impact Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl overflow-hidden agri-gradient text-white grid lg:grid-cols-12 items-center shadow-xl">
          <div className="lg:col-span-7 p-8 sm:p-12 space-y-5">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider bg-white/15 px-3 py-1 rounded-full">
              <Sprout className="w-4 h-4" />
              <span>Team Neural Nexus • Responsible AgriTech</span>
            </div>
            <h2 className="text-3xl font-bold">{t('impact_section_title')}</h2>
            <p className="text-emerald-100 text-sm sm:text-base max-w-xl">{t('impact_section_desc')}</p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/dashboard?tab=reports"
                className="px-5 py-2.5 rounded-xl bg-white text-emerald-900 font-bold text-sm hover:bg-emerald-50"
              >
                {t('dash_reports')}
              </Link>
              <Link
                to="/knowledge"
                className="px-5 py-2.5 rounded-xl border border-white/30 text-white font-semibold text-sm hover:bg-white/10"
              >
                {t('nav_knowledge')}
              </Link>
            </div>
          </div>
          <div className="lg:col-span-5 h-full min-h-[260px]">
            <img
              src="/images/farmer-field.jpg"
              alt="Indian paddy field crop protection"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Demonstration Testimonials */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{t('testimonials_title')}</h2>
          <p className="text-xs text-amber-700 dark:text-amber-300 font-medium">{t('testimonials_note')}</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            { q: t('demo_t1_quote'), a: t('demo_t1_author') },
            { q: t('demo_t2_quote'), a: t('demo_t2_author') },
            { q: t('demo_t3_quote'), a: t('demo_t3_author') },
          ].map((item, idx) => (
            <div key={idx} className="glass-panel rounded-2xl p-6 space-y-4">
              <p className="text-sm text-slate-700 dark:text-slate-200 italic">{item.q}</p>
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{item.a}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <h2 className="text-2xl sm:text-3xl font-bold text-center text-slate-900 dark:text-white">
          {t('faq_title')}
        </h2>
        <div className="space-y-3">
          {faqs.map((item, idx) => {
            const open = openFaq === idx;
            return (
              <div key={idx} className="glass-panel rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(open ? null : idx)}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 font-semibold text-slate-900 dark:text-white"
                >
                  <span>{item.q}</span>
                  <ChevronDown className={`w-5 h-5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && (
                  <div className="px-5 pb-4 text-sm text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-emerald-900/40 pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
