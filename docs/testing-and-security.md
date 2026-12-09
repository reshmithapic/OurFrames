# Testing, performance and security review (Phase 9)

## How to run everything

```powershell
cd backend
.\.venv\Scripts\python -m pytest -q          # ~120 tests, in-memory SQLite, fake face engine (real-model tests auto-skip without models)
.\.venv\Scripts\python -m alembic upgrade head ; .\.venv\Scripts\python -m alembic check   # schema on PostgreSQL has no drift
cd ..\frontend
npx tsc --noEmit ; npx eslint src
```

What the tests cover: auth and sessions, trip/photo authorization (404 for outsiders, 403 for non-organizers), upload
validation, face processing and failure isolation, invitations, consent, selfie rules, matching (late joiners, new
uploads, cross-trip isolation, member decisions that stick), favourites, ZIP contents, and cross-cutting security
checks (`tests/test_security.py`: every route requires a session unless on an explicit public list).
`tests/test_opencv_engine.py` runs the real YuNet + SFace models on a real portrait. Behaviour that SQLite cannot
prove (array columns, cascades on PostgreSQL) was verified on PostgreSQL with live end-to-end scripts per phase.

Not covered: there are no automated frontend tests (a test runner would be a new dependency), and the webcam
permission flow has to be checked by hand in a browser.

## Performance (measured on PostgreSQL, synthetic trip: 500 photos x 4 faces, 10 members, 5 selfies each)

| Operation | Result |
|---|---|
| Match a member against 500 photos | 184 ms, 7 queries (was 382 ms, 506 queries: one lookup per photo; fixed by loading existing matches in bulk) |
| Match one new photo against 10 members | 27 ms |
| List a page of 48 photos | 14 ms, 5 queries |
| Stream a 100 MB ZIP of 500 photos | 2.1 s, Python memory peak under 1 MB (one photo at a time) |

Matching is exact cosine similarity over a few thousand 128-number vectors: fast enough that an approximate index
(HNSW/pgvector) is unnecessary at this scale. Indexes exist on every foreign key used for lookups
(`photo_id`, `member_id`, `trip_id`, plus `(member_id, status)` on matches).

Photo bytes live in PostgreSQL (BYTEA) behind the `StorageBackend` interface; moving to object storage means writing
one class. Face processing uses FastAPI BackgroundTasks; photos left *pending* or interrupted by a restart are
re-queued and processed in a background thread at startup (failed photos are only retried by the organizer's Retry button). Heavier loads should move processing to a worker queue (the job functions
already take ids and a session factory).

## Choosing match thresholds

`MATCH_UNCERTAIN_THRESHOLD` (0.363, OpenCV's published SFace value) and `MATCH_CONFIRM_THRESHOLD` (0.50, provisional)
have **not** been validated on different real people. Put photos in one folder per person and run:

```powershell
cd backend
.\.venv\Scripts\python scripts\calibrate_matching.py path\to\people
```

It prints same-person vs different-person similarity, false accept/reject rates per threshold, and suggested values
(at most 1% impostors for "uncertain", 0.1% for "confirmed"). Set the results in `backend/.env`.

## Security review

Checked, with how:

| Area | Result |
|---|---|
| Authentication | Organizers: Argon2id hashes; no account enumeration (same message, equal work); rate limits on login/register; signed session cookie (httpOnly, SameSite=Lax); forged/unsigned tokens just become a new guest, never another user (tested). Guests (invite-link joiners, phone-verified) have no password and cannot sign in. Access depends on trip membership |
| Authorization | Every route needs a session unless on an explicit public list (tested for all routes); trip data returns 404 to outsiders; one function decides photo visibility (`can_view_photo`) |
| CSRF | Origin allow-list on all writes plus SameSite=Lax (tested) |
| Biometric data | Embeddings and scores are never in any API response (tested) and never logged; selfie images are not stored; consent is versioned and recorded; withdrawing deletes templates, matches and favourites; organizer sees only "has selfie" |
| Tenant isolation | Matching only compares inside one trip (tested; DB check that every match joins a same-trip photo and member) |
| Invitations | 256-bit random tokens, only the hash stored, expiry and revocation, identical 404 for unknown/expired/revoked, rate limited |
| Uploads | Type from file bytes, full decode, size and pixel limits, count limits, sanitised names, duplicate detection |
| Downloads | Original bytes only; ASCII archive names (no header injection); rate limited; audited |
| Headers | `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` (invite tokens are in URLs), API `no-store`, `Permissions-Policy` limiting the camera to this site |
| Injection | ORM everywhere; the only raw SQL is a constant `SELECT version()` |
| Secrets | `.env` is git-ignored; `SECRET_KEY` must be 32+ characters; audit log holds no secrets |

Known limitations (decisions for a real deployment):

- Sessions are stateless JWTs: logout clears the cookie but a stolen token stays valid until it expires (7 days).
  Server-side revocation would need a session table.
- No Content-Security-Policy (Next's dev mode needs inline scripts); add one for production.
- Set `COOKIE_SECURE=true` and serve over HTTPS in production; the webcam also requires HTTPS or localhost.
- Rate limiting is in-process memory (resets on restart, not shared across workers); use Redis when scaling out.
- Pretrained models: YuNet is MIT and SFace is Apache 2.0 (licence files read in the opencv_zoo repository); the
  licences of their training datasets were not audited. The optional InsightFace engine is non-commercial only.
- Face recognition accuracy varies by lighting, age, pose and demographic group; this has not been measured here.
  Matches are therefore suggestions that members can correct.
- No malware scanning of uploaded images beyond full decoding.
