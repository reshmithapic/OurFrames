# API documentation

Base path: `/api`. Interactive docs (Swagger UI): `http://127.0.0.1:8000/docs`.
Auth: organizers (who create events and upload photos) register / sign in with email + password. Everyone else (people who join through an invite link) is a guest: no account, remembered by an httpOnly cookie (`ourframes_session`) created on the browser's first request. `POST /trips` needs an account (401 for guests).
Errors are JSON `{"detail": "..."}`; validation errors (422) return a list under `detail`.
Authorization failures on trip/photo resources return **404** for non-members (existence is not leaked)
and **403** when a member lacks the organizer role.

## Auth

| Method | Path | Purpose | Notes |
|---|---|---|---|
| POST | `/auth/register` | Create an organizer account, sign in | Body `{name, email, password(8–128)}` → 201 `User`; 409 duplicate email. A guest browser is upgraded in place (keeps its trips). 10/min |
| POST | `/auth/login` | Sign in | Body `{email, password}` → 200; 401 same message for unknown email and wrong password. 10/min |
| POST | `/auth/logout` | Clear the session | 204 |
| GET | `/auth/me` | Current user (a guest is created on first call) | 200 `User` with `is_guest` |
| PUT | `/auth/me` | Set name / email / phone | Body `{name?, email?, phone?}` → 200 `User`. Changing the phone clears its verification |
| POST | `/auth/otp/send` | Send the phone code | 202. No SMS provider yet: the code is fixed (`STATIC_OTP`, default `123456`) |
| POST | `/auth/otp/verify` | Verify the phone | Body `{code}` → 200 `User` (`phone_verified: true`); 422 wrong code |
| GET | `/public-url` | Public Cloudflare tunnel address | `{url}` or `{url: null}` when no tunnel runs |
| GET | `/trips/{id}/folders` | Folders of an event (flat list with `parent_id`) | Any member |
| POST | `/trips/{id}/folders` | Create a folder / sub-folder | Organizer. Body `{name, parent_id?}` |
| PUT / DELETE | `/folders/{id}` | Rename / delete (with sub-folders and photos) | Organizer |
| PUT / GET | `/trips/{id}/banner`, `/folders/{id}/banner` | Banner image | PUT organizer (multipart `file`), GET any member |
| POST | `/trips/{id}/photos` | Upload | Optional form field `folder_id`. `GET .../photos?folder_id=<id>\|root` filters |
Joining through an invite link (`POST /invitations/{token}/accept`) needs a verified phone (403 otherwise).

## Trips (auth required)

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/dashboard` | any user | Totals (trips, active trips, photos, participants) + 5 recent trips |
| POST | `/trips` | any user | Create trip; creator becomes organizer *and* member. Body `{title(1–120), description?, start_date?, end_date?}` |
| GET | `/trips` | any user | Trips the user belongs to |
| GET | `/trips/{id}` | members | Detail; `members` list only for the organizer |
| PUT | `/trips/{id}` | organizer | Partial update (date range validated) |
| DELETE | `/trips/{id}` | organizer | Deletes trip, memberships, photos and image data |

## Photos (auth required)

| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/trips/{id}/photos` | organizer | `multipart/form-data`, field `files` (≤ 20 files/request). Returns one result per file: `uploaded`, `duplicate` or `rejected` (with a reason). One bad file never fails the others. 120/min |
| POST | `/trips/{id}/photos/process` | organizer | Retry face detection for pending/failed photos → 202 `{queued}` |
| GET | `/trips/{id}/photos?limit=48&offset=0` | organizer | Paginated metadata (`limit` ≤ 100), newest first, plus `status_counts`. Never contains image bytes |
| GET | `/photos/{id}/thumbnail` | see below | 400px JPEG |
| GET | `/photos/{id}/image` | see below | Original bytes, original quality |
| DELETE | `/photos/{id}` | organizer | Deletes the photo and its image data |

Image endpoints send `Cache-Control: private`, an `ETag` (304 supported) and `X-Content-Type-Options: nosniff`.
Who can view a photo is decided in one function, `can_view_photo` (`app/api/deps.py`): organizers see the whole
album; other members will see only photos they appear in once matching exists (Phase 6).

### Upload validation

- Real type is detected from the file bytes (JPEG/PNG/WEBP); the client's file name and content type are ignored.
- Fully decoded by Pillow, so truncated or corrupt files are rejected.
- Max size `MAX_UPLOAD_MB` (15), max pixels `MAX_IMAGE_PIXELS` (100 MP, decompression-bomb guard), max `MAX_PHOTOS_PER_TRIP` (500).
- Duplicates (identical bytes, SHA-256) are detected per trip.
- File names are reduced to a safe base name.

### Face processing

Uploaded photos start as `pending`, then `processing`, then `done` (with `faces_detected`, possibly 0) or `failed`
(with a safe `processing_error`). Embeddings are never exposed. See [ai-model.md](ai-model.md).

