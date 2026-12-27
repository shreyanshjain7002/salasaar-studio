import { useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { STATIC_SERVICES, STATIC_SERVICE_CATEGORIES } from '@/containers/services/staticServices';
import {
  buildInquiryText,
  buildMailtoUrl,
  buildWhatsAppUrl,
  validateClientInquiryForm,
  type InquiryFieldErrors,
} from '@/services/inquiryApi';

const EMPTY = { fullName: '', phone: '', email: '', serviceInterest: 'General Inquiry', message: '' };
type Field = keyof typeof EMPTY;

/**
 * Hands the message to WhatsApp or email. Nothing is stored, and it never claims an enquiry was
 * received: the visitor still has to press send.
 */
export function EnquiryForm({ phone, email }: { phone: string; email: string }) {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<InquiryFieldErrors>({});
  const [handoff, setHandoff] = useState<{ whatsapp: string; mailto: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const groups = useMemo(
    () =>
      STATIC_SERVICE_CATEGORIES.map((c) => ({
        ...c,
        services: STATIC_SERVICES.filter((s) => s.category_id === c.id),
      })),
    [],
  );

  const bind = (name: Field) => ({
    id: `enquiry-${name}`,
    name,
    value: values[name],
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': errors[name] ? `enquiry-${name}-error` : undefined,
    onChange: (e: { target: { value: string } }) => {
      const { value } = e.target;
      setValues((v) => ({ ...v, [name]: value }));
      setErrors((x) => ({ ...x, [name]: undefined }));
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateClientInquiryForm(values);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    const text = buildInquiryText(values);
    const whatsapp = buildWhatsAppUrl(phone, text);
    window.open(whatsapp, '_blank', 'noopener,noreferrer');
    setHandoff({ whatsapp, mailto: buildMailtoUrl(email, `Project enquiry: ${values.serviceInterest}`, text) });
  };

  if (handoff) {
    return (
      <div className="enquiry" role="status">
        <h2>Now press send in WhatsApp</h2>
        <p className="sheet__intro">Your message is written out there, ready to go. If WhatsApp didn’t open, use a button below.</p>
        <div className="enquiry__actions">
          <a className="btn btn--gold" href={handoff.whatsapp} target="_blank" rel="noopener noreferrer">
            Open WhatsApp
          </a>
          <a className="btn btn--line" href={handoff.mailto}>
            Send by email
          </a>
          <button type="button" className="btn btn--line" onClick={() => setHandoff(null)}>
            Edit my message
          </button>
        </div>
      </div>
    );
  }

  return (
    <form ref={form} className="enquiry" onSubmit={submit} noValidate>
      <h2>Tell us about your project</h2>
      <Row name="fullName" label="Your name" error={errors.fullName}>
        <input {...bind('fullName')} autoComplete="name" />
      </Row>
      <Row name="phone" label="Phone" error={errors.phone}>
        <input {...bind('phone')} type="tel" autoComplete="tel" />
      </Row>
      <Row name="email" label="Email" error={errors.email}>
        <input {...bind('email')} type="email" autoComplete="email" />
      </Row>
      <Row name="serviceInterest" label="What do you need?" error={errors.serviceInterest}>
        <select {...bind('serviceInterest')}>
          <option value="General Inquiry">Not sure yet</option>
          {groups.map((g) => (
            <optgroup key={g.id} label={g.name}>
              {g.services.map((s) => (
                <option key={s.id}>{s.name}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </Row>
      <Row name="message" label="Your project in a few lines" error={errors.message} wide>
        <textarea {...bind('message')} rows={4} maxLength={3000} />
      </Row>
      <div className="enquiry__actions">
        <button type="submit" className="btn btn--gold btn--large">
          Continue on WhatsApp
        </button>
      </div>
    </form>
  );
}

function Row({
  name,
  label,
  error,
  wide,
  children,
}: {
  name: Field;
  label: string;
  error?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`field ${wide ? 'field--wide' : ''}`}>
      <label htmlFor={`enquiry-${name}`}>{label}</label>
      {children}
      {error && (
        <p id={`enquiry-${name}-error`} className="field__error">
          {error}
        </p>
      )}
    </div>
  );
}
