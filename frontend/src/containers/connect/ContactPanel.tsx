import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Copy, Mail, Phone, User, X } from 'lucide-react';
import type { ContactDetails } from '@/lib/data';

interface ContactPanelProps {
  contact: ContactDetails;
  reducedMotion: boolean;
  onClose: () => void;
}

/**
 * Dedicated Contact Panel opened by clicking the 3D Contact App Block.
 * Provides direct Call and Email actions without inventing missing email addresses.
 */
export function ContactPanel({ contact, reducedMotion, onClose }: ContactPanelProps) {
  const [copied, setCopied] = useState(false);

  const phoneNumber = contact.phone?.trim() || '+91 9636166041';
  const phoneClean = phoneNumber.replace(/\s+/g, '');
  // Keep the canonical Container 07 contact email consistent with Neon contact_details.
  const emailAddress = contact.email?.trim() || 'salasar.studioo@gmail.com';

  const handleCopyPhone = () => {
    navigator.clipboard?.writeText(phoneNumber).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <motion.div
      className="fixed inset-0 z-[85] flex items-center justify-center p-4 sm:p-6 bg-[#100409]/82 backdrop-blur-md"
      initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      role="dialog"
      aria-modal="true"
      aria-label="Direct Contact — SALASAAR STUDIO"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        className="relative w-full max-w-lg border border-[#D4A63D] bg-[#2B070E] text-[#FFF9F0] shadow-[0_28px_72px_rgba(8,2,4,0.78),inset_0_1px_0_rgba(243,205,117,0.22)] rounded-sm overflow-hidden" style={{ backgroundColor: "#2B070E" }}
        initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      >
        {/* Top Sunset Gold Accent Line */}
        <div className="h-1 w-full bg-gradient-to-r from-[#A87520] via-[#F3CD75] to-[#A87520]" />

        <div className="p-6 sm:p-8">
          <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#D4A63D]/35">
            <div>
              <p className="text-[10px] uppercase tracking-[0.34em] text-[#F3CD75] font-semibold">
                SALASAAR STUDIO · DIRECT CONTACT
              </p>
              <h2 className="font-display text-3xl sm:text-4xl text-[#FFF9F0] mt-1">
                {contact.contact_name}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close contact panel"
              className="p-2 text-[#FFF9F0]/80 hover:text-[#F3CD75] border border-[#D4A63D]/45 hover:border-[#F3CD75] bg-[#180508] transition-colors rounded-sm"
            >
              <X size={16} />
            </button>
          </div>

          <div className="mt-6 space-y-4">
            {/* Contact Person */}
            <div className="flex items-center gap-3.5 px-4 py-3.5 border border-[#D4A63D]/35 bg-[#3A0A13] rounded-sm">
              <span className="w-9 h-9 flex items-center justify-center rounded-sm border border-[#D4A63D]/65 bg-[#4A0D16] text-[#F3CD75] flex-shrink-0">
                <User size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] uppercase tracking-[0.24em] text-[#F3CD75]/80">
                  Contact Person
                </p>
                <p className="text-sm sm:text-base font-medium text-[#FFF9F0]">
                  {contact.contact_name}
                </p>
              </div>
            </div>

            {/* Direct Phone */}
            <div className="flex items-center gap-3.5 px-4 py-3.5 border border-[#D4A63D]/35 bg-[#3A0A13] rounded-sm">
              <span className="w-9 h-9 flex items-center justify-center rounded-sm border border-[#D4A63D]/65 bg-[#4A0D16] text-[#F3CD75] flex-shrink-0">
                <Phone size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] uppercase tracking-[0.24em] text-[#F3CD75]/80">
                  Direct Phone
                </p>
                <p className="text-sm sm:text-base font-medium text-[#FFF9F0]">
                  {phoneNumber}
                </p>
              </div>
              {phoneNumber && (
                <button
                  type="button"
                  onClick={handleCopyPhone}
                  aria-label="Copy phone number"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] uppercase tracking-[0.18em] text-[#F3CD75] border border-[#D4A63D]/45 hover:border-[#F3CD75] bg-[#180508] transition-colors rounded-sm"
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              )}
            </div>

            {/* Clickable Email Address */}
            <a
              href={`mailto:${emailAddress}`}
              aria-label={`Send an email to ${emailAddress}`}
              className="flex items-center gap-3.5 px-4 py-3.5 border border-[#D4A63D]/35 bg-[#3A0A13] rounded-sm hover:border-[#F3CD75]/85 hover:bg-[#D4A63D]/15 transition-colors cursor-pointer"
            >
              <span className="w-9 h-9 flex items-center justify-center rounded-sm border border-[#D4A63D]/65 bg-[#4A0D16] text-[#F3CD75] flex-shrink-0">
                <Mail size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] uppercase tracking-[0.24em] text-[#F3CD75]/80">
                  Email Address
                </p>
                <p className="text-sm sm:text-base font-medium text-[#FFF9F0] break-all">
                  {emailAddress}
                </p>
              </div>
            </a>
          </div>

          {/* Direct Call & Email Action Buttons */}
          <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <a
              href={`tel:${phoneClean}`}
              className="inline-flex items-center justify-center gap-2.5 px-5 py-3 text-xs font-semibold uppercase tracking-[0.22em] rounded-sm transition-all bg-gradient-to-b from-[#F3CD75] to-[#B9852D] text-[#24100B] hover:brightness-110 shadow-[0_10px_24px_rgba(212,166,61,0.3)]"
            >
              <Phone size={15} />
              <span>Call Now</span>
            </a>

            <a
              href={`mailto:${emailAddress}`}
              className="inline-flex items-center justify-center gap-2.5 px-5 py-3 text-xs font-semibold uppercase tracking-[0.22em] border border-[#D4A63D]/85 text-[#F3CD75] bg-[#3A0A13] hover:bg-[#4A0D16] rounded-sm transition-all"
            >
              <Mail size={15} />
              <span>Email Us</span>
            </a>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}