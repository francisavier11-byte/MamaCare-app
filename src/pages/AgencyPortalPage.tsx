import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileUp, ShieldAlert, UserPlus } from 'lucide-react';
import { apiGet, apiPost, apiPut, apiUpload, formatDateTime, formatUgx } from '../lib/api';
import { useLookups } from '../context/LookupsContext';
import { useToast } from '../context/ToastContext';
import { EarningsDashboardSection, type EarningsResponse } from '../components/EarningsDashboardSection';

interface AgencyMeData {
  agency: {
    id: string;
    name: string;
    registration_number: string | null;
    district: string;
    service_areas?: string;
    address: string | null;
    contact_person: string;
    contact_phone: string;
    description: string | null;
    services_offered?: string[];
    daily_rate_ugx?: number;
    payout_momo_number?: string;
    payout_momo_network?: string;
    verification_status: string;
    rejection_reason: string | null;
  } | null;
  documents: { id: string; document_type: string; file_name: string; verification_status: string }[];
  staff: {
    id: string;
    invited_name: string;
    invited_phone: string;
    role_title: string | null;
    provider_verified: number | null;
    provider_verification_status: string | null;
    average_rating: number | null;
  }[];
  bookings: {
    id: string;
    family_name: string;
    provider_name: string;
    service_title?: string;
    booking_type: string;
    date?: string;
    quantity?: number;
    start_at: string;
    total_amount: number;
    provider_earnings: number;
    status: string;
    payment_status?: string;
  }[];
  analytics: {
    staffCount: number;
    bookingCount: number;
    completedRevenue: number;
  };
}

