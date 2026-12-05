import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ReceiptText } from 'lucide-react';
import { apiGet, formatDateTime, formatUgx } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ProviderAvatar } from '../components/CareIllustrations';
import { ReceiptModal, type ReceiptModalData } from '../components/ReceiptModal';

interface BookingReceipt {
  receipt_number: string;
  payment_date: string;
  network: string;
  transaction_id: string;
  amount_paid: number;
}

interface BookingRow {
  id: string;
  service_title: string;
  booking_type: string;
  date?: string;
  quantity?: number;
  start_at: string;
  end_at: string;
  total_amount: number;
  status: string;
  payment_status?: string;
  payment_rejection_reason?: string | null;
  family_name: string;
  provider_name: string;
  provider_photo_url: string | null;
  provider_district: string | null;
  latest_payment_status: string | null;
  is_quick_care?: boolean;
  is_guest?: boolean;
  reference_code?: string | null;
  receipt?: BookingReceipt | null;
}

const STATUS_LABELS: Record<string, string> = {
  requested: 'Requested',
  accepted: 'Accepted',
  awaiting_payment: 'Awaiting Payment',
  confirmed: 'Confirmed',
  in_progress: 'In Progress',
  completed: 'Completed',
  declined: 'Declined',
  cancelled: 'Cancelled',
  disputed: 'Disputed',
  refunded: 'Refunded',
};

function getPaymentStatusBadge(payStatus: string, bookingStatus: string, rejectionReason?: string | null): {
  label: string;
  classes: string;
} {
  if (bookingStatus === 'completed') {
    return {
      label: 'Completed',
      classes: 'bg-mc-light-blue text-mc-primary border-mc-soft-blue',
    };
  }
  if (payStatus === 'awaiting_confirmation') {
    return {
      label: 'Awaiting confirmation',
      classes: 'bg-mc-bg text-mc-primary border-mc-border',
    };
  }
  if (['paid_held', 'paid_out', 'confirmed'].includes(payStatus)) {
    return {
      label: 'Paid',
      classes: 'bg-mc-light-blue text-mc-soft-blue border-mc-soft-blue',
    };
  }
  if (payStatus === 'rejected' || rejectionReason) {
    return {
      label: 'Rejected',
      classes: 'bg-mc-light-blush text-mc-primary border-mc-accent',
    };
  }
  return {
    label: 'Unpaid',
    classes: 'bg-mc-bg text-mc-muted border-mc-border',
  };
}

