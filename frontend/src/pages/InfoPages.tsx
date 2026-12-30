import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Mail, ShieldCheck, Sparkles, Sprout } from 'lucide-react';
import { useI18n } from '../i18n';
import { apiRequest } from '../services/api';

export const AboutPage: React.FC = () => {
  const { t } = useI18n();
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="space-y-2">
        <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
          {t('team_credit')}
        </span>
        <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">{t('nav_about')} — {t('brand_name')}</h1>
        <p className="text-slate-600 dark:text-slate-300 text-lg">{t('mission_tagline')}</p>
      </div>

      <div className="glass-panel rounded-2xl p-8 space-y-4">
        <h2 className="text-xl font-bold">Smart India Hackathon Problem Statement 26131</h2>
        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <strong>Problem Statement:</strong> Early detection and management of crop diseases and pest infestations under the theme <em>Agriculture, Food Tech & Rural Development</em>.
        </p>
        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          Developed by <strong>Team Neural Nexus</strong>, CropGuard AI expands our college innovation into a full-stack, multilingual AgriTech platform engineered for real Indian farming conditions—supporting English, Tamil, Malayalam, Telugu, and Hindi across every workflow and downloadable PDF report.
        </p>
        <div className="grid sm:grid-cols-3 gap-4 pt-3">
          {[
            'Responsible AI: Quality checks & low-confidence expert escalation.',
            'Honest Telemetry: Demo Mode & Estimated Risk explicitly separated from confirmed outcomes.',
            'IPM Stewardship: Cultural and biological guidance before chemical recommendations.',
          ].map((pt, i) => (
            <div key={i} className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/40 text-xs font-medium flex gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{pt}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const FeaturesPage: React.FC = () => {
  const { t } = useI18n();
  const list = [
    { t: t('feat_diag_t'), d: t('feat_diag_d'), to: '/diagnosis' },
    { t: t('feat_pest_t'), d: t('feat_pest_d'), to: '/pest-detection' },
    { t: t('feat_field_t'), d: t('feat_field_d'), to: '/field-monitoring' },
    { t: t('feat_risk_t'), d: t('feat_risk_d'), to: '/risk-assessment' },
    { t: t('feat_lang_t'), d: t('feat_lang_d'), to: '/knowledge' },
    { t: t('feat_offline_t'), d: t('feat_offline_d'), to: '/dashboard' },
  ];
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold">{t('features_title')}</h1>
        <p className="text-slate-600 dark:text-slate-300">{t('features_subtitle')}</p>
      </div>
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        {list.map((item, i) => (
          <Link key={i} to={item.to} className="glass-panel rounded-2xl p-6 space-y-3 hover:border-emerald-500 transition-colors">
            <Sparkles className="w-6 h-6 text-emerald-600" />
            <h2 className="font-bold text-lg">{item.t}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">{item.d}</p>
          </Link>
        ))}
      </div>
    </div>
  );
};

export const HowItWorksPage: React.FC = () => {
  const { t } = useI18n();
  const steps = [
    { t: t('how_step_1_t'), d: t('how_step_1_d') },
    { t: t('how_step_2_t'), d: t('how_step_2_d') },
    { t: t('how_step_3_t'), d: t('how_step_3_d') },
    { t: t('how_step_4_t'), d: t('how_step_4_d') },
  ];
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold">{t('how_title')}</h1>
        <p className="text-slate-600 dark:text-slate-300">{t('how_subtitle')}</p>
      </div>
      <div className="space-y-4">
        {steps.map((s, i) => (
          <div key={i} className="glass-panel rounded-2xl p-6 flex items-start gap-4">
            <div className="w-10 h-10 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center shrink-0">
              {i + 1}
            </div>
            <div>
              <h2 className="font-bold text-lg">{s.t}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{s.d}</p>
            </div>
          </div>
        ))}
      </div>
      <Link to="/diagnosis" className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 text-white font-bold">
        <Sprout className="w-5 h-5" />
        <span>{t('hero_cta_start')}</span>
      </Link>
    </div>
  );
};

export const ContactPage: React.FC = () => {
  const { language, t } = useI18n();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/contact', {
      method: 'POST',
      body: JSON.stringify({ name, email, subject, message, language }),
    });
    setSent(true);
    setName('');
    setEmail('');
    setSubject('');
    setMessage('');
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-12 space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <Mail className="w-7 h-7 text-emerald-600" />
          <span>{t('nav_contact')}</span>
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t('team_credit')}</p>
      </div>
      {sent && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 text-sm text-emerald-900 dark:text-emerald-100">
          Thank you! Your message has been stored securely for Team Neural Nexus.
        </div>
      )}
      <form onSubmit={handleSubmit} className="glass-panel rounded-2xl p-6 space-y-4">
        <input type="text" required placeholder={t('full_name_label')} value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
        <input type="email" required placeholder={t('email_label')} value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
        <input type="text" required placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
        <textarea rows={4} required placeholder="Message" value={message} onChange={(e) => setMessage(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
        <button type="submit" className="px-6 py-2.5 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700">
          {t('submit')}
        </button>
      </form>
    </div>
  );
};

export const PrivacyPolicyPage: React.FC = () => {
  const { t } = useI18n();
  return (
    <div className="max-w-4xl mx-auto px-4 py-12 space-y-5">
      <h1 className="text-3xl font-bold flex items-center gap-2">
        <ShieldCheck className="w-7 h-7 text-emerald-600" />
        <span>{t('nav_privacy')}</span>
      </h1>
      <div className="glass-panel rounded-2xl p-6 space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
        <p>CropGuard AI protects farmer ownership and agricultural privacy. Farm coordinates, field logs, uploaded leaf images, and diagnosis reports belong exclusively to the authenticated farmer account.</p>
        <p>Community posts display only short anonymized display names and broad district/state labels—never email addresses or phone numbers. Media files are served using HMAC-signed URLs.</p>
        <p>You can update or manage your farm profiles and language preferences at any time from your Farmer Dashboard.</p>
      </div>
    </div>
  );
};

export const TermsPage: React.FC = () => {
  const { t } = useI18n();
  return (
    <div className="max-w-4xl mx-auto px-4 py-12 space-y-5">
      <h1 className="text-3xl font-bold">{t('nav_terms')}</h1>
      <div className="glass-panel rounded-2xl p-6 space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
        <p>CropGuard AI is an agricultural decision-support platform created by Team Neural Nexus (Smart India Hackathon PS 26131). AI predictions, Demo Mode heuristics, and environmental risk scores do not replace physical inspection by a certified agronomist or Krishi Vigyan Kendra (KVK) specialist.</p>
        <p>Farmers must always verify local regulations and chemical application dosages with authorized agriculture officers before applying crop protection inputs.</p>
      </div>
    </div>
  );
};
