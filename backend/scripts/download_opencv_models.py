"""One-time download of the face models (YuNet detector, SFace recognizer) from the official OpenCV Zoo.

Licences (checked in the repository): YuNet = MIT, SFace = Apache 2.0.
Run:  python scripts/download_opencv_models.py
"""
import hashlib
import sys
import urllib.request
from pathlib import Path

BASE = "https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/"
FILES = {
    "face_detection_yunet_2023mar.onnx": (
        "face_detection_yunet/",
        "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4",
    ),
    "face_recognition_sface_2021dec.onnx": (
        "face_recognition_sface/",
        "0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79",
    ),
}
dest = Path(__file__).resolve().parent.parent / "models" / "opencv"
dest.mkdir(parents=True, exist_ok=True)
for name, (folder, sha) in FILES.items():
    target = dest / name
    if target.is_file() and hashlib.sha256(target.read_bytes()).hexdigest() == sha:
        print(f"ok (already present): {name}")
        continue
    print(f"downloading {name} ...")
    data = urllib.request.urlopen(BASE + folder + name, timeout=300).read()
    if hashlib.sha256(data).hexdigest() != sha:
        sys.exit(f"checksum mismatch for {name}; file not saved")
    target.write_bytes(data)
    print(f"saved {name} ({len(data) / 1e6:.1f} MB)")
