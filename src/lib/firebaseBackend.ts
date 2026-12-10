import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  auth,
  BADGE_TYPES,
  buildFirestoreErrorInfo,
  db,
  DEFAULT_PLATFORM_SETTINGS,
  isAdminEmail,
  isValidEmail,
  mapFirebaseError,
  normalizeUgPhone,
  OperationType,
  SERVICE_CATEGORIES,
  UGANDA_DISTRICTS,
  type MomoNetwork,
  type PaymentMode,
} from './firebase';
import {
  confirmManualPayment,
  getPaymentSettings,
  markBookingPaidOut,
  processBookingPayment,
  rejectManualPayment,
  updatePaymentSettings,
} from './payments';
import type { CurrentUser, UserRole } from '../context/AuthContext';

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

export function mapUserDocToCurrentUser(uid: string, data: Record<string, unknown>): CurrentUser {
  const email = data.email ? String(data.email) : null;
  const rawRole = (data.role as UserRole) || 'family';
  const effectiveRole: UserRole = isAdminEmail(email)
    ? 'admin'
    : rawRole === 'admin'
      ? 'family'
      : rawRole;
  const rawPhone = data.phoneNumber || data.phone;
  return {
    id: uid,
    full_name: String(data.fullName || data.full_name || ''),
    email,
    phone_number: rawPhone ? String(rawPhone) : null,
    role: effectiveRole,
    is_verified: Number(data.isVerified ?? 0),
    status: (data.status as CurrentUser['status']) || 'active',
    created_at: tsToIso(data.createdAt),
  };
}

function makeId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function getCurrentUidOrThrow(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in to continue.');
  return uid;
}

