import React, { useState } from 'react';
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
  Search,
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

  const isHomePage = location.pathname === '/';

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

  return (
    <div className={`min-h-screen flex flex-col bg-mc-bg text-mc-primary ${isHomePage ? 'home-landing' : ''}`}>
      {/* Sticky Top Header */}
      <header
        className={`sticky top-0 z-40 ${
          isHomePage
            ? 'h-[72px] bg-mc-bg/95 backdrop-blur-sm border-b border-mc-border'
            : 'h-14 bg-white/95 backdrop-blur-sm border-b border-mc-border'
        }`}
      >
        <div className="max-w-6xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-1.5 sm:gap-3 lg:gap-5">
          {/* Zone 1: Brand Logo */}
          <Link
            to="/"
            aria-label="MamaCare Uganda Home"
            className="inline-flex items-center shrink-0"
          >
            <MamaCareLogo compact={!isHomePage} />
          </Link>

          {/* Zone 2: Primary Desktop Navigation Links */}
          {isHomePage ? (
            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-4 lg:gap-6 text-sm font-medium text-mc-primary">
              <a href="#services" className="whitespace-nowrap shrink-0 hover:text-mc-soft-blue transition-colors">
                Services
              </a>
              <a href="#how-it-works" className="whitespace-nowrap shrink-0 hover:text-mc-soft-blue transition-colors">
                How it works
              </a>
              <a href="#safety" className="whitespace-nowrap shrink-0 hover:text-mc-soft-blue transition-colors">
                Safety
              </a>
              <a href="#for-caregivers" className="whitespace-nowrap shrink-0 hover:text-mc-soft-blue transition-colors">
                For caregivers
              </a>
            </nav>
          ) : (
            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 text-sm font-medium text-mc-muted">
              <Link
                to="/browse"
                className={`whitespace-nowrap shrink-0 hover:text-mc-soft-blue transition-colors ${isActive('/browse') ? 'text-mc-primary font-semibold' : ''}`}
              >
                Browse Care
              </Link>
              {user ? (
                <>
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
                </>
              ) : (
                <>
                  <Link
                    to="/#how-it-works"
                    className="whitespace-nowrap shrink-0 hover:text-mc-soft-blue transition-colors"
                  >
                    How It Works
                  </Link>
                  <Link
                    to="/safety"
                    className={`whitespace-nowrap shrink-0 hover:text-mc-soft-blue transition-colors ${isActive('/safety') ? 'text-mc-primary font-semibold' : ''}`}
                  >
                    Safety Policy
                  </Link>
                  <Link
                    to="/about"
                    className={`whitespace-nowrap shrink-0 hover:text-mc-soft-blue transition-colors ${isActive('/about') ? 'text-mc-primary font-semibold' : ''}`}
                  >
                    About
                  </Link>
                </>
              )}
            </nav>
          )}

          {/* Zone 3: Auth Actions */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            {!user ? (
              isHomePage ? (
                <>
                  <Link
                    to="/quick-care"
                    className="hidden lg:inline-flex min-h-[42px] px-3.5 items-center justify-center rounded-full text-[13px] font-semibold text-mc-primary bg-mc-light-blush border border-mc-accent hover:bg-mc-accent/30 whitespace-nowrap shrink-0 transition-colors"
                  >
                    Need care today? Quick Care
                  </Link>
                  <Link
                    to="/signin"
                    className="hidden sm:inline-flex min-h-[44px] px-3 sm:px-3.5 items-center justify-center rounded-full text-sm font-medium text-mc-primary hover:text-mc-soft-blue whitespace-nowrap shrink-0 transition-colors"
                  >
                    Log in
                  </Link>
                  <Link
                    to="/browse"
                    className="min-h-[40px] sm:min-h-[44px] px-2.5 sm:px-5 inline-flex items-center justify-center rounded-full text-[12px] sm:text-sm font-semibold text-white bg-mc-primary hover:bg-mc-soft-blue whitespace-nowrap shrink-0 transition-colors shadow-xs"
                  >
                    Find a caregiver
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(true)}
                    aria-label="Open menu"
                    className="md:hidden min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center rounded-full border border-mc-border text-mc-primary bg-white shrink-0"
                  >
                    <Menu className="w-5 h-5" />
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/quick-care"
                    className="hidden sm:inline-flex min-h-[40px] px-3 items-center justify-center rounded-xl text-xs font-semibold text-mc-primary bg-mc-light-blush border border-mc-accent hover:bg-mc-accent/30 whitespace-nowrap shrink-0 transition-colors"
                  >
                    Need care today? Quick Care
                  </Link>
                  <Link
                    to="/signin"
                    className="min-h-[40px] sm:min-h-[44px] px-3 sm:px-4 inline-flex items-center justify-center rounded-xl text-[13px] sm:text-sm font-medium text-mc-primary border border-mc-border hover:bg-mc-light-blue whitespace-nowrap shrink-0 transition-colors"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/signup"
                    className="hidden sm:inline-flex min-h-[44px] px-4 items-center justify-center rounded-xl text-sm font-semibold text-white bg-mc-primary hover:bg-mc-soft-blue whitespace-nowrap shrink-0 transition-colors"
                  >
                    Create Account
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(true)}
                    aria-label="Open menu"
                    className="md:hidden min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center rounded-xl border border-mc-border text-mc-primary shrink-0"
                  >
                    <Menu className="w-5 h-5" />
                  </button>
                </>
              )
            ) : (
              <>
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
                <MamaCareLogo compact hideWordmarkOnMobile={false} />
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
              ) : isHomePage ? (
                <div className="mt-4 space-y-1">
                  <Link
                    to="/quick-care"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[48px] px-3 flex items-center rounded-xl text-base font-semibold bg-mc-light-blush border border-mc-accent text-mc-primary mb-2"
                  >
                    Need care today? Quick Care
                  </Link>
                  <Link
                    to="/track"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[48px] px-3 flex items-center rounded-xl text-base font-medium hover:bg-mc-light-blue"
                  >
                    Track Quick Care
                  </Link>
                  <a
                    href="#services"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[48px] px-3 flex items-center rounded-xl text-base font-medium hover:bg-mc-light-blue"
                  >
                    Services
                  </a>
                  <a
                    href="#how-it-works"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[48px] px-3 flex items-center rounded-xl text-base font-medium hover:bg-mc-light-blue"
                  >
                    How it works
                  </a>
                  <a
                    href="#safety"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[48px] px-3 flex items-center rounded-xl text-base font-medium hover:bg-mc-light-blue"
                  >
                    Safety
                  </a>
                  <a
                    href="#for-caregivers"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[48px] px-3 flex items-center rounded-xl text-base font-medium hover:bg-mc-light-blue"
                  >
                    For caregivers
                  </a>
                </div>
              ) : (
                <div className="mt-4 space-y-1">
                  <Link
                    to="/quick-care"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[48px] px-3 flex items-center rounded-xl text-base font-semibold bg-mc-light-blush border border-mc-accent text-mc-primary mb-2"
                  >
                    Need care today? Quick Care
                  </Link>
                  <Link
                    to="/track"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[48px] px-3 flex items-center rounded-xl text-base font-medium hover:bg-mc-light-blue"
                  >
                    Track Quick Care
                  </Link>
                  <Link
                    to="/browse"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[48px] px-3 flex items-center rounded-xl text-base font-medium hover:bg-mc-light-blue"
                  >
                    Browse Care
                  </Link>
                  <Link
                    to="/safety"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[48px] px-3 flex items-center rounded-xl text-base font-medium hover:bg-mc-light-blue"
                  >
                    Safety Policy
                  </Link>
                  <Link
                    to="/about"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[48px] px-3 flex items-center rounded-xl text-base font-medium hover:bg-mc-light-blue"
                  >
                    About MamaCare
                  </Link>
                  <Link
                    to="/terms"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[48px] px-3 flex items-center rounded-xl text-base font-medium hover:bg-mc-light-blue"
                  >
                    Terms &amp; Privacy
                  </Link>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-mc-border space-y-3">
              {user ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-mc-light-blush border border-mc-accent text-mc-primary font-semibold text-base flex items-center justify-center gap-2"
                >
                  <LogOut className="w-5 h-5" />
                  <span>Sign Out</span>
                </button>
              ) : isHomePage ? (
                <>
                  <Link
                    to="/signin"
                    onClick={() => setDrawerOpen(false)}
                    className="w-full min-h-[48px] px-4 rounded-full border border-mc-border font-medium text-base flex items-center justify-center text-mc-primary hover:bg-mc-light-blue"
                  >
                    Log in
                  </Link>
                  <Link
                    to="/browse"
                    onClick={() => setDrawerOpen(false)}
                    className="w-full min-h-[48px] px-4 rounded-full bg-mc-primary hover:bg-mc-soft-blue text-white font-semibold text-base flex items-center justify-center"
                  >
                    Find a caregiver
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    to="/signin"
                    onClick={() => setDrawerOpen(false)}
                    className="w-full min-h-[48px] px-4 rounded-xl border border-mc-border font-medium text-base flex items-center justify-center text-mc-primary hover:bg-mc-light-blue"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/signup"
                    onClick={() => setDrawerOpen(false)}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white font-semibold text-base flex items-center justify-center"
                  >
                    Create Account
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className={`flex-1 ${user ? 'pb-20 md:pb-8' : isHomePage ? 'pb-0' : 'pb-8'}`}>{children}</main>

      {/* Footer */}
      {isHomePage ? (
        <footer className={`bg-mc-primary text-white border-t border-mc-border ${user ? 'mb-14 md:mb-0' : ''}`}>
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-[15px] sm:text-sm">
            <p className="font-display font-bold text-white">MamaCare Uganda</p>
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
