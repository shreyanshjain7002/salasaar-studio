export const ROYAL_PALETTE = {
  deepCrimson: '#4A0D16',
  royalBurgundy: '#710F1B',
  antiqueGold: '#D4A63D',
  champagneGold: '#F3CD75',
  warmIvory: '#F5EBDD',
  midnightMaroon: '#180609',
} as const;

export const FOUNDER_PORTRAIT_PATH = '/assets/founder-hardik-sharda.webp';

export const STUDIO_MAIN_CONTENT = {
  identityLabel: 'SALASAR STUDIO',
  headline: 'WE ARE YOUR CREATIVE & DIGITAL GROWTH PARTNER.',
  description:
    'We help businesses build a strong digital presence, connect with their target audience, and grow through creative marketing, technology, and strategic business solutions.',
  statement:
    'Our goal is to combine creativity, innovation, and business intelligence to deliver solutions that create real value.',
  features: ['Creativity', 'Innovation', 'Business Intelligence'] as const,
  ctaLabel: 'EXPLORE OUR STORY',
  ctaSubtext: 'Discover the people, purpose, and vision behind SALASAR Studio.',
} as const;

export const OUR_STORY_CONTENT = {
  founder: {
    id: 'founder',
    chapter: '01',
    navLabel: 'The Founder',
    eyebrow: 'ABOUT THE FOUNDER',
    name: 'Hardik Sharda',
    designation: 'Founder & CEO & Creative Director',
    paragraphs: [
      'With 5+ years of experience, Hardik Sharda specializes in creative design, cinematic production, digital solutions, and brand management.',
      'His vision is to make SALASAR Studio a symbol of creative excellence, innovation, and premium brand experiences.',
    ],
  },
  aboutUs: {
    id: 'about',
    chapter: '02',
    navLabel: 'About Us',
    eyebrow: 'WHO WE ARE',
    heading: 'ABOUT SALASAR STUDIO',
    lead: 'We Are Your Creative & Digital Growth Partner.',
    paragraphs: [
      'We help businesses build a strong digital presence, connect with their target audience, and grow through creative marketing, technology, and strategic business solutions.',
      'Our goal is to combine creativity, innovation, and business intelligence to deliver solutions that create real value.',
    ],
  },
  beginning: {
    id: 'beginning',
    chapter: '03',
    navLabel: 'Our Beginning',
    eyebrow: 'OFFICIAL ESTABLISHMENT',
    heading: 'THE BEGINNING OF OUR JOURNEY',
    date: '17 JULY 2026',
    dateSubtitle: 'The day SALASAR Studio was established.',
    statement:
      'A vision to bring creativity, technology, and strategic thinking together to help businesses build distinctive identities, create meaningful brand experiences, and achieve long-term growth.',
  },
  purpose: {
    id: 'purpose',
    chapter: '04',
    navLabel: 'Why We Exist',
    eyebrow: 'OUR PURPOSE',
    heading: 'WHY SALASAR STUDIO WAS CREATED',
    paragraphs: [
      'SALASAR Studio was established with a vision to bring creativity, technology, and strategic thinking together under one roof.',
      'It aims to help businesses move beyond an ordinary digital presence by building distinctive identities, creating meaningful brand experiences, and developing solutions that support long-term growth.',
      'More than a creative studio, SALASAR Studio aspires to become a trusted growth partner for businesses through innovation, quality, and creative excellence.',
    ],
  },
  vision: {
    id: 'vision',
    chapter: '05',
    navLabel: 'Our Vision',
    eyebrow: 'LOOKING AHEAD',
    heading: 'OUR VISION',
    headline:
      'To make SALASAR Studio a symbol of creative excellence, innovation, and premium brand experiences.',
    supporting:
      'We aspire to build a studio where creativity meets technology and strategic thinking, delivering work that creates lasting value for businesses.',
  },
} as const;
