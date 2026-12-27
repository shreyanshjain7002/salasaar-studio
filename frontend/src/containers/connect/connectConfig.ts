import type { ContactDetails, SocialLink } from '@/lib/data';

export type ConnectBlockId = 'instagram' | 'whatsapp' | 'facebook' | 'youtube' | 'contact';

export interface ConnectBlockConfig {
  id: ConnectBlockId;
  label: string;
  url: string | null;
  isContact?: boolean;
}

export const CONNECT_TYPOGRAPHY = {
  brand: 'SALASAAR STUDIO',
  heading: 'CONNECT WITH US',
  bottomHeadline: 'GOOD IDEAS DESERVE GREAT EXECUTION.',
  bottomSubtext: "Let's turn your vision into something unforgettable.",
} as const;

export const DEFAULT_CONNECT_CONTACT = {
  contact_name: 'Hardik Sharda',
  phone: '+91 9636166041',
  email: 'salasar.studioo@gmail.com',
  whatsapp_url: 'https://wa.me/qr/ZU5ATZKH4ZBCA1?s=p' as string | null,
} as const;

export const DEFAULT_SOCIAL_URLS: Record<Exclude<ConnectBlockId, 'contact'>, string | null> = {
  instagram: 'https://www.instagram.com/salasar.studio?lqvp=ZWl0Y3U2OTBybjJr&utm_source=qr',
  whatsapp: 'https://wa.me/qr/ZU5ATZKH4ZBCA1?s=p',
  facebook: 'https://www.facebook.com/share/1Ctav3Aenj/',
  youtube: 'https://youtube.com/@salasar.studio?si=_furqwtXGEWlOSlo',
};

/**
 * Resolves live contact details from Local Admin while preserving the approved
 * defaults whenever stored records are blank. The approved WhatsApp URL is supplied as a default.
 */
export function resolveConnectContact(contact: ContactDetails): ContactDetails {
  return {
    id: contact.id,
    contact_name: contact.contact_name?.trim() || DEFAULT_CONNECT_CONTACT.contact_name,
    phone: contact.phone?.trim() || DEFAULT_CONNECT_CONTACT.phone,
    email: contact.email?.trim() || DEFAULT_CONNECT_CONTACT.email,
    whatsapp_url: contact.whatsapp_url?.trim() || DEFAULT_CONNECT_CONTACT.whatsapp_url,
  };
}

/**
 * Builds the ordered 5 app blocks (Instagram, WhatsApp, Facebook, YouTube, Contact),
 * preferring non-empty stored URLs and falling back to the approved default URLs.
 */
export function resolveConnectBlocks(
  socialLinks: SocialLink[],
  contact: ContactDetails,
): ConnectBlockConfig[] {
  const byPlatform = new Map<string, SocialLink>();
  socialLinks
    .filter((l) => l.is_active !== false)
    .forEach((l) => byPlatform.set(l.platform.toLowerCase(), l));

  const getUrl = (platform: Exclude<ConnectBlockId, 'contact'>): string | null => {
    const row = byPlatform.get(platform);
    const liveUrl = row?.url?.trim();
    if (liveUrl) return liveUrl;
    if (platform === 'whatsapp' && contact.whatsapp_url?.trim()) {
      return contact.whatsapp_url.trim();
    }
    return DEFAULT_SOCIAL_URLS[platform];
  };

  return [
    {
      id: 'instagram',
      label: byPlatform.get('instagram')?.label || 'Instagram',
      url: getUrl('instagram'),
    },
    {
      id: 'whatsapp',
      label: byPlatform.get('whatsapp')?.label || 'WhatsApp',
      url: getUrl('whatsapp'),
    },
    {
      id: 'facebook',
      label: byPlatform.get('facebook')?.label || 'Facebook',
      url: getUrl('facebook'),
    },
    {
      id: 'youtube',
      label: byPlatform.get('youtube')?.label || 'YouTube',
      url: getUrl('youtube'),
    },
    {
      id: 'contact',
      label: 'Contact',
      url: null,
      isContact: true,
    },
  ];
}