import { Video,  Palette,
  Scissors,  Share2,
  Megaphone,  Layout,
  Briefcase,  Globe,
  Code2,  Monitor,
  Bot,  Boxes,
  CalendarCheck,  Workflow,
  Users,  Search,
  Compass,  Target,
  Lightbulb,  BarChart3,
  TrendingUp,  Map as MapIcon,
  Settings2,  LineChart,
  Layers,
} from 'lucide-react';

export interface ServiceDisplayAsset {
  displayNumber: string;
  categoryKey: string;
  shortTitle: string;
  categoryDescription: string;
  imagePath: string;
  accent: {
    plinth: string;
    trim: string;
    halo: string;
  };
}

/**
 * Centralized Container 02 — Our Services asset & display configuration.
 * These URLs map directly to files in `public/assets/services/`.
 * Keep the filenames exactly as listed when replacing the artwork.
 */
export const SERVICE_DISPLAY_ASSETS: readonly ServiceDisplayAsset[] = [
  {
    displayNumber: '01',
    categoryKey: 'cat-1',
    shortTitle: 'Creative & Digital Marketing',
    categoryDescription:
      'High-craft cinematography, cohesive brand visuals and strategic digital marketing designed to capture attention and elevate brand presence.',
    imagePath: '/assets/services/Our Service 1.png',
    accent: { plinth: '#5C0D18', trim: '#E6BD6A', halo: '#FFCB7D' },
  },
  {
    displayNumber: '02',
    categoryKey: 'cat-2',
    shortTitle: 'Website Development',
    categoryDescription:
      'Modern, responsive websites and custom digital platforms engineered for visual authority, speed and measurable client conversion.',
    imagePath: '/assets/services/Our Service 2.png',
    accent: { plinth: '#4A0D16', trim: '#D4A63D', halo: '#F3CD75' },
  },
  {
    displayNumber: '03',
    categoryKey: 'cat-3',
    shortTitle: 'Business Automation',
    categoryDescription:
      'Intelligent workflows, AI-assisted customer engagement and management systems that streamline daily operations effortlessly.',
    imagePath: '/assets/services/Our Service 3.png',
    accent: { plinth: '#630E1A', trim: '#F3CD75', halo: '#FFD285' },
  },
  {
    displayNumber: '04',
    categoryKey: 'cat-4',
    shortTitle: 'Business Consulting',
    categoryDescription:
      'Actionable market research, competitor intelligence and structured strategic guidance built around real business objectives.',
    imagePath: '/assets/services/Our Service 4.png',
    accent: { plinth: '#4A0D16', trim: '#D4A63D', halo: '#F3CD75' },
  },
  {
    displayNumber: '05',
    categoryKey: 'cat-5',
    shortTitle: 'Business Growth',
    categoryDescription:
      'Continuous performance review, operational refinement and market expansion planning to help ambitious brands scale sustainably.',
    imagePath: '/assets/services/Our Service 5.png',
    accent: { plinth: '#5C0D18', trim: '#E6BD6A', halo: '#FFCB7D' },
  },
] as const;

const SERVICE_FALLBACK_SUMMARIES: Record<string, string> = {
  'video shooting & cinematography': 'Cinematic brand films, commercial shoots and visual storytelling.',
  'graphic design & brand creatives': 'Cohesive identity assets, campaign creatives and luxury visual collateral.',
  'video editing': 'Precision pacing, colour grading and polished post-production delivery.',
  'social media management': 'Consistent multi-platform publishing, curation and audience engagement.',
  'digital marketing & content strategy': 'Targeted campaigns and content roadmaps aligned with brand growth.',
  'landing page': 'Focused, high-converting campaign pages crafted for clarity and speed.',
  'portfolio website': 'Editorial showcase websites presenting craft, credentials and work.',
  'business website': 'Complete corporate web presence built for credibility and lead capture.',
  'custom functional website': 'Tailored interactive web applications engineered around specific workflows.',
  'website design & development': 'End-to-end UI/UX design, engineering and responsive deployment.',
  'ai chatbot integration': 'Automated 24/7 client inquiry handling and smart lead qualification.',
  'inventory management': 'Structured stock visibility, tracking and streamlined operational control.',
  'online reservation & booking': 'Frictionless scheduling and appointment confirmation experiences.',
  'business process automation': 'Connected workflows that reduce manual repetition and improve reliability.',
  'one-on-one consulting': 'Direct advisory sessions addressing brand, product and growth decisions.',
  'market research & analysis': 'Audience insights and category data supporting confident positioning.',
  'competitor analysis': 'Structured benchmarking to identify differentiation and market gaps.',
  'business strategy & planning': 'Clear multi-stage roadmaps translating vision into prioritized execution.',
  'marketing strategy consultation': 'Channel planning and messaging direction for stronger campaign returns.',
  'performance review': 'Data-backed evaluation of digital assets, funnels and active initiatives.',
  'growth opportunities': 'Identification of untapped revenue channels and high-leverage improvements.',
  'expansion planning': 'Structured preparation for scaling into new offerings or territories.',
  'operational improvement': 'Refining internal systems and delivery pipelines for greater efficiency.',
  'market expansion analysis': 'Feasibility and demand assessment guiding disciplined market entry.',
};

/**
 * Returns the database description when present, falling back to a concise descriptive line
 * only when the service record has no stored description.
 */
export function getServiceRowDescription(serviceName: string, storedDescription: string | null | undefined): string | null {
  const trimmed = storedDescription?.trim();
  if (trimmed) return trimmed;
  return SERVICE_FALLBACK_SUMMARIES[serviceName.trim().toLowerCase()] ?? null;
}

export function getServiceDisplayAsset(index: number): ServiceDisplayAsset {
  const safeIdx = ((index % SERVICE_DISPLAY_ASSETS.length) + SERVICE_DISPLAY_ASSETS.length) % SERVICE_DISPLAY_ASSETS.length;
  return SERVICE_DISPLAY_ASSETS[safeIdx];
}

export const SERVICE_ICONS: Record<string, typeof Layers> = {
  video: Video,
  palette: Palette,
  scissors: Scissors,
  share2: Share2,
  megaphone: Megaphone,
  layout: Layout,
  briefcase: Briefcase,
  globe: Globe,
  code2: Code2,
  monitor: Monitor,
  bot: Bot,
  boxes: Boxes,
  calendarcheck: CalendarCheck,
  workflow: Workflow,
  users: Users,
  search: Search,
  compass: Compass,
  target: Target,
  lightbulb: Lightbulb,
  barchart3: BarChart3,
  trendingup: TrendingUp,
  map: MapIcon,
  settings2: Settings2,
  linechart: LineChart,
};
