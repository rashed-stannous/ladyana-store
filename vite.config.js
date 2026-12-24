import { defineConfig } from 'vite';

// Use the automatic JSX runtime for all TSX/JSX modules.
// This prevents browser crashes caused by compiled JSX referring to a
// missing global React variable (particularly visible in Safari).
export default defineConfig({
  // Review branch only. The sample has no live Supabase client or external checkout.
  plugins: process.env.VERCEL_ENV==='preview'||process.env.LADYANA_SAMPLE==='1' ? [{
    name:'inventory-sample',
    transformIndexHtml:{order:'pre',handler(html){
      return html.replace('/src/main.tsx','/src/InventorySample.tsx')
        .replace(/<title>.*?<\/title>/,'<title>Ladyana inventory sample</title><meta name="robots" content="noindex"/>')
    }}
  }] : [],
  server: { allowedHosts: ['terminal.local'] },
  esbuild: {
    jsx: 'automatic',
    jsxImportSource: 'react',
  },
});
