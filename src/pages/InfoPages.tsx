import { CreditCard, IdCard, MessageCircle, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLookups } from '../context/LookupsContext';

export function SafetyPolicyPage() {
  const { lookups } = useLookups();
  const whatsapp =
    (import.meta.env.VITE_WHATSAPP_SUPPORT_NUMBER as string | undefined) ||
    lookups?.platform.whatsappSupportNumber ||
    '256773434081';
  const cleanWhatsapp = whatsapp.replace(/[^\d]/g, '');
  const whatsappHref = cleanWhatsapp
    ? `https://wa.me/${cleanWhatsapp}?text=${encodeURIComponent('Hello MamaCare Uganda safety team, I need help.')}`
    : '';

  return (
    <div className="home-landing bg-mc-bg text-mc-primary">
      {/* Moved Safety Box from Home Page */}
      <section className="bg-mc-bg pt-10 pb-8 sm:pt-14 sm:pb-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-mc-light-blush px-3.5 py-1.5 text-xs sm:text-[13px] font-medium text-mc-primary">
              <ShieldCheck className="w-3.5 h-3.5 text-mc-soft-blue shrink-0" />
              <span>ID-Checked &amp; Verified Caregivers</span>
            </div>
            <h1 className="mt-3 font-display text-[clamp(1.75rem,4vw,2.625rem)] font-semibold text-mc-primary leading-[1.12]">
              Safety &amp; caregiver verification
            </h1>
          </div>

          <div className="rounded-[24px] bg-mc-primary text-white p-6 sm:p-10 lg:p-14 shadow-[0_18px_40px_rgba(44,62,92,0.16)] grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-4 space-y-3">
              <h2 className="font-display text-[clamp(1.5rem,3.4vw,2rem)] font-semibold leading-[1.15]">
                Your baby&apos;s safety comes first
              </h2>
              <p className="text-[15px] sm:text-sm text-mc-light-blue leading-relaxed">
                We check every caregiver before they appear on MamaCare.
              </p>
            </div>

            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
              <div className="space-y-2.5">
                <IdCard className="w-5 h-5 text-mc-light-blush" />
                <h3 className="text-[15px] sm:text-sm font-semibold text-white">ID &amp; references</h3>
                <p className="text-[15px] sm:text-[13px] text-mc-light-blue leading-relaxed">
                  National ID, references and documents reviewed.
                </p>
              </div>

              <div className="space-y-2.5">
                <CreditCard className="w-5 h-5 text-mc-light-blush" />
                <h3 className="text-[15px] sm:text-sm font-semibold text-white">Secure payments</h3>
                <p className="text-[15px] sm:text-[13px] text-mc-light-blue leading-relaxed">
                  Pay safely with MTN or Airtel Mobile Money.
                </p>
              </div>

              <div className="space-y-2.5 sm:col-span-2 lg:col-span-1">
                <MessageCircle className="w-5 h-5 text-mc-light-blush" />
                <h3 className="text-[15px] sm:text-sm font-semibold text-white">Real help, fast</h3>
                <p className="text-[15px] sm:text-[13px] text-mc-light-blue leading-relaxed">
                  Reach our support team any time on WhatsApp.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Vetting, Family Safety Tips & Reporting */}
      <section className="max-w-4xl mx-auto px-4 pb-12 sm:pb-16 space-y-6">
        <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-8 space-y-6 break-words">
          <div>
            <h2 className="font-display text-2xl font-semibold text-mc-primary">
              How we vet every caregiver
            </h2>
            <p className="mt-2 text-[15px] sm:text-base text-mc-muted leading-relaxed">
              No caregiver can receive bookings until our verification team reviews their identity and credentials:
            </p>
            <ul className="mt-3 list-disc pl-5 space-y-1.5 text-sm sm:text-base text-mc-muted">
              <li><strong>National ID &amp; profile photo check:</strong> Every caregiver submits a valid National ID and a recent photo stored privately for admin verification.</li>
              <li><strong>Reference verification:</strong> We review personal and past family/employer references before approving a profile.</li>
              <li><strong>Training &amp; license checks:</strong> Childcare certificates, doula training, police checks, and UNMC practicing licenses (for nurses and midwives) are reviewed where applicable.</li>
              <li><strong>Ongoing reviews:</strong> Only verified providers appear in search, and verified families can leave reviews after completed bookings.</li>
            </ul>
          </div>

          <section className="space-y-2 pt-4 border-t border-mc-border">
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
            <h2 className="font-display text-xl font-semibold text-mc-primary">3. Family safety tips &amp; responsibilities</h2>
            <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-base text-mc-muted">
              <li>Chat inside MamaCare before confirming — your private address and phone number stay hidden until booking confirmation.</li>
              <li>Always pay through approved MTN MoMo or Airtel Money channels on the platform so your booking is covered and receipted.</li>
              <li>Provide accurate household, child-age, allergy, and care-requirement information before care starts.</li>
              <li>Never ask providers to perform illegal, unsafe, or unqualified medical tasks.</li>
              <li>Respect agreed working hours, rest periods, and agreed UGX pay.</li>
            </ul>
          </section>

          <section className="rounded-xl bg-mc-light-blush border border-mc-accent p-5 space-y-3">
            <h2 className="font-display text-xl font-semibold text-mc-primary">4. How to report a problem or emergency</h2>
            <ol className="list-decimal pl-5 space-y-1.5 text-sm sm:text-base text-mc-primary">
              <li>Ensure immediate physical safety for the child and mother.</li>
              <li>Call Uganda emergency services (<strong>999</strong> or <strong>112</strong>) or medical help immediately in an emergency.</li>
              <li>Use the in-app <strong>Emergency</strong> or <strong>Report concern</strong> button on the booking or caregiver profile to alert MamaCare admins immediately.</li>
              <li>Message our support team on WhatsApp or submit a written incident report within 24 hours.</li>
              <li>MamaCare may suspend accounts immediately pending investigation.</li>
            </ol>
            <div className="pt-2 flex flex-wrap gap-3">
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-5 rounded-full bg-mc-primary hover:bg-mc-soft-blue text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Message safety team on WhatsApp</span>
                </a>
              )}
              <Link
                to="/browse"
                className="min-h-[44px] px-5 rounded-full bg-white hover:bg-mc-light-blue border border-mc-border text-mc-primary text-sm font-semibold inline-flex items-center transition-colors"
              >
                Browse verified caregivers
              </Link>
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-mc-primary">5. Prohibited conduct</h2>
            <p className="text-sm sm:text-base text-mc-muted leading-relaxed">
              Fake profiles, cash payments outside the platform, harassment or discrimination, child abuse or neglect, medical malpractice, sharing client data, and threats or violence are strictly prohibited. Serious safety reports trigger immediate account suspension.
            </p>
          </section>
        </div>
      </section>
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
