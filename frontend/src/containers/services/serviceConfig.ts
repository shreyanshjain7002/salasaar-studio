export interface ServiceDisplayAsset {
  displayNumber: string;
  categoryKey: string;
  shortTitle: string;
  categoryDescription: string;
}

export const SERVICE_DISPLAY_ASSETS: readonly ServiceDisplayAsset[] = [
  {
    displayNumber: '01',
    categoryKey: 'cat-1',
    shortTitle: 'Creative & Digital Marketing',
    categoryDescription:
      'High-craft cinematography, cohesive brand visuals and strategic digital marketing designed to capture attention and elevate brand presence.',
  },
  {
    displayNumber: '02',
    categoryKey: 'cat-2',
    shortTitle: 'Website Development',
    categoryDescription:
      'Modern, responsive websites and custom digital platforms engineered for visual authority, speed and measurable client conversion.',
  },
  {
    displayNumber: '03',
    categoryKey: 'cat-3',
    shortTitle: 'Business Automation',
    categoryDescription:
      'Intelligent workflows, AI-assisted customer engagement and management systems that streamline daily operations effortlessly.',
  },
  {
    displayNumber: '04',
    categoryKey: 'cat-4',
    shortTitle: 'Business Consulting',
    categoryDescription:
      'Actionable market research, competitor intelligence and structured strategic guidance built around real business objectives.',
  },
  {
    displayNumber: '05',
    categoryKey: 'cat-5',
    shortTitle: 'Business Growth',
    categoryDescription:
      'Continuous performance review, operational refinement and market expansion planning to help ambitious brands scale sustainably.',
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
