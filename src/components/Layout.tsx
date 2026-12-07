import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarCheck2,
  ChevronDown,
  Home,
  LogOut,
  Menu,
  MessageCircle,
  MessageSquareText,
  Moon,
  Search,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLookups } from '../context/LookupsContext';
import { useToast } from '../context/ToastContext';
import { MamaCareLogo } from './MamaCareLogo';

export function getDashboardPath(role?: string | null): string {
  if (role === 'provider') return '/provider';
  if (role === 'agency') return '/agency';
  if (role === 'admin') return '/admin';
  return '/family';
}

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, unreadNotifications, signOut } = useAuth();
  const { lookups } = useLookups();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isDark, setIsDark] = useState(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.classList.contains('dark');
  });

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      try {
        if (localStorage.getItem('mamacare_theme')) return;
      } catch {
        // ignore storage errors
      }
      setIsDark(e.matches);
      document.documentElement.classList.toggle('dark', e.matches);
      document.documentElement.style.colorScheme = e.matches ? 'dark' : 'light';
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    document.documentElement.classList.toggle('dark', nextDark);
    document.documentElement.style.colorScheme = nextDark ? 'dark' : 'light';
    try {
      localStorage.setItem('mamacare_theme', nextDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  };

  const isHomePage = location.pathname === '/';
  const isMarketingPage = ['/', '/services', '/how-it-works', '/safety', '/for-caregivers'].includes(
    location.pathname
  );

  const whatsappNumber =
    (import.meta.env.VITE_WHATSAPP_SUPPORT_NUMBER as string | undefined) ||
    lookups?.platform.whatsappSupportNumber ||
    '256773434081';
  const cleanWhatsapp = whatsappNumber.replace(/[^\d]/g, '');
  const whatsappHref = cleanWhatsapp
    ? `https://wa.me/${cleanWhatsapp}?text=${encodeURIComponent('Hello MamaCare Uganda support, I need help.')}`
    : '';

  const handleSignOut = async () => {
    setMenuOpen(false);
    setDrawerOpen(false);
    await signOut();
    showToast('You have signed out', 'info');
    navigate('/');
  };

  const dashboardPath = getDashboardPath(user?.role);
  const initials =
    user?.full_name
      ?.split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase())
      .join('') || 'MC';

  const isActive = (path: string) => location.pathname === path;

  const marketingNavClass = (path: string) =>
    `whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 ${
      isActive(path)
        ? 'text-mc-primary font-semibold border-mc-accent'
        : 'text-mc-primary border-transparent hover:text-mc-soft-blue'
    }`;

  return (
    <div className={`min-h-screen flex flex-col bg-mc-bg text-mc-primary ${isMarketingPage ? 'home-landing' : ''}`}>
      {/* Sticky Top Header */}
      <header
        className={`sticky top-0 z-40 ${
          isMarketingPage
            ? 'h-[72px] bg-mc-bg/95 backdrop-blur-sm border-b border-mc-border'
            : 'h-14 bg-white/95 backdrop-blur-sm border-b border-mc-border'
        }`}
      >
        <div className="max-w-6xl mx-auto h-full px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-1.5 sm:gap-2.5 lg:gap-4">
          {/* Zone 1: Brand Logo */}
          <Link
            to="/"
            aria-label="MamaCare Uganda Home"
            className="inline-flex items-center shrink-0"
          >
            <MamaCareLogo compact={!isMarketingPage} />
          </Link>

          {/* Zone 2: Primary Desktop Navigation Links */}
          {!user ? (
            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-2.5 lg:gap-3.5 xl:gap-5 text-xs lg:text-[13px] xl:text-sm font-medium text-mc-primary">
              <Link to="/services" className={marketingNavClass('/services')}>
                Services
              </Link>
              <Link to="/how-it-works" className={marketingNavClass('/how-it-works')}>
                How it works
              </Link>
              <Link to="/safety" className={marketingNavClass('/safety')}>
                Safety
              </Link>
              <Link to="/for-caregivers" className={marketingNavClass('/for-caregivers')}>
                For caregivers
              </Link>
            </nav>
          ) : (
            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 text-sm font-medium text-mc-muted">
              <Link
                to="/browse"
                className={`whitespace-nowrap shrink-0 hover:text-mc-soft-blue transition-colors ${isActive('/browse') ? 'text-mc-primary font-semibold' : ''}`}
              >
                Browse Care
              </Link>
              <Link
                to={dashboardPath}
                className={`whitespace-nowrap shrink-0 hover:text-mc-soft-blue transition-colors ${location.pathname.startsWith(dashboardPath) ? 'text-mc-primary font-semibold' : ''}`}
              >
                My Dashboard
              </Link>
              <Link
                to="/bookings"
                className={`whitespace-nowrap shrink-0 hover:text-mc-soft-blue transition-colors ${location.pathname.startsWith('/bookings') ? 'text-mc-primary font-semibold' : ''}`}
              >
                Bookings
              </Link>
              <Link
                to="/notifications"
                className={`whitespace-nowrap shrink-0 hover:text-mc-soft-blue transition-colors ${isActive('/notifications') ? 'text-mc-primary font-semibold' : ''}`}
              >
                Notifications{unreadNotifications > 0 ? ` (${unreadNotifications})` : ''}
              </Link>
            </nav>
          )}

          {/* Zone 3: Auth Actions */}
          <div className="flex items-center gap-1.5 xl:gap-2 shrink-0">
            {!user ? (
              <>
                <Link
                  to="/quick-care"
                  className="hidden lg:inline-flex min-h-[36px] xl:min-h-[40px] px-2.5 xl:px-3.5 items-center justify-center rounded-full text-xs xl:text-[13px] font-semibold text-mc-primary bg-mc-light-blush border border-mc-accent hover:bg-mc-accent/30 whitespace-nowrap shrink-0 transition-colors"
                >
                  Need Quick Care?
                </Link>
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                  title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                  className="w-9 h-9 rounded-full inline-flex items-center justify-center border border-mc-border bg-white text-mc-primary hover:bg-mc-light-blue transition-colors shrink-0"
                >
                  {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
                <Link
                  to="/signin"
                  className="hidden md:inline-flex min-h-[36px] px-1.5 xl:px-2 items-center justify-center text-xs lg:text-[13px] xl:text-sm font-medium text-mc-primary hover:text-mc-soft-blue whitespace-nowrap shrink-0 transition-colors"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="hidden md:inline-flex min-h-[36px] xl:min-h-[40px] px-2.5 xl:px-3.5 items-center justify-center rounded-full text-xs xl:text-[13px] font-semibold border border-[#2C3E5C] text-[#2C3E5C] hover:bg-[#2C3E5C]/5 dark:border-[#8FAACB] dark:text-[#8FAACB] dark:hover:bg-[#8FAACB]/10 whitespace-nowrap shrink-0 transition-colors"
                >
                  Create account
                </Link>
                <Link
                  to="/browse"
                  className="hidden md:inline-flex min-h-[36px] xl:min-h-[40px] px-3 xl:px-4 items-center justify-center rounded-full text-xs xl:text-[13px] font-semibold text-white bg-mc-primary hover:bg-mc-soft-blue whitespace-nowrap shrink-0 transition-colors shadow-xs"
                >
                  Find a caregiver
                </Link>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="Open menu"
                  className="md:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full border border-mc-border text-mc-primary bg-white shrink-0"
                >
                  <Menu className="w-5 h-5" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                  title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                  className="w-9 h-9 rounded-full inline-flex items-center justify-center border border-mc-border bg-white text-mc-primary hover:bg-mc-light-blue transition-colors shrink-0"
                >
                  {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
                <div className="relative hidden md:flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMenuOpen((o) => !o)}
                    aria-expanded={menuOpen}
                    className="min-h-[40px] px-3 inline-flex items-center gap-2 rounded-xl border border-mc-border bg-white hover:bg-mc-bg text-sm font-medium text-mc-primary whitespace-nowrap shrink-0"
                  >
                    <span className="w-7 h-7 rounded-lg bg-mc-primary text-white text-xs font-semibold flex items-center justify-center">
                      {initials}
                    </span>
                    <span className="max-w-[130px] truncate">{user.full_name}</span>
                    <ChevronDown className="w-4 h-4 text-mc-muted" />
                  </button>

                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-mc-border text-sm font-medium text-mc-primary hover:bg-mc-light-blush hover:border-mc-accent whitespace-nowrap shrink-0"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>

                  {menuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-12 w-56 rounded-2xl bg-white border border-mc-border shadow-lg py-2 z-50"
                    >
                      <div className="px-4 py-2 border-b border-mc-border">
                        <p className="text-sm font-semibold text-mc-primary truncate">{user.full_name}</p>
                        <p className="text-xs text-mc-muted capitalize">{user.role} account</p>
                      </div>
                      <Link
                        to={dashboardPath}
                        onClick={() => setMenuOpen(false)}
                        className="block px-4 py-2.5 text-sm text-mc-primary hover:bg-mc-light-blue"
                      >
                        My Dashboard
                      </Link>
                      <Link
                        to="/profile"
                        onClick={() => setMenuOpen(false)}
                        className="block px-4 py-2.5 text-sm text-mc-primary hover:bg-mc-light-blue"
                      >
                        Profile &amp; Settings
                      </Link>
                      <Link
                        to="/notifications"
                        onClick={() => setMenuOpen(false)}
                        className="block px-4 py-2.5 text-sm text-mc-primary hover:bg-mc-light-blue"
                      >
                        Notifications {unreadNotifications > 0 ? `(${unreadNotifications})` : ''}
                      </Link>
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="w-full text-left px-4 py-2.5 text-sm font-medium text-mc-primary hover:bg-mc-light-blush border-t border-mc-border"
                      >
                        Sign Out
                      </button>
                    </div>
                  )}
                </div>

                {/* Mobile signed-in quick button + drawer */}
                <div className="flex md:hidden items-center gap-1.5">
                  <Link
                    to="/notifications"
                    aria-label="Notifications"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-mc-border relative"
                  >
                    <Bell className="w-4 h-4 text-mc-primary" />
                    {unreadNotifications > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-mc-accent text-mc-primary text-[11px] font-semibold flex items-center justify-center">
                        {unreadNotifications}
                      </span>
                    )}
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(true)}
                    aria-label="Open account menu"
                    className="min-h-[44px] px-2.5 inline-flex items-center gap-1.5 rounded-xl border border-mc-border bg-white text-sm font-medium"
                  >
                    <span className="w-6 h-6 rounded-md bg-mc-primary text-white text-[11px] font-semibold flex items-center justify-center">
                      {initials}
                    </span>
                    <Menu className="w-4 h-4" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Drawer Menu */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden bg-mc-primary/40 flex justify-end">
          <div className="w-full sm:w-80 bg-white h-full p-5 flex flex-col justify-between overflow-y-auto">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-mc-border">
                <Link to="/" onClick={() => setDrawerOpen(false)} aria-label="MamaCare Uganda Home">
                  <MamaCareLogo compact hideWordmarkOnMobile={false} />
                </Link>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close menu"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-mc-border text-mc-primary"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {user ? (
                <div className="mt-4 space-y-1">
                  <div className="px-3 py-3 rounded-xl bg-mc-light-blue border border-mc-border mb-3">
                    <p className="font-semibold text-mc-primary">{user.full_name}</p>
                    <p className="text-xs text-mc-muted capitalize">{user.role}</p>
                  </div>
                  <Link
                    to={dashboardPath}
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[48px] px-3 flex items-center rounded-xl text-base font-medium hover:bg-mc-light-blue"
                  >
                    My Dashboard
                  </Link>
                  <Link
                    to="/browse"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[48px] px-3 flex items-center rounded-xl text-base font-medium hover:bg-mc-light-blue"
                  >
                    Browse Verified Providers
                  </Link>
                  <Link
                    to="/bookings"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[48px] px-3 flex items-center rounded-xl text-base font-medium hover:bg-mc-light-blue"
                  >
                    Bookings &amp; Messages
                  </Link>
                  <Link
                    to="/notifications"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[48px] px-3 flex items-center rounded-xl text-base font-medium hover:bg-mc-light-blue"
                  >
                    Notifications {unreadNotifications > 0 ? `(${unreadNotifications})` : ''}
                  </Link>
                  <Link
                    to="/profile"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[48px] px-3 flex items-center rounded-xl text-base font-medium hover:bg-mc-light-blue"
                  >
                    Profile &amp; Settings
                  </Link>
                </div>
              ) : (
                <div className="mt-4 space-y-1">
                  <Link
                    to="/quick-care"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[48px] px-3 flex items-center rounded-xl text-base font-semibold bg-mc-light-blush border border-mc-accent text-mc-primary mb-2"
                  >
                    Need Quick Care?
                  </Link>
                  <Link
                    to="/track"
                    onClick={() => setDrawerOpen(false)}
                    className={`min-h-[48px] px-3 flex items-center rounded-xl text-base hover:bg-mc-light-blue ${
                      isActive('/track') ? 'bg-mc-light-blue text-mc-primary font-semibold' : 'font-medium'
                    }`}
                  >
                    Track Quick Care
                  </Link>
                  <Link
                    to="/services"
                    onClick={() => setDrawerOpen(false)}
                    className={`min-h-[48px] px-3 flex items-center rounded-xl text-base hover:bg-mc-light-blue ${
                      isActive('/services') ? 'bg-mc-light-blue text-mc-primary font-semibold' : 'font-medium'
                    }`}
                  >
                    Services
                  </Link>
                  <Link
                    to="/how-it-works"
                    onClick={() => setDrawerOpen(false)}
                    className={`min-h-[48px] px-3 flex items-center rounded-xl text-base hover:bg-mc-light-blue ${
                      isActive('/how-it-works') ? 'bg-mc-light-blue text-mc-primary font-semibold' : 'font-medium'
                    }`}
                  >
                    How it works
                  </Link>
                  <Link
                    to="/safety"
                    onClick={() => setDrawerOpen(false)}
                    className={`min-h-[48px] px-3 flex items-center rounded-xl text-base hover:bg-mc-light-blue ${
                      isActive('/safety') ? 'bg-mc-light-blue text-mc-primary font-semibold' : 'font-medium'
                    }`}
                  >
                    Safety
                  </Link>
                  <Link
                    to="/for-caregivers"
                    onClick={() => setDrawerOpen(false)}
                    className={`min-h-[48px] px-3 flex items-center rounded-xl text-base hover:bg-mc-light-blue ${
                      isActive('/for-caregivers') ? 'bg-mc-light-blue text-mc-primary font-semibold' : 'font-medium'
                    }`}
                  >
                    For caregivers
                  </Link>
                  <Link
                    to="/browse"
                    onClick={() => setDrawerOpen(false)}
                    className={`min-h-[48px] px-3 flex items-center rounded-xl text-base hover:bg-mc-light-blue ${
                      isActive('/browse') ? 'bg-mc-light-blue text-mc-primary font-semibold' : 'font-medium'
                    }`}
                  >
                    Browse Care
                  </Link>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-mc-border space-y-2.5">
              {user ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-mc-light-blush border border-mc-accent text-mc-primary font-semibold text-base flex items-center justify-center gap-2"
                >
                  <LogOut className="w-5 h-5" />
                  <span>Sign Out</span>
                </button>
              ) : (
                <>
                  <Link
                    to="/signin"
                    onClick={() => setDrawerOpen(false)}
                    className="w-full min-h-[46px] px-4 rounded-full border border-mc-border font-medium text-base flex items-center justify-center text-mc-primary hover:bg-mc-light-blue"
                  >
                    Log in
                  </Link>
                  <Link
                    to="/signup"
                    onClick={() => setDrawerOpen(false)}
                    className="w-full min-h-[46px] px-4 rounded-full border border-[#2C3E5C] text-[#2C3E5C] hover:bg-[#2C3E5C]/5 dark:border-[#8FAACB] dark:text-[#8FAACB] dark:hover:bg-[#8FAACB]/10 font-semibold text-base flex items-center justify-center"
                  >
                    Create account
                  </Link>
                  <Link
                    to="/browse"
                    onClick={() => setDrawerOpen(false)}
                    className="w-full min-h-[46px] px-4 rounded-full bg-mc-primary hover:bg-mc-soft-blue text-white font-semibold text-base flex items-center justify-center"
                  >
                    Find a caregiver
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className={`flex-1 ${user ? 'pb-20 md:pb-8' : isMarketingPage ? 'pb-0' : 'pb-8'}`}>{children}</main>

      {/* Footer */}
      {isMarketingPage ? (
        <footer className={`bg-mc-primary text-white border-t border-mc-border ${user ? 'mb-14 md:mb-0' : ''}`}>
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-[15px] sm:text-sm">
            <Link to="/" className="font-display font-bold text-white hover:text-mc-light-blue transition-colors">
              MamaCare Uganda
            </Link>
            <nav aria-label="Footer links" className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-1 sm:gap-x-6 sm:gap-y-2 text-mc-light-blue">
              <Link to="/quick-care" className="hover:text-white transition-colors min-h-[44px] inline-flex items-center">
                Quick Care
              </Link>
              <Link to="/track" className="hover:text-white transition-colors min-h-[44px] inline-flex items-center">
                Track Booking
              </Link>
              <Link to="/about" className="hover:text-white transition-colors min-h-[44px] inline-flex items-center">
                About
              </Link>
              <Link to="/safety" className="hover:text-white transition-colors min-h-[44px] inline-flex items-center">
                Safety
              </Link>
              <Link to="/terms" className="hover:text-white transition-colors min-h-[44px] inline-flex items-center">
                Terms
              </Link>
            </nav>
            <p className="text-xs text-mc-light-blue">© 2026 MamaCare Uganda</p>
          </div>
        </footer>
      ) : (
        <footer className={`bg-mc-primary text-white border-t border-mc-border ${user ? 'mb-14 md:mb-0' : ''}`}>
          <div className="max-w-6xl mx-auto px-4 py-8 sm:py-10 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <p className="font-display text-lg font-bold text-white">MamaCare Uganda</p>
                <p className="text-[15px] sm:text-sm text-mc-light-blue mt-1">
                  Kampala · Wakiso · Mukono — Trusted discovery, verification, booking, and safety tools.
                </p>
              </div>
              <nav aria-label="Footer links" className="flex flex-col sm:flex-row sm:flex-wrap gap-1 sm:gap-x-6 sm:gap-y-2 text-[15px] sm:text-sm font-medium text-mc-light-blue">
                <Link to="/quick-care" className="hover:text-white min-h-[44px] inline-flex items-center">Quick Care</Link>
                <Link to="/track" className="hover:text-white min-h-[44px] inline-flex items-center">Track Booking</Link>
                <Link to="/about" className="hover:text-white min-h-[44px] inline-flex items-center">About</Link>
                <Link to="/safety" className="hover:text-white min-h-[44px] inline-flex items-center">Safety Policy</Link>
                <Link to="/terms" className="hover:text-white min-h-[44px] inline-flex items-center">Terms</Link>
                <Link to="/privacy" className="hover:text-white min-h-[44px] inline-flex items-center">Privacy</Link>
                {whatsappHref ? (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-white min-h-[44px] inline-flex items-center"
                  >
                    Contact on WhatsApp
                  </a>
                ) : (
                  <Link to="/about#contact" className="hover:text-white min-h-[44px] inline-flex items-center">Contact</Link>
                )}
              </nav>
            </div>
            <div className="pt-5 border-t border-mc-soft-blue/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-mc-light-blue">
              <p className="font-medium text-white">
                MamaCare is a marketplace, not an employer or care agency.
              </p>
              <p>© {new Date().getFullYear()} MamaCare Uganda</p>
            </div>
          </div>
        </footer>
      )}

      {/* Floating WhatsApp Support Button */}
      {whatsappHref && (
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="WhatsApp Support"
          className={`fixed right-4 z-30 min-h-[44px] min-w-[44px] px-3.5 sm:px-4 rounded-full bg-mc-primary text-white shadow-md hover:bg-mc-soft-blue inline-flex items-center justify-center gap-2 text-sm font-semibold transition-transform active:scale-[0.98] ${
            user ? 'bottom-20 md:bottom-6' : 'bottom-5'
          }`}
        >
          <MessageCircle className="w-5 h-5" />
          <span className="hidden sm:inline">WhatsApp Support</span>
        </a>
      )}

      {/* Mobile Bottom Navigation for Signed-In Users (56px height) */}
      {user && (
        <nav
          aria-label="Mobile bottom navigation"
          className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-white/95 backdrop-blur-sm border-t border-mc-border pb-safe"
        >
          <div className="grid grid-cols-5 h-14 items-center">
            <Link
              to={dashboardPath}
              className={`flex flex-col items-center justify-center min-h-[44px] ${
                location.pathname.startsWith(dashboardPath) ? 'text-mc-primary font-semibold' : 'text-mc-muted'
              }`}
            >
              <Home className="w-5 h-5" />
              <span className="text-[11px] font-medium mt-0.5">Home</span>
            </Link>
            {user.role === 'family' ? (
              <Link
                to="/browse"
                className={`flex flex-col items-center justify-center min-h-[44px] ${
                  isActive('/browse') ? 'text-mc-primary font-semibold' : 'text-mc-muted'
                }`}
              >
                <Search className="w-5 h-5" />
                <span className="text-[11px] font-medium mt-0.5">Search</span>
              </Link>
            ) : (
              <Link
                to="/bookings"
                className={`flex flex-col items-center justify-center min-h-[44px] ${
                  location.pathname.startsWith('/bookings') ? 'text-mc-primary font-semibold' : 'text-mc-muted'
                }`}
              >
                <CalendarCheck2 className="w-5 h-5" />
                <span className="text-[11px] font-medium mt-0.5">Bookings</span>
              </Link>
            )}
            <Link
              to="/bookings"
              className={`flex flex-col items-center justify-center min-h-[44px] ${
                location.pathname.startsWith('/bookings') && user.role === 'family' ? 'text-mc-primary font-semibold' : 'text-mc-muted'
              }`}
            >
              <MessageSquareText className="w-5 h-5" />
              <span className="text-[11px] font-medium mt-0.5">Chat</span>
            </Link>
            <Link
              to="/notifications"
              className={`relative flex flex-col items-center justify-center min-h-[44px] ${
                isActive('/notifications') ? 'text-mc-primary font-semibold' : 'text-mc-muted'
              }`}
            >
              <Bell className="w-5 h-5" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1 right-4 min-w-[16px] h-4 px-1 rounded-full bg-mc-accent text-mc-primary text-[10px] font-semibold flex items-center justify-center">
                  {unreadNotifications}
                </span>
              )}
              <span className="text-[11px] font-medium mt-0.5">Alerts</span>
            </Link>
            <Link
              to="/profile"
              className={`flex flex-col items-center justify-center min-h-[44px] ${
                isActive('/profile') ? 'text-mc-primary font-semibold' : 'text-mc-muted'
              }`}
            >
              <User className="w-5 h-5" />
              <span className="text-[11px] font-medium mt-0.5">Profile</span>
            </Link>
          </div>
        </nav>
      )}
    </div>
  );
}
