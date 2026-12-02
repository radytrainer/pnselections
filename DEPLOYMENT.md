# Deploying with Docker: step by step

This guide takes you from nothing to a running Scholarship Selection Tracker
on a server, using Docker Compose. Follow the steps in order.

For the architecture, scaling options and the full variable reference, see
[docs/10-deployment.md](docs/10-deployment.md).

---

## What gets deployed

`docker compose` runs six containers on one machine:

```
browser ──HTTPS──► caddy ──/api/*──► api (Express) ──► postgres
                     │                    ├──────────► redis
                     └──────other──► web (Next.js)     └──► storage volume (or S3)
```

| Container | What it does |
|---|---|
| `caddy` | The only public entry point (ports 80 and 443). Gets and renews the HTTPS certificate automatically. |
| `web` | The Next.js frontend. |
| `api` | The REST API. Checks Firebase sign-ins and stores uploaded files. |
| `migrate` | Runs at every deploy, applies new database migrations, then exits. |
| `postgres` | The database. Only reachable from the server itself. |
| `redis` | Cache, rate limiting and live committee votes. |

Sign-in uses **Firebase Authentication**, so you need a Firebase project.

---

## Step 1: Check what you need

- [ ] **A server**: Ubuntu 24.04 or Amazon Linux 2023, at least **2 CPU, 4 GB RAM, 30 GB disk** (for example AWS EC2 `t3.medium`).
- [ ] **SSH access** to it: the `.pem` key file and the user (`ubuntu` or `ec2-user`).
- [ ] **A domain name** such as `tracker.example.org`, if you want HTTPS. Without one, the site runs on plain HTTP at the server's IP address.
- [ ] **The Firebase project** used for sign-in, with access to its console.
- [ ] **On your computer**: this repository, and Git Bash (Windows) or a terminal (macOS/Linux).

> Building the web app needs about 2 GB of memory. On a server with less than
> 2 GB RAM, use the `--ship-images` option in Step 5A.

---

## Step 2: Prepare the server

### 2.1 Open the firewall

In the server's firewall (on AWS, the **security group**), allow inbound:

| Port | From | Why |
|---|---|---|
| 22 | Your office IP only | SSH |
| 80 | Anywhere | HTTP, and the HTTPS certificate check |
| 443 | Anywhere | HTTPS |

Do **not** open 5432 (Postgres) or 6379 (Redis).

### 2.2 Give the server a fixed IP and point the domain at it

1. On AWS, attach an **Elastic IP** to the instance, so the address doesn't change on reboot.
2. At your domain provider, create a DNS **A record**: `tracker.example.org` → that IP.
3. Wait until it resolves. From your computer:
   ```bash
   nslookup tracker.example.org      # should print the server's IP
   ```

Caddy can only get the HTTPS certificate once the domain points at the server.

---

## Step 3: Get the Firebase keys

You need six values. Put them in a file called **`firebase.env`**. Keep this
file private and never commit it.

### 3.1 Web config (3 values)

Firebase console → ⚙ **Project settings** → **General** → *Your apps* → the
web app → **SDK setup and configuration** → *Config*.

```bash
NEXT_PUBLIC_FIREBASE_API_KEY=AIza...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project
```

### 3.2 Admin service account (3 values)

Firebase console → ⚙ **Project settings** → **Service accounts** →
**Generate new private key**. This downloads a JSON file. Copy three fields from it:

```bash
FIREBASE_ADMIN_PROJECT_ID=your-project
FIREBASE_ADMIN_CLIENT_EMAIL=firebase-adminsdk-xxxxx@your-project.iam.gserviceaccount.com
FIREBASE_ADMIN_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIE...\n-----END PRIVATE KEY-----\n"
```

The private key must be on **one line**, wrapped in **double quotes**, with
the line breaks kept as the two characters `\n`. Copy the `private_key` value
from the JSON exactly as it appears there; it is already in this form.

### 3.3 Allow the domain to sign in

Firebase console → **Authentication** → **Settings** → **Authorized domains**
→ **Add domain** → `tracker.example.org` (or the server IP if you have no domain).

If you skip this, the site loads but sign-in fails.

---

## Step 4: Choose how to deploy

| | Option A: from your computer | Option B: on the server |
|---|---|---|
| You run | One script on your computer | A few commands over SSH |
| Code gets there by | Upload of your local folder, or `git pull` with `--git` | `git clone` |
| Best for | Most cases | When the server should track the Git repository |

Both options end with the same result. Do **one** of them.

---

## Step 5A: Deploy from your computer (recommended)

Put the six Firebase values (Step 3) into your local **`.env`** or **`.env.local`**.
The script reads them from there.

Then, from the project folder in Git Bash:

```bash
./scripts/remote-deploy.sh ubuntu@<server-ip> \
    --key ~/Downloads/<your-key>.pem \
    --domain tracker.example.org
```

