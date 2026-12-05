import { useLookups } from '../context/LookupsContext';

export function SafetyPolicyPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-8 sm:py-10 space-y-6">
      <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-8 space-y-6 break-words">
        <h1 className="font-display text-[clamp(1.5rem,4vw,1.875rem)] font-semibold text-mc-primary">
          Safety, Scope of Practice &amp; Child Protection Policy
        </h1>
        <p className="text-[15px] sm:text-base text-mc-muted leading-relaxed">
          Trust and child safety are the foundation of MamaCare Uganda. Every family, independent caregiver, and partner agency must follow these standards.
        </p>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-mc-primary">1. Scope of practice</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-base text-mc-muted">
            <li><strong>Nannies:</strong> Childcare, routines, play, meals, school support, and non-medical household tasks.</li>
            <li><strong>Newborn Care Specialists:</strong> Non-medical infant care, feeding routines, soothing, safe sleep practices, bathing, diapering, and parent education.</li>
            <li><strong>Pre &amp; Postpartum Doulas:</strong> Emotional, practical, educational, and non-clinical recovery support for mothers.</li>
            <li><strong>Licensed Nurses &amp; Midwives:</strong> Work strictly within their legal professional scope with a verified practicing license.</li>
            <li><strong>Strict Medical Rule:</strong> No provider may offer diagnosis, prescriptions, or medical treatment unless they are a verified licensed nurse or midwife.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-mc-primary">2. Child protection rules</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-base text-mc-muted">
            <li>Zero physical punishment, shouting, humiliation, or neglect.</li>
            <li>No smoking, alcohol, or non-prescribed drugs while caring for children or mothers.</li>
            <li>Never share child photos or private family information without explicit consent.</li>
            <li>Never leave an infant or young child unattended.</li>
            <li>Report any abuse or safety concern immediately inside the app or to emergency authorities.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-mc-primary">3. Family responsibilities</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-base text-mc-muted">
            <li>Provide accurate household, child-age, and care-requirement information.</li>
            <li>Never ask providers to perform illegal, unsafe, or unqualified medical tasks.</li>
            <li>Respect agreed working hours, rest periods, and agreed UGX pay.</li>
            <li>Report incidents promptly through the MamaCare platform.</li>
          </ul>
        </section>

        <section className="rounded-xl bg-mc-light-blush border border-mc-accent p-5 space-y-2">
          <h2 className="font-display text-xl font-semibold text-mc-primary">4. Emergency procedure</h2>
          <ol className="list-decimal pl-5 space-y-1 text-sm sm:text-base text-mc-primary">
            <li>Ensure immediate physical safety for the child and mother.</li>
            <li>Call Uganda emergency services (<strong>999</strong> or <strong>112</strong>) or medical help immediately.</li>
            <li>Press the in-app Emergency button on the active booking to alert MamaCare admins.</li>
            <li>Submit a written incident report within 24 hours.</li>
            <li>MamaCare may suspend accounts immediately pending investigation.</li>
          </ol>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-mc-primary">5. Prohibited conduct</h2>
          <p className="text-sm sm:text-base text-mc-muted leading-relaxed">
            Fake profiles, cash payments outside the platform, harassment or discrimination, child abuse or neglect, medical malpractice, sharing client data, and threats or violence are strictly prohibited. Serious safety reports trigger immediate account suspension.
          </p>
        </section>
      </div>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-8 sm:py-10">
      <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-8 space-y-5 break-words">
        <h1 className="font-display text-[clamp(1.5rem,4vw,1.875rem)] font-semibold text-mc-primary">Terms of Service</h1>
        <p className="text-[15px] sm:text-base text-mc-muted leading-relaxed">
          <strong>Platform Role:</strong> MamaCare Uganda is a neutral marketplace and enablement platform connecting families, independent care providers, and care agencies in Kampala, Wakiso, and Mukono. MamaCare is not an employer or care agency.
        </p>
        <p className="text-[15px] sm:text-base text-mc-muted leading-relaxed">
          <strong>Written Agreements &amp; Uganda Labour Compliance:</strong> Families and care providers agree clearly on booking dates, hours, duties, rest periods, and rates in UGX before work begins, supporting fair standards under Uganda&apos;s Employment Act and the Employment (Amendment) Act, 2025.
        </p>
        <p className="text-[15px] sm:text-base text-mc-muted leading-relaxed">
          <strong>Verification &amp; Payments:</strong> Unverified providers cannot receive bookings. Payments occur strictly through approved Mobile Money channels or recorded platform confirmations. Cash side-agreements bypass safety records and are prohibited.
        </p>
      </div>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-8 sm:py-10">
      <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-8 space-y-5 break-words">
        <h1 className="font-display text-[clamp(1.5rem,4vw,1.875rem)] font-semibold text-mc-primary">Privacy Policy</h1>
        <p className="text-[15px] sm:text-base text-mc-muted leading-relaxed">
          <strong>Protected Family Details:</strong> Your private home address and phone number stay hidden from providers until a booking is confirmed. Pre-confirmation chat automatically masks phone numbers.
        </p>
        <p className="text-[15px] sm:text-base text-mc-muted leading-relaxed">
          <strong>Private Document Storage:</strong> Government IDs, selfies, certificates, police checks, and professional licenses are stored in private, non-public storage and viewed by authorized verification admins only through short-lived signed URLs.
        </p>
        <p className="text-[15px] sm:text-base text-mc-muted leading-relaxed">
          <strong>Consent &amp; Account Deletion:</strong> All users provide explicit consent at sign-up for identity checks, document storage, and booking communications. You may request account and personal data deletion at any time from Profile &amp; Settings, subject to legal and safety-audit retention obligations.
        </p>
      </div>
    </div>
  );
}

