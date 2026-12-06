import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Analytics } from '@vercel/analytics/react';
import App from './App.jsx';
import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import '@fontsource/press-start-2p/latin-400.css';
import './styles.css';
import './types.css';
import { registerServiceWorker } from './push.jsx';

registerServiceWorker();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    {/* mesure d'audience Vercel (sans cookie) : seulement sur le site hébergé par Vercel, servi à la racine */}
    {import.meta.env.PROD && import.meta.env.BASE_URL === '/' && <Analytics />}
  </StrictMode>,
);
