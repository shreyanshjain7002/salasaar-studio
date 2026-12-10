import type {
  StudioProfile,
  ServiceCategory,
  Service,
  ProcessStage,
  ClientRow,
  SocialLink,
  ContactDetails,
} from '@/lib/data';

export const FALLBACK_STUDIO_PROFILE: StudioProfile = {
  id: 1,
  studio_name: 'SALASAAR STUDIO',
  founder_name: 'Hardik Sharda',
  tagline: 'Your Creative & Digital Growth Partner.',
  intro:
    'We combine creativity, strategy and digital innovation to help businesses build their digital presence, connect with audiences and grow.',
  philosophy: 'Combining creativity, innovation and business intelligence.',
  experience: '5+ Years Experience',
  established: '17 July 2026',
  reach: 'PAN-India',
  founder_photo_url: null,
  logo_url: null,
  about_content:
    'SALASAAR STUDIO is a creative and digital growth agency built to help ambitious businesses establish a cohesive, unmistakable digital presence.',
  story:
    'Founded with a focus on bridging high-craft visual storytelling with practical business systems, SALASAAR STUDIO brings cinematography, web engineering, automation, and strategic consulting under one roof.',
  vision:
    'To become the trusted creative and digital growth partner for modern businesses looking to scale with clarity and distinction.',
  mission:
    'Deliver thoughtful creative production, custom digital solutions, and structured growth systems tailored to each client’s real business goals.',
  approach_difference:
    'Rather than treating design, content, technology, and business consulting as separate silos, we align every deliverable to measurable commercial growth.',
  growth_commitment:
    'Every partnership is structured around continuous refinement — reviewing real performance, sharpening positioning, and helping brands grow sustainably.',
  contact_email: null,
  contact_phone: null,
};

export const FALLBACK_CATEGORIES: ServiceCategory[] = [
  { id: 'cat-1', name: 'Creative & Digital Marketing', display_order: 1 },
  { id: 'cat-2', name: 'Website Development & Digital Solutions', display_order: 2 },
  { id: 'cat-3', name: 'Business Automation & Management Systems', display_order: 3 },
  { id: 'cat-4', name: 'Business Consulting & Market Research', display_order: 4 },
  { id: 'cat-5', name: 'Business Growth & Expansion', display_order: 5 },
];

export const FALLBACK_SERVICES: Service[] = [
  { id: 'srv-1', category_id: 'cat-1', category: 'Creative & Digital Marketing', name: 'Professional Video Shooting & Cinematography', description: null, icon: 'video', display_order: 1, is_active: true },
  { id: 'srv-2', category_id: 'cat-1', category: 'Creative & Digital Marketing', name: 'Graphic Design & Brand Creatives', description: null, icon: 'palette', display_order: 2, is_active: true },
  { id: 'srv-3', category_id: 'cat-1', category: 'Creative & Digital Marketing', name: 'Professional Video Editing', description: null, icon: 'scissors', display_order: 3, is_active: true },
  { id: 'srv-4', category_id: 'cat-1', category: 'Creative & Digital Marketing', name: 'Social Media Management', description: null, icon: 'share2', display_order: 4, is_active: true },
  { id: 'srv-5', category_id: 'cat-1', category: 'Creative & Digital Marketing', name: 'Digital Marketing & Content Strategy', description: null, icon: 'megaphone', display_order: 5, is_active: true },

  { id: 'srv-6', category_id: 'cat-2', category: 'Website Development & Digital Solutions', name: 'Landing Page Development', description: null, icon: 'layout', display_order: 1, is_active: true },
  { id: 'srv-7', category_id: 'cat-2', category: 'Website Development & Digital Solutions', name: 'Portfolio Website Development', description: null, icon: 'briefcase', display_order: 2, is_active: true },
  { id: 'srv-8', category_id: 'cat-2', category: 'Website Development & Digital Solutions', name: 'Business Website Development', description: null, icon: 'globe', display_order: 3, is_active: true },
  { id: 'srv-9', category_id: 'cat-2', category: 'Website Development & Digital Solutions', name: 'Custom Functional Website Development', description: null, icon: 'code2', display_order: 4, is_active: true },
  { id: 'srv-10', category_id: 'cat-2', category: 'Website Development & Digital Solutions', name: 'Website Design & Development', description: null, icon: 'monitor', display_order: 5, is_active: true },

  { id: 'srv-11', category_id: 'cat-3', category: 'Business Automation & Management Systems', name: 'AI-Powered Chatbot Integration', description: null, icon: 'bot', display_order: 1, is_active: true },
  { id: 'srv-12', category_id: 'cat-3', category: 'Business Automation & Management Systems', name: 'Inventory Management Systems', description: null, icon: 'boxes', display_order: 2, is_active: true },
  { id: 'srv-13', category_id: 'cat-3', category: 'Business Automation & Management Systems', name: 'Online Reservation & Booking Systems', description: null, icon: 'calendarcheck', display_order: 3, is_active: true },
  { id: 'srv-14', category_id: 'cat-3', category: 'Business Automation & Management Systems', name: 'Business Process Automation', description: null, icon: 'workflow', display_order: 4, is_active: true },

  { id: 'srv-15', category_id: 'cat-4', category: 'Business Consulting & Market Research', name: 'One-on-One Business Consulting', description: null, icon: 'users', display_order: 1, is_active: true },
  { id: 'srv-16', category_id: 'cat-4', category: 'Business Consulting & Market Research', name: 'Market Research & Analysis', description: null, icon: 'search', display_order: 2, is_active: true },
  { id: 'srv-17', category_id: 'cat-4', category: 'Business Consulting & Market Research', name: 'Competitor Analysis', description: null, icon: 'compass', display_order: 3, is_active: true },
  { id: 'srv-18', category_id: 'cat-4', category: 'Business Consulting & Market Research', name: 'Business Strategy & Planning', description: null, icon: 'target', display_order: 4, is_active: true },
  { id: 'srv-19', category_id: 'cat-4', category: 'Business Consulting & Market Research', name: 'Marketing Strategy Consultation', description: null, icon: 'lightbulb', display_order: 5, is_active: true },

  { id: 'srv-20', category_id: 'cat-5', category: 'Business Growth & Expansion', name: 'Business Performance Review', description: null, icon: 'barchart3', display_order: 1, is_active: true },
  { id: 'srv-21', category_id: 'cat-5', category: 'Business Growth & Expansion', name: 'Growth Opportunities Analysis', description: null, icon: 'trendingup', display_order: 2, is_active: true },
  { id: 'srv-22', category_id: 'cat-5', category: 'Business Growth & Expansion', name: 'Business Expansion Planning', description: null, icon: 'map', display_order: 3, is_active: true },
  { id: 'srv-23', category_id: 'cat-5', category: 'Business Growth & Expansion', name: 'Operational Improvement Strategies', description: null, icon: 'settings2', display_order: 4, is_active: true },
  { id: 'srv-24', category_id: 'cat-5', category: 'Business Growth & Expansion', name: 'Market Expansion Analysis', description: null, icon: 'linechart', display_order: 5, is_active: true },
];

