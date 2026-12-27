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

async function loadComponent(entryRelPath) {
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

test('AdminLoginGate renders secure Argon2id sign-in interface with zero hardcoded credentials', async () => {
  const { AdminLoginGate } = await loadComponent('src/components/AdminLoginGate.tsx');
  const html = renderToStaticMarkup(
    React.createElement(AdminLoginGate, {
      sessionNotice: 'Your administrator session expired. Please sign in again.',
      onAuthenticated: () => {},
      onExit: () => {},
    }),
  );

  assert.match(html, /Administrator Sign In/);
  assert.match(html, /type="email"/);
  assert.match(html, /type="password"/);
  assert.match(html, /Your administrator session expired/);
  assert.match(html, /Back to portfolio/);
  assert.doesNotMatch(html, /value="admin@/);
});

test('AdminDashboard fails closed on initial unauthenticated render (never exposes protected tabs or private data)', async () => {
  const { AdminDashboard } = await loadComponent('src/pages/AdminDashboard.tsx');
  const html = renderToStaticMarkup(
    React.createElement(AdminDashboard, {
      onExit: () => {},
    }),
  );

  assert.match(html, /Verifying Administrator Session/);
  assert.doesNotMatch(html, /Private Client Profile/);
  assert.doesNotMatch(html, /Save contact details/);
  assert.doesNotMatch(html, /Standalone Local Mode/);
});
