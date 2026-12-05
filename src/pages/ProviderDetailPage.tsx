import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, Calendar, Clock, ShieldAlert, Star } from 'lucide-react';
import { apiGet, apiPost, formatDate, formatUgx } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useLookups } from '../context/LookupsContext';
import { useToast } from '../context/ToastContext';
import { BadgeList, type BadgeItem } from '../components/BadgeList';
import { ProviderAvatar } from '../components/CareIllustrations';

interface ProviderDetailResponse {
  provider: {
    id: string;
    full_name: string;
    is_verified: boolean;
    provider_type: string;
    category: { code: string; name: string; scope_of_practice: string } | null;
    bio: string | null;
    years_experience: number;
    languages: string;
    district: string;
    service_areas: string;
    photo_url: string | null;
    hourly_rate_ugx: number;
    daily_rate_ugx: number;
    overnight_rate_ugx: number;
    live_in_rate_ugx: number;
    baby_ages_served: string;
    overnight_capable: boolean;
    live_in_capable: boolean;
    emergency_capable: boolean;
    average_rating: number;
    review_count: number;
    completed_bookings_count: number;
    agency_name: string | null;
    badges: BadgeItem[];
    services: {
      id: string;
      category_code: string;
      category_name: string;
      title: string;
      description: string | null;
      rate_ugx: number;
      rate_unit: string;
      overnight_available: number;
      live_in_available: number;
      emergency_available: number;
    }[];
    availability: { id: string; slot_date: string; start_time: string; end_time: string }[];
    reviews: { id: string; rating: number; comment: string; created_at: string; family_name: string }[];
  };
}

