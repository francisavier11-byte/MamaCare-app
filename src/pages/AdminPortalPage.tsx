import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, Eye, FileText, MapPin, X } from 'lucide-react';
import { apiGet, apiPatch, apiPost, formatDateTime, formatUgx, resolveApiUrl } from '../lib/api';
import { loadPrivateVerificationFileUrl } from '../lib/quickCare';
import { useLookups } from '../context/LookupsContext';
import { useToast } from '../context/ToastContext';

interface DashboardStats {
  roleCounts: { role: string; count: number }[];
  pendingProviderVerifications: number;
  pendingAgencyVerifications: number;
  activeBookings: number;
  pendingQuickCare?: number;
  openReports: number;
  revenueThisMonthUgx: number;
}

interface QuickCareAdminItem {
  id: string;
  reference_code: string;
  family_id: string;
  family_name: string;
  family_phone: string;
  guest_email: string | null;
  service_title: string;
  date: string;
  start_time: string;
  quantity: number;
  total_amount: number;
  notes: string;
  district: string;
  area: string;
  landmark: string;
  gps_lat: number | null;
  gps_lng: number | null;
  gps_accuracy_meters: number | null;
  provider_id: string;
  provider_name: string;
  assignment_mode: string;
  status: string;
  payment_status: string;
  payment_id: string | null;
  transaction_id: string;
  network: string;
  payer_phone: string;
  payment_rejection_reason: string | null;
  verification_status: string;
  verification_rejection_reason: string | null;
  care_subtotal?: number;
  verification_fee?: number;
  nin?: string;
  nin_masked?: string;
  nin_hash?: string;
  nin_verification_status?: string;
  nin_verified_name?: string | null;
  nin_verified_at?: string | null;
  photo_path: string;
  photo_file_name: string;
  photo_content_type: string;
  id_path: string;
  id_file_name: string;
  id_content_type: string;
  consent_accepted: boolean;
  created_at: string;
}

interface AssignableCaregiver {
  id: string;
  name: string;
  type: string;
  district: string;
  rateUgx: number;
}

interface AdminProviderRow {
  id: string;
  full_name: string;
  email: string | null;
  phone_number: string | null;
  provider_type: string;
  district: string;
  is_verified: number;
  verification_status: string;
  documents: {
    id: string;
    document_type: string;
    file_name: string;
    verification_status: string;
    rejection_reason: string | null;
  }[];
  references: {
    id: string;
    reference_name: string;
    phone_number: string;
    relationship: string;
    verification_status: string;
  }[];
  badges: string[];
}

interface AdminPaymentsData {
  summary: {
    totalCollectedUgx: number;
    commissionEarnedUgx: number;
    paidOutUgx: number;
    stillOwedUgx: number;
  };
  paymentsToConfirm: {
    id: string;
    booking_id: string;
    family_name: string;
    provider_name: string;
    service_title: string;
    amount: number;
    transaction_id: string;
    payer_phone: string;
    network: string;
    is_quick_care?: boolean;
    is_guest?: boolean;
    reference_code?: string | null;
    created_at: string;
  }[];
  readyToPayOut: {
    id: string;
    provider_name: string;
    family_name: string;
    service_title: string;
    total_amount: number;
    commission_amount: number;
    provider_amount: number;
    commission_percent_used: number | null;
    payout_momo_number: string;
    payout_momo_network: string;
    service_received_confirmed: boolean;
    updated_at: string;
  }[];
  paidOutHistory: {
    id: string;
    provider_name: string;
    family_name: string;
    service_title: string;
    provider_amount: number;
    payout_momo_number: string;
    payout_momo_network: string;
    payout_transaction_id: string;
    payout_date: string;
  }[];
}

