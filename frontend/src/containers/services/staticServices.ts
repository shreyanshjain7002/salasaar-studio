/**
 * Container 02 — Work & Services (Finalized Static Frontend Catalog)
 *
 * All 5 service categories and 24 finalized SALASAR Studio services are static
 * frontend content and work completely independently of Neon PostgreSQL or backend APIs.
 */

export interface ServiceCategory {
  id: string;
  name: string;
  display_order: number;
}

export interface Service {
  id: string;
  category_id: string;
  category?: string | null;
  name: string;
  description: string | null;
  icon?: string | null;
  display_order: number;
  is_active?: boolean;
}

export const STATIC_SERVICE_CATEGORIES: ServiceCategory[] = [
  { id: 'cat-1', name: 'Creative & Digital Marketing', display_order: 1 },
  { id: 'cat-2', name: 'Website Development & Digital Solutions', display_order: 2 },
  { id: 'cat-3', name: 'Business Automation & Management Systems', display_order: 3 },
  { id: 'cat-4', name: 'Business Consulting & Market Research', display_order: 4 },
  { id: 'cat-5', name: 'Business Growth & Expansion', display_order: 5 },
];

export const STATIC_SERVICES: Service[] = [
  { id: 'srv-1', category_id: 'cat-1', category: 'Creative & Digital Marketing', name: 'Video Shooting & Cinematography', description: null, icon: 'video', display_order: 1, is_active: true },
  { id: 'srv-2', category_id: 'cat-1', category: 'Creative & Digital Marketing', name: 'Graphic Design & Brand Creatives', description: null, icon: 'palette', display_order: 2, is_active: true },
  { id: 'srv-3', category_id: 'cat-1', category: 'Creative & Digital Marketing', name: 'Video Editing', description: null, icon: 'scissors', display_order: 3, is_active: true },
  { id: 'srv-4', category_id: 'cat-1', category: 'Creative & Digital Marketing', name: 'Social Media Management', description: null, icon: 'share2', display_order: 4, is_active: true },
  { id: 'srv-5', category_id: 'cat-1', category: 'Creative & Digital Marketing', name: 'Digital Marketing & Content Strategy', description: null, icon: 'megaphone', display_order: 5, is_active: true },

  { id: 'srv-6', category_id: 'cat-2', category: 'Website Development & Digital Solutions', name: 'Landing Page', description: null, icon: 'layout', display_order: 1, is_active: true },
  { id: 'srv-7', category_id: 'cat-2', category: 'Website Development & Digital Solutions', name: 'Portfolio Website', description: null, icon: 'briefcase', display_order: 2, is_active: true },
  { id: 'srv-8', category_id: 'cat-2', category: 'Website Development & Digital Solutions', name: 'Business Website', description: null, icon: 'globe', display_order: 3, is_active: true },
  { id: 'srv-9', category_id: 'cat-2', category: 'Website Development & Digital Solutions', name: 'Custom Functional Website', description: null, icon: 'code2', display_order: 4, is_active: true },
  { id: 'srv-10', category_id: 'cat-2', category: 'Website Development & Digital Solutions', name: 'Website Design & Development', description: null, icon: 'monitor', display_order: 5, is_active: true },

  { id: 'srv-11', category_id: 'cat-3', category: 'Business Automation & Management Systems', name: 'AI Chatbot Integration', description: null, icon: 'bot', display_order: 1, is_active: true },
  { id: 'srv-12', category_id: 'cat-3', category: 'Business Automation & Management Systems', name: 'Inventory Management', description: null, icon: 'boxes', display_order: 2, is_active: true },
  { id: 'srv-13', category_id: 'cat-3', category: 'Business Automation & Management Systems', name: 'Online Reservation & Booking', description: null, icon: 'calendarcheck', display_order: 3, is_active: true },
  { id: 'srv-14', category_id: 'cat-3', category: 'Business Automation & Management Systems', name: 'Business Process Automation', description: null, icon: 'workflow', display_order: 4, is_active: true },

  { id: 'srv-15', category_id: 'cat-4', category: 'Business Consulting & Market Research', name: 'One-on-One Consulting', description: null, icon: 'users', display_order: 1, is_active: true },
  { id: 'srv-16', category_id: 'cat-4', category: 'Business Consulting & Market Research', name: 'Market Research & Analysis', description: null, icon: 'search', display_order: 2, is_active: true },
  { id: 'srv-17', category_id: 'cat-4', category: 'Business Consulting & Market Research', name: 'Competitor Analysis', description: null, icon: 'compass', display_order: 3, is_active: true },
  { id: 'srv-18', category_id: 'cat-4', category: 'Business Consulting & Market Research', name: 'Business Strategy & Planning', description: null, icon: 'target', display_order: 4, is_active: true },
  { id: 'srv-19', category_id: 'cat-4', category: 'Business Consulting & Market Research', name: 'Marketing Strategy Consultation', description: null, icon: 'lightbulb', display_order: 5, is_active: true },

  { id: 'srv-20', category_id: 'cat-5', category: 'Business Growth & Expansion', name: 'Performance Review', description: null, icon: 'barchart3', display_order: 1, is_active: true },
  { id: 'srv-21', category_id: 'cat-5', category: 'Business Growth & Expansion', name: 'Growth Opportunities', description: null, icon: 'trendingup', display_order: 2, is_active: true },
  { id: 'srv-22', category_id: 'cat-5', category: 'Business Growth & Expansion', name: 'Expansion Planning', description: null, icon: 'map', display_order: 3, is_active: true },
  { id: 'srv-23', category_id: 'cat-5', category: 'Business Growth & Expansion', name: 'Operational Improvement', description: null, icon: 'settings2', display_order: 4, is_active: true },
  { id: 'srv-24', category_id: 'cat-5', category: 'Business Growth & Expansion', name: 'Market Expansion Analysis', description: null, icon: 'linechart', display_order: 5, is_active: true },
];
