import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { apiGet, apiPut } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useLookups } from '../context/LookupsContext';
import { useToast } from '../context/ToastContext';

interface FamilyProfile {
  district: string;
  service_area: string;
  private_address: string;
  number_of_children: number;
  youngest_child_age_months: number;
  care_needs: string;
  preferred_language: string;
  budget_min_ugx: number;
  budget_max_ugx: number;
  preferred_schedule: string;
  special_requirements: string;
}

export function FamilyPortalPage() {
  const { user } = useAuth();
  const { lookups } = useLookups();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [district, setDistrict] = useState('Kampala');
  const [serviceArea, setServiceArea] = useState('');
  const [privateAddress, setPrivateAddress] = useState('');
  const [numberOfChildren, setNumberOfChildren] = useState(1);
  const [youngestChildAgeMonths, setYoungestChildAgeMonths] = useState(0);
  const [careNeeds, setCareNeeds] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('English');
  const [budgetMinUgx, setBudgetMinUgx] = useState(30000);
  const [budgetMaxUgx, setBudgetMaxUgx] = useState(100000);
  const [preferredSchedule, setPreferredSchedule] = useState('');
  const [specialRequirements, setSpecialRequirements] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await apiGet<{ profile: FamilyProfile | null }>('/api/family/profile');
        if (active && res.profile) {
          const p = res.profile;
          setDistrict(p.district || 'Kampala');
          setServiceArea(p.service_area || '');
          setPrivateAddress(p.private_address || '');
          setNumberOfChildren(p.number_of_children || 1);
          setYoungestChildAgeMonths(p.youngest_child_age_months || 0);
          setCareNeeds(p.care_needs || '');
          setPreferredLanguage(p.preferred_language || 'English');
          setBudgetMinUgx(p.budget_min_ugx || 0);
          setBudgetMaxUgx(p.budget_max_ugx || 0);
          setPreferredSchedule(p.preferred_schedule || '');
          setSpecialRequirements(p.special_requirements || '');
        }
      } catch {
        // ignore
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPut('/api/family/profile', {
        district,
        serviceArea,
        privateAddress,
        numberOfChildren,
        youngestChildAgeMonths,
        careNeeds,
        preferredLanguage,
        budgetMinUgx,
        budgetMaxUgx,
        preferredSchedule,
        specialRequirements,
      });
      showToast('Family care profile saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const quickSearchParams = new URLSearchParams();
  if (district) quickSearchParams.set('district', district);
  if (preferredLanguage) quickSearchParams.set('language', preferredLanguage);
  if (budgetMaxUgx > 0) quickSearchParams.set('budgetMax', String(budgetMaxUgx));

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-[clamp(1.5rem,4vw,1.875rem)] font-semibold text-mc-primary break-words">
            Welcome, {user?.full_name}
          </h1>
          <p className="mt-1 text-[15px] sm:text-sm text-mc-muted">
            Complete your family care preferences to get better provider matches.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3">
          <Link
            to={`/browse?${quickSearchParams.toString()}`}
            className="w-full sm:w-auto min-h-[48px] px-5 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Search className="w-4 h-4" />
            <span>Find Matched Caregivers</span>
          </Link>
          <Link
            to="/bookings"
            className="w-full sm:w-auto min-h-[48px] px-5 rounded-xl border border-mc-border bg-white text-mc-primary hover:bg-mc-light-blue text-sm font-medium inline-flex items-center justify-center transition-colors"
          >
            My Bookings
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-white border border-mc-border animate-pulse" />
      ) : (
        <form onSubmit={handleSave} className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="font-display text-xl font-semibold text-mc-primary">
              Family <span className="text-mc-accent">Care</span> Profile
            </h2>
            <p className="text-xs text-mc-muted mt-1">
              Your private home address is never shown publicly and stays hidden from providers until a booking is confirmed.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="fam-district" className="block text-sm font-medium text-mc-primary mb-1">
                District
              </label>
              <select
                id="fam-district"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base bg-white text-mc-primary"
              >
                {lookups?.districts.map((d) => (
                  <option key={d.code} value={d.code}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="fam-area" className="block text-sm font-medium text-mc-primary mb-1">
                Neighbourhood / area
              </label>
              <input
                id="fam-area"
                type="text"
                value={serviceArea}
                onChange={(e) => setServiceArea(e.target.value)}
                placeholder="e.g. Ntinda, Kira, Seeta"
                className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base text-mc-primary"
              />
            </div>
          </div>

          <div>
            <label htmlFor="fam-addr" className="block text-sm font-medium text-mc-primary mb-1">
              Private home address (hidden until confirmed)
            </label>
            <input
              id="fam-addr"
              type="text"
              required
              value={privateAddress}
              onChange={(e) => setPrivateAddress(e.target.value)}
              placeholder="Road, plot/apartment, nearest landmark"
              className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base text-mc-primary"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="fam-kids" className="block text-sm font-medium text-mc-primary mb-1">
                Number of children
              </label>
              <input
                id="fam-kids"
                type="number"
                min={1}
                max={15}
                value={numberOfChildren}
                onChange={(e) => setNumberOfChildren(Number(e.target.value))}
                className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base text-mc-primary"
              />
            </div>
            <div>
              <label htmlFor="fam-age" className="block text-sm font-medium text-mc-primary mb-1">
                Youngest child age (months)
              </label>
              <input
                id="fam-age"
                type="number"
                min={0}
                max={216}
                value={youngestChildAgeMonths}
                onChange={(e) => setYoungestChildAgeMonths(Number(e.target.value))}
                className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base text-mc-primary"
              />
            </div>
            <div>
              <label htmlFor="fam-lang" className="block text-sm font-medium text-mc-primary mb-1">
                Preferred language
              </label>
              <select
                id="fam-lang"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base bg-white text-mc-primary"
              >
                <option value="English">English</option>
                <option value="Luganda">Luganda</option>
                <option value="Runyankole">Runyankole</option>
                <option value="Swahili">Swahili</option>
                <option value="Acholi">Acholi</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="fam-bmin" className="block text-sm font-medium text-mc-primary mb-1">
                Min daily budget (UGX)
              </label>
              <input
                id="fam-bmin"
                type="number"
                min={0}
                step={5000}
                value={budgetMinUgx}
                onChange={(e) => setBudgetMinUgx(Number(e.target.value))}
                className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base text-mc-primary"
              />
            </div>
            <div>
              <label htmlFor="fam-bmax" className="block text-sm font-medium text-mc-primary mb-1">
                Max daily budget (UGX)
              </label>
              <input
                id="fam-bmax"
                type="number"
                min={0}
                step={5000}
                value={budgetMaxUgx}
                onChange={(e) => setBudgetMaxUgx(Number(e.target.value))}
                className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base text-mc-primary"
              />
            </div>
          </div>

          <div>
            <label htmlFor="fam-sched" className="block text-sm font-medium text-mc-primary mb-1">
              Preferred schedule
            </label>
            <input
              id="fam-sched"
              type="text"
              value={preferredSchedule}
              onChange={(e) => setPreferredSchedule(e.target.value)}
              placeholder="e.g. Mon–Fri 7:30am–5:30pm, or overnight support"
              className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base text-mc-primary"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="fam-needs" className="block text-sm font-medium text-mc-primary mb-1">
                Care needs
              </label>
              <textarea
                id="fam-needs"
                rows={3}
                value={careNeeds}
                onChange={(e) => setCareNeeds(e.target.value)}
                placeholder="Newborn soothing, toddler routines, postpartum recovery support..."
                className="w-full rounded-xl border border-mc-border p-3 text-base sm:text-sm text-mc-primary"
              />
            </div>
            <div>
              <label htmlFor="fam-special" className="block text-sm font-medium text-mc-primary mb-1">
                Special requirements
              </label>
              <textarea
                id="fam-special"
                rows={3}
                value={specialRequirements}
                onChange={(e) => setSpecialRequirements(e.target.value)}
                placeholder="Allergies, pets at home, CPR preference..."
                className="w-full rounded-xl border border-mc-border p-3 text-base sm:text-sm text-mc-primary"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-mc-primary hover:bg-mc-soft-blue disabled:opacity-60 text-white font-semibold text-base transition-colors"
          >
            {saving ? 'Saving...' : 'Save Family Profile'}
          </button>
        </form>
      )}
    </div>
  );
}
