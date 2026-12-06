# Free recipe photos made on the GitHub runner (SDXL-Turbo, CPU): for the recipes still without a photo.
# usage: python robot/photos_sd.py <count> <out dir>
import json, os, sys, time
import torch
from diffusers import AutoPipelineForText2Image

n, out = int(sys.argv[1]), sys.argv[2]
shard, shards = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (0, 1)
# the image model reads English: the French words of the dish names, translated
FR = [("cubes de bœuf à ragoût", "beef stew"), ("nouilles aux oeufs", "egg noodles"), ("nouilles aux œufs", "egg noodles"), ("grands-pères", "fluffy Quebec dumplings on top"), ("sur purée", "over mashed potatoes"),
      ("purée", "mashed potatoes"), ("ragoût", "stew"), ("à la mijoteuse", "slow cooker"), ("à l'autocuiseur", "pressure cooker"), ("légumes-racines", "root vegetables"),
      ("pommes de terre", "potatoes"), ("patates douces", "sweet potatoes"), ("panais", "parsnips"), ("carottes", "carrots"), ("pois verts", "green peas"), ("orge", "barley"),
      ("bœuf", "beef"), ("boeuf", "beef"), ("porc", "pork"), ("poulet", "chicken"), ("dinde", "turkey"), ("saumon", "salmon"), ("crevettes", "shrimp"), ("poisson", "fish"),
      ("haricots", "beans"), ("champignons", "mushrooms"), ("sauce brune", "brown gravy"), ("vin rouge", "red wine"), ("bière", "beer"), ("érable", "maple"), ("moutarde", "mustard"),
      ("crémeux", "creamy"), ("épicé", "spicy"), ("fumé", "smoked"), ("poivrons", "bell peppers"), ("farine grillée", "toasted flour"), ("à l'ancienne", "old-fashioned"),
      ("à l'italienne", "Italian-style"), ("à la provençale", "Provençal"), ("à l'irlandaise", "Irish"), ("gratin", "gratin"), ("pâtes", "pasta"), ("riz", "rice"), ("soupe", "soup"),
      ("sauté", "stir-fry"), ("tacos", "tacos"), ("pâté chinois", "shepherd's pie"), ("tourtière", "meat pie"), ("lasagne", "lasagna"), ("brocoli", "broccoli"), ("chou", "cabbage"),
      ("oignons", "onions"), ("ail", "garlic"), ("farine tout usage", "flour"), ("cubes de", ""), ("à ragoût", ""), ("hauts de cuisse de poulet désossés", "boneless chicken thighs"), ("épaule de", "")]
def en(t):
    t = t.lower()
    for a, b in FR: t = t.replace(a, b)
    return t
os.makedirs(out, exist_ok=True)
done = set(json.load(open("photos/index.json")))
todo = [l.rstrip("\n").split("|") for l in open("revue/photos-a-faire.txt", encoding="utf-8") if l.strip()]
todo = [t for t in todo if t[0] not in done][:n][shard::shards]
pipe = AutoPipelineForText2Image.from_pretrained("stabilityai/sdxl-turbo", torch_dtype=torch.float32)
pipe.set_progress_bar_config(disable=True)
torch.set_num_threads(os.cpu_count() or 4)
t0 = time.time()
for i, t in enumerate(todo):
    pid, name, ings = t[0], t[2], t[3] if len(t) > 3 else ""
    prompt = (f"professional food photography of {en(name)} (Quebec home cooking), made with {en(ings)}, served in a ceramic bowl or plate "
              "on a rustic wooden kitchen table, natural window light, appetizing, realistic, high detail, no text")
    img = pipe(prompt=prompt, num_inference_steps=4, guidance_scale=0.0, width=768, height=432,
               generator=torch.Generator().manual_seed(1000 + i)).images[0]
    img.save(os.path.join(out, pid + ".jpg"), quality=86)
    print(f"{i + 1}/{len(todo)} {pid} {time.time() - t0:.0f}s", flush=True)
