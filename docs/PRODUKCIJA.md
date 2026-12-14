# Puštanje u produkciju

Redosled koraka za prvo puštanje portala (pilot), backup i povratak baze.

## 1. Baza (Neon)

1. Napravi **novu, praznu** bazu ili granu samo za produkciju (npr. grana `production`).
   Test podaci iz razvoja tako ne ulaze u produkciju.
2. Iz Neon panela uzmi dva URL-a:
   - `DATABASE_URL`: pooled (host sadrži `-pooler`)
   - `DIRECT_URL`: direktni (bez `-pooler`), za migracije
3. Na kraj oba URL-a stavi `?sslmode=verify-full` (ako već ima `?`, onda `&sslmode=verify-full`
   umesto `sslmode=require`).

## 2. Fajlovi (Cloudflare R2)

Poseban bucket za produkciju i API ključ samo za taj bucket. Na Renderu su R2 promenljive obavezne.

## 3. Mejlovi (SMTP)

Bilo koji SMTP servis (Brevo, Mailgun, Microsoft 365...). Popuni `SMTP_HOST`, `SMTP_PORT`,
`SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`. Adresa u `EMAIL_FROM` mora biti na domenu koji je
potvrđen kod SMTP servisa (SPF/DKIM), inače mejlovi idu u spam.

`FEEDBACK_EMAIL`: adresa na koju stiže mejl kad korisnik pošalje povratnu informaciju.

## 4. Render

1. Promenljive iz `render.yaml` unesi u Render panelu (Environment).
2. `APP_URL` = javna adresa portala, npr. `https://portal.example.com`.
3. Besplatan plan uspava servis posle 15 minuta bez posete (prvo otvaranje traje i do minut).
   Za pilot sa pravim korisnicima preporuka je plaćeni plan (Starter).
4. Build sam pokreće migracije i seed (zemlje), pa tek onda novu verziju.

## 5. Domen

U Renderu: Settings > Custom Domains > dodaj domen, pa kod registra domena dodaj DNS zapis koji
Render pokaže. HTTPS sertifikat Render pravi sam. Posle toga ažuriraj `APP_URL`.

## 6. Prvi admin

Lokalno, sa `.env` u kome su produkcioni `DATABASE_URL` i `DIRECT_URL`:

```
pnpm create-super-admin --username admin --email ime@firma.rs --first Ime --last Prezime
```

Skripta ispiše privremenu lozinku; pri prvoj prijavi portal traži novu. Posle toga vrati `.env`
na lokalnu bazu.

## 7. Podaci

Brendovi, kategorije, proizvodi i delovi: Admin > Import (Excel/CSV). Dokumenti: Admin > Documents >
Bulk upload. Posle uvoza proveri Admin > Data quality.

## 8. Backup

- Neon sam čuva istoriju (povratak na trenutak u prošlosti). Na besplatnom planu je taj period kratak,
  na plaćenom duži.
- Pored toga, GitHub svaki dan pravi `pg_dump` (workflow `Backup`) i čuva ga 30 dana.
  Treba dodati tajnu `BACKUP_DATABASE_URL` (direktni Neon URL) u GitHub:
  Settings > Secrets and variables > Actions > New repository secret.
  Prvi put pokreni ručno: Actions > Backup > Run workflow.
- Fajlovi (PDF, slike) su u R2 i nisu deo ovog backupa.

### Provera povratka (uradi bar jednom pre pilota)

1. Actions > Backup > poslednje pokretanje > preuzmi artefakt i raspakuj `servisni-portal.dump`.
2. U Neonu napravi praznu test granu i uzmi njen direktni URL.
3. `pg_restore --no-owner --no-privileges --dbname "<URL test grane>" servisni-portal.dump`
4. Pokreni portal lokalno nad tom granom i proveri da su podaci tu. Zatim obriši test granu.

## 9. Pilot

- Korisnici se registruju, admin ih odobrava (Admin > Users).
- Greške i predloge šalju preko dugmeta **Feedback** u zaglavlju; stižu u Admin > Feedback
  (i mejlom na `FEEDBACK_EMAIL`).
- Zdravlje servisa: `/api/health` (Render ga proverava sam).
