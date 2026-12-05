import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, PhoneCall, ReceiptText, Send, ShieldAlert, Star, X } from 'lucide-react';
import { apiGet, apiPost, formatDateTime, formatUgx } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ReceiptModal, type ReceiptModalData } from '../components/ReceiptModal';

interface BookingDetailData {
  booking: {
    id: string;
    family_id: string;
    provider_id: string;
    service_title: string;
    category_name: string;
    scope_of_practice: string;
    date?: string;
    quantity?: number;
    unit_price?: number;
    start_at: string;
    end_at: string;
    booking_type: string;
    notes: string | null;
    total_amount: number;
    platform_fee: number;
    provider_earnings: number;
    commission_amount?: number;
    provider_amount?: number;
    commission_percent_used?: number | null;
    deposit_amount: number;
    status: string;
    payment_status?: string;
    payment_rejection_reason?: string | null;
    payout_transaction_id?: string | null;
    payout_date?: string | null;
    service_received_confirmed?: boolean;
    service_received_at?: string | null;
    decline_reason: string | null;
    family_name: string;
    family_phone: string;
    family_private_address: string;
    family_district: string | null;
    provider_name: string;
    provider_phone: string;
    provider_district: string | null;
    contact_unlocked: boolean;
    is_quick_care?: boolean;
    is_guest?: boolean;
    reference_code?: string | null;
    receipt?: {
      receipt_number: string;
      payment_date: string;
      network: string;
      transaction_id: string;
      amount_paid: number;
    } | null;
  };
  history: { id: string; from_status: string | null; to_status: string; changed_by_name: string | null; note: string | null; created_at: string }[];
  payments: { id: string; payment_type: string; method: string; network?: string; payer_phone?: string; amount_ugx: number; status: string; transaction_reference: string; created_at: string }[];
  review: { id: string; rating: number; comment: string; created_at: string } | null;
}

interface PaymentConfigResponse {
  onlineEnabled: boolean;
  paymentMode?: 'manual' | 'pesapal' | 'flutterwave';
  commissionPercent?: number;
  platformMomoNumber?: string;
  platformMomoName?: string;
  message: string;
}

interface ChatMessage {
  id: string;
  sender_id: string;
  sender_name: string;
  body: string;
  created_at: string;
}

