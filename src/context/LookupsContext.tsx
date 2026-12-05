import React, { createContext, useContext, useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  BADGE_TYPES,
  db,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_PLATFORM_SETTINGS,
  SERVICE_CATEGORIES,
  UGANDA_DISTRICTS,
  type PaymentSettings,
} from '../lib/firebase';
import { getPaymentSettings } from '../lib/payments';

export interface DistrictItem {
  code: string;
  name: string;
  areas: string[];
}

export interface ServiceCategoryItem {
  code: string;
  name: string;
  description: string;
  scope_of_practice: string;
  requires_cpr: boolean;
  requires_license: boolean;
  sort_order: number;
}

export interface BadgeTypeItem {
  code: string;
  name: string;
  description: string;
}

export interface LookupsData {
  districts: DistrictItem[];
  serviceCategories: ServiceCategoryItem[];
  badgeTypes: BadgeTypeItem[];
  platform: {
    commissionRatePercent: number;
    verificationFeeUgx: number;
    verificationFeeEnabled: boolean;
    whatsappSupportNumber: string;
  };
  paymentSettings: PaymentSettings;
}

const BASE_LOOKUPS: LookupsData = {
  districts: UGANDA_DISTRICTS,
  serviceCategories: SERVICE_CATEGORIES,
  badgeTypes: BADGE_TYPES,
  platform: DEFAULT_PLATFORM_SETTINGS,
  paymentSettings: DEFAULT_PAYMENT_SETTINGS,
};

const LookupsContext = createContext<{
  lookups: LookupsData | null;
  loading: boolean;
  refreshLookups: () => Promise<void>;
}>({
  lookups: BASE_LOOKUPS,
  loading: false,
  refreshLookups: async () => {},
});

export function LookupsProvider({ children }: { children: React.ReactNode }) {
  const [lookups, setLookups] = useState<LookupsData | null>(BASE_LOOKUPS);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [snap, paymentSettings] = await Promise.all([
        getDoc(doc(db, 'platformSettings', 'default')).catch(() => null),
        getPaymentSettings(),
      ]);
      const d = snap && snap.exists() ? snap.data() : {};
      setLookups({
        districts: UGANDA_DISTRICTS,
        serviceCategories: SERVICE_CATEGORIES,
        badgeTypes: BADGE_TYPES,
        platform: {
          commissionRatePercent: Number(
            paymentSettings.commissionPercent ?? d.commissionRatePercent ?? DEFAULT_PLATFORM_SETTINGS.commissionRatePercent
          ),
          verificationFeeUgx: Number(d.verificationFeeUgx ?? DEFAULT_PLATFORM_SETTINGS.verificationFeeUgx),
          verificationFeeEnabled: Boolean(d.verificationFeeEnabled ?? DEFAULT_PLATFORM_SETTINGS.verificationFeeEnabled),
          whatsappSupportNumber: String(d.whatsappSupportNumber || DEFAULT_PLATFORM_SETTINGS.whatsappSupportNumber),
        },
        paymentSettings,
      });
    } catch {
      setLookups(BASE_LOOKUPS);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <LookupsContext.Provider value={{ lookups, loading, refreshLookups: load }}>
      {children}
    </LookupsContext.Provider>
  );
}

export function useLookups() {
  return useContext(LookupsContext);
}
