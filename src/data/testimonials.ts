export interface TestimonialItem {
  quote: string;
  name: string;
  role: string;
  area: string;
  photo: string;
  alt?: string;
}

export const TESTIMONIALS: TestimonialItem[] = [
  {
    quote:
      "Nobody really tells you how much changes after giving birth! Everyone is excited about the baby, but sometimes you also need someone to check on mum. Between breastfeeding, sleepless nights and recovering, it can be overwhelming. I love the idea of having a platform that also considers the mother's wellbeing.",
    name: 'Najjuma Jacinta',
    role: 'New mother',
    area: 'Kampala',
    photo: '/assets/aistudio/istockphoto-472372818-612x612_2f3b0cfb.jpg',
    alt: 'Mother looking affectionately at her baby in a red zip jacket',
  },
  {
    quote:
      'My biggest challenge is balancing everything. There is work, home, appointments and now a baby on the way. Sometimes you genuinely forget things because there is just too much going on. Having support I can access digitally is something I find very useful.',
    name: 'Nakabirwa Angella',
    role: 'Working mother',
    area: 'Kampala',
    photo: '/assets/aistudio/pexels-king-shooter-664873673-37529274_6dcee5da.jpg',
    alt: 'Mother smiling warmly while seated and holding her baby on her lap',
  },
  {
    quote:
      'I thought breastfeeding would just come naturally, but there are so many things you learn along the way. Some days are easy, other days you have questions. Mothers need support during this stage because taking care of a newborn is not always as straightforward as people make it look.',
    name: 'Mbajja Mariam',
    role: 'Mother of a newborn',
    area: 'Kampala',
    photo: '/assets/aistudio/pexels-valdansmedia-27499884_14cbc7e3.jpg',
    alt: 'Mother smiling gently while holding her baby dressed in a peach hooded outfit',
  },
];
