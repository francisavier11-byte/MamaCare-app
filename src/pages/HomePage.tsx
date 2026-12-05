import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { TESTIMONIALS } from '../data/testimonials';
import {
  Check,
  CreditCard,
  IdCard,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';

const HERO_PRIMARY_IMG = '/assets/aistudio/pexels-chris-wade-ntezicimpa-564856410-29718663_9811a647.jpg';
const HERO_SECONDARY_IMG = '/assets/aistudio/75e57a0fa297882a24b4f18e5c73009a_454a2ea7.jpg';

const SERVICE_NANNIES_IMG = '/assets/aistudio/19a82615151db6b910fbe313307ef616_053e083d.jpg';
const SERVICE_BABYSITTERS_IMG = '/assets/aistudio/5a58cfe925aafddabaad7b8bbab45480_0363362f.jpg';
const SERVICE_NEWBORN_IMG = '/assets/aistudio/639a7fa5-24c6-47e5-bd82-5df1dbce1d0c_24f2bb1e.jpeg';
const SERVICE_DOULA_IMG = '/assets/aistudio/2d0468f7-087a-44b1-8713-8715a732d303_ef0c5df7.jpeg';

const fadeUp = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.15 },
  transition: { duration: 0.48, ease: [0.16, 1, 0.3, 1] as const },
};

