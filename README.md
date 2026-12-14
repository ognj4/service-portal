# Servisni portal

Portal sa tehničkom dokumentacijom, rezervnim delovima i rasklopnim crtežima za sve uređaje.
Jedna Next.js aplikacija (TypeScript), PostgreSQL preko Prisme, fajlovi na Cloudflare R2, hosting na Renderu.

> Repo ne sme da sadrži prave podatke firme ni tajne. Tajne idu samo u `.env` (lokalno) i u panel Rendera.

## Pokretanje lokalno

Potrebno: Node 22 (vidi `.node-version`), pnpm 10, PostgreSQL 16 (lokalno ili Neon razvojna grana).

```bash
pnpm install          # instalira pakete i generiše Prisma klijent (postinstall)
cp .env.example .env  # pa upiši svoj DATABASE_URL
pnpm db:migrate       # napravi tabele u bazi
pnpm db:seed          # ubaci početne podatke (zemlje)
pnpm create-super-admin --username ognjen --email ognjen@example.com --first Ognjen --last Admin
pnpm dev              # http://localhost:3000
```

`create-super-admin` ispiše privremenu lozinku. Prijavi se njom na /login, a aplikacija odmah traži novu.

Provera veze sa bazom: http://localhost:3000/api/health treba da vrati `"database":"ok"`.

## Komande

| Komanda | Šta radi |
| --- | --- |
| `pnpm dev` | razvojni server sa automatskim osvežavanjem |
| `pnpm build` / `pnpm start` | produkcioni build i pokretanje (isto što radi Render) |
| `pnpm typecheck` | TypeScript provera bez pravljenja fajlova |
| `pnpm lint` | ESLint pravila |
| `pnpm test` | Vitest testovi (`*.test.ts` pored koda koji testiraju) |
| `pnpm db:migrate` | primenjuje nove migracije (i posle Pull-a) i osvežava Prisma klijent |
| `pnpm db:deploy` | primenjuje postojeće migracije (CI i Render) |
| `pnpm db:seed` | početni podaci, bezbedno više puta |
| `pnpm db:studio` | pregled baze u browseru |
| `pnpm create-super-admin` | pravi Super Admina (ili mu daje novu privremenu lozinku) |

## Struktura

```
prisma/
  schema.prisma        modeli (tabele); jedini izvor istine za bazu
  migrations/          SQL migracije, idu u git
  seed.ts              početni podaci
  create-super-admin.ts  prvi Super Admin
prisma.config.ts       podešavanje Prisma CLI-ja (koja baza, gde su migracije)
src/
  app/                 rute: svaki folder je deo URL-a, page.tsx je stranica
    page.tsx           početna strana (/), samo za prijavljene
    (auth)/            /login, /register, /change-password i njihove Server Actions
    admin/             admin panel (korisnici, brendovi, kategorije, uređaji), samo za Admin i Super Admin
    api/health/route.ts  GET /api/health
    api/files/[id]/    GET /api/files/<id>: fajl samo za prijavljene
    layout.tsx         okvir oko svih stranica (<html>, font)
    globals.css        Tailwind i boje teme
  components/ui/       shadcn/ui komponente (naš kod, slobodno se menja)
  components/admin/    delovi admin panela (akcije nad korisnikom, forma za brend i kategoriju)
  proxy.ts             bez kolačića sesije: odmah na /login
  lib/
    storage/           fajlovi: R2 ili lokalni folder, provera slika
    db.ts              jedan Prisma klijent za celu aplikaciju
    auth/              lozinke, sesije, uloge; dal.ts kaže ko je prijavljen
    catalog/           katalog: slug, stablo kategorija, pravila za uređaje i revizije
    audit.ts           upis u audit log
    utils.ts           cn() za spajanje Tailwind klasa
  generated/prisma/    generisan Prisma klijent (nije u gitu)
.github/workflows/ci.yml  CI na svaki pull request
render.yaml            opis Render servisa
```

## Kako radimo (git)

1. `main` je uvek ispravan i uvek je ono što je na internetu.
2. Svaka izmena: nova grana (`faza-1/prijava`), commit-ovi, pull request.
3. CI mora biti zelen, Og pregleda i spaja.
4. Posle spajanja Render sam objavljuje novu verziju.

## Okruženja

| Promenljiva | Lokalno | Render |
| --- | --- | --- |
| `DATABASE_URL` | lokalni Postgres ili Neon dev grana | Neon URL sa `-pooler` |
| `DIRECT_URL` | nije potreban | Neon URL bez `-pooler` (za migracije) |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | opciono (bez njih fajlovi idu u `.storage/`) | obavezno, Cloudflare R2 |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM` | opciono | potrebno za mejlove |
| `APP_URL` | opciono | javna adresa portala, npr. `https://portal.example.com` |
| `FEEDBACK_EMAIL` | opciono | adresa na koju stižu povratne informacije |

Puštanje u produkciju, backup i povratak baze: [docs/PRODUKCIJA.md](docs/PRODUKCIJA.md).
