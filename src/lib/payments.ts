import {
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_PLATFORM_SETTINGS,
  isAdminEmail,
  normalizeUgPhone,
  type MomoNetwork,
  type PaymentMode,
  type PaymentSettings,
  type PaymentStatus,
} from './firebase';

export interface ManualPaymentInput {
  bookingId: string;
  transactionId: string;
  payerPhone: string;
  network: MomoNetwork;
}

export interface PaymentSubmissionResult {
  paymentId: string;
  paymentStatus: PaymentStatus;
  paymentMode: PaymentMode;
  redirectUrl?: string | null;
  message: string;
}

export interface PaymentGatewayAdapter {
  readonly mode: PaymentMode;
  submit(input: ManualPaymentInput, settings: PaymentSettings): Promise<PaymentSubmissionResult>;
}

export async function getPaymentSettings(): Promise<PaymentSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'payments'));
    if (snap.exists()) {
      const d = snap.data();
      const mode: PaymentMode =
        d.paymentMode === 'pesapal' || d.paymentMode === 'flutterwave' ? d.paymentMode : 'manual';
      return {
        commissionPercent: Number(d.commissionPercent ?? DEFAULT_PAYMENT_SETTINGS.commissionPercent),
        paymentMode: mode,
        platformMomoNumber: String(d.platformMomoNumber ?? DEFAULT_PAYMENT_SETTINGS.platformMomoNumber),
        platformMomoName: String(d.platformMomoName ?? DEFAULT_PAYMENT_SETTINGS.platformMomoName),
        verificationFee: Math.max(
          0,
          Math.round(Number(d.verificationFee ?? DEFAULT_PAYMENT_SETTINGS.verificationFee))
        ),
      };
    }
  } catch {
    // Fallback to defaults if unreadable
  }
  return { ...DEFAULT_PAYMENT_SETTINGS };
}

