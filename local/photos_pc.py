# Recipe photos made on my own computer (SDXL-Turbo, on the NVIDIA card when there is one), for the recipes still without a photo.
# Each photo goes straight into the app (photos/<id>.jpg + photos/index.json): it shows on the phone right away.
# usage: python robot/photos_pc.py [how many, default all]
#        python robot/photos_pc.py --refaire "sous-marin|burger"   (makes again the photos of the recipes whose name matches)
#        python robot/photos_pc.py --ids "^m1"   (only the recipes without a photo whose id matches)
import json, os, re, sys, time
import torch
from diffusers import StableDiffusionXLPipeline

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PHOTOS = os.path.join(ROOT, "photos")
args = sys.argv[1:]
redo = args[args.index("--refaire") + 1] if "--refaire" in args else ""
tries = int(args[args.index("--essais") + 1]) if "--essais" in args else 0 # several versions of one photo, to pick the best (photos-ia/essais)
ids_re = args[args.index("--ids") + 1] if "--ids" in args else "" # only the recipes whose id matches (new recipes)
nums = [a for a in args if a.isdigit() and (not tries or a != str(tries))]
n = int(nums[0]) if nums else 100000
# the image model reads English: the French words of the dish names, translated
FR = [("pains à sous-marin", "sub rolls"), ("pain à sous-marin", "sub roll"), ("fromage en grains", "cheese curds"), ("poitrines de poulet désossées", "chicken breasts"), (" et ", " and "), (" au ", " with "), (" aux ", " with "), (" à la ", " with "), ("de grand-maman", "grandma-style"), ("maison", "homemade"), ("classique", "classic"),
      ("sous-marins au bœuf", "beef submarine sandwiches"), ("pain sous-marin", "long toasted sub roll"), ("sur pain sous-marin", "on a long toasted sub roll"),
      ("sous-marin", "submarine sandwich on a long toasted sub roll"), ("sous-marins", "submarine sandwiches on long toasted sub rolls"),
      ("guédille", "guedille: a soft split-top roll overflowing with creamy salad and shredded lettuce, no sausage, no meat stick"), ("hot chicken", "Quebec hot chicken: a white bread sandwich lying flat on a plate, brown gravy poured over the top slice of bread so the top of the bread is completely covered and glossy with gravy, gravy running down onto the plate, green peas on top of the gravy, chicken barely visible at the edges, french fries on the side, white plate, overhead three-quarter view, no cheese, no bun"),
      ("croque-monsieur", "croque monsieur, grilled ham and cheese sandwich with melted cheese on top"), ("croque-madame", "croque madame sandwich with a fried egg on top"),
      ("pan bagnat", "pan bagnat round tuna sandwich"), ("panini", "pressed panini sandwich with grill marks"), ("club sandwich", "club sandwich cut in triangles with toothpicks"),
      ("sloppy joes", "sloppy joe sandwiches"), ("philly cheesesteak", "Philly cheesesteak sandwich"), ("philly", "Philly cheesesteak-style sandwich"),
      ("poutine", "poutine: french fries with cheese curds and brown gravy"), ("pizza-ghetti", "pizza slice with a side of spaghetti"), ("calzones", "calzones"),
      ("burritos roulés", "rolled burritos"), ("chimichangas", "crispy baked chimichangas"), ("tostadas", "tostadas"), ("enchiladas", "baked enchiladas"),
      ("quesadillas", "quesadillas cut in wedges"), ("wraps", "wraps cut in half"), ("wrap", "wrap cut in half"), ("crêpes-repas", "savory crepes"), ("crêpes américaines", "pancakes"),
      ("crêpes", "crepes"), ("burgers", "burgers"), ("frites au four", "oven-baked fries"), ("banh mi", "banh mi sandwich"), ("sandwich", "sandwich"),
      ("pâté au poulet", "chicken pot pie"), ("pâté au saumon", "salmon pie"), ("pâté au thon", "tuna pie"), ("pâté", "savory pie"), ("tarte", "pie"), ("biscuits", "cookies"),
      ("bifteck", "thinly sliced steak"), ("steak", "thinly sliced steak"), ("fromage à la crème", "cream cheese"), ("fromage", "cheese"), ("jambon", "ham"), ("saucisses", "sausages"),
      ("saucisse", "sausage"), ("ananas", "pineapple"), ("épinards", "spinach"), ("lentilles", "lentils"), ("oignons caramélisés", "caramelized onions"), ("effiloché", "pulled"),
      ("haché", "ground"), ("hachée", "ground"), ("pain", "bread"), ("œufs", "eggs"), ("oeufs", "eggs"), ("œuf", "egg"),
      ("cubes de bœuf à ragoût", "beef stew"), ("nouilles aux oeufs", "egg noodles"), ("nouilles aux œufs", "egg noodles"), ("grands-pères", "fluffy Quebec dumplings on top"), ("sur purée", "over mashed potatoes"),
      ("purée", "mashed potatoes"), ("ragoût", "stew"), ("à la mijoteuse", "slow cooker"), ("à l'autocuiseur", "pressure cooker"), ("légumes-racines", "root vegetables"),
      ("pommes de terre", "potatoes"), ("patates douces", "sweet potatoes"), ("panais", "parsnips"), ("carottes", "carrots"), ("pois verts", "green peas"), ("orge", "barley"),
      ("bœuf", "beef"), ("boeuf", "beef"), ("porc", "pork"), ("poulet", "chicken"), ("dinde", "turkey"), ("saumon", "salmon"), ("crevettes", "shrimp"), ("poisson", "fish"),
      ("haricots", "beans"), ("champignons", "mushrooms"), ("sauce brune", "brown gravy"), ("vin rouge", "red wine"), ("bière", "beer"), ("érable", "maple"), ("moutarde", "mustard"),
      ("crémeux", "creamy"), ("épicé", "spicy"), ("fumé", "smoked"), ("poivrons", "bell peppers"), ("farine grillée", "toasted flour"), ("à l'ancienne", "old-fashioned"),
      ("à l'italienne", "Italian-style"), ("à la provençale", "Provençal"), ("à l'irlandaise", "Irish"), ("gratin", "gratin"), ("pâtes", "pasta"), ("riz", "rice"), ("soupe", "soup"),
      ("sauté", "stir-fry"), ("tacos", "tacos"), ("pâté chinois", "shepherd's pie"), ("tourtière", "meat pie"), ("lasagne", "lasagna"), ("brocoli", "broccoli"), ("chou", "cabbage"),
      ("oignons", "onions"), ("ail", "garlic"), ("farine tout usage", "flour"), ("cubes de", ""), ("à ragoût", ""), ("hauts de cuisse de poulet désossés", "boneless chicken thighs"), ("épaule de", "")]
