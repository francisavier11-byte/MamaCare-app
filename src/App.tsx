/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth, type UserRole } from './context/AuthContext';
import { LookupsProvider } from './context/LookupsContext';
import { ToastProvider } from './context/ToastContext';
import { Layout, getDashboardPath } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { ForCaregiversPage, HowItWorksPage, ServicesPage } from './pages/MarketingPages';
import { BrowseProvidersPage } from './pages/BrowseProvidersPage';
import { ProviderDetailPage } from './pages/ProviderDetailPage';
import { ForgotPasswordPage, ResetPasswordPage, SignInPage, SignUpPage } from './pages/AuthPages';
import { AboutPage, PrivacyPage, SafetyPolicyPage, TermsPage } from './pages/InfoPages';
import { FamilyPortalPage } from './pages/FamilyPortalPage';
import { ProviderPortalPage } from './pages/ProviderPortalPage';
import { AgencyPortalPage } from './pages/AgencyPortalPage';
import { AdminPortalPage } from './pages/AdminPortalPage';
import { BookingsPage } from './pages/BookingsPage';
import { BookingDetailPage } from './pages/BookingDetailPage';
import { NotificationsPage, ProfileSettingsPage } from './pages/AccountPages';
import { QuickCarePage } from './pages/QuickCarePage';
import { TrackBookingPage } from './pages/TrackBookingPage';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <div className="h-40 rounded-2xl bg-white border border-mc-border animate-pulse" />
      </div>
    );
  }
  if (!user) return <Navigate to="/signin" replace />;
  return <>{children}</>;
}

function RequireRole({ role, children }: { role: UserRole; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <div className="h-40 rounded-2xl bg-white border border-mc-border animate-pulse" />
      </div>
    );
  }
  if (!user) return <Navigate to="/signin" replace />;
  if (user.role !== role) return <Navigate to={getDashboardPath(user.role)} replace />;
  return <>{children}</>;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error) {
    console.error('[MamaCare ErrorBoundary]', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-lg mx-auto px-4 py-12">
          <div className="bg-white rounded-2xl border border-mc-border p-6 space-y-3 text-center">
            <h1 className="font-display text-xl font-semibold text-mc-primary">Something went wrong</h1>
            <p className="text-sm text-mc-muted">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold"
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const DEFAULT_TITLE = 'MamaCare Uganda — Trusted Maternal & Newborn Care';

function getTitleForPath(pathname: string): string {
  if (pathname === '/') return DEFAULT_TITLE;
  if (pathname === '/services') return 'Services | MamaCare Uganda';
  if (pathname === '/how-it-works') return 'How It Works | MamaCare Uganda';
  if (pathname === '/safety') return 'Safety | MamaCare Uganda';
  if (pathname === '/for-caregivers') return 'For Caregivers | MamaCare Uganda';
  if (pathname === '/browse') return 'Find a Caregiver | MamaCare Uganda';
  if (pathname.startsWith('/providers/')) return 'Caregiver Profile | MamaCare Uganda';
  if (pathname === '/quick-care') return 'Quick Care | MamaCare Uganda';
  if (pathname === '/track') return 'Track Booking | MamaCare Uganda';
  if (pathname === '/signin') return 'Log In | MamaCare Uganda';
  if (pathname === '/signup') return 'Create Account | MamaCare Uganda';
  if (pathname === '/forgot-password') return 'Forgot Password | MamaCare Uganda';
  if (pathname === '/reset-password') return 'Reset Password | MamaCare Uganda';
  if (pathname === '/about') return 'About | MamaCare Uganda';
  if (pathname === '/terms') return 'Terms of Service | MamaCare Uganda';
  if (pathname === '/privacy') return 'Privacy Policy | MamaCare Uganda';
  if (pathname === '/family') return 'Family Dashboard | MamaCare Uganda';
  if (pathname === '/provider') return 'Caregiver Dashboard | MamaCare Uganda';
  if (pathname === '/agency') return 'Agency Dashboard | MamaCare Uganda';
  if (pathname === '/admin') return 'Admin Portal | MamaCare Uganda';
  if (pathname.startsWith('/bookings')) return 'Bookings | MamaCare Uganda';
  if (pathname === '/notifications') return 'Notifications | MamaCare Uganda';
  if (pathname === '/profile') return 'Profile & Settings | MamaCare Uganda';
  return DEFAULT_TITLE;
}

function RouteMetaAndScroll() {
  const { pathname } = useLocation();

  useEffect(() => {
    document.title = getTitleForPath(pathname);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);

  return null;
}

export default function App() {
  return (
    <AppErrorBoundary>
      <BrowserRouter>
        <RouteMetaAndScroll />
        <ToastProvider>
          <LookupsProvider>
            <AuthProvider>
              <Layout>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/services" element={<ServicesPage />} />
                <Route path="/how-it-works" element={<HowItWorksPage />} />
                <Route path="/for-caregivers" element={<ForCaregiversPage />} />
                <Route path="/browse" element={<BrowseProvidersPage />} />
                <Route path="/quick-care" element={<QuickCarePage />} />
                <Route path="/track" element={<TrackBookingPage />} />
                <Route path="/providers/:id" element={<ProviderDetailPage />} />

                <Route path="/signin" element={<SignInPage />} />
                <Route path="/signup" element={<SignUpPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />

                <Route path="/safety" element={<SafetyPolicyPage />} />
                <Route path="/terms" element={<TermsPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/about" element={<AboutPage />} />

                <Route
                  path="/family"
                  element={
                    <RequireRole role="family">
                      <FamilyPortalPage />
                    </RequireRole>
                  }
                />
                <Route
                  path="/provider"
                  element={
                    <RequireRole role="provider">
                      <ProviderPortalPage />
                    </RequireRole>
                  }
                />
                <Route
                  path="/agency"
                  element={
                    <RequireRole role="agency">
                      <AgencyPortalPage />
                    </RequireRole>
                  }
                />
                <Route
                  path="/admin"
                  element={
                    <RequireRole role="admin">
                      <AdminPortalPage />
                    </RequireRole>
                  }
                />

                <Route
                  path="/bookings"
                  element={
                    <RequireAuth>
                      <BookingsPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/bookings/:id"
                  element={
                    <RequireAuth>
                      <BookingDetailPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/notifications"
                  element={
                    <RequireAuth>
                      <NotificationsPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <RequireAuth>
                      <ProfileSettingsPage />
                    </RequireAuth>
                  }
                />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Layout>
          </AuthProvider>
        </LookupsProvider>
      </ToastProvider>
    </BrowserRouter>
    </AppErrorBoundary>
  );
}