export function AgencyPortalPage() {
  const { lookups } = useLookups();
  const { showToast } = useToast();
  const [tab, setTab] = useState<'overview' | 'earnings'>('overview');
  const [data, setData] = useState<AgencyMeData | null>(null);
  const [earnings, setEarnings] = useState<EarningsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [district, setDistrict] = useState('Kampala');
  const [serviceAreas, setServiceAreas] = useState('');
  const [address, setAddress] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [description, setDescription] = useState('');
  const [servicesOffered, setServicesOffered] = useState<string[]>([]);
  const [dailyRateUgx, setDailyRateUgx] = useState(60000);
  const [payoutMomoNetwork, setPayoutMomoNetwork] = useState<'MTN' | 'Airtel'>('MTN');
  const [payoutMomoNumber, setPayoutMomoNumber] = useState('');

  // Staff invite
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffType, setStaffType] = useState('nanny');
  const [staffPassword, setStaffPassword] = useState('');

  const load = useCallback(async () => {
    try {
      const [res, earnRes] = await Promise.all([
        apiGet<AgencyMeData>('/api/agency/me'),
        apiGet<EarningsResponse>('/api/provider/earnings'),
      ]);
      setData(res);
      setEarnings(earnRes);
      if (res.agency) {
        setName(res.agency.name || '');
        setRegistrationNumber(res.agency.registration_number || '');
        setDistrict(res.agency.district || 'Kampala');
        setServiceAreas(res.agency.service_areas || '');
        setAddress(res.agency.address || '');
        setContactPerson(res.agency.contact_person || '');
        setContactPhone(res.agency.contact_phone || '');
        setDescription(res.agency.description || '');
        setServicesOffered(res.agency.services_offered || []);
        setDailyRateUgx(res.agency.daily_rate_ugx || 0);
        setPayoutMomoNetwork(res.agency.payout_momo_network === 'Airtel' ? 'Airtel' : 'MTN');
        setPayoutMomoNumber(res.agency.payout_momo_number || '');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleServiceOffered = (code: string) => {
    setServicesOffered((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code]
    );
  };

  const handleSaveAgency = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPut('/api/agency/profile', {
        name,
        registrationNumber,
        district,
        serviceAreas,
        address,
        contactPerson,
        contactPhone,
        description,
        servicesOffered,
        dailyRateUgx,
        payoutMomoNetwork,
        payoutMomoNumber,
      });
      showToast('Agency profile updated.');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed.', 'error');
    }
  };

  const handleUploadDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    form.append('documentType', 'registration_certificate');
    try {
      await apiUpload('/api/agency/documents', form);
      showToast('Agency registration document uploaded.');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiPost<{ message: string }>('/api/agency/staff', {
        fullName: staffName,
        email: staffEmail,
        phoneNumber: staffPhone,
        providerType: staffType,
        temporaryPassword: staffPassword,
      });
      showToast(res.message);
      setStaffName('');
      setStaffEmail('');
      setStaffPhone('');
      setStaffPassword('');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add staff.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="h-64 rounded-2xl bg-white border border-mc-border animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-5 py-8 sm:py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.5rem,4vw,1.875rem)] font-semibold text-mc-primary">
            <span className="text-mc-accent">Care</span> Agency Portal
          </h1>
          <p className="text-[15px] sm:text-sm text-mc-muted mt-1">
            Verification status:{' '}
            <span className="font-semibold capitalize text-mc-soft-blue">
              {data?.agency?.verification_status || 'pending'}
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

      {data?.agency?.verification_status !== 'approved' && (
        <div className="rounded-2xl bg-mc-light-blush border border-mc-accent p-4 flex items-start gap-3 text-[15px] sm:text-sm text-mc-primary">
          <ShieldAlert className="w-5 h-5 text-mc-accent shrink-0 mt-0.5" />
          <div className="min-w-0 break-words">
            <p className="font-semibold">Agency verification pending</p>
            <p className="mt-0.5">
              Complete your registration details and upload your business registration document. Verified staff receive the Agency Verified badge once approved.
            </p>
          </div>
        </div>
      )}

      {/* Tab Bar */}
      <div className="flex flex-wrap gap-1.5 bg-white border border-mc-border rounded-xl p-1.5 w-full sm:w-fit">
        <button
          type="button"
          onClick={() => setTab('overview')}
          className={`min-h-[44px] px-4 rounded-lg text-sm font-medium transition-colors whitespace-nowrap flex-1 sm:flex-none ${
            tab === 'overview' ? 'bg-mc-primary text-white' : 'text-mc-muted hover:text-mc-primary hover:bg-mc-bg'
          }`}
        >
          Agency &amp; Bookings
        </button>
        <button
          type="button"
          onClick={() => setTab('earnings')}
          className={`min-h-[44px] px-4 rounded-lg text-sm font-medium transition-colors whitespace-nowrap flex-1 sm:flex-none ${
            tab === 'earnings' ? 'bg-mc-primary text-white' : 'text-mc-muted hover:text-mc-primary hover:bg-mc-bg'
          }`}
        >
          My earnings
        </button>
      </div>

      {tab === 'earnings' && earnings ? (
        <EarningsDashboardSection earnings={earnings} />
      ) : (
        <>
          {/* Analytics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
            <div className="bg-white rounded-2xl border border-mc-border p-5">
              <p className="text-xs text-mc-muted">Staff caregivers</p>
              <p className="font-mono text-2xl font-bold text-mc-primary mt-1">{data?.analytics.staffCount || 0}</p>
            </div>
            <div className="bg-white rounded-2xl border border-mc-border p-5">
              <p className="text-xs text-mc-muted">Agency bookings</p>
              <p className="font-mono text-2xl font-bold text-mc-primary mt-1">{data?.analytics.bookingCount || 0}</p>
            </div>
            <div className="bg-white rounded-2xl border border-mc-border p-5">
              <p className="text-xs text-mc-muted">Completed staff revenue</p>
              <p className="font-mono text-xl font-bold text-mc-soft-blue mt-1">
                {formatUgx(data?.analytics.completedRevenue || 0)}
              </p>
            </div>
          </div>

          {/* Agency Profile & Docs */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleSaveAgency} className="lg:col-span-7 bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
          <h2 className="font-display text-xl font-semibold text-mc-primary">Agency Details</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ag-name" className="block text-xs font-semibold text-mc-primary mb-1">Agency name</label>
              <input id="ag-name" required value={name} onChange={(e) => setName(e.target.value)} className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary" />
            </div>
            <div>
              <label htmlFor="ag-reg" className="block text-xs font-semibold text-mc-primary mb-1">Registration number (URSB)</label>
              <input id="ag-reg" required value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary" />
            </div>
            <div>
              <label htmlFor="ag-dist" className="block text-xs font-semibold text-mc-primary mb-1">District</label>
              <select id="ag-dist" value={district} onChange={(e) => setDistrict(e.target.value)} className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm bg-white text-mc-primary">
                {lookups?.districts.map((d) => <option key={d.code} value={d.code}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="ag-areas" className="block text-xs font-semibold text-mc-primary mb-1">Service area (Kampala / Uganda)</label>
              <input id="ag-areas" value={serviceAreas} onChange={(e) => setServiceAreas(e.target.value)} placeholder="e.g. Kololo, Ntinda, Kira, Entebbe" className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary" />
            </div>
            <div>
              <label htmlFor="ag-addr" className="block text-xs font-semibold text-mc-primary mb-1">Office address</label>
              <input id="ag-addr" required value={address} onChange={(e) => setAddress(e.target.value)} className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary" />
            </div>
            <div>
              <label htmlFor="ag-rate" className="block text-xs font-semibold text-mc-primary mb-1">Price per day / shift (UGX)</label>
              <input id="ag-rate" type="number" min={0} step={5000} value={dailyRateUgx} onChange={(e) => setDailyRateUgx(Number(e.target.value))} className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary" />
            </div>
            <div>
              <label htmlFor="ag-cp" className="block text-xs font-semibold text-mc-primary mb-1">Contact person</label>
              <input id="ag-cp" required value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary" />
            </div>
            <div>
              <label htmlFor="ag-ph" className="block text-xs font-semibold text-mc-primary mb-1">Contact phone (+256...)</label>
              <input id="ag-ph" required value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary" />
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-mc-primary">Services offered</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {lookups?.serviceCategories.map((c) => {
                const checked = servicesOffered.includes(c.code);
                return (
                  <label
                    key={c.code}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs inline-flex items-center gap-2 cursor-pointer transition-colors ${
                      checked ? 'border-mc-primary bg-mc-light-blue text-mc-primary font-semibold' : 'border-mc-border text-mc-muted hover:bg-mc-bg'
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

          <div>
            <label htmlFor="ag-bio" className="block text-xs font-semibold text-mc-primary mb-1">Short bio &amp; care standards</label>
            <textarea
              id="ag-bio"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe your agency, training standards, and caregiver placement areas."
              className="w-full rounded-xl border border-mc-border p-3 text-base sm:text-sm text-mc-primary"
            />
          </div>

          <div className="pt-2 border-t border-mc-border space-y-2.5">
            <p className="text-xs font-semibold text-mc-primary">Payout Mobile Money Details (Private)</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ag-momo-net" className="block text-xs font-semibold text-mc-primary mb-1">MoMo network</label>
                <select
                  id="ag-momo-net"
                  value={payoutMomoNetwork}
                  onChange={(e) => setPayoutMomoNetwork(e.target.value === 'Airtel' ? 'Airtel' : 'MTN')}
                  className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm bg-white text-mc-primary"
                >
                  <option value="MTN">MTN MoMo</option>
                  <option value="Airtel">Airtel Money</option>
                </select>
              </div>
              <div>
                <label htmlFor="ag-momo-num" className="block text-xs font-semibold text-mc-primary mb-1">Payout MoMo number</label>
                <input
                  id="ag-momo-num"
                  type="tel"
                  value={payoutMomoNumber}
                  onChange={(e) => setPayoutMomoNumber(e.target.value)}
                  placeholder="0772123456 or +256772123456"
                  className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
                />
              </div>
            </div>
          </div>

          <button type="submit" className="w-full sm:w-auto min-h-[48px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold transition-colors">
            Save Agency Profile
          </button>
        </form>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
          <h2 className="font-display text-xl font-semibold text-mc-primary">Verification Documents</h2>
          <label className="w-full sm:w-auto min-h-[48px] px-4 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors">
            <FileUp className="w-4 h-4" />
            <span>Upload Registration Document</span>
            <input type="file" accept="application/pdf,image/jpeg,image/png" onChange={handleUploadDoc} className="sr-only" />
          </label>
          <div className="space-y-2">
            {data?.documents.length === 0 ? (
              <p className="text-[15px] sm:text-sm text-mc-muted">No documents uploaded yet.</p>
            ) : (
              data?.documents.map((doc) => (
                <div key={doc.id} className="rounded-xl border border-mc-border p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                  <span className="font-medium text-mc-primary min-w-0 break-all">{doc.file_name}</span>
                  <span className="capitalize font-semibold text-mc-soft-blue shrink-0">{doc.verification_status}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Staff Management */}
      <section className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-xl font-semibold text-mc-primary">Add &amp; Manage Staff Caregivers</h2>
        <p className="text-xs text-mc-muted">
          Each caregiver receives their own provider account and completes individual verification before receiving bookings.
        </p>

        <form onSubmit={handleAddStaff} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <input required value={staffName} onChange={(e) => setStaffName(e.target.value)} placeholder="Staff full name" className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary" />
          <input required value={staffPhone} onChange={(e) => setStaffPhone(e.target.value)} placeholder="Phone (+256...)" className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary" />
          <input type="email" value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} placeholder="Email (optional)" className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary" />
          <select value={staffType} onChange={(e) => setStaffType(e.target.value)} className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm bg-white text-mc-primary">
            {lookups?.serviceCategories.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
          <input type="password" minLength={8} value={staffPassword} onChange={(e) => setStaffPassword(e.target.value)} placeholder="Initial password (min 8 chars)" className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary" />
          <button type="submit" className="w-full min-h-[44px] rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors">
            <UserPlus className="w-4 h-4" />
            <span>Add Caregiver</span>
          </button>
        </form>

        <div className="space-y-2 pt-2">
          {data?.staff.length === 0 ? (
            <p className="text-[15px] sm:text-sm text-mc-muted">No staff caregivers listed yet.</p>
          ) : (
            data?.staff.map((s) => (
              <div key={s.id} className="rounded-xl border border-mc-border bg-mc-bg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                <div className="min-w-0 break-words">
                  <p className="font-semibold text-mc-primary">{s.invited_name} · {s.invited_phone}</p>
                  <p className="text-xs text-mc-muted">
                    {lookups?.serviceCategories.find((c) => c.code === s.role_title)?.name ||
                      s.role_title?.replace(/_/g, ' ')}
                  </p>
                </div>
                <span className={`text-xs font-semibold capitalize shrink-0 ${s.provider_verified ? 'text-mc-soft-blue' : 'text-mc-muted'}`}>
                  {s.provider_verified ? 'Verified' : `Verification: ${s.provider_verification_status || 'incomplete'}`}
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Incoming Agency Leads / Bookings */}
      <section className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xl font-semibold text-mc-primary">Booking Requests &amp; Activity</h2>
          <Link to="/bookings" className="text-xs font-semibold text-mc-soft-blue hover:text-mc-primary underline">
            View all bookings
          </Link>
        </div>
        {data?.bookings.length === 0 ? (
          <p className="text-[15px] sm:text-sm text-mc-muted">No bookings for agency staff yet.</p>
        ) : (
          <div className="space-y-2">
            {data?.bookings.map((b) => (
              <div key={b.id} className="rounded-xl border border-mc-border p-3.5 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 break-words">
                  <Link to={`/bookings/${b.id}`} className="font-semibold text-mc-primary hover:text-mc-soft-blue">
                    {b.service_title || b.provider_name} — {b.family_name}
                  </Link>
                  <p className="text-xs text-mc-muted">
                    {b.date ? `${b.date} · ${b.quantity || 1} ${(b.quantity || 1) === 1 ? 'day/shift' : 'days/shifts'}` : formatDateTime(b.start_at)} ·{' '}
                    <span className="capitalize font-semibold">{b.status.replace(/_/g, ' ')}</span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <p className="font-mono font-semibold text-mc-primary tabular-nums">{formatUgx(b.total_amount)}</p>
                  {b.status === 'requested' && (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiPost(`/api/bookings/${b.id}/status`, { action: 'accept' });
                          showToast('Booking accepted.');
                          await load();
                        }}
                        className="min-h-[36px] px-3 rounded-lg bg-mc-primary hover:bg-mc-soft-blue text-white text-xs font-semibold transition-colors"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiPost(`/api/bookings/${b.id}/status`, { action: 'decline' });
                          showToast('Booking declined.');
                          await load();
                        }}
                        className="min-h-[36px] px-3 rounded-lg border border-mc-accent bg-mc-light-blush text-mc-primary hover:bg-mc-accent text-xs font-semibold transition-colors"
                      >
                        Decline
                      </button>
                    </>
                  )}
                  {(b.payment_status === 'paid_held' || b.payment_status === 'confirmed') &&
                    ['accepted', 'confirmed', 'in_progress'].includes(b.status) && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiPost(`/api/bookings/${b.id}/status`, { action: 'complete' });
                          showToast('Booking marked completed.');
                          await load();
                        }}
                        className="min-h-[36px] px-3 rounded-lg bg-mc-primary hover:bg-mc-soft-blue text-white text-xs font-semibold transition-colors"
                      >
                        Mark job completed
                      </button>
                    )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
        </>
      )}
    </div>
  );
}
