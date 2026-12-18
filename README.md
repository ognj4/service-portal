# Servisni portal

Interni web portal sa kompletnom tehničkom dokumentacijom za sve uređaje firme: uputstva, servisne informacije, rezervni delovi, interaktivni rasklopni crteži i specifikacije, na jednom mestu i na tri jezika (RS / EN / SI).

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4169E1?logo=postgresql&logoColor=white)
![Render](https://img.shields.io/badge/hosting-Render-46E3B7?logo=render&logoColor=black)

> Repo ne sme da sadrži prave podatke firme ni tajne. Tajne idu samo u `.env` (lokalno) i u panel Rendera.

## Sadržaj

- [Funkcionalnosti](#funkcionalnosti)
- [Tehnologije](#tehnologije)
- [Pokretanje lokalno](#pokretanje-lokalno)
- [Promenljive okruženja](#promenljive-okruženja)
- [Komande](#komande)
- [Uvoz podataka (Excel/CSV)](#uvoz-podataka-excelcsv)
- [Struktura projekta](#struktura-projekta)
- [Testovi i CI](#testovi-i-ci)
- [Puštanje u produkciju (Render)](#puštanje-u-produkciju-render)
- [Backup baze](#backup-baze)
- [Dokumentacija](#dokumentacija)

## Funkcionalnosti

### Za korisnike

- **Katalog uređaja**: brendovi, stablo kategorija, uređaji (modeli) sa revizijama po godinama, slikama i tehničkim specifikacijama.
- **Dokumenti**: uputstva, servisni priručnici i ostali PDF dokumenti po uređaju, sa verzijama (uvek se vidi poslednja, starije ostaju dostupne).
- **Rezervni delovi**: spisak delova po uređaju, kategorije delova, kartica dela (šifra, OEM šifra, "kompatibilno sa", zamenski deo) i dugmad za webshopove gde deo može da se kupi.
- **Interaktivni rasklopni crteži (SVG)**: klik na broj pozicije na crtežu označava deo u tabeli i obrnuto.
- **Servisne informacije**: servisni i tehnički bilteni, poznati problemi, uputstva za popravku i tehničke izmene, vezani za uređaje.
- **Pretraga** po uređajima, delovima, dokumentima i servisnim informacijama, sa predlozima dok se kuca.
- **Omiljeni i nedavno pregledani** uređaji, **obaveštenja** (u portalu i mejlom), **vesti** na početnoj strani.
- **Utisci i predlozi**: prijava problema na uređaju (sa serijskim brojem, datumom kupovine i slikama) ili predlog za unapređenje.
- **Tri jezika**: srpski (glavni), engleski i slovenački. Jezik se bira po kolačiću, nalogu ili jeziku browsera, a adresa ostaje ista (`/products/...`). Link sa jezikom (`/en/products/...`) postavlja taj jezik.

### Nalozi i uloge

Registracija čeka odobrenje admina. Uloge, od najniže do najviše (svaka ima sva prava uloga ispod sebe):

| Uloga | Šta može |
| --- | --- |
| `USER` | vidi javni sadržaj |
| `EMPLOYEE` | vidi i interni sadržaj (OEM šifre, interni bilteni, dokumenti i obaveštenja) |
| `TECHNICIAN` | objavljuje svoje servisne informacije, dokumente i obaveštenja, menja samo svoje |
| `ADMIN` | upravlja celim portalom |
| `SUPER_ADMIN` | kao admin, plus upravljanje adminima |

Lozinke su hešovane, sesije u bazi, pokušaji prijave i registracije ograničeni, a važne akcije se upisuju u audit log.

### Admin panel (`/admin`)

- Brendovi, kategorije (sa redosledom uređaja), uređaji, revizije, specifikacije (polja po kategoriji)
- Rezervni delovi, kategorije delova, liste delova po uređaju, rasklopni crteži
- Dokumenti i vrste dokumenata, **bulk upload** dokumenata i slika
- Servisne informacije, obaveštenja, slajdovi i vesti na početnoj strani, webshopovi
- Korisnici (odobravanje, uloge, deaktivacija), utisci i predlozi
- **Uvoz iz Excela/CSV-a** sa pregledom izmena pre upisa
- **Data quality**: mogući duplikati i nepotpuni podaci posle uvoza
- Masovne akcije na listama (objavi, arhiviraj), filteri i pretraga

## Tehnologije

| Deo | Tehnologija |
| --- | --- |
| Aplikacija | Next.js 16 (App Router, Server Actions), React 19, TypeScript |
| Izgled | Tailwind CSS 4, shadcn/ui, lucide ikonice |
| Baza | PostgreSQL (Neon u produkciji), Prisma 7 sa `@prisma/adapter-pg` |
| Fajlovi | Cloudflare R2 (S3 API); lokalno folder `.storage/` |
| Mejlovi | Nodemailer preko bilo kog SMTP servisa |
| Excel | ExcelJS (uvoz i šablon) |
| Validacija | Zod; SVG crteži se čiste pri uploadu (htmlparser2) |
| Testovi | Vitest |
| Hosting | Render (Frankfurt), CI i backup na GitHub Actions |

## Pokretanje lokalno

Potrebno: **Node 22** (vidi `.node-version`), **pnpm 10**, **PostgreSQL 16** (lokalno ili Neon razvojna grana).

```bash
pnpm install          # instalira pakete i generiše Prisma klijent (postinstall)
cp .env.example .env  # pa upiši svoj DATABASE_URL
pnpm db:migrate       # napravi tabele u bazi
pnpm db:seed          # početni podaci (zemlje)
pnpm create-super-admin --username admin --email admin@example.com --first Ime --last Prezime
pnpm dev              # http://localhost:3000
```

`create-super-admin` ispiše privremenu lozinku. Prijavi se njom na `/login`, a portal odmah traži novu.

Provera veze sa bazom: http://localhost:3000/api/health treba da vrati `"database":"ok"`.

Posle svakog Pull-a sa novim migracijama pokreni `pnpm db:migrate`.

## Promenljive okruženja

Primer je u [`.env.example`](.env.example). Pravi `.env` se nikad ne commituje.

| Promenljiva | Lokalno | Render (produkcija) |
| --- | --- | --- |
| `DATABASE_URL` | lokalni Postgres ili Neon dev grana | Neon URL sa `-pooler`, uz `?sslmode=verify-full` |
| `DIRECT_URL` | nije potreban | Neon URL bez `-pooler` (za migracije) |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | opciono (bez njih fajlovi idu u `.storage/`) | obavezno (disk na Renderu se briše pri svakom deployu) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM` | opciono | potrebno za mejlove |
| `APP_URL` | opciono | javna adresa portala, za linkove u mejlovima |
| `FEEDBACK_EMAIL` | opciono | adresa na koju stižu utisci i predlozi |

Bez SMTP podešavanja portal radi normalno, a mejlovi čekaju u bazi i šalju se kad se SMTP podesi.

## Komande

| Komanda | Šta radi |
| --- | --- |
| `pnpm dev` | razvojni server sa automatskim osvežavanjem |
| `pnpm build` / `pnpm start` | produkcioni build i pokretanje (isto što radi Render) |
| `pnpm typecheck` | TypeScript provera |
| `pnpm lint` | ESLint |
| `pnpm test` / `pnpm test:watch` | Vitest testovi (`*.test.ts` pored koda koji testiraju) |
| `pnpm db:migrate` | primenjuje nove migracije i osvežava Prisma klijent |
| `pnpm db:deploy` | primenjuje postojeće migracije (CI i Render) |
| `pnpm db:seed` | početni podaci, bezbedno više puta |
| `pnpm db:studio` | pregled baze u browseru |
| `pnpm create-super-admin` | pravi Super Admina (ili mu daje novu privremenu lozinku) |

## Uvoz podataka (Excel/CSV)

**Admin > Import**: preuzmi šablon (Excel sa listom `Instructions`), popuni listove koji ti trebaju i učitaj fajl.

- Listovi: **Brands**, **Categories**, **Products**, **Spare parts**, **Product parts lists**, **Webshop codes**.
- Kolone se prepoznaju po nazivu (prihvataju se i srpski nazivi), redosled nije bitan. Prevodi idu u kolone kao `Name EN` i `Name SI`.
- Prazna ćelija = zadrži postojeću vrednost; crtica (`-`) briše opcionu vrednost.
- Prvo se prikaže pregled svih izmena i grešaka, a uvoz ide u jednoj transakciji (sve ili ništa).

Dokumenti i slike se masovno dodaju kroz **Admin > Documents > Bulk upload** i **Admin > Images > Bulk**. Posle uvoza proveri **Admin > Data quality**.

## Struktura projekta

```
prisma/
  schema.prisma           modeli (tabele), jedini izvor istine za bazu
  migrations/             SQL migracije, idu u git
  seed.ts                 početni podaci
  create-super-admin.ts   prvi Super Admin
src/
  proxy.ts                jezik (prepisuje adresu na /sr|en|sl/...) i preusmeravanje na /login
  app/
    [lang]/               sve stranice, po jeziku
      (auth)/             /login, /register, /change-password
      products/ parts/ brands/ service-info/ search/ news/ favorites/ notifications/ feedback/ profile/
      admin/              admin panel
    api/
      health/             GET /api/health
      files/[id]/         fajlovi, samo za prijavljene
      drawings/[id]/      SVG crteži za interaktivni prikaz
      suggest/            predlozi za pretragu
  components/             ui/ (shadcn), admin/, catalog/, home/, news/, feedback/, auth/
  lib/
    auth/                 lozinke, sesije, uloge, ograničenje pokušaja; dal.ts kaže ko je prijavljen
    catalog/              uređaji, kategorije, pretraga, data quality
    parts/ documents/ drawings/ service-info/ notifications/ feedback/ webshops/ slides/
    import/               Excel/CSV uvoz: čitanje, plan izmena, upis
    i18n/                 jezici; catalog/ sadrži prevode tekstova sajta
    storage/              R2 ili lokalni folder, provera vrste fajla
    db.ts                 jedan Prisma klijent za celu aplikaciju
    audit.ts              upis u audit log
  generated/prisma/       generisan Prisma klijent (nije u gitu)
docs/                     specifikacija i uputstvo za produkciju
render.yaml               opis Render servisa
.github/workflows/        CI i dnevni backup
```

### Prevodi

Srpski (latinica) je glavni jezik. Tekstovi sajta su u `src/lib/i18n/catalog/`, a sadržaj iz baze ima prevode u poljima `*En` i `*Sl` (unose se u admin formama ili kroz uvoz).

## Testovi i CI

Testovi su pored koda (`src/**/*.test.ts`) i pokreću se sa `pnpm test`.

GitHub Actions ([`ci.yml`](.github/workflows/ci.yml)) se pokreće na svaki pull request i push u `main`, sa pravom PostgreSQL bazom:

1. instalacija paketa
2. sve migracije na praznu bazu
3. typecheck
4. lint
5. testovi
6. build

## Puštanje u produkciju (Render)

Servis je opisan u [`render.yaml`](render.yaml) (Render Blueprint):

- svaki push u `main` pravi novu verziju, ali tek kad CI prođe (`autoDeployTrigger: checksPass`)
- build pokreće `pnpm install`, migracije (`db:deploy`), seed i `pnpm build`
- health check: `/api/health`
- tajne se unose u Render panelu (Environment), nikad u repo

Besplatan plan uspava servis posle 15 minuta bez posete; za rad sa pravim korisnicima preporuka je plaćeni plan.

Ceo postupak (Neon, R2, SMTP, domen, prvi admin, uvoz podataka): [docs/PRODUKCIJA.md](docs/PRODUKCIJA.md).

## Backup baze

- Neon čuva istoriju baze (povratak na trenutak u prošlosti).
- Workflow [`backup.yml`](.github/workflows/backup.yml) svaki dan u 02:30 UTC pravi `pg_dump` i čuva ga 30 dana kao GitHub artefakt. Potrebna je tajna `BACKUP_DATABASE_URL` (Neon URL bez `-pooler`). Može i ručno: **Actions > Backup > Run workflow**.

Povratak baze iz backupa: [docs/PRODUKCIJA.md](docs/PRODUKCIJA.md).

## Dokumentacija

- [docs/TECHNICAL_SERVICE_PORTAL_SPECIFICATION.md](docs/TECHNICAL_SERVICE_PORTAL_SPECIFICATION.md): tehnička specifikacija
- [docs/specifikacija/](docs/specifikacija/): spisak funkcionalnosti, model podataka i plan projekta (PDF)
- [docs/PRODUKCIJA.md](docs/PRODUKCIJA.md): produkcija, backup i povratak baze