# longest first, so "pâté chinois" wins over "pâté" and "sous-marins au bœuf" over "sous-marin"
FR.sort(key=lambda p: -len(p[0]))
# food eaten by hand is shown on a board, not in a bowl
HAND = "sous-marin|sandwich|guédille|croque|panini|burger|wrap|burrito|quesadilla|tacos|chimichanga|tostada|calzone|pizza|sloppy|philly|pan bagnat|banh mi|pita"
def en(t):
    t = t.lower()
    out, i = "", 0
    while i < len(t): # one pass, so an English word is never translated again
        for a, b in FR:
            if a and t.startswith(a, i): out += b; i += len(a); break
        else: out += t[i]; i += 1
    return out

idx_path = os.path.join(PHOTOS, "index.json")
def load_idx():
    try:
        with open(idx_path, encoding="utf-8") as f: return json.load(f)
    except Exception: return []
done = set(load_idx())
todo = [l.rstrip("\n").split("|") for l in open(os.path.join(ROOT, "revue", "photos-a-faire.txt"), encoding="utf-8") if l.strip()]
keep_path = os.path.join(ROOT, "photos-ia", "garder.txt") # photos picked by hand: never made again
keep = set(open(keep_path, encoding="utf-8").read().split()) if os.path.exists(keep_path) else set()
if redo: todo = [t for t in todo if re.search(redo, t[2], re.I) and (t[0] not in keep or "--essais" in args)][:n]
else: todo = [t for t in todo if t[0] not in done and (not ids_re or re.search(ids_re, t[0]))][:n]
print(f"{len(todo)} recettes sans photo", flush=True)
if not todo: sys.exit(0)
gpu = torch.cuda.is_available()
print("Carte graphique : " + (torch.cuda.get_device_name(0) if gpu else "aucune (processeur, plus lent)"), flush=True)
pipe = StableDiffusionXLPipeline.from_pretrained("stabilityai/sdxl-turbo", torch_dtype=torch.float16 if gpu else torch.float32, variant="fp16" if gpu else None)
pipe = pipe.to("cuda" if gpu else "cpu")
pipe.set_progress_bar_config(disable=True)
t0 = time.time()
for i, t in enumerate(todo):
    pid, name, ings = t[0], t[2], t[3] if len(t) > 3 else ""
    dish = re.sub(r"\s*\([^)]*\)", "", name) # "(se congèlent)", "(15 min)" are not food
    hand = re.search(HAND, name, re.I) and not re.search("hot chicken|hot hamburger", name, re.I) # eaten with a fork, on a plate
    prompt = (f"professional food photography of {en(dish)}, made with {en(ings)}, "
              + ("served on a wooden cutting board" if hand else "served in a ceramic bowl or plate")
              + " on a rustic wooden kitchen table, natural window light, appetizing, realistic, high detail, no text")
    if tries:
        out = os.path.join(ROOT, "photos-ia", "essais"); os.makedirs(out, exist_ok=True)
        for k in range(tries):
            g = torch.Generator("cuda" if gpu else "cpu").manual_seed(9100 + k)
            pipe(prompt=prompt, num_inference_steps=4, guidance_scale=0.0, width=1024, height=576, generator=g).images[0].save(os.path.join(out, f"{pid}-{k}.jpg"), quality=86)
        print(f"{tries} essais : photos-ia/essais/{pid}-*.jpg", flush=True)
        continue
    g = torch.Generator("cuda" if gpu else "cpu").manual_seed((7000 if redo else 1000) + i)
    img = pipe(prompt=prompt, num_inference_steps=4, guidance_scale=0.0, width=1024, height=576, generator=g).images[0]
    img.save(os.path.join(PHOTOS, pid + ".jpg"), quality=86)
    idx = load_idx()
    if pid not in idx:
        idx.append(pid)
        tmp = idx_path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f: json.dump(idx, f, ensure_ascii=False)
        for k in range(40): # the app server or the antivirus can hold the file for a moment
            try: os.replace(tmp, idx_path); break
            except PermissionError: time.sleep(0.25)
    print(f"{i + 1}/{len(todo)} {name} ({time.time() - t0:.0f} s)", flush=True)
print("Fini : toutes les recettes ont une photo.", flush=True)
