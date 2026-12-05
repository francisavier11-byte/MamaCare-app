import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronDown, FileUp, ShieldAlert, Star, Trash2 } from 'lucide-react';
import { apiDelete, apiGet, apiPost, apiPut, apiUpload, formatDate, formatUgx, resolveApiUrl } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useLookups } from '../context/LookupsContext';
import { useToast } from '../context/ToastContext';
import { BadgeList, type BadgeItem } from '../components/BadgeList';
import { ProviderAvatar } from '../components/CareIllustrations';
import { EarningsDashboardSection, type EarningsResponse } from '../components/EarningsDashboardSection';

interface ProviderMeData {
  profile: {
    provider_type: string;
    services_offered?: string[];
    bio: string | null;
    years_experience: number;
    languages: string;
    district: string;
    service_areas: string;
    photo_key: string | null;
    hourly_rate_ugx: number;
    daily_rate_ugx: number;
    overnight_rate_ugx: number;
    live_in_rate_ugx: number;
    baby_ages_served: string;
    overnight_capable: number;
    live_in_capable: number;
    emergency_capable: number;
    phone_verified: number;
    address_confirmed: number;
    payout_momo_number?: string;
    payout_momo_network?: string;
    verification_status: string;
    agency_name: string | null;
  };
  documents: {
    id: string;
    document_type: string;
    file_name: string;
    verification_status: string;
    rejection_reason: string | null;
    created_at: string;
  }[];
  references: {
    id: string;
    reference_name: string;
    phone_number: string;
    relationship: string;
    verification_status: string;
    notes: string | null;
  }[];
  badges: BadgeItem[];
  services: {
    id: string;
    category_code: string;
    title: string;
    description: string | null;
    rate_ugx: number;
    rate_unit: string;
    is_active: number;
  }[];
  availability: { id: string; slot_date: string; start_time: string; end_time: string; is_booked: number }[];
  reviews: { id: string; rating: number; comment: string; family_name: string; created_at: string }[];
}

type EarningsData = EarningsResponse;

const DOC_TYPES = [
  { code: 'government_id', label: 'Government ID (National ID / Passport)', required: true },
  { code: 'selfie', label: 'Live Selfie (for manual ID match)', required: true },
  { code: 'address_proof', label: 'Address / LC1 or Service-Area Proof', required: false },
  { code: 'cpr_cert', label: 'Infant CPR / First-Aid Certificate (required for newborn roles)', required: false },
  { code: 'professional_license', label: 'Nursing / Midwifery License (required for nurses/midwives)', required: false },
  { code: 'training_cert', label: 'Childcare / Doula Training Certificate', required: false },
  { code: 'police_check', label: 'Police Clearance / Certificate of Good Conduct (optional)', required: false },
];

