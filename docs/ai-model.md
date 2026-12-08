# Face model (Phase 4)

## Active engine: OpenCV YuNet + SFace

Default (`FACE_ENGINE=opencv`). Detection: **YuNet** (MIT licence). Recognition embeddings: **SFace** (Apache 2.0),
128 numbers per face, L2-normalised. Both licences were read in the official `opencv/opencv_zoo` repository and allow
commercial use. (Training-data terms of the weights were not audited.) Install once:

```powershell
cd backend
.\.venv\Scripts\python scripts\download_opencv_models.py   # ~39 MB into backend/models/opencv, SHA-256 verified
```

Verified on a real portrait: 1 face found, score 0.93, 128-dim unit vector, the same person re-framed scored cosine
0.93, blank/noise images gave 0 faces. Matching thresholds for *different* people still have to be calibrated on
real trip photos in Phase 6.

The InsightFace engine below is kept as an optional alternative (`FACE_ENGINE=insightface`); its models are
non-commercial-research only.

## Interface

All face work goes through `FaceEngine` (`backend/app/ai/face_engine.py`): `detect_and_embed(image_bytes)`
returns faces with a normalised bounding box (fractions of image size), a detection score and an
L2-normalised embedding; `model_version` identifies the model. Services never import InsightFace, so the
engine can be replaced by changing `app/ai/factory.py`.

## Licensing — read before using the model

- The InsightFace **code** is MIT licensed.
- The InsightFace **pretrained models** (including `buffalo_l`) are published for **non-commercial research
  purposes only**; commercial use requires a licence from the InsightFace team (recognition-oss-pack@insightface.ai).
- The README does not explicitly name "private portfolio/demo" use. Written clarification has **not** yet been
  obtained. Until the project owner decides otherwise, the engine **never downloads weights**: it only loads a
  model that was placed on disk by hand, and raises `ModelNotInstalled` otherwise.
- This project is a private, non-commercial proof of concept. Do not deploy it commercially with this model.

## Installing the model by hand (only after the licence question is settled)

1. Download `buffalo_l.zip` from the InsightFace model-zoo release page
   (<https://github.com/deepinsight/insightface/releases/tag/model-zoo>), about 280 MB.
2. Extract it so the `.onnx` files are in `backend/models/insightface/buffalo_l/`
   (the `models/` folder and `*.onnx` are git-ignored).
3. Set `FACE_MODEL_DIR` / `FACE_MODEL_NAME` in `backend/.env` only if you use other locations.
4. Upload a photo; its status moves from *Waiting* to *Ready* and the face count appears in the viewer.

## Behaviour

- Processing runs after the upload response (FastAPI BackgroundTasks). `process_photo(photo_id, session_factory, engine)`
  uses its own database session, so it can move to a Celery worker without changes.
- Photos with no faces finish as `done` with 0 faces. Errors mark only that photo `failed` with a short, safe reason;
  the rest of the batch continues. `POST /api/trips/{id}/photos/process` retries pending/failed photos.
- Embeddings are stored in `face_embeddings` (`REAL[]`), deleted with their photo or trip, and are never returned by
  the API or logged. The embedding size is whatever the model produces; it is measured, not assumed.
- Known limitation: a server restart while a photo is `processing` leaves it in that state; this is addressed with a
  real job queue later.
