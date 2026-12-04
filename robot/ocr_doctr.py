# Panier futé - fourth free OCR (docTR, Mindee), to check Tesseract, RapidOCR and EasyOCR.
# Usage: python3 robot/ocr_doctr.py <folder of .jpg>  ->  prints {"file.jpg": ["line", ...], ...}
import contextlib
import json
import os
import sys

REAL_OUT = sys.stdout
sys.stdout = sys.stderr  # model downloads print messages: only the JSON goes to the real output

from doctr.io import DocumentFile
from doctr.models import ocr_predictor

folder = sys.argv[1]
model = ocr_predictor(pretrained=True)
out = {}
for name in sorted(os.listdir(folder)):
    if not name.lower().endswith((".jpg", ".jpeg", ".png")):
        continue
    try:
        doc = model(DocumentFile.from_images([os.path.join(folder, name)]))
        out[name] = [" ".join(w.value for w in line.words) for page in doc.pages for block in page.blocks for line in block.lines]
    except Exception:
        out[name] = []
print(json.dumps(out, ensure_ascii=False), file=REAL_OUT)
