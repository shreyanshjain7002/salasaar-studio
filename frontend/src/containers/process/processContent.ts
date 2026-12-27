export const PROCESS_PALETTE = {
  deepCrimson: '#4A0D16',
  royalBurgundy: '#710F1B',
  midnightMaroon: '#180609',
  antiqueGold: '#D4A63D',
  champagneGold: '#F3CD75',
  warmIvory: '#F5EBDD',
} as const;

export type IslandShapeKind =
  | 'circle'
  | 'octagon'
  | 'roundedRect'
  | 'hexagon'
  | 'multiLevelCircle';

export interface ProcessIslandSpec {
  stageNumber: number;
  numberLabel: string;
  id: string;
  title: string;
  shape: IslandShapeKind;
  shapeLabel: string;
  headline: string;
  description: string;
  imagePath: string;
  activities: readonly string[];
  visualElements: readonly string[];
}

/**
 * Exact finalized 5-stage content for Container 04 — OUR PROCESS.
 */
export const PROCESS_ISLANDS: readonly ProcessIslandSpec[] = [
  {
    stageNumber: 1,
    numberLabel: '01',
    id: 'discovery',
    title: 'DISCOVERY',
    shape: 'circle',
    shapeLabel: 'Circular Sanctuary Platform',
    headline: 'Every great journey starts with an idea.',
    description:
      'We begin by understanding our clients, their business, their vision and their objectives. We identify their requirements and explore opportunities to create the right solution.',
    imagePath: '/assets/process/discovery.webp',
    activities: [
      'Client consultation',
      'Requirement gathering',
      'Understanding business goals',
      'Identifying challenges',
    ],
    visualElements: [
      'Glowing golden lightbulb',
      'Client brief documents',
      'Floating idea illustrations',
      'Project requirement interface',
    ],
  },
  {
    stageNumber: 2,
    numberLabel: '02',
    id: 'strategy-planning',
    title: 'STRATEGY & PLANNING',
    shape: 'octagon',
    shapeLabel: 'Octagonal Strategy Platform',
    headline: 'Planning today. Building tomorrow.',
    description:
      "We develop a clear roadmap based on the client's requirements. Our planning process establishes the direction, priorities and strategy needed to achieve the desired outcome.",
    imagePath: '/assets/process/strategy.webp',
    activities: [
      'Market research',
      'Project planning',
      'Technology selection',
      'Creative direction',
    ],
    visualElements: [
      'Chess-inspired strategy sculpture',
      'Planning dashboard',
      'Roadmap hologram',
      'Research and analytics visuals',
    ],
  },
  {
    stageNumber: 3,
    numberLabel: '03',
    id: 'design-development',
    title: 'DESIGN & DEVELOPMENT',
    shape: 'roundedRect',
    shapeLabel: 'Rounded Rectangular Studio Platform',
    headline: 'Turning imagination into reality.',
    description:
      "This is where ideas become tangible experiences. We combine creative design, modern technology and development to build solutions that reflect the client's vision.",
    imagePath: '/assets/process/design-development.webp',
    activities: [
      'UI/UX design',
      'Website development',
      'Branding and creative design',
      'Digital solution development',
    ],
    visualElements: [
      'Premium workstation',
      'Website interface previews',
      'Creative design displays',
      'Digital development screens',
    ],
  },
  {
    stageNumber: 4,
    numberLabel: '04',
    id: 'testing-refinement',
    title: 'TESTING & REFINEMENT',
    shape: 'hexagon',
    shapeLabel: 'Hexagonal Precision Platform',
    headline: 'Excellence is in the details.',
    description:
      'Before delivery, we review the project carefully, test its functionality and refine the experience to ensure it meets the defined requirements.',
    imagePath: '/assets/process/testing-refinement.webp',
    activities: [
      'Functionality testing',
      'Performance checks',
      'Bug identification',
      'Final refinements',
    ],
    visualElements: [
      'Golden quality-control shield',
      'Quality inspection interface',
      'Performance charts',
      'Digital checklist',
    ],
  },
  {
    stageNumber: 5,
    numberLabel: '05',
    id: 'launch-growth',
    title: 'LAUNCH & GROWTH',
    shape: 'multiLevelCircle',
    shapeLabel: 'Multi-Level Circular Launchpad',
    headline: 'Launching ideas. Creating impact.',
    description:
      "Once everything is ready, we deliver the final project. Our journey doesn't necessarily end at launch; we believe in continuous improvement and helping projects grow.",
    imagePath: '/assets/process/launch-growth.webp',
    activities: [
      'Final delivery',
      'Project deployment',
      'Client handover',
      'Future improvements',
    ],
    visualElements: [
      'Golden rocket sculpture',
      'Growth analytics',
      'Launch visualisation',
      'Digital success indicators',
    ],
  },
] as const;
