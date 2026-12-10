import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

/* CRITICAL: Always pass firebaseConfig.firestoreDatabaseId */
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errMessage = error instanceof Error ? error.message : String(error);
  const currentUser = auth.currentUser;
  return {
    error: errMessage,
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error:', JSON.stringify(errInfo), error);
  throw new Error(mapFirebaseError(error, 'Could not complete request. Please try again.'));
}

let connectionTested = false;

export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('client is offline')) {
      console.error('Firebase connection error: Firestore client is offline. Check firebase-applet-config.json.', error);
    }
  }
}

export const ADMIN_EMAIL = 'mukiibijohnpaul98@gmail.com';
export type MomoNetwork = 'MTN' | 'Airtel';

export function isAdminEmail(email: string | null | undefined): boolean {
  return (email || '').trim().toLowerCase() === ADMIN_EMAIL;
}

export function normalizeUgPhone(raw: string): string | null {
  const cleaned = raw.trim().replace(/[\s\-()]/g, '');
  if (/^07\d{8}$/.test(cleaned)) {
    return `+256${cleaned.slice(1)}`;
  }
  if (/^\+2567\d{8}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return trimmed.length >= 3 && trimmed.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function mapFirebaseError(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  console.error('[MamaCare Firebase Error]', err);
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : String(err || '');

  switch (code) {
    case 'auth/email-already-in-use':
      return 'Email already registered. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password is too short. Please use at least 8 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-not-found':
      return 'No account found with this email.';
    case 'auth/wrong-password':
      return 'Wrong password. Please try again or use Forgot password.';
    case 'auth/invalid-credential':
      return 'Wrong email or password. Please check and try again.';
    case 'auth/too-many-requests':
      return 'Please wait a few minutes and try again.';
    case 'auth/unauthorized-continue-uri':
      return 'Password reset redirect domain (mamacare-app.pages.dev) is not yet authorized in Firebase Authentication settings.';
    case 'auth/credential-already-in-use':
      return 'This email is already registered with another MamaCare account. Please sign in or use a different email.';
    case 'auth/provider-already-linked':
      return 'Your account already has a password linked.';
    case 'auth/network-request-failed':
      return "Can't reach the server, please check your connection and try again.";
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return 'This sign-in method is not enabled yet in Firebase Console (project: focused-quartet-qdrm3). Open Authentication -> Sign-in method and enable Email/Password and Anonymous.';
    case 'auth/requires-recent-login':
      return 'For your security, please sign out and sign back in before completing this action.';
    case 'storage/unauthorized':
      return 'You do not have permission to upload or view this private verification file.';
    case 'storage/canceled':
      return 'Upload was cancelled. Please try again.';
    case 'storage/bucket-not-found':
    case 'storage/project-not-found':
    case 'storage/object-not-found':
      return 'Firebase Storage is not available or not yet enabled on this Firebase project (focused-quartet-qdrm3). Enable Storage in Firebase Console and publish storage.rules.';
    case 'storage/retry-limit-exceeded':
    case 'storage/unknown':
      return 'Could not reach Firebase Storage. Ensure Firebase Storage is enabled in Firebase Console and check your connection.';
    case 'permission-denied':
      return 'You do not have permission to perform this action.';
    case 'unavailable':
      return "Can't reach the server, please try again.";
    default:
      break;
  }

  const lower = msg.toLowerCase();
  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('offline')) {
    return "Can't reach the server, please try again.";
  }
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return 'You do not have permission to perform this action.';
  }
  return msg || fallback;
}

export const UGANDA_DISTRICTS = [
  {
    code: 'Kampala',
    name: 'Kampala',
    areas: [
      'Kololo', 'Nakasero', 'Bugolobi', 'Ntinda', 'Naguru', 'Bukoto',
      'Kansanga', 'Muyenga', 'Kabalagala', 'Makindye', 'Rubaga',
      'Kawempe', 'Nakawa', 'Munyonyo', 'Luzira',
    ],
  },
  {
    code: 'Wakiso',
    name: 'Wakiso',
    areas: [
      'Entebbe', 'Kira', 'Namugongo', 'Najjera', 'Kyanja', 'Lubowa',
      'Seguku', 'Kajjansi', 'Nansana', 'Bweyogerere', 'Kyengera',
      'Gayaza', 'Kasangati',
    ],
  },
  {
    code: 'Mukono',
    name: 'Mukono',
    areas: [
      'Mukono Central', 'Seeta', 'Namilyango', 'Ntawo', 'Goma',
      'Katosi', 'Nama', 'Kyampisi',
    ],
  },
];