export function BookingsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<'all' | 'upcoming' | 'pending' | 'past' | 'cancelled'>('all');
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeReceipt, setActiveReceipt] = useState<ReceiptModalData | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await apiGet<{ bookings: BookingRow[] }>(`/api/bookings?tab=${tab}`);
        if (active) setBookings(res.bookings);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [tab]);

  const isCaregiverSide = user?.role === 'provider' || user?.role === 'agency';

  const openReceipt = (b: BookingRow) => {
    if (!b.receipt) return;
    const serviceDates = b.date
      ? `${b.date} · ${b.quantity || 1} ${(b.quantity || 1) === 1 ? 'day/shift' : 'days/shifts'}`
      : `${formatDateTime(b.start_at)} → ${formatDateTime(b.end_at)}`;
    setActiveReceipt({
      receiptNumber: b.receipt.receipt_number,
      bookingId: b.id,
      familyName: b.family_name,
      providerName: b.provider_name,
      serviceTitle: b.service_title,
      serviceDates,
      amountPaid: b.receipt.amount_paid || b.total_amount,
      paymentDate: b.receipt.payment_date,
      network: b.receipt.network,
      transactionId: b.receipt.transaction_id,
    });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.5rem,4vw,1.875rem)] font-semibold text-mc-primary">My Bookings</h1>
          <p className="mt-1 text-[15px] sm:text-sm text-mc-muted">
            Track statuses, open booking chat, complete Mobile Money payment, or view receipts.
          </p>
        </div>
        {user?.role === 'family' && (
          <Link
            to="/browse"
            className="w-full sm:w-auto min-h-[48px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold inline-flex items-center justify-center shrink-0 transition-colors"
          >
            New Booking Search
          </Link>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white border border-mc-border rounded-xl p-1.5 w-full sm:w-fit">
        {[
          { id: 'all', label: 'All' },
          { id: 'upcoming', label: 'Upcoming' },
          { id: 'pending', label: 'Pending' },
          { id: 'past', label: 'Past' },
          { id: 'cancelled', label: 'Cancelled' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`min-h-[44px] px-4 rounded-lg text-sm font-medium transition-colors whitespace-nowrap flex-1 sm:flex-none ${
              tab === item.id
                ? 'bg-mc-primary text-white'
                : 'text-mc-muted hover:text-mc-primary hover:bg-mc-bg'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-36 rounded-2xl bg-white border border-mc-border animate-pulse" />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="bg-white rounded-2xl border border-mc-border p-6 sm:p-8 text-center">
          <h2 className="font-display text-xl font-semibold text-mc-primary">No bookings in this view</h2>
          <p className="mt-2 text-[15px] sm:text-sm text-mc-muted">
            {user?.role === 'family'
              ? 'Search verified caregivers in Kampala, Wakiso, or Mukono to request your first booking.'
              : 'Bookings assigned to you will appear here as soon as a family sends a request.'}
          </p>
          {user?.role === 'family' && (
            <Link
              to="/browse"
              className="mt-5 w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold inline-flex items-center justify-center transition-colors"
            >
              Browse Verified Providers
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {bookings.map((b) => {
            const payStatus = b.payment_status || b.latest_payment_status || 'unpaid';
            const isPaid = ['paid_held', 'paid_out', 'confirmed'].includes(payStatus);
            const isRejected = payStatus === 'rejected' || (payStatus === 'unpaid' && Boolean(b.payment_rejection_reason));
            const canPayNow =
              user?.role === 'family' &&
              (b.status === 'accepted' || b.status === 'awaiting_payment' || Boolean(b.is_quick_care || b.is_guest)) &&
              payStatus !== 'awaiting_confirmation' &&
              !isPaid;
            const statusBadge = getPaymentStatusBadge(payStatus, b.status, b.payment_rejection_reason);

            return (
              <div
                key={b.id}
                className="bg-white rounded-2xl border border-mc-border hover:border-mc-soft-blue p-5 transition-colors flex flex-col justify-between gap-4 min-w-0"
              >
                <Link to={`/bookings/${b.id}`} className="flex items-start gap-3.5 min-w-0">
                  <ProviderAvatar
                    photoUrl={b.provider_photo_url}
                    name={isCaregiverSide ? b.family_name : b.provider_name}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-lg font-semibold text-mc-primary break-words">{b.service_title}</p>
                      {(b.is_guest || b.is_quick_care) && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-mc-light-blush border border-mc-accent text-[11px] font-semibold text-mc-primary">
                          Guest{b.reference_code ? ` · ${b.reference_code}` : ''}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-mc-muted break-words">
                      {isCaregiverSide ? `Family: ${b.family_name}` : `Provider: ${b.provider_name}`} ·{' '}
                      <span className="capitalize">{b.booking_type.replace('_', '-')}</span>
                    </p>
                    <p className="text-xs text-mc-muted mt-1 break-words">
                      {b.date
                        ? `${b.date} · ${b.quantity || 1} ${(b.quantity || 1) === 1 ? 'day/shift' : 'days/shifts'}`
                        : `${formatDateTime(b.start_at)} → ${formatDateTime(b.end_at)}`}
                    </p>
                  </div>
                </Link>

                <div className="pt-3 border-t border-mc-border space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-lg border text-xs font-semibold ${statusBadge.classes}`}
                      >
                        {statusBadge.label}
                      </span>
                      {b.status === 'completed' && isPaid && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-mc-bg border border-mc-border text-xs font-semibold text-mc-soft-blue">
                          Paid
                        </span>
                      )}
                      {b.status !== 'completed' && (
                        <span className="text-xs text-mc-muted">
                          {STATUS_LABELS[b.status] || b.status}
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-base font-semibold text-mc-primary tabular-nums shrink-0">
                      {formatUgx(b.total_amount)}
                    </p>
                  </div>

                  {isRejected && b.payment_rejection_reason && (
                    <p className="text-xs text-mc-primary bg-mc-light-blush border border-mc-accent rounded-lg px-2.5 py-2">
                      <span className="font-semibold">Reason:</span> {b.payment_rejection_reason}
                    </p>
                  )}

                  {canPayNow && (
                    <Link
                      to={`/bookings/${b.id}?pay=1`}
                      className="w-full min-h-[44px] px-4 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold inline-flex items-center justify-center transition-colors"
                    >
                      {isRejected ? 'Pay again' : 'Pay now'}
                    </Link>
                  )}

                  {user?.role === 'family' && isPaid && b.receipt && (
                    <button
                      type="button"
                      onClick={() => openReceipt(b)}
                      className="w-full min-h-[44px] px-4 rounded-xl border border-mc-border bg-mc-bg hover:bg-mc-light-blue text-mc-primary text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <ReceiptText className="w-4 h-4 text-mc-soft-blue" />
                      <span>View receipt</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ReceiptModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />
    </div>
  );
}
