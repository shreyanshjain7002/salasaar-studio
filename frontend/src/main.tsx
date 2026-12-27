import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import '@fontsource-variable/anek-latin';
import '@fontsource/rozha-one/latin-400.css';
import './index.css';

function start() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}

// Container lettering is painted into textures once, so the typefaces have to arrive first
const fonts = Promise.all(['16px "Rozha One"', '700 16px "Anek Latin Variable"'].map((f) => document.fonts.load(f)));
Promise.race([fonts, new Promise((done) => setTimeout(done, 1500))]).then(start, start);
