# Setup guide (Windows)

## Requirements

| Tool | Version used |
|---|---|
| Node.js / npm | 24.x / 11.x |
| Python | 3.12 (per-user install; 3.14 stays the system default) |
| PostgreSQL | 18 |

## 1. Database

Create a dedicated role and database (as the `postgres` superuser, in `psql`):

```sql
CREATE ROLE ourframes LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
\password ourframes
CREATE DATABASE ourframes OWNER ourframes ENCODING 'UTF8';
```

## 2. Backend

```powershell
cd backend
powershell -ExecutionPolicy Bypass -File scripts\setup.ps1   # creates .venv (Python 3.12) + installs deps
copy .env.example .env                                       # then edit DATABASE_URL (password)
.\.venv\Scripts\python -m alembic upgrade head               # create/upgrade database tables
.\.venv\Scripts\python -m pytest -q                          # tests (in-memory SQLite, no DB needed)
.\.venv\Scripts\python -m uvicorn app.main:app --port 8000   # run API
```

Environment variables (`backend/.env`, git-ignored):

| Variable | Meaning |
|---|---|
| `DATABASE_URL` | `postgresql+psycopg://ourframes:PASSWORD@localhost:5432/ourframes` |
| `SECRET_KEY` | Long random string (32+ chars) that signs session cookies. `python -c "import secrets;print(secrets.token_urlsafe(48))"` |
| `COOKIE_SECURE` | `true` when served over HTTPS (production); `false` for local http |
| `ENVIRONMENT` | `development` |

Health check: <http://127.0.0.1:8000/api/health>

### Face models (one-time)

```powershell
.\.venv\Scripts\python -m pip install --only-binary=:all: -r requirements-ai.txt   # see the note inside for insightface
.\.venv\Scripts\python scripts\download_opencv_models.py                              # ~39 MB, MIT / Apache-2.0 models
```

See [ai-model.md](ai-model.md). Match thresholds are explained in [testing-and-security.md](testing-and-security.md).

## 3. Frontend

```powershell
cd frontend
npm install
npm run dev        # http://localhost:3000   (/api/* is proxied to the backend)
```

`BACKEND_URL` (optional) overrides the proxy target; default `http://127.0.0.1:8000`.

Run **one** dev server only. Two `npm run dev` processes share the `.next` folder and corrupt each other
("missing required error components" / ENOENT errors). The backend only accepts sign-in/registration from
`http://localhost:3000` (CSRF protection), so use port 3000. If it breaks: stop all servers, delete `frontend/.next`, start one.

The Next.js proxy truncates request bodies at 10 MB by default, which would break photo uploads;
`next.config.mjs` raises it to 20 MB (`experimental.middlewareClientMaxBodySize`).

## Why some choices look unusual

Windows Application Control on the development machine blocks unsigned native files:

- **SQLAlchemy** — its compiled Cython modules are blocked, so `setup.ps1` installs the pure-Python wheel.
- **Next.js** — its native SWC compiler is blocked. `npm run dev/build` use `--webpack`, `next.config.mjs`
  is plain JavaScript, and `scripts/setup-wasm-swc.mjs` (run by `postinstall`) places the WebAssembly
  compiler where Next looks for it. Tailwind is v3 (v4's native engine is blocked).
- **pgvector** — `vector.dll` is blocked, so it is not used (see README).

On an unrestricted machine none of this is required.


## 4. Public link and QR (Cloudflare quick tunnel)

```powershell
winget install --id Cloudflare.cloudflared -e
cloudflared tunnel --url http://localhost:3000 --metrics 127.0.0.1:20241 --no-autoupdate
```

The backend reads the tunnel's `https://<random>.trycloudflare.com` address from the metrics port (`/api/public-url`), so
the share panel shows a public link and QR code. The address changes every time cloudflared restarts. Phone
verification uses the fixed code `123456` (`STATIC_OTP`) until an SMS provider is added.
