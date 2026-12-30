import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './contexts/ThemeContext';
import { I18nProvider } from './i18n';
import { AuthProvider } from './contexts/AuthContext';
import { OfflineProvider } from './contexts/OfflineContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { ProtectedRoute } from './components/ProtectedRoute';

import { HomePage } from './pages/HomePage';
import {
  AboutPage,
  ContactPage,
  FeaturesPage,
  HowItWorksPage,
  PrivacyPolicyPage,
  TermsPage,
} from './pages/InfoPages';
import { DiagnosisPage } from './pages/DiagnosisPage';
import { PestDetectionPage } from './pages/PestDetectionPage';
import { FieldMonitoringPage } from './pages/FieldMonitoringPage';
import { RiskAssessmentPage } from './pages/RiskAssessmentPage';
import { AssistantPage } from './pages/AssistantPage';
import { KnowledgeCentrePage } from './pages/KnowledgeCentrePage';
import { CommunityPage } from './pages/CommunityPage';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
} from './pages/AuthPages';
import { FarmerDashboardPage } from './pages/FarmerDashboardPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';

export function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AuthProvider>
          <OfflineProvider>
            <BrowserRouter>
              <div className="min-h-screen flex flex-col overflow-x-hidden">
                <Navbar />
                <main className="flex-1">
                  <Routes>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/about" element={<AboutPage />} />
                    <Route path="/features" element={<FeaturesPage />} />
                    <Route path="/how-it-works" element={<HowItWorksPage />} />
                    <Route path="/diagnosis" element={<DiagnosisPage />} />
                    <Route path="/pest-detection" element={<PestDetectionPage />} />
                    <Route path="/field-monitoring" element={<FieldMonitoringPage />} />
                    <Route path="/risk-assessment" element={<RiskAssessmentPage />} />
                    <Route path="/assistant" element={<AssistantPage />} />
                    <Route path="/knowledge" element={<KnowledgeCentrePage />} />
                    <Route path="/community" element={<CommunityPage />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                    <Route path="/reset-password" element={<ResetPasswordPage />} />
                    <Route
                      path="/dashboard"
                      element={
                        <ProtectedRoute>
                          <FarmerDashboardPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin"
                      element={
                        <ProtectedRoute requireAdmin>
                          <AdminDashboardPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route path="/contact" element={<ContactPage />} />
                    <Route path="/privacy" element={<PrivacyPolicyPage />} />
                    <Route path="/terms" element={<TermsPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </main>
                <Footer />
              </div>
            </BrowserRouter>
          </OfflineProvider>
        </AuthProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}

export default App;
