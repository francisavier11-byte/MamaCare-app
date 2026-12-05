export interface MatchQuery {
  serviceType?: string;
  district?: string;
  area?: string;
  date?: string;
  budgetMax?: number;
  language?: string;
  babyAge?: string;
  bookingCapability?: 'overnight' | 'live_in' | 'emergency';
  badge?: string;
  minRating?: number;
}

export interface MatchableProvider {
  user_id: string;
  provider_type: string;
  district: string;
  service_areas: string;
  languages: string;
  baby_ages_served: string;
  years_experience: number;
  hourly_rate_ugx: number;
  daily_rate_ugx: number;
  overnight_rate_ugx: number;
  live_in_rate_ugx: number;
  overnight_capable: number;
  live_in_capable: number;
  emergency_capable: number;
  average_rating: number;
  badges: string[];
  badgeNames: string[];
  hasAvailabilityOnDate: boolean;
  serviceCategories: string[];
}

export function scoreProviderMatch(
  provider: MatchableProvider,
  query: MatchQuery
): { score: number; reasons: string[]; whyLine: string } {
  let score = 0;
  const reasons: string[] = [];

  // 1. Service type match
  if (query.serviceType) {
    if (
      provider.provider_type === query.serviceType ||
      provider.serviceCategories.includes(query.serviceType)
    ) {
      score += 25;
    }
  }

  // 2. District / service area match
  if (query.district) {
    const areas = provider.service_areas.toLowerCase();
    if (provider.district.toLowerCase() === query.district.toLowerCase()) {
      score += 20;
      reasons.push(`Works in ${provider.district}`);
    } else if (areas.includes(query.district.toLowerCase())) {
      score += 14;
      reasons.push(`Covers ${query.district}`);
    }
  } else {
    reasons.push(`Based in ${provider.district}`);
  }

  if (query.area && provider.service_areas.toLowerCase().includes(query.area.toLowerCase())) {
    score += 6;
  }

  // 3. Availability for requested time
  if (query.date && provider.hasAvailabilityOnDate) {
    score += 15;
    reasons.push('Available on your date');
  }

  // 4. Rate within budget
  const refRate =
    query.bookingCapability === 'overnight'
      ? provider.overnight_rate_ugx || provider.daily_rate_ugx
      : query.bookingCapability === 'live_in'
        ? provider.live_in_rate_ugx || provider.daily_rate_ugx
        : provider.daily_rate_ugx || provider.hourly_rate_ugx;

  if (query.budgetMax && query.budgetMax > 0 && refRate > 0) {
    if (refRate <= query.budgetMax) {
      score += 12;
      reasons.push('Within your budget');
    } else if (refRate <= query.budgetMax * 1.15) {
      score += 4;
    }
  }

  // 5. Experience with baby's age
  if (query.babyAge && provider.baby_ages_served.toLowerCase().includes(query.babyAge.toLowerCase())) {
    score += 10;
    reasons.push(`Experienced with ${query.babyAge}s`);
  }

  // 6. Shared language
  if (query.language) {
    const langs = provider.languages.toLowerCase();
    if (langs.includes(query.language.toLowerCase())) {
      score += 8;
      reasons.push(`Speaks ${query.language}`);
    }
  } else if (provider.languages) {
    const firstLang = provider.languages.split(',')[0]?.trim();
    if (firstLang) reasons.push(`Speaks ${firstLang}`);
  }

  // 7. Overnight / live-in / emergency capability
  if (query.bookingCapability === 'overnight' && provider.overnight_capable) {
    score += 8;
    reasons.push('Overnight care');
  } else if (query.bookingCapability === 'live_in' && provider.live_in_capable) {
    score += 8;
    reasons.push('Live-in ready');
  } else if (query.bookingCapability === 'emergency' && provider.emergency_capable) {
    score += 8;
    reasons.push('Emergency cover');
  }

  // 8. Verification badges
  if (provider.badges.length > 0) {
    score += Math.min(provider.badges.length * 2, 10);
    if (provider.badges.includes('cpr_trained')) {
      reasons.push('CPR Trained');
    } else if (provider.badges.includes('licensed_professional')) {
      reasons.push('Licensed Nurse/Midwife');
    } else if (provider.badges.includes('id_verified')) {
      reasons.push('ID Verified');
    }
  }

  // 9. Rating & experience tie-breakers
  score += Math.min(provider.average_rating * 2, 10);
  score += Math.min(provider.years_experience * 0.5, 5);

  const uniqueReasons = Array.from(new Set(reasons)).slice(0, 3);
  return {
    score: Math.round(score * 10) / 10,
    reasons: uniqueReasons,
    whyLine: uniqueReasons.join(' · ') || `${provider.years_experience} yrs experience`,
  };
}
