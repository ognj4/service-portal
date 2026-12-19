# Future plans

0. **Urgent:** rotate Neon database passwords (they leaked into a local log during testing); update `.env`, Render and the GitHub backup secret.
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
