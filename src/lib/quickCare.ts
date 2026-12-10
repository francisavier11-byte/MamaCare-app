import {
  EmailAuthProvider,
  linkWithCredential,
  signInAnonymously,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getBlob, ref, uploadBytes } from 'firebase/storage';
import {
  auth,
  db,
  isAdminEmail,
  isValidEmail,
  mapFirebaseError,
  normalizeUgPhone,
  OperationType,
  handleFirestoreError,
  storage,
  type MomoNetwork,
} from './firebase';
import { getPaymentSettings } from './payments';
import { isValidNin, maskNin, normalizeNin } from './nira';

export type QuickCareServiceCode =
  | 'nanny'
  | 'babysitter'
  | 'newborn_specialist'
  | 'postpartum_doula'
  | 'night_nurse';

export interface QuickCareServiceOption {
  code: QuickCareServiceCode;
  label: string;
  subtitle: string;
  bookingType: 'daytime' | 'overnight' | 'live_in' | 'emergency';
  defaultRateUgx: number;
  scopeOfPractice: string;
}

export const QUICK_CARE_SERVICES: QuickCareServiceOption[] = [
  {
    code: 'nanny',
    label: 'Nanny',
    subtitle: 'Full-day childcare, feeding, play, and child routines',
    bookingType: 'daytime',
    defaultRateUgx: 45000,
    scopeOfPractice: 'Non-medical childcare and child-related household support.',
  },
  {
    code: 'babysitter',
    label: 'Babysitter',
    subtitle: 'Short-notice daytime, evening, or weekend care',
    bookingType: 'emergency',
    defaultRateUgx: 40000,
    scopeOfPractice: 'Non-medical supervision, play, and feeding support.',
  },
  {
    code: 'newborn_specialist',
    label: 'Newborn care',
    subtitle: 'Gentle infant soothing, bathing, feeding, and safe sleep',
    bookingType: 'daytime',
    defaultRateUgx: 65000,
    scopeOfPractice: 'Non-medical newborn care and parent guidance.',
  },
  {
    code: 'postpartum_doula',
    label: 'Pre & Postpartum Doulas',
    subtitle: 'Hands-on support for mum’s rest, recovery, and baby care',
    bookingType: 'daytime',
    defaultRateUgx: 65000,
    scopeOfPractice: 'Emotional, practical, and non-clinical postpartum support.',
  },
  {
    code: 'night_nurse',
    label: 'Night nurse',
    subtitle: 'Overnight newborn and maternal care by a licensed nurse/midwife',
    bookingType: 'overnight',
    defaultRateUgx: 85000,
    scopeOfPractice: 'Licensed nursing/midwifery care within UNMC scope of practice.',
  },
];

export interface QuickCareCaregiverMatch {
  id: string;
  accountType: 'provider' | 'agency';
  fullName: string;
  providerType: string;
  district: string;
  serviceAreas: string;
  photoUrl: string | null;
  unitPriceUgx: number;
  averageRating: number;
  reviewCount: number;
  badges: string[];
  matchesService: boolean;
  matchesArea: boolean;
}

export interface PreparedVerificationFile {
  blob: Blob;
  fileName: string;
  contentType: 'image/jpeg' | 'image/png';
  extension: 'jpg' | 'png';
  originalSize: number;
  compressedSize: number;
  previewUrl: string | null;
}

export interface QuickCareSubmitInput {
  serviceCode: QuickCareServiceCode;
  date: string;
  startTime: string;
  quantity: number;
  notes: string;
  fullName: string;
  phone: string;
  email: string;
  district: string;
  area: string;
  landmark: string;
  gpsLat: number | null;
  gpsLng: number | null;
  gpsAccuracyMeters: number | null;
  consentAccepted: boolean;
  safetyConsentsAccepted: boolean;
  photoFile: PreparedVerificationFile;
  nin: string;
  ninVerificationStatus: 'verified' | 'pending_verification';
  ninVerifiedName: string | null;
  selectedCaregiver: QuickCareCaregiverMatch | null;
  payerPhone: string;
  network: MomoNetwork;
  transactionId: string;
}

export interface QuickCareSubmitResult {
  bookingId: string;
  paymentId: string;
  referenceCode: string;
  trackingHash: string;
  careSubtotal: number;
  verificationFee: number;
  totalAmount: number;
  normalizedPhone: string;
  providerName: string;
}

export interface QuickCareTrackingResult {
  bookingId: string;
  familyId: string;
  providerId: string;
  referenceCode: string;
  serviceTitle: string;
  date: string;
  startTime: string;
  quantity: number;
  totalAmount: number;
  area: string;
  district: string;
  providerName: string;
  status: string;
  paymentStatus: string;
  paymentRejectionReason: string | null;
  updatedAt: string;
  isOwnSession: boolean;
}

const MAX_RAW_FILE_BYTES = 10 * 1024 * 1024; // 10MB raw image limit before compression
const MAX_COMPRESSED_BYTES = 500 * 1024; // 500KB strict upload target/limit