- Use `ec2-user@...` for Amazon Linux.
- Leave out `--domain` to serve plain HTTP on the IP.
- Add `--ship-images` for small servers (under 2 GB RAM). The images are then built on your computer, which needs Docker running.

The script then does the following:

1. Uploads the app. It leaves out `.env`, `node_modules`, backups and local uploads.
2. Installs Docker on the server (first time only).
3. Creates the server's `.env` with **new random passwords** and your Firebase keys. Later runs keep this file unchanged.
4. Builds the images, runs migrations and starts all containers. The first build takes 5–10 minutes.
5. Checks `https://tracker.example.org/api/health`.

### Bringing your existing data (optional)

To copy your current database to the new server, make a backup first and pass it with `--data`:

```bash
./scripts/backup-db.sh                       # creates backups/scholarship-<time>.dump
./scripts/remote-deploy.sh ubuntu@<server-ip> --key <key>.pem \
    --domain tracker.example.org \
    --data backups/scholarship-<time>.dump
```

You'll be asked to type `restore` on the server to confirm. This **replaces**
the server's database.

Continue with [Step 6](#step-6-check-that-it-works).

---

## Step 5B: Deploy on the server

### 5B.1 Get the code onto the server

```bash
ssh -i <your-key>.pem ubuntu@<server-ip>
git clone <repo-url> selection-tracker
cd selection-tracker
```

### 5B.2 Copy the Firebase keys up

From **your computer**, in a second terminal:

```bash
scp -i <your-key>.pem firebase.env ubuntu@<server-ip>:~/
```

Optional: to restore existing data, also copy a database dump and an uploads
archive made by `./scripts/backup-db.sh`:

```bash
scp -i <your-key>.pem backups/scholarship-<time>.dump backups/storage-<time>.tar.gz ubuntu@<server-ip>:~/
```

### 5B.3 Run the installer

Back on the server, **without `sudo`**. The script asks for it when needed:

```bash
bash scripts/server-install.sh tracker.example.org
```

To serve more than one name, list them all, for example
`bash scripts/server-install.sh tracker.example.org www.tracker.example.org`.

The installer runs five steps. If one fails, fix the cause and run the same command again.

| Step | What happens |
|---|---|
| 1/5 Docker | Installs Docker, Docker Compose and 2 GB of swap. Skipped if Docker is already installed. |
| 2/5 Settings | Creates `.env` with random passwords, sets the domain, and adds the keys from `~/firebase.env`, then deletes that file. |
| 3/5 Build and start | Builds the images, runs migrations and starts everything. Takes 5–10 minutes. |
| 4/5 Restore database | Only if a `~/scholarship-*.dump` is present. Asks you to type `restore`. |
| 5/5 Restore files | Only if a `~/storage-*.tar.gz` is present. |

<details>
<summary>Doing the same steps by hand</summary>

```bash
sudo ./scripts/setup-server.sh              # Docker, compose, AWS CLI, swap
exit                                        # log out and back in so the docker group applies
ssh -i <your-key>.pem ubuntu@<server-ip> && cd selection-tracker

./scripts/init-env.sh tracker.example.org   # .env with generated passwords
nano .env                                   # paste the six Firebase values
./scripts/deploy.sh                         # build, migrate, start
```
</details>

---

## Step 6: Check that it works

On the server, in the `selection-tracker` folder:

```bash
docker compose ps
```

`postgres`, `redis`, `api`, `web` and `caddy` should be **Up**, and the first
four **(healthy)**. `migrate` doesn't appear in the list because it exits after
each run.

```bash
curl https://tracker.example.org/api/health
```

This should return a JSON response reporting the database and Redis as OK.
Then open `https://tracker.example.org` in a browser. You should see the sign-in page.

If something is wrong, see [Troubleshooting](#troubleshooting).

---

## Step 7: Create the first Super Admin

On a new, empty database nobody can sign in yet. Every later account is
created in the app under **Admin → Users**. The first one has to be created by hand.

### 7.1 Create the Firebase account

Firebase console → **Authentication** → **Users** → **Add user**: enter the
email and a password. Copy the **User UID** shown in the list.

### 7.2 Add the user to the database

On the server, replace the three `<...>` values:

```bash
docker compose exec -T postgres psql -U postgres scholarship <<'SQL'
with u as (
  insert into users (firebase_uid, email, full_name)
  values ('<FIREBASE_UID>', '<admin@example.org>', '<Full Name>')
  returning id
)
insert into user_roles (user_id, role_id)
select u.id, r.id from u, roles r where r.name = 'super_admin';
SQL
```

The output should end with `INSERT 0 1`.

### 7.3 Give the Firebase account the role

```bash
docker compose exec api node -e \
  'require("./dist/auth").setUserClaims(process.argv[1], { role: "super_admin" }).then(() => console.log("done"))' \
  <FIREBASE_UID>
```

It should print `done`. Now sign in at the site with that email and password.

> If you restored a database in Step 5, your existing users are already there
> and can sign in. Skip this step.

---

## Step 8: Set up daily backups

Each backup saves a database dump, plus an archive of the uploaded files when they
are stored locally, into `backups/`. Dumps older than 14 days are deleted.

```bash
crontab -e
```

Add this line, using `/home/ec2-user/...` on Amazon Linux:

```
30 2 * * * cd /home/ubuntu/selection-tracker && ./scripts/backup-db.sh >> backups/backup.log 2>&1
```

A copy that stays on the same server doesn't protect you if the server is lost.
Also do at least one of:

- Set `BACKUP_S3_URI=s3://your-bucket/scholarship-tracker` in `.env`. Each backup is then uploaded to S3. The server needs an IAM role that can write to that bucket.
- Turn on **EBS snapshots** for the instance's disk (AWS → EC2 → *Lifecycle Manager*).

---

## Updating to a new version

Each update takes a backup, builds the new images, runs new migrations, then
restarts the containers. The database is kept.

**If you used Option A**, from your computer:

```bash
./scripts/remote-deploy.sh ubuntu@<server-ip> --key <key>.pem --domain tracker.example.org
```

Do **not** pass `--data` for an update. It would replace the server's data.

**If you used Option B**, on the server:

```bash
cd selection-tracker
./scripts/deploy.sh --pull
```

Only commits already pushed to the repository are deployed.

---

## Restoring a backup

This **replaces** the current database:

```bash
./scripts/restore-db.sh backups/scholarship-<time>.dump
```

Type `restore` when asked. The script stops the API, restores the dump,
re-applies migrations and starts the API again.

To restore uploaded files from the matching archive:

```bash
docker compose exec -T api tar -xzf - -C /data/storage < backups/storage-<time>.tar.gz
```

---

## Troubleshooting

| Symptom | Check / fix |
|---|---|
| Site doesn't load at all | Ports 80 and 443 are open in the security group. `docker compose ps` shows `caddy` as Up. |
| Browser warns about the certificate, or HTTPS fails | DNS must point at this server (`nslookup`). Port 80 must be open, because Let's Encrypt checks it. See `docker compose logs --tail=50 caddy`. |
| Page loads but sign-in fails | The domain is missing from Firebase **Authorized domains** (Step 3.3). |
| Signed in, but every page says "not allowed" or is empty | The account has no role. Do Step 7.2 and 7.3 for it, or have a Super Admin set its role under **Admin → Users**. |
| `deploy.sh` stops with "Set … in .env" | A Firebase value is empty in `.env`. Fill it in and run again. |
| `API did not become healthy` | Read the logs it prints. A wrong `FIREBASE_ADMIN_PRIVATE_KEY` (not quoted, or real line breaks instead of `\n`) is the most common cause. |
| Build is killed or freezes | Not enough memory. Check that swap is on (`swapon --show`), use a bigger instance, or deploy with `--ship-images`. |
| Firebase settings changed but the site still uses the old ones | `NEXT_PUBLIC_*` values are built into the web image, so rebuild with `./scripts/deploy.sh`. |
| Scripts fail with `$'\r': command not found` | Windows line endings. Run `sed -i 's/\r$//' scripts/*.sh deploy/Caddyfile`. |

---

## Command cheat sheet

Run these on the server, in the `selection-tracker` folder.

```bash
docker compose ps                          # status of every container
docker compose logs -f api                 # follow API logs (also: web, caddy, postgres)
docker compose restart api                 # restart one service
docker compose down                        # stop everything; data is kept in volumes
docker compose up -d                       # start everything again
docker compose exec postgres psql -U postgres scholarship    # database shell
./scripts/deploy.sh                        # rebuild and redeploy the current code
./scripts/deploy.sh --pull                 # git pull, then redeploy
./scripts/backup-db.sh                     # back up now
./scripts/restore-db.sh <file>.dump        # restore (destructive)
```

> **Never run `docker compose down -v`.** The `-v` flag deletes the volumes,
> which hold the database and all uploaded files.

---

## Settings in `.env`

The server's `.env` is created for you. These are the values you might change.
After changing one, run `./scripts/deploy.sh`.

| Variable | Default | Change it when |
|---|---|---|
| `SITE_ADDRESS` | `:80` | Set to your domain for HTTPS. Use `:80` behind an AWS load balancer. |
| `STORAGE_DRIVER` / `S3_BUCKET` | `local` | You want uploaded files in S3 instead of on the server's disk. |
| `BACKUP_S3_URI` | empty | You want backups copied to S3. |
| `BACKUP_RETENTION_DAYS` | `14` | You want to keep local backups for more or fewer days. |
| `RATE_LIMIT_PER_MINUTE` | `1200` | Requests per minute allowed from one IP address. |
| `TRUST_PROXY` | `1` | Set to `2` if an AWS load balancer sits in front of Caddy. |

Don't change `POSTGRES_PASSWORD`, `APP_DB_PASSWORD` or `REDIS_PASSWORD` after
the first deploy. The existing database and Redis keep the old passwords.

The full list is in [.env.example](.env.example).
