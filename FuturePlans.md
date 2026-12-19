# Future plans

1. Typo-tolerant search: try PostgreSQL `pg_trgm` first, Meilisearch only if not good enough.
2. Direct browser upload to R2 with presigned URLs (S3-compatible, configured via `.env`).
3. Serve drawings directly from R2 instead of through the server.
4. Excel import in chunks (large imports crash the server; until fixed, max 5,000 rows at a time).
5. Block requests to the onrender.com address that bypass Cloudflare.
6. Content Security Policy with `script-src`.
7. Speed: resized image variants, caching shared content, run migrations after the new version is up.
8. Hosting upgrade: Render 2 GB (~$25/mo), Neon Launch (~$20-30/mo) without scale-to-zero; DDoS protection via Cloudflare.
9. Load and security tests (postponed).
10. Self-service "forgot password" by email.
11. Two-factor sign-in for admins.
12. Full-text search inside PDF and DOCX files.
13. QR code per device linking to its page.
14. Audit log of admin changes.
15. Notify users when a new document version is published for their device.
16. Offline mode (PWA) for field technicians.

## New features

1. Interactive service map: admin adds and removes service locations, they show up right away as points on the map (Leaflet + OpenStreetMap, free). Start with a simple first version.
2. Excel export: device parts list and specs; in admin, export of every list.
3. Reusable content blocks per product: a few ready-made blocks (highlight strip, banner, icon section) that admin turns on per product, instead of a custom design for each product.
4. Video in the gallery: YouTube links preferred (no load on our server), or video stored in R2.
5. Reviews: signed-in users only, admin approval before publishing (spam, photos). Text and photos, no video.
6. Featured section under products: large high-quality images with short text. Fits together with item 3.
7. Product comparison: pick 2 to 4 devices from the same category and get a spec table (specs per category already exist).
8. "Call service" / WhatsApp button on the device page.
9. "Recently viewed" for a quick way back.
10. Print / PDF of the device page with its parts.
11. Search by photo or by the serial number from the nameplate.
