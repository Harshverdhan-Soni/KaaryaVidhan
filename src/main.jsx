import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { AuthProvider } from './lib/auth';
import { TEST_MODE } from './lib/firebase';
import './index.css';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

// Local test mode: a strip that cannot be missed, so test data is never mistaken
// for the live app.
if (TEST_MODE) {
  const strip = document.createElement('div');
  strip.textContent = 'TEST MODE: local emulator data, not the live database';
  strip.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:9999;padding:4px;' +
    'text-align:center;font:600 12px Inter,sans-serif;background:#E8801A;color:#fff;pointer-events:none';
  document.body.appendChild(strip);
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider><App /></AuthProvider>
  </React.StrictMode>
);
