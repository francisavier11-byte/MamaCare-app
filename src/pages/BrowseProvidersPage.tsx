import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Search, ShieldCheck, SlidersHorizontal, Star, X } from 'lucide-react';
import { apiGet, formatUgx } from '../lib/api';
import { useLookups } from '../context/LookupsContext';
import { BadgeList, type BadgeItem } from '../components/BadgeList';
import { ProviderAvatar } from '../components/CareIllustrations';
import { LandingPhoto } from '../components/LandingPhoto';
import { SERVICE_BROWSE_INFO } from '../data/landingContent';

interface PublicProviderItem {
  id: string;
  full_name: string;
  provider_type: string;
  bio: string | null;
  years_experience: number;
  languages: string;
  district: string;
  service_areas: string;
  photo_url: string | null;
  hourly_rate_ugx: number;
  daily_rate_ugx: number;
  overnight_rate_ugx: number;
  live_in_rate_ugx: number;
  overnight_capable: boolean;
  live_in_capable: boolean;
  emergency_capable: boolean;
  average_rating: number;
  review_count: number;
  completed_bookings_count: number;
  agency_name: string | null;
  badges: BadgeItem[];
  why_match: string;
}

export function BrowseProvidersPage() {
  const { lookups } = useLookups();
  const [searchParams, setSearchParams] = useSearchParams();
  const [providers, setProviders] = useState<PublicProviderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [q, setQ] = useState(searchParams.get('q') || '');
  const [serviceType, setServiceType] = useState(searchParams.get('serviceType') || '');
  const [district, setDistrict] = useState(searchParams.get('district') || '');
  const [date, setDate] = useState(searchParams.get('date') || '');
  const [budgetMax, setBudgetMax] = useState(searchParams.get('budgetMax') || '');
  const [language, setLanguage] = useState(searchParams.get('language') || '');
  const [babyAge, setBabyAge] = useState(searchParams.get('babyAge') || '');
  const [capability, setCapability] = useState(searchParams.get('capability') || '');
  const [badge, setBadge] = useState(searchParams.get('badge') || '');
  const [minRating, setMinRating] = useState(searchParams.get('minRating') || '');
  const [sort, setSort] = useState(searchParams.get('sort') || 'best_match');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const qs = new URLSearchParams();
        if (q) qs.set('q', q);
        if (serviceType) qs.set('serviceType', serviceType);
        if (district) qs.set('district', district);
        if (date) qs.set('date', date);
        if (budgetMax) qs.set('budgetMax', budgetMax);
        if (language) qs.set('language', language);
        if (babyAge) qs.set('babyAge', babyAge);
        if (capability) qs.set('capability', capability);
        if (badge) qs.set('badge', badge);
        if (minRating) qs.set('minRating', minRating);
        if (sort) qs.set('sort', sort);

        setSearchParams(qs, { replace: true });
        const res = await apiGet<{ providers: PublicProviderItem[] }>(`/api/providers?${qs.toString()}`);
        if (active) setProviders(res.providers);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Could not load providers.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [q, serviceType, district, date, budgetMax, language, babyAge, capability, badge, minRating, sort, setSearchParams]);

  const resetFilters = () => {
    setQ('');
    setServiceType('');
    setDistrict('');
    setDate('');
    setBudgetMax('');
    setLanguage('');
    setBabyAge('');
    setCapability('');
    setBadge('');
    setMinRating('');
    setSort('best_match');
  };

  const categoryName = (code: string) =>
    lookups?.serviceCategories.find((c) => c.code === code)?.name || code;

  const activeServiceInfo = serviceType ? SERVICE_BROWSE_INFO[serviceType] || null : null;

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 sm:py-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.5rem,4vw,2.25rem)] font-semibold text-mc-primary">
            Verified <span className="text-mc-accent">care</span> providers
          </h1>
          <p className="mt-1.5 text-[15px] sm:text-base text-mc-muted">
            Only providers who passed ID, reference, and required credential checks appear here.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFiltersOpen((o) => !o)}
          className="lg:hidden w-full sm:w-auto min-h-[48px] px-4 rounded-xl border border-mc-border bg-white font-medium text-sm inline-flex items-center justify-center gap-2 hover:bg-mc-light-blue"
        >
          <SlidersHorizontal className="w-4 h-4 text-mc-soft-blue" />
          <span>{filtersOpen ? 'Hide Filters' : 'Filters & Sort'}</span>
        </button>
      </div>

      {activeServiceInfo && (
        <section
          aria-labelledby="selected-service-heading"
          className="mt-6 rounded-2xl bg-white border border-mc-border p-5 sm:p-6 shadow-[0_6px_24px_rgba(44,62,92,0.04)] space-y-5"
        >
          <div className="flex flex-col sm:flex-row items-start gap-4 sm:gap-6">
            <div className="w-full sm:w-44 md:w-52 aspect-[4/3] rounded-xl overflow-hidden border border-mc-border bg-mc-light-blue shrink-0">
              <LandingPhoto
                src={activeServiceInfo.img}
                alt={activeServiceInfo.alt}
                priority
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div className="space-y-2 min-w-0 flex-1">
              <p className="text-[11px] font-bold tracking-[0.1em] uppercase text-mc-soft-blue">
                SERVICE OVERVIEW
              </p>
              <h2
                id="selected-service-heading"
                className="font-display text-xl sm:text-2xl font-semibold text-mc-primary leading-snug"
              >
                {activeServiceInfo.title}
              </h2>
              <p className="text-[15px] sm:text-sm text-mc-muted leading-relaxed">
                {activeServiceInfo.intro}
              </p>
              {activeServiceInfo.note && (
                <div className="rounded-xl bg-mc-light-blush border border-mc-accent px-3.5 py-2.5 text-xs text-mc-primary inline-flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-mc-soft-blue shrink-0 mt-0.5" />
                  <span>{activeServiceInfo.note}</span>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 pt-4 border-t border-mc-border">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-mc-primary">What they do</h3>
              <ul className="space-y-1.5 text-[14px] sm:text-[13px] text-mc-muted leading-relaxed">
                {activeServiceInfo.whatTheyDo.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-mc-soft-blue shrink-0 mt-1" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-mc-primary">When families choose this service</h3>
              <ul className="space-y-1.5 text-[14px] sm:text-[13px] text-mc-muted leading-relaxed">
                {activeServiceInfo.whenFamiliesChoose.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-mc-soft-blue shrink-0 mt-1" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-mc-primary">Typical requirements we check</h3>
              <ul className="space-y-1.5 text-[14px] sm:text-[13px] text-mc-muted leading-relaxed">
                {activeServiceInfo.typicalRequirements.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <ShieldCheck className="w-3.5 h-3.5 text-mc-soft-blue shrink-0 mt-1" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Filters Sidebar */}
        <aside
          className={`lg:col-span-4 bg-white rounded-2xl border border-mc-border p-5 space-y-4 ${
            filtersOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-mc-primary">Search &amp; Filters</h2>
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[44px] px-2 inline-flex items-center text-xs font-semibold text-mc-soft-blue hover:text-mc-primary hover:underline"
            >
              Reset all
            </button>
          </div>

          <div>
            <label htmlFor="f-q" className="block text-sm font-medium text-mc-primary mb-1">
              Keyword or area
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-mc-soft-blue absolute left-3 top-3.5" />
              <input
                id="f-q"
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="e.g. Ntinda, Entebbe, Luganda"
                className="w-full min-h-[44px] rounded-xl border border-mc-border pl-9 pr-3 text-base sm:text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
            <div>
              <label htmlFor="f-service" className="block text-sm font-medium text-mc-primary mb-1">
                Service type
              </label>
              <select
                id="f-service"
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-sm bg-white"
              >
                <option value="">All services</option>
                {lookups?.serviceCategories.map((c) => (
                  <option key={c.code} value={c.code}>{c.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="f-district" className="block text-sm font-medium text-mc-primary mb-1">
                District
              </label>
              <select
                id="f-district"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-sm bg-white"
              >
                <option value="">All districts</option>
                {lookups?.districts.map((d) => (
                  <option key={d.code} value={d.code}>{d.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="f-date" className="block text-sm font-medium text-mc-primary mb-1">
                Available date
              </label>
              <input
                id="f-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-sm bg-white"
              />
            </div>

            <div>
              <label htmlFor="f-budget" className="block text-sm font-medium text-mc-primary mb-1">
                Max daily budget (UGX)
              </label>
              <input
                id="f-budget"
                type="number"
                min={0}
                step={5000}
                value={budgetMax}
                onChange={(e) => setBudgetMax(e.target.value)}
                placeholder="e.g. 80000"
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="f-lang" className="block text-sm font-medium text-mc-primary mb-1">
                Preferred language
              </label>
              <select
                id="f-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-sm bg-white"
              >
                <option value="">Any language</option>
                <option value="English">English</option>
                <option value="Luganda">Luganda</option>
                <option value="Runyankole">Runyankole</option>
                <option value="Swahili">Swahili</option>
                <option value="Acholi">Acholi</option>
              </select>
            </div>

            <div>
              <label htmlFor="f-age" className="block text-sm font-medium text-mc-primary mb-1">
                Child age experience
              </label>
              <select
                id="f-age"
                value={babyAge}
                onChange={(e) => setBabyAge(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-sm bg-white"
              >
                <option value="">Any child age</option>
                <option value="newborn">Newborn (0-3 months)</option>
                <option value="infant">Infant (3-12 months)</option>
                <option value="toddler">Toddler (1-3 years)</option>
                <option value="older">Older child (3+ years)</option>
              </select>
            </div>

            <div>
              <label htmlFor="f-cap" className="block text-sm font-medium text-mc-primary mb-1">
                Schedule capability
              </label>
              <select
                id="f-cap"
                value={capability}
                onChange={(e) => setCapability(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-sm bg-white"
              >
                <option value="">Any schedule</option>
                <option value="overnight">Overnight care</option>
                <option value="live_in">Live-in care</option>
                <option value="emergency">Emergency cover</option>
              </select>
            </div>

            <div>
              <label htmlFor="f-badge" className="block text-sm font-medium text-mc-primary mb-1">
                Verification badge
              </label>
              <select
                id="f-badge"
                value={badge}
                onChange={(e) => setBadge(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-sm bg-white"
              >
                <option value="">Any badge</option>
                {lookups?.badgeTypes.map((b) => (
                  <option key={b.code} value={b.code}>{b.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="f-rating" className="block text-sm font-medium text-mc-primary mb-1">
                Minimum rating
              </label>
              <select
                id="f-rating"
                value={minRating}
                onChange={(e) => setMinRating(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-sm bg-white"
              >
                <option value="">Any rating</option>
                <option value="4.5">4.5+ stars</option>
                <option value="4">4.0+ stars</option>
                <option value="3">3.0+ stars</option>
              </select>
            </div>

            <div>
              <label htmlFor="f-sort" className="block text-sm font-medium text-mc-primary mb-1">
                Sort by
              </label>
              <select
                id="f-sort"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-mc-border px-3 text-sm bg-white"
              >
                <option value="best_match">Best match</option>
                <option value="rating">Highest rating</option>
                <option value="price_asc">Lowest daily rate</option>
                <option value="price_desc">Highest daily rate</option>
                <option value="experience">Most experienced</option>
              </select>
            </div>
          </div>
        </aside>

        {/* Results */}
        <div className="lg:col-span-8 min-w-0">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-44 rounded-2xl bg-white border border-mc-border animate-pulse p-6" />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl bg-mc-light-blush border border-mc-accent p-6 text-[15px] sm:text-sm text-mc-primary">
              {error}
            </div>
          ) : providers.length === 0 ? (
            <div className="rounded-2xl bg-white border border-mc-border p-6 sm:p-8 text-center">
              <h2 className="font-display text-xl font-semibold text-mc-primary">
                {district
                  ? `No providers in ${district} yet.`
                  : 'No verified providers match your filters yet.'}
              </h2>
              <p className="mt-2 text-[15px] sm:text-sm text-mc-muted max-w-md mx-auto">
                Check back soon or widen your search across Kampala, Wakiso, and Mukono.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-5 w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <X className="w-4 h-4" />
                <span>Widen search filters</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {providers.map((p) => (
                <article
                  key={p.id}
                  className="rounded-2xl bg-white border border-mc-border p-5 flex flex-col justify-between space-y-4 min-w-0"
                >
                  <div className="space-y-3">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <ProviderAvatar photoUrl={p.photo_url} name={p.full_name} size="md" />
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/providers/${p.id}`}
                          className="font-display text-xl font-semibold text-mc-primary hover:text-mc-soft-blue break-words block"
                        >
                          {p.full_name}
                        </Link>
                        <p className="text-sm text-mc-muted mt-0.5 break-words">
                          {categoryName(p.provider_type)} · {p.district} · {p.years_experience} yrs exp
                          {p.agency_name ? ` · ${p.agency_name}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <p className="font-mono text-base font-semibold text-mc-primary tabular-nums">
                        {p.daily_rate_ugx > 0
                          ? `${formatUgx(p.daily_rate_ugx)}/day`
                          : p.hourly_rate_ugx > 0
                            ? `${formatUgx(p.hourly_rate_ugx)}/hr`
                            : 'Rate on profile'}
                      </p>
                      <p className="text-xs text-mc-muted inline-flex items-center gap-1 tabular-nums">
                        <Star className="w-3.5 h-3.5 text-mc-gold fill-mc-gold" />
                        <span>
                          {p.review_count > 0
                            ? `${p.average_rating.toFixed(1)} (${p.review_count} reviews)`
                            : 'New verified provider'}
                        </span>
                      </p>
                    </div>

                    <p className="text-xs font-medium text-mc-soft-blue break-words">
                      Why this match: {p.why_match}
                    </p>

                    {p.bio && (
                      <p className="text-[15px] sm:text-sm text-mc-muted leading-relaxed line-clamp-2 break-words">{p.bio}</p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-mc-border space-y-3">
                    <BadgeList badges={p.badges} />
                    <Link
                      to={`/providers/${p.id}`}
                      className="w-full min-h-[44px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold inline-flex items-center justify-center transition-colors"
                    >
                      View Profile &amp; Book
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
