/** The seven containers in the yard. Numbers and colours match the ones painted in the film. */
export const SECTIONS = [
  { id: 'studio', number: '01', label: 'The Studio', color: '#A3121D' },
  { id: 'services', number: '02', label: 'Our Services', color: '#1D3F86' },
  { id: 'work', number: '03', label: 'Our Work', color: '#0F5F4C' },
  { id: 'process', number: '04', label: 'Our Process', color: '#A86E0C' },
  { id: 'clients', number: '05', label: 'Our Clients', color: '#4A2A7A' },
  { id: 'hub', number: '06', label: 'Studio Hub', color: '#B0410F' },
  { id: 'contact', number: '07', label: 'Connect With Us', color: '#861545' },
] as const;

export type SectionId = (typeof SECTIONS)[number]['id'];