## Invitations (Phase 5)

| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/trips/{id}/invitations` | organizer | Creates a link, 7-day expiry. Returns the token **once** (only its SHA-256 is stored) |
| GET | `/trips/{id}/invitations` | organizer | Links with status `active` / `expired` / `revoked` (never the token) |
| DELETE | `/trips/{id}/invitations/{inv}` | organizer | Revoke |
| GET | `/invitations/{token}` | public | Trip title + organizer name only. Unknown, expired and revoked tokens all return the same 404 |
| POST | `/invitations/{token}/accept` | signed in | Join as member; joining twice is harmless |

## Face consent and selfies (Phase 5, every member incl. the organizer)

| Method | Path | Purpose |
|---|---|---|
| GET | `/trips/{id}/me/face` | Consent state, selfie count, and the current consent notice (version, purpose, points) |
| POST | `/trips/{id}/me/consent` | Body `{version}` must equal the current notice version |
| DELETE | `/trips/{id}/me/consent` | Withdraw: deletes the member's face templates immediately |
| POST | `/trips/{id}/me/selfies` | `multipart` field `file`. Needs consent. Exactly one face, at least 80 px wide; max 6 templates (a face scan stores up to 3). Stores the embedding only, never the image |
| DELETE | `/trips/{id}/me/selfies` | Delete all of my templates (consent stays) |

Face templates are never returned by any endpoint. The organizer's member list only shows `has_selfie`.

## Matching and my photos (Phase 6)

Matching is exact cosine similarity of face templates, always inside one trip. It runs automatically after a photo
is processed (against consenting members with selfies) and after a selfie is registered (against the trip's
processed photos), so late joiners and later uploads are both covered. Per (photo, member) the best score over all
faces and selfies is kept: `>= 0.50` confirmed, `0.363 – 0.50` uncertain (the member answers "is this you?"),
below that nothing is stored. The 0.363 is OpenCV's documented SFace same-person threshold; 0.50 is a provisional
value to calibrate on real photos. Scores are never returned.

| Method | Path | Purpose |
|---|---|---|
| GET | `/trips/{id}/me/photos?status=confirmed\|uncertain` | My matched photos (members and the organizer: their own matches, not the album) with counts |
| PUT | `/trips/{id}/me/photos/{photo}/decision` | Body `{decision: "confirm"\|"reject"}` on one of my matches → 204; 404 if it isn't mine |

Who can open a photo (`can_view_photo`): the organizer always; a member only if the photo is matched to them as
confirmed or uncertain. Everything else is a 404. A member's decision is final: re-matching never overwrites a
rejected or member-decided match. Withdrawing consent or deleting selfies deletes all of that member's matches;
deleting a photo or trip deletes its matches.

## Favourites (Phase 7)

| Method | Path | Purpose |
|---|---|---|
| PUT | `/photos/{id}/favourite` | Add to my favourites → 204 (idempotent). 404 unless I may see the photo |
| DELETE | `/photos/{id}/favourite` | Remove → 204 (idempotent) |
| GET | `/trips/{id}/me/photos?favourites=true` | Only my favourite matched photos; `counts.favourites` is the total |
| GET | `/trips/{id}/photos?favourites=true` | Organizer: only the organizer's own favourites of the album |

`is_favourite` on every photo is the *current member's* flag; favourites are private to each member. A member's
favourite disappears when they can no longer see the photo (they reject the match, withdraw consent, delete their
selfies, or the photo stops matching). The organizer's favourites stay, because album access does not depend on
biometric consent. Favourites are deleted with the photo, member or trip.

## ZIP downloads (Phase 8)

| Method | Path | Who | Contents |
|---|---|---|---|
| GET | `/trips/{id}/me/photos/download?scope=all\|favourites` | any member (organizer too) | My **confirmed** matches (never uncertain or rejected ones), or only my favourites among them |
| GET | `/trips/{id}/photos/download?scope=all\|favourites` | organizer | The whole album, or the organizer's own favourites |

- Original bytes, untouched; entries are stored uncompressed because photos are already compressed.
- Streamed: one original in memory at a time, nothing written to disk; no `Content-Length`, so the browser shows an
  indeterminate download. A photo deleted mid-download is skipped.
- Duplicate names become `a.jpg`, `a (2).jpg` (case-insensitive); names are the sanitised upload names. The archive
  name is ASCII only (`Goa-my-photos.zip`), so a trip title cannot inject header content.
- Empty selection: 404 `There are no photos to download`. Non-members 404, members on the album URL 403, anonymous 401.
- Limit 10 downloads/minute per client. Each download is audited (count and scope only).
- Not built: choosing individual photos for a ZIP, and a size cap (an album is limited to 500 photos x 15 MB).

## Planned (later phases)

Testing and optimization (Phase 9).
