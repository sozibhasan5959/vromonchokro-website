# Backup and restore

Two things hold the site's data:

1. **The MySQL database:** all content, enquiries, settings, users (password hashes), menus and redirects.
2. **The uploads folder** (`UPLOAD_DIR`): images uploaded through the admin. Images imported from the old site live in the repository under `public/seed/` and are restored with the code.
3. **The private documents folder** (`PRIVATE_DIR`, default `private-documents` next to `UPLOAD_DIR`): passport copies and other papers guests upload on their booking page. The database only lists them; the files live here.

Back up all three. Treat every backup as confidential: it contains customer names, phone numbers and identity documents.

## Backing up

### From the admin (any time)
Admin > Backup & export > **Download SQL backup** (admins and super admins). The file contains `DROP TABLE` / `CREATE TABLE` / `INSERT` statements for every table except `sessions` and `login_attempts`. The download is recorded in the activity log.

CSV exports of enquiries and newsletter subscribers are on the same page.

### Hostinger automatic backups
hPanel > Websites > Backups keeps daily or weekly copies of files and databases depending on the plan. Check the retention period and do not rely on it alone.

### Over SSH (scriptable)

```bash
mysqldump --single-transaction --default-character-set=utf8mb4 -u "$DB_USER" -p "$DB_NAME" > vromonchokro-$(date +%F).sql
```

```bash
tar -czf uploads-$(date +%F).tar.gz -C "$(dirname "$UPLOAD_DIR")" "$(basename "$UPLOAD_DIR")"
tar -czf private-docs-$(date +%F).tar.gz -C "$(dirname "$PRIVATE_DIR")" "$(basename "$PRIVATE_DIR")"
```

Suggested routine: weekly download from the admin plus Hostinger's own backups, and a copy before every release that contains a migration.

## Restoring

> Restoring replaces current data. Take a fresh backup first.

1. **Database:** hPanel > Databases > phpMyAdmin > select the database > Import > choose the `.sql` file > Go. Over SSH: `mysql -u "$DB_USER" -p "$DB_NAME" < backup.sql`.
2. **Uploads:** extract the archive back into `UPLOAD_DIR` (File Manager > upload zip > Extract).
3. Run `npm run db:migrate` in case the backup predates a migration.
4. Restart the Node.js app. Users must sign in again because sessions are not part of the backup.

## Moving to a new server

Deploy the code (DEPLOY_HOSTINGER.md), set the environment variables, import the SQL backup instead of running `db:seed`, copy the uploads folder, restart.
