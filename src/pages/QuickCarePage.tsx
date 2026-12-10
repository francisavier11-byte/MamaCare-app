import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Lock,
  LocateFixed,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Upload,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLookups } from '../context/LookupsContext';
import { useToast } from '../context/ToastContext';
import { formatUgx } from '../lib/api';
import { PasswordInput } from '../components/PasswordInput';
import {
  auth,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_PLATFORM_SETTINGS,
  isValidEmail,
  normalizeUgPhone,
  SERVICE_CATEGORIES,
  UGANDA_DISTRICTS,
  type MomoNetwork,
  type PaymentSettings,
} from '../lib/firebase';
import { getPaymentSettings } from '../lib/payments';
import {
  isNiraApiConfigured,
  isValidNin,
  maskNin,
  normalizeNin,
  verifyNIN,
  type NinVerificationStatus,
} from '../lib/nira';
import {
  checkNinAlreadyVerified,
  checkNinVerificationLimits,
  checkQuickCareDailyLimit,
  ensureAnonymousAuth,
  fetchQuickCareCaregiverById,
  fetchQuickCareMatchingCaregivers,
  linkQuickCareGuestAccount,
  prepareVerificationFileForUpload,
  QUICK_CARE_SERVICES,
  recordNinVerificationAttempt,
  submitQuickCareBooking,
  type PreparedVerificationFile,
  type QuickCareCaregiverMatch,
  type QuickCareServiceCode,
  type QuickCareSubmitResult,
} from '../lib/quickCare';
import { ProviderAvatar } from '../components/CareIllustrations';

