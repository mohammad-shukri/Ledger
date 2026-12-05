# Supabase Ledger

Static web app, no build step.

- Run locally: `python3 -m http.server 8000`, then open http://localhost:8000 (opening index.html directly will not work).
- Deploy: upload this folder to any HTTPS static host (Netlify, Vercel, Cloudflare Pages, GitHub Pages).
- Settings: `config.js` holds the Supabase URL and anon key. Access control must come from Row Level Security.
