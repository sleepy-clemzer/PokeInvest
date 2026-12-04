import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages sert le site sous /PokeInvest/ ; Vercel (VERCEL=1) le sert à la racine.
// VITE_BASE permet de forcer une autre valeur.
const base = process.env.VITE_BASE ?? (process.env.VERCEL ? '/' : '/PokeInvest/');

export default defineConfig({
  base,
  plugins: [react()],
  // en dev, /api est servi par `npm run dev:api` (fonctions Vercel en local)
  server: { proxy: { '/api': `http://localhost:${process.env.API_PORT || 3001}` } },
});