function LandingPhoto({
  src,
  alt,
  className = '',
  fallbackBg = 'bg-mc-light-blue',
  priority = false,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackBg?: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (!src) {
    return <div className={`w-full h-full ${fallbackBg}`} aria-hidden="true" />;
  }

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`w-full h-full ${fallbackBg} flex items-center justify-center p-4 text-center text-xs text-mc-muted`}
      >
        {alt}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

const SERVICES = [
  {
    title: 'Nannies',
    description: 'Full-time or part-time care at home while you work.',
    cta: 'Browse nannies →',
    to: '/browse?serviceType=nanny',
    img: SERVICE_NANNIES_IMG,
    alt: 'Uniformed nanny smiling and handing a plush toy to a happy toddler in a playpen',
    fallbackBg: 'bg-mc-light-blue',
  },
  {
    title: 'Babysitters',
    description: 'Trusted sitters for evenings, weekends or a few hours.',
    cta: 'Book a sitter →',
    to: '/browse',
    img: SERVICE_BABYSITTERS_IMG,
    alt: 'Babysitter building a wooden block tower with a smiling child on the floor',
    fallbackBg: 'bg-mc-light-blush',
  },
  {
    title: 'Newborn care specialists',
    description: 'Expert help with feeding, sleep and day-and-night newborn care.',
    cta: 'Find a specialist →',
    to: '/browse?serviceType=newborn_specialist',
    img: SERVICE_NEWBORN_IMG,
    alt: 'Smiling newborn care nurse in white scrubs holding a newborn wrapped in kitenge fabric',
    fallbackBg: 'bg-mc-light-blue',
  },
  {
    title: 'Pre & Postpartum Doulas',
    description: 'Care for mum too — rest, recovery and emotional support.',
    cta: 'Meet doulas →',
    to: '/browse?serviceType=postpartum_doula',
    img: SERVICE_DOULA_IMG,
    alt: 'Pre and postpartum doula in a white coat smiling while gently supporting an expectant mother',
    fallbackBg: 'bg-mc-light-blush',
  },
] as const;

const STEPS = [
  {
    num: '01',
    title: 'Search near you',
    description: 'Filter by service, area in Kampala, availability and price.',
  },
  {
    num: '02',
    title: 'Meet & book',
    description: 'Read verified profiles and reviews, chat, then book and pay with Mobile Money.',
  },
  {
    num: '03',
    title: 'Relax',
    description: 'Your caregiver arrives. Our team is one WhatsApp message away.',
  },
] as const;

export function HomePage() {
  const shouldReduceMotion = useReducedMotion();
  const [activeTestimonial, setActiveTestimonial] = useState(0);
  const [testimonialPaused, setTestimonialPaused] = useState(false);

  useEffect(() => {
    if (testimonialPaused || TESTIMONIALS.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveTestimonial((prev) => (prev + 1) % TESTIMONIALS.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [testimonialPaused, activeTestimonial]);

  const currentTestimonial = TESTIMONIALS[activeTestimonial] || TESTIMONIALS[0];

  return (
    <div className="home-landing bg-mc-bg text-mc-primary">
      {/* 2. Hero Section */}
      <section className="bg-mc-bg pt-8 pb-12 sm:pt-14 sm:pb-24 overflow-hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-10 items-center">
          {/* Left Copy Column */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 space-y-5 sm:space-y-6 min-w-0"
          >
            <div className="inline-flex items-center gap-2 rounded-full bg-mc-light-blush px-3.5 py-1.5 text-xs sm:text-[13px] font-medium text-mc-primary max-w-full">
              <ShieldCheck className="w-3.5 h-3.5 text-mc-soft-blue shrink-0" />
              <span>ID-Checked &amp; Verified Caregivers</span>
            </div>

            <h1
              className="font-display text-[clamp(1.875rem,5.2vw,3.25rem)] font-semibold text-mc-primary leading-[1.08] tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              Loving and trusted <span className="text-mc-accent">care</span> for your baby — so you can rest, heal and return to work.
            </h1>

            <p className="text-[16px] sm:text-[17px] text-mc-muted leading-relaxed max-w-lg">
              MamaCare connects mothers in Uganda with verified nannies, babysitters, newborn care specialists and postpartum doulas. Browse profiles, book in minutes, and rest easy.
            </p>

            <div className="pt-1 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3.5">
              <Link
                to="/browse"
                className="w-full sm:w-auto min-h-[48px] px-7 rounded-full bg-mc-primary hover:bg-mc-soft-blue text-white font-semibold text-[15px] inline-flex items-center justify-center shadow-sm transition-colors whitespace-nowrap"
              >
                Find a caregiver
              </Link>
              <Link
                to="/quick-care"
                className="w-full sm:w-auto min-h-[48px] px-6 rounded-full bg-mc-light-blush hover:bg-mc-accent/35 text-mc-primary border border-mc-accent font-semibold text-[15px] inline-flex items-center justify-center transition-colors whitespace-nowrap"
              >
                Quick Care — book without an account
              </Link>
              <Link
                to="/signup?role=provider"
                className="w-full sm:w-auto min-h-[48px] px-7 rounded-full bg-white hover:bg-mc-light-blue text-mc-primary border border-mc-border font-medium text-[15px] inline-flex items-center justify-center transition-colors whitespace-nowrap"
              >
                Become a caregiver
              </Link>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px] sm:text-[13px] text-mc-muted">
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-mc-soft-blue" />
                <span>Background checked</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-mc-soft-blue" />
                <span>Mobile Money payments</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-mc-soft-blue" />
                <span>WhatsApp support</span>
              </span>
            </div>
          </motion.div>

          {/* Right Overlapping Photo Composition */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 relative pb-10 sm:pb-12 lg:pl-4"
          >
            {/* Main Hero Photo */}
            <div className="relative rounded-[24px] overflow-hidden shadow-[0_18px_45px_rgba(44,62,92,0.10)] border border-mc-border aspect-[4/3.6] sm:aspect-[4/3.7] w-full max-w-[490px] mx-auto lg:ml-auto lg:mr-8 bg-mc-light-blue">
              <LandingPhoto
                src={HERO_PRIMARY_IMG}
                alt="Ugandan mother smiling while holding her baby girl wearing a coral headband"
                priority
                fallbackBg="bg-mc-light-blue"
                className="w-full h-full object-cover object-top"
              />
            </div>

            {/* Smaller Overlapping Bottom-Right Photo */}
            <div className="hidden sm:block absolute right-0 bottom-0 w-44 md:w-48 aspect-square rounded-[22px] overflow-hidden border-[5px] border-mc-bg shadow-[0_16px_36px_rgba(44,62,92,0.14)] bg-mc-light-blush">
              <LandingPhoto
                src={HERO_SECONDARY_IMG}
                alt="Caregiver sitting on a rug playing with a smiling toddler holding a penguin toy"
                priority
                fallbackBg="bg-mc-light-blush"
                className="w-full h-full object-cover object-top"
              />
            </div>

            {/* Floating Verified Caregiver Card (Bottom-Left) */}
            <div className="relative sm:absolute left-0 sm:left-2 lg:left-4 bottom-auto sm:bottom-3 -mt-7 sm:mt-0 mx-4 sm:mx-0 max-w-[290px] rounded-[18px] bg-white border border-mc-border shadow-[0_14px_34px_rgba(44,62,92,0.10)] px-4 py-3.5 flex items-center gap-3 z-10">
              <div className="w-9 h-9 rounded-full bg-mc-primary text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[13px] font-semibold text-mc-primary leading-tight">
                  Verified caregiver
                </p>
                <p className="text-[11px] text-mc-muted mt-0.5 leading-snug">
                  ID, references &amp; training checked
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 3. Services Section */}
      <section id="services" className="bg-white py-12 sm:py-20 border-y border-mc-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <motion.div {...fadeUp} className="max-w-xl">
            <p className="text-[11px] font-bold tracking-[0.1em] uppercase text-mc-soft-blue">
              OUR CAREGIVERS
            </p>
            <h2
              className="mt-2 font-display text-[clamp(1.625rem,3.6vw,2.25rem)] font-semibold text-mc-primary leading-[1.15]"
              style={{ textWrap: 'balance' }}
            >
              The right help for every stage of motherhood
            </h2>
          </motion.div>

          <div className="mt-8 sm:mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
            {SERVICES.map((svc) => (
              <motion.article
                key={svc.title}
                {...fadeUp}
                className="group rounded-[24px] bg-mc-light-blue border border-mc-border overflow-hidden shadow-[0_4px_20px_rgba(44,62,92,0.03)] hover:shadow-[0_12px_30px_rgba(44,62,92,0.07)] transition-shadow flex flex-col"
              >
                <div className="aspect-[4/3.1] w-full overflow-hidden">
                  <LandingPhoto
                    src={svc.img}
                    alt={svc.alt}
                    fallbackBg={svc.fallbackBg}
                    className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    <h3 className="font-display text-[19px] font-semibold text-mc-primary leading-snug">
                      {svc.title}
                    </h3>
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
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      {/* 4. How It Works Section */}
      <section id="how-it-works" className="bg-mc-bg py-12 sm:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <motion.div {...fadeUp} className="text-center max-w-lg mx-auto">
            <p className="text-[11px] font-bold tracking-[0.1em] uppercase text-mc-soft-blue">
              HOW IT WORKS
            </p>
            <h2
              className="mt-2 font-display text-[clamp(1.625rem,3.6vw,2.25rem)] font-semibold text-mc-primary leading-[1.15]"
              style={{ textWrap: 'balance' }}
            >
              <span className="text-mc-accent">Care</span> booked in three simple steps
            </h2>
          </motion.div>

          <div className="mt-8 sm:mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            {STEPS.map((step) => (
              <motion.div
                key={step.num}
                {...fadeUp}
                className="rounded-[24px] bg-white border border-mc-border p-6 sm:p-8 shadow-[0_6px_24px_rgba(44,62,92,0.04)] sm:last:col-span-2 lg:last:col-span-1"
              >
                <p className="font-display text-[28px] font-semibold text-mc-accent leading-none">
                  {step.num}
                </p>
                <h3 className="mt-4 font-display text-[19px] font-semibold text-mc-primary">
                  {step.title}
                </h3>
                <p className="mt-2 text-[15px] sm:text-sm text-mc-muted leading-relaxed">
                  {step.description}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Safety Box (Dusty Navy #2C3E5C) */}
      <section id="safety" className="bg-mc-bg py-4 sm:py-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <motion.div
            {...fadeUp}
            className="rounded-[24px] bg-mc-primary text-white p-6 sm:p-10 lg:p-14 shadow-[0_18px_40px_rgba(44,62,92,0.16)] grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center"
          >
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
          </motion.div>
        </div>
      </section>

      {/* 6. Testimonial Section (Automatic Slider) */}
      <section className="bg-mc-bg py-12 sm:py-20">
        <div
          className="max-w-6xl mx-auto px-4 sm:px-6"
          onMouseEnter={() => setTestimonialPaused(true)}
          onMouseLeave={() => setTestimonialPaused(false)}
          onTouchStart={() => setTestimonialPaused(true)}
          onTouchEnd={() => setTestimonialPaused(false)}
          onTouchCancel={() => setTestimonialPaused(false)}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTestimonial}
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
              transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.45, ease: 'easeInOut' }}
              className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-14 items-center"
            >
              <div className="md:col-span-5">
                <div className="rounded-[24px] overflow-hidden border border-mc-border shadow-[0_12px_32px_rgba(44,62,92,0.06)] w-full h-[230px] sm:h-[260px] bg-mc-light-blue">
                  <LandingPhoto
                    src={currentTestimonial.photo}
                    alt={
                      currentTestimonial.alt ||
                      `Testimonial photo from ${currentTestimonial.name} in ${currentTestimonial.area}`
                    }
                    fallbackBg="bg-mc-light-blue"
                    priority
                    className="w-full h-full object-cover object-top"
                  />
                </div>
              </div>

              <div className="md:col-span-7 space-y-3 min-w-0">
                <span
                  aria-hidden="true"
                  className="block font-display text-4xl leading-none text-mc-accent select-none"
                >
                  “
                </span>
                <blockquote className="max-w-[560px] font-display text-[16px] sm:text-[18px] font-normal italic text-mc-primary leading-[1.6]">
                  &ldquo;{currentTestimonial.quote}&rdquo;
                </blockquote>
                <p className="text-[14px] text-mc-muted">
                  — {currentTestimonial.name} · {currentTestimonial.role}, {currentTestimonial.area}
                </p>
              </div>
            </motion.div>
          </AnimatePresence>

          {TESTIMONIALS.length > 1 && (
            <div className="mt-8 flex items-center justify-center gap-1.5" role="tablist" aria-label="Testimonials">
              {TESTIMONIALS.map((item, idx) => {
                const isActive = idx === activeTestimonial;
                return (
                  <button
                    key={`${item.name}-${idx}`}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`Show testimonial ${idx + 1}`}
                    onClick={() => setActiveTestimonial(idx)}
                    className="p-2 flex items-center justify-center rounded-full focus-visible:outline-mc-soft-blue"
                  >
                    <span
                      className={`block rounded-full transition-colors ${
                        isActive ? 'w-2.5 h-2.5 bg-mc-primary' : 'w-2 h-2 bg-mc-border hover:bg-mc-soft-blue'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          )}

          <p className="mt-3 text-center text-xs text-mc-muted">
            Illustrative stories based on conversations with mothers in Uganda.
          </p>
        </div>
      </section>

      {/* 7. Caregiver Banner */}
      <section id="for-caregivers" className="bg-mc-bg pb-12 sm:pb-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <motion.div
            {...fadeUp}
            className="rounded-[24px] bg-mc-light-blush px-6 py-8 sm:px-12 sm:py-11 flex flex-col md:flex-row md:items-center justify-between gap-6"
          >
            <div className="space-y-1.5 max-w-xl">
              <h2 className="font-display text-[clamp(1.375rem,3vw,1.875rem)] font-semibold text-mc-primary leading-snug">
                Are you a nanny, doula or care agency?
              </h2>
              <p className="text-[15px] text-mc-muted leading-relaxed">
                Join MamaCare, get verified and reach families looking for care.
              </p>
            </div>
            <Link
              to="/signup?role=provider"
              className="w-full md:w-auto min-h-[48px] px-7 rounded-full bg-mc-primary hover:bg-mc-soft-blue text-white font-semibold text-[15px] inline-flex items-center justify-center transition-colors whitespace-nowrap shrink-0 shadow-xs"
            >
              Join as a caregiver
            </Link>
          </motion.div>
        </div>
      </section>
    </div>
  );
}
