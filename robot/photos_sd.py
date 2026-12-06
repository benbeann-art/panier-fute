# Free recipe photos made on the GitHub runner (SDXL-Turbo, CPU): for the recipes still without a photo.
# usage: python robot/photos_sd.py <count> <out dir>
import json, os, sys, time
import torch
from diffusers import AutoPipelineForText2Image

n, out = int(sys.argv[1]), sys.argv[2]
os.makedirs(out, exist_ok=True)
done = set(json.load(open("photos/index.json")))
todo = [l.rstrip("\n").split("|") for l in open("revue/photos-a-faire.txt", encoding="utf-8") if l.strip()]
todo = [t for t in todo if t[0] not in done][:n]
pipe = AutoPipelineForText2Image.from_pretrained("stabilityai/sdxl-turbo", torch_dtype=torch.float32)
pipe.set_progress_bar_config(disable=True)
torch.set_num_threads(os.cpu_count() or 4)
t0 = time.time()
for i, t in enumerate(todo):
    pid, name, ings = t[0], t[2], t[3] if len(t) > 3 else ""
    prompt = (f"professional food photography of {name} (Quebec home cooking), made with {ings}, served in a ceramic bowl or plate "
              "on a rustic wooden kitchen table, natural window light, appetizing, realistic, high detail, no text")
    img = pipe(prompt=prompt, num_inference_steps=4, guidance_scale=0.0, width=768, height=432,
               generator=torch.Generator().manual_seed(1000 + i)).images[0]
    img.save(os.path.join(out, pid + ".jpg"), quality=86)
    print(f"{i + 1}/{len(todo)} {pid} {time.time() - t0:.0f}s", flush=True)
