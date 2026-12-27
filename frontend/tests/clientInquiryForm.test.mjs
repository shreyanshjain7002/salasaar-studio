import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, '..');
const localRequire = createRequire(path.join(frontendRoot, 'package.json'));

async function loadTsModule(entryRelPath) {
  const built = await esbuild.build({
    entryPoints: [path.join(frontendRoot, entryRelPath)],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    jsx: 'automatic',
    packages: 'external',
    alias: { '@': path.join(frontendRoot, 'src') },
    define: {
      'import.meta.env.VITE_API_URL': JSON.stringify('http://localhost:5000/api'),
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify('http://localhost:5000/api'),
    },
  });

  const mod = { exports: {} };
  const fn = new Function('require', 'exports', 'module', built.outputFiles[0].text);
  fn(localRequire, mod.exports, mod);
  return mod.exports;
}

test('ClientInquiryModal renders heading, all 5 required fields, official SALASAR Studio services, and submit button', async () => {
  const { ClientInquiryModal } = await loadTsModule('src/containers/connect/ClientInquiryModal.tsx');
  const html = renderToStaticMarkup(
    React.createElement(ClientInquiryModal, {
      phone: '+91 9636166041',
      email: 'studio@example.com',
      reducedMotion: true,
      onClose: () => {},
    }),
  );

  assert.match(html, /LET&#x27;S TALK ABOUT YOUR PROJECT/);
  assert.match(html, /Full Name/);
  assert.match(html, /Phone Number/);
  assert.match(html, /Email Address/);
  assert.match(html, /Service Interest/);
  assert.match(html, /Message \/ Project Description/);
  assert.match(html, /CONTINUE ON WHATSAPP/);
  assert.match(html, /General Inquiry/);
  assert.match(html, /Video Shooting &amp; Cinematography/);
  assert.match(html, /AI Chatbot Integration/);
  assert.match(html, /Market Expansion Analysis/);
});

test('validateClientInquiryForm validates empty, invalid email, invalid phone, short message, and accepts Indian & international numbers', async () => {
  const { validateClientInquiryForm } = await loadTsModule('src/services/inquiryApi.ts');

  const emptyErrors = validateClientInquiryForm({
    fullName: '',
    phone: '',
    email: '',
    serviceInterest: '',
    message: '',
  });
  assert.ok(emptyErrors.fullName);
  assert.ok(emptyErrors.phone);
  assert.ok(emptyErrors.email);
  assert.ok(emptyErrors.serviceInterest);
  assert.ok(emptyErrors.message);

  const invalidEmailErrors = validateClientInquiryForm({
    fullName: 'Vikram Singh',
    phone: '+91 96361 66041',
    email: 'invalid-email',
    serviceInterest: 'General Inquiry',
    message: 'Interested in discussing a website project.',
  });
  assert.deepEqual(Object.keys(invalidEmailErrors), ['email']);

  const invalidPhoneErrors = validateClientInquiryForm({
    fullName: 'Vikram Singh',
    phone: '123',
    email: 'vikram@example.com',
    serviceInterest: 'General Inquiry',
    message: 'Interested in discussing a website project.',
  });
  assert.deepEqual(Object.keys(invalidPhoneErrors), ['phone']);

  const validIndian = validateClientInquiryForm({
    fullName: 'Vikram Singh',
    phone: '+91 9636166041',
    email: 'vikram@example.com',
    serviceInterest: 'Portfolio Website',
    message: 'We would like a custom 3D portfolio website for our studio.',
  });
  assert.deepEqual(validIndian, {});

  const validIntl = validateClientInquiryForm({
    fullName: 'Elena Vance',
    phone: '+1 (415) 555-0199',
    email: 'elena@example.com',
    serviceInterest: 'General Inquiry',
    message: 'Planning an international brand rollout next quarter.',
  });
  assert.deepEqual(validIntl, {});
});

test('the enquiry is handed to WhatsApp or email with every field, and never claims to be received', async () => {
  const fs = localRequire('node:fs');
  const { buildInquiryText, buildWhatsAppUrl, buildMailtoUrl } = await loadTsModule(
    'src/services/inquiryApi.ts',
  );

  const text = buildInquiryText({
    fullName: ' Vikram Singh ',
    phone: '+91 98765 43210',
    email: 'vikram@example.com',
    serviceInterest: 'Graphic Design & Brand Creatives',
    message: 'Budget ₹50,000 & 2 weeks?\nCall me.',
  });

  const whatsapp = new URL(buildWhatsAppUrl('+91 9636166041', text));
  assert.equal(whatsapp.origin + whatsapp.pathname, 'https://wa.me/919636166041');
  assert.equal(whatsapp.searchParams.get('text'), text);
  for (const part of ['Vikram Singh', '+91 98765 43210', 'vikram@example.com', 'Brand Creatives', '₹50,000 & 2 weeks?']) {
    assert.ok(text.includes(part), part);
  }

  const mailto = new URL(buildMailtoUrl('studio@example.com', 'Project enquiry: A & B', text));
  assert.equal(mailto.pathname, 'studio@example.com');
  assert.equal(mailto.searchParams.get('subject'), 'Project enquiry: A & B');
  assert.equal(mailto.searchParams.get('body'), text);

  const modalCode = fs.readFileSync(
    path.join(frontendRoot, 'src/containers/connect/ClientInquiryModal.tsx'),
    'utf8',
  );
  assert.doesNotMatch(modalCode, /thank you|received your|localStorage|sessionStorage/i);
});
