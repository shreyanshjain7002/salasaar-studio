import type {
  ClientRow,
  ClientProfile,
  ClientProject,
  TimelineRow,
  StudioReel,
  StudioMetric,
  AchievementVideo,
  SocialLink,
  ContactDetails,
} from '@/lib/data';

export const FALLBACK_CLIENTS: ClientRow[] = [
  { id: 'cl-1', name: 'Kalyan Medicare', slug: 'kalyan-medicare', logo_url: null, industry: null, start_date: null, description: null, is_open: true, display_order: 1, is_active: true },
  { id: 'cl-2', name: 'Gupta Industries', slug: 'gupta-industries', logo_url: null, industry: null, start_date: null, description: null, is_open: true, display_order: 2, is_active: true },
  { id: 'cl-3', name: 'Diya Enterprises', slug: 'diya-enterprises', logo_url: null, industry: null, start_date: null, description: null, is_open: true, display_order: 3, is_active: true },
  { id: 'cl-4', name: 'Argha Designers', slug: 'argha-designers', logo_url: null, industry: null, start_date: null, description: null, is_open: true, display_order: 4, is_active: true },
  { id: 'cl-5', name: 'Shree Duggar', slug: 'shree-duggar', logo_url: null, industry: null, start_date: null, description: null, is_open: true, display_order: 5, is_active: true },
  { id: 'cl-6', name: "Osiya by Bafna's", slug: 'osiya-by-bafnas', logo_url: null, industry: null, start_date: null, description: null, is_open: true, display_order: 6, is_active: true },
  { id: 'cl-7', name: 'Rajgharana', slug: 'rajgharana', logo_url: null, industry: null, start_date: null, description: null, is_open: true, display_order: 7, is_active: true },
  { id: 'cl-8', name: 'Salasar Wedding Decor', slug: 'salasar-wedding-decor', logo_url: null, industry: null, start_date: null, description: null, is_open: true, display_order: 8, is_active: true },
  { id: 'cl-9', name: 'Nakhrali Restaurant', slug: 'nakhrali-restaurant', logo_url: null, industry: null, start_date: null, description: null, is_open: true, display_order: 9, is_active: true },
  { id: 'cl-10', name: '15 AD', slug: '15-ad', logo_url: null, industry: null, start_date: null, description: null, is_open: true, display_order: 10, is_active: true },
];

/**
 * Verified behind-the-scenes reels migrated from original project records
 * and stored locally inside `public/media/growth-reels/`.
 */
export const FALLBACK_STUDIO_REELS: StudioReel[] = [
  {
    id: 'ba347df2-8e92-40ad-a473-65d8d2cb7f06',
    title: 'Behind The Scenes – Episode 01',
    description: 'A glimpse into the creative process at SALASAR Studio.',
    project_reference: 'Studio Production',
    thumbnail_url: '/media/growth-reels/reel-01-poster.webp',
    video_url: '/media/growth-reels/reel-01.mp4',
    display_order: 1,
    is_active: true,
  },
  {
    id: '1f577e29-3eea-4603-9fbd-70b876bb77d3',
    title: 'Behind The Scenes – Creative Production',
    description:
      'A closer look at the creativity, planning and teamwork that bring every SALASAR Studio project to life.',
    project_reference: 'Creative Production',
    thumbnail_url: '/media/growth-reels/reel-02-poster.webp',
    video_url: '/media/growth-reels/reel-02.mp4',
    display_order: 2,
    is_active: true,
  },
  {
    id: '7c1a3ef8-1f2b-4ed7-beda-519f87896c5c',
    title: 'Behind The Scenes – The Final Vision',
    description:
      'From the initial setup to the final frame, explore the dedication and creative effort behind our finished work.',
    project_reference: 'Studio Production',
    thumbnail_url: '/media/growth-reels/reel-03-poster.webp',
    video_url: '/media/growth-reels/reel-03.mp4',
    display_order: 3,
    is_active: true,
  },
];

export const FALLBACK_CLIENT_PROFILES: ClientProfile[] = [];
export const FALLBACK_CLIENT_PROJECTS: ClientProject[] = [];
export const FALLBACK_PROJECT_TIMELINES: Array<TimelineRow & { client_id: string }> = [];
export const FALLBACK_STUDIO_METRICS: StudioMetric[] = [];
export const FALLBACK_ACHIEVEMENT_VIDEOS: AchievementVideo[] = [];

export const FALLBACK_SOCIAL_LINKS: SocialLink[] = [
  {
    id: 'social-instagram',
    platform: 'instagram',
    label: 'Instagram',
    url: 'https://www.instagram.com/salasar.studio?lqvp=ZWl0Y3U2OTBybjJr&utm_source=qr',
    icon: 'instagram',
    is_active: true,
    display_order: 1,
  },
  {
    id: 'social-facebook',
    platform: 'facebook',
    label: 'Facebook',
    url: 'https://www.facebook.com/share/1Ctav3Aenj/',
    icon: 'facebook',
    is_active: true,
    display_order: 2,
  },
  {
    id: 'social-youtube',
    platform: 'youtube',
    label: 'YouTube',
    url: 'https://youtube.com/@salasar.studio?si=_furqwtXGEWlOSlo',
    icon: 'youtube',
    is_active: true,
    display_order: 3,
  },
  {
    id: 'social-whatsapp',
    platform: 'whatsapp',
    label: 'WhatsApp',
    url: 'https://wa.me/qr/ZU5ATZKH4ZBCA1?s=p',
    icon: 'whatsapp',
    is_active: true,
    display_order: 4,
  },
];

export const FALLBACK_CONTACT_DETAILS: ContactDetails = {
  id: '1',
  contact_name: 'Hardik Sharda',
  phone: '+91 9636166041',
  email: 'salasar.studioo@gmail.com',
  whatsapp_url: 'https://wa.me/qr/ZU5ATZKH4ZBCA1?s=p',
};

export const FALLBACK_SITE_SETTINGS: Record<string, string> = {
  contact_name: 'Hardik Sharda',
  contact_phone: '+91 9636166041',
  contact_email: 'salasar.studioo@gmail.com',
  logo_url: '',
  theme_settings:
    '{"palette":"royal-crimson-gold","crimson":"#4A0D16","burgundy":"#710F1B","maroon":"#180609","gold":"#D4A63D","champagne":"#F3CD75","ivory":"#F5EBDD"}',
};
