# Canopy

Canopy is a calm, adaptive goal-achievement PWA built around steady streaks, two-speed personalization, 1-tap feeling check-ins, and 28-day Rhythm Reflection.

## Publish as an Interactive GitHub Pages Site (Free, Zero Servers)

1. Push this repository to GitHub (default branch `main`).
2. Open your repo **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Push a commit (or click **Run workflow** under the **Actions** tab). Your live interactive page will publish at `https://<your-username>.github.io/<repo-name>/`.

On GitHub Pages, each visitor’s goals and check-ins are stored privately in their own browser (`localStorage`), and Canopy automatically runs its local adaptive fallback engine so every interaction works without needing a server or exposing any API keys.

### Optional: Upgrade Your GitHub Pages Site with Live Gemini AI

If you also deploy `server.ts` on a Node host (such as Cloud Run, Render, or Railway) with `GEMINI_API_KEY` set on the server, add your backend URL as a repository variable named `VITE_API_BASE_URL` under **Settings → Secrets and variables → Actions → Variables** and re-run the workflow.

## Run Locally with Live Gemini AI

```bash
npm install
cp .env.example .env
# Add your GEMINI_API_KEY in .env
npm run dev
```

Open `http://localhost:3000`.
