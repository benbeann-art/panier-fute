# Panier futé - fifth free reader for the small print the four OCR programs missed: Florence-2 (Microsoft, MIT licence),
# a small vision model that runs on the GitHub computer without a key. Pictures are enlarged first.
# Usage: python3 robot/ocr_florence.py <folder of .jpg>  ->  prints {"file.jpg": ["text"], ...}
import json
import os
import sys
from unittest.mock import patch

REAL_OUT = sys.stdout
sys.stdout = sys.stderr  # model downloads print messages: only the JSON goes to the real output

import torch
from PIL import Image
from transformers import AutoModelForCausalLM, AutoProcessor
from transformers.dynamic_module_utils import get_imports

MODEL = "microsoft/Florence-2-base"


def no_flash_attn(filename):
    # the model's code asks for flash_attn, which only exists on graphics cards: not needed on the processor
    imports = get_imports(filename)
    return [i for i in imports if i != "flash_attn"]


with patch("transformers.dynamic_module_utils.get_imports", no_flash_attn):
    model = AutoModelForCausalLM.from_pretrained(MODEL, trust_remote_code=True, torch_dtype=torch.float32, attn_implementation="eager").eval()
    processor = AutoProcessor.from_pretrained(MODEL, trust_remote_code=True)

folder = sys.argv[1]
out = {}
for name in sorted(os.listdir(folder)):
    if not name.lower().endswith((".jpg", ".jpeg", ".png")):
        continue
    try:
        img = Image.open(os.path.join(folder, name)).convert("RGB")
        img = img.resize((img.width * 2, img.height * 2), Image.LANCZOS)
        texts = []
        for task in ("<OCR>",):
            inputs = processor(text=task, images=img, return_tensors="pt")
            with torch.no_grad():
                ids = model.generate(input_ids=inputs["input_ids"], pixel_values=inputs["pixel_values"], max_new_tokens=256, num_beams=3, do_sample=False)
            texts.append(processor.batch_decode(ids, skip_special_tokens=True)[0])
        out[name] = texts
    except Exception as e:
        print(name, e)
        out[name] = []
print(json.dumps(out, ensure_ascii=False), file=REAL_OUT)