async function emitNotification(userId: string, title: string, body: string, link: string | null = null) {
  if (!userId) return;
  try {
    await addDoc(collection(db, 'notifications'), {
      userId,
      title: title.slice(0, 200),
      body: body.slice(0, 1000),
      link,
      isRead: 0,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.error('[MamaCare] Failed to write notification:', err);
  }
}

async function getPlatformConfig() {
  try {
    const [snap, paymentSettings] = await Promise.all([
      getDoc(doc(db, 'platformSettings', 'default')).catch(() => null),
      getPaymentSettings(),
    ]);
    const d = snap && snap.exists() ? snap.data() : {};
    return {
      commissionRatePercent: Number(
        paymentSettings.commissionPercent ?? d.commissionRatePercent ?? DEFAULT_PLATFORM_SETTINGS.commissionRatePercent
      ),
      verificationFeeUgx: Number(d.verificationFeeUgx ?? DEFAULT_PLATFORM_SETTINGS.verificationFeeUgx),
      verificationFeeEnabled: Boolean(d.verificationFeeEnabled ?? DEFAULT_PLATFORM_SETTINGS.verificationFeeEnabled),
      whatsappSupportNumber: String(d.whatsappSupportNumber || DEFAULT_PLATFORM_SETTINGS.whatsappSupportNumber),
      ...paymentSettings,
    };
  } catch {
    // Use defaults if unreadable
  }
  return {
    ...DEFAULT_PLATFORM_SETTINGS,
    ...(await getPaymentSettings()),
  };
}

function maskContactInText(text: string): string {
  return text.replace(/(\+?256|0)\s*7\d[\d\s\-]{6,10}/g, '[phone hidden until confirmed]');
}

export async function firebaseSignUp(input: {
  role: 'family' | 'provider' | 'agency';
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
  acceptedTerms: boolean;
  acceptedSafetyRules: boolean;
  acceptedIdentityConsent: boolean;
}): Promise<CurrentUser> {
  const role = input.role;
  if (role !== 'family' && role !== 'provider' && role !== 'agency') {
    throw new Error('Please choose whether you need care, provide care, or run a care agency.');
  }
  const cleanName = input.fullName.trim();
  if (cleanName.length < 2 || cleanName.length > 120) {
    throw new Error('Please enter your full name (2 to 120 characters).');
  }
  const cleanEmail = input.email.trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  const normalizedPhone = normalizeUgPhone(input.phoneNumber);
  if (!normalizedPhone) {
    throw new Error('Enter a valid Ugandan phone number in the format 07XXXXXXXX or +2567XXXXXXXX.');
  }
  if (!input.password || input.password.length < 8) {
    throw new Error('Password is too short. Please use at least 8 characters.');
  }
  if (!input.acceptedTerms || !input.acceptedSafetyRules || !input.acceptedIdentityConsent) {
    throw new Error('Please accept the Terms, Safety Rules, and Identity Verification consent to continue.');
  }

  let uid = '';
  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, input.password);
    uid = cred.user.uid;
    await updateProfile(cred.user, { displayName: cleanName }).catch(() => undefined);

    const isAutoAdmin = isAdminEmail(cleanEmail);
    const effectiveRole: UserRole = isAutoAdmin ? 'admin' : role;
    const isVerified = effectiveRole === 'family' || effectiveRole === 'admin' ? 1 : 0;

    const userPayload = {
      uid,
      fullName: cleanName,
      email: cleanEmail,
      phone: normalizedPhone,
      phoneNumber: normalizedPhone,
      role: effectiveRole,
      consentsAccepted: true,
      acceptedTerms: true,
      acceptedSafetyRules: true,
      acceptedIdentityConsent: true,
      isVerified,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'users', uid), userPayload);

    if (effectiveRole === 'admin') {
      await setDoc(doc(db, 'admins', uid), {
        uid,
        email: cleanEmail,
        grantedAt: serverTimestamp(),
      });
    } else if (effectiveRole === 'family') {
      await setDoc(doc(db, 'familyProfiles', uid), {
        uid,
        district: 'Kampala',
        serviceArea: '',
        privateAddress: '',
        numberOfChildren: 1,
        youngestChildAgeMonths: 0,
        careNeeds: '',
        preferredLanguage: 'English',
        budgetMinUgx: 30000,
        budgetMaxUgx: 100000,
        preferredSchedule: '',
        specialRequirements: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (effectiveRole === 'provider') {
      await Promise.all([
        setDoc(doc(db, 'publicProviders', uid), {
          uid,
          fullName: cleanName,
          providerType: 'nanny',
          servicesOffered: ['nanny'],
          bio: '',
          yearsExperience: 0,
          languages: 'English, Luganda',
          district: 'Kampala',
          serviceAreas: '',
          photoUrl: '',
          hourlyRateUgx: 0,
          dailyRateUgx: 0,
          overnightRateUgx: 0,
          liveInRateUgx: 0,
          babyAgesServed: 'newborn, infant, toddler',
          overnightCapable: false,
          liveInCapable: false,
          emergencyCapable: false,
          averageRating: 0,
          reviewCount: 0,
          completedBookingsCount: 0,
          agencyId: '',
          agencyName: '',
          badges: [],
          services: [],
          availability: [],
          isVerified: 0,
          verificationStatus: 'draft',
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
        setDoc(doc(db, 'providerPrivate', uid), {
          uid,
          phoneVerified: 0,
          addressConfirmed: 0,
          payoutMomoNumber: '',
          payoutMomoNetwork: '',
          documents: [],
          references: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      ]);
    } else if (effectiveRole === 'agency') {
      await Promise.all([
        setDoc(doc(db, 'agencies', uid), {
          uid,
          name: cleanName,
          registrationNumber: '',
          district: 'Kampala',
          serviceAreas: '',
          address: '',
          contactPerson: cleanName,
          contactPhone: normalizedPhone,
          description: '',
          servicesOffered: [],
          dailyRateUgx: 0,
          payoutMomoNumber: '',
          payoutMomoNetwork: '',
          verificationStatus: 'pending',
          rejectionReason: '',
          documents: [],
          staff: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
        setDoc(doc(db, 'publicAgencies', uid), {
          uid,
          name: cleanName,
          district: 'Kampala',
          serviceAreas: '',
          description: '',
          servicesOffered: [],
          dailyRateUgx: 0,
          verificationStatus: 'pending',
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      ]);
    }

    return {
      id: uid,
      full_name: cleanName,
      email: cleanEmail,
      phone_number: normalizedPhone,
      role: effectiveRole,
      is_verified: isVerified,
      status: 'active',
      created_at: new Date().toISOString(),
    };
  } catch (err) {
    // Clean up partially created Auth account if Firestore profile write failed so user can retry cleanly
    if (uid && auth.currentUser && auth.currentUser.uid === uid) {
      const snap = await getDoc(doc(db, 'users', uid)).catch(() => null);
      if (!snap || !snap.exists()) {
        await deleteUser(auth.currentUser).catch(() => undefined);
      }
    }
    throw new Error(mapFirebaseError(err, 'Could not create account. Please try again.'));
  }
}

export async function firebaseSignIn(identifier: string, password: string): Promise<CurrentUser> {
  const trimmed = identifier.trim().toLowerCase();
  if (!isValidEmail(trimmed)) {
    throw new Error('Please enter a valid email address.');
  }
  if (!password) {
    throw new Error('Please enter your password.');
  }

  try {
    const cred = await signInWithEmailAndPassword(auth, trimmed, password);
    const uid = cred.user.uid;
    const isAutoAdmin = isAdminEmail(trimmed) || isAdminEmail(cred.user.email);
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);

    if (!userSnap.exists()) {
      if (isAutoAdmin) {
        const adminName = cred.user.displayName?.trim() || 'MamaCare Admin';
        const adminEmail = (cred.user.email || trimmed).toLowerCase();
        await setDoc(userRef, {
          uid,
          fullName: adminName,
          email: adminEmail,
          phone: '+256700000000',
          phoneNumber: '+256700000000',
          role: 'admin',
          consentsAccepted: true,
          acceptedTerms: true,
          acceptedSafetyRules: true,
          acceptedIdentityConsent: true,
          isVerified: 1,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'admins', uid), {
          uid,
          email: adminEmail,
          grantedAt: serverTimestamp(),
        }).catch(() => undefined);
        return {
          id: uid,
          full_name: adminName,
          email: adminEmail,
          phone_number: '+256700000000',
          role: 'admin',
          is_verified: 1,
          status: 'active',
          created_at: new Date().toISOString(),
        };
      }
      throw new Error('Your account profile was not found. Please contact support or create a new account.');
    }

    const data = userSnap.data();
    if (data.status === 'removed' || data.status === 'suspended') {
      await signOut(auth).catch(() => undefined);
      throw new Error('This account has been deactivated or suspended.');
    }

    if (isAutoAdmin && data.role !== 'admin') {
      await updateDoc(userRef, {
        role: 'admin',
        isVerified: 1,
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'admins', uid), {
        uid,
        email: (cred.user.email || trimmed).toLowerCase(),
        grantedAt: serverTimestamp(),
      }).catch(() => undefined);
      data.role = 'admin';
      data.isVerified = 1;
    }

    return mapUserDocToCurrentUser(uid, data);
  } catch (err) {
    throw new Error(mapFirebaseError(err, 'Sign in failed.'));
  }
}

export async function firebaseSendPasswordReset(email: string): Promise<{ message: string }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  const neutralSuccess =
    "If an account exists for this email, we've sent a reset link. Check your inbox and spam folder.";
  try {
    await sendPasswordResetEmail(auth, cleanEmail, {
      url: 'https://mamacare-app.pages.dev/signin',
      handleCodeInApp: false,
    });
    return { message: neutralSuccess };
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (code === 'auth/user-not-found') {
      return { message: neutralSuccess };
    }
    if (code === 'auth/too-many-requests') {
      throw new Error('Please wait a few minutes and try again.');
    }
    if (code === 'auth/invalid-email') {
      throw new Error('Please enter a valid email address.');
    }
    throw new Error(mapFirebaseError(err, 'Could not send reset email.'));
  }
}

async function compressAvatarFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select a JPEG, PNG, or WebP image.');
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const maxDim = 256;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.72);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Unified Firestore handler for all app endpoints so zero fetch() calls fail against missing APIs
export async function executeFirestoreRequest<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'UPLOAD',
  rawPath: string,
  body?: unknown
): Promise<T> {
  const [pathOnly, queryString] = rawPath.split('?');
  const params = new URLSearchParams(queryString || '');

  try {
    // 1. Lookups
    if (method === 'GET' && pathOnly === '/api/lookups') {
      const platform = await getPlatformConfig();
      return {
        districts: UGANDA_DISTRICTS,
        serviceCategories: SERVICE_CATEGORIES,
        badgeTypes: BADGE_TYPES,
        platform,
      } as T;
    }

    // 2. Auth endpoints (fallback routing if called via apiPost)
    if (method === 'POST' && pathOnly === '/api/auth/signin') {
      const b = body as { identifier: string; password: string };
      const user = await firebaseSignIn(b.identifier, b.password);
      return { user } as T;
    }
    if (method === 'POST' && pathOnly === '/api/auth/signup') {
      const b = body as Parameters<typeof firebaseSignUp>[0];
      const user = await firebaseSignUp(b);
      return { user } as T;
    }
    if (method === 'POST' && pathOnly === '/api/auth/forgot-password') {
      const b = body as { email: string };
      return (await firebaseSendPasswordReset(b.email)) as T;
    }
    if (method === 'POST' && (pathOnly === '/api/auth/signout' || pathOnly === '/api/auth/signout-all')) {
      await signOut(auth);
      return { ok: true } as T;
    }
    if (method === 'DELETE' && pathOnly === '/api/auth/account') {
      const uid = getCurrentUidOrThrow();
      await updateDoc(doc(db, 'users', uid), {
        status: 'removed',
        updatedAt: serverTimestamp(),
      });
      if (auth.currentUser) {
        await deleteUser(auth.currentUser).catch(() => signOut(auth));
      }
      return { ok: true } as T;
    }
    if (method === 'GET' && pathOnly === '/api/auth/me') {
      const current = auth.currentUser;
      if (!current) return { user: null, unreadNotifications: 0, profileMeta: null } as T;
      const snap = await getDoc(doc(db, 'users', current.uid));
      if (!snap.exists()) return { user: null, unreadNotifications: 0, profileMeta: null } as T;
      const notifSnap = await getDocs(
        query(collection(db, 'notifications'), where('userId', '==', current.uid))
      ).catch(() => null);
      const unreadNotifications = notifSnap
        ? notifSnap.docs.filter((d) => Number(d.data().isRead ?? 0) === 0).length
        : 0;
      return {
        user: mapUserDocToCurrentUser(current.uid, snap.data()),
        unreadNotifications,
        profileMeta: null,
      } as T;
    }

    // 3. Notifications
    if (method === 'GET' && pathOnly === '/api/notifications') {
      const uid = getCurrentUidOrThrow();
      const snap = await getDocs(query(collection(db, 'notifications'), where('userId', '==', uid)));
      const notifications = snap.docs
        .map((d) => {
          const v = d.data();
          return {
            id: d.id,
            title: String(v.title || ''),
            body: String(v.body || ''),
            link: v.link ? String(v.link) : null,
            is_read: Number(v.isRead ?? 0),
            created_at: tsToIso(v.createdAt),
          };
        })
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
      return { notifications } as T;
    }
    if (method === 'POST' && pathOnly === '/api/notifications/read-all') {
      const uid = getCurrentUidOrThrow();
      const snap = await getDocs(query(collection(db, 'notifications'), where('userId', '==', uid)));
      await Promise.all(
        snap.docs.filter((d) => Number(d.data().isRead ?? 0) === 0).map((d) => updateDoc(d.ref, { isRead: 1 }))
      );
      return { ok: true } as T;
    }
    const readMatch = pathOnly.match(/^\/api\/notifications\/([^/]+)\/read$/);
    if (method === 'POST' && readMatch) {
      await updateDoc(doc(db, 'notifications', readMatch[1]), { isRead: 1 });
      return { ok: true } as T;
    }

    // 4. Family Profile
    if (method === 'GET' && pathOnly === '/api/family/profile') {
      const uid = getCurrentUidOrThrow();
      const snap = await getDoc(doc(db, 'familyProfiles', uid));
      if (!snap.exists()) return { profile: null } as T;
      const d = snap.data();
      return {
        profile: {
          district: String(d.district || 'Kampala'),
          service_area: String(d.serviceArea || ''),
          private_address: String(d.privateAddress || ''),
          number_of_children: Number(d.numberOfChildren || 1),
          youngest_child_age_months: Number(d.youngestChildAgeMonths || 0),
          care_needs: String(d.careNeeds || ''),
          preferred_language: String(d.preferredLanguage || 'English'),
          budget_min_ugx: Number(d.budgetMinUgx || 0),
          budget_max_ugx: Number(d.budgetMaxUgx || 0),
          preferred_schedule: String(d.preferredSchedule || ''),
          special_requirements: String(d.specialRequirements || ''),
        },
      } as T;
    }
    if (method === 'PUT' && pathOnly === '/api/family/profile') {
      const uid = getCurrentUidOrThrow();
      const b = body as Record<string, unknown>;
      const ref = doc(db, 'familyProfiles', uid);
      const existing = await getDoc(ref);
      const payload = {
        uid,
        district: String(b.district || 'Kampala').slice(0, 80),
        serviceArea: String(b.serviceArea || '').slice(0, 200),
        privateAddress: String(b.privateAddress || '').slice(0, 300),
        numberOfChildren: Number(b.numberOfChildren || 1),
        youngestChildAgeMonths: Number(b.youngestChildAgeMonths || 0),
        careNeeds: String(b.careNeeds || '').slice(0, 2000),
        preferredLanguage: String(b.preferredLanguage || 'English').slice(0, 60),
        budgetMinUgx: Number(b.budgetMinUgx || 0),
        budgetMaxUgx: Number(b.budgetMaxUgx || 0),
        preferredSchedule: String(b.preferredSchedule || '').slice(0, 300),
        specialRequirements: String(b.specialRequirements || '').slice(0, 2000),
        updatedAt: serverTimestamp(),
      };
      if (existing.exists()) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
      }
      return { ok: true } as T;
    }

    // 5. Public Providers & Agencies Discovery & Detail
    if (method === 'GET' && pathOnly === '/api/providers') {
      const [snap, agSnap] = await Promise.all([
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

      const q = (params.get('q') || '').trim().toLowerCase();
      const serviceType = params.get('serviceType') || '';
      const district = params.get('district') || '';
      const budgetMax = Number(params.get('budgetMax') || '0');
      const language = (params.get('language') || '').toLowerCase();
      const babyAge = (params.get('babyAge') || '').toLowerCase();
      const capability = params.get('capability') || '';
      const badge = params.get('badge') || '';
      const minRating = Number(params.get('minRating') || '0');
      const sort = params.get('sort') || 'best_match';

      let providers = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        const badgeList = Array.isArray(d.badges)
          ? (d.badges as string[]).map((code) => {
              const found = BADGE_TYPES.find((bt) => bt.code === code);
              return found || { code, name: code, description: '' };
            })
          : [];
        return {
          id: docSnap.id,
          account_type: 'provider' as 'provider' | 'agency',
          full_name: String(d.fullName || ''),
          provider_type: String(d.providerType || 'nanny'),
          services_offered: Array.isArray(d.servicesOffered) ? (d.servicesOffered as string[]) : [],
          bio: d.bio ? String(d.bio) : null,
          years_experience: Number(d.yearsExperience || 0),
          languages: String(d.languages || 'English'),
          district: String(d.district || 'Kampala'),
          service_areas: String(d.serviceAreas || ''),
          photo_url: d.photoUrl ? String(d.photoUrl) : null,
          hourly_rate_ugx: Number(d.hourlyRateUgx || 0),
          daily_rate_ugx: Number(d.dailyRateUgx || 0),
          overnight_rate_ugx: Number(d.overnightRateUgx || 0),
          live_in_rate_ugx: Number(d.liveInRateUgx || 0),
          baby_ages_served: String(d.babyAgesServed || ''),
          overnight_capable: Boolean(d.overnightCapable),
          live_in_capable: Boolean(d.liveInCapable),
          emergency_capable: Boolean(d.emergencyCapable),
          average_rating: Number(d.averageRating || 0),
          review_count: Number(d.reviewCount || 0),
          completed_bookings_count: Number(d.completedBookingsCount || 0),
          agency_name: d.agencyName ? String(d.agencyName) : null,
          badges: badgeList,
          services: Array.isArray(d.services) ? d.services : [],
          why_match: `Verified in ${String(d.district || 'Kampala')}`,
        };
      });

      if (agSnap) {
        const agencyCards = agSnap.docs.map((docSnap) => {
          const d = docSnap.data();
          const offered = Array.isArray(d.servicesOffered) ? (d.servicesOffered as string[]) : [];
          const primaryType = offered[0] || 'nanny';
          const dailyRate = Math.round(Number(d.dailyRateUgx || 0));
          const agencyBadge = BADGE_TYPES.find((bt) => bt.code === 'agency_verified') || {
            code: 'agency_verified',
            name: 'Agency Verified',
            description: 'Registered and verified MamaCare partner care agency.',
          };
          return {
            id: docSnap.id,
            account_type: 'agency' as 'provider' | 'agency',
            full_name: String(d.name || 'Care Agency'),
            provider_type: primaryType,
            services_offered: offered,
            bio: d.description ? String(d.description) : null,
            years_experience: 0,
            languages: 'English, Luganda',
            district: String(d.district || 'Kampala'),
            service_areas: String(d.serviceAreas || ''),
            photo_url: null,
            hourly_rate_ugx: 0,
            daily_rate_ugx: dailyRate,
            overnight_rate_ugx: 0,
            live_in_rate_ugx: 0,
            baby_ages_served: 'newborn, infant, toddler',
            overnight_capable: false,
            live_in_capable: false,
            emergency_capable: false,
            average_rating: 0,
            review_count: 0,
            completed_bookings_count: 0,
            agency_name: 'Verified Care Agency',
            badges: [agencyBadge],
            services: [],
            why_match: `Verified care agency in ${String(d.district || 'Kampala')}`,
          };
        });
        providers = [...providers, ...agencyCards];
      }

      providers = providers.filter((p) => {
        if (q) {
          const hay = `${p.full_name} ${p.district} ${p.service_areas} ${p.languages} ${p.bio || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (serviceType && p.provider_type !== serviceType) {
          const hasSvc = p.services.some((s: Record<string, unknown>) => s.category_code === serviceType);
          const hasOffered = p.services_offered.includes(serviceType);
          const babysitterFallback =
            serviceType === 'babysitter' &&
            (p.provider_type === 'nanny' ||
              p.provider_type === 'emergency_cover' ||
              p.services_offered.includes('nanny') ||
              p.services_offered.includes('emergency_cover'));
          if (!hasSvc && !hasOffered && !babysitterFallback) return false;
        }
        if (district && p.district !== district) return false;
        if (budgetMax > 0 && p.daily_rate_ugx > 0 && p.daily_rate_ugx > budgetMax) return false;
        if (language && !p.languages.toLowerCase().includes(language)) return false;
        if (babyAge && !p.baby_ages_served.toLowerCase().includes(babyAge)) return false;
        if (capability === 'overnight' && !p.overnight_capable) return false;
        if (capability === 'live_in' && !p.live_in_capable) return false;
        if (capability === 'emergency' && !p.emergency_capable) return false;
        if (badge && !p.badges.some((b) => b.code === badge)) return false;
        if (minRating > 0 && p.average_rating < minRating) return false;
        return true;
      });

      if (sort === 'rating') providers.sort((a, b) => b.average_rating - a.average_rating);
      else if (sort === 'price_asc') providers.sort((a, b) => (a.daily_rate_ugx || 9e9) - (b.daily_rate_ugx || 9e9));
      else if (sort === 'price_desc') providers.sort((a, b) => b.daily_rate_ugx - a.daily_rate_ugx);
      else if (sort === 'experience') providers.sort((a, b) => b.years_experience - a.years_experience);

      return { providers } as T;
    }

    const providerDetailMatch = pathOnly.match(/^\/api\/providers\/([^/]+)$/);
    if (method === 'GET' && providerDetailMatch) {
      const providerId = providerDetailMatch[1];
      const [provSnap, agSnap, reviewsSnap] = await Promise.all([
        getDoc(doc(db, 'publicProviders', providerId)),
        getDoc(doc(db, 'publicAgencies', providerId)),
        getDocs(query(collection(db, 'reviews'), where('providerId', '==', providerId))),
      ]);

      const reviews = reviewsSnap.docs
        .map((r) => {
          const rv = r.data();
          return {
            id: r.id,
            rating: Number(rv.rating || 5),
            comment: String(rv.comment || ''),
            created_at: tsToIso(rv.createdAt),
            family_name: String(rv.familyName || 'Verified Family'),
          };
        })
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

      if (!provSnap.exists()) {
        if (!agSnap.exists()) {
          throw new Error('Provider profile not found or not yet verified.');
        }
        const ag = agSnap.data();
        const offered = Array.isArray(ag.servicesOffered) ? (ag.servicesOffered as string[]) : [];
        const primaryCode = offered[0] || 'nanny';
        const cat = SERVICE_CATEGORIES.find((c) => c.code === primaryCode) || null;
        const dailyRate = Math.round(Number(ag.dailyRateUgx || 0));
        const agencyBadge = BADGE_TYPES.find((bt) => bt.code === 'agency_verified') || {
          code: 'agency_verified',
          name: 'Agency Verified',
          description: 'Registered and verified MamaCare partner care agency.',
        };
        const synthesizedServices =
          dailyRate > 0
            ? (offered.length > 0 ? offered : ['nanny']).map((code) => {
                const c = SERVICE_CATEGORIES.find((item) => item.code === code);
                return {
                  id: `agency_${code}`,
                  category_code: code,
                  category_name: c?.name || code,
                  title: `${c?.name || 'Care'} Placement (per day / shift)`,
                  description: `Agency-managed ${c?.name || 'care'} placement`,
                  rate_ugx: dailyRate,
                  rate_unit: 'daily',
                  overnight_available: 0,
                  live_in_available: 0,
                  emergency_available: 0,
                };
              })
            : [];
        const avgRating =
          reviews.length > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;

        return {
          provider: {
            id: agSnap.id,
            account_type: 'agency',
            full_name: String(ag.name || 'Care Agency'),
            is_verified: ag.verificationStatus === 'approved',
            provider_type: primaryCode,
            category: cat ? { code: cat.code, name: cat.name, scope_of_practice: cat.scope_of_practice } : null,
            bio: ag.description ? String(ag.description) : null,
            years_experience: 0,
            languages: 'English, Luganda',
            district: String(ag.district || 'Kampala'),
            service_areas: String(ag.serviceAreas || ''),
            photo_url: null,
            hourly_rate_ugx: 0,
            daily_rate_ugx: dailyRate,
            overnight_rate_ugx: 0,
            live_in_rate_ugx: 0,
            baby_ages_served: 'newborn, infant, toddler',
            overnight_capable: false,
            live_in_capable: false,
            emergency_capable: false,
            average_rating: avgRating,
            review_count: reviews.length,
            completed_bookings_count: 0,
            agency_name: 'Registered Care Agency',
            badges: [agencyBadge],
            services: synthesizedServices,
            availability: [],
            reviews,
          },
        } as T;
      }

      const d = provSnap.data();
      const cat = SERVICE_CATEGORIES.find((c) => c.code === d.providerType) || null;
      const badgeList = Array.isArray(d.badges)
        ? (d.badges as string[]).map((code) => BADGE_TYPES.find((bt) => bt.code === code) || { code, name: code, description: '' })
        : [];
      const avgRating =
        reviews.length > 0
          ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
          : Number(d.averageRating || 0);

      let services = Array.isArray(d.services) ? [...d.services] : [];
      const dailyRate = Math.round(Number(d.dailyRateUgx || 0));
      const overnightRate = Math.round(Number(d.overnightRateUgx || 0));
      if (services.length === 0) {
        if (dailyRate > 0) {
          services.push({
            id: 'default_daily',
            category_code: String(d.providerType || 'nanny'),
            category_name: cat?.name || String(d.providerType || 'Care'),
            title: `${cat?.name || 'Daytime Care'} (Day / Shift)`,
            description: 'Standard day/shift care package',
            rate_ugx: dailyRate,
            rate_unit: 'daily',
            overnight_available: d.overnightCapable ? 1 : 0,
            live_in_available: d.liveInCapable ? 1 : 0,
            emergency_available: d.emergencyCapable ? 1 : 0,
          });
        }
        if (overnightRate > 0) {
          services.push({
            id: 'default_overnight',
            category_code: String(d.providerType || 'nanny'),
            category_name: cat?.name || String(d.providerType || 'Care'),
            title: `${cat?.name || 'Overnight Care'} (Overnight Shift)`,
            description: 'Overnight maternal and newborn care shift',
            rate_ugx: overnightRate,
            rate_unit: 'overnight',
            overnight_available: 1,
            live_in_available: 0,
            emergency_available: 0,
          });
        }
      }

      return {
        provider: {
          id: provSnap.id,
          account_type: 'provider',
          full_name: String(d.fullName || ''),
          is_verified: Number(d.isVerified) === 1,
          provider_type: String(d.providerType || 'nanny'),
          category: cat ? { code: cat.code, name: cat.name, scope_of_practice: cat.scope_of_practice } : null,
          bio: d.bio ? String(d.bio) : null,
          years_experience: Number(d.yearsExperience || 0),
          languages: String(d.languages || 'English'),
          district: String(d.district || 'Kampala'),
          service_areas: String(d.serviceAreas || ''),
          photo_url: d.photoUrl ? String(d.photoUrl) : null,
          hourly_rate_ugx: Number(d.hourlyRateUgx || 0),
          daily_rate_ugx: dailyRate,
          overnight_rate_ugx: overnightRate,
          live_in_rate_ugx: Number(d.liveInRateUgx || 0),
          baby_ages_served: String(d.babyAgesServed || ''),
          overnight_capable: Boolean(d.overnightCapable),
          live_in_capable: Boolean(d.liveInCapable),
          emergency_capable: Boolean(d.emergencyCapable),
          average_rating: avgRating,
          review_count: reviews.length,
          completed_bookings_count: Number(d.completedBookingsCount || 0),
          agency_name: d.agencyName ? String(d.agencyName) : null,
          badges: badgeList,
          services,
          availability: Array.isArray(d.availability) ? d.availability : [],
          reviews,
        },
      } as T;
    }

    // 6. Provider Portal Endpoints
    if (method === 'GET' && pathOnly === '/api/provider/me') {
      const uid = getCurrentUidOrThrow();
      const [pubSnap, privSnap, revSnap] = await Promise.all([
        getDoc(doc(db, 'publicProviders', uid)),
        getDoc(doc(db, 'providerPrivate', uid)),
        getDocs(query(collection(db, 'reviews'), where('providerId', '==', uid))),
      ]);
      const pub = pubSnap.exists() ? pubSnap.data() : {};
      const priv = privSnap.exists() ? privSnap.data() : {};
      const badgeList = Array.isArray(pub.badges)
        ? (pub.badges as string[]).map((code) => BADGE_TYPES.find((bt) => bt.code === code) || { code, name: code, description: '' })
        : [];
      return {
        profile: {
          provider_type: String(pub.providerType || 'nanny'),
          services_offered: Array.isArray(pub.servicesOffered)
            ? (pub.servicesOffered as string[])
            : [String(pub.providerType || 'nanny')],
          bio: pub.bio ? String(pub.bio) : null,
          years_experience: Number(pub.yearsExperience || 0),
          languages: String(pub.languages || 'English, Luganda'),
          district: String(pub.district || 'Kampala'),
          service_areas: String(pub.serviceAreas || ''),
          photo_key: pub.photoUrl ? String(pub.photoUrl) : null,
          hourly_rate_ugx: Number(pub.hourlyRateUgx || 0),
          daily_rate_ugx: Number(pub.dailyRateUgx || 0),
          overnight_rate_ugx: Number(pub.overnightRateUgx || 0),
          live_in_rate_ugx: Number(pub.liveInRateUgx || 0),
          baby_ages_served: String(pub.babyAgesServed || 'newborn, infant, toddler'),
          overnight_capable: pub.overnightCapable ? 1 : 0,
          live_in_capable: pub.liveInCapable ? 1 : 0,
          emergency_capable: pub.emergencyCapable ? 1 : 0,
          phone_verified: Number(priv.phoneVerified || 0),
          address_confirmed: Number(priv.addressConfirmed || 0),
          payout_momo_number: priv.payoutMomoNumber ? String(priv.payoutMomoNumber) : '',
          payout_momo_network: priv.payoutMomoNetwork ? String(priv.payoutMomoNetwork) : 'MTN',
          verification_status: String(pub.verificationStatus || 'draft'),
          agency_name: pub.agencyName ? String(pub.agencyName) : null,
        },
        documents: Array.isArray(priv.documents) ? priv.documents : [],
        references: Array.isArray(priv.references) ? priv.references : [],
        badges: badgeList,
        services: Array.isArray(pub.services) ? pub.services : [],
        availability: Array.isArray(pub.availability) ? pub.availability : [],
        reviews: revSnap.docs.map((r) => {
          const rv = r.data();
          return {
            id: r.id,
            rating: Number(rv.rating || 5),
            comment: String(rv.comment || ''),
            family_name: String(rv.familyName || 'Verified Family'),
            created_at: tsToIso(rv.createdAt),
          };
        }),
      } as T;
    }

    if (method === 'GET' && pathOnly === '/api/provider/earnings') {
      const uid = getCurrentUidOrThrow();
      const snap = await getDocs(query(collection(db, 'bookings'), where('providerId', '==', uid)));
      const items = snap.docs
        .map((d) => {
          const b = d.data();
          const payments = Array.isArray(b.payments) ? (b.payments as { status?: string }[]) : [];
          const latestPay = payments[payments.length - 1];
          const totalAmt = Math.round(Number(b.total ?? b.totalAmount ?? 0));
          const commAmt = Math.round(Number(b.commissionAmount ?? b.platformFee ?? 0));
          const provAmt = Math.round(Number(b.providerAmount ?? b.providerEarnings ?? Math.max(0, totalAmt - commAmt)));
          const bookingStatus = String(b.status || 'requested');
          const payStatus = String(b.paymentStatus || latestPay?.status || 'unpaid');
          const dateStr = String(
            b.date || (b.startAt ? String(b.startAt).slice(0, 10) : '') || tsToIso(b.createdAt).slice(0, 10)
          );

          let earningsStatus: string;
          if (payStatus === 'paid_out') {
            earningsStatus = 'Paid out';
          } else if (['declined', 'cancelled', 'refunded'].includes(bookingStatus) || payStatus === 'refunded') {
            earningsStatus = bookingStatus === 'declined' ? 'Declined' : 'Cancelled';
          } else if ((payStatus === 'paid_held' || payStatus === 'confirmed') && bookingStatus === 'completed') {
            earningsStatus = 'Ready for payout';
          } else if (payStatus === 'paid_held' || payStatus === 'confirmed') {
            earningsStatus = 'Payment held';
          } else {
            earningsStatus = 'Awaiting payment';
          }

          return {
            id: d.id,
            date: dateStr,
            quantity: Number(b.quantity || 1),
            start_at: String(b.startAt || ''),
            service_title: String(b.serviceTitle || ''),
            booking_type: String(b.bookingType || 'daytime'),
            total_amount: totalAmt,
            commission_amount: commAmt,
            platform_fee: commAmt,
            provider_amount: provAmt,
            provider_earnings: provAmt,
            status: bookingStatus,
            family_name: String(b.familyName || 'Family'),
            payment_status: payStatus,
            earnings_status: earningsStatus,
            payout_transaction_id: b.payoutTransactionId ? String(b.payoutTransactionId) : null,
            payout_date: b.payoutDate ? tsToIso(b.payoutDate) : null,
            created_at: tsToIso(b.createdAt),
          };
        })
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

      const completed = items.filter((i) => i.status === 'completed');
      const paidOutItems = items.filter((i) => i.earnings_status === 'Paid out');
      const pendingItems = items.filter(
        (i) => i.earnings_status === 'Payment held' || i.earnings_status === 'Ready for payout'
      );

      return {
        summary: {
          completedCount: completed.length,
          completedGross: completed.reduce((s, i) => s + i.total_amount, 0),
          totalFees: completed.reduce((s, i) => s + i.platform_fee, 0),
          netEarnings: completed.reduce((s, i) => s + i.provider_earnings, 0),
          totalEarnedPaidOut: paidOutItems.reduce((s, i) => s + i.provider_amount, 0),
          pendingHeldAndReady: pendingItems.reduce((s, i) => s + i.provider_amount, 0),
          paidOutCount: paidOutItems.length,
          pendingCount: pendingItems.length,
        },
        items,
      } as T;
    }

    if (method === 'PUT' && pathOnly === '/api/provider/profile') {
      const uid = getCurrentUidOrThrow();
      const b = body as Record<string, unknown>;
      const rawMomo = String(b.payoutMomoNumber || '').trim();
      let normalizedMomo = '';
      if (rawMomo) {
        const parsedMomo = normalizeUgPhone(rawMomo);
        if (!parsedMomo) {
          throw new Error('Enter a valid Ugandan MoMo number (07XXXXXXXX or +2567XXXXXXXX).');
        }
        normalizedMomo = parsedMomo;
      }
      const momoNet = b.payoutMomoNetwork === 'Airtel' ? 'Airtel' : b.payoutMomoNetwork === 'MTN' ? 'MTN' : '';
      const rawServices = Array.isArray(b.servicesOffered)
        ? (b.servicesOffered as unknown[]).map((s) => String(s)).slice(0, 10)
        : [String(b.providerType || 'nanny')];

      const userSnap = await getDoc(doc(db, 'users', uid));
      const fullName = userSnap.exists() ? String(userSnap.data().fullName || 'Provider') : 'Provider';
      const pubRef = doc(db, 'publicProviders', uid);
      const privRef = doc(db, 'providerPrivate', uid);
      const [pubSnap, privSnap] = await Promise.all([getDoc(pubRef), getDoc(privRef)]);
      const nextStatus = b.submitForVerification
        ? pubSnap.exists() && pubSnap.data().verificationStatus === 'approved'
          ? 'approved'
          : 'pending'
        : pubSnap.exists()
          ? String(pubSnap.data().verificationStatus || 'draft')
          : 'draft';

      const pubUpdates = {
        fullName,
        providerType: String(b.providerType || 'nanny').slice(0, 60),
        servicesOffered: rawServices,
        bio: String(b.bio || '').slice(0, 5000),
        yearsExperience: Number(b.yearsExperience || 0),
        languages: String(b.languages || 'English').slice(0, 200),
        district: String(b.district || 'Kampala').slice(0, 80),
        serviceAreas: String(b.serviceAreas || '').slice(0, 300),
        hourlyRateUgx: Number(b.hourlyRateUgx || 0),
        dailyRateUgx: Number(b.dailyRateUgx || 0),
        overnightRateUgx: Number(b.overnightRateUgx || 0),
        liveInRateUgx: Number(b.liveInRateUgx || 0),
        babyAgesServed: String(b.babyAgesServed || 'newborn, infant, toddler').slice(0, 200),
        overnightCapable: Boolean(b.overnightCapable),
        liveInCapable: Boolean(b.liveInCapable),
        emergencyCapable: Boolean(b.emergencyCapable),
        verificationStatus: nextStatus,
        updatedAt: serverTimestamp(),
      };
      if (pubSnap.exists()) {
        await updateDoc(pubRef, pubUpdates);
      } else {
        await setDoc(pubRef, {
          uid,
          photoUrl: '',
          averageRating: 0,
          reviewCount: 0,
          completedBookingsCount: 0,
          agencyId: '',
          agencyName: '',
          badges: [],
          services: [],
          availability: [],
          isVerified: 0,
          status: 'active',
          ...pubUpdates,
          createdAt: serverTimestamp(),
        });
      }
      if (privSnap.exists()) {
        await updateDoc(privRef, {
          addressConfirmed: b.addressConfirmed ? 1 : 0,
          payoutMomoNumber: normalizedMomo,
          payoutMomoNetwork: normalizedMomo ? momoNet || 'MTN' : momoNet,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(privRef, {
          uid,
          phoneVerified: 0,
          addressConfirmed: b.addressConfirmed ? 1 : 0,
          payoutMomoNumber: normalizedMomo,
          payoutMomoNetwork: normalizedMomo ? momoNet || 'MTN' : momoNet,
          documents: [],
          references: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return { ok: true } as T;
    }

    if (method === 'UPLOAD' && pathOnly === '/api/provider/photo') {
      const uid = getCurrentUidOrThrow();
      const form = body as FormData;
      const file = form.get('file') as File | null;
      if (!file) throw new Error('Please choose a photo file.');
      const dataUrl = await compressAvatarFile(file);
      await updateDoc(doc(db, 'publicProviders', uid), {
        photoUrl: dataUrl,
        updatedAt: serverTimestamp(),
      });
      return { ok: true } as T;
    }

    if (method === 'UPLOAD' && pathOnly === '/api/provider/documents') {
      const uid = getCurrentUidOrThrow();
      const form = body as FormData;
      const file = form.get('file') as File | null;
      const docType = String(form.get('documentType') || 'government_id');
      if (!file) throw new Error('Please choose a document file.');
      const privRef = doc(db, 'providerPrivate', uid);
      const privSnap = await getDoc(privRef);
      const docs = privSnap.exists() && Array.isArray(privSnap.data().documents) ? [...privSnap.data().documents] : [];
      docs.push({
        id: makeId('doc'),
        document_type: docType,
        file_name: file.name,
        verification_status: 'pending',
        rejection_reason: null,
        created_at: new Date().toISOString(),
      });
      await updateDoc(privRef, { documents: docs, updatedAt: serverTimestamp() });
      return { ok: true } as T;
    }

    const docSignedMatch = pathOnly.match(/^\/api\/provider\/documents\/([^/]+)\/signed-url$/);
    if (method === 'GET' && docSignedMatch) {
      const uid = getCurrentUidOrThrow();
      const privSnap = await getDoc(doc(db, 'providerPrivate', uid));
      const docs = privSnap.exists() && Array.isArray(privSnap.data().documents) ? privSnap.data().documents : [];
      const found = docs.find((d: { id: string }) => d.id === docSignedMatch[1]);
      const summary = found
        ? `MamaCare Verification Record\nDocument: ${found.file_name}\nType: ${found.document_type}\nStatus: ${found.verification_status}`
        : 'Verification document recorded.';
      const url = URL.createObjectURL(new Blob([summary], { type: 'text/plain' }));
      return { url } as T;
    }

    if (method === 'POST' && pathOnly === '/api/auth/phone-otp/send') {
      const uid = getCurrentUidOrThrow();
      const b = body as { phoneNumber?: string };
      const normalized = b.phoneNumber ? normalizeUgPhone(b.phoneNumber) : null;
      if (!normalized) throw new Error('Enter a valid Ugandan phone number (07XXXXXXXX or +2567XXXXXXXX).');
      await updateDoc(doc(db, 'providerPrivate', uid), {
        phoneVerified: 1,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', uid), {
        phoneNumber: normalized,
        updatedAt: serverTimestamp(),
      });
      return { otpSkipped: true, message: 'Ugandan phone number confirmed.' } as T;
    }

    if (method === 'POST' && pathOnly === '/api/auth/phone-otp/verify') {
      const uid = getCurrentUidOrThrow();
      await updateDoc(doc(db, 'providerPrivate', uid), {
        phoneVerified: 1,
        updatedAt: serverTimestamp(),
      });
      return { ok: true } as T;
    }

    if (method === 'POST' && pathOnly === '/api/provider/references') {
      const uid = getCurrentUidOrThrow();
      const b = body as { referenceName: string; phoneNumber: string; relationship: string };
      const normalized = normalizeUgPhone(b.phoneNumber);
      if (!normalized) throw new Error('Enter a valid Ugandan reference phone number (07XXXXXXXX or +2567XXXXXXXX).');
      const privRef = doc(db, 'providerPrivate', uid);
      const privSnap = await getDoc(privRef);
      const refs = privSnap.exists() && Array.isArray(privSnap.data().references) ? [...privSnap.data().references] : [];
      refs.push({
        id: makeId('ref'),
        reference_name: b.referenceName.trim(),
        phone_number: normalized,
        relationship: b.relationship.trim(),
        verification_status: 'pending',
        notes: null,
      });
      await updateDoc(privRef, { references: refs, updatedAt: serverTimestamp() });
      return { ok: true } as T;
    }

    const delRefMatch = pathOnly.match(/^\/api\/provider\/references\/([^/]+)$/);
    if (method === 'DELETE' && delRefMatch) {
      const uid = getCurrentUidOrThrow();
      const privRef = doc(db, 'providerPrivate', uid);
      const privSnap = await getDoc(privRef);
      const refs = privSnap.exists() && Array.isArray(privSnap.data().references) ? privSnap.data().references : [];
      await updateDoc(privRef, {
        references: refs.filter((r: { id: string }) => r.id !== delRefMatch[1]),
        updatedAt: serverTimestamp(),
      });
      return { ok: true } as T;
    }

    if (method === 'POST' && pathOnly === '/api/provider/services') {
      const uid = getCurrentUidOrThrow();
      const b = body as Record<string, unknown>;
      const pubRef = doc(db, 'publicProviders', uid);
      const pubSnap = await getDoc(pubRef);
      const services = pubSnap.exists() && Array.isArray(pubSnap.data().services) ? [...pubSnap.data().services] : [];
      const catCode = String(b.categoryCode || 'nanny');
      const catName = SERVICE_CATEGORIES.find((c) => c.code === catCode)?.name || catCode;
      services.push({
        id: makeId('svc'),
        category_code: catCode,
        category_name: catName,
        title: String(b.title || '').trim(),
        description: b.description ? String(b.description).trim() : null,
        rate_ugx: Number(b.rateUgx || 0),
        rate_unit: String(b.rateUnit || 'daily'),
        overnight_available: b.overnightAvailable ? 1 : 0,
        live_in_available: b.liveInAvailable ? 1 : 0,
        emergency_available: b.emergencyAvailable ? 1 : 0,
        is_active: 1,
      });
      await updateDoc(pubRef, { services, updatedAt: serverTimestamp() });
      return { ok: true } as T;
    }

    const delSvcMatch = pathOnly.match(/^\/api\/provider\/services\/([^/]+)$/);
    if (method === 'DELETE' && delSvcMatch) {
      const uid = getCurrentUidOrThrow();
      const pubRef = doc(db, 'publicProviders', uid);
      const pubSnap = await getDoc(pubRef);
      const services = pubSnap.exists() && Array.isArray(pubSnap.data().services) ? pubSnap.data().services : [];
      await updateDoc(pubRef, {
        services: services.filter((s: { id: string }) => s.id !== delSvcMatch[1]),
        updatedAt: serverTimestamp(),
      });
      return { ok: true } as T;
    }

    if (method === 'POST' && pathOnly === '/api/provider/availability') {
      const uid = getCurrentUidOrThrow();
      const b = body as { slotDate: string; startTime: string; endTime: string };
      const pubRef = doc(db, 'publicProviders', uid);
      const pubSnap = await getDoc(pubRef);
      const avail = pubSnap.exists() && Array.isArray(pubSnap.data().availability) ? [...pubSnap.data().availability] : [];
      avail.push({
        id: makeId('slot'),
        slot_date: b.slotDate,
        start_time: b.startTime,
        end_time: b.endTime,
        is_booked: 0,
      });
      await updateDoc(pubRef, { availability: avail, updatedAt: serverTimestamp() });
      return { ok: true } as T;
    }

    const delAvailMatch = pathOnly.match(/^\/api\/provider\/availability\/([^/]+)$/);
    if (method === 'DELETE' && delAvailMatch) {
      const uid = getCurrentUidOrThrow();
      const pubRef = doc(db, 'publicProviders', uid);
      const pubSnap = await getDoc(pubRef);
      const avail = pubSnap.exists() && Array.isArray(pubSnap.data().availability) ? pubSnap.data().availability : [];
      await updateDoc(pubRef, {
        availability: avail.filter((s: { id: string }) => s.id !== delAvailMatch[1]),
        updatedAt: serverTimestamp(),
      });
      return { ok: true } as T;
    }

    // 7. Agency Portal Endpoints & Public Agency Reads
    if (method === 'GET' && pathOnly === '/api/agencies') {
      const snap = await getDocs(
        query(
          collection(db, 'publicAgencies'),
          where('verificationStatus', '==', 'approved'),
          where('status', '==', 'active')
        )
      );
      return {
        agencies: snap.docs.map((d) => ({ id: d.id, ...d.data() })),
      } as T;
    }

    if (method === 'GET' && pathOnly === '/api/agency/me') {
      const uid = getCurrentUidOrThrow();
      const [agSnap, bkSnap] = await Promise.all([
        getDoc(doc(db, 'agencies', uid)),
        getDocs(query(collection(db, 'bookings'), where('providerId', '==', uid))).catch(() => null),
      ]);
      const ag = agSnap.exists() ? agSnap.data() : null;
      const agencyBookings = bkSnap
        ? bkSnap.docs
            .map((d) => {
              const b = d.data();
              return {
                id: d.id,
                family_name: String(b.familyName || 'Family'),
                provider_name: String(b.providerName || ag?.name || 'Agency'),
                service_title: String(b.serviceTitle || 'Care Placement'),
                booking_type: String(b.bookingType || 'daytime'),
                date: String(b.date || ''),
                quantity: Number(b.quantity || 1),
                start_at: String(b.startAt || ''),
                total_amount: Math.round(Number(b.total ?? b.totalAmount ?? 0)),
                provider_earnings: Math.round(Number(b.providerEarnings || 0)),
                status: String(b.status || 'requested'),
                payment_status: String(b.paymentStatus || 'unpaid'),
                created_at: tsToIso(b.createdAt),
              };
            })
            .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
        : [];
      const completedRevenue = agencyBookings
        .filter((b) => b.status === 'completed')
        .reduce((sum, b) => sum + b.provider_earnings, 0);

      return {
        agency: ag
          ? {
              id: agSnap.id,
              name: String(ag.name || ''),
              registration_number: ag.registrationNumber ? String(ag.registrationNumber) : null,
              district: String(ag.district || 'Kampala'),
              service_areas: ag.serviceAreas ? String(ag.serviceAreas) : '',
              address: ag.address ? String(ag.address) : null,
              contact_person: String(ag.contactPerson || ''),
              contact_phone: String(ag.contactPhone || ''),
              description: ag.description ? String(ag.description) : null,
              services_offered: Array.isArray(ag.servicesOffered) ? (ag.servicesOffered as string[]) : [],
              daily_rate_ugx: Number(ag.dailyRateUgx || 0),
              payout_momo_number: ag.payoutMomoNumber ? String(ag.payoutMomoNumber) : '',
              payout_momo_network: ag.payoutMomoNetwork ? String(ag.payoutMomoNetwork) : 'MTN',
              verification_status: String(ag.verificationStatus || 'pending'),
              rejection_reason: ag.rejectionReason ? String(ag.rejectionReason) : null,
            }
          : null,
        documents: ag && Array.isArray(ag.documents) ? ag.documents : [],
        staff: ag && Array.isArray(ag.staff) ? ag.staff : [],
        bookings: agencyBookings,
        analytics: {
          staffCount: ag && Array.isArray(ag.staff) ? ag.staff.length : 0,
          bookingCount: agencyBookings.length,
          completedRevenue,
        },
      } as T;
    }

    if (method === 'PUT' && pathOnly === '/api/agency/profile') {
      const uid = getCurrentUidOrThrow();
      const b = body as Record<string, unknown>;
      const rawMomo = String(b.payoutMomoNumber || '').trim();
      let normalizedMomo = '';
      if (rawMomo) {
        const parsedMomo = normalizeUgPhone(rawMomo);
        if (!parsedMomo) {
          throw new Error('Enter a valid Ugandan MoMo number (07XXXXXXXX or +2567XXXXXXXX).');
        }
        normalizedMomo = parsedMomo;
      }
      const momoNet: '' | 'MTN' | 'Airtel' =
        b.payoutMomoNetwork === 'Airtel' ? 'Airtel' : b.payoutMomoNetwork === 'MTN' ? 'MTN' : '';
      const servicesOffered = Array.isArray(b.servicesOffered)
        ? (b.servicesOffered as unknown[]).map((s) => String(s)).slice(0, 10)
        : [];
      const cleanName = String(b.name || '').trim().slice(0, 120);
      const cleanDistrict = String(b.district || 'Kampala').slice(0, 80);
      const cleanAreas = String(b.serviceAreas || '').trim().slice(0, 300);
      const cleanDesc = String(b.description || '').trim().slice(0, 5000);
      const dailyRateUgx = Math.max(0, Number(b.dailyRateUgx || 0));

      const agRef = doc(db, 'agencies', uid);
      const pubAgRef = doc(db, 'publicAgencies', uid);
      const [agSnap, pubAgSnap] = await Promise.all([getDoc(agRef), getDoc(pubAgRef)]);
      const currentVerificationStatus = agSnap.exists()
        ? String(agSnap.data().verificationStatus || 'pending')
        : 'pending';

      await Promise.all([
        updateDoc(agRef, {
          name: cleanName,
          registrationNumber: String(b.registrationNumber || '').trim().slice(0, 100),
          district: cleanDistrict,
          serviceAreas: cleanAreas,
          address: String(b.address || '').trim().slice(0, 300),
          contactPerson: String(b.contactPerson || '').trim().slice(0, 120),
          contactPhone: String(b.contactPhone || '').trim().slice(0, 30),
          description: cleanDesc,
          servicesOffered,
          dailyRateUgx,
          payoutMomoNumber: normalizedMomo,
          payoutMomoNetwork: normalizedMomo ? momoNet || 'MTN' : momoNet,
          updatedAt: serverTimestamp(),
        }),
        pubAgSnap.exists()
          ? updateDoc(pubAgRef, {
              name: cleanName,
              district: cleanDistrict,
              serviceAreas: cleanAreas,
              description: cleanDesc,
              servicesOffered,
              dailyRateUgx,
              verificationStatus: currentVerificationStatus,
              updatedAt: serverTimestamp(),
            })
          : setDoc(pubAgRef, {
              uid,
              name: cleanName,
              district: cleanDistrict,
              serviceAreas: cleanAreas,
              description: cleanDesc,
              servicesOffered,
              dailyRateUgx,
              verificationStatus: currentVerificationStatus,
              status: 'active',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
      ]);
      return { ok: true } as T;
    }

    if (method === 'UPLOAD' && pathOnly === '/api/agency/documents') {
      const uid = getCurrentUidOrThrow();
      const form = body as FormData;
      const file = form.get('file') as File | null;
      if (!file) throw new Error('Please choose a document file.');
      const ref = doc(db, 'agencies', uid);
      const snap = await getDoc(ref);
      const docs = snap.exists() && Array.isArray(snap.data().documents) ? [...snap.data().documents] : [];
      docs.push({
        id: makeId('agdoc'),
        document_type: String(form.get('documentType') || 'registration_certificate'),
        file_name: file.name,
        verification_status: 'pending',
      });
      await updateDoc(ref, { documents: docs, updatedAt: serverTimestamp() });
      return { ok: true } as T;
    }

    if (method === 'POST' && pathOnly === '/api/agency/staff') {
      const uid = getCurrentUidOrThrow();
      const b = body as { fullName: string; phoneNumber: string; providerType: string };
      const normalized = normalizeUgPhone(b.phoneNumber);
      if (!normalized) throw new Error('Enter a valid Ugandan phone number (07XXXXXXXX or +2567XXXXXXXX).');
      const ref = doc(db, 'agencies', uid);
      const snap = await getDoc(ref);
      const staff = snap.exists() && Array.isArray(snap.data().staff) ? [...snap.data().staff] : [];
      staff.push({
        id: makeId('staff'),
        invited_name: b.fullName.trim(),
        invited_phone: normalized,
        role_title: b.providerType || 'nanny',
        provider_verified: 0,
        provider_verification_status: 'pending',
        average_rating: null,
      });
      await updateDoc(ref, { staff, updatedAt: serverTimestamp() });
      return { message: 'Staff caregiver added to your agency roster.' } as T;
    }

    // 8. Bookings, Messages, Reviews, Payments, Emergency
    if (method === 'GET' && pathOnly === '/api/bookings') {
      const uid = getCurrentUidOrThrow();
      const userSnap = await getDoc(doc(db, 'users', uid));
      const role = userSnap.exists() ? String(userSnap.data().role || 'family') : 'family';
      const field = role === 'provider' || role === 'agency' ? 'providerId' : 'familyId';
      const [snap, familyPaymentsSnap] = await Promise.all([
        getDocs(query(collection(db, 'bookings'), where(field, '==', uid))),
        role === 'family'
          ? getDocs(query(collection(db, 'payments'), where('familyId', '==', uid))).catch(() => null)
          : Promise.resolve(null),
      ]);
      const tab = params.get('tab') || 'all';

      const confirmedPaymentByBooking = new Map<
        string,
        { id: string; amount: number; network: string; transactionId: string; paymentDate: string }
      >();
      if (familyPaymentsSnap) {
        for (const pDoc of familyPaymentsSnap.docs) {
          const pd = pDoc.data();
          if (String(pd.status || '') === 'confirmed') {
            confirmedPaymentByBooking.set(String(pd.bookingId || ''), {
              id: pDoc.id,
              amount: Math.round(Number(pd.amount || 0)),
              network: String(pd.network || 'MTN'),
              transactionId: String(pd.transactionId || ''),
              paymentDate: tsToIso(pd.updatedAt || pd.createdAt),
            });
          }
        }
      }

      let rows = snap.docs.map((d) => {
        const b = d.data();
        const payments = Array.isArray(b.payments)
          ? (b.payments as {
              id?: string;
              status?: string;
              network?: string;
              method?: string;
              amount_ugx?: number;
              transaction_reference?: string;
              created_at?: string;
            }[])
          : [];
        const latest = payments[payments.length - 1];
        const paymentStatus = String(b.paymentStatus || latest?.status || 'unpaid');
        const total = Math.round(Number(b.total ?? b.totalAmount ?? 0));
        const isPaid = ['paid_held', 'paid_out', 'confirmed'].includes(paymentStatus);
        const confirmedFromCollection = confirmedPaymentByBooking.get(d.id);
        const confirmedEntry =
          [...payments].reverse().find((p) => p.status === 'confirmed') || latest;

        const receipt = isPaid
          ? {
              receipt_number: `MC-${(confirmedFromCollection?.id || confirmedEntry?.id || d.id).slice(0, 8).toUpperCase()}`,
              payment_date:
                confirmedFromCollection?.paymentDate ||
                String(confirmedEntry?.created_at || tsToIso(b.updatedAt)),
              network:
                confirmedFromCollection?.network ||
                confirmedEntry?.network ||
                (String(confirmedEntry?.method || '').toLowerCase().includes('airtel') ? 'Airtel' : 'MTN'),
              transaction_id:
                confirmedFromCollection?.transactionId ||
                String(confirmedEntry?.transaction_reference || ''),
              amount_paid:
                confirmedFromCollection?.amount ||
                Math.round(Number(confirmedEntry?.amount_ugx || total)),
            }
          : null;

        return {
          id: d.id,
          service_title: String(b.serviceTitle || ''),
          booking_type: String(b.bookingType || 'daytime'),
          date: String(b.date || ''),
          quantity: Number(b.quantity || 1),
          start_at: String(b.startAt || ''),
          end_at: String(b.endAt || ''),
          total_amount: total,
          status: String(b.status || 'requested'),
          payment_status: paymentStatus,
          payment_rejection_reason: b.paymentRejectionReason ? String(b.paymentRejectionReason) : null,
          service_received_confirmed: Boolean(b.serviceReceivedConfirmed),
          family_name: String(b.familyName || ''),
          provider_name: String(b.providerName || ''),
          provider_photo_url: b.providerPhotoUrl ? String(b.providerPhotoUrl) : null,
          provider_district: b.providerDistrict ? String(b.providerDistrict) : null,
          latest_payment_status: paymentStatus === 'unpaid' ? latest?.status || null : paymentStatus,
          is_quick_care: Boolean(b.isQuickCare),
          is_guest: Boolean(b.guest || b.isQuickCare),
          reference_code: b.referenceCode ? String(b.referenceCode) : null,
          receipt,
          created_at: tsToIso(b.createdAt),
        };
      });

      if (tab === 'upcoming') rows = rows.filter((r) => ['accepted', 'awaiting_payment', 'confirmed', 'in_progress'].includes(r.status));
      else if (tab === 'pending') rows = rows.filter((r) => r.status === 'requested');
      else if (tab === 'past') rows = rows.filter((r) => r.status === 'completed');
      else if (tab === 'cancelled') rows = rows.filter((r) => ['declined', 'cancelled', 'refunded'].includes(r.status));

      rows.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
      return { bookings: rows } as T;
    }

    if (method === 'POST' && pathOnly === '/api/bookings') {
      const uid = getCurrentUidOrThrow();
      const b = body as {
        providerId: string;
        serviceId: string;
        date?: string;
        quantity?: number;
        startAt?: string;
        endAt?: string;
        bookingType: 'daytime' | 'overnight' | 'live_in' | 'emergency';
        notes?: string;
      };
      const [famUserSnap, famProfSnap, provSnap, agSnap, paymentSettings] = await Promise.all([
        getDoc(doc(db, 'users', uid)),
        getDoc(doc(db, 'familyProfiles', uid)),
        getDoc(doc(db, 'publicProviders', b.providerId)),
        getDoc(doc(db, 'publicAgencies', b.providerId)),
        getPaymentSettings(),
      ]);

      let targetData: Record<string, unknown> | null = null;
      let targetName = 'Provider';
      let targetDistrict = 'Kampala';
      let targetPhoto = '';
      let targetCategoryCode = 'nanny';
      let services: { id: string; title: string; category_code: string; rate_ugx: number; rate_unit: string }[] = [];

      if (provSnap.exists()) {
        targetData = provSnap.data();
        targetName = String(targetData.fullName || 'Provider');
        targetDistrict = String(targetData.district || 'Kampala');
        targetPhoto = String(targetData.photoUrl || '');
        targetCategoryCode = String(targetData.providerType || 'nanny');
        services = Array.isArray(targetData.services) ? [...targetData.services] : [];
        const dailyRate = Math.round(Number(targetData.dailyRateUgx || 0));
        const overnightRate = Math.round(Number(targetData.overnightRateUgx || 0));
        if (services.length === 0) {
          if (dailyRate > 0) {
            services.push({
              id: 'default_daily',
              title: `${SERVICE_CATEGORIES.find((c) => c.code === targetCategoryCode)?.name || 'Daytime Care'} (Day / Shift)`,
              category_code: targetCategoryCode,
              rate_ugx: dailyRate,
              rate_unit: 'daily',
            });
          }
          if (overnightRate > 0) {
            services.push({
              id: 'default_overnight',
              title: `${SERVICE_CATEGORIES.find((c) => c.code === targetCategoryCode)?.name || 'Overnight Care'} (Overnight Shift)`,
              category_code: targetCategoryCode,
              rate_ugx: overnightRate,
              rate_unit: 'overnight',
            });
          }
        }
      } else if (agSnap.exists()) {
        targetData = agSnap.data();
        targetName = String(targetData.name || 'Care Agency');
        targetDistrict = String(targetData.district || 'Kampala');
        const offered = Array.isArray(targetData.servicesOffered) ? (targetData.servicesOffered as string[]) : [];
        targetCategoryCode = offered[0] || 'nanny';
        const dailyRate = Math.round(Number(targetData.dailyRateUgx || 0));
        if (dailyRate > 0) {
          services = (offered.length > 0 ? offered : ['nanny']).map((code) => ({
            id: `agency_${code}`,
            title: `${SERVICE_CATEGORIES.find((c) => c.code === code)?.name || 'Care'} Placement (per day / shift)`,
            category_code: code,
            rate_ugx: dailyRate,
            rate_unit: 'daily',
          }));
        }
      } else {
        throw new Error('Provider or agency not found.');
      }

      const svc = services.find((s) => s.id === b.serviceId) || services[0];
      if (!svc) throw new Error('Selected service was not found.');

      const quantity = Math.max(1, Math.min(90, Math.floor(Number(b.quantity || 1))));
      const rawDate = (b.date || '').trim();
      let cleanDate = rawDate;
      let startAtIso = b.startAt || '';
      let endAtIso = b.endAt || '';

      if (cleanDate) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
          throw new Error('Please choose a valid care date.');
        }
        const startD = new Date(`${cleanDate}T08:00:00`);
        if (Number.isNaN(startD.getTime())) {
          throw new Error('Please choose a valid care date.');
        }
        const endD = new Date(startD.getTime() + quantity * 24 * 60 * 60 * 1000);
        startAtIso = startD.toISOString();
        endAtIso = endD.toISOString();
      } else if (startAtIso && endAtIso) {
        const startMs = Date.parse(startAtIso);
        const endMs = Date.parse(endAtIso);
        if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
          throw new Error('End date must be after start date.');
        }
        cleanDate = new Date(startMs).toISOString().slice(0, 10);
      } else {
        throw new Error('Please select a care date and number of days or shifts.');
      }

      const unitPrice = Math.max(0, Math.round(Number(svc.rate_ugx || 0)));
      if (unitPrice <= 0) {
        throw new Error('This provider or agency has not set a valid price yet.');
      }
      const total = Math.round(unitPrice * quantity);
      const platformFee = Math.round((total * paymentSettings.commissionPercent) / 100);
      const providerEarnings = total - platformFee;
      const depositAmount = Math.round(total * 0.3);

      const famUser = famUserSnap.exists() ? famUserSnap.data() : {};
      const famProf = famProfSnap.exists() ? famProfSnap.data() : {};
      const cat = SERVICE_CATEGORIES.find((c) => c.code === svc.category_code);

      const docRef = await addDoc(collection(db, 'bookings'), {
        familyId: uid,
        providerId: b.providerId,
        familyName: String(famUser.fullName || 'Family'),
        familyPhone: String(famUser.phoneNumber || famUser.phone || ''),
        familyPrivateAddress: String(famProf.privateAddress || 'Address shared on confirmation'),
        familyDistrict: String(famProf.district || 'Kampala'),
        providerName: targetName,
        providerPhone: '',
        providerDistrict: targetDistrict,
        providerPhotoUrl: targetPhoto,
        serviceId: svc.id,
        serviceTitle: String(svc.title || 'Care Service'),
        categoryName: cat?.name || String(svc.category_code || 'Care'),
        scopeOfPractice: cat?.scope_of_practice || '',
        date: cleanDate,
        quantity,
        unitPrice,
        startAt: startAtIso,
        endAt: endAtIso,
        bookingType: b.bookingType || 'daytime',
        notes: String(b.notes || '').slice(0, 2000),
        total,
        totalAmount: total,
        platformFee,
        providerEarnings,
        depositAmount,
        status: 'requested',
        paymentStatus: 'unpaid',
        declineReason: null,
        contactUnlocked: false,
        history: [
          {
            id: makeId('hist'),
            from_status: null,
            to_status: 'requested',
            changed_by_name: String(famUser.fullName || 'Family'),
            note: `Booking request sent (${quantity} ${quantity === 1 ? 'day/shift' : 'days/shifts'} starting ${cleanDate})`,
            created_at: new Date().toISOString(),
          },
        ],
        payments: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await emitNotification(
        b.providerId,
        'New booking request',
        `${String(famUser.fullName || 'A family')} requested ${String(svc.title || 'care')} (${quantity} days/shifts).`,
        `/bookings/${docRef.id}`
      );
      return { id: docRef.id } as T;
    }

    const bkDetailMatch = pathOnly.match(/^\/api\/bookings\/([^/]+)$/);
    if (method === 'GET' && bkDetailMatch) {
      const uid = getCurrentUidOrThrow();
      const bookingId = bkDetailMatch[1];
      const snap = await getDoc(doc(db, 'bookings', bookingId));
      if (!snap.exists()) throw new Error('Booking not found.');
      const d = snap.data();
      const isFamilyOrAdmin = d.familyId === uid || isAdminEmail(auth.currentUser?.email);
      const [revSnap, paySnap] = await Promise.all([
        getDocs(query(collection(db, 'reviews'), where('bookingId', '==', bookingId))),
        isFamilyOrAdmin
          ? getDocs(
              query(
                collection(db, 'payments'),
                where('bookingId', '==', bookingId),
                where('familyId', '==', String(d.familyId || ''))
              )
            ).catch(() => null)
          : Promise.resolve(null),
      ]);
      const revDoc = revSnap.docs[0];
      const unlocked = Boolean(d.contactUnlocked);
      const total = Math.round(Number(d.total ?? d.totalAmount ?? 0));
      const commissionAmount = Math.round(Number(d.commissionAmount ?? d.platformFee ?? 0));
      const providerAmount = Math.round(Number(d.providerAmount ?? d.providerEarnings ?? Math.max(0, total - commissionAmount)));
      const payments = Array.isArray(d.payments)
        ? (d.payments as {
            id?: string;
            status?: string;
            network?: string;
            method?: string;
            amount_ugx?: number;
            transaction_reference?: string;
            created_at?: string;
          }[])
        : [];
      const latestPay = payments[payments.length - 1];
      const paymentStatus = String(d.paymentStatus || latestPay?.status || 'unpaid');
      const isPaid = ['paid_held', 'paid_out', 'confirmed'].includes(paymentStatus);
      const confirmedPayDoc = paySnap?.docs.find((p) => String(p.data().status || '') === 'confirmed');
      const confirmedEntry = [...payments].reverse().find((p) => p.status === 'confirmed') || latestPay;

      const receipt = isPaid
        ? {
            receipt_number: `MC-${(confirmedPayDoc?.id || confirmedEntry?.id || snap.id).slice(0, 8).toUpperCase()}`,
            payment_date: confirmedPayDoc
              ? tsToIso(confirmedPayDoc.data().updatedAt || confirmedPayDoc.data().createdAt)
              : String(confirmedEntry?.created_at || tsToIso(d.updatedAt)),
            network: confirmedPayDoc
              ? String(confirmedPayDoc.data().network || 'MTN')
              : confirmedEntry?.network ||
                (String(confirmedEntry?.method || '').toLowerCase().includes('airtel') ? 'Airtel' : 'MTN'),
            transaction_id: confirmedPayDoc
              ? String(confirmedPayDoc.data().transactionId || '')
              : String(confirmedEntry?.transaction_reference || ''),
            amount_paid: confirmedPayDoc
              ? Math.round(Number(confirmedPayDoc.data().amount || total))
              : Math.round(Number(confirmedEntry?.amount_ugx || total)),
          }
        : null;

      return {
        booking: {
          id: snap.id,
          family_id: String(d.familyId || ''),
          provider_id: String(d.providerId || ''),
          service_title: String(d.serviceTitle || ''),
          category_name: String(d.categoryName || ''),
          scope_of_practice: String(d.scopeOfPractice || ''),
          date: String(d.date || ''),
          quantity: Number(d.quantity || 1),
          unit_price: Math.round(Number(d.unitPrice || total)),
          start_at: String(d.startAt || ''),
          end_at: String(d.endAt || ''),
          booking_type: String(d.bookingType || 'daytime'),
          notes: d.notes ? String(d.notes) : null,
          total_amount: total,
          platform_fee: commissionAmount,
          provider_earnings: providerAmount,
          commission_amount: commissionAmount,
          provider_amount: providerAmount,
          commission_percent_used: d.commissionPercentUsed != null ? Number(d.commissionPercentUsed) : null,
          deposit_amount: Math.round(Number(d.depositAmount || 0)),
          status: String(d.status || 'requested'),
          payment_status: paymentStatus,
          payment_rejection_reason: d.paymentRejectionReason ? String(d.paymentRejectionReason) : null,
          payout_transaction_id: d.payoutTransactionId ? String(d.payoutTransactionId) : null,
          payout_date: d.payoutDate ? tsToIso(d.payoutDate) : null,
          service_received_confirmed: Boolean(d.serviceReceivedConfirmed),
          service_received_at: d.serviceReceivedAt ? tsToIso(d.serviceReceivedAt) : null,
          decline_reason: d.declineReason ? String(d.declineReason) : null,
          family_name: String(d.familyName || ''),
          family_phone: unlocked ? String(d.familyPhone || 'On file') : 'Masked until confirmed',
          family_private_address: unlocked ? String(d.familyPrivateAddress || 'On file') : 'Masked until confirmed',
          family_district: d.familyDistrict ? String(d.familyDistrict) : null,
          provider_name: String(d.providerName || ''),
          provider_phone: unlocked ? String(d.providerPhone || 'Via booking chat') : 'Masked until confirmed',
          provider_district: d.providerDistrict ? String(d.providerDistrict) : null,
          contact_unlocked: unlocked,
          is_quick_care: Boolean(d.isQuickCare),
          is_guest: Boolean(d.guest || d.isQuickCare),
          reference_code: d.referenceCode ? String(d.referenceCode) : null,
          receipt,
        },
        history: Array.isArray(d.history) ? d.history : [],
        payments,
        review: revDoc
          ? {
              id: revDoc.id,
              rating: Number(revDoc.data().rating || 5),
              comment: String(revDoc.data().comment || ''),
              created_at: tsToIso(revDoc.data().createdAt),
            }
          : null,
      } as T;
    }

    const bkStatusMatch = pathOnly.match(/^\/api\/bookings\/([^/]+)\/status$/);
    if (method === 'POST' && bkStatusMatch) {
      const uid = getCurrentUidOrThrow();
      const bookingId = bkStatusMatch[1];
      const b = body as { action: 'accept' | 'decline' | 'start' | 'complete' | 'cancel'; reason?: string };
      const ref = doc(db, 'bookings', bookingId);
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Booking not found.');
      const cur = snap.data();

      if (b.action === 'complete') {
        const isProv = cur.providerId === uid || isAdminEmail(auth.currentUser?.email);
        if (!isProv) {
          throw new Error('Only the assigned provider or agency can mark a paid job completed.');
        }
        const payStat = String(cur.paymentStatus || 'unpaid');
        if (payStat !== 'paid_held' && payStat !== 'confirmed') {
          throw new Error('A booking must be paid and confirmed before it can be marked completed.');
        }
      }

      const mapStatus: Record<string, string> = {
        accept: 'accepted',
        decline: 'declined',
        start: 'in_progress',
        complete: 'completed',
        cancel: 'cancelled',
      };
      const nextStatus = mapStatus[b.action] || String(cur.status);
      const history = Array.isArray(cur.history) ? [...cur.history] : [];
      history.push({
        id: makeId('hist'),
        from_status: String(cur.status),
        to_status: nextStatus,
        changed_by_name: auth.currentUser?.displayName || 'Participant',
        note: b.reason || (b.action === 'complete' ? 'Provider marked job completed' : `Booking ${b.action}ed`),
        created_at: new Date().toISOString(),
      });
      const batch = writeBatch(db);
      batch.update(ref, {
        status: nextStatus,
        declineReason: b.action === 'decline' ? b.reason || 'Declined by provider' : cur.declineReason || null,
        history,
        updatedAt: serverTimestamp(),
      });
      if (cur.trackingHash) {
        batch.update(doc(db, 'quickCareTracking', String(cur.trackingHash)), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      const recipientId = uid === cur.familyId ? String(cur.providerId) : String(cur.familyId);
      if (recipientId && recipientId !== 'unassigned') {
        await emitNotification(
          recipientId,
          `Booking ${nextStatus.replace('_', ' ')}`,
          `${String(cur.serviceTitle)} status updated to ${nextStatus.replace('_', ' ')}.`,
          `/bookings/${bookingId}`
        );
      }
      return { ok: true } as T;
    }

    const bkConfirmReceivedMatch = pathOnly.match(/^\/api\/bookings\/([^/]+)\/confirm-received$/);
    if (method === 'POST' && bkConfirmReceivedMatch) {
      const uid = getCurrentUidOrThrow();
      const bookingId = bkConfirmReceivedMatch[1];
      const ref = doc(db, 'bookings', bookingId);
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Booking not found.');
      const cur = snap.data();
      if (cur.familyId !== uid) {
        throw new Error('Only the family who made this booking can confirm service received.');
      }
      const payStat = String(cur.paymentStatus || 'unpaid');
      if (!['paid_held', 'paid_out', 'confirmed'].includes(payStat)) {
        throw new Error('Service receipt can be confirmed after payment is confirmed.');
      }
      const history = Array.isArray(cur.history) ? [...cur.history] : [];
      history.push({
        id: makeId('hist'),
        from_status: String(cur.status),
        to_status: String(cur.status),
        changed_by_name: String(cur.familyName || auth.currentUser?.displayName || 'Family'),
        note: 'Family confirmed care service received',
        created_at: new Date().toISOString(),
      });
      await updateDoc(ref, {
        serviceReceivedConfirmed: true,
        serviceReceivedAt: serverTimestamp(),
        history,
        updatedAt: serverTimestamp(),
      });
      await emitNotification(
        String(cur.providerId),
        'Service receipt confirmed',
        `${String(cur.familyName || 'The family')} confirmed service received for ${String(cur.serviceTitle)}.`,
        `/bookings/${bookingId}`
      );
      return { ok: true } as T;
    }

    const msgMatch = pathOnly.match(/^\/api\/messages\/booking\/([^/]+)$/);
    if (method === 'GET' && msgMatch) {
      const bookingId = msgMatch[1];
      const snap = await getDocs(query(collection(db, 'bookingMessages'), where('bookingId', '==', bookingId)));
      const messages = snap.docs
        .map((m) => {
          const mv = m.data();
          return {
            id: m.id,
            sender_id: String(mv.senderId || ''),
            sender_name: String(mv.senderName || 'User'),
            body: String(mv.body || ''),
            created_at: tsToIso(mv.createdAt),
          };
        })
        .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
      return { messages } as T;
    }
    if (method === 'POST' && msgMatch) {
      const uid = getCurrentUidOrThrow();
      const bookingId = msgMatch[1];
      const b = body as { body: string };
      const bkSnap = await getDoc(doc(db, 'bookings', bookingId));
      if (!bkSnap.exists()) throw new Error('Booking not found.');
      const bk = bkSnap.data();
      const text = bk.contactUnlocked ? b.body.trim() : maskContactInText(b.body.trim());
      const senderName = auth.currentUser?.displayName || 'User';
      const created = await addDoc(collection(db, 'bookingMessages'), {
        bookingId,
        familyId: String(bk.familyId),
        providerId: String(bk.providerId),
        senderId: uid,
        senderName,
        body: text.slice(0, 2000),
        createdAt: serverTimestamp(),
      });
      return {
        message: {
          id: created.id,
          sender_id: uid,
          sender_name: senderName,
          body: text,
          created_at: new Date().toISOString(),
        },
      } as T;
    }

    if (method === 'GET' && pathOnly === '/api/payments/config') {
      const settings = await getPaymentSettings();
      return {
        onlineEnabled: settings.paymentMode !== 'manual',
        paymentMode: settings.paymentMode,
        commissionPercent: settings.commissionPercent,
        platformMomoNumber: settings.platformMomoNumber,
        platformMomoName: settings.platformMomoName,
        message:
          settings.paymentMode === 'manual'
            ? 'Manual Mobile Money confirmation mode active.'
            : `${settings.paymentMode} payment mode active.`,
      } as T;
    }

    if (method === 'POST' && (pathOnly === '/api/payments/initiate' || pathOnly === '/api/payments/manual')) {
      const b = body as {
        bookingId: string;
        transactionId: string;
        payerPhone?: string;
        phoneNumber?: string;
        network?: MomoNetwork;
        method?: string;
      };
      const resolvedNetwork: MomoNetwork =
        b.network === 'Airtel' || b.method === 'airtel_money' ? 'Airtel' : 'MTN';
      const res = await processBookingPayment({
        bookingId: b.bookingId,
        transactionId: String(b.transactionId || ''),
        payerPhone: String(b.payerPhone || b.phoneNumber || ''),
        network: resolvedNetwork,
      });
      return {
        onlineEnabled: res.paymentMode !== 'manual',
        initiated: true,
        paymentId: res.paymentId,
        paymentStatus: res.paymentStatus,
        redirectUrl: res.redirectUrl ?? null,
        message: res.message,
      } as T;
    }

    if (method === 'POST' && pathOnly === '/api/reviews') {
      const uid = getCurrentUidOrThrow();
      const b = body as { bookingId: string; rating: number; comment: string };
      const bkSnap = await getDoc(doc(db, 'bookings', b.bookingId));
      if (!bkSnap.exists()) throw new Error('Booking not found.');
      const bk = bkSnap.data();
      await addDoc(collection(db, 'reviews'), {
        bookingId: b.bookingId,
        providerId: String(bk.providerId),
        familyId: uid,
        familyName: String(bk.familyName || 'Verified Family'),
        rating: Math.max(1, Math.min(5, Math.round(Number(b.rating)))),
        comment: b.comment.trim().slice(0, 2000),
        createdAt: serverTimestamp(),
      });
      return { ok: true } as T;
    }

    const emergencyMatch = pathOnly.match(/^\/api\/bookings\/([^/]+)\/emergency$/);
    if (method === 'POST' && emergencyMatch) {
      const uid = getCurrentUidOrThrow();
      const bookingId = emergencyMatch[1];
      const b = body as { details?: string };
      await addDoc(collection(db, 'reports'), {
        reporterId: uid,
        reporterName: auth.currentUser?.displayName || 'User',
        bookingId,
        targetUserId: '',
        reason: 'EMERGENCY ALERT',
        details: String(b.details || 'Emergency button pressed during booking.'),
        isEmergency: 1,
        status: 'open',
        adminNotes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        emergencyNumbers: [
          { label: 'Uganda Police', number: '999' },
          { label: 'Toll-Free Emergency', number: '112' },
        ],
        message: 'If anyone is in immediate danger, call 999 or 112 right now. Your alert has been logged for MamaCare admins.',
      } as T;
    }

    if (method === 'POST' && pathOnly === '/api/reports') {
      const uid = getCurrentUidOrThrow();
      const b = body as { bookingId?: string; targetUserId?: string; reason: string; details: string };
      await addDoc(collection(db, 'reports'), {
        reporterId: uid,
        reporterName: auth.currentUser?.displayName || 'User',
        bookingId: b.bookingId || '',
        targetUserId: b.targetUserId || '',
        reason: b.reason.trim().slice(0, 200),
        details: b.details.trim().slice(0, 4000),
        isEmergency: 0,
        status: 'open',
        adminNotes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { ok: true } as T;
    }

    // 9. Admin Operations Console
    if (method === 'GET' && pathOnly === '/api/admin/dashboard') {
      const [usersSnap, provSnap, agSnap, bkSnap, repSnap] = await Promise.all([
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'publicProviders')),
        getDocs(collection(db, 'agencies')),
        getDocs(collection(db, 'bookings')),
        getDocs(collection(db, 'reports')),
      ]);
      const roleMap = new Map<string, number>();
      usersSnap.docs.forEach((d) => {
        const r = String(d.data().role || 'family');
        roleMap.set(r, (roleMap.get(r) || 0) + 1);
      });
      const now = new Date();
      const monthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
      const revenueThisMonthUgx = bkSnap.docs
        .filter((d) => d.data().status === 'completed' && tsToIso(d.data().createdAt).startsWith(monthKey))
        .reduce((sum, d) => sum + Number(d.data().platformFee || 0), 0);
      return {
        roleCounts: Array.from(roleMap.entries()).map(([role, count]) => ({ role, count })),
        pendingProviderVerifications: provSnap.docs.filter((d) => d.data().verificationStatus === 'pending').length,
        pendingAgencyVerifications: agSnap.docs.filter((d) => d.data().verificationStatus === 'pending').length,
        activeBookings: bkSnap.docs.filter((d) => ['requested', 'accepted', 'awaiting_payment', 'confirmed', 'in_progress'].includes(String(d.data().status))).length,
        pendingQuickCare: bkSnap.docs.filter(
          (d) => Boolean(d.data().isQuickCare) && (d.data().status === 'requested' || d.data().paymentStatus === 'awaiting_confirmation')
        ).length,
        openReports: repSnap.docs.filter((d) => ['open', 'investigating'].includes(String(d.data().status))).length,
        revenueThisMonthUgx,
      } as T;
    }

    if (method === 'GET' && pathOnly === '/api/admin/verifications/providers') {
      const [usersSnap, pubSnap, privSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), where('role', '==', 'provider'))),
        getDocs(collection(db, 'publicProviders')),
        getDocs(collection(db, 'providerPrivate')),
      ]);
      const pubById = new Map(pubSnap.docs.map((d) => [d.id, d.data()]));
      const privById = new Map(privSnap.docs.map((d) => [d.id, d.data()]));
      const providers = usersSnap.docs.map((u) => {
        const ud = u.data();
        const pub = pubById.get(u.id) || {};
        const priv = privById.get(u.id) || {};
        return {
          id: u.id,
          full_name: String(ud.fullName || ''),
          email: ud.email ? String(ud.email) : null,
          phone_number: ud.phoneNumber ? String(ud.phoneNumber) : null,
          provider_type: String(pub.providerType || 'nanny'),
          district: String(pub.district || 'Kampala'),
          is_verified: Number(ud.isVerified || 0),
          verification_status: String(pub.verificationStatus || 'draft'),
          documents: Array.isArray(priv.documents) ? priv.documents : [],
          references: Array.isArray(priv.references) ? priv.references : [],
          badges: Array.isArray(pub.badges) ? pub.badges : [],
        };
      });
      return { providers } as T;
    }

    if (method === 'GET' && pathOnly === '/api/admin/verifications/agencies') {
      const snap = await getDocs(collection(db, 'agencies'));
      return {
        agencies: snap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            name: v.name,
            registration_number: v.registrationNumber,
            district: v.district,
            contact_person: v.contactPerson,
            contact_phone: v.contactPhone,
            verification_status: v.verificationStatus,
            documents: v.documents || [],
          };
        }),
      } as T;
    }

    if (method === 'GET' && pathOnly === '/api/admin/bookings') {
      const [snap, paySnap] = await Promise.all([
        getDocs(collection(db, 'bookings')),
        getDocs(collection(db, 'payments')).catch(() => null),
      ]);
      const latestPayByBooking = new Map<string, Record<string, unknown>>();
      if (paySnap) {
        paySnap.docs.forEach((pd) => {
          const p = pd.data();
          latestPayByBooking.set(String(p.bookingId || ''), p);
        });
      }
      return {
        bookings: snap.docs.map((d) => {
          const v = d.data();
          const payments = Array.isArray(v.payments) ? (v.payments as { status?: string; transaction_reference?: string; network?: string; payer_phone?: string }[]) : [];
          const latestArr = payments[payments.length - 1];
          const payDoc = latestPayByBooking.get(d.id);
          return {
            id: d.id,
            service_title: v.serviceTitle,
            family_name: v.familyName,
            provider_name: v.providerName,
            status: v.status,
            payment_status: String(v.paymentStatus || payDoc?.status || latestArr?.status || 'unpaid'),
            total_amount: Math.round(Number(v.total ?? v.totalAmount ?? 0)),
            commission_amount: Math.round(Number(v.commissionAmount ?? v.platformFee ?? 0)),
            provider_amount: Math.round(Number(v.providerAmount ?? v.providerEarnings ?? 0)),
            transaction_id: String(payDoc?.transactionId || latestArr?.transaction_reference || ''),
            network: String(payDoc?.network || latestArr?.network || ''),
            payer_phone: String(payDoc?.payerPhone || latestArr?.payer_phone || ''),
            is_quick_care: Boolean(v.isQuickCare),
            is_guest: Boolean(v.guest || v.isQuickCare),
            reference_code: v.referenceCode ? String(v.referenceCode) : null,
            date: String(v.date || ''),
            start_time: v.startTime ? String(v.startTime) : null,
            area: v.area ? String(v.area) : null,
            landmark: v.landmark ? String(v.landmark) : null,
            district: v.familyDistrict ? String(v.familyDistrict) : null,
          };
        }),
      } as T;
    }

    if (method === 'GET' && pathOnly === '/api/admin/payments') {
      const [paySnap, bkSnap, privSnap, agSnap] = await Promise.all([
        getDocs(collection(db, 'payments')),
        getDocs(collection(db, 'bookings')),
        getDocs(collection(db, 'providerPrivate')).catch(() => null),
        getDocs(collection(db, 'agencies')).catch(() => null),
      ]);

      const bookingsById = new Map<string, { id: string; data: Record<string, unknown> }>();
      bkSnap.docs.forEach((d) => {
        bookingsById.set(d.id, { id: d.id, data: d.data() });
      });

      const momoByProviderId = new Map<string, { number: string; network: string }>();
      if (privSnap) {
        privSnap.docs.forEach((d) => {
          const v = d.data();
          momoByProviderId.set(d.id, {
            number: String(v.payoutMomoNumber || ''),
            network: String(v.payoutMomoNetwork || 'MTN'),
          });
        });
      }
      if (agSnap) {
        agSnap.docs.forEach((d) => {
          const v = d.data();
          if (!momoByProviderId.has(d.id) || !momoByProviderId.get(d.id)?.number) {
            momoByProviderId.set(d.id, {
              number: String(v.payoutMomoNumber || v.contactPhone || ''),
              network: String(v.payoutMomoNetwork || 'MTN'),
            });
          }
        });
      }

      let totalCollectedUgx = 0;
      let commissionEarnedUgx = 0;
      let paidOutUgx = 0;
      let stillOwedUgx = 0;

      const readyToPayOut: Record<string, unknown>[] = [];
      const paidOutHistory: Record<string, unknown>[] = [];

      bkSnap.docs.forEach((d) => {
        const b = d.data();
        const payStatus = String(b.paymentStatus || 'unpaid');
        const totalAmt = Math.round(Number(b.total ?? b.totalAmount ?? 0));
        const verFeeAmt = Math.max(0, Math.round(Number(b.verificationFee ?? 0)));
        const commAmt = Math.round(Number(b.commissionAmount ?? b.platformFee ?? 0));
        const provAmt = Math.round(
          Number(b.providerAmount ?? b.providerEarnings ?? Math.max(0, totalAmt - verFeeAmt - commAmt))
        );
        const providerId = String(b.providerId || '');
        const momo = momoByProviderId.get(providerId) || { number: '', network: 'MTN' };

        if (payStatus === 'paid_held' || payStatus === 'paid_out' || payStatus === 'confirmed') {
          totalCollectedUgx += totalAmt;
          commissionEarnedUgx += commAmt;
        }
        if (payStatus === 'paid_out') {
          paidOutUgx += provAmt;
          paidOutHistory.push({
            id: d.id,
            provider_id: providerId,
            provider_name: String(b.providerName || 'Caregiver'),
            family_name: String(b.familyName || 'Family'),
            service_title: String(b.serviceTitle || 'Care booking'),
            total_amount: totalAmt,
            commission_amount: commAmt,
            provider_amount: provAmt,
            payout_momo_number: momo.number,
            payout_momo_network: momo.network,
            payout_transaction_id: String(b.payoutTransactionId || ''),
            payout_date: b.payoutDate ? tsToIso(b.payoutDate) : tsToIso(b.updatedAt),
          });
        } else if (payStatus === 'paid_held' || payStatus === 'confirmed') {
          stillOwedUgx += provAmt;
          if (String(b.status) === 'completed' && payStatus === 'paid_held') {
            readyToPayOut.push({
              id: d.id,
              provider_id: providerId,
              provider_name: String(b.providerName || 'Caregiver'),
              family_name: String(b.familyName || 'Family'),
              service_title: String(b.serviceTitle || 'Care booking'),
              total_amount: totalAmt,
              commission_amount: commAmt,
              provider_amount: provAmt,
              commission_percent_used: b.commissionPercentUsed != null ? Number(b.commissionPercentUsed) : null,
              payout_momo_number: momo.number,
              payout_momo_network: momo.network,
              service_received_confirmed: Boolean(b.serviceReceivedConfirmed),
              updated_at: tsToIso(b.updatedAt),
            });
          }
        }
      });

      const paymentsToConfirm = paySnap.docs
        .map((pd) => {
          const p = pd.data();
          const bk = bookingsById.get(String(p.bookingId || ''))?.data;
          return {
            id: pd.id,
            booking_id: String(p.bookingId || ''),
            family_id: String(p.familyId || ''),
            provider_id: String(p.providerId || ''),
            family_name: String(bk?.familyName || 'Family'),
            provider_name: String(bk?.providerName || 'Caregiver'),
            service_title: String(bk?.serviceTitle || 'Care booking'),
            amount: Math.round(Number(p.amount || 0)),
            transaction_id: String(p.transactionId || ''),
            payer_phone: String(p.payerPhone || ''),
            network: String(p.network || 'MTN'),
            status: String(p.status || 'awaiting_confirmation'),
            is_quick_care: Boolean(bk?.isQuickCare),
            is_guest: Boolean(p.guest || bk?.guest || bk?.isQuickCare),
            reference_code: bk?.referenceCode ? String(bk.referenceCode) : null,
            created_at: tsToIso(p.createdAt),
          };
        })
        .filter((p) => p.status === 'awaiting_confirmation')
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

      readyToPayOut.sort((a, b) => Date.parse(String(b.updated_at)) - Date.parse(String(a.updated_at)));
      paidOutHistory.sort((a, b) => Date.parse(String(b.payout_date)) - Date.parse(String(a.payout_date)));

      return {
        summary: {
          totalCollectedUgx,
          commissionEarnedUgx,
          paidOutUgx,
          stillOwedUgx,
        },
        paymentsToConfirm,
        readyToPayOut,
        paidOutHistory,
      } as T;
    }

    const adminPayConfirmMatch = pathOnly.match(/^\/api\/admin\/payments\/([^/]+)\/confirm$/);
    if (method === 'POST' && adminPayConfirmMatch) {
      const paymentId = adminPayConfirmMatch[1];
      const res = await confirmManualPayment(paymentId);
      await Promise.all([
        emitNotification(
          res.familyId,
          'Payment confirmed',
          `Your payment for ${res.serviceTitle} has been confirmed. Funds are held safely by MamaCare.`,
          `/bookings/${res.bookingId}`
        ),
        emitNotification(
          res.providerId,
          'Booking paid & confirmed',
          `${res.serviceTitle} has been paid by the family. Mark the job completed once care finishes to receive payout.`,
          `/bookings/${res.bookingId}`
        ),
      ]);
      return { ok: true, ...res } as T;
    }

    const adminPayRejectMatch = pathOnly.match(/^\/api\/admin\/payments\/([^/]+)\/reject$/);
    if (method === 'POST' && adminPayRejectMatch) {
      const paymentId = adminPayRejectMatch[1];
      const b = body as { reason?: string };
      const res = await rejectManualPayment(paymentId, String(b.reason || ''));
      await emitNotification(
        res.familyId,
        'Payment could not be confirmed',
        `Your payment for ${res.serviceTitle} was rejected (${res.reason}). Please submit valid Mobile Money details.`,
        `/bookings/${res.bookingId}`
      );
      return { ok: true, ...res } as T;
    }

    const adminPayoutMatch = pathOnly.match(/^\/api\/admin\/bookings\/([^/]+)\/payout$/);
    if (method === 'POST' && adminPayoutMatch) {
      const bookingId = adminPayoutMatch[1];
      const b = body as { payoutTransactionId?: string };
      const res = await markBookingPaidOut(bookingId, String(b.payoutTransactionId || ''));
      await emitNotification(
        res.providerId,
        'Mobile Money payout sent',
        `Your payout of UGX ${res.providerAmount.toLocaleString('en-US')} for ${res.serviceTitle} has been sent (Tx: ${res.payoutTransactionId}).`,
        `/bookings/${res.bookingId}`
      );
      return { ok: true, ...res } as T;
    }

    if (method === 'GET' && pathOnly === '/api/admin/reports') {
      const snap = await getDocs(collection(db, 'reports'));
      return {
        reports: snap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            is_emergency: v.isEmergency || 0,
            reason: v.reason,
            reporter_name: v.reporterName || 'User',
            target_name: v.targetUserId || null,
            target_user_id: v.targetUserId || null,
            status: v.status,
            details: v.details,
            created_at: tsToIso(v.createdAt),
          };
        }),
      } as T;
    }

    if (method === 'GET' && pathOnly === '/api/admin/users') {
      const qStr = (params.get('q') || '').trim().toLowerCase();
      const snap = await getDocs(collection(db, 'users'));
      let users = snap.docs.map((d) => ({
        id: d.id,
        full_name: d.data().fullName,
        email: d.data().email,
        phone_number: d.data().phoneNumber,
        role: d.data().role,
        status: d.data().status,
      }));
      if (qStr) {
        users = users.filter((u) =>
          `${u.full_name} ${u.email} ${u.phone_number} ${u.role}`.toLowerCase().includes(qStr)
        );
      }
      return { users } as T;
    }

    if (method === 'GET' && pathOnly === '/api/admin/revenue') {
      return { commissionByMonth: [], otherFeesByMonth: [] } as T;
    }

    if (method === 'GET' && pathOnly === '/api/admin/settings') {
      return (await getPlatformConfig()) as T;
    }

    if (method === 'PATCH' && pathOnly === '/api/admin/settings') {
      const b = body as Record<string, unknown>;
      const commissionPercent = Number(b.commissionPercent ?? b.commissionRatePercent ?? 15);
      const paymentMode: PaymentMode =
        b.paymentMode === 'pesapal' || b.paymentMode === 'flutterwave' ? b.paymentMode : 'manual';
      await updatePaymentSettings({
        commissionPercent,
        paymentMode,
        platformMomoNumber: String(b.platformMomoNumber ?? ''),
        platformMomoName: String(b.platformMomoName ?? ''),
        verificationFee: b.verificationFee !== undefined ? Number(b.verificationFee) : 1000,
        verificationFeeUgx: Number(b.verificationFeeUgx ?? 30000),
        verificationFeeEnabled: Boolean(b.verificationFeeEnabled),
      });
      return { ok: true } as T;
    }

    if (method === 'GET' && pathOnly === '/api/admin/audit-log') {
      const snap = await getDocs(collection(db, 'auditLogs'));
      return {
        logs: snap.docs.map((d) => ({
          id: d.id,
          admin_name: d.data().actorEmail || 'Admin',
          action: d.data().action,
          target_type: 'record',
          target_id: d.data().targetId || '',
          details: d.data().details || '',
          created_at: tsToIso(d.data().createdAt),
        })),
      } as T;
    }

    const adminProvStatus = pathOnly.match(/^\/api\/admin\/verifications\/providers\/([^/]+)\/status$/);
    if (method === 'POST' && adminProvStatus) {
      const pid = adminProvStatus[1];
      const b = body as { decision: 'approved' | 'rejected'; reason?: string };
      const verified = b.decision === 'approved' ? 1 : 0;
      await Promise.all([
        updateDoc(doc(db, 'publicProviders', pid), {
          verificationStatus: b.decision,
          isVerified: verified,
          updatedAt: serverTimestamp(),
        }),
        updateDoc(doc(db, 'users', pid), {
          isVerified: verified,
          updatedAt: serverTimestamp(),
        }),
      ]);
      return { ok: true } as T;
    }

    const adminDocDecision = pathOnly.match(/^\/api\/admin\/verifications\/providers\/([^/]+)\/document\/([^/]+)$/);
    if (method === 'POST' && adminDocDecision) {
      const [, pid, docId] = adminDocDecision;
      const b = body as { decision: 'approved' | 'rejected'; reason?: string };
      const privRef = doc(db, 'providerPrivate', pid);
      const privSnap = await getDoc(privRef);
      const docs = privSnap.exists() && Array.isArray(privSnap.data().documents) ? [...privSnap.data().documents] : [];
      const updated = docs.map((d: Record<string, unknown>) =>
        d.id === docId ? { ...d, verification_status: b.decision, rejection_reason: b.reason || null } : d
      );
      await updateDoc(privRef, { documents: updated, updatedAt: serverTimestamp() });
      return { ok: true } as T;
    }

    const adminRefDecision = pathOnly.match(/^\/api\/admin\/verifications\/providers\/([^/]+)\/reference\/([^/]+)$/);
    if (method === 'POST' && adminRefDecision) {
      const [, pid, refId] = adminRefDecision;
      const b = body as { decision: 'approved' | 'rejected' };
      const privRef = doc(db, 'providerPrivate', pid);
      const privSnap = await getDoc(privRef);
      const refs = privSnap.exists() && Array.isArray(privSnap.data().references) ? [...privSnap.data().references] : [];
      const updated = refs.map((r: Record<string, unknown>) =>
        r.id === refId ? { ...r, verification_status: b.decision } : r
      );
      await updateDoc(privRef, { references: updated, updatedAt: serverTimestamp() });
      return { ok: true } as T;
    }

    const adminBadgeMatch = pathOnly.match(/^\/api\/admin\/verifications\/providers\/([^/]+)\/badge$/);
    if (method === 'POST' && adminBadgeMatch) {
      const pid = adminBadgeMatch[1];
      const b = body as { badgeCode: string; grant: boolean };
      const pubRef = doc(db, 'publicProviders', pid);
      const pubSnap = await getDoc(pubRef);
      const current = pubSnap.exists() && Array.isArray(pubSnap.data().badges) ? (pubSnap.data().badges as string[]) : [];
      const next = b.grant
        ? Array.from(new Set([...current, b.badgeCode]))
        : current.filter((c) => c !== b.badgeCode);
      await updateDoc(pubRef, { badges: next, updatedAt: serverTimestamp() });
      return { ok: true } as T;
    }

    const adminAgVerify = pathOnly.match(/^\/api\/admin\/verifications\/agencies\/([^/]+)\/verify$/);
    if (method === 'POST' && adminAgVerify) {
      const aid = adminAgVerify[1];
      const b = body as { decision: 'approved' | 'rejected'; reason?: string };
      const pubAgRef = doc(db, 'publicAgencies', aid);
      const pubAgSnap = await getDoc(pubAgRef);
      await Promise.all([
        updateDoc(doc(db, 'agencies', aid), {
          verificationStatus: b.decision,
          rejectionReason: b.reason || '',
          updatedAt: serverTimestamp(),
        }),
        pubAgSnap.exists()
          ? updateDoc(pubAgRef, {
              verificationStatus: b.decision,
              updatedAt: serverTimestamp(),
            })
          : Promise.resolve(),
      ]);
      return { ok: true } as T;
    }

    const adminManualPay = pathOnly.match(/^\/api\/admin\/bookings\/([^/]+)\/manual-payment$/);
    if (method === 'POST' && adminManualPay) {
      const bid = adminManualPay[1];
      const b = body as { referenceNumber: string };
      const bkRef = doc(db, 'bookings', bid);
      const [bkSnap, paySnap, paySettings] = await Promise.all([
        getDoc(bkRef),
        getDocs(query(collection(db, 'payments'), where('bookingId', '==', bid))).catch(() => null),
        getPaymentSettings(),
      ]);
      if (!bkSnap.exists()) throw new Error('Booking not found.');
      const cur = bkSnap.data();
      const total = Math.round(Number(cur.total ?? cur.totalAmount ?? 0));
      const verFee = Math.max(0, Math.round(Number(cur.verificationFee ?? 0)));
      const careSubtotal = Math.max(0, total - verFee);
      const commissionPercentUsed = Number(paySettings.commissionPercent ?? 15);
      const commissionAmount = Math.round((careSubtotal * commissionPercentUsed) / 100);
      const providerAmount = careSubtotal - commissionAmount;
      const payments = Array.isArray(cur.payments) ? [...cur.payments] : [];
      payments.push({
        id: makeId('pay'),
        payment_type: 'full',
        method: 'mobile_money_manual',
        amount_ugx: total,
        status: 'confirmed',
        transaction_reference: b.referenceNumber,
        created_at: new Date().toISOString(),
      });
      const nextStatus = cur.status === 'completed' || cur.status === 'in_progress' ? cur.status : 'confirmed';
      await Promise.all([
        updateDoc(bkRef, {
          status: nextStatus,
          paymentStatus: 'paid_held',
          commissionAmount,
          providerAmount,
          commissionPercentUsed,
          platformFee: commissionAmount,
          providerEarnings: providerAmount,
          paymentRejectionReason: null,
          contactUnlocked: true,
          payments,
          updatedAt: serverTimestamp(),
        }),
        ...(cur.trackingHash
          ? [
              updateDoc(doc(db, 'quickCareTracking', String(cur.trackingHash)), {
                status: nextStatus,
                paymentStatus: 'paid_held',
                paymentRejectionReason: null,
                updatedAt: serverTimestamp(),
              }),
            ]
          : []),
        ...(paySnap
          ? paySnap.docs.map((pd) =>
              updateDoc(pd.ref, {
                status: 'confirmed',
                rejectionReason: null,
                updatedAt: serverTimestamp(),
              })
            )
          : []),
      ]);
      return { ok: true } as T;
    }

    const adminRefund = pathOnly.match(/^\/api\/admin\/bookings\/([^/]+)\/refund$/);
    if (method === 'POST' && adminRefund) {
      const bkRef = doc(db, 'bookings', adminRefund[1]);
      const bkSnap = await getDoc(bkRef);
      const bkBatch = writeBatch(db);
      bkBatch.update(bkRef, {
        status: 'refunded',
        paymentStatus: 'refunded',
        updatedAt: serverTimestamp(),
      });
      if (bkSnap.exists() && bkSnap.data().trackingHash) {
        bkBatch.update(doc(db, 'quickCareTracking', String(bkSnap.data().trackingHash)), {
          status: 'refunded',
          paymentStatus: 'refunded',
          updatedAt: serverTimestamp(),
        });
      }
      await bkBatch.commit();
      return { ok: true } as T;
    }

    if (method === 'GET' && pathOnly === '/api/admin/quick-care') {
      const [bkSnap, verSnap, paySnap, provSnap, agSnap] = await Promise.all([
        getDocs(query(collection(db, 'bookings'), where('isQuickCare', '==', true))),
        getDocs(collection(db, 'quickCareVerifications')).catch(() => null),
        getDocs(collection(db, 'payments')).catch(() => null),
        getDocs(
          query(
            collection(db, 'publicProviders'),
            where('verificationStatus', '==', 'approved'),
            where('isVerified', '==', 1),
            where('status', '==', 'active')
          )
        ).catch(() => null),
        getDocs(
          query(
            collection(db, 'publicAgencies'),
            where('verificationStatus', '==', 'approved'),
            where('status', '==', 'active')
          )
        ).catch(() => null),
      ]);

      const verByBooking = new Map<string, Record<string, unknown>>();
      if (verSnap) {
        verSnap.docs.forEach((d) => verByBooking.set(d.id, d.data()));
      }

      const payByBooking = new Map<string, { id: string; data: Record<string, unknown> }>();
      if (paySnap) {
        paySnap.docs.forEach((d) => {
          const pd = d.data();
          const bid = String(pd.bookingId || '');
          if (bid) payByBooking.set(bid, { id: d.id, data: pd });
        });
      }

      const assignableCaregivers: {
        id: string;
        name: string;
        type: string;
        district: string;
        rateUgx: number;
      }[] = [];
      if (provSnap) {
        provSnap.docs.forEach((d) => {
          const v = d.data();
          assignableCaregivers.push({
            id: d.id,
            name: String(v.fullName || 'Provider'),
            type: String(v.providerType || 'nanny'),
            district: String(v.district || 'Kampala'),
            rateUgx: Math.round(Number(v.dailyRateUgx || v.overnightRateUgx || 0)),
          });
        });
      }
      if (agSnap) {
        agSnap.docs.forEach((d) => {
          const v = d.data();
          assignableCaregivers.push({
            id: d.id,
            name: `${String(v.name || 'Agency')} (Agency)`,
            type: 'agency',
            district: String(v.district || 'Kampala'),
            rateUgx: Math.round(Number(v.dailyRateUgx || 0)),
          });
        });
      }

      const items = bkSnap.docs
        .map((d) => {
          const b = d.data();
          const v = verByBooking.get(d.id) || {};
          const p = payByBooking.get(d.id);
          const paymentsArr = Array.isArray(b.payments)
            ? (b.payments as { transaction_reference?: string; network?: string; payer_phone?: string }[])
            : [];
          const latestPay = paymentsArr[paymentsArr.length - 1];

          return {
            id: d.id,
            reference_code: String(b.referenceCode || `MC-${d.id.slice(0, 4).toUpperCase()}`),
            family_id: String(b.familyId || ''),
            family_name: String(b.familyName || v.guestName || 'Guest Family'),
            family_phone: String(b.familyPhone || v.guestPhone || ''),
            guest_email: v.guestEmail ? String(v.guestEmail) : null,
            service_title: String(b.serviceTitle || 'Quick Care'),
            date: String(b.date || ''),
            start_time: String(b.startTime || ''),
            quantity: Number(b.quantity || 1),
            care_subtotal: Math.round(
              Number(b.careSubtotal ?? Math.max(0, Number(b.total ?? b.totalAmount ?? 0) - Number(b.verificationFee ?? 0)))
            ),
            verification_fee: Math.max(0, Math.round(Number(v.verificationFee ?? b.verificationFee ?? 0))),
            total_amount: Math.round(Number(b.total ?? b.totalAmount ?? 0)),
            notes: b.notes ? String(b.notes) : '',
            district: String(b.familyDistrict || v.district || 'Kampala'),
            area: String(b.area || v.area || ''),
            landmark: String(b.landmark || v.landmark || ''),
            gps_lat: typeof v.gpsLat === 'number' ? v.gpsLat : null,
            gps_lng: typeof v.gpsLng === 'number' ? v.gpsLng : null,
            gps_accuracy_meters: typeof v.gpsAccuracyMeters === 'number' ? v.gpsAccuracyMeters : null,
            provider_id: String(b.providerId || 'unassigned'),
            provider_name: String(b.providerName || 'Unassigned'),
            assignment_mode: String(b.assignmentMode || 'admin_assign'),
            status: String(b.status || 'requested'),
            payment_status: String(b.paymentStatus || 'awaiting_confirmation'),
            payment_id: p?.id || null,
            transaction_id: String(p?.data.transactionId || latestPay?.transaction_reference || ''),
            network: String(p?.data.network || latestPay?.network || ''),
            payer_phone: String(p?.data.payerPhone || latestPay?.payer_phone || ''),
            payment_rejection_reason: b.paymentRejectionReason ? String(b.paymentRejectionReason) : null,
            verification_status: String(v.verificationStatus || b.quickCareVerificationStatus || 'pending'),
            verification_rejection_reason: v.rejectionReason ? String(v.rejectionReason) : null,
            nin: v.nin ? String(v.nin) : '',
            nin_masked: v.ninMasked ? String(v.ninMasked) : '',
            nin_hash: v.ninHash ? String(v.ninHash) : b.ninHash ? String(b.ninHash) : '',
            nin_verification_status: String(
              v.ninVerificationStatus || b.ninVerificationStatus || (v.idPath ? 'legacy_id_doc' : 'pending_verification')
            ),
            nin_verified_name: v.ninVerifiedName ? String(v.ninVerifiedName) : null,
            nin_verified_at: v.ninVerifiedAt ? tsToIso(v.ninVerifiedAt) : null,
            photo_path: v.photoPath ? String(v.photoPath) : '',
            photo_file_name: v.photoFileName ? String(v.photoFileName) : '',
            photo_content_type: v.photoContentType ? String(v.photoContentType) : 'image/jpeg',
            id_path: v.idPath ? String(v.idPath) : '',
            id_file_name: v.idFileName ? String(v.idFileName) : '',
            id_content_type: v.idContentType ? String(v.idContentType) : 'image/jpeg',
            consent_accepted: Boolean(v.consentAccepted),
            created_at: tsToIso(b.createdAt),
          };
        })
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

      return { items, assignableCaregivers } as T;
    }

    const adminQuickVerify = pathOnly.match(/^\/api\/admin\/quick-care\/([^/]+)\/verify$/);
    if (method === 'POST' && adminQuickVerify) {
      const bookingId = adminQuickVerify[1];
      const b = body as { decision: 'approved' | 'rejected'; reason?: string };
      const decision = b.decision === 'rejected' ? 'rejected' : 'approved';
      const reason = String(b.reason || '').trim().slice(0, 500);

      const verRef = doc(db, 'quickCareVerifications', bookingId);
      const verSnap = await getDoc(verRef);
      const verData = verSnap.exists() ? verSnap.data() : {};
      const ninHash = verData.ninHash ? String(verData.ninHash) : '';

      const batch = writeBatch(db);
      if (decision === 'approved') {
        batch.update(verRef, {
          verificationStatus: 'approved',
          ninVerificationStatus: 'verified',
          ninVerifiedAt: verData.ninVerifiedAt || serverTimestamp(),
          rejectionReason: null,
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'bookings', bookingId), {
          quickCareVerificationStatus: 'approved',
          ninVerificationStatus: 'verified',
          updatedAt: serverTimestamp(),
        });
        if (ninHash) {
          batch.set(doc(db, 'verifiedNins', ninHash), {
            verified: true,
            status: 'verified',
            verifiedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        batch.update(verRef, {
          verificationStatus: 'rejected',
          ninVerificationStatus: 'failed',
          rejectionReason: reason || 'Verification details could not be confirmed',
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'bookings', bookingId), {
          quickCareVerificationStatus: 'rejected',
          ninVerificationStatus: 'failed',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return { ok: true } as T;
    }

    const adminQuickAssign = pathOnly.match(/^\/api\/admin\/quick-care\/([^/]+)\/assign$/);
    if (method === 'POST' && adminQuickAssign) {
      const bookingId = adminQuickAssign[1];
      const b = body as { providerId: string };
      const targetId = String(b.providerId || '').trim();
      if (!targetId) throw new Error('Please choose a verified caregiver or agency to assign.');

      const bkRef = doc(db, 'bookings', bookingId);
      const [bkSnap, provSnap, agSnap, paySnap] = await Promise.all([
        getDoc(bkRef),
        getDoc(doc(db, 'publicProviders', targetId)),
        getDoc(doc(db, 'publicAgencies', targetId)),
        getDocs(query(collection(db, 'payments'), where('bookingId', '==', bookingId))).catch(() => null),
      ]);
      if (!bkSnap.exists()) throw new Error('Booking not found.');
      const cur = bkSnap.data();

      let caregiverName = '';
      let caregiverDistrict = String(cur.familyDistrict || 'Kampala');
      let caregiverPhoto = '';
      if (provSnap.exists()) {
        const pd = provSnap.data();
        caregiverName = String(pd.fullName || 'Verified Caregiver');
        caregiverDistrict = String(pd.district || caregiverDistrict);
        caregiverPhoto = String(pd.photoUrl || '');
      } else if (agSnap.exists()) {
        const ad = agSnap.data();
        caregiverName = String(ad.name || 'Verified Care Agency');
        caregiverDistrict = String(ad.district || caregiverDistrict);
      } else {
        throw new Error('Selected verified caregiver or agency was not found.');
      }

      const nextStatus = cur.status === 'requested' ? 'accepted' : String(cur.status || 'accepted');
      const history = Array.isArray(cur.history) ? [...cur.history] : [];
      history.push({
        id: makeId('hist'),
        from_status: String(cur.status || 'requested'),
        to_status: nextStatus,
        changed_by_name: 'MamaCare Admin',
        note: `Assigned ${caregiverName} to Quick Care booking`,
        created_at: new Date().toISOString(),
      });

      const batch = writeBatch(db);
      batch.update(bkRef, {
        providerId: targetId,
        providerName: caregiverName,
        providerDistrict: caregiverDistrict,
        providerPhotoUrl: caregiverPhoto,
        assignmentMode: 'assigned',
        status: nextStatus,
        history,
        updatedAt: serverTimestamp(),
      });
      if (cur.trackingHash) {
        batch.update(doc(db, 'quickCareTracking', String(cur.trackingHash)), {
          providerId: targetId,
          providerName: caregiverName,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }
      if (paySnap) {
        paySnap.docs.forEach((pd) => {
          batch.update(pd.ref, {
            providerId: targetId,
            updatedAt: serverTimestamp(),
          });
        });
      }
      await batch.commit();

      await emitNotification(
        targetId,
        'New Quick Care assignment',
        `MamaCare Admin assigned you to ${String(cur.serviceTitle || 'Quick Care')} (${String(cur.referenceCode || '')}) in ${String(cur.area || caregiverDistrict)}.`,
        `/bookings/${bookingId}`
      );
      return { ok: true, providerName: caregiverName } as T;
    }

    const adminRepMatch = pathOnly.match(/^\/api\/admin\/reports\/([^/]+)$/);
    if (method === 'PATCH' && adminRepMatch) {
      const rid = adminRepMatch[1];
      const b = body as { status: string; adminNotes?: string; suspendTarget?: boolean };
      const repRef = doc(db, 'reports', rid);
      const repSnap = await getDoc(repRef);
      await updateDoc(repRef, {
        status: b.status,
        adminNotes: b.adminNotes || '',
        updatedAt: serverTimestamp(),
      });
      if (b.suspendTarget && repSnap.exists() && repSnap.data().targetUserId) {
        await updateDoc(doc(db, 'users', String(repSnap.data().targetUserId)), {
          status: 'suspended',
          updatedAt: serverTimestamp(),
        });
      }
      return { ok: true } as T;
    }

    const adminUserMatch = pathOnly.match(/^\/api\/admin\/users\/([^/]+)$/);
    if (method === 'PATCH' && adminUserMatch) {
      const targetUid = adminUserMatch[1];
      const b = body as { action: 'suspend' | 'reactivate' | 'remove' };
      const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (b.action === 'suspend') updates.status = 'suspended';
      if (b.action === 'reactivate') updates.status = 'active';
      if (b.action === 'remove') updates.status = 'removed';
      await updateDoc(doc(db, 'users', targetUid), updates);
      return { ok: true } as T;
    }

    const adminSignedDoc = pathOnly.match(/^\/api\/admin\/files\/signed-url\/([^/]+)$/);
    if (method === 'GET' && adminSignedDoc) {
      const url = URL.createObjectURL(
        new Blob([`MamaCare Verification Document Reference: ${adminSignedDoc[1]}`], { type: 'text/plain' })
      );
      return { url } as T;
    }

    console.warn(`[MamaCare] Unhandled endpoint routed to Firestore backend: ${method} ${rawPath}`);
    return {} as T;
  } catch (err) {
    const op =
      method === 'GET'
        ? OperationType.GET
        : method === 'DELETE'
          ? OperationType.DELETE
          : OperationType.WRITE;
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      console.error('Firestore Error:', JSON.stringify(buildFirestoreErrorInfo(err, op, pathOnly)), err);
    }
    throw new Error(mapFirebaseError(err));
  }
}
