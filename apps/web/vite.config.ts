import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Licences require their notice to travel with the code, so it ships with the site.
  build: { license: { fileName: 'licences.json' } },
});
