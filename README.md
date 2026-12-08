# OurFrames

*Every face. Every memory. One place.*

AI-powered group trip photo sharing: one person uploads the trip photos, friends join with an
invitation link and a selfie, and face recognition builds each person a personal gallery.

**Status:** all nine phases are complete. Accounts and trips, photo upload (PostgreSQL storage), face detection
(OpenCV YuNet + SFace), invitations with consent, webcam selfie registration, automatic matching with member
review, personal galleries with favourites, and streamed ZIP downloads.
See [docs/api-documentation.md](docs/api-documentation.md) and [docs/testing-and-security.md](docs/testing-and-security.md).

## Stack

Next.js (App Router) + TypeScript + Tailwind CSS 3 · FastAPI + SQLAlchemy + Alembic · PostgreSQL 18

Face recognition sits behind a replaceable `FaceEngine` interface. The default engine is OpenCV YuNet (MIT) +
SFace (Apache 2.0). An optional InsightFace engine exists, but its pretrained models are licensed for
non-commercial research only. Match thresholds still need calibrating on real photos (see
docs/testing-and-security.md).

## Layout

```
backend/   FastAPI app (app/), Alembic migrations (migrations/), tests, scripts
frontend/  Next.js app (src/)
docs/      setup guide, architecture, API docs (grow per phase)
```

## Quick start

See [docs/setup-guide.md](docs/setup-guide.md).

## Known limitations

- **pgvector is not used.** Windows Application Control on the development machine blocks the
  compiled `vector.dll`. Embeddings will be stored as plain `REAL[]` and matched with exact cosine
  similarity in NumPy, scoped to one trip. pgvector can be added later behind a repository method.
- Next.js runs with the webpack + WebAssembly compiler for the same reason (see setup guide).
