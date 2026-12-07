export const HERO_PRIMARY_IMG = '/assets/aistudio/pexels-chris-wade-ntezicimpa-564856410-29718663_9811a647.jpg';
export const HERO_SECONDARY_IMG = '/assets/aistudio/75e57a0fa297882a24b4f18e5c73009a_454a2ea7.jpg';

export const SERVICE_NANNIES_IMG = '/assets/aistudio/19a82615151db6b910fbe313307ef616_053e083d.jpg';
export const SERVICE_BABYSITTERS_IMG = '/assets/aistudio/5a58cfe925aafddabaad7b8bbab45480_0363362f.jpg';
export const SERVICE_NEWBORN_IMG = '/assets/aistudio/639a7fa5-24c6-47e5-bd82-5df1dbce1d0c_24f2bb1e.jpeg';
export const SERVICE_DOULA_IMG = '/assets/aistudio/2d0468f7-087a-44b1-8713-8715a732d303_ef0c5df7.jpeg';

export const SERVICES = [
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

export const STEPS = [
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
