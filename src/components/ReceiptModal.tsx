import { Printer, X } from 'lucide-react';
import { formatDateTime, formatUgx } from '../lib/api';
import { MamaCareLogo } from './MamaCareLogo';

export interface ReceiptModalData {
  receiptNumber: string;
  bookingId: string;
  familyName: string;
  providerName: string;
  serviceTitle: string;
  serviceDates: string;
  amountPaid: number;
  paymentDate: string;
  network: string;
  transactionId: string;
}

export function ReceiptModal({
  receipt,
  onClose,
}: {
  receipt: ReceiptModalData | null;
  onClose: () => void;
}) {
  if (!receipt) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
      className="fixed inset-0 z-50 bg-mc-primary/45 flex items-end sm:items-center justify-center p-3 sm:p-4 overflow-y-auto"
    >
      <div
        id="mamacare-printable-receipt"
        className="w-full max-w-lg rounded-2xl bg-white border border-mc-border shadow-xl p-6 sm:p-7 space-y-5 my-auto"
      >
        {/* Header with MamaCare Logo & Receipt Number */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-mc-border">
          <div className="space-y-1.5">
            <MamaCareLogo compact hideWordmarkOnMobile={false} />
            <p className="text-xs text-mc-muted">Official Mobile Money Payment Receipt</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-mc-muted">Receipt No.</p>
            <p id="receipt-modal-title" className="font-mono text-sm font-bold text-mc-primary mt-0.5">
              {receipt.receiptNumber}
            </p>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt"
              className="no-print mt-2 inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-mc-border text-mc-muted hover:text-mc-primary hover:bg-mc-bg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Paid Amount Highlight */}
        <div className="rounded-xl bg-mc-light-blue border border-mc-border p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-mc-soft-blue">Amount paid</p>
            <p className="text-xs text-mc-muted mt-0.5">{receipt.serviceTitle}</p>
          </div>
          <p className="font-mono text-2xl font-bold text-mc-primary tabular-nums">
            {formatUgx(receipt.amountPaid)}
          </p>
        </div>

        {/* Receipt Details */}
        <dl className="space-y-3 text-sm">
          <div className="flex items-start justify-between gap-4 pb-2.5 border-b border-mc-border">
            <dt className="text-mc-muted">Family name</dt>
            <dd className="font-semibold text-mc-primary text-right">{receipt.familyName}</dd>
          </div>
          <div className="flex items-start justify-between gap-4 pb-2.5 border-b border-mc-border">
            <dt className="text-mc-muted">Provider / Agency</dt>
            <dd className="font-semibold text-mc-primary text-right">{receipt.providerName}</dd>
          </div>
          <div className="flex items-start justify-between gap-4 pb-2.5 border-b border-mc-border">
            <dt className="text-mc-muted">Service dates</dt>
            <dd className="font-medium text-mc-primary text-right">{receipt.serviceDates}</dd>
          </div>
          <div className="flex items-start justify-between gap-4 pb-2.5 border-b border-mc-border">
            <dt className="text-mc-muted">Payment date</dt>
            <dd className="font-medium text-mc-primary text-right">{formatDateTime(receipt.paymentDate)}</dd>
          </div>
          <div className="flex items-start justify-between gap-4 pb-2.5 border-b border-mc-border">
            <dt className="text-mc-muted">Network</dt>
            <dd className="font-semibold text-mc-primary text-right">
              {receipt.network === 'Airtel' ? 'Airtel Money' : 'MTN Money'}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4">
            <dt className="text-mc-muted">Transaction ID</dt>
            <dd className="font-mono font-semibold text-mc-primary text-right break-all">
              {receipt.transactionId || 'Confirmed'}
            </dd>
          </div>
        </dl>

        <p className="text-xs text-mc-muted pt-2 border-t border-mc-border">
          Thank you for trusting MamaCare Uganda. Booking ID: <span className="font-mono">{receipt.bookingId}</span>
        </p>

        {/* Actions */}
        <div className="no-print flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Printer className="w-4 h-4" />
            <span>Print / Save as PDF</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-xl border border-mc-border bg-white hover:bg-mc-bg text-mc-primary text-sm font-medium transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
