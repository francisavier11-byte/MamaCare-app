import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut as firebaseSignOut } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { auth, buildFirestoreErrorInfo, db, isAdminEmail, OperationType, testConnection } from '../lib/firebase';
import { mapUserDocToCurrentUser } from '../lib/firebaseBackend';

export type UserRole = 'family' | 'provider' | 'agency' | 'admin';

export interface CurrentUser {
  id: string;
  full_name: string;
  email: string | null;
  phone_number: string | null;
  role: UserRole;
  is_verified: number;
  status: 'active' | 'suspended' | 'removed';
  created_at: string;
}

interface AuthContextValue {
  user: CurrentUser | null;
  unreadNotifications: number;
  profileMeta: Record<string, unknown> | null;
  loading: boolean;
  refreshAuth: () => Promise<void>;
  signOut: () => Promise<void>;
  setUserDirectly: (user: CurrentUser | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [profileMeta, setProfileMeta] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);

  const loadUserFromFirestore = useCallback(async (uid: string) => {
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      const fbUser = auth.currentUser;
      const isAutoAdmin = isAdminEmail(fbUser?.email);

      if (!snap.exists()) {
        if (isAutoAdmin && fbUser) {
          const cleanEmail = (fbUser.email || '').trim().toLowerCase();
          const adminName = fbUser.displayName?.trim() || 'MamaCare Admin';
          const adminDoc = {
            uid,
            fullName: adminName,
            email: cleanEmail,
            phone: '+256700000000',
            phoneNumber: '+256700000000',
            role: 'admin' as const,
            consentsAccepted: true,
            acceptedTerms: true,
            acceptedSafetyRules: true,
            acceptedIdentityConsent: true,
            isVerified: 1,
            status: 'active' as const,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(doc(db, 'users', uid), adminDoc);
          setUser({
            id: uid,
            full_name: adminName,
            email: cleanEmail,
            phone_number: '+256700000000',
            role: 'admin',
            is_verified: 1,
            status: 'active',
            created_at: new Date().toISOString(),
          });
          setUnreadNotifications(0);
          setProfileMeta(null);
          return;
        }
        setUser(null);
        setUnreadNotifications(0);
        setProfileMeta(null);
        return;
      }

      const data = snap.data();
      if (data.status === 'removed' || data.status === 'suspended') {
        await firebaseSignOut(auth).catch(() => undefined);
        setUser(null);
        setUnreadNotifications(0);
        setProfileMeta(null);
        return;
      }

      if (isAutoAdmin && data.role !== 'admin') {
        await updateDoc(doc(db, 'users', uid), {
          role: 'admin',
          isVerified: 1,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
        data.role = 'admin';
        data.isVerified = 1;
      } else if (!isAutoAdmin && data.role === 'admin') {
        data.role = 'family';
      }

      setUser(mapUserDocToCurrentUser(uid, data));

      const notifSnap = await getDocs(
        query(collection(db, 'notifications'), where('userId', '==', uid))
      ).catch(() => null);
      const unreadCount = notifSnap
        ? notifSnap.docs.filter((d) => Number(d.data().isRead ?? 0) === 0).length
        : 0;
      setUnreadNotifications(unreadCount);
      setProfileMeta(null);
    } catch (err) {
      console.error('Firestore Error:', JSON.stringify(buildFirestoreErrorInfo(err, OperationType.GET, `users/${uid}`)), err);
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) {
      setUser(null);
      setUnreadNotifications(0);
      setProfileMeta(null);
      setLoading(false);
      return;
    }
    await loadUserFromFirestore(current.uid);
    setLoading(false);
  }, [loadUserFromFirestore]);

  useEffect(() => {
    void testConnection();
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setUnreadNotifications(0);
        setProfileMeta(null);
        setLoading(false);
        return;
      }
      void loadUserFromFirestore(fbUser.uid).finally(() => setLoading(false));
    });
    return () => unsubscribe();
  }, [loadUserFromFirestore]);

  const signOut = useCallback(async () => {
    try {
      await firebaseSignOut(auth);
    } finally {
      setUser(null);
      setUnreadNotifications(0);
      setProfileMeta(null);
    }
  }, []);

  const setUserDirectly = useCallback((u: CurrentUser | null) => {
    setUser(u);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        unreadNotifications,
        profileMeta,
        loading,
        refreshAuth,
        signOut,
        setUserDirectly,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