export function AboutPage() {
  const { lookups } = useLookups();
  const whatsapp =
    (import.meta.env.VITE_WHATSAPP_SUPPORT_NUMBER as string | undefined) ||
    lookups?.platform.whatsappSupportNumber ||
    '';

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 sm:py-10 space-y-6">
      <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-8 space-y-5 break-words">
        <h1 className="font-display text-[clamp(1.5rem,4vw,1.875rem)] font-semibold text-mc-primary">
          About Mama<span className="text-mc-accent">Care</span> Uganda
        </h1>
        <p className="text-[15px] sm:text-base text-mc-muted leading-relaxed">
          Working mothers and new parents in Uganda deserve dependable support after childbirth and during busy workdays. MamaCare brings verified newborn care specialists, nannies, postpartum doulas, maternity nurses, and vetted care agencies onto one transparent platform.
        </p>
        <p className="text-[15px] sm:text-base text-mc-muted leading-relaxed">
          MamaCare is a marketplace, not an employer or care agency. We partner alongside existing care agencies and independent professionals by providing rigorous verification, transparent UGX pricing, scheduling, Mobile Money payments, reviews, and safety escalation tools.
        </p>

        <div id="contact" className="pt-4 border-t border-mc-border space-y-2">
          <h2 className="font-display text-xl font-semibold text-mc-primary">Contact &amp; Support</h2>
          <p className="text-[15px] sm:text-base text-mc-muted">
            Service areas: Kampala · Wakiso · Mukono
          </p>
          {whatsapp ? (
            <p className="text-[15px] sm:text-base text-mc-primary">
              WhatsApp support:{' '}
              <a
                href={`https://wa.me/${whatsapp.replace(/[^\d]/g, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-mc-soft-blue hover:text-mc-primary underline min-h-[44px] inline-flex items-center"
              >
                +{whatsapp.replace(/[^\d]/g, '')}
              </a>
            </p>
          ) : (
            <p className="text-sm text-mc-muted">
              Set <code className="font-mono text-xs break-all">WHATSAPP_SUPPORT_NUMBER</code> in environment settings to enable direct WhatsApp support links.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
