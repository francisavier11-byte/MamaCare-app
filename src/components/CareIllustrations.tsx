import { UserCheck } from 'lucide-react';
import { resolveApiUrl } from '../lib/api';

export function ProviderAvatar({
  photoUrl,
  name,
  size = 'md',
}: {
  photoUrl?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const sizeCls =
    size === 'lg'
      ? 'w-24 h-24 text-2xl rounded-2xl'
      : size === 'sm'
        ? 'w-11 h-11 text-sm rounded-xl'
        : 'w-16 h-16 text-lg rounded-2xl';

  if (photoUrl) {
    return (
      <img
        src={resolveApiUrl(photoUrl)}
        alt={`${name} profile photo`}
        loading="lazy"
        referrerPolicy="no-referrer"
        className={`${sizeCls} object-cover border border-mc-border bg-mc-light-blue shrink-0`}
      />
    );
  }

  return (
    <div
      aria-label={`${name} avatar`}
      className={`${sizeCls} bg-mc-light-blue border border-mc-border text-mc-primary font-display font-semibold flex items-center justify-center shrink-0`}
    >
      {initials || <UserCheck className="w-6 h-6" />}
    </div>
  );
}

export function HeroEditorialIllustration() {
  return (
    <div className="rounded-3xl bg-mc-light-blue border border-mc-border p-6 sm:p-8 flex flex-col justify-between h-full">
      <div className="space-y-4">
        <p className="text-xs font-semibold tracking-wide text-mc-soft-blue">
          Kampala · Wakiso · Mukono
        </p>
        <h2 className="font-display text-2xl sm:text-3xl font-semibold text-mc-primary leading-snug">
          Every caregiver checked before she appears in search
        </h2>
        <p className="text-sm sm:text-base text-mc-muted leading-relaxed">
          Unverified accounts stay hidden. Families review verified IDs, reference checks, CPR training, and nursing licenses before booking.
        </p>
      </div>

      <div className="mt-6 pt-6 border-t border-mc-border grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <p className="font-display text-lg font-semibold text-mc-primary">Manual ID + Selfie</p>
          <p className="text-xs text-mc-muted mt-1 leading-relaxed">
            Government ID and live photo stored privately and matched by MamaCare admins.
          </p>
        </div>
        <div>
          <p className="font-display text-lg font-semibold text-mc-accent">Protected Contact</p>
          <p className="text-xs text-mc-muted mt-1 leading-relaxed">
            Your home address and phone number stay hidden until a booking is confirmed.
          </p>
        </div>
      </div>
    </div>
  );
}
