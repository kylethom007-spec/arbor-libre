import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

// The service worker caches only the application shell. Tree records and photos
// remain in IndexedDB; they are never inserted into a network-aware cache.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js').catch(() => {
      // Offline install is an enhancement. A registration failure must never
      // stop the journal itself from opening or saving records.
    });
  });
}