export const FALLBACK_PROCESS_STAGES: ProcessStage[] = [
  {
    id: 'stage-1',
    stage_number: 1,
    title: 'Discovery',
    description: 'Understand the business, goals, audience and requirements.',
    image_url: null,
    display_order: 1,
    is_active: true,
  },
  {
    id: 'stage-2',
    stage_number: 2,
    title: 'Strategy',
    description: 'Develop the creative and digital growth direction.',
    image_url: null,
    display_order: 2,
    is_active: true,
  },
  {
    id: 'stage-3',
    stage_number: 3,
    title: 'Creation',
    description: 'Plan, shoot, design and produce content.',
    image_url: null,
    display_order: 3,
    is_active: true,
  },
  {
    id: 'stage-4',
    stage_number: 4,
    title: 'Execution',
    description: 'Publish, manage and distribute the approved content.',
    image_url: null,
    display_order: 4,
    is_active: true,
  },
  {
    id: 'stage-5',
    stage_number: 5,
    title: 'Growth',
    description: 'Review performance, analyse results and improve the strategy.',
    image_url: null,
    display_order: 5,
    is_active: true,
  },
];

export const FALLBACK_CLIENTS: ClientRow[] = [
  { id: 'cl-1', name: 'Kalyan Medicare', slug: 'kalyan-medicare', logo_url: null, industry: null, start_date: null, description: null, is_open: true, display_order: 1, is_active: true },
  { id: 'cl-2', name: 'Gupta Industry', slug: 'gupta-industry', logo_url: null, industry: null, start_date: null, description: null, is_open: true, display_order: 2, is_active: true },
  { id: 'cl-3', name: 'Diya Enterprises', slug: 'diya-enterprises', logo_url: null, industry: null, start_date: null, description: null, is_open: false, display_order: 3, is_active: true },
  { id: 'cl-4', name: 'Argha Designer', slug: 'argha-designer', logo_url: null, industry: null, start_date: null, description: null, is_open: true, display_order: 4, is_active: true },
  { id: 'cl-5', name: 'Shree Duggar', slug: 'shree-duggar', logo_url: null, industry: null, start_date: null, description: null, is_open: false, display_order: 5, is_active: true },
  { id: 'cl-6', name: "Oriya & by Bafna's", slug: 'oriya-by-bafnas', logo_url: null, industry: null, start_date: null, description: null, is_open: true, display_order: 6, is_active: true },
  { id: 'cl-7', name: 'Raj Gharna', slug: 'raj-gharna', logo_url: null, industry: null, start_date: null, description: null, is_open: false, display_order: 7, is_active: true },
  { id: 'cl-8', name: 'Salasar Wedding Decor', slug: 'salasar-wedding-decor', logo_url: null, industry: null, start_date: null, description: null, is_open: true, display_order: 8, is_active: true },
  { id: 'cl-9', name: 'Nakhrali Restaurent', slug: 'nakhrali-restaurent', logo_url: null, industry: null, start_date: null, description: null, is_open: false, display_order: 9, is_active: true },
  { id: 'cl-10', name: 'IS AD', slug: 'is-ad', logo_url: null, industry: null, start_date: null, description: null, is_open: true, display_order: 10, is_active: true },
];

export const FALLBACK_SOCIAL_LINKS: SocialLink[] = [
  { platform: 'instagram', label: 'Instagram', url: null, icon: 'instagram', is_active: true, display_order: 1 },
  { platform: 'whatsapp', label: 'WhatsApp', url: null, icon: 'whatsapp', is_active: true, display_order: 2 },
  { platform: 'facebook', label: 'Facebook', url: null, icon: 'facebook', is_active: true, display_order: 3 },
  { platform: 'youtube', label: 'YouTube', url: null, icon: 'youtube', is_active: true, display_order: 4 },
];

export const FALLBACK_CONTACT_DETAILS: ContactDetails = {
  contact_name: 'Hardik Sharda',
  phone: '',
  email: '',
  whatsapp_url: null,
};