export function getUtcDateKey(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

export async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function computeRateLimitKey(normalizedPhone: string, dateKey = getUtcDateKey()): Promise<string> {
  return sha256Hex(`mc_rate|${normalizedPhone}|${dateKey}`);
}

export function computeUidRateLimitKey(uid: string, dateKey = getUtcDateKey()): string {
  return `${uid}_${dateKey}`;
}

export function computeTrackingHash(referenceCode: string, normalizedPhone: string): Promise<string> {
  const cleanCode = referenceCode.trim().toUpperCase();
  return sha256Hex(`mc_track|${cleanCode}|${normalizedPhone}`);
}

export function computeNinHash(rawNin: string): Promise<string> {
  return sha256Hex(`mc_nin|${normalizeNin(rawNin)}`);
}

export function computeNinPhoneRateLimitKey(normalizedPhone: string, dateKey = getUtcDateKey()): Promise<string> {
  return sha256Hex(`mc_nin_phone|${normalizedPhone}|${dateKey}`);
}

export function computeNinTotalRateLimitKey(rawNin: string): Promise<string> {
  return sha256Hex(`mc_nin_total|${normalizeNin(rawNin)}`);
}

export async function checkNinVerificationLimits(
  rawPhone: string,
  rawNin: string
): Promise<{
  allowed: boolean;
  phoneCount: number;
  ninCount: number;
  phoneRateKey: string;
  ninRateKey: string;
  dateKey: string;
}> {
  const normalizedPhone = normalizeUgPhone(rawPhone);
  if (!normalizedPhone) {
    throw new Error('Enter a valid Ugandan phone number (07XXXXXXXX or +2567XXXXXXXX).');
  }
  const cleanNin = normalizeNin(rawNin);
  if (!isValidNin(cleanNin)) {
    throw new Error('Please enter a valid 14-character NIN using only letters and numbers (no spaces).');
  }

  await ensureAnonymousAuth();
  const dateKey = getUtcDateKey();
  const [phoneRateKey, ninRateKey] = await Promise.all([
    computeNinPhoneRateLimitKey(normalizedPhone, dateKey),
    computeNinTotalRateLimitKey(cleanNin),
  ]);

  const [phoneSnap, ninSnap] = await Promise.all([
    getDoc(doc(db, 'ninPhoneRateLimits', phoneRateKey)),
    getDoc(doc(db, 'ninTotalRateLimits', ninRateKey)),
  ]);

  const phoneCount = phoneSnap.exists() ? Number(phoneSnap.data().count || 0) : 0;
  const ninCount = ninSnap.exists() ? Number(ninSnap.data().count || 0) : 0;

  return {
    allowed: phoneCount < 2 && ninCount < 3,
    phoneCount,
    ninCount,
    phoneRateKey,
    ninRateKey,
    dateKey,
  };
}

export async function recordNinVerificationAttempt(rawPhone: string, rawNin: string): Promise<void> {
  const status = await checkNinVerificationLimits(rawPhone, rawNin);
  if (!status.allowed) {
    throw new Error('Too many attempts — please contact WhatsApp Support');
  }

  const batch = writeBatch(db);
  const phoneRef = doc(db, 'ninPhoneRateLimits', status.phoneRateKey);
  if (status.phoneCount === 0) {
    batch.set(phoneRef, {
      count: 1,
      dateKey: status.dateKey,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(phoneRef, {
      count: status.phoneCount + 1,
      dateKey: status.dateKey,
      updatedAt: serverTimestamp(),
    });
  }

  const ninRef = doc(db, 'ninTotalRateLimits', status.ninRateKey);
  if (status.ninCount === 0) {
    batch.set(ninRef, {
      count: 1,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(ninRef, {
      count: status.ninCount + 1,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (code === 'permission-denied') {
      throw new Error('Too many attempts — please contact WhatsApp Support');
    }
    handleFirestoreError(err, OperationType.WRITE, `ninPhoneRateLimits/${status.phoneRateKey}`);
  }
}

export async function checkNinAlreadyVerified(rawNin: string): Promise<boolean> {
  const cleanNin = normalizeNin(rawNin);
  if (!isValidNin(cleanNin)) {
    throw new Error('Please enter a valid 14-character NIN using only letters and numbers (no spaces).');
  }
  await ensureAnonymousAuth();
  const ninHash = await computeNinHash(cleanNin);
  try {
    const snap = await getDoc(doc(db, 'verifiedNins', ninHash));
    return snap.exists() && snap.data()?.verified === true;
  } catch {
    return false;
  }
}

export function generateQuickCareRefCode(): string {
  const num = 1000 + Math.floor(Math.random() * 9000);
  return `MC-${num}`;
}

export async function ensureAnonymousAuth(): Promise<FirebaseUser> {
  if (auth.currentUser) {
    return auth.currentUser;
  }
  try {
    const cred = await signInAnonymously(auth);
    return cred.user;
  } catch (err) {
    throw new Error(mapFirebaseError(err, 'Could not start a guest session. Please check your connection and try again.'));
  }
}

export function validateVerificationFile(file: File): void {
  const nameLower = file.name.toLowerCase();
  const typeLower = file.type.toLowerCase();
  const isJpg = typeLower === 'image/jpeg' || typeLower === 'image/jpg' || /\.(jpe?g)$/.test(nameLower);
  const isPng = typeLower === 'image/png' || /\.png$/.test(nameLower);

  if (!isJpg && !isPng) {
    throw new Error('Please upload a JPG or PNG photo.');
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Please select an image smaller than 10MB.');
  }
}

function renderScaledJpeg(img: HTMLImageElement, maxDim: number, quality: number): Promise<Blob> {
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return Promise.reject(new Error('Could not prepare image for upload.'));
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Failed to compress image.'));
      },
      'image/jpeg',
      quality
    );
  });
}

export async function prepareVerificationFileForUpload(
  file: File
): Promise<PreparedVerificationFile> {
  validateVerificationFile(file);

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Could not read that image file. Please try another JPG or PNG.'));
      i.src = objectUrl;
    });

    const attempts: [number, number][] = [
      [800, 0.82],
      [800, 0.68],
      [680, 0.56],
      [540, 0.45],
      [440, 0.36],
    ];

    let chosenBlob: Blob | null = null;
    for (const [maxDim, quality] of attempts) {
      const candidate = await renderScaledJpeg(img, maxDim, quality);
      if (candidate.size <= MAX_COMPRESSED_BYTES) {
        chosenBlob = candidate;
        break;
      }
      chosenBlob = candidate;
    }

    if (!chosenBlob || chosenBlob.size > MAX_COMPRESSED_BYTES) {
      throw new Error('Could not compress this image under 500KB. Please choose a clearer, smaller JPG or PNG photo.');
    }

    const useOriginal =
      file.size <= MAX_COMPRESSED_BYTES &&
      file.size <= chosenBlob.size &&
      (file.type === 'image/jpeg' || file.type === 'image/png');

    const finalBlob: Blob = useOriginal ? file : chosenBlob;
    const finalContentType: 'image/jpeg' | 'image/png' =
      useOriginal && file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const extension: 'jpg' | 'png' = finalContentType === 'image/png' ? 'png' : 'jpg';
    const previewUrl = URL.createObjectURL(finalBlob);

    return {
      blob: finalBlob,
      fileName: file.name,
      contentType: finalContentType,
      extension,
      originalSize: file.size,
      compressedSize: finalBlob.size,
      previewUrl,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function fetchQuickCareMatchingCaregivers(
  serviceCode: QuickCareServiceCode,
  district: string,
  area: string
): Promise<QuickCareCaregiverMatch[]> {
  const [provSnap, agSnap] = await Promise.all([
    getDocs(
      query(
        collection(db, 'publicProviders'),
        where('verificationStatus', '==', 'approved'),
        where('isVerified', '==', 1),
        where('status', '==', 'active')
      )
    ),
    getDocs(
      query(
        collection(db, 'publicAgencies'),
        where('verificationStatus', '==', 'approved'),
        where('status', '==', 'active')
      )
    ).catch(() => null),
  ]);

  const serviceMeta = QUICK_CARE_SERVICES.find((s) => s.code === serviceCode) || QUICK_CARE_SERVICES[0];
  const areaLower = area.trim().toLowerCase();
  const districtLower = district.trim().toLowerCase();

  const matches: QuickCareCaregiverMatch[] = [];

  provSnap.docs.forEach((docSnap) => {
    const d = docSnap.data();
    const providerType = String(d.providerType || 'nanny');
    const offered = Array.isArray(d.servicesOffered) ? (d.servicesOffered as string[]) : [];
    const services = Array.isArray(d.services)
      ? (d.services as { category_code?: string; rate_ugx?: number }[])
      : [];

    const matchesService =
      providerType === serviceCode ||
      offered.includes(serviceCode) ||
      services.some((s) => s.category_code === serviceCode) ||
      (serviceCode === 'babysitter' &&
        (providerType === 'nanny' ||
          offered.includes('nanny') ||
          offered.includes('emergency_cover') ||
          Boolean(d.emergencyCapable))) ||
      (serviceCode === 'night_nurse' && Boolean(d.overnightCapable));

    const provDistrict = String(d.district || 'Kampala');
    const provAreas = String(d.serviceAreas || '');
    const matchesArea =
      (areaLower.length >= 2 &&
        (provAreas.toLowerCase().includes(areaLower) || provDistrict.toLowerCase().includes(areaLower))) ||
      provDistrict.toLowerCase() === districtLower;

    const svcMatch = services.find((s) => s.category_code === serviceCode && Number(s.rate_ugx || 0) > 0);
    const rawRate =
      serviceCode === 'night_nurse' && Number(d.overnightRateUgx || 0) > 0
        ? Number(d.overnightRateUgx)
        : svcMatch
          ? Number(svcMatch.rate_ugx)
          : Number(d.dailyRateUgx || 0) > 0
            ? Number(d.dailyRateUgx)
            : Number(d.overnightRateUgx || 0) > 0
              ? Number(d.overnightRateUgx)
              : serviceMeta.defaultRateUgx;

    matches.push({
      id: docSnap.id,
      accountType: 'provider',
      fullName: String(d.fullName || 'Verified Caregiver'),
      providerType,
      district: provDistrict,
      serviceAreas: provAreas,
      photoUrl: d.photoUrl ? String(d.photoUrl) : null,
      unitPriceUgx: Math.max(1000, Math.round(rawRate)),
      averageRating: Number(d.averageRating || 0),
      reviewCount: Number(d.reviewCount || 0),
      badges: Array.isArray(d.badges) ? (d.badges as string[]) : [],
      matchesService,
      matchesArea,
    });
  });

  if (agSnap) {
    agSnap.docs.forEach((docSnap) => {
      const d = docSnap.data();
      const offered = Array.isArray(d.servicesOffered) ? (d.servicesOffered as string[]) : [];
      const matchesService =
        offered.includes(serviceCode) || (serviceCode === 'babysitter' && offered.includes('nanny'));
      const agDistrict = String(d.district || 'Kampala');
      const agAreas = String(d.serviceAreas || '');
      const matchesArea =
        (areaLower.length >= 2 && agAreas.toLowerCase().includes(areaLower)) ||
        agDistrict.toLowerCase() === districtLower;
      const dailyRate = Number(d.dailyRateUgx || 0);

      matches.push({
        id: docSnap.id,
        accountType: 'agency',
        fullName: String(d.name || 'Verified Care Agency'),
        providerType: offered[0] || 'agency',
        district: agDistrict,
        serviceAreas: agAreas,
        photoUrl: null,
        unitPriceUgx: Math.max(1000, Math.round(dailyRate > 0 ? dailyRate : serviceMeta.defaultRateUgx)),
        averageRating: 0,
        reviewCount: 0,
        badges: ['agency_verified'],
        matchesService,
        matchesArea,
      });
    });
  }

  return matches
    .filter((m) => m.matchesService || m.matchesArea)
    .sort((a, b) => {
      const scoreA = (a.matchesService ? 4 : 0) + (a.matchesArea ? 2 : 0) + a.averageRating * 0.2;
      const scoreB = (b.matchesService ? 4 : 0) + (b.matchesArea ? 2 : 0) + b.averageRating * 0.2;
      return scoreB - scoreA;
    });
}

export async function fetchQuickCareCaregiverById(
  providerId: string
): Promise<QuickCareCaregiverMatch | null> {
  const cleanId = providerId.trim();
  if (!cleanId) return null;

  const provSnap = await getDoc(doc(db, 'publicProviders', cleanId)).catch(() => null);
  if (provSnap && provSnap.exists()) {
    const d = provSnap.data();
    if (d.verificationStatus === 'approved' && d.isVerified === 1 && d.status === 'active') {
      const providerType = String(d.providerType || 'nanny');
      const rawRate =
        Number(d.dailyRateUgx || 0) > 0
          ? Number(d.dailyRateUgx)
          : Number(d.overnightRateUgx || 0) > 0
            ? Number(d.overnightRateUgx)
            : 45000;
      return {
        id: provSnap.id,
        accountType: 'provider',
        fullName: String(d.fullName || 'Verified Caregiver'),
        providerType,
        district: String(d.district || 'Kampala'),
        serviceAreas: String(d.serviceAreas || ''),
        photoUrl: d.photoUrl ? String(d.photoUrl) : null,
        unitPriceUgx: Math.max(1000, Math.round(rawRate)),
        averageRating: Number(d.averageRating || 0),
        reviewCount: Number(d.reviewCount || 0),
        badges: Array.isArray(d.badges) ? (d.badges as string[]) : [],
        matchesService: true,
        matchesArea: true,
      };
    }
  }

  const agSnap = await getDoc(doc(db, 'publicAgencies', cleanId)).catch(() => null);
  if (agSnap && agSnap.exists()) {
    const d = agSnap.data();
    if (d.verificationStatus === 'approved' && d.status === 'active') {
      const offered = Array.isArray(d.servicesOffered) ? (d.servicesOffered as string[]) : [];
      const dailyRate = Number(d.dailyRateUgx || 0);
      return {
        id: agSnap.id,
        accountType: 'agency',
        fullName: String(d.name || 'Verified Care Agency'),
        providerType: offered[0] || 'agency',
        district: String(d.district || 'Kampala'),
        serviceAreas: String(d.serviceAreas || ''),
        photoUrl: null,
        unitPriceUgx: Math.max(1000, Math.round(dailyRate > 0 ? dailyRate : 45000)),
        averageRating: 0,
        reviewCount: 0,
        badges: ['agency_verified'],
        matchesService: true,
        matchesArea: true,
      };
    }
  }

  return null;
}

export async function checkQuickCareDailyLimit(rawPhone: string): Promise<{
  normalizedPhone: string;
  rateLimitKey: string;
  uidRateLimitKey: string;
  dateKey: string;
  currentCount: number;
  uidCurrentCount: number;
}> {
  const normalizedPhone = normalizeUgPhone(rawPhone);
  if (!normalizedPhone) {
    throw new Error('Enter a valid Ugandan phone number (07XXXXXXXX or +2567XXXXXXXX).');
  }
  const fbUser = await ensureAnonymousAuth();
  const dateKey = getUtcDateKey();
  const rateLimitKey = await computeRateLimitKey(normalizedPhone, dateKey);
  const uidRateLimitKey = computeUidRateLimitKey(fbUser.uid, dateKey);
  try {
    const [phoneSnap, uidSnap] = await Promise.all([
      getDoc(doc(db, 'quickCareRateLimits', rateLimitKey)),
      getDoc(doc(db, 'quickCareUidRateLimits', uidRateLimitKey)),
    ]);
    const currentCount = phoneSnap.exists() ? Number(phoneSnap.data().count || 0) : 0;
    const uidCurrentCount = uidSnap.exists() ? Number(uidSnap.data().count || 0) : 0;
    return {
      normalizedPhone,
      rateLimitKey,
      uidRateLimitKey,
      dateKey,
      currentCount,
      uidCurrentCount,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `quickCareRateLimits/${rateLimitKey}`);
  }
}

export async function loadPrivateVerificationFileUrl(storagePath: string): Promise<string> {
  if (!storagePath) {
    throw new Error('Verification file path is missing.');
  }
  try {
    const fileRef = ref(storage, storagePath);
    const blob = await getBlob(fileRef);
    return URL.createObjectURL(blob);
  } catch (err) {
    throw new Error(mapFirebaseError(err, 'Could not load private verification file from Firebase Storage.'));
  }
}

export async function submitQuickCareBooking(input: QuickCareSubmitInput): Promise<QuickCareSubmitResult> {
  const fbUser = await ensureAnonymousAuth();
  const uid = fbUser.uid;

  const cleanName = input.fullName.trim();
  if (cleanName.length < 2 || cleanName.length > 120) {
    throw new Error('Please enter your full name.');
  }
  const normalizedPhone = normalizeUgPhone(input.phone);
  if (!normalizedPhone) {
    throw new Error('Please enter a valid Ugandan phone number (07XXXXXXXX or +2567XXXXXXXX).');
  }
  const cleanEmail = input.email.trim().toLowerCase();
  if (cleanEmail && !isValidEmail(cleanEmail)) {
    throw new Error('Please enter a valid email address or leave email blank.');
  }
  if (!input.date || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    throw new Error('Please choose a valid care date.');
  }
  const cleanTime = (input.startTime || '08:00').trim().slice(0, 20);
  const quantity = Math.max(1, Math.min(90, Math.floor(Number(input.quantity || 1))));
  const cleanDistrict = (input.district || 'Kampala').trim().slice(0, 80);
  const cleanArea = input.area.trim().slice(0, 120);
  const cleanLandmark = input.landmark.trim().slice(0, 200);
  if (cleanArea.length < 2 || cleanLandmark.length < 2) {
    throw new Error('Please provide your area/estate and nearest landmark.');
  }
  if (!input.consentAccepted || !input.safetyConsentsAccepted) {
    throw new Error('Please accept all safety and verification consents before submitting.');
  }
  if (!input.photoFile) {
    throw new Error('Please upload your profile photo.');
  }
  const cleanNin = normalizeNin(input.nin);
  if (!isValidNin(cleanNin)) {
    throw new Error('Please enter a valid 14-character National Identification Number (NIN).');
  }
  if (input.ninVerificationStatus !== 'verified' && input.ninVerificationStatus !== 'pending_verification') {
    throw new Error('Please verify your NIN before continuing.');
  }

  const normalizedPayerPhone = normalizeUgPhone(input.payerPhone);
  if (!normalizedPayerPhone) {
    throw new Error('Enter a valid Ugandan Mobile Money payer phone number (07XXXXXXXX).');
  }
  const cleanTxId = input.transactionId.trim().slice(0, 120);
  if (cleanTxId.length < 3) {
    throw new Error('Please enter the Mobile Money transaction ID after sending payment.');
  }

  // Enforce max 3 Quick Care booking attempts per phone number AND per guest session per day
  const [{ rateLimitKey, uidRateLimitKey, dateKey, currentCount, uidCurrentCount }, paymentSettings, ninAlreadyVerified, ninHash] =
    await Promise.all([
      checkQuickCareDailyLimit(normalizedPhone),
      getPaymentSettings(),
      checkNinAlreadyVerified(cleanNin),
      computeNinHash(cleanNin),
    ]);

  if (currentCount >= 3 || uidCurrentCount >= 3) {
    throw new Error(
      'You have reached the daily limit of 3 Quick Care booking attempts today. Track an existing booking at /track or contact WhatsApp support.'
    );
  }

  const serviceMeta = QUICK_CARE_SERVICES.find((s) => s.code === input.serviceCode) || QUICK_CARE_SERVICES[0];
  const unitPrice = Math.max(
    1000,
    Math.round(input.selectedCaregiver ? input.selectedCaregiver.unitPriceUgx : serviceMeta.defaultRateUgx)
  );
  const careSubtotal = Math.round(unitPrice * quantity);
  const verificationFee = ninAlreadyVerified
    ? 0
    : Math.max(0, Math.round(paymentSettings.verificationFee ?? 1000));
  const totalAmount = careSubtotal + verificationFee;

  const startDate = new Date(`${input.date}T${cleanTime.length === 5 ? cleanTime : '08:00'}:00`);
  const safeStart = Number.isNaN(startDate.getTime()) ? new Date(`${input.date}T08:00:00`) : startDate;
  const endDate = new Date(safeStart.getTime() + quantity * 24 * 60 * 60 * 1000);

  // Generate unique bookingId, paymentId, and non-colliding MC-XXXX reference code
  const bookingRef = doc(collection(db, 'bookings'));
  const bookingId = bookingRef.id;
  const paymentRef = doc(collection(db, 'payments'));
  const paymentId = paymentRef.id;

  let referenceCode = generateQuickCareRefCode();
  let trackingHash = await computeTrackingHash(referenceCode, normalizedPhone);
  for (let attempt = 0; attempt < 4; attempt++) {
    const existingTrack = await getDoc(doc(db, 'quickCareTracking', trackingHash)).catch(() => null);
    if (!existingTrack || !existingTrack.exists()) break;
    referenceCode = generateQuickCareRefCode();
    trackingHash = await computeTrackingHash(referenceCode, normalizedPhone);
  }

  // Upload profile photo strictly to private per-user folder in Firebase Storage
  const photoPath = `quickCarePrivate/${uid}/${bookingId}/profile_photo.${input.photoFile.extension}`;

  try {
    await uploadBytes(ref(storage, photoPath), input.photoFile.blob, {
      contentType: input.photoFile.contentType,
      customMetadata: { ownerUid: uid, bookingId, docKind: 'profile_photo' },
    });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err || '');
    const errCode =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (
      errCode === 'storage/bucket-not-found' ||
      errCode === 'storage/project-not-found' ||
      errCode === 'storage/unknown' ||
      errMsg.includes('404') ||
      errMsg.toLowerCase().includes('not found')
    ) {
      throw new Error(
        'Firebase Storage is not enabled on this project yet (bucket focused-quartet-qdrm3.firebasestorage.app returned Not Found). Please enable Storage in Firebase Console and publish storage.rules.'
      );
    }
    throw new Error(mapFirebaseError(err, 'Could not upload your profile photo to Firebase Storage. Please try again.'));
  }

  const providerId = input.selectedCaregiver ? input.selectedCaregiver.id : 'unassigned';
  const providerName = input.selectedCaregiver
    ? input.selectedCaregiver.fullName
    : 'MamaCare Assigning Best Match';
  const providerDistrict = input.selectedCaregiver ? input.selectedCaregiver.district : cleanDistrict;
  const providerPhotoUrl = input.selectedCaregiver?.photoUrl || '';
  const assignmentMode = input.selectedCaregiver ? 'selected' : 'admin_assign';
  const serviceTitle = `Quick Care · ${serviceMeta.label}`;
  const nowIso = new Date().toISOString();

  const paymentEntry = {
    id: paymentId,
    payment_type: 'full',
    method: input.network === 'Airtel' ? 'airtel_money_manual' : 'mtn_momo_manual',
    network: input.network,
    payer_phone: normalizedPayerPhone,
    amount_ugx: totalAmount,
    status: 'awaiting_confirmation',
    transaction_reference: cleanTxId,
    created_at: nowIso,
  };

  const batch = writeBatch(db);

  const effectiveNinStatus: 'verified' | 'pending_verification' =
    ninAlreadyVerified || input.ninVerificationStatus === 'verified'
      ? 'verified'
      : 'pending_verification';
  const effectiveQuickVerificationStatus = effectiveNinStatus === 'verified' ? 'approved' : 'pending';
  const cleanVerifiedName = input.ninVerifiedName ? input.ninVerifiedName.trim().slice(0, 160) : null;

  // 1. Booking document (marked guest: true + isQuickCare: true; never includes raw NIN)
  batch.set(bookingRef, {
    familyId: uid,
    providerId,
    familyName: cleanName,
    familyPhone: normalizedPhone,
    familyPrivateAddress: `${cleanArea} (Landmark: ${cleanLandmark})`,
    familyDistrict: cleanDistrict,
    providerName,
    providerPhone: '',
    providerDistrict,
    providerPhotoUrl,
    serviceId: `quick_${serviceMeta.code}`,
    serviceTitle,
    categoryName: serviceMeta.label,
    scopeOfPractice: serviceMeta.scopeOfPractice,
    date: input.date,
    startTime: cleanTime,
    quantity,
    unitPrice,
    careSubtotal,
    verificationFee,
    startAt: safeStart.toISOString(),
    endAt: endDate.toISOString(),
    bookingType: serviceMeta.bookingType,
    notes: input.notes.trim().slice(0, 2000),
    area: cleanArea,
    landmark: cleanLandmark,
    total: totalAmount,
    totalAmount,
    platformFee: 0,
    providerEarnings: 0,
    depositAmount: totalAmount,
    status: 'requested',
    paymentStatus: 'awaiting_confirmation',
    declineReason: null,
    contactUnlocked: false,
    isQuickCare: true,
    guest: true,
    referenceCode,
    assignmentMode,
    quickCareVerificationStatus: effectiveQuickVerificationStatus,
    ninVerificationStatus: effectiveNinStatus,
    ninHash,
    trackingHash,
    rateLimitKey,
    uidRateLimitKey,
    history: [
      {
        id: `hist_${Date.now().toString(36)}`,
        from_status: null,
        to_status: 'requested',
        changed_by_name: cleanName,
        note: `Quick Care guest request (${referenceCode}) submitted with MoMo Ref ${cleanTxId}`,
        created_at: nowIso,
      },
    ],
    payments: [paymentEntry],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 2. Private verification record (Admin read ONLY — never visible to caregivers)
  const verificationPayload: Record<string, unknown> = {
    bookingId,
    familyId: uid,
    guestName: cleanName,
    guestPhone: normalizedPhone,
    guestEmail: cleanEmail || null,
    district: cleanDistrict,
    area: cleanArea,
    landmark: cleanLandmark,
    photoPath,
    photoFileName: input.photoFile.fileName.slice(0, 200),
    photoContentType: input.photoFile.contentType,
    nin: cleanNin,
    ninMasked: maskNin(cleanNin),
    ninHash,
    ninVerificationStatus: effectiveNinStatus,
    ninVerifiedName: cleanVerifiedName,
    ninVerifiedAt: effectiveNinStatus === 'verified' ? serverTimestamp() : null,
    verificationFee,
    consentAccepted: true,
    safetyConsentsAccepted: true,
    verificationStatus: effectiveQuickVerificationStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.gpsLat !== null && input.gpsLng !== null) {
    verificationPayload.gpsLat = input.gpsLat;
    verificationPayload.gpsLng = input.gpsLng;
    if (input.gpsAccuracyMeters !== null) {
      verificationPayload.gpsAccuracyMeters = Math.round(input.gpsAccuracyMeters);
    }
  }
  batch.set(doc(db, 'quickCareVerifications', bookingId), verificationPayload);

  if (effectiveNinStatus === 'verified' && !ninAlreadyVerified) {
    batch.set(doc(db, 'verifiedNins', ninHash), {
      verified: true,
      status: 'verified',
      verifiedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 3. Payment document (marked guest: true)
  batch.set(paymentRef, {
    bookingId,
    familyId: uid,
    providerId,
    amount: totalAmount,
    currency: 'UGX',
    paymentMode: 'manual',
    network: input.network,
    payerPhone: normalizedPayerPhone,
    transactionId: cleanTxId,
    gatewayReference: referenceCode,
    guest: true,
    status: 'awaiting_confirmation',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 4. Non-PII hash-keyed tracking mirror for /track
  batch.set(doc(db, 'quickCareTracking', trackingHash), {
    bookingId,
    familyId: uid,
    providerId,
    referenceCode,
    serviceTitle,
    date: input.date,
    startTime: cleanTime,
    quantity,
    totalAmount,
    area: cleanArea,
    district: cleanDistrict,
    providerName,
    status: 'requested',
    paymentStatus: 'awaiting_confirmation',
    paymentRejectionReason: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 5. Daily per-phone AND per-UID rate-limit counters (max 3/day)
  const rateRef = doc(db, 'quickCareRateLimits', rateLimitKey);
  if (currentCount === 0) {
    batch.set(rateRef, {
      count: 1,
      dateKey,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(rateRef, {
      count: currentCount + 1,
      dateKey,
      updatedAt: serverTimestamp(),
    });
  }

  const uidRateRef = doc(db, 'quickCareUidRateLimits', uidRateLimitKey);
  if (uidCurrentCount === 0) {
    batch.set(uidRateRef, {
      uid,
      count: 1,
      dateKey,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(uidRateRef, {
      uid,
      count: uidCurrentCount + 1,
      dateKey,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `bookings/${bookingId}`);
  }

  if (providerId !== 'unassigned') {
    await addDoc(collection(db, 'notifications'), {
      userId: providerId,
      title: 'New Quick Care booking request',
      body: `${cleanName} requested ${serviceTitle} in ${cleanArea} (${referenceCode}).`,
      link: `/bookings/${bookingId}`,
      isRead: 0,
      createdAt: serverTimestamp(),
    }).catch(() => undefined);
  }

  return {
    bookingId,
    paymentId,
    referenceCode,
    trackingHash,
    careSubtotal,
    verificationFee,
    totalAmount,
    normalizedPhone,
    providerName,
  };
}

export async function linkQuickCareGuestAccount(input: {
  email: string;
  password: string;
  fullName: string;
  phone: string;
  district: string;
  area: string;
  landmark: string;
}): Promise<void> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('No active guest session found.');
  }
  if (!current.isAnonymous) {
    throw new Error('Your account is already saved.');
  }
  const cleanEmail = input.email.trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (isAdminEmail(cleanEmail)) {
    throw new Error('Please use the regular Sign In page for admin access.');
  }
  if (!input.password || input.password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }
  const normalizedPhone = normalizeUgPhone(input.phone);
  if (!normalizedPhone) {
    throw new Error('Valid Ugandan phone number is required.');
  }
  const cleanName = input.fullName.trim().slice(0, 120) || 'MamaCare Family';

  try {
    const credential = EmailAuthProvider.credential(cleanEmail, input.password);
    const linked = await linkWithCredential(current, credential);
    const uid = linked.user.uid;
    await updateProfile(linked.user, { displayName: cleanName }).catch(() => undefined);

    await Promise.all([
      setDoc(doc(db, 'users', uid), {
        uid,
        fullName: cleanName,
        email: cleanEmail,
        phone: normalizedPhone,
        phoneNumber: normalizedPhone,
        role: 'family',
        consentsAccepted: true,
        acceptedTerms: true,
        acceptedSafetyRules: true,
        acceptedIdentityConsent: true,
        isVerified: 1,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      setDoc(doc(db, 'familyProfiles', uid), {
        uid,
        district: (input.district || 'Kampala').slice(0, 80),
        serviceArea: input.area.slice(0, 200),
        privateAddress: `${input.area} (${input.landmark})`.slice(0, 300),
        numberOfChildren: 1,
        youngestChildAgeMonths: 0,
        careNeeds: '',
        preferredLanguage: 'English',
        budgetMinUgx: 30000,
        budgetMaxUgx: 150000,
        preferredSchedule: '',
        specialRequirements: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    ]);
  } catch (err) {
    throw new Error(mapFirebaseError(err, 'Could not save your account. Please try again.'));
  }
}

export async function trackQuickCareBooking(
  referenceCode: string,
  rawPhone: string
): Promise<QuickCareTrackingResult | null> {
  const cleanCode = referenceCode.trim().toUpperCase();
  if (!/^MC-[A-Z0-9]{3,12}$/.test(cleanCode)) {
    throw new Error('Enter your booking reference code (for example MC-4821).');
  }
  const normalizedPhone = normalizeUgPhone(rawPhone);
  if (!normalizedPhone) {
    throw new Error('Enter the Ugandan phone number used when booking (07XXXXXXXX).');
  }

  const fbUser = await ensureAnonymousAuth();
  const trackingHash = await computeTrackingHash(cleanCode, normalizedPhone);

  try {
    const snap = await getDoc(doc(db, 'quickCareTracking', trackingHash));
    if (!snap.exists()) {
      return null;
    }
    const d = snap.data();
    const updatedAt =
      d.updatedAt && typeof d.updatedAt === 'object' && 'toDate' in d.updatedAt
        ? (d.updatedAt as { toDate: () => Date }).toDate().toISOString()
        : new Date().toISOString();

    return {
      bookingId: String(d.bookingId || ''),
      familyId: String(d.familyId || ''),
      providerId: String(d.providerId || 'unassigned'),
      referenceCode: String(d.referenceCode || cleanCode),
      serviceTitle: String(d.serviceTitle || 'Quick Care'),
      date: String(d.date || ''),
      startTime: String(d.startTime || ''),
      quantity: Number(d.quantity || 1),
      totalAmount: Math.round(Number(d.totalAmount || 0)),
      area: String(d.area || ''),
      district: String(d.district || ''),
      providerName: String(d.providerName || 'MamaCare Assigning Best Match'),
      status: String(d.status || 'requested'),
      paymentStatus: String(d.paymentStatus || 'awaiting_confirmation'),
      paymentRejectionReason: d.paymentRejectionReason ? String(d.paymentRejectionReason) : null,
      updatedAt,
      isOwnSession: fbUser.uid === String(d.familyId || ''),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `quickCareTracking/${trackingHash}`);
  }
}
