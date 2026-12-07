import { Link } from 'react-router-dom';
import {
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  Smartphone,
  Users,
  Wallet,
} from 'lucide-react';
import { LandingPhoto } from '../components/LandingPhoto';
import { SERVICES, STEPS } from '../data/landingContent';

export function ServicesPage() {
  return (
    <div className="home-landing bg-mc-bg text-mc-primary">
      <section className="bg-white py-12 sm:py-16 border-b border-mc-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold tracking-[0.1em] uppercase text-mc-soft-blue">
              OUR CAREGIVERS
            </p>
            <h1
              className="mt-2 font-display text-[clamp(1.75rem,4vw,2.625rem)] font-semibold text-mc-primary leading-[1.12]"
              style={{ textWrap: 'balance' }}
            >
              The right help for every stage of motherhood
            </h1>
            <p className="mt-3 text-[15px] sm:text-base text-mc-muted leading-relaxed">
              Choose the care service you need to browse ID-checked, verified caregivers across Kampala, Wakiso, and Mukono.
            </p>
          </div>

          <div className="mt-8 sm:mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
            {SERVICES.map((svc) => (
              <article
                key={svc.title}
                className="group rounded-[24px] bg-mc-light-blue border border-mc-border overflow-hidden shadow-[0_4px_20px_rgba(44,62,92,0.03)] hover:shadow-[0_12px_30px_rgba(44,62,92,0.07)] transition-shadow flex flex-col"
              >
                <Link to={svc.to} className="aspect-[4/3.1] w-full overflow-hidden block">
                  <LandingPhoto
                    src={svc.img}
                    alt={svc.alt}
                    fallbackBg={svc.fallbackBg}
                    className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </Link>
                <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    <h2 className="font-display text-[19px] font-semibold text-mc-primary leading-snug">
                      <Link to={svc.to} className="hover:text-mc-soft-blue transition-colors">
                        {svc.title}
                      </Link>
                    </h2>
                    <p className="mt-2 text-[15px] sm:text-sm text-mc-muted leading-relaxed">
                      {svc.description}
                    </p>
                  </div>
                  <Link
                    to={svc.to}
                    className="min-h-[44px] inline-flex items-center text-[15px] sm:text-[13px] font-semibold text-mc-primary hover:text-mc-soft-blue hover:underline underline-offset-4"
                  >
                    {svc.cta}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-mc-bg py-12 sm:py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="rounded-[24px] bg-mc-light-blush px-6 py-8 sm:px-10 sm:py-10 flex flex-col md:flex-row md:items-center justify-between gap-6 border border-mc-border">
            <div className="space-y-1.5 max-w-xl">
              <h2 className="font-display text-[clamp(1.375rem,3vw,1.75rem)] font-semibold text-mc-primary leading-snug">
                Need help right away?
              </h2>
              <p className="text-[15px] text-mc-muted leading-relaxed">
                Book a verified caregiver in minutes with Quick Care or view every available profile.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <Link
                to="/quick-care"
                className="min-h-[48px] px-6 rounded-full bg-white hover:bg-mc-light-blue text-mc-primary border border-mc-accent font-semibold text-[15px] inline-flex items-center justify-center transition-colors whitespace-nowrap"
              >
                Quick Care
              </Link>
              <Link
                to="/browse"
                className="min-h-[48px] px-7 rounded-full bg-mc-primary hover:bg-mc-soft-blue text-white font-semibold text-[15px] inline-flex items-center justify-center transition-colors whitespace-nowrap"
              >
                Find a caregiver
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export function HowItWorksPage() {
  return (
    <div className="home-landing bg-mc-bg text-mc-primary">
      {/* Three Simple Steps */}
      <section className="bg-mc-bg py-12 sm:py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="text-center max-w-lg mx-auto">
            <p className="text-[11px] font-bold tracking-[0.1em] uppercase text-mc-soft-blue">
              HOW IT WORKS
            </p>
            <h1
              className="mt-2 font-display text-[clamp(1.75rem,4vw,2.625rem)] font-semibold text-mc-primary leading-[1.12]"
              style={{ textWrap: 'balance' }}
            >
              <span className="text-mc-accent">Care</span> booked in three simple steps
            </h1>
          </div>

          <div className="mt-8 sm:mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            {STEPS.map((step) => (
              <div
                key={step.num}
                className="rounded-[24px] bg-white border border-mc-border p-6 sm:p-8 shadow-[0_6px_24px_rgba(44,62,92,0.04)] sm:last:col-span-2 lg:last:col-span-1"
              >
                <p className="font-display text-[28px] font-semibold text-mc-accent leading-none">
                  {step.num}
                </p>
                <h2 className="mt-4 font-display text-[19px] font-semibold text-mc-primary">
                  {step.title}
                </h2>
                <p className="mt-2 text-[15px] sm:text-sm text-mc-muted leading-relaxed">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How Payment Works */}
      <section className="bg-white py-12 sm:py-16 border-y border-mc-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold tracking-[0.1em] uppercase text-mc-soft-blue">
              HOW PAYMENT WORKS
            </p>
            <h2
              className="mt-2 font-display text-[clamp(1.5rem,3.4vw,2.125rem)] font-semibold text-mc-primary leading-[1.15]"
              style={{ textWrap: 'balance' }}
            >
              Simple, protected Mobile Money payments
            </h2>
            <p className="mt-2.5 text-[15px] sm:text-base text-mc-muted leading-relaxed">
              Every amount is shown clearly in UGX before you confirm. Here is how your payment stays safe from booking to completion.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
            <div className="rounded-[24px] bg-mc-bg border border-mc-border p-6 sm:p-7 space-y-3">
              <div className="w-10 h-10 rounded-full bg-mc-light-blue text-mc-primary flex items-center justify-center">
                <Smartphone className="w-5 h-5" />
              </div>
              <h3 className="font-display text-[19px] font-semibold text-mc-primary">
                1. Pay by MoMo
              </h3>
              <p className="text-[15px] sm:text-sm text-mc-muted leading-relaxed">
                Send your booking total in UGX using MTN MoMo or Airtel Money and enter your transaction ID.
              </p>
            </div>

            <div className="rounded-[24px] bg-mc-bg border border-mc-border p-6 sm:p-7 space-y-3">
              <div className="w-10 h-10 rounded-full bg-mc-light-blush text-mc-primary flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="font-display text-[19px] font-semibold text-mc-primary">
                2. We hold it
              </h3>
              <p className="text-[15px] sm:text-sm text-mc-muted leading-relaxed">
                MamaCare confirms your Mobile Money payment, issues a receipt, and holds the funds safely while care takes place.
              </p>
            </div>

            <div className="rounded-[24px] bg-mc-bg border border-mc-border p-6 sm:p-7 space-y-3">
              <div className="w-10 h-10 rounded-full bg-mc-light-blue text-mc-primary flex items-center justify-center">
                <Wallet className="w-5 h-5" />
              </div>
              <h3 className="font-display text-[19px] font-semibold text-mc-primary">
                3. Caregiver paid after the job
              </h3>
              <p className="text-[15px] sm:text-sm text-mc-muted leading-relaxed">
                Once the booking is completed, we pay the caregiver straight to their Mobile Money account.
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Link
              to="/browse"
              className="min-h-[48px] px-7 rounded-full bg-mc-primary hover:bg-mc-soft-blue text-white font-semibold text-[15px] inline-flex items-center justify-center transition-colors"
            >
              Find a caregiver
            </Link>
            <Link
              to="/quick-care"
              className="min-h-[48px] px-6 rounded-full bg-mc-light-blush hover:bg-mc-accent/35 text-mc-primary border border-mc-accent font-semibold text-[15px] inline-flex items-center justify-center transition-colors"
            >
              Quick Care — book without an account
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

export function ForCaregiversPage() {
  return (
    <div className="home-landing bg-mc-bg text-mc-primary">
      {/* Hero Banner moved from Home Page */}
      <section className="bg-mc-bg pt-10 pb-8 sm:pt-14 sm:pb-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="rounded-[24px] bg-mc-light-blush border border-mc-border px-6 py-8 sm:px-12 sm:py-12 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2.5 max-w-xl">
              <p className="text-[11px] font-bold tracking-[0.1em] uppercase text-mc-soft-blue">
                FOR CAREGIVERS
              </p>
              <h1 className="font-display text-[clamp(1.625rem,3.6vw,2.375rem)] font-semibold text-mc-primary leading-snug">
                Are you a nanny, doula or care agency?
              </h1>
              <p className="text-[15px] sm:text-base text-mc-muted leading-relaxed">
                Join MamaCare, get verified and reach families looking for care.
              </p>
            </div>
            <Link
              to="/signup?role=provider"
              className="w-full md:w-auto min-h-[48px] px-7 rounded-full bg-mc-primary hover:bg-mc-soft-blue text-white font-semibold text-[15px] inline-flex items-center justify-center transition-colors whitespace-nowrap shrink-0 shadow-xs"
            >
              Become a caregiver
            </Link>
          </div>
        </div>
      </section>

      {/* Benefits of Joining */}
      <section className="bg-white py-12 sm:py-16 border-y border-mc-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="max-w-xl">
            <p className="text-[11px] font-bold tracking-[0.1em] uppercase text-mc-soft-blue">
              WHY JOIN MAMACARE
            </p>
            <h2 className="mt-2 font-display text-[clamp(1.5rem,3.4vw,2rem)] font-semibold text-mc-primary leading-[1.15]">
              Benefits for verified caregivers
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            <div className="rounded-[24px] bg-mc-bg border border-mc-border p-6 space-y-2.5">
              <Users className="w-5 h-5 text-mc-soft-blue" />
              <h3 className="font-display text-[19px] font-semibold text-mc-primary">
                Reach more families
              </h3>
              <p className="text-[15px] sm:text-sm text-mc-muted leading-relaxed">
                Get discovered by mothers and parents searching for trusted nannies, babysitters, newborn specialists, and pre &amp; postpartum doulas in Kampala, Wakiso, and Mukono.
              </p>
            </div>

            <div className="rounded-[24px] bg-mc-bg border border-mc-border p-6 space-y-2.5">
              <BadgeCheck className="w-5 h-5 text-mc-soft-blue" />
              <h3 className="font-display text-[19px] font-semibold text-mc-primary">
                Stand out as verified
              </h3>
              <p className="text-[15px] sm:text-sm text-mc-muted leading-relaxed">
                Earn verification badges after ID and reference checks so families can book you with confidence.
              </p>
            </div>

            <div className="rounded-[24px] bg-mc-bg border border-mc-border p-6 space-y-2.5 sm:col-span-2 lg:col-span-1">
              <CalendarClock className="w-5 h-5 text-mc-soft-blue" />
              <h3 className="font-display text-[19px] font-semibold text-mc-primary">
                Set your rates &amp; schedule
              </h3>
              <p className="text-[15px] sm:text-sm text-mc-muted leading-relaxed">
                Choose your own UGX hourly, daily, overnight, or live-in rates and accept the bookings that match your availability.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Requirements & How Payouts Work */}
      <section className="bg-mc-bg py-12 sm:py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-[24px] bg-white border border-mc-border p-6 sm:p-8 space-y-4">
            <h2 className="font-display text-[22px] font-semibold text-mc-primary">
              What you need to apply
            </h2>
            <p className="text-[15px] sm:text-sm text-mc-muted leading-relaxed">
              Every independent caregiver and agency team member completes verification before going live:
            </p>
            <ul className="space-y-2.5 text-[15px] sm:text-sm text-mc-primary">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-mc-soft-blue shrink-0 mt-1" />
                <span><strong>National ID:</strong> A clear photo of your valid Ugandan National ID (stored privately for verification only).</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-mc-soft-blue shrink-0 mt-1" />
                <span><strong>References:</strong> Contactable references from previous employers, families, or community leaders.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-mc-soft-blue shrink-0 mt-1" />
                <span><strong>Profile photo &amp; phone:</strong> A clear recent photo and active Ugandan phone number.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-mc-soft-blue shrink-0 mt-1" />
                <span><strong>Certificates or license (if applicable):</strong> Childcare/doula certificates or UNMC practicing license for nurses and midwives.</span>
              </li>
            </ul>
          </div>

          <div className="rounded-[24px] bg-white border border-mc-border p-6 sm:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 text-mc-soft-blue">
                <CreditCard className="w-5 h-5" />
                <span className="text-xs font-bold tracking-[0.08em] uppercase">HOW PAYOUTS WORK</span>
              </div>
              <h2 className="font-display text-[22px] font-semibold text-mc-primary">
                Reliable payouts to your Mobile Money
              </h2>
              <p className="text-[15px] sm:text-sm text-mc-muted leading-relaxed">
                Families pay MamaCare by MTN MoMo or Airtel Money before care begins. We hold the payment safely during the booking so you never have to chase cash.
              </p>
              <p className="text-[15px] sm:text-sm text-mc-muted leading-relaxed">
                Once the job is marked completed, your earnings (total booking amount minus the transparent platform commission) are paid straight to your payout MoMo number and tracked in your &ldquo;My earnings&rdquo; dashboard.
              </p>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-3">
              <Link
                to="/signup?role=provider"
                className="min-h-[48px] px-7 rounded-full bg-mc-primary hover:bg-mc-soft-blue text-white font-semibold text-[15px] inline-flex items-center justify-center transition-colors"
              >
                Become a caregiver
              </Link>
              <Link
                to="/signup?role=agency"
                className="min-h-[48px] px-6 rounded-full bg-white hover:bg-mc-light-blue text-mc-primary border border-mc-border font-medium text-[15px] inline-flex items-center justify-center transition-colors"
              >
                Register a care agency
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
