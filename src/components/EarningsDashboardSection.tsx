import { Link } from 'react-router-dom';
import { formatDate, formatUgx } from '../lib/api';

export interface EarningsSummary {
  completedCount: number;
  completedGross: number;
  totalFees: number;
  netEarnings: number;
  totalEarnedPaidOut: number;
  pendingHeldAndReady: number;
  paidOutCount?: number;
  pendingCount?: number;
}

export interface EarningsBookingItem {
  id: string;
  date?: string;
  quantity?: number;
  start_at: string;
  service_title?: string;
  booking_type: string;
  total_amount: number;
  commission_amount: number;
  platform_fee: number;
  provider_amount: number;
  provider_earnings: number;
  status: string;
  family_name: string;
  payment_status: string | null;
  earnings_status: string;
  payout_transaction_id?: string | null;
  payout_date?: string | null;
}

export interface EarningsResponse {
  summary: EarningsSummary;
  items: EarningsBookingItem[];
}

function statusPillClasses(label: string): string {
  if (label === 'Paid out') {
    return 'bg-mc-light-blue text-mc-primary border-mc-soft-blue';
  }
  if (label === 'Ready for payout') {
    return 'bg-mc-light-blue text-mc-soft-blue border-mc-soft-blue';
  }
  if (label === 'Payment held') {
    return 'bg-mc-bg text-mc-primary border-mc-border';
  }
  if (label === 'Declined' || label === 'Cancelled') {
    return 'bg-mc-light-blush text-mc-muted border-mc-accent';
  }
  return 'bg-mc-light-blush text-mc-primary border-mc-accent';
}

export function EarningsDashboardSection({ earnings }: { earnings: EarningsResponse }) {
  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 tabular-nums">
        <div className="bg-white rounded-2xl border border-mc-border p-5">
          <p className="text-xs font-semibold text-mc-soft-blue">Total earned (paid out)</p>
          <p className="font-mono text-2xl font-bold text-mc-primary mt-1.5">
            {formatUgx(earnings.summary.totalEarnedPaidOut)}
          </p>
          <p className="text-xs text-mc-muted mt-1">
            Sent to your Mobile Money account ({earnings.summary.paidOutCount ?? 0} completed payout
            {(earnings.summary.paidOutCount ?? 0) === 1 ? '' : 's'})
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-mc-border p-5">
          <p className="text-xs font-semibold text-mc-primary">Pending (held + ready)</p>
          <p className="font-mono text-2xl font-bold text-mc-primary mt-1.5">
            {formatUgx(earnings.summary.pendingHeldAndReady)}
          </p>
          <p className="text-xs text-mc-muted mt-1">
            Confirmed family payments held by MamaCare or ready for payout ({earnings.summary.pendingCount ?? 0} booking
            {(earnings.summary.pendingCount ?? 0) === 1 ? '' : 's'})
          </p>
        </div>
      </div>

      {/* Bookings Earnings Table */}
      <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-mc-primary">My Earnings &amp; Payouts</h2>
            <p className="text-xs text-mc-muted mt-0.5">
              Track family payments, platform commission deducted, amount due to you, and payout status.
            </p>
          </div>
          <Link
            to="/bookings"
            className="text-xs font-semibold text-mc-soft-blue hover:text-mc-primary underline shrink-0"
          >
            Open bookings
          </Link>
        </div>

        {earnings.items.length === 0 ? (
          <p className="text-[15px] sm:text-sm text-mc-muted py-4">
            No bookings yet. Earnings and payout statuses will appear here once families book your care services.
          </p>
        ) : (
          <div className="overflow-x-auto -mx-2 px-2">
            <table className="w-full min-w-[680px] text-left border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-mc-border text-xs font-semibold text-mc-muted">
                  <th className="py-3 pr-4">Family</th>
                  <th className="py-3 pr-4">Date</th>
                  <th className="py-3 pr-4 text-right">Total</th>
                  <th className="py-3 pr-4 text-right">Commission deducted</th>
                  <th className="py-3 pr-4 text-right">Amount due</th>
                  <th className="py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mc-border text-sm">
                {earnings.items.map((item) => {
                  const commission = item.commission_amount ?? item.platform_fee ?? 0;
                  const amountDue = item.provider_amount ?? item.provider_earnings ?? 0;
                  const dateDisplay = item.date
                    ? formatDate(item.date)
                    : item.start_at
                      ? formatDate(item.start_at)
                      : '—';

                  return (
                    <tr key={item.id} className="align-top hover:bg-mc-bg/60 transition-colors">
                      <td className="py-3.5 pr-4">
                        <Link
                          to={`/bookings/${item.id}`}
                          className="font-semibold text-mc-primary hover:text-mc-soft-blue"
                        >
                          {item.family_name}
                        </Link>
                        {item.service_title && (
                          <p className="text-xs text-mc-muted mt-0.5">{item.service_title}</p>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 text-mc-primary whitespace-nowrap">
                        <p>{dateDisplay}</p>
                        {item.quantity && item.quantity > 1 && (
                          <p className="text-xs text-mc-muted">{item.quantity} days/shifts</p>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono font-medium text-mc-primary whitespace-nowrap">
                        {formatUgx(item.total_amount)}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono text-mc-muted whitespace-nowrap">
                        {formatUgx(commission)}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono font-semibold text-mc-primary whitespace-nowrap">
                        {formatUgx(amountDue)}
                      </td>
                      <td className="py-3.5">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap ${statusPillClasses(
                            item.earnings_status
                          )}`}
                        >
                          {item.earnings_status}
                        </span>
                        {item.earnings_status === 'Paid out' && (
                          <div className="mt-1.5 text-xs text-mc-muted space-y-0.5">
                            {item.payout_date && <p>Paid on {formatDate(item.payout_date)}</p>}
                            {item.payout_transaction_id && (
                              <p className="font-mono text-mc-primary">Tx: {item.payout_transaction_id}</p>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
