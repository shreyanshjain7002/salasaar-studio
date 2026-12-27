import { ArrowRight, Facebook, Instagram, MessageCircle, MessageSquare, Youtube } from 'lucide-react';
import type { ConnectBlockConfig, ConnectBlockId } from './connectConfig';

const ICONS: Record<ConnectBlockId, typeof Instagram> = {
  instagram: Instagram,
  whatsapp: MessageCircle,
  facebook: Facebook,
  youtube: Youtube,
  contact: MessageSquare,
};

/** Phone layout of the Connect section: the same five links as the 3D blocks, one tap each. */
export function ConnectList({
  blocks,
  onActivate,
}: {
  blocks: ConnectBlockConfig[];
  onActivate: (block: ConnectBlockConfig) => void;
}) {
  return (
    <div className="yard-sky no-scrollbar h-full overflow-y-auto">
      <ul className="min-h-full space-y-3 bg-[#180609]/70 px-5 pb-32 pt-44">
        {blocks.map((block) => {
          const Icon = ICONS[block.id];
          return (
            <li key={block.id}>
              <button
                type="button"
                onClick={() => onActivate(block)}
                className="focus-ring flex min-h-[60px] w-full items-center gap-4 rounded-sm border border-[#D4A63D]/45 bg-[#2B070E] px-4 text-left"
              >
                <Icon size={22} className="text-[#F3CD75]" aria-hidden="true" />
                <span className="flex-1 text-base text-[#F5EBDD]">
                  {block.isContact ? 'Tell us about your project' : block.label}
                </span>
                <ArrowRight size={18} className="text-[#D4A63D]" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
