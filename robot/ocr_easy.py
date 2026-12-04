# Panier futé - third free OCR (EasyOCR, French + English), to check Tesseract and RapidOCR.
# Usage: python3 robot/ocr_easy.py <folder of .jpg>  ->  prints {"file.jpg": ["line", ...], ...}
import contextlib
import json
import os
import sys

REAL_OUT = sys.stdout
sys.stdout = sys.stderr  # model downloads print messages: only the JSON goes to the real output

import easyocr

folder = sys.argv[1]
reader = easyocr.Reader(["fr", "en"], gpu=False, verbose=False)
out = {}
for name in sorted(os.listdir(folder)):
    if not name.lower().endswith((".jpg", ".jpeg", ".png")):
        continue
    try:
        out[name] = [t for _, t, _ in reader.readtext(os.path.join(folder, name))]
    except Exception:
        out[name] = []
print(json.dumps(out, ensure_ascii=False), file=REAL_OUT)