export async function updatePaymentSettings(input: Partial<PaymentSettings> & {
  verificationFeeUgx?: number;
  verificationFeeEnabled?: boolean;
}): Promise<PaymentSettings> {
  const commissionPercent = Math.max(0, Math.min(40, Number(input.commissionPercent ?? 15)));
  const paymentMode: PaymentMode =
    input.paymentMode === 'pesapal' || input.paymentMode === 'flutterwave' ? input.paymentMode : 'manual';
  const rawMomo = String(input.platformMomoNumber ?? '').trim();
  let platformMomoNumber = rawMomo;
  if (rawMomo) {
    const normalized = normalizeUgPhone(rawMomo);
    if (!normalized) {
      throw new Error('Enter a valid Ugandan platform MoMo number (07XXXXXXXX or +2567XXXXXXXX).');
    }
    platformMomoNumber = normalized;
  }
  const platformMomoName = String(input.platformMomoName ?? '').trim().slice(0, 120);
  const verificationFee = Math.max(
    0,
    Math.min(1_000_000, Math.round(Number(input.verificationFee ?? DEFAULT_PAYMENT_SETTINGS.verificationFee)))
  );

  await Promise.all([
    setDoc(
      doc(db, 'settings', 'payments'),
      {
        commissionPercent,
        paymentMode,
        platformMomoNumber,
        platformMomoName,
        verificationFee,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    ),
    setDoc(
      doc(db, 'platformSettings', 'default'),
      {
        commissionRatePercent: commissionPercent,
        verificationFeeUgx: Number(input.verificationFeeUgx ?? DEFAULT_PLATFORM_SETTINGS.verificationFeeUgx),
        verificationFeeEnabled: Boolean(
          input.verificationFeeEnabled ?? DEFAULT_PLATFORM_SETTINGS.verificationFeeEnabled
        ),
        whatsappSupportNumber: DEFAULT_PLATFORM_SETTINGS.whatsappSupportNumber,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    ),
  ]);

  return {
    commissionPercent,
    paymentMode,
    platformMomoNumber,
    platformMomoName,
    verificationFee,
  };
}

const manualMomoAdapter: PaymentGatewayAdapter = {
  mode: 'manual',
  async submit(input: ManualPaymentInput): Promise<PaymentSubmissionResult> {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Please sign in to submit payment details.');

    const cleanTxId = input.transactionId.trim().slice(0, 120);
    if (cleanTxId.length < 3) {
      throw new Error('Please enter a valid Mobile Money transaction ID.');
    }

    const normalizedPhone = normalizeUgPhone(input.payerPhone);
    if (!normalizedPhone) {
      throw new Error('Enter a valid Ugandan phone number (07XXXXXXXX or +2567XXXXXXXX).');
    }

    const network: MomoNetwork = input.network === 'Airtel' ? 'Airtel' : 'MTN';

    const bookingRef = doc(db, 'bookings', input.bookingId);
    const bookingSnap = await getDoc(bookingRef);
    if (!bookingSnap.exists()) {
      throw new Error('Booking not found.');
    }
    const booking = bookingSnap.data();
    if (booking.familyId !== uid) {
      throw new Error('Only the family who made this booking can submit payment.');
    }
    if (
      booking.status !== 'accepted' &&
      booking.status !== 'awaiting_payment' &&
      !booking.isQuickCare
    ) {
      throw new Error('Payment can only be submitted after the provider accepts the booking.');
    }

    const amount = Math.round(Number(booking.total ?? booking.totalAmount ?? 0));
    if (amount <= 0) {
      throw new Error('Booking total must be greater than UGX 0.');
    }

    const paymentRef = doc(collection(db, 'payments'));
    const existingPayments = Array.isArray(booking.payments) ? [...booking.payments] : [];
    existingPayments.push({
      id: paymentRef.id,
      payment_type: 'full',
      method: network === 'Airtel' ? 'airtel_money_manual' : 'mtn_momo_manual',
      network,
      payer_phone: normalizedPhone,
      amount_ugx: amount,
      status: 'awaiting_confirmation',
      transaction_reference: cleanTxId,
      created_at: new Date().toISOString(),
    });

    const existingHistory = Array.isArray(booking.history) ? [...booking.history] : [];
    existingHistory.push({
      id: `hist_${Date.now().toString(36)}`,
      from_status: String(booking.status),
      to_status: String(booking.status),
      changed_by_name: auth.currentUser?.displayName || String(booking.familyName || 'Family'),
      note: `Manual ${network} MoMo payment submitted (Ref: ${cleanTxId}) — awaiting confirmation`,
      created_at: new Date().toISOString(),
    });

    const batch = writeBatch(db);
    batch.set(paymentRef, {
      bookingId: input.bookingId,
      familyId: uid,
      providerId: String(booking.providerId || ''),
      amount,
      currency: 'UGX',
      paymentMode: 'manual',
      network,
      payerPhone: normalizedPhone,
      transactionId: cleanTxId,
      gatewayReference: booking.referenceCode ? String(booking.referenceCode) : null,
      guest: Boolean(booking.guest || booking.isQuickCare),
      status: 'awaiting_confirmation',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(bookingRef, {
      paymentStatus: 'awaiting_confirmation',
      payments: existingPayments,
      history: existingHistory,
      updatedAt: serverTimestamp(),
    });
    if (booking.trackingHash) {
      batch.update(doc(db, 'quickCareTracking', String(booking.trackingHash)), {
        paymentStatus: 'awaiting_confirmation',
        paymentRejectionReason: null,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    return {
      paymentId: paymentRef.id,
      paymentStatus: 'awaiting_confirmation',
      paymentMode: 'manual',
      redirectUrl: null,
      message: 'Payment details submitted! Awaiting confirmation from MamaCare.',
    };
  },
};

const futureGatewayPlaceholder = (mode: 'pesapal' | 'flutterwave'): PaymentGatewayAdapter => ({
  mode,
  async submit() {
    throw new Error(
      `${mode === 'pesapal' ? 'Pesapal' : 'Flutterwave'} checkout is not enabled yet. Please switch paymentMode to "manual" in Admin settings.`
    );
  },
});

const adapters: Record<PaymentMode, PaymentGatewayAdapter> = {
  manual: manualMomoAdapter,
  pesapal: futureGatewayPlaceholder('pesapal'),
  flutterwave: futureGatewayPlaceholder('flutterwave'),
};

export async function processBookingPayment(input: ManualPaymentInput): Promise<PaymentSubmissionResult> {
  const settings = await getPaymentSettings();
  const adapter = adapters[settings.paymentMode] || manualMomoAdapter;
  return adapter.submit(input, settings);
}

function assertAdminSession(): void {
  if (!auth.currentUser || !isAdminEmail(auth.currentUser.email)) {
    throw new Error('Only the MamaCare administrator can perform this action.');
  }
}

export async function confirmManualPayment(paymentId: string): Promise<{
  bookingId: string;
  familyId: string;
  providerId: string;
  serviceTitle: string;
  commissionAmount: number;
  providerAmount: number;
  commissionPercentUsed: number;
}> {
  assertAdminSession();
  const payRef = doc(db, 'payments', paymentId);
  const paySnap = await getDoc(payRef);
  if (!paySnap.exists()) throw new Error('Payment record not found.');
  const payment = paySnap.data();
  const bookingId = String(payment.bookingId || '');
  if (!bookingId) throw new Error('Payment is not linked to a booking.');

  const bookingRef = doc(db, 'bookings', bookingId);
  const [bookingSnap, settings] = await Promise.all([getDoc(bookingRef), getPaymentSettings()]);
  if (!bookingSnap.exists()) throw new Error('Linked booking not found.');

  const booking = bookingSnap.data();
  const total = Math.round(Number(booking.total ?? booking.totalAmount ?? payment.amount ?? 0));
  const verificationFee = Math.max(0, Math.round(Number(booking.verificationFee ?? 0)));
  const careSubtotal = Math.max(0, total - verificationFee);
  const commissionPercentUsed = Number(settings.commissionPercent ?? 15);
  const commissionAmount = Math.round((careSubtotal * commissionPercentUsed) / 100);
  const providerAmount = careSubtotal - commissionAmount;

  const existingPayments = Array.isArray(booking.payments) ? [...booking.payments] : [];
  let updatedEntry = false;
  const nextPayments = existingPayments.map((entry: Record<string, unknown>) => {
    if (entry.id === paymentId) {
      updatedEntry = true;
      return { ...entry, status: 'confirmed' };
    }
    return entry;
  });
  if (!updatedEntry) {
    nextPayments.push({
      id: paymentId,
      payment_type: 'full',
      method: payment.network === 'Airtel' ? 'airtel_money_manual' : 'mtn_momo_manual',
      network: String(payment.network || 'MTN'),
      payer_phone: String(payment.payerPhone || ''),
      amount_ugx: total,
      status: 'confirmed',
      transaction_reference: String(payment.transactionId || ''),
      created_at: new Date().toISOString(),
    });
  }

  const nextStatus =
    booking.status === 'completed' || booking.status === 'in_progress' ? String(booking.status) : 'confirmed';
  const existingHistory = Array.isArray(booking.history) ? [...booking.history] : [];
  existingHistory.push({
    id: `hist_${Date.now().toString(36)}`,
    from_status: String(booking.status || 'accepted'),
    to_status: nextStatus,
    changed_by_name: 'MamaCare Admin',
    note: `Payment confirmed (Tx: ${String(payment.transactionId || '')}). Funds held by MamaCare (${commissionPercentUsed}% commission).`,
    created_at: new Date().toISOString(),
  });

  const batch = writeBatch(db);
  batch.update(payRef, {
    status: 'confirmed',
    rejectionReason: null,
    updatedAt: serverTimestamp(),
  });
  batch.update(bookingRef, {
    status: nextStatus,
    paymentStatus: 'paid_held',
    commissionAmount,
    providerAmount,
    commissionPercentUsed,
    platformFee: commissionAmount,
    providerEarnings: providerAmount,
    paymentRejectionReason: null,
    contactUnlocked: true,
    payments: nextPayments,
    history: existingHistory,
    updatedAt: serverTimestamp(),
  });
  if (booking.trackingHash) {
    batch.update(doc(db, 'quickCareTracking', String(booking.trackingHash)), {
      status: nextStatus,
      paymentStatus: 'paid_held',
      paymentRejectionReason: null,
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();

  return {
    bookingId,
    familyId: String(booking.familyId || ''),
    providerId: String(booking.providerId || ''),
    serviceTitle: String(booking.serviceTitle || 'Care booking'),
    commissionAmount,
    providerAmount,
    commissionPercentUsed,
  };
}

export async function rejectManualPayment(
  paymentId: string,
  reason: string
): Promise<{
  bookingId: string;
  familyId: string;
  serviceTitle: string;
  reason: string;
}> {
  assertAdminSession();
  const cleanReason = reason.trim().slice(0, 500);
  if (cleanReason.length < 2) {
    throw new Error('Please enter a short reason for rejecting this payment.');
  }

  const payRef = doc(db, 'payments', paymentId);
  const paySnap = await getDoc(payRef);
  if (!paySnap.exists()) throw new Error('Payment record not found.');
  const payment = paySnap.data();
  const bookingId = String(payment.bookingId || '');
  if (!bookingId) throw new Error('Payment is not linked to a booking.');

  const bookingRef = doc(db, 'bookings', bookingId);
  const bookingSnap = await getDoc(bookingRef);
  if (!bookingSnap.exists()) throw new Error('Linked booking not found.');
  const booking = bookingSnap.data();

  const existingPayments = Array.isArray(booking.payments) ? [...booking.payments] : [];
  const nextPayments = existingPayments.map((entry: Record<string, unknown>) =>
    entry.id === paymentId ? { ...entry, status: 'rejected', rejection_reason: cleanReason } : entry
  );

  const nextStatus = booking.status === 'awaiting_payment' ? 'accepted' : String(booking.status || 'accepted');
  const existingHistory = Array.isArray(booking.history) ? [...booking.history] : [];
  existingHistory.push({
    id: `hist_${Date.now().toString(36)}`,
    from_status: String(booking.status || 'accepted'),
    to_status: nextStatus,
    changed_by_name: 'MamaCare Admin',
    note: `Payment rejected (${String(payment.transactionId || '')}): ${cleanReason}`,
    created_at: new Date().toISOString(),
  });

  const batch = writeBatch(db);
  batch.update(payRef, {
    status: 'rejected',
    rejectionReason: cleanReason,
    updatedAt: serverTimestamp(),
  });
  batch.update(bookingRef, {
    status: nextStatus,
    paymentStatus: 'unpaid',
    paymentRejectionReason: cleanReason,
    payments: nextPayments,
    history: existingHistory,
    updatedAt: serverTimestamp(),
  });
  if (booking.trackingHash) {
    batch.update(doc(db, 'quickCareTracking', String(booking.trackingHash)), {
      status: nextStatus,
      paymentStatus: 'unpaid',
      paymentRejectionReason: cleanReason,
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();

  return {
    bookingId,
    familyId: String(booking.familyId || ''),
    serviceTitle: String(booking.serviceTitle || 'Care booking'),
    reason: cleanReason,
  };
}

export async function markBookingPaidOut(
  bookingId: string,
  payoutTransactionId: string
): Promise<{
  bookingId: string;
  providerId: string;
  serviceTitle: string;
  providerAmount: number;
  payoutTransactionId: string;
}> {
  assertAdminSession();
  const cleanTx = payoutTransactionId.trim().slice(0, 120);
  if (cleanTx.length < 3) {
    throw new Error('Enter the Mobile Money payout transaction ID before marking as paid out.');
  }

  const bookingRef = doc(db, 'bookings', bookingId);
  const bookingSnap = await getDoc(bookingRef);
  if (!bookingSnap.exists()) throw new Error('Booking not found.');
  const booking = bookingSnap.data();

  if (booking.status !== 'completed') {
    throw new Error('Only completed bookings can be marked as paid out.');
  }
  if (booking.paymentStatus !== 'paid_held') {
    throw new Error('Booking payment must be held (paid_held) before marking as paid out.');
  }

  const providerAmount = Math.round(Number(booking.providerAmount ?? booking.providerEarnings ?? 0));
  const existingHistory = Array.isArray(booking.history) ? [...booking.history] : [];
  existingHistory.push({
    id: `hist_${Date.now().toString(36)}`,
    from_status: String(booking.status),
    to_status: String(booking.status),
    changed_by_name: 'MamaCare Admin',
    note: `Provider payout sent (MoMo Tx: ${cleanTx})`,
    created_at: new Date().toISOString(),
  });

  const payoutBatch = writeBatch(db);
  payoutBatch.update(bookingRef, {
    paymentStatus: 'paid_out',
    payoutTransactionId: cleanTx,
    payoutDate: serverTimestamp(),
    history: existingHistory,
    updatedAt: serverTimestamp(),
  });
  if (booking.trackingHash) {
    payoutBatch.update(doc(db, 'quickCareTracking', String(booking.trackingHash)), {
      paymentStatus: 'paid_out',
      updatedAt: serverTimestamp(),
    });
  }
  await payoutBatch.commit();

  return {
    bookingId,
    providerId: String(booking.providerId || ''),
    serviceTitle: String(booking.serviceTitle || 'Care booking'),
    providerAmount,
    payoutTransactionId: cleanTx,
  };
}

