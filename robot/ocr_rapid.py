# Panier futé - second free OCR (RapidOCR, PaddleOCR models on ONNX), to check Tesseract.
# Usage: python3 robot/ocr_rapid.py <folder of .jpg>  ->  prints {"file.jpg": ["line", ...], ...}
import contextlib
import json
import os
import sys

REAL_OUT = sys.stdout
sys.stdout = sys.stderr  # model downloads print messages: only the JSON goes to the real output

from rapidocr_onnxruntime import RapidOCR

folder = sys.argv[1]
engine = RapidOCR()
out = {}
for name in sorted(os.listdir(folder)):
    if not name.lower().endswith((".jpg", ".jpeg", ".png")):
        continue
    try:
        result, _ = engine(os.path.join(folder, name))
        out[name] = [r[1] for r in (result or [])]
    except Exception:
        out[name] = []
print(json.dumps(out, ensure_ascii=False), file=REAL_OUT)
