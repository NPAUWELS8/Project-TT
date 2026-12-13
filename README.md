# It's wedding time · Floor & Niels

Wedding site styled like the start screen of a video game. Guests press start, meet the two main characters, sign in with the code on their paper invite and RSVP. RSVPs go to a Google Sheet.

## Folders

| Folder / file | What it is | Goes live? |
|---|---|---|
| `site/` | **The website.** Everything in here is published to GitHub Pages. | Yes |
| `apps-script/Code.gs` | Reference copy of the RSVP back end (Google Apps Script in the RSVP spreadsheet). | No |
| `mockup/` | The first, editorial design. Kept for reference. | No |
| `dev-server.js` | Tiny local preview server (`npm run dev`). | No |
| `.github/workflows/pages.yml` | Publishes `site/` to GitHub Pages on every push to `main`. | No |

## Work on it locally

```powershell
npm run dev
```

Open http://localhost:5173. Demo guests (`FN-TOM`, `FN-OMA`, `FN-LNB`) only work on localhost, or with `?demo` added to the address. They never save anything.

## Put it live (one-time)

1. On GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Push to `main`. The **Actions** tab shows the deploy; after a minute the site is at
   **https://npauwels8.github.io/Project-TT/**
3. Every later push that changes `site/` redeploys automatically.

## RSVP back end (Google Sheet + Apps Script)

- The site calls the Apps Script web app URL set in `API` in `site/index.html`.
- The script runs inside the RSVP spreadsheet. Tabs: **Guests** (you fill in), **RSVPs** (one row per invite), **Log** (every answer ever sent).
- After changing the script: **Deploy → Manage deployments → edit → New version**. Never "New deployment": that creates a new URL.
- Menu **Wedding → Generate missing codes** gives every guest a random code like `FN-7K2QX9`.

## Privacy

- This repository is public. Never commit guest lists, RSVP exports, IBANs or other personal data. The guest list lives only in the Google Sheet.
- The site asks search engines not to index it (`robots.txt` + `noindex`).

## Own domain later (optional)

1. Buy the domain (e.g. at a Belgian registrar) and add the DNS records GitHub lists under **Settings → Pages → Custom domain**.
2. Fill in the domain there and tick **Enforce HTTPS**.
3. Update `og:url` and `og:image` at the top of `site/index.html` to the new address (used for link previews in WhatsApp etc.).

## Still to fill in

- RSVP deadline ("before XX April" on the invite screen).
- Day schedule times (now placeholders: 14:00 ceremony, …).
- Hotels / B&Bs and the gift-fund details in the Brief tab.
- The real character traits for Floor and Niels.
