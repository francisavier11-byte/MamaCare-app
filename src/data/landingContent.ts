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
    to: '/browse?serviceType=babysitter',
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

export interface ServiceBrowseInfo {
  code: string;
  title: string;
  intro: string;
  note?: string;
  img: string;
  alt: string;
  whatTheyDo: string[];
  whenFamiliesChoose: string[];
  typicalRequirements: string[];
}

export const SERVICE_BROWSE_INFO: Record<string, ServiceBrowseInfo> = {
  nanny: {
    code: 'nanny',
    title: 'Nanny',
    intro:
      'A nanny provides regular full-time or part-time childcare in your home while you work or manage daily family routines.',
    img: SERVICE_NANNIES_IMG,
    alt: 'Uniformed nanny smiling and handing a plush toy to a happy toddler in a playpen',
    whatTheyDo: [
      'Prepare meals and support feeding routines for babies and children',
      'Handle bathing, dressing, and daily hygiene care',
      'Engage children in age-appropriate play, stories, and early learning',
      'Settle children for daytime naps and calm rest routines',
      'Help with school runs, drop-offs, or pick-ups when agreed',
      'Handle light child-related chores such as bottle washing and baby laundry',
    ],
    whenFamiliesChoose: [
      'Returning to work and needing dependable weekday childcare at home',
      'Wanting consistent one-on-one care from one trusted caregiver',
      'Looking for ongoing part-time, full-day, or live-in support',
    ],
    typicalRequirements: [
      'Valid National ID and clear profile photo matched by MamaCare',
      'Contactable personal or past family/employer references',
      'Childcare experience and optional first-aid or training certificates',
    ],
  },
  babysitter: {
    code: 'babysitter',
    title: 'Babysitter',
    intro:
      'A babysitter offers trusted short-term or occasional childcare for evenings, weekends, or a few hours whenever you need an extra pair of hands.',
    img: SERVICE_BABYSITTERS_IMG,
    alt: 'Babysitter building a wooden block tower with a smiling child on the floor',
    whatTheyDo: [
      'Supervise babies and young children safely while parents step out',
      'Follow your feeding, milk, snack, and water instructions',
      'Keep children happily occupied with calm play and games',
      'Handle diaper changes, bedtime washing, and putting children to sleep',
      'Share updates with parents during the booking when needed',
    ],
    whenFamiliesChoose: [
      'Evenings out, weekend events, or family errands',
      'Doctor appointments, work meetings, or study time at home',
      'Short-notice cover when regular help is unavailable',
    ],
    typicalRequirements: [
      'Valid National ID and clear profile photo verified by our team',
      'Trusted references and verified Ugandan phone number',
      'Prior babysitting or childcare experience',
    ],
  },
  newborn_specialist: {
    code: 'newborn_specialist',
    title: 'Newborn Care Specialist',
    intro:
      'A newborn care specialist supports families with babies aged 0–3 months, helping with feeding, soothing, and healthy sleep routines.',
    note: 'Non-medical infant care and parent guidance only — not clinical medical care.',
    img: SERVICE_NEWBORN_IMG,
    alt: 'Smiling newborn care nurse in white scrubs holding a newborn wrapped in kitenge fabric',
    whatTheyDo: [
      'Support breastfeeding latches, bottle feeding, burping, and sterilizing',
      'Build gentle newborn sleep and soothing routines day or night',
      'Assist with newborn sponge baths, diapering, and gentle umbilical cord care',
      'Provide overnight newborn care so parents can rest and recover',
      'Teach new parents practical, confidence-building newborn care tips',
    ],
    whenFamiliesChoose: [
      'The first weeks home from hospital with a newborn (0–3 months)',
      'When exhausted parents need overnight help to sleep safely',
      'Families welcoming twins or wanting extra newborn routine guidance',
    ],
    typicalRequirements: [
      'Valid National ID and clear profile photo matched by MamaCare',
      'Verified references with newborn care experience',
      'Infant first-aid/CPR or newborn care training certificates where relevant',
    ],
  },
  postpartum_doula: {
    code: 'postpartum_doula',
    title: 'Pre & Postpartum Doulas',
    intro:
      'A pre & postpartum doula provides warm, non-medical emotional and practical support for the mother during pregnancy, birth preparation, and recovery after birth.',
    note: 'Non-clinical emotional and practical support for mum — not a replacement for a midwife or doctor.',
    img: SERVICE_DOULA_IMG,
    alt: 'Pre and postpartum doula in a white coat smiling while gently supporting an expectant mother',
    whatTheyDo: [
      'Listen with warmth and offer emotional reassurance during pregnancy and after birth',
      'Help you prepare practically for labour, hospital bags, and bringing baby home',
      'Support maternal rest and gentle physical recovery after delivery',
      'Offer practical breastfeeding encouragement and everyday feeding comfort',
      'Prepare light nourishing meals for mum and hold baby while you rest or shower',
    ],
    whenFamiliesChoose: [
      'During pregnancy when you want calm preparation and someone checking on mum',
      'Right after childbirth when recovery, breastfeeding, and sleepless nights feel heavy',
      'When family help is far away and you want steady support focused on the mother',
    ],
    typicalRequirements: [
      'Valid National ID and clear profile photo verified by MamaCare',
      'Contactable references and maternal support background',
      'Doula or maternal/childcare training certificates where relevant',
    ],
  },
  night_nurse: {
    code: 'night_nurse',
    title: 'Night / Maternity Nurse',
    intro:
      'A licensed nurse or midwife providing dedicated overnight newborn and maternal care within their legal professional scope.',
    img: SERVICE_NEWBORN_IMG,
    alt: 'Smiling newborn care nurse in white scrubs holding a newborn wrapped in kitenge fabric',
    whatTheyDo: [
      'Monitor mother and newborn overnight so parents can get deep rest',
      'Support overnight feeding schedules, burping, and settling',
      'Assist with post-delivery comfort and routine observations within UNMC scope',
      'Guide parents on safe newborn sleep and early warning signs',
    ],
    whenFamiliesChoose: [
      'Recovering after a C-section or difficult birth',
      'Overnight support in the early weeks with a newborn',
    ],
    typicalRequirements: [
      'Valid National ID and verified references',
      'Verified Uganda Nurses and Midwives Council (UNMC) practicing license',
    ],
  },
  mothers_helper: {
    code: 'mothers_helper',
    title: "Mother's Helper",
    intro:
      'Hands-on daytime help with baby-holding, laundry, and light household tasks while you are at home.',
    img: SERVICE_NANNIES_IMG,
    alt: 'Uniformed nanny smiling and handing a plush toy to a happy toddler in a playpen',
    whatTheyDo: [
      'Hold and soothe baby while you shower, eat, or take a nap',
      'Help with baby laundry, folding, and tidying nursery spaces',
      'Assist with light meal prep and keeping bottles clean',
      'Entertain older siblings while you feed or rest with the newborn',
    ],
    whenFamiliesChoose: [
      'When you are home on maternity leave and need extra hands',
      'Managing a newborn alongside a toddler',
    ],
    typicalRequirements: [
      'Valid National ID and clear profile photo',
      'Verified personal or family references',
    ],
  },
  emergency_cover: {
    code: 'emergency_cover',
    title: 'Emergency Cover',
    intro:
      'Short-notice temporary childcare or maternal help when your usual nanny or family helper is unexpectedly unavailable.',
    img: SERVICE_BABYSITTERS_IMG,
    alt: 'Babysitter building a wooden block tower with a smiling child on the floor',
    whatTheyDo: [
      'Step in on short notice for a day or shift at your home',
      'Keep meals, naps, and daily childcare routines on track',
      'Supervise infants and children safely while you work',
      'Coordinate clearly with parents on household rules',
    ],
    whenFamiliesChoose: [
      'When a regular nanny is sick or away unexpectedly',
      'Urgent work shifts or last-minute family commitments',
    ],
    typicalRequirements: [
      'Valid National ID and clear profile photo',
      'Verified references and prior childcare experience',
    ],
  },
};