export const SERVICE_CATEGORIES = [
  {
    code: 'nanny',
    name: 'Nanny',
    description: 'Trusted daily or live-in childcare, meals, school routines, play, and light child-related household support.',
    scope_of_practice: 'Childcare and non-medical household support only. May not diagnose, prescribe, or perform clinical medical procedures.',
    requires_cpr: false,
    requires_license: false,
    sort_order: 1,
  },
  {
    code: 'babysitter',
    name: 'Babysitter',
    description: 'Trusted short-term or occasional childcare for evenings, weekends, or a few hours.',
    scope_of_practice: 'Non-medical supervision, feeding support, play, and settling.',
    requires_cpr: false,
    requires_license: false,
    sort_order: 2,
  },
  {
    code: 'newborn_specialist',
    name: 'Newborn Care Specialist',
    description: 'Specialized support for newborns (0-3 months): feeding routines, soothing, safe sleep practices, bathing, and parent guidance.',
    scope_of_practice: 'Non-medical infant care and parent education only. Does not replace a pediatrician, nurse, or midwife.',
    requires_cpr: true,
    requires_license: false,
    sort_order: 3,
  },
  {
    code: 'postpartum_doula',
    name: 'Pre & Postpartum Doulas',
    description: 'Emotional, practical, and educational recovery support for new mothers, breastfeeding encouragement, and newborn settling.',
    scope_of_practice: 'Emotional, practical, educational, and non-clinical postpartum support only. Non-medical role.',
    requires_cpr: true,
    requires_license: false,
    sort_order: 4,
  },
  {
    code: 'night_nurse',
    name: 'Night / Maternity Nurse',
    description: 'Overnight newborn and maternal care by a licensed nurse or midwife so parents can rest safely.',
    scope_of_practice: 'Licensed nurses and midwives may work strictly within their legal Uganda Nurses and Midwives Council scope of practice.',
    requires_cpr: true,
    requires_license: true,
    sort_order: 5,
  },
  {
    code: 'mothers_helper',
    name: "Mother's Helper",
    description: 'Hands-on household help, laundry, meal prep, and baby-holding assistance while the mother is at home.',
    scope_of_practice: 'Non-medical household and practical assistance while parent or guardian remains present.',
    requires_cpr: false,
    requires_license: false,
    sort_order: 6,
  },
  {
    code: 'emergency_cover',
    name: 'Emergency Cover',
    description: 'Short-notice temporary childcare or maternal support when regular help is unavailable.',
    scope_of_practice: 'Non-medical temporary care within verified caregiver credentials.',
    requires_cpr: false,
    requires_license: false,
    sort_order: 7,
  },
];

export const BADGE_TYPES = [
  {
    code: 'id_verified',
    name: 'ID Verified',
    description: 'Government-issued ID and live selfie manually matched and approved by MamaCare.',
  },
  {
    code: 'references_checked',
    name: 'References Checked',
    description: 'Two personal or employer references verified by the MamaCare team.',
  },
  {
    code: 'cpr_trained',
    name: 'CPR Trained',
    description: 'Valid infant CPR and pediatric first-aid certificate verified on file.',
  },
  {
    code: 'licensed_professional',
    name: 'Licensed Professional',
    description: 'Active nursing or midwifery practicing license verified by MamaCare.',
  },
  {
    code: 'agency_verified',
    name: 'Agency Verified',
    description: 'Affiliated with a registered and verified MamaCare partner care agency.',
  },
  {
    code: 'top_rated',
    name: 'Top Rated',
    description: 'Maintains an average rating of 4.5+ stars across at least 10 completed bookings.',
  },
];

export type PaymentMode = 'manual' | 'pesapal' | 'flutterwave';
export type PaymentStatus =
  | 'unpaid'
  | 'awaiting_confirmation'
  | 'paid_held'
  | 'paid_out'
  | 'confirmed'
  | 'rejected'
  | 'refunded';

export interface PaymentSettings {
  commissionPercent: number;
  paymentMode: PaymentMode;
  platformMomoNumber: string;
  platformMomoName: string;
  verificationFee: number;
}

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  commissionPercent: 15,
  paymentMode: 'manual',
  platformMomoNumber: (import.meta.env.VITE_PLATFORM_MOMO_NUMBER as string | undefined) || '+256773434081',
  platformMomoName: (import.meta.env.VITE_PLATFORM_MOMO_NAME as string | undefined) || 'MamaCare Uganda',
  verificationFee: 1000,
};

export const DEFAULT_PLATFORM_SETTINGS = {
  commissionRatePercent: 15,
  verificationFeeUgx: 30000,
  verificationFeeEnabled: false,
  whatsappSupportNumber: (import.meta.env.VITE_WHATSAPP_SUPPORT_NUMBER as string | undefined) || '256773434081',
};
