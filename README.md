# Service Portal

Internal web portal with complete technical documentation for all company devices: manuals, service information, spare parts, interactive exploded-view drawings and specifications, in one place and in three languages (RS / EN / SI).

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4169E1?logo=postgresql&logoColor=white)
![Render](https://img.shields.io/badge/hosting-Render-46E3B7?logo=render&logoColor=black)

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Running locally](#running-locally)
- [Environment variables](#environment-variables)
- [Scripts](#scripts)
- [Data import (Excel/CSV)](#data-import-excelcsv)
- [Project structure](#project-structure)
- [Tests and CI](#tests-and-ci)
- [Deployment (Render)](#deployment-render)
- [Database backup](#database-backup)

## Features

### For users

- **Device catalog**: brands, category tree, devices (models) with revisions by year, images and technical specifications.
- **Documents**: manuals, service manuals and other PDFs per device, with versions (the latest is shown, older ones stay available).
- **Spare parts**: parts list per device, part categories, part page (part number, OEM number, "compatible with", replacement part) and buttons for the webshops where the part can be bought.
- **Interactive exploded-view drawings (SVG)**: clicking a position number on the drawing highlights the part in the table, and the other way around.
- **Service information**: service and technical bulletins, known issues, repair instructions and technical modifications, linked to devices.
- **Search** across devices, parts, documents and service information, with suggestions while typing.
- **Favorites and recently viewed** devices, **notifications** (in the portal and by email), **news** on the home page.
- **Feedback**: report a device issue (with serial number, purchase date and photos) or send a suggestion.
- **Three languages**: Serbian (main), English and Slovenian. The language comes from a cookie, the user account or the browser language, and the URL stays the same (`/products/...`). A URL with a language prefix (`/en/products/...`) switches to that language.

### Accounts and roles

New registrations wait for admin approval. Roles, from lowest to highest (each role has all the rights of the roles below it):

| Role          | Can                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------- |
| `USER`        | see public content                                                                          |
| `EMPLOYEE`    | also see internal content (OEM numbers, internal bulletins, documents and notifications)    |
| `TECHNICIAN`  | publish their own service information, documents and notifications, and edit only their own |
| `ADMIN`       | manage the whole portal                                                                     |
| `SUPER_ADMIN` | same as admin, plus manage admins                                                           |

Passwords are hashed, sessions are stored in the database, login and registration attempts are rate limited, and important actions are written to an audit log. In production the app runs behind `server.mjs`, a small gate that refuses request bodies over 1 MB without a valid session (and over 55 MB always) before Next.js reads them, queues big uploads and limits request floods per IP address.

### Admin panel (`/admin`)

- Brands, categories (with device ordering), devices, revisions, specifications (fields per category)
- Spare parts, part categories, parts lists per device, exploded-view drawings
- Documents and document types, **bulk upload** of documents and images
- Service information, notifications, home page slides and news, webshops
- Users (approval, roles, deactivation), feedback
- **Excel/CSV import** with a preview of changes before saving
- **Data quality**: possible duplicates and incomplete data after an import
- Bulk actions on lists (publish, archive), filters and search

## Tech stack

| Part       | Technology                                                          |
| ---------- | ------------------------------------------------------------------- |
| App        | Next.js 16 (App Router, Server Actions), React 19, TypeScript       |
| UI         | Tailwind CSS 4, shadcn/ui, lucide icons                             |
| Database   | PostgreSQL (Neon in production), Prisma 7 with `@prisma/adapter-pg` |
| Files      | Cloudflare R2 (S3 API); locally the `.storage/` folder              |
| Email      | Nodemailer over any SMTP service                                    |
| Excel      | ExcelJS (import and template)                                       |
| Validation | Zod; SVG drawings are sanitized on upload (htmlparser2)             |
| Tests      | Vitest                                                              |
| Hosting    | Render (Frankfurt), CI and backups on GitHub Actions                |

## Running locally

Requirements: **Node 22** (see `.node-version`), **pnpm 10**, **PostgreSQL 16** (local or a Neon dev branch).

```bash
pnpm install          # installs packages and generates the Prisma client (postinstall)
cp .env.example .env  # then set your DATABASE_URL
pnpm db:migrate       # creates the database tables
pnpm db:seed          # initial data (countries)
pnpm create-super-admin --username admin --email admin@example.com --first First --last Last
pnpm dev              # http://localhost:3000
```

`create-super-admin` prints a temporary password. Sign in with it at `/login`, and the portal asks for a new one right away.

Database check: http://localhost:3000/api/health should return `"database":"ok"`.

After every pull that brings new migrations, run `pnpm db:migrate`.

## Environment variables

See [`.env.example`](.env.example).

| Variable                                                                 | Local                                           | Render (production)                                  |
| ------------------------------------------------------------------------ | ----------------------------------------------- | ---------------------------------------------------- |
| `DATABASE_URL`                                                           | local Postgres or Neon dev branch               | Neon URL with `-pooler`, plus `?sslmode=verify-full` |
| `DIRECT_URL`                                                             | not needed                                      | Neon URL without `-pooler` (for migrations)          |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | optional (without them files go to `.storage/`) | required (the Render disk is wiped on every deploy)  |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`     | optional                                        | needed for emails                                    |
| `APP_URL`                                                                | optional                                        | public portal URL, used for links in emails          |
| `FEEDBACK_EMAIL`                                                         | optional                                        | address that receives feedback                       |

Without SMTP settings the portal works normally; emails wait in the database and are sent once SMTP is configured.

## Scripts

| Command                         | What it does                                                   |
| ------------------------------- | -------------------------------------------------------------- |
| `pnpm dev`                      | development server with hot reload                             |
| `pnpm build` / `pnpm start`     | production build and start through `server.mjs` (same as on Render) |
| `pnpm typecheck`                | TypeScript check                                               |
| `pnpm lint`                     | ESLint                                                         |
| `pnpm test` / `pnpm test:watch` | Vitest tests (`*.test.ts` next to the code they test)          |
| `pnpm db:migrate`               | applies new migrations and regenerates the Prisma client       |
| `pnpm db:deploy`                | applies existing migrations (CI and Render)                    |
| `pnpm db:seed`                  | initial data, safe to run multiple times                       |
| `pnpm db:studio`                | browse the database in the browser                             |
| `pnpm create-super-admin`       | creates a Super Admin (or gives them a new temporary password) |

## Data import (Excel/CSV)

**Admin > Import**: download the template (Excel with an `Instructions` sheet), fill in the sheets you need and upload the file.

- Sheets: **Brands**, **Categories**, **Products**, **Spare parts**, **Product parts lists**, **Webshop codes**.
- Columns are matched by name (Serbian names are accepted too), in any order. Translations go into columns like `Name EN` and `Name SI`.
- Empty cell = keep the current value; a dash (`-`) clears an optional value.
- You first see a preview of all changes and errors, and the import runs in a single transaction (all or nothing).

Documents and images can be added in bulk through **Admin > Documents > Bulk upload** and **Admin > Images > Bulk**. After an import, check **Admin > Data quality**.

## Project structure

```
prisma/
  schema.prisma           models (tables), the single source of truth for the database
  migrations/             SQL migrations, committed to git
  seed.ts                 initial data
  create-super-admin.ts   first Super Admin
src/
  proxy.ts                language (rewrites the URL to /sr|en|sl/...) and redirect to /login
  app/
    [lang]/               all pages, per language
      (auth)/             /login, /register, /change-password
      products/ parts/ brands/ service-info/ search/ news/ favorites/ notifications/ feedback/ profile/
      admin/              admin panel
    api/
      health/             GET /api/health
      files/[id]/         files, signed-in users only
      drawings/[id]/      SVG drawings for the interactive view
      suggest/            search suggestions
  components/             ui/ (shadcn), admin/, catalog/, home/, news/, feedback/, auth/
  lib/
    auth/                 passwords, sessions, roles, rate limiting; dal.ts tells who is signed in
    catalog/              devices, categories, search, data quality
    parts/ documents/ drawings/ service-info/ notifications/ feedback/ webshops/ slides/
    import/               Excel/CSV import: reading, change plan, writing
    i18n/                 languages; catalog/ holds the site text translations
    storage/              R2 or local folder, file type checks
    db.ts                 single Prisma client for the whole app
    audit.ts              audit log
  generated/prisma/       generated Prisma client (not in git)
docs/                     specification and production guide
render.yaml               Render service definition
.github/workflows/        CI and daily backup
```

### Translations

Serbian (Latin) is the main language. Site texts are in `src/lib/i18n/catalog/`, and database content has translations in `*En` and `*Sl` fields (entered in admin forms or through the import).

## Tests and CI

Tests live next to the code (`src/**/*.test.ts`) and run with `pnpm test`.

GitHub Actions ([`ci.yml`](.github/workflows/ci.yml)) runs on every pull request and push to `main`, with a real PostgreSQL database:

1. install packages
2. apply all migrations to an empty database
3. typecheck
4. lint
5. tests
6. build

## Deployment (Render)

The service is defined in [`render.yaml`](render.yaml) (Render Blueprint):

- every push to `main` creates a new deploy, but only after CI passes (`autoDeployTrigger: checksPass`)
- the build runs `pnpm install`, migrations (`db:deploy`), seed and `pnpm build`
- health check: `/api/health`
- environment variables are set in the Render dashboard (Environment)

Full procedure (Neon, R2, SMTP, domain, first admin, data import): [docs/PRODUKCIJA.md](docs/PRODUKCIJA.md) (in Serbian).

## Database backup

- Neon keeps database history (point-in-time restore).
- The [`backup.yml`](.github/workflows/backup.yml) workflow runs `pg_dump` every day at 02:30 UTC and keeps it for 30 days as a GitHub artifact. It needs the `BACKUP_DATABASE_URL` secret (Neon URL without `-pooler`). It can also be run manually: **Actions > Backup > Run workflow**.

Restoring from a backup: [docs/PRODUKCIJA.md](docs/PRODUKCIJA.md).
