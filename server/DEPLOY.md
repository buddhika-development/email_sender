# Put the server on AWS EC2

For an Ubuntu instance such as a t3.micro (2 vCPUs, 1 GB of RAM). Only the `server/` folder
goes to EC2. Docker runs three things there:

```
phone / web  --HTTPS-->  Caddy (80, 443)  -->  API (Flask, gunicorn)  -->  Redis
                                                       |
                                                       +-->  your PostgreSQL database
```

Redis, the API and the database have no open ports.

## 1. In the AWS console

1. **Security group** of the instance, inbound rules:

   | Type | Port | Source |
   |---|---|---|
   | SSH | 22 | My IP |
   | HTTP | 80 | Anywhere (0.0.0.0/0) |
   | HTTPS | 443 | Anywhere (0.0.0.0/0) |

   Do not open 5000, 6379 or 5432.

2. **Elastic IP**: EC2 → Elastic IPs → Allocate, then Associate with your instance. Without it
   the address changes when the instance is stopped. AWS charges for public IPv4 addresses
   outside the free tier.

## 2. Domain name

HTTPS needs a name; the phone app will not use a bare IP address.

- If you own a domain, add an **A record** such as `api.yourdomain.com` pointing to the Elastic IP.
- If you don't, a free name from [duckdns.org](https://www.duckdns.org) works for testing.

Check on your computer that it answers with the Elastic IP: `nslookup api.yourdomain.com`

## 3. Database

Use any PostgreSQL that has **pgvector** (Neon, Supabase, Amazon RDS). Copy its connection string.

- It must start with `postgresql://` (change `postgres://` if needed) and end with `?sslmode=require`.
- Supabase: use the **Session pooler** string. The direct one needs IPv6, which EC2 does not have by default.
- Pick a region close to the instance.

To run the database on the instance instead, see the comments in `.env.production.example`.
On 1 GB of RAM an outside database is the better choice.

## 4. Connect and prepare the instance

From your computer (PowerShell), with the key file you downloaded when you made the instance:

```powershell
ssh -i "C:\path\to\your-key.pem" ubuntu@YOUR-ELASTIC-IP
```

Everything below runs on the instance. Add 2 GB of swap, so building does not run out of memory:

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

Install Docker and git:

```bash
sudo apt-get update
sudo apt-get install -y docker.io docker-compose-v2 docker-buildx git
sudo usermod -aG docker ubuntu
exit
```

Connect again with `ssh`, so the new permission applies.

## 5. Get only the server folder

This is a monorepo, so a sparse checkout takes `server/` (plus the files at the top) and
leaves `client/` and `mobile/` out.

```bash
git clone --filter=blob:none --sparse https://github.com/buddhika-development/email_sender.git
cd email_sender
git sparse-checkout set server
cd server
```

If the repository is **private**, give the instance a read-only key first:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519 -N ""
cat ~/.ssh/id_ed25519.pub
```

Add that line in GitHub → the repository → Settings → Deploy keys (leave write access off),
then clone with `git@github.com:buddhika-development/email_sender.git` in the command above.

## 6. Settings

```bash
cp .env.production.example .env
chmod 600 .env
openssl rand -hex 32
openssl rand -base64 32 | tr '+/' '-_'
nano .env
```

The two `openssl` lines print your new `SECRET_KEY` and `TOKEN_ENCRYPTION_KEY`. In the editor,
fill in every empty value and replace `api.example.com` everywhere with your domain.
Save with Ctrl+O, Enter, then Ctrl+X.

## 7. Google Cloud

Open your OAuth client and add to **Authorized redirect URIs**:

```
https://api.yourdomain.com/api/auth/google/callback
```

Add each tester under **Test users** on the consent screen.

## 8. Start

```bash
docker compose up -d --build
docker compose exec api flask --app main db upgrade
docker compose ps
```

The first build takes a few minutes. Then open `https://api.yourdomain.com/api/health/` in
your browser. It should answer without a certificate warning.

If it does not:

```bash
docker compose logs --tail 50 api
docker compose logs --tail 50 caddy
```

A certificate error in the Caddy log usually means the domain does not point to the instance
yet, or port 80 or 443 is closed.

## 9. Build the APK for this server

On your computer, in `mobile/`:

```powershell
npx eas-cli@latest env:set --name EXPO_PUBLIC_API_URL --value https://api.yourdomain.com --environment preview --visibility plaintext
```

```powershell
npx eas-cli@latest build --platform android --profile preview
```

## Later: update the server

```bash
cd ~/email_sender
git pull
cd server
docker compose up -d --build
docker compose exec api flask --app main db upgrade
```

Useful checks: `free -h` (memory), `df -h` (disk), `docker stats --no-stream` (use per service).