export function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { showToast, confirmAction } = useToast();

  const [data, setData] = useState<BookingDetailData | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfigResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Action states
  const [declineReason, setDeclineReason] = useState('');
  const [chatText, setChatText] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  // Manual Mobile Money payment states
  const [payOpen, setPayOpen] = useState(searchParams.get('pay') === '1');
  const [momoNetwork, setMomoNetwork] = useState<'MTN' | 'Airtel'>('MTN');
  const [momoPhone, setMomoPhone] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [paying, setPaying] = useState(false);

  // Review states
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Emergency & Report states
  const [emergencyModal, setEmergencyModal] = useState<{
    emergencyNumbers: { label: string; number: string }[];
    message: string;
  } | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Safety or conduct concern');
  const [reportDetails, setReportDetails] = useState('');
  const [activeReceipt, setActiveReceipt] = useState<ReceiptModalData | null>(null);

  const loadAll = useCallback(async () => {
    if (!id) return;
    try {
      const [bk, msgRes, payCfg] = await Promise.all([
        apiGet<BookingDetailData>(`/api/bookings/${id}`),
        apiGet<{ messages: ChatMessage[] }>(`/api/messages/booking/${id}`).catch(() => ({ messages: [] })),
        apiGet<PaymentConfigResponse>('/api/payments/config').catch(() => null),
      ]);
      setData(bk);
      setMessages(msgRes.messages);
      if (payCfg) setPaymentConfig(payCfg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load booking.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleStatusAction = async (action: 'accept' | 'decline' | 'start' | 'complete' | 'cancel') => {
    if (!id) return;
    if (action === 'cancel') {
      const ok = await confirmAction({
        title: 'Cancel this booking?',
        description: 'Cancelling notifies the other party and stops this booking from moving forward.',
        confirmLabel: 'Yes, cancel booking',
        destructive: true,
      });
      if (!ok) return;
    }
    try {
      await apiPost(`/api/bookings/${id}/status`, {
        action,
        reason: action === 'decline' ? declineReason : '',
      });
      showToast(`Booking ${action}ed.`);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  };

  const handleConfirmServiceReceived = async () => {
    if (!id) return;
    try {
      await apiPost(`/api/bookings/${id}/confirm-received`, {});
      showToast('Thank you for confirming service received.');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not confirm receipt.', 'error');
    }
  };

  const handleInitiatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setPaying(true);
    try {
      const res = await apiPost<{ onlineEnabled: boolean; initiated: boolean; message: string; redirectUrl?: string | null }>(
        '/api/payments/initiate',
        { bookingId: id, network: momoNetwork, payerPhone: momoPhone, transactionId }
      );
      showToast(res.message, res.initiated ? 'success' : 'info');
      setTransactionId('');
      setPayOpen(false);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Payment error.', 'error');
    } finally {
      setPaying(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !chatText.trim()) return;
    setSendingChat(true);
    try {
      const res = await apiPost<{ message: ChatMessage }>(`/api/messages/booking/${id}`, {
        body: chatText,
      });
      setMessages((prev) => [...prev, res.message]);
      setChatText('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Message failed.', 'error');
    } finally {
      setSendingChat(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setSubmittingReview(true);
    try {
      await apiPost('/api/reviews', { bookingId: id, rating, comment });
      showToast('Thank you! Your review has been published.');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Review failed.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleEmergency = async () => {
    if (!id) return;
    try {
      const res = await apiPost<{
        emergencyNumbers: { label: string; number: string }[];
        message: string;
      }>(`/api/bookings/${id}/emergency`, {
        details: 'Emergency button pressed on active booking.',
      });
      setEmergencyModal(res);
      showToast('Emergency alert sent to MamaCare admins.', 'error');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Emergency trigger failed.', 'error');
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    const targetUserId = user?.id === data.booking.family_id ? data.booking.provider_id : data.booking.family_id;
    try {
      await apiPost('/api/reports', {
        bookingId: data.booking.id,
        targetUserId,
        reason: reportReason,
        details: reportDetails,
      });
      showToast('Safety report submitted.');
      setReportOpen(false);
      setReportDetails('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not submit report.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="h-72 rounded-2xl bg-white border border-mc-border animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="bg-white rounded-2xl border border-mc-border p-8 text-center">
          <p className="text-base text-mc-primary font-medium">{error || 'Booking not found.'}</p>
          <Link to="/bookings" className="mt-4 inline-block text-sm font-semibold text-mc-soft-blue hover:text-mc-primary underline">
            Back to bookings
          </Link>
        </div>
      </div>
    );
  }

  const b = data.booking;
  const isFamily = user?.id === b.family_id;
  const isProvider = user?.id === b.provider_id;
  const payStatus = b.payment_status || 'unpaid';
  const isPaidBooking = ['paid_held', 'paid_out', 'confirmed'].includes(payStatus);
  const canProviderComplete = ['paid_held', 'confirmed'].includes(payStatus);
  const isActiveBooking = ['requested', 'accepted', 'awaiting_payment', 'confirmed', 'in_progress'].includes(b.status);

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link to="/bookings" className="min-h-[44px] inline-flex items-center text-sm font-medium text-mc-soft-blue hover:text-mc-primary hover:underline">
          ← Back to My Bookings
        </Link>
        {isActiveBooking && (
          <button
            type="button"
            onClick={handleEmergency}
            className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-mc-accent hover:bg-mc-primary text-mc-primary hover:text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <PhoneCall className="w-4 h-4" />
            <span>Emergency Alert (999 / 112)</span>
          </button>
        )}
      </div>

      {/* Emergency Modal */}
      {emergencyModal && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-mc-primary/40 flex items-end sm:items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div className="rounded-2xl bg-mc-light-blush border border-mc-accent w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-display text-xl font-bold text-mc-primary">
                Emergency Procedure &amp; Numbers
              </h2>
              <button
                type="button"
                onClick={() => setEmergencyModal(null)}
                aria-label="Close emergency panel"
                className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-xl text-mc-primary hover:bg-mc-accent/20 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-[15px] sm:text-sm font-medium text-mc-primary">{emergencyModal.message}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {emergencyModal.emergencyNumbers.map((em) => (
                <a
                  key={em.number}
                  href={`tel:${em.number}`}
                  className="min-h-[48px] px-4 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white font-semibold flex items-center justify-between transition-colors"
                >
                  <span>{em.label}</span>
                  <span className="font-mono text-lg">{em.number}</span>
                </a>
              ))}
            </div>
            <ol className="list-decimal pl-5 text-[15px] sm:text-sm text-mc-primary space-y-1">
              <li>Ensure immediate physical safety first.</li>
              <li>Call emergency services (999 / 112) or medical help.</li>
              <li>Your in-app emergency alert has been sent to MamaCare admins.</li>
              <li>Submit any extra incident details within 24 hours.</li>
              <li>MamaCare may suspend accounts pending investigation.</li>
            </ol>
            <button
              type="button"
              onClick={() => setEmergencyModal(null)}
              className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl border border-mc-accent bg-white hover:bg-mc-light-blue text-sm font-semibold text-mc-primary transition-colors"
            >
              Close emergency panel
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6 min-w-0">
          {/* Summary */}
          <section className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-mono text-mc-muted">Booking #{b.id.slice(0, 8)}</p>
                <h1 className="font-display text-[clamp(1.375rem,3.5vw,1.625rem)] font-semibold text-mc-primary mt-0.5 break-words">
                  {b.service_title}
                </h1>
                <p className="text-[15px] sm:text-sm text-mc-muted mt-1">
                  {b.category_name} · <span className="capitalize">{b.booking_type.replace('_', '-')}</span>
                </p>
              </div>
              <div className="sm:text-right shrink-0">
                <p className="text-sm font-semibold text-mc-soft-blue capitalize">
                  Status: {b.status.replace('_', ' ')}
                </p>
                <p className="text-xs text-mc-muted mt-0.5">
                  {formatDateTime(b.start_at)} → {formatDateTime(b.end_at)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-mc-border text-[15px] sm:text-sm">
              <div className="min-w-0 break-words">
                <p className="text-xs font-semibold text-mc-muted">Family</p>
                <p className="font-semibold text-mc-primary mt-0.5">{b.family_name}</p>
                <p className="text-mc-muted">Phone: {b.family_phone}</p>
                <p className="text-mc-muted">
                  Address: {b.family_private_address}
                </p>
              </div>
              <div className="min-w-0 break-words">
                <p className="text-xs font-semibold text-mc-muted">Care Provider</p>
                <p className="font-semibold text-mc-primary mt-0.5">{b.provider_name}</p>
                <p className="text-mc-muted">Phone: {b.provider_phone}</p>
                <p className="text-mc-muted">District: {b.provider_district || 'Kampala'}</p>
              </div>
            </div>

            {b.notes && (
              <div className="pt-3 border-t border-mc-border text-[15px] sm:text-sm break-words">
                <p className="font-semibold text-mc-primary">Care Notes</p>
                <p className="text-mc-muted mt-1">{b.notes}</p>
              </div>
            )}

            <div className="rounded-xl bg-mc-light-blush border border-mc-accent p-3.5 text-xs text-mc-primary flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-mc-accent shrink-0 mt-0.5" />
              <span>
                No provider may offer diagnosis, prescriptions or medical treatment unless they are a verified licensed nurse or midwife.
              </span>
            </div>

            {/* Role Actions */}
            <div className="pt-3 border-t border-mc-border flex flex-col sm:flex-row sm:flex-wrap gap-3">
              {isProvider && b.status === 'requested' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleStatusAction('accept')}
                    className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold transition-colors"
                  >
                    Accept Booking
                  </button>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:flex-1">
                    <input
                      type="text"
                      value={declineReason}
                      onChange={(e) => setDeclineReason(e.target.value)}
                      placeholder="Optional decline reason"
                      className="min-h-[44px] w-full sm:flex-1 rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
                    />
                    <button
                      type="button"
                      onClick={() => handleStatusAction('decline')}
                      className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl border border-mc-accent bg-mc-light-blush text-mc-primary hover:bg-mc-accent text-sm font-semibold shrink-0 transition-colors"
                    >
                      Decline
                    </button>
                  </div>
                </>
              )}

              {isProvider && b.status === 'confirmed' && (
                <button
                  type="button"
                  onClick={() => handleStatusAction('start')}
                  className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold transition-colors"
                >
                  Start Care Session
                </button>
              )}

              {isProvider && canProviderComplete && ['accepted', 'confirmed', 'in_progress'].includes(b.status) && (
                <button
                  type="button"
                  onClick={() => handleStatusAction('complete')}
                  className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold transition-colors"
                >
                  Mark job completed
                </button>
              )}

              {isFamily && isPaidBooking && !b.service_received_confirmed && (
                <button
                  type="button"
                  onClick={() => void handleConfirmServiceReceived()}
                  className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl border border-mc-soft-blue bg-mc-light-blue hover:bg-mc-soft-blue hover:text-white text-mc-primary text-sm font-semibold transition-colors"
                >
                  Confirm service received
                </button>
              )}

              {isFamily && b.service_received_confirmed && (
                <span className="inline-flex items-center min-h-[44px] px-4 rounded-xl bg-mc-light-blue text-xs font-semibold text-mc-soft-blue">
                  Service received confirmed
                </span>
              )}

              {(isFamily || isProvider) && ['requested', 'accepted', 'awaiting_payment', 'confirmed'].includes(b.status) && (
                <button
                  type="button"
                  onClick={() => handleStatusAction('cancel')}
                  className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl border border-mc-border text-mc-primary hover:bg-mc-light-blush text-sm font-medium transition-colors"
                >
                  Cancel Booking
                </button>
              )}
            </div>
          </section>

          {/* Payment Section */}
          <section className="bg-white rounded-2xl border border-mc-border p-6 space-y-4">
            <h2 className="font-display text-xl font-semibold text-mc-primary">Payment &amp; Breakdown</h2>
            <div className="space-y-1.5 text-sm tabular-nums">
              <div className="flex justify-between">
                <span className="text-mc-muted">Total booking price</span>
                <span className="font-mono font-semibold text-mc-primary">{formatUgx(b.total_amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-mc-muted">
                  Platform fee{b.commission_percent_used != null ? ` (${b.commission_percent_used}%)` : ''}
                </span>
                <span className="font-mono text-mc-primary">{formatUgx(b.commission_amount ?? b.platform_fee)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-mc-primary font-medium">Provider net earnings</span>
                <span className="font-mono font-semibold text-mc-primary">{formatUgx(b.provider_amount ?? b.provider_earnings)}</span>
              </div>
            </div>

            {isFamily && (['accepted', 'awaiting_payment'].includes(b.status) || Boolean(b.is_quick_care || b.is_guest)) && (
              <div className="pt-4 border-t border-mc-border space-y-3">
                {payStatus === 'awaiting_confirmation' ? (
                  <div className="rounded-xl bg-mc-light-blue border border-mc-border p-4 text-sm text-mc-primary space-y-1">
                    <p className="font-semibold">Payment awaiting confirmation</p>
                    <p className="text-xs text-mc-muted">
                      Your Mobile Money transaction details have been submitted and are being verified by MamaCare.
                    </p>
                  </div>
                ) : isPaidBooking ? null : (
                  <>
                    {b.payment_rejection_reason && (
                      <div className="rounded-xl bg-mc-light-blush border border-mc-accent p-4 text-sm text-mc-primary space-y-1">
                        <p className="font-semibold">Previous payment was rejected</p>
                        <p className="text-xs text-mc-primary">
                          Reason: {b.payment_rejection_reason}. Please verify your Mobile Money transfer and submit again below.
                        </p>
                      </div>
                    )}
                    {!payOpen ? (
                      <button
                        type="button"
                        onClick={() => setPayOpen(true)}
                        className="w-full min-h-[48px] rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white font-semibold text-sm transition-colors"
                      >
                        {b.payment_rejection_reason ? 'Pay again' : 'Pay now'}
                      </button>
                    ) : (
                  <form onSubmit={handleInitiatePayment} className="rounded-xl bg-mc-light-blue border border-mc-border p-4 space-y-3">
                    <p className="text-sm font-medium text-mc-primary leading-relaxed">
                      Send {formatUgx(b.total_amount)} via MTN/Airtel Money to{' '}
                      <strong className="font-mono">{paymentConfig?.platformMomoNumber || '+256773434081'}</strong>{' '}
                      (<strong>{paymentConfig?.platformMomoName || 'MamaCare Uganda'}</strong>), then enter your transaction ID below.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="pay-method" className="block text-xs font-semibold text-mc-primary mb-1">Network</label>
                        <select
                          id="pay-method"
                          value={momoNetwork}
                          onChange={(e) => setMomoNetwork(e.target.value === 'Airtel' ? 'Airtel' : 'MTN')}
                          className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm bg-white text-mc-primary"
                        >
                          <option value="MTN">MTN Money</option>
                          <option value="Airtel">Airtel Money</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="pay-phone" className="block text-xs font-semibold text-mc-primary mb-1">Phone number paid from</label>
                        <input
                          id="pay-phone"
                          type="tel"
                          required
                          value={momoPhone}
                          onChange={(e) => setMomoPhone(e.target.value)}
                          placeholder="0772123456 or +256772123456"
                          className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm bg-white text-mc-primary"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="pay-txid" className="block text-xs font-semibold text-mc-primary mb-1">Transaction ID</label>
                      <input
                        id="pay-txid"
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

                    <div className="flex flex-col sm:flex-row gap-2">
                      <button
                        type="submit"
                        disabled={paying}
                        className="flex-1 min-h-[48px] rounded-xl bg-mc-primary hover:bg-mc-soft-blue disabled:opacity-60 text-white font-semibold text-sm transition-colors"
                      >
                        {paying ? 'Submitting payment details...' : 'Submit Payment Details'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPayOpen(false)}
                        className="min-h-[44px] px-4 rounded-xl border border-mc-border bg-white text-mc-primary text-sm font-medium"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                    )}
                  </>
                )}
              </div>
            )}

            {payStatus === 'paid_held' && (
              <div className="rounded-xl bg-mc-light-blue border border-mc-border p-4 text-sm text-mc-primary space-y-1">
                <p className="font-semibold">Payment confirmed (held safely by MamaCare)</p>
                <p className="text-xs text-mc-muted">
                  Funds are held until care is completed. Once the caregiver marks the job completed, MamaCare sends their payout.
                </p>
              </div>
            )}

            {payStatus === 'paid_out' && (
              <div className="rounded-xl bg-mc-light-blue border border-mc-border p-4 text-sm text-mc-primary space-y-1">
                <p className="font-semibold">Provider paid out</p>
                <p className="text-xs text-mc-muted">
                  Payout sent to caregiver{b.payout_transaction_id ? ` (MoMo Tx: ${b.payout_transaction_id})` : ''}.
                </p>
              </div>
            )}

            {isFamily && isPaidBooking && b.receipt && (
              <button
                type="button"
                onClick={() =>
                  setActiveReceipt({
                    receiptNumber: b.receipt!.receipt_number,
                    bookingId: b.id,
                    familyName: b.family_name,
                    providerName: b.provider_name,
                    serviceTitle: b.service_title,
                    serviceDates: b.date
                      ? `${b.date} · ${b.quantity || 1} ${(b.quantity || 1) === 1 ? 'day/shift' : 'days/shifts'}`
                      : `${formatDateTime(b.start_at)} → ${formatDateTime(b.end_at)}`,
                    amountPaid: b.receipt!.amount_paid || b.total_amount,
                    paymentDate: b.receipt!.payment_date,
                    network: b.receipt!.network,
                    transactionId: b.receipt!.transaction_id,
                  })
                }
                className="w-full min-h-[44px] px-4 rounded-xl border border-mc-border bg-mc-bg hover:bg-mc-light-blue text-mc-primary text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <ReceiptText className="w-4 h-4 text-mc-soft-blue" />
                <span>View receipt</span>
              </button>
            )}

            {data.payments.length > 0 && (
              <div className="pt-4 border-t border-mc-border space-y-2">
                <p className="text-xs font-semibold text-mc-muted">Payment Receipts</p>
                {data.payments.map((p) => (
                  <div key={p.id} className="rounded-xl bg-mc-bg border border-mc-border p-3 text-xs flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-mc-primary break-all">{p.transaction_reference}</p>
                      <p className="text-mc-muted uppercase">{p.method.replace('_', ' ')} · {formatDateTime(p.created_at)}</p>
                    </div>
                    <div className="sm:text-right shrink-0">
                      <p className="font-mono font-semibold text-mc-primary tabular-nums">{formatUgx(p.amount_ugx)}</p>
                      <p className="capitalize font-semibold text-mc-soft-blue">{p.status}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Review Section */}
          {b.status === 'completed' && (
            <section className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-xl font-semibold text-mc-primary">Booking Review</h2>
              {data.review ? (
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-mc-primary inline-flex items-center gap-1">
                    <Star className="w-4 h-4 text-mc-gold fill-mc-gold" /> {data.review.rating} / 5 stars
                  </p>
                  <p className="text-[15px] sm:text-sm text-mc-muted break-words">{data.review.comment}</p>
                </div>
              ) : isFamily ? (
                <form onSubmit={handleSubmitReview} className="space-y-3">
                  <div>
                    <label htmlFor="rev-rating" className="block text-sm font-medium text-mc-primary mb-1">Rating (1 to 5 stars)</label>
                    <select
                      id="rev-rating"
                      value={rating}
                      onChange={(e) => setRating(Number(e.target.value))}
                      className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm bg-white text-mc-primary"
                    >
                      {[5, 4, 3, 2, 1].map((r) => (
                        <option key={r} value={r}>{r} stars</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="rev-comment" className="block text-sm font-medium text-mc-primary mb-1">Your experience</label>
                    <textarea
                      id="rev-comment"
                      rows={3}
                      required
                      minLength={5}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Share punctuality, infant care, and communication feedback."
                      className="w-full rounded-xl border border-mc-border p-3 text-base sm:text-sm text-mc-primary"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold transition-colors"
                  >
                    {submittingReview ? 'Submitting...' : 'Submit Review'}
                  </button>
                </form>
              ) : (
                <p className="text-[15px] sm:text-sm text-mc-muted">Waiting for the family to leave a review.</p>
              )}
            </section>
          )}
        </div>

        {/* Right Column: Chat, Timeline, Report */}
        <div className="lg:col-span-5 space-y-6 min-w-0">
          {/* Chat Thread */}
          <section className="bg-white rounded-2xl border border-mc-border p-5 space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-mc-primary">Booking Chat</h2>
              {!b.contact_unlocked && (
                <p className="text-xs text-mc-muted mt-0.5">
                  Phone numbers are automatically masked until the booking is confirmed.
                </p>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto space-y-2.5 pr-1">
              {messages.length === 0 ? (
                <p className="text-[15px] sm:text-sm text-mc-muted py-6 text-center">
                  No messages yet. Say hello to coordinate care details.
                </p>
              ) : (
                messages.map((m) => {
                  const mine = m.sender_id === user?.id;
                  return (
                    <div
                      key={m.id}
                      className={`rounded-xl p-3 text-[15px] sm:text-sm break-words ${
                        mine ? 'bg-mc-primary text-white ml-4 sm:ml-6' : 'bg-mc-bg border border-mc-border text-mc-primary mr-4 sm:mr-6'
                      }`}
                    >
                      <p className={`text-[11px] font-semibold ${mine ? 'text-white/80' : 'text-mc-muted'}`}>
                        {m.sender_name}
                      </p>
                      <p className="mt-0.5 whitespace-pre-wrap break-words">{m.body}</p>
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={handleSendChat} className="flex gap-2 pt-2 border-t border-mc-border min-w-0">
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Write a message..."
                aria-label="Write a message"
                className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-mc-border px-3 text-base sm:text-sm text-mc-primary"
              />
              <button
                type="submit"
                disabled={sendingChat}
                aria-label="Send message"
                className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white inline-flex items-center justify-center transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </section>

          {/* Status Timeline */}
          <section className="bg-white rounded-2xl border border-mc-border p-5 space-y-3">
            <h2 className="font-display text-lg font-semibold text-mc-primary">Status Timeline</h2>
            <div className="space-y-3">
              {data.history.map((h) => (
                <div key={h.id} className="text-sm pb-2.5 border-b border-mc-border last:border-0 last:pb-0">
                  <p className="font-semibold text-mc-primary capitalize">
                    {h.to_status.replace('_', ' ')}
                  </p>
                  {h.note && <p className="text-xs text-mc-muted">{h.note}</p>}
                  <p className="text-[11px] text-mc-muted mt-0.5">{formatDateTime(h.created_at)}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Report Safety Concern */}
          <section className="bg-white rounded-2xl border border-mc-border p-5">
            <button
              type="button"
              onClick={() => setReportOpen((o) => !o)}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 text-sm font-semibold text-mc-primary hover:bg-mc-light-blush rounded-xl transition-colors"
            >
              <AlertTriangle className="w-4 h-4 text-mc-accent" />
              <span>Report a safety concern</span>
            </button>
            {reportOpen && (
              <form onSubmit={handleReportSubmit} className="mt-4 pt-4 border-t border-mc-border space-y-3">
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-sm bg-white text-mc-primary"
                >
                  <option>Safety or conduct concern</option>
                  <option>Unqualified medical advice or request</option>
                  <option>Payment dispute or off-platform cash request</option>
                  <option>No-show or lateness</option>
                </select>
                <textarea
                  rows={3}
                  required
                  minLength={10}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Describe the issue clearly for MamaCare admins."
                  className="w-full rounded-xl border border-mc-border p-3 text-sm text-mc-primary"
                />
                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-xl bg-mc-accent hover:bg-mc-primary text-mc-primary hover:text-white text-sm font-semibold transition-colors"
                >
                  Submit Report
                </button>
              </form>
            )}
          </section>
        </div>
      </div>

      <ReceiptModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />
    </div>
  );
}
