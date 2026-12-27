/**
 * Container 07 — Client Inquiry Form Validation Helpers (Frontend-Only).
 *
 * Temporary disconnected mode:
 * - Performs client-side validation only.
 * - Sends zero network/email requests and stores zero data in any database
 *   or browser storage (localStorage, sessionStorage, IndexedDB).
 * - Ready to be wired to a database-backed API in the next development phase.
 */

export interface ClientInquiryPayload {
  fullName: string;
  phone: string;
  email: string;
  serviceInterest: string;
  message: string;
  /** Dedicated non-autofillable anti-spam honeypot field — must stay empty for real visitors. */
  salasar_hp_token?: string;
}

export type InquiryFieldErrors = Partial<
  Record<'fullName' | 'phone' | 'email' | 'serviceInterest' | 'message', string>
>;

export const INQUIRY_TEMPORARY_SUBMIT_MESSAGE =
  'Thank you! Your inquiry form is ready. Submission functionality will be available soon.';

const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
const PHONE_ALLOWED_CHARS_RE = /^\+?[0-9\s\-().]+$/;

/**
 * Pure client-side validation preserving country codes (e.g. +91, +1)
 * without silently discarding them.
 */
export function validateClientInquiryForm(payload: ClientInquiryPayload): InquiryFieldErrors {
  const errors: InquiryFieldErrors = {};

  const fullName = payload.fullName.trim();
  if (!fullName) {
    errors.fullName = 'Please enter your full name.';
  } else if (fullName.length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.';
  } else if (fullName.length > 120) {
    errors.fullName = 'Full name must be 120 characters or fewer.';
  }

  const phone = payload.phone.trim();
  const digits = phone.replace(/\D/g, '');
  if (!phone) {
    errors.phone = 'Please enter your phone number.';
  } else if (phone.length > 30 || !PHONE_ALLOWED_CHARS_RE.test(phone)) {
    errors.phone = 'Enter a valid Indian or international phone number (e.g. +91 98765 43210).';
  } else if (digits.length < 7 || digits.length > 15) {
    errors.phone = 'Phone number must contain between 7 and 15 digits.';
  }

  const email = payload.email.trim();
  if (!email) {
    errors.email = 'Please enter your email address.';
  } else if (email.length > 254 || !EMAIL_RE.test(email)) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!payload.serviceInterest.trim()) {
    errors.serviceInterest = 'Please select a service interest.';
  }

  const message = payload.message.trim();
  if (!message) {
    errors.message = 'Please describe your project, question, or requirements.';
  } else if (message.length < 10) {
    errors.message = 'Please share at least 10 characters so our team can assist you properly.';
  } else if (message.length > 3000) {
    errors.message = 'Message must be 3,000 characters or fewer.';
  }

  return errors;
}
