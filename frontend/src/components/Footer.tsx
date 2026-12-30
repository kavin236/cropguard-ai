import React from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';

export const Footer: React.FC = () => {
  const { t } = useI18n();

  return (
    <footer className="bg-emerald-950 text-emerald-100 border-t border-emerald-800/40 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
        <div className="md:col-span-2 space-y-3">
          <div className="flex items-center gap-2.5">
            <img src="/logo.svg" alt="CropGuard AI" className="w-8 h-8" />
            <span className="font-bold text-lg text-white">{t('brand_name')}</span>
          </div>
          <p className="text-sm text-emerald-200/80 max-w-md">{t('mission_tagline')}</p>
          <p className="text-xs text-emerald-300/70">
            {t('team_credit')} • Agriculture, Food Tech & Rural Development
          </p>
        </div>

        <div>
          <h4 className="font-semibold text-white mb-3 text-sm uppercase tracking-wider">Platform</h4>
          <ul className="space-y-2 text-sm text-emerald-200/80">
            <li><Link to="/about" className="hover:text-white">{t('nav_about')}</Link></li>
            <li><Link to="/features" className="hover:text-white">{t('nav_features')}</Link></li>
            <li><Link to="/how-it-works" className="hover:text-white">{t('nav_how_it_works')}</Link></li>
            <li><Link to="/diagnosis" className="hover:text-white">{t('nav_diagnosis')}</Link></li>
            <li><Link to="/knowledge" className="hover:text-white">{t('nav_knowledge')}</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="font-semibold text-white mb-3 text-sm uppercase tracking-wider">Governance & Support</h4>
          <ul className="space-y-2 text-sm text-emerald-200/80">
            <li><Link to="/contact" className="hover:text-white">{t('nav_contact')}</Link></li>
            <li><Link to="/privacy" className="hover:text-white">{t('nav_privacy')}</Link></li>
            <li><Link to="/terms" className="hover:text-white">{t('nav_terms')}</Link></li>
            <li><Link to="/assistant" className="hover:text-white">{t('nav_assistant')}</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-emerald-800/50 py-4 px-4 text-center text-xs text-emerald-300/75">
        © {new Date().getFullYear()} CropGuard AI • Developed by Team Neural Nexus • Smart India Hackathon PS 26131
      </div>
    </footer>
  );
};
