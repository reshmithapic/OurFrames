r"""Measure how well the face model separates people, to choose MATCH_UNCERTAIN_THRESHOLD / MATCH_CONFIRM_THRESHOLD.

Put photos in one sub-folder per person (at least 2 people, at least 3 photos each, one clearly visible face per photo):

    people/
      alice/ 1.jpg 2.jpg 3.jpg ...
      bob/   1.jpg 2.jpg 3.jpg ...

Run:   .\.venv\Scripts\python scripts\calibrate_matching.py path\to\people
Nothing is stored or uploaded; images are only read. Use photos you have the right to use.
"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.ai.calibration import analyse, rates  # noqa: E402
from app.ai.factory import get_face_engine  # noqa: E402
from app.core.config import get_settings  # noqa: E402

EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


def main(folder: Path) -> int:
    engine = get_face_engine()
    by_person: dict[str, list[list[float]]] = {}
    for person in sorted(p for p in folder.iterdir() if p.is_dir()):
        for img in sorted(f for f in person.iterdir() if f.suffix.lower() in EXTENSIONS):
            faces = engine.detect_and_embed(img.read_bytes())
            if len(faces) != 1:
                print(f"  skipped {person.name}/{img.name}: {len(faces)} faces found")
                continue
            by_person.setdefault(person.name, []).append(faces[0].embedding)
    by_person = {k: v for k, v in by_person.items() if len(v) >= 2}
    print(f"\n{len(by_person)} people usable: " + ", ".join(f"{k} ({len(v)})" for k, v in by_person.items()))
    if len(by_person) < 2:
        print("Need at least 2 people with 2+ usable photos each.")
        return 1
    report = analyse(by_person)
    g, i = np.array(report.genuine), np.array(report.impostor)
    print(f"\nsame person  : {len(g):4d} pairs  min {g.min():.3f}  mean {g.mean():.3f}  max {g.max():.3f}")
    print(f"different    : {len(i):4d} pairs  min {i.min():.3f}  mean {i.mean():.3f}  max {i.max():.3f}")
    print("\nthreshold   false accepts   false rejects")
    for t in (0.30, 0.363, 0.40, 0.45, 0.50, 0.55, 0.60):
        far, frr = rates(report.genuine, report.impostor, t)
        print(f"  {t:5.3f}      {far:8.2%}       {frr:8.2%}")
    s = get_settings()
    print(f"\ncurrent settings: uncertain >= {s.match_uncertain_threshold}, confirmed >= {s.match_confirm_threshold}")
    print(f"suggested       : uncertain >= {report.suggested_uncertain}  (<=1% impostors), confirmed >= {report.suggested_confirm}  (<=0.1% impostors)")
    if len(i) < 1000:
        print("Note: few impostor pairs, so the 0.1% estimate is coarse. More people give a better estimate.")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2 or not Path(sys.argv[1]).is_dir():
        sys.exit(__doc__)
    sys.exit(main(Path(sys.argv[1])))
