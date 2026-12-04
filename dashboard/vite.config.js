import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Servi sur https://sleepy-clemzer.github.io/PokeInvest/
export default defineConfig({
  base: '/PokeInvest/',
  plugins: [react()],
});