export function AdminPortalPage() {
  const { lookups, refreshLookups } = useLookups();
  const { showToast, confirmAction } = useToast();
  const [tab, setTab] = useState<'quick_care' | 'verifications' | 'agencies' | 'payments' | 'bookings' | 'reports' | 'users' | 'revenue'>('verifications');
  const [navOpen, setNavOpen] = useState(false);

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [providers, setProviders] = useState<AdminProviderRow[]>([]);
  const [agencies, setAgencies] = useState<Record<string, unknown>[]>([]);
  const [bookings, setBookings] = useState<Record<string, unknown>[]>([]);
  const [paymentsData, setPaymentsData] = useState<AdminPaymentsData | null>(null);
  const [quickCareItems, setQuickCareItems] = useState<QuickCareAdminItem[]>([]);
  const [assignableCaregivers, setAssignableCaregivers] = useState<AssignableCaregiver[]>([]);
  const [reports, setReports] = useState<Record<string, unknown>[]>([]);
  const [users, setUsers] = useState<Record<string, unknown>[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [revenue, setRevenue] = useState<{ commissionByMonth: Record<string, unknown>[]; otherFeesByMonth: Record<string, unknown>[] } | null>(null);
  const [auditLogs, setAuditLogs] = useState<Record<string, unknown>[]>([]);

  // Settings form
  const [commissionPct, setCommissionPct] = useState(15);
  const [paymentMode, setPaymentMode] = useState<'manual' | 'pesapal' | 'flutterwave'>('manual');
  const [platformMomoNumber, setPlatformMomoNumber] = useState('');
  const [platformMomoName, setPlatformMomoName] = useState('');
  const [verificationFeeUgx, setVerificationFeeUgx] = useState(30000);
  const [verificationFeeEnabled, setVerificationFeeEnabled] = useState(false);
  const [ninVerificationFee, setNinVerificationFee] = useState(1000);

  // Manual payment & payout form state
  const [manualRefs, setManualRefs] = useState<Record<string, string>>({});
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [rejectOpenId, setRejectOpenId] = useState<string | null>(null);
  const [payRejectReasons, setPayRejectReasons] = useState<Record<string, string>>({});
  const [payoutTxIds, setPayoutTxIds] = useState<Record<string, string>>({});
  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null);
  const [busyPayoutId, setBusyPayoutId] = useState<string | null>(null);

  // Quick Care admin state
  const [qcVerifyRejectReasons, setQcVerifyRejectReasons] = useState<Record<string, string>>({});
  const [qcAssignChoices, setQcAssignChoices] = useState<Record<string, string>>({});
  const [qcBusyId, setQcBusyId] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewFile, setPreviewFile] = useState<{
    url: string;
    label: string;
    fileName: string;
    isPdf: boolean;
  } | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const loadAll = useCallback(async () => {
    const [d, p, a, b, payRes, qcRes, r, u, rev, cfg, logs] = await Promise.all([
      apiGet<DashboardStats>('/api/admin/dashboard'),
      apiGet<{ providers: AdminProviderRow[] }>('/api/admin/verifications/providers'),
      apiGet<{ agencies: Record<string, unknown>[] }>('/api/admin/verifications/agencies'),
      apiGet<{ bookings: Record<string, unknown>[] }>('/api/admin/bookings'),
      apiGet<AdminPaymentsData>('/api/admin/payments'),
      apiGet<{ items: QuickCareAdminItem[]; assignableCaregivers: AssignableCaregiver[] }>('/api/admin/quick-care').catch(() => ({
        items: [],
        assignableCaregivers: [],
      })),
      apiGet<{ reports: Record<string, unknown>[] }>('/api/admin/reports'),
      apiGet<{ users: Record<string, unknown>[] }>(`/api/admin/users?q=${encodeURIComponent(userSearch)}`),
      apiGet<{ commissionByMonth: Record<string, unknown>[]; otherFeesByMonth: Record<string, unknown>[] }>('/api/admin/revenue'),
      apiGet<{
        commissionRatePercent: number;
        commissionPercent?: number;
        paymentMode?: 'manual' | 'pesapal' | 'flutterwave';
        platformMomoNumber?: string;
        platformMomoName?: string;
        verificationFee?: number;
        verificationFeeUgx: number;
        verificationFeeEnabled: boolean;
      }>('/api/admin/settings'),
      apiGet<{ logs: Record<string, unknown>[] }>('/api/admin/audit-log'),
    ]);
    setStats(d);
    setProviders(p.providers);
    setAgencies(a.agencies);
    setBookings(b.bookings);
    setPaymentsData(payRes);
    setQuickCareItems(qcRes.items);
    setAssignableCaregivers(qcRes.assignableCaregivers);
    setReports(r.reports);
    setUsers(u.users);
    setRevenue(rev);
    setCommissionPct(cfg.commissionPercent ?? cfg.commissionRatePercent ?? 15);
    setPaymentMode(cfg.paymentMode || 'manual');
    setPlatformMomoNumber(cfg.platformMomoNumber || '');
    setPlatformMomoName(cfg.platformMomoName || '');
    setVerificationFeeUgx(cfg.verificationFeeUgx);
    setVerificationFeeEnabled(cfg.verificationFeeEnabled);
    setNinVerificationFee(cfg.verificationFee ?? 1000);
    setAuditLogs(logs.logs);
  }, [userSearch]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const openSignedDoc = async (docId: string, scope: 'provider' | 'agency') => {
    try {
      const res = await apiGet<{ url: string }>(`/api/admin/files/signed-url/${docId}?scope=${scope}`);
      window.location.assign(resolveApiUrl(res.url));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to open document.', 'error');
    }
  };

  const handleDocDecision = async (providerId: string, docId: string, decision: 'approved' | 'rejected') => {
    try {
      const reason = rejectReasons[docId] || '';
      await apiPost(`/api/admin/verifications/providers/${providerId}/document/${docId}`, {
        decision,
        reason,
      });
      showToast(`Document ${decision}.`);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  };

  const handleRefDecision = async (providerId: string, refId: string, decision: 'approved' | 'rejected') => {
    try {
      await apiPost(`/api/admin/verifications/providers/${providerId}/reference/${refId}`, { decision });
      showToast(`Reference ${decision}.`);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  };

  const handleManualPayment = async (bookingId: string) => {
    const referenceNumber = manualRefs[bookingId]?.trim();
    if (!referenceNumber) {
      showToast('Enter a Mobile Money or receipt reference number first.', 'error');
      return;
    }
    try {
      await apiPost(`/api/admin/bookings/${bookingId}/manual-payment`, { referenceNumber });
      showToast('Manual payment recorded and booking confirmed.');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not record payment.', 'error');
    }
  };

  const handleConfirmPayment = async (paymentId: string) => {
    setBusyPaymentId(paymentId);
    try {
      await apiPost(`/api/admin/payments/${paymentId}/confirm`, {});
      showToast('Payment confirmed and held on booking.');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not confirm payment.', 'error');
    } finally {
      setBusyPaymentId(null);
    }
  };

  const handleRejectPayment = async (paymentId: string) => {
    const reason = (payRejectReasons[paymentId] || '').trim();
    if (reason.length < 2) {
      showToast('Please enter a short reason for rejecting this payment.', 'error');
      return;
    }
    setBusyPaymentId(paymentId);
    try {
      await apiPost(`/api/admin/payments/${paymentId}/reject`, { reason });
      showToast('Payment rejected and family notified.');
      setRejectOpenId(null);
      setPayRejectReasons((prev) => ({ ...prev, [paymentId]: '' }));
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not reject payment.', 'error');
    } finally {
      setBusyPaymentId(null);
    }
  };

  const handleMarkPaidOut = async (bookingId: string) => {
    const payoutTransactionId = (payoutTxIds[bookingId] || '').trim();
    if (payoutTransactionId.length < 3) {
      showToast('Enter the Mobile Money payout transaction ID first.', 'error');
      return;
    }
    setBusyPayoutId(bookingId);
    try {
      await apiPost(`/api/admin/bookings/${bookingId}/payout`, { payoutTransactionId });
      showToast('Booking marked as paid out to provider.');
      setPayoutTxIds((prev) => ({ ...prev, [bookingId]: '' }));
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not mark payout.', 'error');
    } finally {
      setBusyPayoutId(null);
    }
  };

  const handleUserAction = async (userId: string, action: 'suspend' | 'reactivate' | 'remove') => {
    if (action === 'suspend' || action === 'remove') {
      const ok = await confirmAction({
        title: `Confirm ${action}?`,
        description: 'This admin action is written to the audit log.',
        confirmLabel: 'Confirm',
        destructive: true,
      });
      if (!ok) return;
    }
    try {
      await apiPatch(`/api/admin/users/${userId}`, { action });
      showToast('User updated.');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'User update failed.', 'error');
    }
  };

  const handleOpenPrivateFile = async (
    storagePath: string,
    label: string,
    fileName: string,
    contentType: string
  ) => {
    setLoadingPreview(true);
    try {
      const url = await loadPrivateVerificationFileUrl(storagePath);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = url;
      setPreviewFile({
        url,
        label,
        fileName: fileName || label,
        isPdf: contentType === 'application/pdf' || storagePath.toLowerCase().endsWith('.pdf'),
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load private verification file.', 'error');
    } finally {
      setLoadingPreview(false);
    }
  };

  const closePrivatePreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewFile(null);
  };

  const handleQuickVerify = async (bookingId: string, decision: 'approved' | 'rejected') => {
    const reason = (qcVerifyRejectReasons[bookingId] || '').trim();
    setQcBusyId(bookingId);
    try {
      await apiPost(`/api/admin/quick-care/${bookingId}/verify`, { decision, reason });
      showToast(`Quick Care verification ${decision}.`);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Verification update failed.', 'error');
    } finally {
      setQcBusyId(null);
    }
  };

  const handleQuickAssign = async (bookingId: string, currentProviderId: string) => {
    const chosen = qcAssignChoices[bookingId] || (currentProviderId !== 'unassigned' ? currentProviderId : '');
    if (!chosen) {
      showToast('Select a verified caregiver or agency first.', 'error');
      return;
    }
    setQcBusyId(bookingId);
    try {
      const res = await apiPost<{ providerName: string }>(`/api/admin/quick-care/${bookingId}/assign`, {
        providerId: chosen,
      });
      showToast(`Assigned to ${res.providerName}.`);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not assign caregiver.', 'error');
    } finally {
      setQcBusyId(null);
    }
  };

  const pendingQuickCount =
    stats?.pendingQuickCare ??
    quickCareItems.filter(
      (q) => q.status === 'requested' || q.payment_status === 'awaiting_confirmation' || q.verification_status === 'pending'
    ).length;

  const navItems: { id: typeof tab; label: string }[] = [
    { id: 'quick_care', label: pendingQuickCount > 0 ? `Quick Care (${pendingQuickCount})` : 'Quick Care' },
    { id: 'verifications', label: 'Provider Verification' },
    { id: 'agencies', label: 'Agencies' },
    { id: 'payments', label: 'Payments' },
    { id: 'bookings', label: 'Bookings' },
    { id: 'reports', label: 'Reports & Disputes' },
    { id: 'users', label: 'Users' },
    { id: 'revenue', label: 'Revenue, Settings & Logs' },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-5 py-8 sm:py-10 space-y-6">
      <div>
        <h1 className="font-display text-[clamp(1.5rem,4vw,1.875rem)] font-semibold text-mc-primary">Admin Operations Console</h1>
        <p className="text-[15px] sm:text-sm text-mc-muted mt-1">
          Verify caregivers and agencies, monitor bookings and payments, resolve reports, and manage platform settings.
        </p>
      </div>

      {/* KPI Strip */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 tabular-nums">
          <div className="bg-white rounded-2xl border border-mc-border p-4">
            <p className="text-xs text-mc-muted">Total users</p>
            <p className="font-mono text-2xl font-bold text-mc-primary mt-1">
              {stats.roleCounts.reduce((acc, r) => acc + r.count, 0)}
            </p>
            <p className="text-[11px] text-mc-muted mt-0.5 break-words">
              {stats.roleCounts.map((r) => `${r.role}: ${r.count}`).join(' · ')}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-mc-border p-4">
            <p className="text-xs text-mc-muted">Quick Care pending</p>
            <p className="font-mono text-2xl font-bold text-mc-accent mt-1">{pendingQuickCount}</p>
          </div>
          <div className="bg-white rounded-2xl border border-mc-border p-4">
            <p className="text-xs text-mc-muted">Pending providers</p>
            <p className="font-mono text-2xl font-bold text-mc-primary mt-1">{stats.pendingProviderVerifications}</p>
          </div>
          <div className="bg-white rounded-2xl border border-mc-border p-4">
            <p className="text-xs text-mc-muted">Pending agencies</p>
            <p className="font-mono text-2xl font-bold text-mc-primary mt-1">{stats.pendingAgencyVerifications}</p>
          </div>
          <div className="bg-white rounded-2xl border border-mc-border p-4">
            <p className="text-xs text-mc-muted">Open reports</p>
            <p className="font-mono text-2xl font-bold text-mc-accent mt-1">{stats.openReports}</p>
          </div>
          <div className="bg-white rounded-2xl border border-mc-border p-4">
            <p className="text-xs text-mc-muted">Month commission</p>
            <p className="font-mono text-lg font-bold text-mc-soft-blue mt-1">{formatUgx(stats.revenueThisMonthUgx)}</p>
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
          {/* 0. Quick Care Guest Bookings */}
          {tab === 'quick_care' && (
            <div className="space-y-4">
              {quickCareItems.length === 0 ? (
                <div className="bg-white rounded-2xl border border-mc-border p-6 sm:p-8 text-center text-[15px] sm:text-sm text-mc-muted">
                  No Quick Care guest bookings submitted yet.
                </div>
              ) : (
                quickCareItems.map((q) => {
                  const isBusy = qcBusyId === q.id;
                  const payBusy = q.payment_id ? busyPaymentId === q.payment_id : false;
                  const isPayRejectOpen = q.payment_id ? rejectOpenId === q.payment_id : false;
                  const chosenAssign =
                    qcAssignChoices[q.id] ?? (q.provider_id !== 'unassigned' ? q.provider_id : '');
                  const isNinVerified =
                    q.nin_verification_status === 'verified' ||
                    (Boolean(q.nin) && q.verification_status === 'approved');
                  const ninStatusLabel =
                    isNinVerified
                      ? 'Verified'
                      : q.nin_verification_status === 'failed' || q.verification_status === 'rejected'
                        ? 'Failed'
                        : q.id_path && !q.nin
                          ? q.verification_status
                          : 'Pending';
                  return (
                    <div key={q.id} className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
                      {/* Header */}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-mc-border">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-mc-light-blush border border-mc-accent text-xs font-semibold text-mc-primary">
                              Guest
                            </span>
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-mc-light-blue border border-mc-border text-xs font-semibold text-mc-primary">
                              Quick Care
                            </span>
                            {isNinVerified && (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-mc-light-blue border border-mc-soft-blue/40 text-xs font-semibold text-mc-soft-blue">
                                NIN verified
                              </span>
                            )}
                            <span className="font-mono text-xs font-bold text-mc-soft-blue">
                              {q.reference_code}
                            </span>
                            <span className="text-xs text-mc-muted">{formatDateTime(q.created_at)}</span>
                          </div>
                          <h2 className="font-display text-xl font-semibold text-mc-primary break-words">
                            {q.family_name} · {q.service_title}
                          </h2>
                          <p className="text-xs text-mc-muted break-words">
                            Phone: <strong className="font-mono text-mc-primary">{q.family_phone}</strong>
                            {q.guest_email ? ` · Email: ${q.guest_email}` : ''}
                            {' · '}Schedule: <strong>{q.date} {q.start_time ? `at ${q.start_time}` : ''}</strong> ({q.quantity}{' '}
                            {q.quantity === 1 ? 'day/shift' : 'days/shifts'})
                          </p>
                        </div>
                        <div className="sm:text-right shrink-0 tabular-nums">
                          <p className="font-mono text-lg font-bold text-mc-primary">{formatUgx(q.total_amount)}</p>
                          {(q.verification_fee ?? 0) > 0 && (
                            <p className="text-[11px] text-mc-muted">
                              Incl. NIN fee {formatUgx(Number(q.verification_fee))}
                            </p>
                          )}
                          <p className="text-xs text-mc-muted capitalize mt-0.5">
                            Booking: <strong>{q.status.replace(/_/g, ' ')}</strong>
                          </p>
                          <p className="text-xs text-mc-muted capitalize">
                            Payment: <strong>{q.payment_status.replace(/_/g, ' ')}</strong>
                          </p>
                        </div>
                      </div>

                      {/* Location & Notes */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-mc-bg border border-mc-border p-3.5 text-xs">
                        <div className="space-y-1">
                          <p className="font-semibold text-mc-primary flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-mc-soft-blue" />
                            <span>Location</span>
                          </p>
                          <p className="text-mc-primary">
                            {q.area}, {q.district}
                          </p>
                          <p className="text-mc-muted">Landmark: {q.landmark}</p>
                          {q.gps_lat !== null && q.gps_lng !== null && (
                            <p className="pt-0.5">
                              <a
                                href={`https://www.google.com/maps?q=${q.gps_lat},${q.gps_lng}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-mono font-semibold text-mc-soft-blue hover:text-mc-primary underline"
                              >
                                GPS: {q.gps_lat}, {q.gps_lng} (Open map)
                              </a>
                            </p>
                          )}
                        </div>
                        <div className="space-y-1">
                          <p className="font-semibold text-mc-primary">MoMo Payment Details</p>
                          <p className="text-mc-muted">
                            Tx ID: <strong className="font-mono text-mc-primary">{q.transaction_id || '—'}</strong>
                          </p>
                          <p className="text-mc-muted">
                            Network: <strong className="text-mc-primary">{q.network || '—'}</strong> · Payer:{' '}
                            <strong className="font-mono text-mc-primary">{q.payer_phone || '—'}</strong>
                          </p>
                          {q.notes && <p className="text-mc-muted pt-0.5">Notes: {q.notes}</p>}
                        </div>
                      </div>

                      {/* Admin-only Verification Photo & NIN */}
                      <div className="rounded-xl border border-mc-border p-3.5 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                          <div className="space-y-1">
                            <p className="text-xs font-semibold text-mc-primary">
                              Guest Verification (Admin-only) ·{' '}
                              <span className="capitalize text-mc-soft-blue">{ninStatusLabel}</span>
                            </p>
                            {q.nin && (
                              <p className="text-xs text-mc-primary">
                                NIN: <strong className="font-mono">{q.nin}</strong>
                                {q.nin_verified_name ? ` · Name: ${q.nin_verified_name}` : ''}
                                {q.nin_verified_at ? ` · Verified ${formatDateTime(q.nin_verified_at)}` : ''}
                              </p>
                            )}
                            {q.verification_rejection_reason && (
                              <p className="text-xs text-mc-accent">Reason: {q.verification_rejection_reason}</p>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {q.photo_path && (
                              <button
                                type="button"
                                disabled={loadingPreview}
                                onClick={() =>
                                  void handleOpenPrivateFile(
                                    q.photo_path,
                                    `${q.family_name} — Profile Photo`,
                                    q.photo_file_name,
                                    q.photo_content_type
                                  )
                                }
                                className="min-h-[40px] px-3 rounded-lg border border-mc-border bg-mc-bg hover:bg-mc-light-blue text-xs font-semibold text-mc-primary inline-flex items-center gap-1.5"
                              >
                                <Eye className="w-3.5 h-3.5 text-mc-soft-blue" />
                                <span>View Profile Photo</span>
                              </button>
                            )}
                            {q.id_path && (
                              <button
                                type="button"
                                disabled={loadingPreview}
                                onClick={() =>
                                  void handleOpenPrivateFile(
                                    q.id_path,
                                    `${q.family_name} — National ID`,
                                    q.id_file_name,
                                    q.id_content_type
                                  )
                                }
                                className="min-h-[40px] px-3 rounded-lg border border-mc-border bg-mc-bg hover:bg-mc-light-blue text-xs font-semibold text-mc-primary inline-flex items-center gap-1.5"
                              >
                                <Eye className="w-3.5 h-3.5 text-mc-soft-blue" />
                                <span>View National ID</span>
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                          <input
                            type="text"
                            placeholder="Optional rejection reason (if rejecting verification)"
                            value={qcVerifyRejectReasons[q.id] || ''}
                            onChange={(e) =>
                              setQcVerifyRejectReasons((prev) => ({ ...prev, [q.id]: e.target.value }))
                            }
                            className="w-full sm:flex-1 min-h-[40px] rounded-lg border border-mc-border px-2.5 text-base sm:text-xs text-mc-primary"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleQuickVerify(q.id, 'approved')}
                              className="flex-1 sm:flex-initial min-h-[40px] px-3.5 rounded-lg bg-mc-primary hover:bg-mc-soft-blue text-white text-xs font-semibold"
                            >
                              {q.nin ? (isNinVerified ? 'NIN verified ✓' : 'Mark NIN verified') : 'Approve ID'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleQuickVerify(q.id, 'rejected')}
                              className="flex-1 sm:flex-initial min-h-[40px] px-3.5 rounded-lg border border-mc-accent bg-mc-light-blush hover:bg-mc-accent text-mc-primary text-xs font-semibold"
                            >
                              {q.nin ? 'Mark Failed' : 'Reject ID'}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Assign Caregiver */}
                      <div className="rounded-xl border border-mc-border p-3.5 space-y-2">
                        <p className="text-xs font-semibold text-mc-primary">
                          Caregiver Assignment:{' '}
                          <span className="text-mc-soft-blue">{q.provider_name}</span>
                        </p>
                        <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                          <select
                            value={chosenAssign}
                            onChange={(e) => setQcAssignChoices((prev) => ({ ...prev, [q.id]: e.target.value }))}
                            className="w-full sm:flex-1 min-h-[42px] rounded-xl border border-mc-border px-3 text-base sm:text-xs bg-white text-mc-primary"
                          >
                            <option value="">Select verified caregiver or agency...</option>
                            {assignableCaregivers.map((cg) => (
                              <option key={cg.id} value={cg.id}>
                                {cg.name} · {cg.type.replace('_', ' ')} · {cg.district}{' '}
                                {cg.rateUgx > 0 ? `(${formatUgx(cg.rateUgx)})` : ''}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleQuickAssign(q.id, q.provider_id)}
                            className="min-h-[42px] px-4 rounded-xl bg-mc-primary hover:bg-mc-soft-blue disabled:opacity-60 text-white text-xs font-semibold shrink-0"
                          >
                            Assign Caregiver
                          </button>
                        </div>
                      </div>

                      {/* Confirm / Reject MoMo Payment */}
                      {q.payment_status === 'awaiting_confirmation' && q.payment_id && (
                        <div className="pt-2 border-t border-mc-border space-y-2.5">
                          <div className="flex flex-col sm:flex-row gap-2">
                            <button
                              type="button"
                              disabled={payBusy}
                              onClick={() => void handleConfirmPayment(q.payment_id!)}
                              className="min-h-[44px] px-4 rounded-xl bg-mc-primary hover:bg-mc-soft-blue disabled:opacity-60 text-white text-xs font-semibold"
                            >
                              {payBusy ? 'Processing...' : 'Confirm MoMo Payment'}
                            </button>
                            {!isPayRejectOpen && (
                              <button
                                type="button"
                                disabled={payBusy}
                                onClick={() => setRejectOpenId(q.payment_id!)}
                                className="min-h-[44px] px-4 rounded-xl border border-mc-accent bg-mc-light-blush hover:bg-mc-accent disabled:opacity-60 text-mc-primary text-xs font-semibold"
                              >
                                Reject Payment
                              </button>
                            )}
                          </div>
                          {isPayRejectOpen && (
                            <div className="rounded-xl bg-mc-light-blush border border-mc-accent p-3 space-y-2">
                              <input
                                type="text"
                                value={payRejectReasons[q.payment_id] || ''}
                                onChange={(e) =>
                                  setPayRejectReasons((prev) => ({
                                    ...prev,
                                    [q.payment_id!]: e.target.value,
                                  }))
                                }
                                placeholder="Short reason shown on /track (e.g. Transaction ID not found)"
                                className="w-full min-h-[42px] rounded-xl border border-mc-border bg-white px-3 text-base sm:text-xs text-mc-primary"
                              />
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  disabled={payBusy}
                                  onClick={() => void handleRejectPayment(q.payment_id!)}
                                  className="min-h-[40px] px-4 rounded-lg bg-mc-accent hover:bg-mc-primary text-mc-primary hover:text-white text-xs font-semibold"
                                >
                                  Confirm Reject
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRejectOpenId(null)}
                                  className="min-h-[40px] px-3 rounded-lg border border-mc-border bg-white text-mc-primary text-xs font-medium"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* 1. Provider Verification Queue */}
          {tab === 'verifications' && (
            <div className="space-y-4">
              {providers.length === 0 ? (
                <div className="bg-white rounded-2xl border border-mc-border p-6 sm:p-8 text-center text-[15px] sm:text-sm text-mc-muted">
                  No providers registered yet.
                </div>
              ) : (
                providers.map((p) => (
                  <div key={p.id} className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-mc-border">
                      <div className="min-w-0">
                        <h2 className="font-display text-xl font-semibold text-mc-primary break-words">{p.full_name}</h2>
                        <p className="text-xs text-mc-muted break-words">
                          {p.provider_type} · {p.district} · <span className="break-all">{p.email || p.phone_number}</span> · Status: <strong className="capitalize">{p.verification_status}</strong>
                        </p>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiPost(`/api/admin/verifications/providers/${p.id}/status`, { decision: 'approved' });
                              showToast('Provider verified.');
                              await loadAll();
                            } catch (err) {
                              showToast(err instanceof Error ? err.message : 'Requirements not met.', 'error');
                            }
                          }}
                          className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-xs font-semibold transition-colors"
                        >
                          Approve Provider
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiPost(`/api/admin/verifications/providers/${p.id}/status`, { decision: 'rejected', reason: 'Documents incomplete' });
                            showToast('Provider marked rejected.');
                            await loadAll();
                          }}
                          className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl border border-mc-accent bg-mc-light-blush text-mc-primary hover:bg-mc-accent text-xs font-semibold transition-colors"
                        >
                          Reject
                        </button>
                      </div>
                    </div>

                    {/* Documents */}
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-mc-muted">Documents</p>
                      {p.documents.length === 0 ? (
                        <p className="text-xs text-mc-muted">No documents uploaded yet.</p>
                      ) : (
                        p.documents.map((doc) => (
                          <div key={doc.id} className="rounded-xl bg-mc-bg border border-mc-border p-3 flex flex-col gap-2.5 text-xs">
                            <div className="min-w-0 break-words text-mc-primary">
                              <span className="font-semibold capitalize">{doc.document_type.replace(/_/g, ' ')}</span> (<span className="break-all">{doc.file_name}</span>) ·{' '}
                              <span className="capitalize font-semibold">{doc.verification_status}</span>
                            </div>
                            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
                              <button type="button" onClick={() => void openSignedDoc(doc.id, 'provider')} className="min-h-[44px] sm:min-h-[36px] px-3 rounded-lg border border-mc-border bg-white font-semibold text-mc-soft-blue hover:text-mc-primary transition-colors">
                                View Signed URL
                              </button>
                              <input
                                type="text"
                                placeholder="Rejection reason"
                                value={rejectReasons[doc.id] || ''}
                                onChange={(e) => setRejectReasons((prev) => ({ ...prev, [doc.id]: e.target.value }))}
                                className="w-full sm:w-44 min-h-[44px] sm:min-h-[36px] rounded-lg border border-mc-border px-2.5 bg-white text-base sm:text-xs text-mc-primary"
                              />
                              <div className="flex gap-2">
                                <button type="button" onClick={() => void handleDocDecision(p.id, doc.id, 'approved')} className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-[36px] px-3 rounded-lg bg-mc-primary hover:bg-mc-soft-blue text-white font-semibold transition-colors">
                                  Approve
                                </button>
                                <button type="button" onClick={() => void handleDocDecision(p.id, doc.id, 'rejected')} className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-[36px] px-3 rounded-lg bg-mc-accent hover:bg-mc-primary text-mc-primary hover:text-white font-semibold transition-colors">
                                  Reject
                                </button>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    {/* References */}
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-mc-muted">References</p>
                      {p.references.length === 0 ? (
                        <p className="text-xs text-mc-muted">No references added yet.</p>
                      ) : (
                        p.references.map((r) => (
                          <div key={r.id} className="rounded-xl bg-mc-bg border border-mc-border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <span className="min-w-0 break-words text-mc-primary">{r.reference_name} · {r.phone_number} ({r.relationship}) · <strong className="capitalize">{r.verification_status}</strong></span>
                            <div className="flex flex-wrap gap-2 shrink-0">
                              <button type="button" onClick={() => void handleRefDecision(p.id, r.id, 'approved')} className="min-h-[44px] sm:min-h-[36px] px-3 rounded-lg bg-mc-primary hover:bg-mc-soft-blue text-white font-semibold transition-colors">Approve Ref</button>
                              <button type="button" onClick={() => void handleRefDecision(p.id, r.id, 'rejected')} className="min-h-[44px] sm:min-h-[36px] px-3 rounded-lg bg-mc-accent hover:bg-mc-primary text-mc-primary hover:text-white font-semibold transition-colors">Reject Ref</button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    {/* Badges */}
                    <div className="pt-2 border-t border-mc-border flex flex-wrap gap-2 items-center text-xs">
                      <span className="font-semibold text-mc-muted">Badges:</span>
                      {lookups?.badgeTypes.map((bt) => {
                        const has = p.badges.includes(bt.code);
                        return (
                          <button
                            key={bt.code}
                            type="button"
                            onClick={async () => {
                              await apiPost(`/api/admin/verifications/providers/${p.id}/badge`, {
                                badgeCode: bt.code,
                                grant: !has,
                              });
                              await loadAll();
                            }}
                            className={`min-h-[44px] sm:min-h-[36px] px-3 rounded-lg border font-medium transition-colors ${
                              has ? 'bg-mc-primary text-white border-mc-primary' : 'bg-white text-mc-muted border-mc-border hover:border-mc-soft-blue'
                            }`}
                          >
                            {has ? '✓ ' : '+ '}
                            {bt.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 2. Agencies */}
          {tab === 'agencies' && (
            <div className="space-y-4">
              {agencies.length === 0 ? (
                <div className="bg-white rounded-2xl border border-mc-border p-6 sm:p-8 text-center text-[15px] sm:text-sm text-mc-muted">
                  No care agencies registered yet.
                </div>
              ) : (
                agencies.map((ag) => (
                  <div key={String(ag.id)} className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="font-display text-xl font-semibold text-mc-primary break-words">{String(ag.name)}</h2>
                        <p className="text-xs text-mc-muted break-words">
                          Reg: {String(ag.registration_number || '—')} · {String(ag.district)} · Contact: {String(ag.contact_person)} ({String(ag.contact_phone)}) · Status: <strong className="capitalize">{String(ag.verification_status)}</strong>
                        </p>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiPost(`/api/admin/verifications/agencies/${ag.id}/verify`, { decision: 'approved' });
                            showToast('Agency approved.');
                            await loadAll();
                          }}
                          className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-xs font-semibold transition-colors"
                        >
                          Approve Agency
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiPost(`/api/admin/verifications/agencies/${ag.id}/verify`, { decision: 'rejected', reason: 'Missing registration proof' });
                            showToast('Agency rejected.');
                            await loadAll();
                          }}
                          className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl border border-mc-accent bg-mc-light-blush text-mc-primary hover:bg-mc-accent text-xs font-semibold transition-colors"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                    {Array.isArray(ag.documents) && (
                      <div className="flex flex-wrap gap-3">
                        {ag.documents.map((doc: { id: string; file_name: string }) => (
                          <button
                            key={doc.id}
                            type="button"
                            onClick={() => void openSignedDoc(doc.id, 'agency')}
                            className="min-h-[44px] text-xs font-semibold text-mc-soft-blue hover:text-mc-primary underline inline-flex items-center break-all text-left"
                          >
                            View {doc.file_name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* 3. Payments Confirmation & Payouts */}
          {tab === 'payments' && (
            <div className="space-y-6">
              {/* Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
                <div className="bg-white rounded-2xl border border-mc-border p-4">
                  <p className="text-xs text-mc-muted">Total collected</p>
                  <p className="font-mono text-xl font-bold text-mc-primary mt-1">
                    {formatUgx(paymentsData?.summary.totalCollectedUgx ?? 0)}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-mc-border p-4">
                  <p className="text-xs text-mc-muted">My commission earned</p>
                  <p className="font-mono text-xl font-bold text-mc-soft-blue mt-1">
                    {formatUgx(paymentsData?.summary.commissionEarnedUgx ?? 0)}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-mc-border p-4">
                  <p className="text-xs text-mc-muted">Paid out to providers</p>
                  <p className="font-mono text-xl font-bold text-mc-primary mt-1">
                    {formatUgx(paymentsData?.summary.paidOutUgx ?? 0)}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-mc-border p-4">
                  <p className="text-xs text-mc-muted">Still owed to providers</p>
                  <p className="font-mono text-xl font-bold text-mc-accent mt-1">
                    {formatUgx(paymentsData?.summary.stillOwedUgx ?? 0)}
                  </p>
                </div>
              </div>

              {/* Payments to confirm */}
              <section className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-semibold text-mc-primary">Payments to confirm</h2>
                  <span className="text-xs font-semibold text-mc-muted">
                    {paymentsData?.paymentsToConfirm.length ?? 0} pending
                  </span>
                </div>

                {!paymentsData || paymentsData.paymentsToConfirm.length === 0 ? (
                  <p className="text-[15px] sm:text-sm text-mc-muted">
                    No Mobile Money payments awaiting confirmation right now.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {paymentsData.paymentsToConfirm.map((p) => {
                      const isRejectOpen = rejectOpenId === p.id;
                      const isBusy = busyPaymentId === p.id;
                      return (
                        <div key={p.id} className="rounded-xl border border-mc-border bg-mc-bg p-4 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-sm">
                            <div className="min-w-0 break-words space-y-1">
                              <p className="font-semibold text-mc-primary flex flex-wrap items-center gap-2">
                                <span>{p.family_name} → {p.provider_name}</span>
                                {(p.is_guest || p.is_quick_care) && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-mc-light-blush border border-mc-accent text-[11px] font-semibold text-mc-primary">
                                    Guest{p.reference_code ? ` · ${p.reference_code}` : ''}
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-mc-muted">
                                {p.service_title} · Submitted {formatDateTime(p.created_at)}
                              </p>
                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-mc-primary pt-1">
                                <span>
                                  Transaction ID: <strong className="font-mono">{p.transaction_id}</strong>
                                </span>
                                <span>
                                  Payer phone: <strong className="font-mono">{p.payer_phone}</strong>
                                </span>
                                <span>
                                  Network: <strong>{p.network}</strong>
                                </span>
                              </div>
                            </div>
                            <p className="font-mono text-base font-bold text-mc-primary tabular-nums shrink-0">
                              {formatUgx(p.amount)}
                            </p>
                          </div>

                          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 items-stretch sm:items-center pt-2 border-t border-mc-border">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleConfirmPayment(p.id)}
                              className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-mc-primary hover:bg-mc-soft-blue disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                            >
                              {isBusy ? 'Processing...' : 'Confirm'}
                            </button>
                            {!isRejectOpen && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setRejectOpenId(p.id)}
                                className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl border border-mc-accent bg-mc-light-blush text-mc-primary hover:bg-mc-accent disabled:opacity-60 text-xs font-semibold transition-colors"
                              >
                                Reject
                              </button>
                            )}
                          </div>

                          {isRejectOpen && (
                            <div className="rounded-xl bg-mc-light-blush border border-mc-accent p-3 space-y-2">
                              <label htmlFor={`rej-reason-${p.id}`} className="block text-xs font-semibold text-mc-primary">
                                Short reason for rejecting (shown to the family)
                              </label>
                              <input
                                id={`rej-reason-${p.id}`}
                                type="text"
                                value={payRejectReasons[p.id] || ''}
                                onChange={(e) => setPayRejectReasons((prev) => ({ ...prev, [p.id]: e.target.value }))}
                                placeholder="e.g. Transaction ID not found or amount mismatch"
                                className="w-full min-h-[44px] rounded-xl border border-mc-border bg-white px-3 text-base sm:text-xs text-mc-primary"
                              />
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleRejectPayment(p.id)}
                                  className="min-h-[40px] px-4 rounded-lg bg-mc-accent hover:bg-mc-primary text-mc-primary hover:text-white text-xs font-semibold transition-colors"
                                >
                                  Confirm Reject
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setRejectOpenId(null)}
                                  className="min-h-[40px] px-3 rounded-lg border border-mc-border bg-white text-mc-primary text-xs font-medium"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Ready to pay out */}
              <section className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-semibold text-mc-primary">Ready to pay out</h2>
                  <span className="text-xs font-semibold text-mc-muted">
                    {paymentsData?.readyToPayOut.length ?? 0} completed &amp; held
                  </span>
                </div>

                {!paymentsData || paymentsData.readyToPayOut.length === 0 ? (
                  <p className="text-[15px] sm:text-sm text-mc-muted">
                    No completed paid bookings waiting for provider payout yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {paymentsData.readyToPayOut.map((r) => {
                      const isBusy = busyPayoutId === r.id;
                      return (
                        <div key={r.id} className="rounded-xl border border-mc-border bg-mc-bg p-4 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-sm">
                            <div className="min-w-0 break-words space-y-1">
                              <p className="font-semibold text-mc-primary">{r.provider_name}</p>
                              <p className="text-xs text-mc-muted">
                                {r.service_title} · Family: {r.family_name}
                                {r.service_received_confirmed ? ' · Family confirmed receipt' : ''}
                              </p>
                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-mc-primary pt-1">
                                <span>
                                  Payout MoMo:{' '}
                                  <strong className="font-mono">
                                    {r.payout_momo_number || 'Not saved by provider yet'}
                                  </strong>
                                </span>
                                <span>
                                  Network: <strong>{r.payout_momo_network || 'MTN'}</strong>
                                </span>
                                <span className="text-mc-muted">
                                  Total {formatUgx(r.total_amount)} · Commission {formatUgx(r.commission_amount)}
                                </span>
                              </div>
                            </div>
                            <div className="sm:text-right shrink-0 tabular-nums">
                              <p className="text-[11px] text-mc-muted">Provider payout</p>
                              <p className="font-mono text-base font-bold text-mc-primary">
                                {formatUgx(r.provider_amount)}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center pt-2 border-t border-mc-border">
                            <input
                              type="text"
                              value={payoutTxIds[r.id] || ''}
                              onChange={(e) => setPayoutTxIds((prev) => ({ ...prev, [r.id]: e.target.value }))}
                              placeholder="Enter payout MoMo transaction ID"
                              className="w-full sm:flex-1 min-h-[44px] rounded-xl border border-mc-border bg-white px-3 text-base sm:text-xs text-mc-primary"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleMarkPaidOut(r.id)}
                              className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-mc-primary hover:bg-mc-soft-blue disabled:opacity-60 text-white text-xs font-semibold transition-colors shrink-0"
                            >
                              {isBusy ? 'Saving...' : 'Mark as paid out'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Recent payouts history */}
              {paymentsData && paymentsData.paidOutHistory.length > 0 && (
                <section className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-3">
                  <h2 className="font-display text-lg font-semibold text-mc-primary">Recent Payouts Sent</h2>
                  <div className="space-y-2">
                    {paymentsData.paidOutHistory.map((item) => (
                      <div key={item.id} className="rounded-xl border border-mc-border p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 tabular-nums">
                        <div className="min-w-0 break-words">
                          <p className="font-semibold text-mc-primary">{item.provider_name} · {item.service_title}</p>
                          <p className="text-mc-muted">
                            Tx: <span className="font-mono">{item.payout_transaction_id || '—'}</span> · {item.payout_momo_network} {item.payout_momo_number || ''} · {formatDateTime(item.payout_date)}
                          </p>
                        </div>
                        <span className="font-mono font-semibold text-mc-soft-blue shrink-0">
                          {formatUgx(item.provider_amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* 4. Bookings & Manual Payment */}
          {tab === 'bookings' && (
            <div className="space-y-3">
              {bookings.length === 0 ? (
                <div className="bg-white rounded-2xl border border-mc-border p-6 sm:p-8 text-center text-[15px] sm:text-sm text-mc-muted">No bookings yet.</div>
              ) : (
                bookings.map((b) => {
                  const bid = String(b.id);
                  return (
                    <div key={bid} className="bg-white rounded-2xl border border-mc-border p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row justify-between gap-2 text-sm">
                        <div className="min-w-0 break-words">
                          <p className="font-semibold text-mc-primary flex flex-wrap items-center gap-2">
                            <span>{String(b.service_title)} — {String(b.family_name)} → {String(b.provider_name)}</span>
                            {(Boolean(b.is_guest) || Boolean(b.is_quick_care)) && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-mc-light-blush border border-mc-accent text-[11px] font-semibold text-mc-primary">
                                Guest{b.reference_code ? ` · ${String(b.reference_code)}` : ''}
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-mc-muted">
                            Status: <strong className="capitalize">{String(b.status)}</strong> · Payment: <strong className="capitalize">{String(b.payment_status || 'unpaid').replace(/_/g, ' ')}</strong>
                            {b.transaction_id ? ` · Tx ID: ${String(b.transaction_id)}` : ''}
                            {b.network ? ` (${String(b.network)})` : ''}
                            {b.payer_phone ? ` from ${String(b.payer_phone)}` : ''}
                          </p>
                        </div>
                        <p className="font-mono font-semibold text-mc-primary tabular-nums shrink-0">{formatUgx(Number(b.total_amount))}</p>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 items-stretch sm:items-center">
                        <input
                          type="text"
                          placeholder="Manual payment reference (e.g. MOMO-12345)"
                          value={manualRefs[bid] ?? (b.transaction_id ? String(b.transaction_id) : '')}
                          onChange={(e) => setManualRefs((prev) => ({ ...prev, [bid]: e.target.value }))}
                          className="w-full sm:flex-1 sm:min-w-[220px] min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-xs text-mc-primary"
                        />
                        <button
                          type="button"
                          onClick={() => void handleManualPayment(bid)}
                          className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-xs font-semibold transition-colors"
                        >
                          Record Manual Payment
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiPost(`/api/admin/bookings/${bid}/refund`, { reason: 'Admin refund' });
                            showToast('Booking marked refunded.');
                            await loadAll();
                          }}
                          className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl border border-mc-accent bg-mc-light-blush text-mc-primary hover:bg-mc-accent text-xs font-semibold transition-colors"
                        >
                          Mark Refunded
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* 4. Reports & Disputes */}
          {tab === 'reports' && (
            <div className="space-y-3">
              {reports.length === 0 ? (
                <div className="bg-white rounded-2xl border border-mc-border p-6 sm:p-8 text-center text-[15px] sm:text-sm text-mc-muted">No safety reports or disputes.</div>
              ) : (
                reports.map((r) => (
                  <div key={String(r.id)} className="bg-white rounded-2xl border border-mc-border p-5 space-y-3 text-sm">
                    <div className="flex flex-col sm:flex-row justify-between gap-1.5 sm:gap-2">
                      <div className="min-w-0 break-words">
                        <p className="font-semibold text-mc-primary">
                          {Number(r.is_emergency) === 1 ? 'EMERGENCY: ' : ''}{String(r.reason)}
                        </p>
                        <p className="text-xs text-mc-muted">
                          Reporter: {String(r.reporter_name)} · Target: {String(r.target_name || 'N/A')} · Status: <strong className="capitalize">{String(r.status)}</strong>
                        </p>
                      </div>
                      <span className="text-xs text-mc-muted shrink-0">{formatDateTime(String(r.created_at))}</span>
                    </div>
                    <p className="text-[15px] sm:text-sm text-mc-muted break-words">{String(r.details)}</p>
                    <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiPatch(`/api/admin/reports/${r.id}`, { status: 'investigating', adminNotes: 'Under investigation' });
                          await loadAll();
                        }}
                        className="w-full sm:w-auto min-h-[44px] sm:min-h-[36px] px-3.5 rounded-lg border border-mc-border text-mc-primary hover:bg-mc-light-blue text-xs font-semibold transition-colors"
                      >
                        Mark Investigating
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiPatch(`/api/admin/reports/${r.id}`, { status: 'resolved', adminNotes: 'Resolved by admin' });
                          await loadAll();
                        }}
                        className="w-full sm:w-auto min-h-[44px] sm:min-h-[36px] px-3.5 rounded-lg bg-mc-primary hover:bg-mc-soft-blue text-white text-xs font-semibold transition-colors"
                      >
                        Mark Resolved
                      </button>
                      {Boolean(r.target_user_id) && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiPatch(`/api/admin/reports/${r.id}`, {
                              status: 'investigating',
                              adminNotes: 'Target suspended pending investigation',
                              suspendTarget: true,
                            });
                            showToast('Target account suspended.');
                            await loadAll();
                          }}
                          className="w-full sm:w-auto min-h-[44px] sm:min-h-[36px] px-3.5 rounded-lg bg-mc-accent hover:bg-mc-primary text-mc-primary hover:text-white text-xs font-semibold transition-colors"
                        >
                          Suspend Reported User
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 5. Users Management */}
          {tab === 'users' && (
            <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
              <div className="flex gap-3">
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search users by name, email, phone, or role..."
                  className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
                />
              </div>
              <div className="space-y-2">
                {users.map((u) => {
                  const uid = String(u.id);
                  return (
                    <div key={uid} className="rounded-xl border border-mc-border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-sm">
                      <div className="min-w-0 break-words">
                        <p className="font-semibold text-mc-primary">{String(u.full_name)} <span className="text-xs font-normal text-mc-muted capitalize">({String(u.role)})</span></p>
                        <p className="text-xs text-mc-muted break-all">{String(u.email || u.phone_number || '')} · Status: <strong className="capitalize">{String(u.status)}</strong></p>
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs shrink-0">
                        {u.status === 'active' ? (
                          <button type="button" onClick={() => void handleUserAction(uid, 'suspend')} className="min-h-[44px] sm:min-h-[36px] px-3 rounded-lg border border-mc-accent bg-mc-light-blush text-mc-primary hover:bg-mc-accent font-semibold transition-colors">Suspend</button>
                        ) : (
                          <button type="button" onClick={() => void handleUserAction(uid, 'reactivate')} className="min-h-[44px] sm:min-h-[36px] px-3 rounded-lg border border-mc-soft-blue text-mc-soft-blue hover:bg-mc-light-blue font-semibold transition-colors">Reactivate</button>
                        )}
                        <button type="button" onClick={() => void handleUserAction(uid, 'remove')} className="min-h-[44px] sm:min-h-[36px] px-3 rounded-lg bg-mc-light-blush border border-mc-accent text-mc-primary hover:bg-mc-accent font-semibold transition-colors">Remove</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 6. Revenue, Settings & Audit Log */}
          {tab === 'revenue' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
                <h2 className="font-display text-xl font-semibold text-mc-primary">Revenue by Month</h2>
                {revenue?.commissionByMonth.length === 0 ? (
                  <p className="text-[15px] sm:text-sm text-mc-muted">No completed booking revenue recorded yet.</p>
                ) : (
                  <div className="space-y-2 tabular-nums">
                    {revenue?.commissionByMonth.map((row) => (
                      <div key={String(row.month)} className="rounded-xl border border-mc-border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-sm">
                        <span className="font-mono font-semibold text-mc-primary">{String(row.month)} ({String(row.completed_bookings)} bookings)</span>
                        <span className="font-mono text-mc-soft-blue font-semibold break-words">Commission {formatUgx(Number(row.commission_ugx))} · Gross {formatUgx(Number(row.gross_ugx))}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
                <h2 className="font-display text-xl font-semibold text-mc-primary">Payment &amp; Commission Settings</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="adm-comm" className="block text-xs font-semibold text-mc-primary mb-1">Commission rate (%)</label>
                    <input id="adm-comm" type="number" min={0} max={40} value={commissionPct} onChange={(e) => setCommissionPct(Number(e.target.value))} className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary" />
                  </div>
                  <div>
                    <label htmlFor="adm-pay-mode" className="block text-xs font-semibold text-mc-primary mb-1">Payment mode</label>
                    <select
                      id="adm-pay-mode"
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value as 'manual' | 'pesapal' | 'flutterwave')}
                      className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm bg-white text-mc-primary"
                    >
                      <option value="manual">Manual Mobile Money</option>
                      <option value="pesapal" disabled>Pesapal (coming soon)</option>
                      <option value="flutterwave" disabled>Flutterwave (coming soon)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="adm-momo-num" className="block text-xs font-semibold text-mc-primary mb-1">Platform MoMo number</label>
                    <input id="adm-momo-num" type="tel" value={platformMomoNumber} onChange={(e) => setPlatformMomoNumber(e.target.value)} placeholder="+256773434081" className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary" />
                  </div>
                  <div>
                    <label htmlFor="adm-momo-name" className="block text-xs font-semibold text-mc-primary mb-1">Platform MoMo name</label>
                    <input id="adm-momo-name" type="text" value={platformMomoName} onChange={(e) => setPlatformMomoName(e.target.value)} placeholder="MamaCare Uganda Ltd" className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary" />
                  </div>
                  <div>
                    <label htmlFor="adm-nin-vfee" className="block text-xs font-semibold text-mc-primary mb-1">NIN verification fee (UGX)</label>
                    <input id="adm-nin-vfee" type="number" min={0} step={100} value={ninVerificationFee} onChange={(e) => setNinVerificationFee(Number(e.target.value))} className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary" />
                  </div>
                  <div>
                    <label htmlFor="adm-vfee" className="block text-xs font-semibold text-mc-primary mb-1">Provider onboarding fee (UGX)</label>
                    <input id="adm-vfee" type="number" min={0} step={5000} value={verificationFeeUgx} onChange={(e) => setVerificationFeeUgx(Number(e.target.value))} className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary" />
                  </div>
                  <div className="flex items-end">
                    <label className="min-h-[44px] flex items-center gap-2 text-sm text-mc-primary cursor-pointer">
                      <input type="checkbox" checked={verificationFeeEnabled} onChange={(e) => setVerificationFeeEnabled(e.target.checked)} className="w-5 h-5 accent-mc-primary" />
                      <span>Charge onboarding fee</span>
                    </label>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiPatch('/api/admin/settings', {
                        commissionPercent: commissionPct,
                        commissionRatePercent: commissionPct,
                        paymentMode,
                        platformMomoNumber,
                        platformMomoName,
                        verificationFee: ninVerificationFee,
                        verificationFeeUgx,
                        verificationFeeEnabled,
                      });
                      await refreshLookups();
                      showToast('Payment & platform settings updated.');
                      await loadAll();
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Could not save settings.', 'error');
                    }
                  }}
                  className="w-full sm:w-auto min-h-[48px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold transition-colors"
                >
                  Save Settings
                </button>
              </div>

              <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-3">
                <h2 className="font-display text-xl font-semibold text-mc-primary">Audit Log</h2>
                {auditLogs.length === 0 ? (
                  <p className="text-[15px] sm:text-sm text-mc-muted">No admin audit entries yet.</p>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {auditLogs.map((log) => (
                      <div key={String(log.id)} className="text-xs border-b border-mc-border pb-2 flex flex-col sm:flex-row justify-between gap-1 sm:gap-4">
                        <span className="min-w-0 break-words text-mc-primary">
                          <strong>{String(log.admin_name)}</strong> · {String(log.action)} · {String(log.target_type)}:{String(log.target_id).slice(0, 8)}
                          {log.details ? ` (${String(log.details)})` : ''}
                        </span>
                        <span className="text-mc-muted shrink-0">{formatDateTime(String(log.created_at))}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Admin-only Private Verification File Modal */}
      {previewFile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewFile.label}
          className="fixed inset-0 z-50 bg-mc-primary/50 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-mc-border shadow-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-mc-border">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-semibold text-mc-primary">{previewFile.label}</h2>
                <p className="text-xs text-mc-muted truncate">{previewFile.fileName}</p>
              </div>
              <button
                type="button"
                onClick={closePrivatePreview}
                aria-label="Close document preview"
                className="min-h-[40px] min-w-[40px] rounded-xl border border-mc-border flex items-center justify-center text-mc-primary hover:bg-mc-bg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {previewFile.isPdf ? (
              <div className="space-y-3">
                <iframe
                  src={previewFile.url}
                  title={previewFile.label}
                  className="w-full h-[60vh] rounded-xl border border-mc-border"
                />
                <a
                  href={previewFile.url}
                  download={previewFile.fileName}
                  className="min-h-[44px] px-4 rounded-xl bg-mc-primary text-white text-xs font-semibold inline-flex items-center gap-2"
                >
                  <FileText className="w-4 h-4" />
                  <span>Download PDF</span>
                </a>
              </div>
            ) : (
              <div className="bg-mc-bg rounded-xl border border-mc-border p-2 flex items-center justify-center max-h-[70vh] overflow-auto">
                <img
                  src={previewFile.url}
                  alt={previewFile.label}
                  className="max-w-full max-h-[65vh] object-contain rounded-lg"
                />
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={closePrivatePreview}
                className="min-h-[44px] px-5 rounded-xl border border-mc-border bg-white hover:bg-mc-bg text-sm font-medium text-mc-primary"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