export function ProviderPortalPage() {
  const { user, refreshAuth } = useAuth();
  const { lookups } = useLookups();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'profile' | 'verification' | 'services' | 'earnings' | 'reviews'>('profile');
  const [navOpen, setNavOpen] = useState(false);
  const [data, setData] = useState<ProviderMeData | null>(null);
  const [earnings, setEarnings] = useState<EarningsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Profile form state
  const [providerType, setProviderType] = useState('nanny');
  const [servicesOffered, setServicesOffered] = useState<string[]>(['nanny']);
  const [bio, setBio] = useState('');
  const [yearsExperience, setYearsExperience] = useState(1);
  const [languages, setLanguages] = useState('English, Luganda');
  const [district, setDistrict] = useState('Kampala');
  const [serviceAreas, setServiceAreas] = useState('');
  const [hourlyRateUgx, setHourlyRateUgx] = useState(15000);
  const [dailyRateUgx, setDailyRateUgx] = useState(60000);
  const [overnightRateUgx, setOvernightRateUgx] = useState(80000);
  const [liveInRateUgx, setLiveInRateUgx] = useState(500000);
  const [babyAgesServed, setBabyAgesServed] = useState('newborn, infant, toddler');
  const [overnightCapable, setOvernightCapable] = useState(false);
  const [liveInCapable, setLiveInCapable] = useState(false);
  const [emergencyCapable, setEmergencyCapable] = useState(false);
  const [payoutMomoNetwork, setPayoutMomoNetwork] = useState<'MTN' | 'Airtel'>('MTN');
  const [payoutMomoNumber, setPayoutMomoNumber] = useState('');

  // Verification uploads
  const [docType, setDocType] = useState('government_id');
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);

  // References
  const [refName, setRefName] = useState('');
  const [refPhone, setRefPhone] = useState('');
  const [refRelation, setRefRelation] = useState('');

  // New Service
  const [svcCategory, setSvcCategory] = useState('nanny');
  const [svcTitle, setSvcTitle] = useState('');
  const [svcDesc, setSvcDesc] = useState('');
  const [svcRate, setSvcRate] = useState(60000);
  const [svcUnit, setSvcUnit] = useState<'hourly' | 'daily' | 'overnight' | 'live_in'>('daily');

  // Availability slot
  const [slotDate, setSlotDate] = useState('');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('17:00');

  const load = useCallback(async () => {
    try {
      const [meRes, earnRes] = await Promise.all([
        apiGet<ProviderMeData>('/api/provider/me'),
        apiGet<EarningsData>('/api/provider/earnings'),
      ]);
      setData(meRes);
      setEarnings(earnRes);
      if (meRes.profile) {
        const p = meRes.profile;
        setProviderType(p.provider_type || 'nanny');
        setServicesOffered(
          p.services_offered && p.services_offered.length > 0
            ? p.services_offered
            : [p.provider_type || 'nanny']
        );
        setSvcCategory(p.provider_type || 'nanny');
        setBio(p.bio || '');
        setYearsExperience(p.years_experience || 0);
        setLanguages(p.languages || 'English');
        setDistrict(p.district || 'Kampala');
        setServiceAreas(p.service_areas || '');
        setHourlyRateUgx(p.hourly_rate_ugx || 0);
        setDailyRateUgx(p.daily_rate_ugx || 0);
        setOvernightRateUgx(p.overnight_rate_ugx || 0);
        setLiveInRateUgx(p.live_in_rate_ugx || 0);
        setBabyAgesServed(p.baby_ages_served || 'newborn, infant, toddler');
        setOvernightCapable(Boolean(p.overnight_capable));
        setLiveInCapable(Boolean(p.live_in_capable));
        setEmergencyCapable(Boolean(p.emergency_capable));
        setPayoutMomoNetwork(p.payout_momo_network === 'Airtel' ? 'Airtel' : 'MTN');
        setPayoutMomoNumber(p.payout_momo_number || '');
      }
      if (user?.phone_number) setPhoneInput(user.phone_number);
    } finally {
      setLoading(false);
    }
  }, [user?.phone_number]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleServiceOffered = (code: string) => {
    setServicesOffered((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code]
    );
  };

  const handleSaveProfile = async (submitForVerification: boolean) => {
    setSaving(true);
    try {
      await apiPut('/api/provider/profile', {
        providerType,
        servicesOffered: servicesOffered.length > 0 ? servicesOffered : [providerType],
        bio,
        yearsExperience,
        languages,
        district,
        serviceAreas,
        hourlyRateUgx,
        dailyRateUgx,
        overnightRateUgx,
        liveInRateUgx,
        babyAgesServed,
        overnightCapable,
        liveInCapable,
        emergencyCapable,
        payoutMomoNetwork,
        payoutMomoNumber,
        addressConfirmed: true,
        submitForVerification,
      });
      showToast(submitForVerification ? 'Profile saved and submitted for verification!' : 'Profile saved.');
      await load();
      await refreshAuth();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    try {
      await apiUpload('/api/provider/photo', form);
      showToast('Profile photo updated.');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Photo upload failed.', 'error');
    }
  };

  const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDoc(true);
    const form = new FormData();
    form.append('file', file);
    form.append('documentType', docType);
    try {
      await apiUpload('/api/provider/documents', form);
      showToast('Document uploaded for admin verification.');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Document upload failed.', 'error');
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  };

  const handleViewDoc = async (docId: string) => {
    try {
      const res = await apiGet<{ url: string }>(`/api/provider/documents/${docId}/signed-url`);
      window.location.assign(resolveApiUrl(res.url));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not open document.', 'error');
    }
  };

  const handleSendOtp = async () => {
    try {
      const res = await apiPost<{ otpSkipped: boolean; message: string }>('/api/auth/phone-otp/send', {
        phoneNumber: phoneInput,
      });
      showToast(res.message);
      if (res.otpSkipped) {
        await load();
      } else {
        setOtpRequested(true);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not verify phone.', 'error');
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/api/auth/phone-otp/verify', { phoneNumber: phoneInput, code: otpCode });
      showToast('Phone number verified.');
      setOtpRequested(false);
      setOtpCode('');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Incorrect code.', 'error');
    }
  };

  const handleAddReference = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/api/provider/references', {
        referenceName: refName,
        phoneNumber: refPhone,
        relationship: refRelation,
      });
      setRefName('');
      setRefPhone('');
      setRefRelation('');
      showToast('Reference added.');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add reference.', 'error');
    }
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/api/provider/services', {
        categoryCode: svcCategory,
        title: svcTitle,
        description: svcDesc,
        rateUgx: svcRate,
        rateUnit: svcUnit,
        overnightAvailable: overnightCapable,
        liveInAvailable: liveInCapable,
        emergencyAvailable: emergencyCapable,
      });
      setSvcTitle('');
      setSvcDesc('');
      showToast('Service added.');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add service.', 'error');
    }
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/api/provider/availability', { slotDate, startTime, endTime });
      showToast('Availability slot added.');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add slot.', 'error');
    }
  };

  if (loading || !data) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="h-64 rounded-2xl bg-white border border-mc-border animate-pulse" />
      </div>
    );
  }

  const isVerified = user?.is_verified === 1 && data.profile.verification_status === 'approved';
  const feeEnabled = lookups?.platform.verificationFeeEnabled;
  const feeAmount = lookups?.platform.verificationFeeUgx || 30000;

  const navItems: { id: typeof tab; label: string }[] = [
    { id: 'profile', label: 'Profile & Rates' },
    { id: 'verification', label: 'Verification & Docs' },
    { id: 'services', label: 'Services & Calendar' },
    { id: 'earnings', label: 'My earnings' },
    { id: 'reviews', label: 'Badges & Reviews' },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-5 py-8 sm:py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-[clamp(1.5rem,4vw,1.875rem)] font-semibold text-mc-primary">
            Provider Dashboard
          </h1>
          <p className="text-[15px] sm:text-sm text-mc-muted mt-1 break-words">
            {user?.full_name} · Verification status:{' '}
            <span className="font-semibold capitalize text-mc-soft-blue">
              {data.profile.verification_status}
            </span>
          </p>
        </div>
        <Link
          to="/bookings"
          className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold inline-flex items-center justify-center shrink-0 transition-colors"
        >
          Booking Requests
        </Link>
      </div>

      {/* Unverified Banner */}
      {!isVerified && (
        <div role="status" className="rounded-2xl bg-mc-light-blush border border-mc-accent p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-mc-accent shrink-0 mt-0.5" />
          <div className="text-[15px] sm:text-sm text-mc-primary min-w-0 break-words">
            <p className="font-semibold">You&apos;ll start receiving bookings once your profile is verified.</p>
            <p className="mt-0.5">
              Complete your profile, upload your Government ID, live selfie, any required CPR/nursing certificates, and add two references.
              {feeEnabled
                ? ` Verification fee: ${formatUgx(feeAmount)}.`
                : ' Early provider verification is currently free.'}
            </p>
          </div>
        </div>
      )}

      {/* Dashboard Sidebar (collapsible drawer on phones/tablets) + Main Content */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        <aside className="w-full lg:w-64 shrink-0">
          {/* Mobile & Tablet Collapsible Navigation Drawer */}
          <div className="lg:hidden bg-white border border-mc-border rounded-2xl p-2">
            <button
              type="button"
              onClick={() => setNavOpen((prev) => !prev)}
              aria-expanded={navOpen}
              className="w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between text-base font-semibold text-mc-primary hover:bg-mc-bg"
            >
              <span>{navItems.find((item) => item.id === tab)?.label}</span>
              <ChevronDown className={`w-5 h-5 text-mc-muted transition-transform ${navOpen ? 'rotate-180' : ''}`} />
            </button>
            {navOpen && (
              <nav className="mt-2 pt-2 border-t border-mc-border space-y-1">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setNavOpen(false);
                    }}
                    className={`w-full min-h-[44px] px-3.5 rounded-xl text-left text-[15px] font-medium transition-colors ${
                      tab === item.id ? 'bg-mc-primary text-white' : 'text-mc-muted hover:bg-mc-bg'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </nav>
            )}
          </div>

          {/* Desktop Sidebar Navigation */}
          <nav className="hidden lg:block bg-white border border-mc-border rounded-2xl p-2.5 space-y-1 sticky top-20">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full min-h-[44px] px-3.5 rounded-xl text-left text-sm font-medium transition-colors ${
                  tab === item.id ? 'bg-mc-primary text-white' : 'text-mc-muted hover:bg-mc-bg'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </aside>

        <div className="w-full flex-1 min-w-0 space-y-6">
          {/* Tab 1: Profile & Onboarding Wizard */}
          {tab === 'profile' && (
            <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-mc-border">
            <ProviderAvatar
              photoUrl={
                data.profile.photo_key
                  ? data.profile.photo_key.startsWith('data:') || data.profile.photo_key.startsWith('http')
                    ? data.profile.photo_key
                    : `/api/files/public/${data.profile.photo_key}`
                  : null
              }
              name={user?.full_name || 'Provider'}
              size="lg"
            />
            <div>
              <h2 className="font-display text-lg font-semibold text-mc-primary">Profile Photo</h2>
              <p className="text-xs text-mc-muted mt-0.5">Clear smiling photo (JPG or PNG, max 5 MB)</p>
              <label className="mt-2 min-h-[44px] px-4 rounded-xl border border-mc-border inline-flex items-center gap-2 text-xs font-semibold text-mc-primary cursor-pointer hover:bg-mc-light-blue transition-colors">
                <FileUp className="w-4 h-4" />
                <span>Upload Photo</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoUpload} className="sr-only" />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pv-type" className="block text-sm font-medium text-mc-primary mb-1">Primary care role</label>
              <select
                id="pv-type"
                value={providerType}
                onChange={(e) => setProviderType(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base bg-white text-mc-primary"
              >
                {lookups?.serviceCategories.map((c) => (
                  <option key={c.code} value={c.code}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pv-exp" className="block text-sm font-medium text-mc-primary mb-1">Years of experience</label>
              <input
                id="pv-exp"
                type="number"
                min={0}
                max={50}
                value={yearsExperience}
                onChange={(e) => setYearsExperience(Number(e.target.value))}
                className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base text-mc-primary"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pv-dist" className="block text-sm font-medium text-mc-primary mb-1">Primary district</label>
              <select
                id="pv-dist"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base bg-white text-mc-primary"
              >
                {lookups?.districts.map((d) => (
                  <option key={d.code} value={d.code}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pv-areas" className="block text-sm font-medium text-mc-primary mb-1">Areas you serve</label>
              <input
                id="pv-areas"
                type="text"
                value={serviceAreas}
                onChange={(e) => setServiceAreas(e.target.value)}
                placeholder="e.g. Ntinda, Kololo, Kira, Najjera"
                className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base text-mc-primary"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pv-lang" className="block text-sm font-medium text-mc-primary mb-1">Languages spoken</label>
              <input
                id="pv-lang"
                type="text"
                value={languages}
                onChange={(e) => setLanguages(e.target.value)}
                placeholder="English, Luganda, Runyankole"
                className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base text-mc-primary"
              />
            </div>
            <div>
              <label htmlFor="pv-ages" className="block text-sm font-medium text-mc-primary mb-1">Baby/child ages served</label>
              <input
                id="pv-ages"
                type="text"
                value={babyAgesServed}
                onChange={(e) => setBabyAgesServed(e.target.value)}
                placeholder="newborn, infant, toddler"
                className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base text-mc-primary"
              />
            </div>
          </div>

          <div>
            <label htmlFor="pv-bio" className="block text-sm font-medium text-mc-primary mb-1">About your care experience (min 20 chars)</label>
            <textarea
              id="pv-bio"
              rows={4}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Describe your newborn, postpartum, or childcare experience, training, and approach with mothers and babies."
              className="w-full rounded-xl border border-mc-border p-3 text-base sm:text-sm text-mc-primary"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="pv-hr" className="block text-xs font-medium text-mc-primary mb-1">Hourly rate (UGX)</label>
              <input
                id="pv-hr"
                type="number"
                value={hourlyRateUgx}
                onChange={(e) => setHourlyRateUgx(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
              />
            </div>
            <div>
              <label htmlFor="pv-dy" className="block text-xs font-medium text-mc-primary mb-1">Daily rate (UGX)</label>
              <input
                id="pv-dy"
                type="number"
                value={dailyRateUgx}
                onChange={(e) => setDailyRateUgx(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
              />
            </div>
            <div>
              <label htmlFor="pv-on" className="block text-xs font-medium text-mc-primary mb-1">Overnight rate (UGX)</label>
              <input
                id="pv-on"
                type="number"
                value={overnightRateUgx}
                onChange={(e) => setOvernightRateUgx(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
              />
            </div>
            <div>
              <label htmlFor="pv-li" className="block text-xs font-medium text-mc-primary mb-1">Live-in / mo (UGX)</label>
              <input
                id="pv-li"
                type="number"
                value={liveInRateUgx}
                onChange={(e) => setLiveInRateUgx(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 sm:gap-5 pt-1 text-[15px] sm:text-sm text-mc-primary">
            <label className="min-h-[44px] inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={overnightCapable} onChange={(e) => setOvernightCapable(e.target.checked)} className="w-5 h-5 accent-mc-primary" />
              <span>Available for overnight care</span>
            </label>
            <label className="min-h-[44px] inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={liveInCapable} onChange={(e) => setLiveInCapable(e.target.checked)} className="w-5 h-5 accent-mc-primary" />
              <span>Available for live-in care</span>
            </label>
            <label className="min-h-[44px] inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={emergencyCapable} onChange={(e) => setEmergencyCapable(e.target.checked)} className="w-5 h-5 accent-mc-primary" />
              <span>Available for short-notice emergency cover</span>
            </label>
          </div>

          <fieldset className="pt-2 border-t border-mc-border space-y-2.5">
            <legend className="text-sm font-medium text-mc-primary">Services offered</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {lookups?.serviceCategories.map((c) => {
                const checked = servicesOffered.includes(c.code);
                return (
                  <label
                    key={c.code}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm inline-flex items-center gap-2 cursor-pointer transition-colors ${
                      checked ? 'border-mc-primary bg-mc-light-blue text-mc-primary font-medium' : 'border-mc-border text-mc-muted hover:bg-mc-bg'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleServiceOffered(c.code)}
                      className="w-4 h-4 accent-mc-primary shrink-0"
                    />
                    <span>{c.name}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="pt-2 border-t border-mc-border space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-mc-primary">Payout Mobile Money Details (Private)</h3>
              <p className="text-xs text-mc-muted mt-0.5">
                Used only for booking payouts. Never displayed on your public caregiver profile.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="pv-momo-net" className="block text-sm font-medium text-mc-primary mb-1">MoMo network</label>
                <select
                  id="pv-momo-net"
                  value={payoutMomoNetwork}
                  onChange={(e) => setPayoutMomoNetwork(e.target.value === 'Airtel' ? 'Airtel' : 'MTN')}
                  className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base bg-white text-mc-primary"
                >
                  <option value="MTN">MTN MoMo</option>
                  <option value="Airtel">Airtel Money</option>
                </select>
              </div>
              <div>
                <label htmlFor="pv-momo-num" className="block text-sm font-medium text-mc-primary mb-1">Payout MoMo number</label>
                <input
                  id="pv-momo-num"
                  type="tel"
                  value={payoutMomoNumber}
                  onChange={(e) => setPayoutMomoNumber(e.target.value)}
                  placeholder="0772123456 or +256772123456"
                  className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base text-mc-primary"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap gap-3 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveProfile(false)}
              className="w-full sm:w-auto min-h-[48px] px-5 rounded-xl border border-mc-border text-mc-primary hover:bg-mc-light-blue text-sm font-semibold transition-colors"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveProfile(true)}
              className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold transition-colors"
            >
              {saving ? 'Saving...' : 'Save & Submit for Verification'}
            </button>
          </div>
        </div>
      )}

      {/* Tab 2: Verification Uploads & References */}
      {tab === 'verification' && (
        <div className="space-y-6">
          {/* Phone Verification */}
          <section className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-mc-primary">1. Phone Verification</h2>
              {data.profile.phone_verified === 1 && (
                <span className="text-xs font-semibold text-mc-soft-blue inline-flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" /> Confirmed
                </span>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+256772123456"
                className="w-full sm:flex-1 min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
              />
              <button
                type="button"
                onClick={handleSendOtp}
                className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold transition-colors"
              >
                Verify Phone
              </button>
            </div>
            {otpRequested && (
              <form onSubmit={handleVerifyOtp} className="flex flex-col sm:flex-row gap-2 pt-2">
                <input
                  type="text"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="6-digit SMS code"
                  className="w-full sm:flex-1 min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
                />
                <button type="submit" className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold transition-colors">
                  Confirm Code
                </button>
              </form>
            )}
          </section>

          {/* Document Uploads */}
          <section className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-mc-primary">2. Private Verification Documents</h2>
              <p className="text-xs text-mc-muted mt-0.5">
                Stored in private storage (PDF, JPG, or PNG, max 5 MB). Only admins view these via short-lived signed links.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="w-full sm:flex-1 min-h-[48px] rounded-xl border border-mc-border px-3 text-base sm:text-sm bg-white text-mc-primary"
              >
                {DOC_TYPES.map((dt) => (
                  <option key={dt.code} value={dt.code}>{dt.label}</option>
                ))}
              </select>
              <label className="w-full sm:w-auto min-h-[48px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 transition-colors">
                <FileUp className="w-4 h-4" />
                <span>{uploadingDoc ? 'Uploading...' : 'Upload Document'}</span>
                <input type="file" accept="application/pdf,image/jpeg,image/png" onChange={handleDocUpload} className="sr-only" />
              </label>
            </div>

            {data.documents.length === 0 ? (
              <p className="text-[15px] sm:text-sm text-mc-muted">No documents uploaded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {data.documents.map((doc) => (
                  <div key={doc.id} className="rounded-xl border border-mc-border bg-mc-bg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-mc-primary capitalize break-words">
                        {doc.document_type.replace(/_/g, ' ')} — <span className="font-normal text-mc-muted break-all">{doc.file_name}</span>
                      </p>
                      {doc.rejection_reason && (
                        <p className="text-xs text-mc-primary bg-mc-light-blush border border-mc-accent rounded px-2 py-0.5 inline-block mt-1 break-words">Admin reason: {doc.rejection_reason}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`text-xs font-semibold capitalize ${
                          doc.verification_status === 'approved'
                            ? 'text-mc-soft-blue'
                            : doc.verification_status === 'rejected'
                              ? 'text-mc-primary'
                              : 'text-mc-muted'
                        }`}
                      >
                        {doc.verification_status}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleViewDoc(doc.id)}
                        className="min-h-[44px] px-2 text-xs font-semibold text-mc-soft-blue hover:text-mc-primary underline inline-flex items-center"
                      >
                        Preview
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* References */}
          <section className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-mc-primary">3. Two References</h2>
              <p className="text-xs text-mc-muted mt-0.5">Provide at least two previous employers or community references.</p>
            </div>

            <form onSubmit={handleAddReference} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={refName}
                onChange={(e) => setRefName(e.target.value)}
                placeholder="Reference full name"
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
              />
              <input
                type="tel"
                required
                value={refPhone}
                onChange={(e) => setRefPhone(e.target.value)}
                placeholder="Phone (+256...)"
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
              />
              <input
                type="text"
                required
                value={refRelation}
                onChange={(e) => setRefRelation(e.target.value)}
                placeholder="Relationship (e.g. Former employer)"
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
              />
              <button type="submit" className="w-full min-h-[44px] rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold transition-colors">
                Add Reference
              </button>
            </form>

            <div className="space-y-2">
              {data.references.map((r) => (
                <div key={r.id} className="rounded-xl border border-mc-border p-3 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0 break-words">
                    <p className="font-semibold text-mc-primary">{r.reference_name} · {r.phone_number}</p>
                    <p className="text-xs text-mc-muted">{r.relationship} · Status: <span className="capitalize font-semibold">{r.verification_status}</span></p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiDelete(`/api/provider/references/${r.id}`);
                      await load();
                    }}
                    aria-label="Remove reference"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center text-mc-primary hover:bg-mc-light-blush rounded-xl shrink-0 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Tab 3: Services & Availability Calendar */}
      {tab === 'services' && (
        <div className="space-y-6">
          <section className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-mc-primary">Bookable Services</h2>
            <form onSubmit={handleAddService} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={svcCategory}
                onChange={(e) => setSvcCategory(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm bg-white text-mc-primary"
              >
                {lookups?.serviceCategories.map((c) => (
                  <option key={c.code} value={c.code}>{c.name}</option>
                ))}
              </select>
              <input
                type="text"
                required
                value={svcTitle}
                onChange={(e) => setSvcTitle(e.target.value)}
                placeholder="Service title (e.g. Full-day Newborn Care)"
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
              />
              <input
                type="number"
                required
                min={5000}
                value={svcRate}
                onChange={(e) => setSvcRate(Number(e.target.value))}
                placeholder="Rate in UGX"
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
              />
              <select
                value={svcUnit}
                onChange={(e) => setSvcUnit(e.target.value as typeof svcUnit)}
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm bg-white text-mc-primary"
              >
                <option value="hourly">Per hour</option>
                <option value="daily">Per day</option>
                <option value="overnight">Per night</option>
                <option value="live_in">Per month (live-in)</option>
              </select>
              <input
                type="text"
                value={svcDesc}
                onChange={(e) => setSvcDesc(e.target.value)}
                placeholder="Brief description of what is included"
                className="w-full sm:col-span-2 min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
              />
              <button type="submit" className="w-full sm:col-span-2 min-h-[48px] rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold transition-colors">
                Add Service Package
              </button>
            </form>

            <div className="space-y-2 pt-2">
              {data.services.filter((s) => s.is_active === 1).map((s) => (
                <div key={s.id} className="rounded-xl border border-mc-border bg-mc-bg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                  <div className="min-w-0 break-words">
                    <p className="font-semibold text-mc-primary">{s.title}</p>
                    <p className="text-xs text-mc-muted font-mono tabular-nums">{formatUgx(s.rate_ugx)} / {s.rate_unit}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiDelete(`/api/provider/services/${s.id}`);
                      await load();
                    }}
                    className="min-h-[44px] px-3 self-start sm:self-center text-xs font-semibold text-mc-primary hover:bg-mc-light-blush rounded-xl transition-colors"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-mc-primary">Availability Calendar</h2>
            <form onSubmit={handleAddSlot} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="date"
                required
                value={slotDate}
                onChange={(e) => setSlotDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
              />
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
              />
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
              />
              <button type="submit" className="w-full min-h-[44px] rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold transition-colors">
                Add Slot
              </button>
            </form>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {data.availability.map((slot) => (
                <div key={slot.id} className="rounded-xl border border-mc-border p-3 flex items-center justify-between gap-2 text-sm text-mc-primary">
                  <span className="min-w-0 break-words">{formatDate(slot.slot_date)} · {slot.start_time}–{slot.end_time}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiDelete(`/api/provider/availability/${slot.id}`);
                      await load();
                    }}
                    className="min-h-[44px] px-3 text-xs font-semibold text-mc-primary hover:bg-mc-light-blush rounded-xl shrink-0 transition-colors"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Tab 4: My earnings */}
      {tab === 'earnings' && earnings && <EarningsDashboardSection earnings={earnings} />}

      {/* Tab 5: Badges & Reviews */}
      {tab === 'reviews' && (
        <div className="space-y-6">
          <section className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-3">
            <h2 className="font-display text-lg font-semibold text-mc-primary">Verification Badges Earned</h2>
            {data.badges.length === 0 ? (
              <p className="text-[15px] sm:text-sm text-mc-muted">Badges appear here as MamaCare admins verify your documents and references.</p>
            ) : (
              <BadgeList badges={data.badges} />
            )}
          </section>

          <section className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-3">
            <h2 className="font-display text-lg font-semibold text-mc-primary">Reviews Received</h2>
            {data.reviews.length === 0 ? (
              <p className="text-[15px] sm:text-sm text-mc-muted">No family reviews yet.</p>
            ) : (
              <div className="space-y-3">
                {data.reviews.map((r) => (
                  <div key={r.id} className="border-b border-mc-border pb-3 last:border-0">
                    <p className="text-sm font-semibold text-mc-primary">{r.family_name}</p>
                    <p className="text-xs font-semibold text-mc-primary inline-flex items-center gap-1 mt-0.5">
                      <Star className="w-3.5 h-3.5 text-mc-gold fill-mc-gold" /> {r.rating}/5
                    </p>
                    <p className="text-[15px] sm:text-sm text-mc-muted mt-1 break-words">{r.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
        </div>
      </div>
    </div>
  );
}