const STEP_LABELS = [
  'Care needed',
  'Your details',
  'Location',
  'Verification',
  'Caregiver',
  'Pay',
] as const;

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function QuickCarePage() {
  const { user, refreshAuth } = useAuth();
  const { lookups } = useLookups();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const preselectedProviderId = (searchParams.get('providerId') || '').trim();

  const whatsappNumber =
    lookups?.platform.whatsappSupportNumber || DEFAULT_PLATFORM_SETTINGS.whatsappSupportNumber;
  const cleanWhatsapp = whatsappNumber.replace(/[^\d]/g, '');
  const whatsappHref = cleanWhatsapp
    ? `https://wa.me/${cleanWhatsapp}?text=${encodeURIComponent(
        'Hello MamaCare Uganda support, I need help with Quick Care NIN verification.'
      )}`
    : null;

  const today = new Date().toISOString().slice(0, 10);
  const [step, setStep] = useState(1);

  // Step 1: Care needed
  const [serviceCode, setServiceCode] = useState<QuickCareServiceCode>('nanny');
  const [date, setDate] = useState(today);
  const [startTime, setStartTime] = useState('08:00');
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');

  // Step 2: Details
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [checkingLimit, setCheckingLimit] = useState(false);

  // Step 3: Location
  const [district, setDistrict] = useState('Kampala');
  const [area, setArea] = useState('');
  const [landmark, setLandmark] = useState('');
  const [gpsLat, setGpsLat] = useState<number | null>(null);
  const [gpsLng, setGpsLng] = useState<number | null>(null);
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState('');

  // Step 4: Verification & Safety Consents
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [safetyConsentsAccepted, setSafetyConsentsAccepted] = useState(false);
  const [photoFile, setPhotoFile] = useState<PreparedVerificationFile | null>(null);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const photoPreviewRef = useRef<string | null>(null);

  const [nin, setNin] = useState('');
  const [ninMaskedLocked, setNinMaskedLocked] = useState(false);
  const [ninStatus, setNinStatus] = useState<NinVerificationStatus>('not_verified');
  const [ninVerifiedName, setNinVerifiedName] = useState<string | null>(null);
  const [ninMessage, setNinMessage] = useState('');
  const [ninValidationError, setNinValidationError] = useState('');
  const [ninAlreadyVerified, setNinAlreadyVerified] = useState(false);
  const [ninRateLimited, setNinRateLimited] = useState(false);

  // Step 5: Caregiver matching
  const [preselectedCaregiver, setPreselectedCaregiver] = useState<QuickCareCaregiverMatch | null>(null);
  const [caregivers, setCaregivers] = useState<QuickCareCaregiverMatch[]>([]);
  const [loadingCaregivers, setLoadingCaregivers] = useState(false);
  const [selectedCaregiverId, setSelectedCaregiverId] = useState<string>('auto');

  // Step 6: Manual MoMo payment
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(DEFAULT_PAYMENT_SETTINGS);
  const [network, setNetwork] = useState<MomoNetwork>('MTN');
  const [payerPhone, setPayerPhone] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Post-submit state
  const [submitted, setSubmitted] = useState<QuickCareSubmitResult | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Guest account upgrade (linkWithCredential)
  const [saveEmail, setSaveEmail] = useState('');
  const [savePassword, setSavePassword] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);
  const [accountSaved, setAccountSaved] = useState(false);

  // Silent background anonymous sign-in + payment settings fetch + optional preselected caregiver
  useEffect(() => {
    void ensureAnonymousAuth().catch(() => undefined);
    void getPaymentSettings().then(setPaymentSettings).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!preselectedProviderId) return;
    let active = true;
    void fetchQuickCareCaregiverById(preselectedProviderId)
      .then((cg) => {
        if (!active || !cg) return;
        setPreselectedCaregiver(cg);
        setSelectedCaregiverId(cg.id);
        if (cg.district) setDistrict(cg.district);
        const matchingSvc = QUICK_CARE_SERVICES.find((s) => s.code === cg.providerType);
        if (matchingSvc) setServiceCode(matchingSvc.code);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [preselectedProviderId]);

  // Pre-fill if signed in
  useEffect(() => {
    if (user) {
      setFullName((prev) => prev || user.full_name || '');
      setPhone((prev) => prev || user.phone_number || '');
      setEmail((prev) => prev || user.email || '');
      setPayerPhone((prev) => prev || user.phone_number || '');
    }
  }, [user]);

  // Revoke preview ObjectURL on unmount
  useEffect(() => {
    return () => {
      if (photoPreviewRef.current) URL.revokeObjectURL(photoPreviewRef.current);
    };
  }, []);

  const selectedService = useMemo(
    () => QUICK_CARE_SERVICES.find((s) => s.code === serviceCode) || QUICK_CARE_SERVICES[0],
    [serviceCode]
  );

  const combinedCaregivers = useMemo(() => {
    if (!preselectedCaregiver) return caregivers;
    if (caregivers.some((c) => c.id === preselectedCaregiver.id)) return caregivers;
    return [preselectedCaregiver, ...caregivers];
  }, [caregivers, preselectedCaregiver]);

  const selectedCaregiver = useMemo(
    () =>
      selectedCaregiverId === 'auto'
        ? null
        : combinedCaregivers.find((c) => c.id === selectedCaregiverId) || null,
    [combinedCaregivers, selectedCaregiverId]
  );

  const unitPrice = selectedCaregiver ? selectedCaregiver.unitPriceUgx : selectedService.defaultRateUgx;
  const careSubtotal = Math.round(unitPrice * Math.max(1, quantity));
  const configuredVerificationFee = Math.max(
    0,
    Math.round(paymentSettings.verificationFee ?? DEFAULT_PAYMENT_SETTINGS.verificationFee)
  );
  const effectiveVerificationFee = ninAlreadyVerified ? 0 : configuredVerificationFee;
  const totalAmount = careSubtotal + effectiveVerificationFee;

  const areaSuggestions = useMemo(
    () => UGANDA_DISTRICTS.find((d) => d.name === district)?.areas || [],
    [district]
  );

  // Load matching verified caregivers whenever reaching Step 5
  useEffect(() => {
    if (step !== 5) return;
    let active = true;
    setLoadingCaregivers(true);
    void fetchQuickCareMatchingCaregivers(serviceCode, district, area)
      .then((list) => {
        if (!active) return;
        setCaregivers(list);
      })
      .catch(() => {
        if (active) setCaregivers([]);
      })
      .finally(() => {
        if (active) setLoadingCaregivers(false);
      });
    return () => {
      active = false;
    };
  }, [step, serviceCode, district, area]);

  const handleUseLocation = () => {
    setGpsError('');
    if (!navigator.geolocation) {
      setGpsError('Location is not supported by your browser. Please type your area and landmark above.');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLat(Number(pos.coords.latitude.toFixed(6)));
        setGpsLng(Number(pos.coords.longitude.toFixed(6)));
        setGpsAccuracyMeters(Math.round(pos.coords.accuracy));
        setLocatingGps(false);
        showToast('Current GPS coordinates attached for MamaCare verification.');
      },
      (err) => {
        setLocatingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError('Location permission was declined. You can still book using your area and landmark.');
        } else {
          setGpsError('Could not detect GPS location right now. Please enter your area and landmark.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handleFileSelect = async (file: File | undefined) => {
    if (!file) return;
    if (!consentAccepted || !safetyConsentsAccepted) {
      showToast('Please tick both consent boxes before uploading your profile photo.', 'error');
      return;
    }
    setProcessingPhoto(true);
    try {
      const prepared = await prepareVerificationFileForUpload(file);
      if (photoPreviewRef.current) URL.revokeObjectURL(photoPreviewRef.current);
      photoPreviewRef.current = prepared.previewUrl;
      setPhotoFile(prepared);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not process file.', 'error');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleVerifyNin = async () => {
    if (!consentAccepted || !safetyConsentsAccepted) {
      showToast('Please accept both consent boxes above before verifying your NIN.', 'error');
      return;
    }
    const cleanNin = normalizeNin(nin);
    if (!isValidNin(cleanNin)) {
      setNinValidationError('Please enter a valid 14-character NIN using only letters and numbers (no spaces).');
      return;
    }
    const normPhone = normalizeUgPhone(phone);
    if (!normPhone) {
      setNinValidationError('Enter a valid Ugandan phone number in Step 2.');
      return;
    }
    setNinValidationError('');
    setNinRateLimited(false);
    setNinMaskedLocked(true);
    setNinStatus('verifying');
    setNinMessage('Verifying…');

    try {
      const alreadyVerified = await checkNinAlreadyVerified(cleanNin);
      if (alreadyVerified) {
        setNinAlreadyVerified(true);
        setNinStatus('verified');
        setNinMessage('NIN verified ✓');
        showToast('This NIN is already verified — verification fee waived (UGX 0).');
        return;
      }

      if (isNiraApiConfigured()) {
        const limitStatus = await checkNinVerificationLimits(normPhone, cleanNin);
        if (!limitStatus.allowed) {
          setNinRateLimited(true);
          setNinStatus('failed');
          setNinVerifiedName(null);
          setNinMessage('Too many attempts — please contact WhatsApp Support');
          showToast('Too many attempts — please contact WhatsApp Support', 'error');
          return;
        }
        await recordNinVerificationAttempt(normPhone, cleanNin);
      }

      const result = await verifyNIN(cleanNin);
      setNinAlreadyVerified(false);
      setNinStatus(result.status);
      setNinVerifiedName(result.fullName);
      setNinMessage(result.message);
      if (result.status === 'failed') {
        showToast(result.message || 'Verification failed — check your NIN and try again.', 'error');
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Verification failed — check your NIN and try again';
      if (msg.includes('Too many attempts')) {
        setNinRateLimited(true);
        setNinMessage('Too many attempts — please contact WhatsApp Support');
        showToast('Too many attempts — please contact WhatsApp Support', 'error');
      } else {
        setNinMessage(msg);
      }
      setNinStatus('failed');
      setNinVerifiedName(null);
    }
  };

  const handleResetNin = () => {
    setNin('');
    setNinMaskedLocked(false);
    setNinStatus('not_verified');
    setNinVerifiedName(null);
    setNinMessage('');
    setNinValidationError('');
    setNinAlreadyVerified(false);
    setNinRateLimited(false);
  };

  const handleNextStep = async () => {
    if (step === 1) {
      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        showToast('Please select a valid care date.', 'error');
        return;
      }
      if (quantity < 1 || quantity > 90) {
        showToast('Days/shifts must be between 1 and 90.', 'error');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (fullName.trim().length < 2) {
        showToast('Please enter your full name.', 'error');
        return;
      }
      const normPhone = normalizeUgPhone(phone);
      if (!normPhone) {
        showToast('Enter a valid Ugandan phone number (07XXXXXXXX or +2567XXXXXXXX).', 'error');
        return;
      }
      if (email.trim() && !isValidEmail(email)) {
        showToast('Please enter a valid email address or leave email blank.', 'error');
        return;
      }
      setCheckingLimit(true);
      try {
        const limitCheck = await checkQuickCareDailyLimit(normPhone);
        if (limitCheck.currentCount >= 3 || limitCheck.uidCurrentCount >= 3) {
          showToast(
            'Daily limit of 3 Quick Care booking attempts reached today. Track an existing booking instead.',
            'error'
          );
          return;
        }
        setPayerPhone((prev) => prev || phone);
        setSaveEmail((prev) => prev || email.trim());
        setStep(3);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not verify phone details.', 'error');
      } finally {
        setCheckingLimit(false);
      }
      return;
    }

    if (step === 3) {
      if (area.trim().length < 2 || landmark.trim().length < 2) {
        showToast('Please enter both your area/village and nearest landmark.', 'error');
        return;
      }
      setStep(4);
      return;
    }

    if (step === 4) {
      if (!consentAccepted || !safetyConsentsAccepted) {
        showToast('Please accept both safety and verification consent checkboxes to continue.', 'error');
        return;
      }
      if (!photoFile) {
        showToast('Please upload your profile photo.', 'error');
        return;
      }
      if (!isValidNin(nin)) {
        setNinValidationError('Please enter a valid 14-character NIN using only letters and numbers (no spaces).');
        showToast('Please enter your 14-character NIN.', 'error');
        return;
      }
      if (ninStatus !== 'verified' && ninStatus !== 'pending_verification') {
        showToast(
          ninStatus === 'failed'
            ? 'Verification failed — please check your NIN and retry verification.'
            : 'Please verify your NIN before continuing.',
          'error'
        );
        return;
      }
      setNinMaskedLocked(true);
      setStep(5);
      return;
    }

    if (step === 5) {
      setStep(6);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoFile || !isValidNin(nin) || (ninStatus !== 'verified' && ninStatus !== 'pending_verification')) {
      showToast('Missing profile photo or NIN verification. Please complete Step 4.', 'error');
      setStep(4);
      return;
    }
    setSubmitting(true);
    try {
      const result = await submitQuickCareBooking({
        serviceCode,
        date,
        startTime,
        quantity,
        notes,
        fullName,
        phone,
        email,
        district,
        area,
        landmark,
        gpsLat,
        gpsLng,
        gpsAccuracyMeters,
        consentAccepted,
        safetyConsentsAccepted,
        photoFile,
        nin,
        ninVerificationStatus: ninStatus === 'verified' ? 'verified' : 'pending_verification',
        ninVerifiedName,
        selectedCaregiver,
        payerPhone: payerPhone || phone,
        network,
        transactionId,
      });
      setSubmitted(result);
      setSaveEmail((prev) => prev || email.trim());
      showToast(`Quick Care request ${result.referenceCode} submitted!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not complete Quick Care booking.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitted) return;
    setSavingAccount(true);
    try {
      await linkQuickCareGuestAccount({
        email: saveEmail,
        password: savePassword,
        fullName,
        phone: submitted.normalizedPhone,
        district,
        area,
        landmark,
      });
      await refreshAuth();
      setAccountSaved(true);
      showToast('Account saved! Your Quick Care booking is now in My Bookings.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save account.', 'error');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleCopyCode = async () => {
    if (!submitted) return;
    try {
      await navigator.clipboard.writeText(submitted.referenceCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      showToast(`Your reference code is ${submitted.referenceCode}`);
    }
  };

  // Post-submit Confirmation Screen
  if (submitted) {
    const canUpgradeAccount = Boolean(auth.currentUser?.isAnonymous) && !accountSaved;
    return (
      <div className="max-w-3xl mx-auto px-4 py-8 sm:py-12 space-y-6">
        <div className="bg-white rounded-2xl border border-mc-border p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-full bg-mc-light-blue text-mc-primary flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-mc-light-blush border border-mc-accent text-xs font-semibold text-mc-primary">
                Quick Care Submitted
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-mc-primary mt-2">
                We&apos;ve received your booking!
              </h1>
              <p className="text-[15px] sm:text-sm font-medium text-mc-primary mt-1">
                Save this number. Create an account any time to track your booking.
              </p>
              <p className="text-xs text-mc-muted mt-0.5">
                We&apos;ll also reach out on{' '}
                <strong className="text-mc-primary font-mono">{submitted.normalizedPhone}</strong> once verified.
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-mc-light-blue border border-mc-border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-mc-soft-blue">
                Booking Reference Code
              </p>
              <p className="font-mono text-3xl sm:text-4xl font-bold text-mc-primary tracking-wider mt-1">
                {submitted.referenceCode}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="min-h-[44px] px-4 rounded-xl bg-white border border-mc-border hover:border-mc-soft-blue text-mc-primary text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {copiedCode ? <Check className="w-4 h-4 text-mc-soft-blue" /> : <Copy className="w-4 h-4" />}
              <span>{copiedCode ? 'Copied' : 'Copy code'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-mc-bg rounded-xl border border-mc-border p-4">
            <div>
              <p className="text-xs text-mc-muted">Care service</p>
              <p className="font-semibold text-mc-primary">{selectedService.label}</p>
              <p className="text-xs text-mc-muted mt-0.5">
                {date} at {startTime} · {quantity} {quantity === 1 ? 'day/shift' : 'days/shifts'}
              </p>
            </div>
            <div>
              <p className="text-xs text-mc-muted">Caregiver &amp; Amount</p>
              <p className="font-semibold text-mc-primary">{submitted.providerName}</p>
              <p className="font-mono text-xs font-semibold text-mc-soft-blue mt-0.5 tabular-nums">
                {formatUgx(submitted.totalAmount)} · Awaiting MoMo confirmation
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <Link
              to={`/track?code=${encodeURIComponent(submitted.referenceCode)}`}
              className="flex-1 min-h-[48px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold inline-flex items-center justify-center transition-colors"
            >
              Track Booking Status
            </Link>
            {(accountSaved || user) && (
              <Link
                to={`/bookings/${submitted.bookingId}`}
                className="flex-1 min-h-[48px] px-5 rounded-xl border border-mc-border bg-white hover:bg-mc-light-blue text-mc-primary text-sm font-semibold inline-flex items-center justify-center transition-colors"
              >
                Open My Booking
              </Link>
            )}
          </div>
        </div>

        {/* Optional Password Upgrade Card */}
        {canUpgradeAccount && (
          <div className="bg-white rounded-2xl border border-mc-border p-6 sm:p-8 space-y-4">
            <div className="flex items-start gap-3">
              <Lock className="w-5 h-5 text-mc-soft-blue shrink-0 mt-0.5" />
              <div>
                <h2 className="font-display text-xl font-semibold text-mc-primary">
                  Create account
                </h2>
                <p className="text-sm text-mc-muted mt-0.5">
                  Link your guest booking to an email and password so you keep this booking, track updates anytime, chat with your caregiver, and download receipts.
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveAccount} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="qc-save-email" className="block text-xs font-semibold text-mc-primary mb-1">
                  Email address
                </label>
                <input
                  id="qc-save-email"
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
                  <label htmlFor="qc-save-password" className="block text-xs font-semibold text-mc-primary">
                    Create password (min 8 chars)
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-semibold text-mc-soft-blue hover:text-mc-primary hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <PasswordInput
                  id="qc-save-password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={savePassword}
                  onChange={(e) => setSavePassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={savingAccount}
                  className="w-full sm:w-auto min-h-[46px] px-6 rounded-xl bg-mc-primary hover:bg-mc-soft-blue disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  {savingAccount ? 'Creating account...' : 'Create account'}
                </button>
              </div>
            </form>
          </div>
        )}

        {accountSaved && (
          <div className="bg-mc-light-blue rounded-2xl border border-mc-soft-blue p-5 text-sm text-mc-primary flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-semibold">Your MamaCare account is saved!</p>
              <p className="text-xs text-mc-muted">
                Your booking {submitted.referenceCode} is linked to your dashboard.
              </p>
            </div>
            <Link
              to="/bookings"
              className="min-h-[44px] px-4 rounded-xl bg-mc-primary text-white text-sm font-semibold inline-flex items-center justify-center"
            >
              Go to My Bookings
            </Link>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 sm:py-10 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-mc-light-blush px-3 py-1 text-xs font-semibold text-mc-primary">
            <Sparkles className="w-3.5 h-3.5 text-mc-accent" />
            <span>Quick Care · No sign-up needed</span>
          </div>
          <h1 className="font-display text-[clamp(1.5rem,4vw,2rem)] font-semibold text-mc-primary mt-2">
            Book verified care fast
          </h1>
          <p className="text-[15px] sm:text-sm text-mc-muted mt-0.5">
            Need care today or this week? Complete these 6 short steps and pay with Mobile Money.
          </p>
        </div>
        <Link
          to="/track"
          className="min-h-[44px] px-4 rounded-xl border border-mc-border bg-white hover:bg-mc-light-blue text-sm font-medium text-mc-primary inline-flex items-center justify-center shrink-0 transition-colors"
        >
          Already booked? Track status
        </Link>
      </div>

      {preselectedCaregiver && (
        <div className="rounded-2xl bg-mc-light-blue border border-mc-soft-blue/40 px-4 py-3 flex items-center gap-3 text-sm text-mc-primary">
          <ProviderAvatar photoUrl={preselectedCaregiver.photoUrl} name={preselectedCaregiver.fullName} size="sm" />
          <div className="min-w-0">
            <p className="font-semibold truncate">Booking {preselectedCaregiver.fullName} without an account</p>
            <p className="text-xs text-mc-muted">
              Pre-selected from caregiver profile · {formatUgx(preselectedCaregiver.unitPriceUgx)} / day (you can change in Step 5)
            </p>
          </div>
        </div>
      )}

      {/* Stepper */}
      <nav aria-label="Quick Care steps" className="bg-white rounded-2xl border border-mc-border p-3 sm:p-4">
        <ol className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {STEP_LABELS.map((label, idx) => {
            const num = idx + 1;
            const isCurrent = step === num;
            const isDone = step > num;
            return (
              <li key={label}>
                <button
                  type="button"
                  disabled={!isDone}
                  onClick={() => {
                    if (isDone) setStep(num);
                  }}
                  className={`w-full rounded-xl p-2 text-left transition-colors ${
                    isCurrent
                      ? 'bg-mc-primary text-white'
                      : isDone
                        ? 'bg-mc-light-blue text-mc-primary hover:bg-mc-soft-blue/20 cursor-pointer'
                        : 'bg-mc-bg text-mc-muted cursor-default'
                  }`}
                >
                  <span className="block text-[11px] font-mono font-bold">
                    {isDone ? '✓' : `0${num}`}
                  </span>
                  <span className="block text-xs font-semibold truncate">{label}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Main Step Card */}
      <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-8 space-y-6">
        {/* STEP 1: CARE NEEDED */}
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-xl font-semibold text-mc-primary">1. What care do you need?</h2>
              <p className="text-sm text-mc-muted mt-0.5">Choose the service type, date, start time, and number of days or shifts.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {QUICK_CARE_SERVICES.map((svc) => {
                const active = serviceCode === svc.code;
                return (
                  <button
                    key={svc.code}
                    type="button"
                    onClick={() => setServiceCode(svc.code)}
                    className={`text-left rounded-2xl border p-4 transition-colors space-y-1.5 ${
                      active
                        ? 'border-mc-primary bg-mc-light-blue'
                        : 'border-mc-border bg-white hover:border-mc-soft-blue'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-base font-semibold text-mc-primary">{svc.label}</span>
                      {active && <Check className="w-4 h-4 text-mc-primary shrink-0" />}
                    </div>
                    <p className="text-xs text-mc-muted leading-relaxed">{svc.subtitle}</p>
                    <p className="font-mono text-xs font-semibold text-mc-soft-blue pt-1">
                      From {formatUgx(svc.defaultRateUgx)} / day
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="qc-date" className="block text-xs font-semibold text-mc-primary mb-1">
                  Start date
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-mc-muted absolute left-3 top-3.5 pointer-events-none" />
                  <input
                    id="qc-date"
                    type="date"
                    min={today}
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-mc-border pl-9 pr-3 text-base sm:text-sm text-mc-primary"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="qc-time" className="block text-xs font-semibold text-mc-primary mb-1">
                  Start time
                </label>
                <div className="relative">
                  <Clock className="w-4 h-4 text-mc-muted absolute left-3 top-3.5 pointer-events-none" />
                  <input
                    id="qc-time"
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-mc-border pl-9 pr-3 text-base sm:text-sm text-mc-primary"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="qc-qty" className="block text-xs font-semibold text-mc-primary mb-1">
                  Number of days / shifts
                </label>
                <input
                  id="qc-qty"
                  type="number"
                  min={1}
                  max={90}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Math.min(90, Number(e.target.value) || 1)))}
                  className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
                />
              </div>
            </div>

            <div>
              <label htmlFor="qc-notes" className="block text-xs font-semibold text-mc-primary mb-1">
                Short note (child age, special routines, urgent instructions)
              </label>
              <textarea
                id="qc-notes"
                rows={3}
                maxLength={1500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Baby is 4 months old, needs daytime feeding and nap care while I rest."
                className="w-full rounded-xl border border-mc-border p-3 text-base sm:text-sm text-mc-primary"
              />
            </div>
          </div>
        )}

        {/* STEP 2: YOUR DETAILS */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-xl font-semibold text-mc-primary">2. Your details</h2>
              <p className="text-sm text-mc-muted mt-0.5">
                So we can call you to confirm and coordinate your caregiver.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="qc-name" className="block text-xs font-semibold text-mc-primary mb-1">
                  Full name
                </label>
                <input
                  id="qc-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Sarah Namukasa"
                  className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
                />
              </div>
              <div>
                <label htmlFor="qc-phone" className="block text-xs font-semibold text-mc-primary mb-1">
                  Ugandan phone number
                </label>
                <input
                  id="qc-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0772123456"
                  className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
                />
                <p className="text-xs text-mc-muted mt-1">Format: 07XXXXXXXX or +2567XXXXXXXX</p>
              </div>
              <div>
                <label htmlFor="qc-email" className="block text-xs font-semibold text-mc-primary mb-1">
                  Email (optional)
                </label>
                <input
                  id="qc-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="sarah@example.com"
                  className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: LOCATION */}
        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-xl font-semibold text-mc-primary">3. Where should care take place?</h2>
              <p className="text-sm text-mc-muted mt-0.5">
                Only shared with MamaCare admins and your confirmed caregiver.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="qc-district" className="block text-xs font-semibold text-mc-primary mb-1">
                  District
                </label>
                <select
                  id="qc-district"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm bg-white text-mc-primary"
                >
                  {UGANDA_DISTRICTS.map((d) => (
                    <option key={d.code} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="qc-area" className="block text-xs font-semibold text-mc-primary mb-1">
                  Area / Village
                </label>
                <input
                  id="qc-area"
                  type="text"
                  list="qc-area-suggestions"
                  required
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="e.g. Ntinda, Kololo, Kira..."
                  className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
                />
                <datalist id="qc-area-suggestions">
                  {areaSuggestions.map((a) => (
                    <option key={a} value={a} />
                  ))}
                </datalist>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="qc-landmark" className="block text-xs font-semibold text-mc-primary mb-1">
                  Nearest landmark or gate directions
                </label>
                <input
                  id="qc-landmark"
                  type="text"
                  required
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="e.g. Near Capital Shoppers Ntinda, blue gate opposite Shell"
                  className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
                />
              </div>
            </div>

            <div className="rounded-xl bg-mc-bg border border-mc-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-mc-primary flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-mc-soft-blue" />
                  <span>Optional GPS pin</span>
                </p>
                <p className="text-xs text-mc-muted">
                  {gpsLat !== null && gpsLng !== null
                    ? `Attached: ${gpsLat}, ${gpsLng}${gpsAccuracyMeters ? ` (±${gpsAccuracyMeters}m)` : ''}`
                    : 'Helps our team confirm your exact neighbourhood quickly.'}
                </p>
                {gpsError && <p className="text-xs text-mc-accent font-medium">{gpsError}</p>}
              </div>
              <button
                type="button"
                disabled={locatingGps}
                onClick={handleUseLocation}
                className="min-h-[44px] px-4 rounded-xl border border-mc-border bg-white hover:bg-mc-light-blue text-mc-primary text-xs font-semibold inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
              >
                <LocateFixed className="w-4 h-4 text-mc-soft-blue" />
                <span>{locatingGps ? 'Detecting...' : gpsLat !== null ? 'Refresh GPS' : 'Use my current location'}</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: VERIFICATION & SAFETY CONSENTS */}
        {step === 4 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-xl font-semibold text-mc-primary">4. Safety consents &amp; verification</h2>
              <p className="text-sm text-mc-muted mt-0.5">
                Accept our family safety rules, then upload a clear profile photo and verify your Ugandan National Identification Number (NIN).
              </p>
            </div>

            <div className="rounded-xl bg-mc-light-blue border border-mc-soft-blue/40 p-4 space-y-3">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={safetyConsentsAccepted}
                  onChange={(e) => setSafetyConsentsAccepted(e.target.checked)}
                  className="w-5 h-5 mt-0.5 accent-mc-primary shrink-0"
                />
                <span className="text-sm text-mc-primary leading-relaxed">
                  I accept MamaCare&apos;s Terms &amp; Family Safety Rules: I will provide accurate booking details, never ask caregivers for unqualified medical tasks, and respect agreed hours and Mobile Money payment rules.
                </span>
              </label>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  className="w-5 h-5 mt-0.5 accent-mc-primary shrink-0"
                />
                <span className="text-sm text-mc-primary leading-relaxed">
                  I agree that MamaCare may use my NIN to verify my identity through NIRA, and store my NIN and profile photo to keep caregivers safe. Only MamaCare admins can see them.
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Profile photo upload */}
              <div className={`rounded-2xl border border-mc-border p-4 space-y-3 ${!(consentAccepted && safetyConsentsAccepted) ? 'opacity-60' : ''}`}>
                <div>
                  <p className="text-sm font-semibold text-mc-primary">Profile photo (selfie)</p>
                  <p className="text-xs text-mc-muted">JPG or PNG · compressed under 500KB</p>
                </div>

                <label
                  className={`min-h-[48px] px-4 rounded-xl border border-dashed border-mc-soft-blue bg-mc-bg hover:bg-mc-light-blue text-mc-primary text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                    consentAccepted && safetyConsentsAccepted ? 'cursor-pointer' : 'cursor-not-allowed'
                  }`}
                >
                  <Upload className="w-4 h-4 text-mc-soft-blue" />
                  <span>{processingPhoto ? 'Compressing...' : photoFile ? 'Replace profile photo' : 'Upload profile photo'}</span>
                  <input
                    type="file"
                    disabled={!(consentAccepted && safetyConsentsAccepted) || processingPhoto}
                    accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                    className="sr-only"
                    onChange={(e) => {
                      void handleFileSelect(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>

                {photoFile && (
                  <div className="rounded-xl border border-mc-border bg-mc-bg p-3 space-y-2">
                    {photoFile.previewUrl && (
                      <img
                        src={photoFile.previewUrl}
                        alt="Profile photo preview"
                        className="w-full h-36 object-cover rounded-lg border border-mc-border"
                      />
                    )}
                    <p className="text-[11px] text-mc-muted truncate">
                      {photoFile.fileName} · {formatFileSize(photoFile.compressedSize)} (under 500KB)
                    </p>
                  </div>
                )}
              </div>

              {/* NIN entry & verification */}
              <div className={`rounded-2xl border border-mc-border p-4 space-y-3 ${!(consentAccepted && safetyConsentsAccepted) ? 'opacity-60' : ''}`}>
                <div>
                  <label htmlFor="qc-nin" className="block text-sm font-semibold text-mc-primary">
                    National Identification Number (NIN)
                  </label>
                  <p className="text-xs text-mc-muted">14 letters &amp; numbers · no spaces</p>
                </div>

                {ninMaskedLocked && nin ? (
                  <div className="min-h-[44px] rounded-xl border border-mc-border bg-mc-bg px-3 flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-mc-primary tracking-wider">
                      {maskNin(nin)}
                    </span>
                    <button
                      type="button"
                      disabled={ninStatus === 'verifying'}
                      onClick={handleResetNin}
                      className="text-xs font-semibold text-mc-soft-blue hover:text-mc-primary disabled:opacity-50"
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <input
                    id="qc-nin"
                    type="text"
                    inputMode="text"
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={14}
                    disabled={!(consentAccepted && safetyConsentsAccepted) || ninStatus === 'verifying'}
                    value={nin}
                    onChange={(e) => {
                      const clean = normalizeNin(e.target.value);
                      setNin(clean);
                      setNinValidationError('');
                      setNinAlreadyVerified(false);
                      setNinRateLimited(false);
                      if (ninStatus !== 'not_verified') {
                        setNinStatus('not_verified');
                        setNinVerifiedName(null);
                        setNinMessage('');
                      }
                      if (clean.length === 14) {
                        setNinMaskedLocked(true);
                      }
                    }}
                    onBlur={() => {
                      if (nin.length > 0) setNinMaskedLocked(true);
                    }}
                    placeholder="e.g. CM90012345ABCD"
                    className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 font-mono text-base sm:text-sm uppercase text-mc-primary"
                  />
                )}

                {ninValidationError && (
                  <p className="text-xs font-medium text-mc-accent flex items-start gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{ninValidationError}</span>
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!(consentAccepted && safetyConsentsAccepted) || ninStatus === 'verifying' || ninRateLimited}
                    onClick={() => void handleVerifyNin()}
                    className="w-full min-h-[44px] px-4 rounded-xl bg-mc-primary hover:bg-mc-soft-blue disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    {ninStatus === 'failed' && !ninRateLimited ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry NIN verification — {formatUgx(configuredVerificationFee)}</span>
                      </>
                    ) : ninStatus === 'verifying' ? (
                      <span>Verifying…</span>
                    ) : ninAlreadyVerified ? (
                      <span>NIN verified ✓ — UGX 0</span>
                    ) : (
                      <span>Verify NIN — {formatUgx(configuredVerificationFee)}</span>
                    )}
                  </button>
                </div>

                {/* Status line under field */}
                <div className="pt-0.5">
                  {ninStatus === 'not_verified' && (
                    <p className="text-xs text-mc-muted">Status: Not verified</p>
                  )}
                  {ninStatus === 'verifying' && (
                    <p className="text-xs font-medium text-mc-soft-blue">Status: Verifying…</p>
                  )}
                  {ninStatus === 'verified' && (
                    <div className="rounded-lg bg-mc-light-blue border border-mc-soft-blue/40 px-3 py-2 text-xs font-semibold text-mc-soft-blue">
                      NIN verified ✓
                      {ninVerifiedName ? ` · ${ninVerifiedName}` : ''}
                      {ninAlreadyVerified ? ' (previously verified · UGX 0 fee)' : ''}
                    </div>
                  )}
                  {ninStatus === 'pending_verification' && (
                    <div className="rounded-lg bg-mc-light-blue border border-mc-soft-blue/40 px-3 py-2 text-xs font-medium text-mc-soft-blue">
                      We&apos;ll verify your NIN shortly
                    </div>
                  )}
                  {ninStatus === 'failed' && (
                    <div className="rounded-lg bg-mc-light-blush border border-mc-accent px-3 py-2 text-xs font-medium text-mc-primary">
                      {ninRateLimited ? (
                        <span>
                          Too many attempts — please contact{' '}
                          {whatsappHref ? (
                            <a
                              href={whatsappHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-mc-soft-blue hover:text-mc-primary underline"
                            >
                              WhatsApp Support
                            </a>
                          ) : (
                            'WhatsApp Support'
                          )}
                        </span>
                      ) : (
                        ninMessage || 'Verification failed — check your NIN and try again'
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-mc-muted">
              <ShieldCheck className="w-4 h-4 text-mc-soft-blue shrink-0" />
              <span>Your profile photo is compressed under 500KB and your NIN and photo are stored privately so only MamaCare admins can view them.</span>
            </div>
          </div>
        )}

        {/* STEP 5: CHOOSE CAREGIVER */}
        {step === 5 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-xl font-semibold text-mc-primary">5. Choose a caregiver</h2>
              <p className="text-sm text-mc-muted mt-0.5">
                Pick a verified caregiver near {area || district}, or let MamaCare assign the best match right away.
              </p>
            </div>

            {/* Let MamaCare assign option */}
            <button
              type="button"
              onClick={() => setSelectedCaregiverId('auto')}
              className={`w-full text-left rounded-2xl border p-4 sm:p-5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                selectedCaregiverId === 'auto'
                  ? 'border-mc-primary bg-mc-light-blue'
                  : 'border-mc-border bg-white hover:border-mc-soft-blue'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-mc-primary text-white flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-display text-base font-semibold text-mc-primary">
                    Let MamaCare assign the best available caregiver
                  </p>
                  <p className="text-xs text-mc-muted mt-0.5">
                    Recommended for urgent requests — our team matches and confirms the closest verified {selectedService.label.toLowerCase()}.
                  </p>
                </div>
              </div>
              <div className="sm:text-right shrink-0 tabular-nums">
                <p className="font-mono text-sm font-bold text-mc-primary">
                  {formatUgx(selectedService.defaultRateUgx)} / day
                </p>
                {selectedCaregiverId === 'auto' && (
                  <span className="inline-block text-[11px] font-semibold text-mc-soft-blue">Selected</span>
                )}
              </div>
            </button>

            {loadingCaregivers ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[1, 2].map((n) => (
                  <div key={n} className="h-28 rounded-2xl bg-mc-bg border border-mc-border animate-pulse" />
                ))}
              </div>
            ) : combinedCaregivers.length === 0 ? (
              <div className="rounded-xl bg-mc-bg border border-mc-border p-4 text-sm text-mc-muted">
                No verified caregivers are showing directly for that exact filter right now — keep &ldquo;Let MamaCare assign the best available caregiver&rdquo; selected and our team will match you manually.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {combinedCaregivers.map((cg) => {
                  const active = selectedCaregiverId === cg.id;
                  return (
                    <button
                      key={cg.id}
                      type="button"
                      onClick={() => setSelectedCaregiverId(cg.id)}
                      className={`text-left rounded-2xl border p-4 transition-colors flex items-start gap-3 ${
                        active
                          ? 'border-mc-primary bg-mc-light-blue'
                          : 'border-mc-border bg-white hover:border-mc-soft-blue'
                      }`}
                    >
                      <ProviderAvatar photoUrl={cg.photoUrl} name={cg.fullName} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold text-sm text-mc-primary truncate">{cg.fullName}</p>
                          <span className="font-mono text-xs font-bold text-mc-primary shrink-0 tabular-nums">
                            {formatUgx(cg.unitPriceUgx)}
                          </span>
                        </div>
                        <p className="text-xs text-mc-muted mt-0.5">
                          {cg.accountType === 'agency'
                            ? 'Verified Care Agency'
                            : SERVICE_CATEGORIES.find((c) => c.code === cg.providerType)?.name ||
                              QUICK_CARE_SERVICES.find((s) => s.code === cg.providerType)?.label ||
                              cg.providerType.replace(/_/g, ' ')}{' '}
                          · {cg.district}
                        </p>
                        {cg.serviceAreas && (
                          <p className="text-[11px] text-mc-muted truncate mt-0.5">{cg.serviceAreas}</p>
                        )}
                        <div className="mt-1.5 flex items-center gap-2 text-[11px] text-mc-soft-blue font-semibold">
                          <span>ID Verified</span>
                          {cg.reviewCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-mc-primary">
                              <Star className="w-3 h-3 text-mc-gold fill-mc-gold" />
                              {cg.averageRating.toFixed(1)} ({cg.reviewCount})
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* STEP 6: PAY */}
        {step === 6 && (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <h2 className="font-display text-xl font-semibold text-mc-primary">6. Complete Mobile Money payment</h2>
              <p className="text-sm text-mc-muted mt-0.5">
                Review your summary, send Mobile Money, and enter your transaction ID below.
              </p>
            </div>

            {/* Summary */}
            <div className="rounded-xl bg-mc-bg border border-mc-border p-4 space-y-2 text-sm tabular-nums">
              <div className="flex justify-between gap-2">
                <span className="text-mc-muted">Service</span>
                <span className="font-semibold text-mc-primary">{selectedService.label}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-mc-muted">Schedule</span>
                <span className="font-medium text-mc-primary">
                  {date} at {startTime} · {quantity} {quantity === 1 ? 'day/shift' : 'days/shifts'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-mc-muted">Location</span>
                <span className="font-medium text-mc-primary text-right">
                  {area}, {district}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-mc-muted">Caregiver</span>
                <span className="font-medium text-mc-primary text-right">
                  {selectedCaregiver ? selectedCaregiver.fullName : 'MamaCare assigns best match'}
                </span>
              </div>
              <div className="flex justify-between gap-2 pt-2 border-t border-mc-border">
                <span className="text-mc-muted">
                  Care subtotal ({quantity} {quantity === 1 ? 'day/shift' : 'days/shifts'})
                </span>
                <span className="font-medium text-mc-primary font-mono">{formatUgx(careSubtotal)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-mc-muted">
                  NIN verification fee{effectiveVerificationFee === 0 ? ' (already verified)' : ''}
                </span>
                <span className="font-medium text-mc-primary font-mono">
                  {formatUgx(effectiveVerificationFee)}
                </span>
              </div>
              <div className="pt-2 border-t border-mc-border flex justify-between gap-2 text-base">
                <span className="font-semibold text-mc-primary">Total</span>
                <span className="font-mono font-bold text-mc-primary">{formatUgx(totalAmount)}</span>
              </div>
            </div>

            {/* Manual MoMo instructions */}
            <div className="rounded-xl bg-mc-light-blue border border-mc-border p-4 space-y-3">
              <p className="text-sm font-medium text-mc-primary leading-relaxed">
                Send {formatUgx(totalAmount)} via MTN/Airtel Money to{' '}
                <strong className="font-mono">{paymentSettings.platformMomoNumber}</strong>{' '}
                (<strong>{paymentSettings.platformMomoName}</strong>), then enter your transaction ID below.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="qc-network" className="block text-xs font-semibold text-mc-primary mb-1">
                    Network
                  </label>
                  <select
                    id="qc-network"
                    value={network}
                    onChange={(e) => setNetwork(e.target.value === 'Airtel' ? 'Airtel' : 'MTN')}
                    className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm bg-white text-mc-primary"
                  >
                    <option value="MTN">MTN Money</option>
                    <option value="Airtel">Airtel Money</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="qc-payer-phone" className="block text-xs font-semibold text-mc-primary mb-1">
                    Phone number paid from
                  </label>
                  <input
                    id="qc-payer-phone"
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
                <label htmlFor="qc-txid" className="block text-xs font-semibold text-mc-primary mb-1">
                  Transaction ID
                </label>
                <input
                  id="qc-txid"
                  type="text"
                  required
                  minLength={3}
                  maxLength={120}
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  placeholder="e.g. MP260401.1234.A56789"
                  className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm bg-white text-mc-primary"
                />
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-mc-border">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep(5)}
                className="min-h-[48px] px-5 rounded-xl border border-mc-border bg-white hover:bg-mc-bg text-mc-primary text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[48px] px-7 rounded-xl bg-mc-primary hover:bg-mc-soft-blue disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center transition-colors"
              >
                {submitting ? 'Submitting Quick Care...' : `Submit & Pay ${formatUgx(totalAmount)}`}
              </button>
            </div>
          </form>
        )}

        {/* Navigation buttons for steps 1–5 */}
        {step < 6 && (
          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-mc-border">
            <div className="flex items-center gap-3">
              {step > 1 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.max(1, s - 1))}
                  className="min-h-[48px] px-5 rounded-xl border border-mc-border bg-white hover:bg-mc-bg text-mc-primary text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
              )}
              <div className="text-xs text-mc-muted tabular-nums">
                Total ({quantity} {quantity === 1 ? 'day/shift' : 'days/shifts'}):{' '}
                <strong className="font-mono text-sm text-mc-primary">{formatUgx(totalAmount)}</strong>
              </div>
            </div>

            <button
              type="button"
              disabled={checkingLimit}
              onClick={() => void handleNextStep()}
              className="min-h-[48px] px-7 rounded-xl bg-mc-primary hover:bg-mc-soft-blue disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <span>{checkingLimit ? 'Checking...' : 'Continue'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
