import { useState } from 'react';
import { Award, Building2, CheckCheck, HeartHandshake, ShieldCheck, Stethoscope } from 'lucide-react';

export interface BadgeItem {
  code: string;
  name: string;
  description: string;
}

function BadgeIcon({ code }: { code: string }) {
  switch (code) {
    case 'id_verified':
      return <ShieldCheck className="w-4 h-4 text-mc-soft-blue shrink-0" />;
    case 'references_checked':
      return <CheckCheck className="w-4 h-4 text-mc-soft-blue shrink-0" />;
    case 'cpr_trained':
      return <HeartHandshake className="w-4 h-4 text-mc-accent shrink-0" />;
    case 'licensed_professional':
      return <Stethoscope className="w-4 h-4 text-mc-soft-blue shrink-0" />;
    case 'agency_verified':
      return <Building2 className="w-4 h-4 text-mc-primary shrink-0" />;
    case 'top_rated':
      return <Award className="w-4 h-4 text-mc-gold shrink-0" />;
    default:
      return <ShieldCheck className="w-4 h-4 text-mc-soft-blue shrink-0" />;
  }
}

export function BadgeList({ badges }: { badges: BadgeItem[] }) {
  const [activeCode, setActiveCode] = useState<string | null>(null);

  if (!badges || badges.length === 0) return null;

  const activeBadge = badges.find((b) => b.code === activeCode);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-x-4 gap-y-1 items-center">
        {badges.map((badge) => (
          <button
            key={badge.code}
            type="button"
            title={badge.description}
            onClick={() => setActiveCode((prev) => (prev === badge.code ? null : badge.code))}
            className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-medium text-mc-primary hover:text-mc-soft-blue transition-colors py-1.5 underline decoration-dotted decoration-mc-border underline-offset-4 text-left"
          >
            <BadgeIcon code={badge.code} />
            <span>{badge.name}</span>
          </button>
        ))}
      </div>
      {activeBadge && (
        <p className="text-xs text-mc-muted bg-mc-bg border border-mc-border rounded-lg px-3 py-2">
          <span className="font-semibold text-mc-primary">{activeBadge.name}:</span> {activeBadge.description}
        </p>
      )}
    </div>
  );
}
