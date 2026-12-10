import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Lock, Search, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatUgx } from '../lib/api';
import { PasswordInput } from '../components/PasswordInput';
import {
  auth,
  DEFAULT_PAYMENT_SETTINGS,
  type MomoNetwork,
  type PaymentSettings,
} from '../lib/firebase';
import { getPaymentSettings, processBookingPayment } from '../lib/payments';
import {
  linkQuickCareGuestAccount,
  trackQuickCareBooking,
  type QuickCareTrackingResult,
} from '../lib/quickCare';

function getTrackingPaymentLabel(payStatus: string, bookingStatus: string, rejectionReason?: string | null): string {
  if (bookingStatus === 'completed') return 'Completed';
  if (payStatus === 'awaiting_confirmation') return 'Awaiting confirmation';
  if (payStatus === 'paid_held' || payStatus === 'paid_out' || payStatus === 'confirmed') return 'Paid';
  if (payStatus === 'rejected' || rejectionReason) return 'Rejected';
  return 'Unpaid';
}

export function TrackBookingPage() {
  const { user, refreshAuth } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [code, setCode] = useState(() => (searchParams.get('code') || '').toUpperCase());
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [result, setResult] = useState<QuickCareTrackingResult | null>(null);

  // Payment retry state (only if same session & rejected)
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(DEFAULT_PAYMENT_SETTINGS);
  const [network, setNetwork] = useState<MomoNetwork>('MTN');
  const [payerPhone, setPayerPhone] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [retryingPay, setRetryingPay] = useState(false);

  // Save account upgrade state
  const [saveName, setSaveName] = useState('');
  const [saveEmail, setSaveEmail] = useState('');
  const [savePassword, setSavePassword] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);
  const [accountSaved, setAccountSaved] = useState(false);

  useEffect(() => {
    void getPaymentSettings().then(setPaymentSettings).catch(() => undefined);
  }, []);

  const runLookup = useCallback(async (lookupCode: string, lookupPhone: string) => {
    setLoading(true);
    setSearched(true);
    try {
      const found = await trackQuickCareBooking(lookupCode, lookupPhone);
      setResult(found);
      if (found) {
        setPayerPhone((prev) => prev || lookupPhone);
      }
    } catch (err) {
      setResult(null);
      showToast(err instanceof Error ? err.message : 'Could not check booking status.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLookup(code, phone);
  };

  const handleRetryPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!result) return;
    setRetryingPay(true);
    try {
      const res = await processBookingPayment({
        bookingId: result.bookingId,
        transactionId,
        payerPhone: payerPhone || phone,
        network,
      });
      showToast(res.message);
      setTransactionId('');
      await runLookup(code, phone);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not submit payment details.', 'error');
    } finally {
      setRetryingPay(false);
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!result) return;
    setSavingAccount(true);
    try {
      await linkQuickCareGuestAccount({
        email: saveEmail,
        password: savePassword,
        fullName: saveName || 'MamaCare Family',
        phone,
        district: result.district || 'Kampala',
        area: result.area || '',
        landmark: 'Saved from Quick Care tracker',
      });
      await refreshAuth();
      setAccountSaved(true);
      showToast('Account saved! You can now open My Bookings.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save account.', 'error');
    } finally {
      setSavingAccount(false);
    }
  };

  const payLabel = result
    ? getTrackingPaymentLabel(result.paymentStatus, result.status, result.paymentRejectionReason)
    : '';
  const isRejected =
    Boolean(result) &&
    (result!.paymentStatus === 'rejected' ||
      (result!.paymentStatus === 'unpaid' && Boolean(result!.paymentRejectionReason)));
  const canUpgradeGuest =
    Boolean(result?.isOwnSession) && Boolean(auth.currentUser?.isAnonymous) && !accountSaved;

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 sm:py-12 space-y-6">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-mc-light-blue px-3 py-1 text-xs font-semibold text-mc-primary">
          <ShieldCheck className="w-3.5 h-3.5 text-mc-soft-blue" />
          <span>Quick Care Tracker</span>
        </span>
        <h1 className="font-display text-[clamp(1.5rem,4vw,2rem)] font-semibold text-mc-primary mt-2">
          Track your Quick Care booking
        </h1>
        <p className="text-[15px] sm:text-sm text-mc-muted mt-1">
          Enter your booking reference code (e.g. <span className="font-mono">MC-4821</span>) and the Ugandan phone number you used.
        </p>
      </div>

      {/* Lookup Form */}
      <form onSubmit={handleSearch} className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="track-code" className="block text-xs font-semibold text-mc-primary mb-1">
              Booking reference code
            </label>
            <input
              id="track-code"
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="MC-4821"
              className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 font-mono text-base sm:text-sm uppercase text-mc-primary"
            />
          </div>
          <div>
            <label htmlFor="track-phone" className="block text-xs font-semibold text-mc-primary mb-1">
              Phone number used
            </label>
            <input
              id="track-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0772123456"
              className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full sm:w-auto min-h-[46px] px-6 rounded-xl bg-mc-primary hover:bg-mc-soft-blue disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
        >
          <Search className="w-4 h-4" />
          <span>{loading ? 'Checking...' : 'Check Booking Status'}</span>
        </button>
      </form>

      {/* No Match */}
      {searched && !loading && !result && (
        <div className="bg-white rounded-2xl border border-mc-border p-6 text-center space-y-2">
          <h2 className="font-display text-lg font-semibold text-mc-primary">No matching booking found</h2>
          <p className="text-sm text-mc-muted">
            Double-check your reference code (like <span className="font-mono">MC-4821</span>) and the exact Ugandan phone number you used when submitting.
          </p>
        </div>
      )}

      {/* Result Card */}
      {result && (
        <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-mc-border">
            <div>
              <p className="font-mono text-xs font-semibold text-mc-soft-blue">{result.referenceCode}</p>
              <h2 className="font-display text-xl font-semibold text-mc-primary mt-0.5">
                {result.serviceTitle}
              </h2>
              <p className="text-sm text-mc-muted mt-0.5">
                {result.date} {result.startTime ? `at ${result.startTime}` : ''} · {result.quantity}{' '}
                {result.quantity === 1 ? 'day/shift' : 'days/shifts'}
              </p>
            </div>
            <div className="sm:text-right shrink-0 tabular-nums">
              <p className="font-mono text-xl font-bold text-mc-primary">{formatUgx(result.totalAmount)}</p>
              <div className="mt-1 flex flex-wrap sm:justify-end gap-1.5">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-mc-light-blue border border-mc-border text-xs font-semibold text-mc-primary capitalize">
                  Booking: {result.status.replace('_', ' ')}
                </span>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-lg border text-xs font-semibold ${
                    isRejected
                      ? 'bg-mc-light-blush border-mc-accent text-mc-primary'
                      : 'bg-mc-bg border-mc-border text-mc-soft-blue'
                  }`}
                >
                  Payment: {payLabel}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-mc-bg rounded-xl border border-mc-border p-4">
            <div>
              <p className="text-xs text-mc-muted">Caregiver assignment</p>
              <p className="font-semibold text-mc-primary mt-0.5">{result.providerName}</p>
            </div>
            <div>
              <p className="text-xs text-mc-muted">Area</p>
              <p className="font-semibold text-mc-primary mt-0.5">
                {result.area}, {result.district}
              </p>
            </div>
          </div>

          {isRejected && result.paymentRejectionReason && (
            <div className="rounded-xl bg-mc-light-blush border border-mc-accent p-4 space-y-1">
              <p className="text-sm font-semibold text-mc-primary">Payment needs attention</p>
              <p className="text-xs text-mc-primary">
                Reason: {result.paymentRejectionReason}
              </p>
            </div>
          )}

          {/* Retry payment on same guest session if rejected */}
          {isRejected && result.isOwnSession && (
            <form onSubmit={handleRetryPayment} className="rounded-xl bg-mc-light-blue border border-mc-border p-4 space-y-3">
              <p className="text-sm font-medium text-mc-primary">
                Send {formatUgx(result.totalAmount)} via MTN/Airtel Money to{' '}
                <strong className="font-mono">{paymentSettings.platformMomoNumber}</strong>{' '}
                (<strong>{paymentSettings.platformMomoName}</strong>), then enter your new transaction ID below.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="retry-net" className="block text-xs font-semibold text-mc-primary mb-1">Network</label>
                  <select
                    id="retry-net"
                    value={network}
                    onChange={(e) => setNetwork(e.target.value === 'Airtel' ? 'Airtel' : 'MTN')}
                    className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm bg-white text-mc-primary"
                  >
                    <option value="MTN">MTN Money</option>
                    <option value="Airtel">Airtel Money</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="retry-phone" className="block text-xs font-semibold text-mc-primary mb-1">Phone paid from</label>
                  <input
                    id="retry-phone"
                    type="tel"
                    required
                    value={payerPhone}
                    onChange={(e) => setPayerPhone(e.target.value)}
                    placeholder="0772123456"
                    className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm bg-white text-mc-primary"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="retry-tx" className="block text-xs font-semibold text-mc-primary mb-1">Transaction ID</label>
                <input
                  id="retry-tx"
                  type="text"
                  required
                  minLength={3}
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  placeholder="e.g. MP260401.1234.A56789"
                  className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm bg-white text-mc-primary"
                />
              </div>
              <button
                type="submit"
                disabled={retryingPay}
                className="min-h-[46px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                {retryingPay ? 'Submitting...' : 'Pay again'}
              </button>
            </form>
          )}

          {result.isOwnSession && (user || accountSaved) && (
            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <Link
                to={`/bookings/${result.bookingId}`}
                className="flex-1 min-h-[46px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold inline-flex items-center justify-center transition-colors"
              >
                Open Full Booking &amp; Receipt
              </Link>
              <Link
                to="/bookings"
                className="min-h-[46px] px-5 rounded-xl border border-mc-border bg-white hover:bg-mc-bg text-mc-primary text-sm font-semibold inline-flex items-center justify-center transition-colors"
              >
                My Bookings
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Save guest account card from tracker */}
      {canUpgradeGuest && (
        <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-mc-soft-blue shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-lg font-semibold text-mc-primary">
                Create account to keep &amp; track your booking
              </h2>
              <p className="text-xs text-mc-muted mt-0.5">
                Link your Quick Care guest session to an email &amp; password so you keep your booking, chat with your caregiver, and print receipts anytime.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveAccount} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="trk-save-name" className="block text-xs font-semibold text-mc-primary mb-1">Full name</label>
              <input
                id="trk-save-name"
                type="text"
                required
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                placeholder="Your full name"
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
              />
            </div>
            <div>
              <label htmlFor="trk-save-email" className="block text-xs font-semibold text-mc-primary mb-1">Email</label>
              <input
                id="trk-save-email"
                type="email"
                required
                value={saveEmail}
                onChange={(e) => setSaveEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
              />
            </div>
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor="trk-save-pass" className="block text-xs font-semibold text-mc-primary">
                  Password (8+ chars)
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-semibold text-mc-soft-blue hover:text-mc-primary hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <PasswordInput
                id="trk-save-pass"
                required
                minLength={8}
                autoComplete="new-password"
                value={savePassword}
                onChange={(e) => setSavePassword(e.target.value)}
                placeholder="Min 8 characters"
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={savingAccount}
                className="min-h-[44px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{savingAccount ? 'Creating account...' : 'Create account'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