export function ProviderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { lookups } = useLookups();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [data, setData] = useState<ProviderDetailResponse['provider'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Booking request state
  const [serviceId, setServiceId] = useState('');
  const [bookingType, setBookingType] = useState<'daytime' | 'overnight' | 'live_in' | 'emergency'>('daytime');
  const [careDate, setCareDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Safety report modal state
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Profile accuracy or conduct concern');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSaving, setReportSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await apiGet<ProviderDetailResponse>(`/api/providers/${id}`);
        if (active) {
          setData(res.provider);
          if (res.provider.services.length > 0) {
            setServiceId(res.provider.services[0].id);
          }
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Provider not found.');
      } finally {
        if (active) setLoading(false);
      }
    };
    if (id) void load();
    return () => {
      active = false;
    };
  }, [id]);

  const selectedService = data?.services.find((s) => s.id === serviceId);
  const commissionPct = lookups?.paymentSettings?.commissionPercent ?? lookups?.platform.commissionRatePercent ?? 15;

  const computeEstimate = () => {
    if (!selectedService || !careDate) return null;
    const qty = Math.max(1, Math.floor(Number(quantity) || 1));
    const unitPrice = Math.max(0, Math.round(Number(selectedService.rate_ugx || 0)));
    const total = Math.round(unitPrice * qty);
    const fee = Math.round((total * commissionPct) / 100);
    return { unitPrice, qty, total, fee, providerEarnings: total - fee };
  };

  const estimate = computeEstimate();

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !serviceId) return;
    setSubmitting(true);
    try {
      const qty = Math.max(1, Math.floor(Number(quantity) || 1));
      const res = await apiPost<{ id: string }>('/api/bookings', {
        providerId: data.id,
        serviceId,
        date: careDate,
        quantity: qty,
        bookingType,
        notes,
      });
      showToast('Booking request sent!');
      navigate(`/bookings/${res.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send booking request.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setReportSaving(true);
    try {
      await apiPost('/api/reports', {
        targetUserId: data.id,
        reason: reportReason,
        details: reportDetails,
      });
      showToast('Safety report submitted to MamaCare admins.');
      setReportOpen(false);
      setReportDetails('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not submit report.', 'error');
    } finally {
      setReportSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="h-64 rounded-2xl bg-white border border-mc-border animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center">
        <div className="bg-white rounded-2xl border border-mc-border p-8">
          <h1 className="font-display text-2xl font-semibold text-mc-primary">Provider unavailable</h1>
          <p className="mt-2 text-sm text-mc-muted">{error || 'This provider profile cannot be viewed.'}</p>
          <Link
            to="/browse"
            className="mt-5 min-h-[44px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold inline-flex items-center"
          >
            Back to Browse Providers
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 sm:py-8 space-y-6">
      <Link to="/browse" className="min-h-[44px] inline-flex items-center text-sm font-medium text-mc-soft-blue hover:text-mc-primary hover:underline">
        ← Back to all verified providers
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Main Profile */}
        <div className="lg:col-span-7 space-y-6 min-w-0">
          <section className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5 min-w-0">
              <ProviderAvatar photoUrl={data.photo_url} name={data.full_name} size="lg" />
              <div className="space-y-1 min-w-0 flex-1">
                <h1 className="font-display text-[clamp(1.5rem,4vw,1.875rem)] font-semibold text-mc-primary break-words">
                  {data.full_name}
                </h1>
                <p className="text-[15px] sm:text-sm text-mc-muted break-words">
                  {data.category?.name || data.provider_type} · {data.district} · {data.years_experience} years experience
                </p>
                <p className="text-[15px] sm:text-sm text-mc-muted break-words">
                  Languages: {data.languages} · Areas: {data.service_areas || data.district}
                </p>
                {data.agency_name && (
                  <p className="text-sm font-medium text-mc-soft-blue">Affiliated agency: {data.agency_name}</p>
                )}
                <div className="flex items-center gap-2 pt-1 text-sm text-mc-primary tabular-nums">
                  <Star className="w-4 h-4 text-mc-gold fill-mc-gold shrink-0" />
                  <span>
                    {data.review_count > 0
                      ? `${data.average_rating.toFixed(1)} average (${data.review_count} reviews · ${data.completed_bookings_count} completed)`
                      : 'Verified provider · No reviews yet'}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-mc-border">
              <h2 className="text-xs font-semibold tracking-wide text-mc-muted mb-2">
                Verification Badges (click any badge to read details)
              </h2>
              <BadgeList badges={data.badges} />
            </div>

            <div className="pt-4 border-t border-mc-border">
              <h2 className="font-display text-lg font-semibold text-mc-primary">About</h2>
              <p className="mt-2 text-base text-mc-muted leading-relaxed whitespace-pre-line">
                {data.bio || 'No biography provided yet.'}
              </p>
            </div>

            {/* Medical Scope of Practice Notice */}
            <div className="rounded-xl bg-mc-light-blush border border-mc-accent p-4 flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-mc-accent shrink-0 mt-0.5" />
              <div className="text-sm text-mc-muted leading-relaxed">
                <p className="font-semibold text-mc-primary">Scope of practice rule</p>
                <p className="mt-0.5 text-mc-primary">
                  No provider may offer diagnosis, prescriptions or medical treatment unless they are a verified licensed nurse or midwife.
                </p>
                {data.category?.scope_of_practice && (
                  <p className="mt-1 text-xs text-mc-muted">{data.category.scope_of_practice}</p>
                )}
              </div>
            </div>
          </section>

          {/* Services & Rates */}
          <section className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-xl font-semibold text-mc-primary">Services &amp; Rates</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[15px] sm:text-sm border-b border-mc-border pb-4 tabular-nums">
              {data.hourly_rate_ugx > 0 && <p>Hourly: <span className="font-mono font-semibold">{formatUgx(data.hourly_rate_ugx)}</span></p>}
              {data.daily_rate_ugx > 0 && <p>Daily: <span className="font-mono font-semibold">{formatUgx(data.daily_rate_ugx)}</span></p>}
              {data.overnight_rate_ugx > 0 && <p>Overnight: <span className="font-mono font-semibold">{formatUgx(data.overnight_rate_ugx)}</span></p>}
              {data.live_in_rate_ugx > 0 && <p>Live-in (monthly): <span className="font-mono font-semibold">{formatUgx(data.live_in_rate_ugx)}</span></p>}
            </div>

            {data.services.length === 0 ? (
              <p className="text-[15px] sm:text-sm text-mc-muted">No individual service packages listed yet.</p>
            ) : (
              <div className="space-y-3">
                {data.services.map((s) => (
                  <div key={s.id} className="rounded-xl border border-mc-border bg-mc-light-blue p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-4">
                    <div className="min-w-0">
                      <p className="font-semibold text-mc-primary break-words">{s.title}</p>
                      <p className="text-xs text-mc-muted mt-0.5">{s.category_name} · {s.rate_unit}</p>
                      {s.description && <p className="text-[15px] sm:text-sm text-mc-muted mt-1 break-words">{s.description}</p>}
                    </div>
                    <p className="font-mono text-sm font-semibold text-mc-primary whitespace-nowrap tabular-nums shrink-0">
                      {formatUgx(s.rate_ugx)}/{s.rate_unit}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Availability Summary */}
          <section className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-3">
            <h2 className="font-display text-xl font-semibold text-mc-primary">Upcoming Availability</h2>
            {data.availability.length === 0 ? (
              <p className="text-[15px] sm:text-sm text-mc-muted">
                No specific calendar slots published yet. You can still send a booking request with your preferred dates.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {data.availability.map((slot) => (
                  <div key={slot.id} className="rounded-xl border border-mc-border px-3.5 py-2.5 text-sm flex items-center gap-2 min-w-0">
                    <Calendar className="w-4 h-4 text-mc-soft-blue shrink-0" />
                    <span className="min-w-0 truncate">{formatDate(slot.slot_date)}</span>
                    <Clock className="w-3.5 h-3.5 text-mc-muted ml-auto shrink-0" />
                    <span className="font-mono text-xs tabular-nums shrink-0">{slot.start_time}–{slot.end_time}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Reviews */}
          <section className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-xl font-semibold text-mc-primary">
              Parent Reviews ({data.review_count})
            </h2>
            {data.reviews.length === 0 ? (
              <p className="text-[15px] sm:text-sm text-mc-muted">
                No parent reviews yet. Reviews appear here after completed bookings.
              </p>
            ) : (
              <div className="space-y-4">
                {data.reviews.map((rev) => (
                  <div key={rev.id} className="pb-4 border-b border-mc-border last:border-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="font-semibold text-mc-primary break-words">{rev.family_name}</span>
                      <span className="text-xs text-mc-muted">{formatDate(rev.created_at)}</span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-mc-primary inline-flex items-center gap-1 tabular-nums">
                      <Star className="w-3.5 h-3.5 text-mc-gold fill-mc-gold" />
                      <span>{rev.rating} / 5 stars</span>
                    </p>
                    <p className="mt-1.5 text-[15px] sm:text-sm text-mc-muted leading-relaxed break-words">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Sticky Booking & Safety Column */}
        <aside className="lg:col-span-5 space-y-4 lg:sticky lg:top-20 min-w-0">
          <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-xl font-semibold text-mc-primary">Request a Booking</h2>
            <p className="text-xs text-mc-muted">
              Contact details and your private address stay masked until payment confirmation.
            </p>

            {!user ? (
              <div className="rounded-xl bg-mc-light-blue border border-mc-border p-4 space-y-3">
                <p className="text-sm text-mc-primary">
                  Sign in with a family account to request a booking or message {data.full_name}, or book right away as a guest.
                </p>
                <Link
                  to={`/quick-care?providerId=${encodeURIComponent(data.id)}`}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-mc-light-blush hover:bg-mc-accent/40 border border-mc-accent text-mc-primary text-sm font-semibold inline-flex items-center justify-center text-center transition-colors"
                >
                  Quick Care — book without an account
                </Link>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Link
                    to="/signin"
                    className="min-h-[44px] px-4 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold inline-flex items-center justify-center flex-1 transition-colors"
                  >
                    Sign In to Book
                  </Link>
                  <Link
                    to="/signup?role=family"
                    className="min-h-[44px] px-4 rounded-xl border border-mc-border bg-white hover:bg-mc-bg text-mc-primary text-sm font-medium inline-flex items-center justify-center flex-1"
                  >
                    Create Family Account
                  </Link>
                </div>
              </div>
            ) : user.role !== 'family' ? (
              <div className="rounded-xl bg-mc-bg border border-mc-border p-4 text-sm text-mc-muted">
                Signed in as <span className="font-semibold capitalize">{user.role}</span>. Switch to a family account to request bookings.
              </div>
            ) : data.services.length === 0 ? (
              <div className="rounded-xl bg-mc-bg border border-mc-border p-4 text-sm text-mc-muted">
                This provider has not added a bookable service package yet.
              </div>
            ) : (
              <form onSubmit={handleBookingSubmit} className="space-y-4">
                <div>
                  <label htmlFor="bk-service" className="block text-sm font-medium text-mc-primary mb-1">
                    Select service
                  </label>
                  <select
                    id="bk-service"
                    value={serviceId}
                    onChange={(e) => setServiceId(e.target.value)}
                    required
                    className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm bg-white"
                  >
                    {data.services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title} — {formatUgx(s.rate_ugx)}/{s.rate_unit}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="bk-type" className="block text-sm font-medium text-mc-primary mb-1">
                    Booking type
                  </label>
                  <select
                    id="bk-type"
                    value={bookingType}
                    onChange={(e) => setBookingType(e.target.value as typeof bookingType)}
                    className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm bg-white"
                  >
                    <option value="daytime">Daytime care</option>
                    <option value="overnight">Overnight care</option>
                    <option value="live_in">Live-in care</option>
                    <option value="emergency">Emergency cover</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="bk-date" className="block text-sm font-medium text-mc-primary mb-1">
                      Care date
                    </label>
                    <input
                      id="bk-date"
                      type="date"
                      min={new Date().toISOString().slice(0, 10)}
                      value={careDate}
                      onChange={(e) => setCareDate(e.target.value)}
                      required
                      className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="bk-quantity" className="block text-sm font-medium text-mc-primary mb-1">
                      Number of days / shifts
                    </label>
                    <input
                      id="bk-quantity"
                      type="number"
                      min={1}
                      max={90}
                      step={1}
                      value={quantity}
                      onChange={(e) => setQuantity(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                      required
                      className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="bk-notes" className="block text-sm font-medium text-mc-primary mb-1">
                    Care notes for provider
                  </label>
                  <textarea
                    id="bk-notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Share your baby's age, schedule expectations, or household notes (do not include medical diagnosis requests)."
                    className="w-full rounded-xl border border-mc-border p-3 text-base sm:text-sm"
                  />
                </div>

                {estimate && (
                  <div className="rounded-xl bg-mc-light-blue border border-mc-border p-4 space-y-1.5 text-sm tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-mc-muted">Price × quantity</span>
                      <span className="font-mono text-mc-primary">{formatUgx(estimate.unitPrice)} × {estimate.qty}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-mc-muted">Total booking amount</span>
                      <span className="font-mono font-semibold text-mc-primary">{formatUgx(estimate.total)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-mc-muted">Platform safety &amp; booking fee ({commissionPct}%)</span>
                      <span className="font-mono text-mc-muted">{formatUgx(estimate.fee)}</span>
                    </div>
                    <div className="flex justify-between pt-1.5 border-t border-mc-border">
                      <span className="text-mc-primary font-medium">Provider receives ({100 - commissionPct}%)</span>
                      <span className="font-mono font-semibold text-mc-primary">{formatUgx(estimate.providerEarnings)}</span>
                    </div>
                  </div>
                )}

                <p className="text-xs text-mc-muted">
                  Reminder: Providers may not diagnose, prescribe, or perform medical treatments unless verified as a licensed nurse or midwife.
                </p>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[48px] rounded-xl bg-mc-primary hover:bg-mc-soft-blue disabled:opacity-60 text-white font-semibold text-base transition-colors"
                >
                  {submitting ? 'Sending request...' : 'Send Booking Request'}
                </button>
              </form>
            )}
          </div>

          {/* Report Safety Concern */}
          <div className="bg-white rounded-2xl border border-mc-border p-5">
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  navigate('/signin');
                  return;
                }
                setReportOpen((o) => !o);
              }}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 text-sm font-semibold text-mc-primary hover:bg-mc-light-blush rounded-xl"
            >
              <AlertTriangle className="w-4 h-4 text-mc-accent" />
              <span>Report a safety concern</span>
            </button>

            {reportOpen && (
              <form onSubmit={handleReportSubmit} className="mt-4 pt-4 border-t border-mc-border space-y-3">
                <div>
                  <label htmlFor="rp-reason" className="block text-xs font-semibold text-mc-primary mb-1">
                    Reason
                  </label>
                  <select
                    id="rp-reason"
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm bg-white"
                  >
                    <option>Profile accuracy or conduct concern</option>
                    <option>Unqualified medical advice offered</option>
                    <option>Request for off-platform cash payment</option>
                    <option>Harassment or safety incident</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="rp-details" className="block text-xs font-semibold text-mc-primary mb-1">
                    Details
                  </label>
                  <textarea
                    id="rp-details"
                    rows={3}
                    required
                    minLength={10}
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    placeholder="Describe what happened so our safety team can investigate."
                    className="w-full rounded-xl border border-mc-border p-3 text-base sm:text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={reportSaving}
                  className="w-full min-h-[44px] rounded-xl bg-mc-accent hover:bg-mc-primary text-mc-primary hover:text-white text-sm font-semibold transition-colors"
                >
                  {reportSaving ? 'Submitting...' : 'Submit Safety Report'}
                </button>
              </form>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
