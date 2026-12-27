import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Mail,
  MessageSquare,
  Phone,
  Send,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import {
  STATIC_SERVICES,
  STATIC_SERVICE_CATEGORIES,
} from '@/containers/services/staticServices';
import {
  buildInquiryText,
  buildMailtoUrl,
  buildWhatsAppUrl,
  validateClientInquiryForm,
  type InquiryFieldErrors,
} from '@/services/inquiryApi';

export interface ClientInquiryModalProps {
  /** Studio number and address the enquiry is addressed to. */
  phone: string;
  email: string;
  reducedMotion: boolean;
  onClose: () => void;
}

const MAX_MESSAGE_LENGTH = 3000;

/**
 * Container 07 — Luxury Royal Burgundy & Antique Gold Client Inquiry / Q&A Modal.
 * Follows the exact SALASAR Studio identity (#4A0D16, #710F1B, #180609, #D4A63D, #F3CD75, #F5EBDD).
 *
 * Strict guarantees:
 * - Zero database or browser-storage persistence (in-memory React state only).
 * - Service Interest options derive directly from SALASAR Studio's finalized service catalog.
 * - Hands the message to WhatsApp or email; form values are kept so the visitor can go back.
 */
export function ClientInquiryModal({
  phone: studioPhone,
  email: studioEmail,
  reducedMotion,
  onClose,
}: ClientInquiryModalProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [serviceInterest, setServiceInterest] = useState('General Inquiry');
  const [message, setMessage] = useState('');

  const [fieldErrors, setFieldErrors] = useState<InquiryFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [handoff, setHandoff] = useState<{ whatsapp: string; mailto: string } | null>(null);

  const firstInputRef = useRef<HTMLInputElement>(null);
  const whatsappRef = useRef<HTMLAnchorElement>(null);

  // Build grouped service options strictly from the actual SALASAR Studio service catalog
  const serviceGroups = useMemo(() => {
    return STATIC_SERVICE_CATEGORIES.map((category) => ({
      category,
      services: STATIC_SERVICES.filter((s) => s.category_id === category.id),
    }));
  }, []);

  useEffect(() => {
    firstInputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (handoff) whatsappRef.current?.focus();
  }, [handoff]);

  const clearFieldError = (field: keyof InquiryFieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const payload = {
      fullName,
      phone,
      email,
      serviceInterest,
      message,
    };

    const validationErrors = validateClientInquiryForm(payload);
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      setSubmitError('Please review the highlighted fields below.');
      return;
    }

    setFieldErrors({});
    setSubmitError(null);

    const text = buildInquiryText(payload);
    const whatsapp = buildWhatsAppUrl(studioPhone, text);
    window.open(whatsapp, '_blank', 'noopener,noreferrer');
    setHandoff({
      whatsapp,
      mailto: buildMailtoUrl(studioEmail, `Project enquiry: ${serviceInterest}`, text),
    });
  };

  return (
    <motion.div
      className="fixed inset-0 z-[85] flex items-center justify-center p-3 sm:p-6 bg-[#180609]/82 backdrop-blur-md overflow-y-auto"
      initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.24 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-inquiry-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        style={{
          background:
            'linear-gradient(180deg, rgba(74, 13, 22, 0.99) 0%, rgba(44, 8, 15, 0.99) 54%, rgba(24, 6, 9, 1) 100%)',
        }}
        className="relative my-auto w-full max-w-xl rounded-md border border-[#D4A63D] text-[#F5EBDD] shadow-[0_30px_80px_rgba(12,2,4,0.82),0_0_32px_rgba(212,166,61,0.18),inset_0_1px_0_rgba(243,205,117,0.28)] overflow-hidden select-text"
        initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 24, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.97 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      >
        {/* Metallic Antique Gold Top Shimmer Bar */}
        <div className="h-1 w-full bg-gradient-to-r from-[#8F641D] via-[#F3CD75] to-[#8F641D]" />

        {handoff ? (
          <div className="p-6 sm:p-9 text-center space-y-5">
            <div className="flex justify-end -mt-1 -mr-1">
              <button
                type="button"
                onClick={onClose}
                aria-label="Close inquiry confirmation"
                className="p-2 rounded-sm border border-[#D4A63D]/55 bg-[#180609]/85 text-[#F5EBDD]/85 hover:text-[#F3CD75] hover:border-[#F3CD75] transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mx-auto w-16 h-16 rounded-full bg-gradient-to-b from-[#710F1B] to-[#4A0D16] border border-[#F3CD75]/85 flex items-center justify-center shadow-[0_0_32px_rgba(212,166,61,0.38)]">
              <MessageSquare size={32} className="text-[#F3CD75]" />
            </div>

            <div className="space-y-2.5 max-w-md mx-auto">
              <p className="text-[11px] uppercase tracking-[0.3em] text-[#D4A63D] font-semibold">
                ONE STEP LEFT
              </p>
              <h2
                id="client-inquiry-heading"
                className="font-display text-2xl sm:text-3xl font-bold tracking-[0.06em] text-transparent bg-clip-text"
                style={{
                  backgroundImage:
                    'linear-gradient(180deg, #FFF5D6 0%, #F3CD75 52%, #D4A63D 100%)',
                }}
              >
                SEND IT ON WHATSAPP
              </h2>
              <p className="text-sm sm:text-[15px] leading-relaxed text-[#F5EBDD]/90">
                Your message is written out in WhatsApp. Press send there to reach us. If WhatsApp
                didn&apos;t open, use one of these:
              </p>
            </div>

            <div className="flex flex-col items-stretch justify-center gap-3 pt-2 sm:flex-row">
              <a
                ref={whatsappRef}
                href={handoff.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-brand focus-ring"
              >
                Open WhatsApp
              </a>
              <a href={handoff.mailto} className="btn-brand-outline focus-ring">
                Send by email
              </a>
            </div>
            <button
              type="button"
              onClick={() => setHandoff(null)}
              className="focus-ring text-sm text-[#F5EBDD]/80 underline underline-offset-4 hover:text-[#F3CD75]"
            >
              Edit my message
            </button>
          </div>
        ) : (
          <div className="p-5 sm:p-7 max-h-[88dvh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#D4A63D]/35">
              <div>
                <p className="inline-flex items-center gap-1.5 text-[11px] sm:text-[11px] uppercase tracking-[0.28em] text-[#F3CD75] font-semibold">
                  <Sparkles size={12} className="text-[#D4A63D]" />
                  <span>SALASAR STUDIO · CLIENT Q&amp;A</span>
                </p>
                <h2
                  id="client-inquiry-heading"
                  className="font-display text-2xl sm:text-[1.95rem] font-bold tracking-[0.05em] mt-1 leading-tight text-transparent bg-clip-text"
                  style={{
                    backgroundImage:
                      'linear-gradient(180deg, #FFF5D6 0%, #F3CD75 50%, #D4A63D 100%)',
                  }}
                >
                  LET&apos;S TALK ABOUT YOUR PROJECT
                </h2>
                <p className="text-xs sm:text-sm text-[#F5EBDD]/85 mt-1.5 leading-relaxed">
                  Have a question about our services or planning a project? Tell us what you
                  have in mind. Our team will get back to you.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close client inquiry form"
                className="p-2 rounded-sm border border-[#D4A63D]/55 bg-[#180609]/85 text-[#F5EBDD]/85 hover:text-[#F3CD75] hover:border-[#F3CD75] disabled:opacity-50 transition-colors flex-shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-3">
              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-sm border border-[#F3CD75]/65 bg-[#710F1B]/75 px-3.5 py-2.5 text-xs sm:text-sm text-[#FFF4E0]"
                >
                  <AlertCircle size={16} className="text-[#F3CD75] flex-shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Full Name */}
              <div>
                <label
                  htmlFor="inquiry-full-name"
                  className="block text-[11px] uppercase tracking-[0.22em] text-[#F3CD75] font-semibold mb-1.5"
                >
                  Full Name <span className="text-[#D4A63D]">*</span>
                </label>
                <div className="relative">
                  <User
                    size={15}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#D4A63D]"
                  />
                  <input
                    ref={firstInputRef}
                    id="inquiry-full-name"
                    name="fullName"
                    type="text"
                    required
                    maxLength={120}
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      clearFieldError('fullName');
                    }}
                    placeholder="Enter your full name"
                    aria-invalid={Boolean(fieldErrors.fullName)}
                    className={`w-full rounded-sm bg-[#1E050A] border pl-10 pr-3.5 py-2.5 text-sm text-[#F5EBDD] placeholder:text-[#F5EBDD]/40 focus:outline-none focus:ring-2 focus:ring-[#D4A63D]/55 transition-colors ${
                      fieldErrors.fullName
                        ? 'border-rose-400/85'
                        : 'border-[#D4A63D]/45 focus:border-[#F3CD75]'
                    }`}
                  />
                </div>
                {fieldErrors.fullName && (
                  <p className="mt-1 text-xs text-[#F3CD75]">{fieldErrors.fullName}</p>
                )}
              </div>

              {/* Phone & Email (2 columns on sm+) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="inquiry-phone"
                    className="block text-[11px] uppercase tracking-[0.22em] text-[#F3CD75] font-semibold mb-1.5"
                  >
                    Phone Number <span className="text-[#D4A63D]">*</span>
                  </label>
                  <div className="relative">
                    <Phone
                      size={15}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#D4A63D]"
                    />
                    <input
                      id="inquiry-phone"
                      name="phone"
                      type="tel"
                      required
                      maxLength={30}
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        clearFieldError('phone');
                      }}
                      placeholder="+91 98765 43210"
                      aria-invalid={Boolean(fieldErrors.phone)}
                      className={`w-full rounded-sm bg-[#1E050A] border pl-10 pr-3.5 py-2.5 text-sm text-[#F5EBDD] placeholder:text-[#F5EBDD]/40 focus:outline-none focus:ring-2 focus:ring-[#D4A63D]/55 transition-colors ${
                        fieldErrors.phone
                          ? 'border-rose-400/85'
                          : 'border-[#D4A63D]/45 focus:border-[#F3CD75]'
                      }`}
                    />
                  </div>
                  {fieldErrors.phone && (
                    <p className="mt-1 text-xs text-[#F3CD75]">{fieldErrors.phone}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="inquiry-email"
                    className="block text-[11px] uppercase tracking-[0.22em] text-[#F3CD75] font-semibold mb-1.5"
                  >
                    Email Address <span className="text-[#D4A63D]">*</span>
                  </label>
                  <div className="relative">
                    <Mail
                      size={15}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#D4A63D]"
                    />
                    <input
                      id="inquiry-email"
                      name="email"
                      type="email"
                      required
                      maxLength={254}
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        clearFieldError('email');
                      }}
                      placeholder="you@company.com"
                      aria-invalid={Boolean(fieldErrors.email)}
                      className={`w-full rounded-sm bg-[#1E050A] border pl-10 pr-3.5 py-2.5 text-sm text-[#F5EBDD] placeholder:text-[#F5EBDD]/40 focus:outline-none focus:ring-2 focus:ring-[#D4A63D]/55 transition-colors ${
                        fieldErrors.email
                          ? 'border-rose-400/85'
                          : 'border-[#D4A63D]/45 focus:border-[#F3CD75]'
                      }`}
                    />
                  </div>
                  {fieldErrors.email && (
                    <p className="mt-1 text-xs text-[#F3CD75]">{fieldErrors.email}</p>
                  )}
                </div>
              </div>

              {/* Service Interest (Derived strictly from SALASAR Studio's finalized services) */}
              <div>
                <label
                  htmlFor="inquiry-service"
                  className="block text-[11px] uppercase tracking-[0.22em] text-[#F3CD75] font-semibold mb-1.5"
                >
                  Service Interest <span className="text-[#D4A63D]">*</span>
                </label>
                <select
                  id="inquiry-service"
                  name="serviceInterest"
                  value={serviceInterest}
                  onChange={(e) => {
                    setServiceInterest(e.target.value);
                    clearFieldError('serviceInterest');
                  }}
                  aria-invalid={Boolean(fieldErrors.serviceInterest)}
                  className={`w-full rounded-sm bg-[#1E050A] border px-3.5 py-2.5 text-sm text-[#F5EBDD] focus:outline-none focus:ring-2 focus:ring-[#D4A63D]/55 transition-colors ${
                    fieldErrors.serviceInterest
                      ? 'border-rose-400/85'
                      : 'border-[#D4A63D]/45 focus:border-[#F3CD75]'
                  }`}
                >
                  <option value="General Inquiry" className="bg-[#180609] text-[#F5EBDD]">
                    General Inquiry
                  </option>
                  {serviceGroups.map(({ category, services }) => (
                    <optgroup
                      key={category.id}
                      label={category.name}
                      className="bg-[#180609] text-[#F3CD75]"
                    >
                      <option
                        value={category.name}
                        className="bg-[#180609] text-[#F5EBDD] font-semibold"
                      >
                        {category.name} (Full Category)
                      </option>
                      {services.map((srv) => (
                        <option
                          key={srv.id}
                          value={srv.name}
                          className="bg-[#180609] text-[#F5EBDD]"
                        >
                          {srv.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                {fieldErrors.serviceInterest && (
                  <p className="mt-1 text-xs text-[#F3CD75]">{fieldErrors.serviceInterest}</p>
                )}
              </div>

              {/* Message / Description */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="inquiry-message"
                    className="block text-[11px] uppercase tracking-[0.22em] text-[#F3CD75] font-semibold"
                  >
                    Message / Project Description <span className="text-[#D4A63D]">*</span>
                  </label>
                  <span className="text-[11px] text-[#F5EBDD]/65">
                    {message.length}/{MAX_MESSAGE_LENGTH}
                  </span>
                </div>
                <div className="relative">
                  <MessageSquare
                    size={15}
                    className="pointer-events-none absolute left-3.5 top-3 text-[#D4A63D]"
                  />
                  <textarea
                    id="inquiry-message"
                    name="message"
                    required
                    rows={3}
                    maxLength={MAX_MESSAGE_LENGTH}
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      clearFieldError('message');
                    }}
                    placeholder="Share your goals, timeline, questions, or project requirements..."
                    aria-invalid={Boolean(fieldErrors.message)}
                    className={`w-full rounded-sm bg-[#1E050A] border pl-10 pr-3.5 py-2.5 text-sm text-[#F5EBDD] placeholder:text-[#F5EBDD]/40 focus:outline-none focus:ring-2 focus:ring-[#D4A63D]/55 transition-colors resize-y min-h-[104px] ${
                      fieldErrors.message
                        ? 'border-rose-400/85'
                        : 'border-[#D4A63D]/45 focus:border-[#F3CD75]'
                    }`}
                  />
                </div>
                {fieldErrors.message && (
                  <p className="mt-1 text-xs text-[#F3CD75]">{fieldErrors.message}</p>
                )}
              </div>

              {/* Actions */}
              <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                    className="px-4 py-2.5 rounded-sm text-xs font-semibold uppercase tracking-[0.2em] text-[#F5EBDD]/90 border border-[#D4A63D]/55 bg-[#4A0D16]/80 hover:bg-[#710F1B] hover:border-[#F3CD75] hover:text-[#F3CD75] disabled:opacity-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-sm text-xs font-bold uppercase tracking-[0.22em] text-[#4A0D16] bg-gradient-to-b from-[#F3CD75] via-[#DFB048] to-[#C28D28] hover:brightness-105 hover:shadow-[0_12px_30px_rgba(212,166,61,0.44)] disabled:opacity-65 disabled:cursor-not-allowed shadow-[0_10px_24px_rgba(212,166,61,0.3)] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
                >
                  <Send size={14} />
                  <span>CONTINUE ON WHATSAPP</span>
                </button>
              </div>

            </form>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
