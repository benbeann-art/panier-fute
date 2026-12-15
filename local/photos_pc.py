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
class Tee: # everything shown is also written to photos-ia/journal-photos.txt (to see what happened after the window closes)
    def __init__(self, *s): self.s = s
    def write(self, x):
        for o in self.s:
            try: o.write(x); o.flush()
            except Exception: pass
    def flush(self): pass
try:
    _log = open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "photos-ia", "journal-photos.txt"), "a", encoding="utf-8")
    _log.write("\n==== " + time.strftime("%Y-%m-%d %H:%M") + " " + " ".join(args) + "\n")
    sys.stdout = Tee(sys.__stdout__, _log); sys.stderr = Tee(sys.__stderr__, _log)
except Exception: pass
redo = args[args.index("--refaire") + 1] if "--refaire" in args else ""
tries = int(args[args.index("--essais") + 1]) if "--essais" in args else 0 # several versions of one photo, to pick the best (photos-ia/essais)
ids_re = args[args.index("--ids") + 1] if "--ids" in args else "" # only the recipes whose id matches (new recipes)
nums = [a for a in args if a.isdigit() and (not tries or a != str(tries))]
n = int(nums[0]) if nums else 100000
# the image model reads English: the French words of the dish names, translated
FR = [("1 tasse de cottage", "a bowl of plain white cottage cheese with a spoon"), ("cottage 1 % au concombre", "a small bowl of cottage cheese topped with diced cucumber and black pepper"), ("lanières de poulet grillé froid", "cold sliced grilled chicken breast strips seasoned with paprika"), ("roulés de dinde au cottage", "rolled sliced turkey filled with cottage cheese and cucumber sticks"), ("2 œufs durs et jambon", "two peeled hard boiled eggs cut in half with rolled slices of black forest ham"), ("gros bol de yogourt grec", "a bowl of thick white greek yogurt topped with fresh blueberries and cinnamon"), ("1 saucisse à hot-dog", "one single grilled pink wiener sausage alone on a small white plate with a thin line of yellow mustard"), ("kd aux saucisses de benoit", "creamy bright orange macaroni and cheese mixed with sliced pink wiener sausage rounds"), ("pouding chômeur d’isabelle dans une tasse", "a warm pouding chomeur mug cake: a white coffee mug filled with golden fluffy sponge cake soaked in glossy maple syrup sauce, a spoon beside it"), ("sandwich aux tomates et jambon de benoit", "a sandwich on two slices of soft whole wheat sandwich bread, cut in half to show thick red tomato slices and thin pink smoked ham inside, a little mayonnaise, nothing else on the plate"), ("dog de benoit", "an open-faced toast seen from above: one flat slice of toasted brown whole wheat bread lying on a plate, covered with green sweet relish, yellow mustard, ketchup, finely chopped white onion and a square slice of melted yellow processed cheese, with one whole pink wiener sausage lying on top, nothing else on the plate"), ("saucisses à hot-dog", "wiener sausages"),   ("œufs marinés dans le vinaigre", "pickled hard-boiled eggs in clear vinegar brine"), ("betteraves marinées", "pickled sliced red beets in sweet vinegar brine"), ("betteraves fraîches", "red beets"), ("vinaigre blanc", "white vinegar"), ("sauce à spaghetti", "chunky ground beef and tomato stew"), (" de benoit", ""), ("extra-maigre", "extra-lean"), ("fromage cottage", "cottage cheese"), ("cottage 1 %", "cottage cheese"), ("dans un chaudron", "in a big pot"), ("sans pâtes", "no pasta"), ("gratinée", "baked with golden melted cheese"), ("en aluminium", "aluminium"), ("mozza partiellement écrémée", "mozzarella"), ("dorée", "golden"), ("épaisse", "thick"), ("sauce seulement", "sauce only"), ("3 sacs de légumes", "vegetables"), ("4 sacs de légumes", "vegetables"), ("pains à sous-marin", "sub rolls"), ("pain à sous-marin", "sub roll"), ("fromage en grains", "cheese curds"), ("poitrines de poulet désossées", "chicken breasts"), (" et ", " and "), (" au ", " with "), (" aux ", " with "), (" à la ", " with "), ("de grand-maman", "grandma-style"), ("maison", "homemade"), ("classique", "classic"),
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
FR += [(" minceur", ""), ("minceur ", ""), ("soupe-repas", "hearty soup"), ("en feuilles de laitue", "served in lettuce leaf cups"), ("feuilles de laitue", "lettuce leaves"),
       ("riz de chou-fleur", "cauliflower rice"), ("purée de chou-fleur", "mashed cauliflower"), ("spaghetti de courgettes", "zucchini noodles"), ("courgettes", "zucchini"), ("courgette", "zucchini"),
       ("chou-fleur", "cauliflower"), ("haricots verts", "green beans"), ("petits pois", "green peas"), ("pois chiches", "chickpeas"), ("pois mange-tout", "snow peas"),
       ("harira", "harira, a Moroccan tomato, lentil and chickpea soup in a bowl"), ("paprikash", "Hungarian paprikash stew"), ("chaudrée", "chowder soup"), ("poêlée", "skillet"),
       ("mijoté", "stew"), ("bols", "bowls"), ("bol", "bowl"), ("salade-repas", "big meal salad"), ("salade", "salad"), ("cari", "curry"), ("légumes", "vegetables"),
       ("cuisses de poulet", "chicken thighs"), ("hauts de cuisse", "chicken thighs"), ("tomates", "tomatoes"), ("concombre", "cucumber"), ("aubergine", "eggplant"), ("maïs", "corn"),
       ("sans crème", "without cream"), ("taboulé", "tabbouleh"), ("raïta", "raita yogurt sauce"), ("pozole", "Mexican pozole soup"), ("basquaise", "Basque-style with bell peppers"),
       ("aigre-douce", "sweet and sour"), ("aigre-doux", "sweet and sour"), ("aigre-piquante", "hot and sour"), ("citron", "lemon"), ("gingembre", "ginger"), ("farcies", "stuffed"), ("farcis", "stuffed"),
       ("nouilles", "noodles"), ("légère", "light"), ("léger", "light"), ("au four", "baked"), ("grillé", "grilled"), ("rôtis", "roasted"), ("rôti", "roasted"), ("crème", "cream"),
       ("sauce rosée", "creamy tomato sauce"), ("spaghetti", "spaghetti"), ("pain de viande", "meatloaf"), ("boulettes", "meatballs"), ("pommes", "apples"), ("dinde", "turkey"),
       ("lentilles", "lentils"), ("épicé", "spicy"), ("pois", "peas"), (" au four", " baked"), (" sur ", " over "), (" de ", " of "), (" d'", " of "),
       ("à la coréenne", "Korean-style"), ("coréenne", "Korean"), ("marocaine", "Moroccan"), ("à la marocaine", "Moroccan-style"), ("à la mexicaine", "Mexican-style"), ("thaï", "Thai"),
       ("à la grecque", "Greek-style"), ("grecque", "Greek"), ("méditerranéen", "Mediterranean"), ("hawaïen", "Hawaiian"), ("croquante", "crunchy"),
       (" à la coréenne", " Korean-style"), (" à la marocaine", " Moroccan-style"), (" à la mexicaine", " Mexican-style"), (" à la grecque", " Greek-style"), (" à l'italienne", " Italian-style"),
       (" à l'asiatique", " Asian-style"), (" à la toscane", " Tuscan-style"), (" à la provençale", " Provençal-style"), (" à la diable", " devilled mustard"), (" à la cajun", " Cajun-style"),
       (" salade grecque", " Greek salad"), (" soupe marocaine", " Moroccan soup"),
       ("côtelettes de porc", "thick bone-in pork chops"), ("côtelettes", "pork chops"), ("truite", "pan-seared trout fillets with the skin"), ("fèves au lard", "Quebec baked beans in a dark brown molasses sauce"),
       ("cipaille", "cipaille, a Quebec deep-dish layered meat pie with a golden pastry crust"), ("bouilli", "Quebec boiled dinner: chunks of ham, cabbage wedges, carrots, turnip and potatoes in broth"),
       ("ribollita", "ribollita, a thick Tuscan bread, bean and kale soup"), ("gibelotte", "gibelotte, a fish and vegetable stew in broth"), ("galvaude", "galvaude: french fries topped with chicken, green peas and brown gravy"),
       ("chiard", "chiard, a Quebec beef and potato hash"), ("fricot", "fricot, an Acadian chicken stew with dumplings"),
       ("burger en bol", "burger bowl: a bowl of chopped lettuce, tomatoes, cucumber, browned ground meat and cheddar, with no bun and no bread"),
       ("pilons", "chicken drumsticks"), ("filet de porc", "pork tenderloin"), ("hachis", "hash"), ("glacés", "glazed"), ("glacé", "glazed"), ("crémeuses", "creamy"), ("crémeuse", "creamy"),
       (" à la poêle", " pan-fried"), ("poêle", "pan"), ("miel", "honey"), ("beurre", "butter"), ("lait de coco", "coconut milk"), ("tomates cerises", "cherry tomatoes"), ("tomate", "tomato"),
       ("sésame", "sesame"), ("herbes", "herbs"), ("blé entier", "whole wheat"), ("patates", "potatoes"), ("thon", "tuna"), ("sans gluten", ""), ("végé", "vegetarian"), ("noirs", "black"),
       ("courge", "squash"), ("poireaux", "leeks"), ("gratinées", "au gratin"), ("gratinée", "au gratin"), ("gratiné", "au gratin"), ("croûte", "crust"), ("québécoise", "Quebec-style"),
       ("façon", "style"), ("santé", "healthy"), ("croquants", "crunchy"), ("braisé", "braised"), ("farci", "stuffed"), ("potage", "smooth pureed vegetable soup"), ("plaque", "sheet pan"),
       (" express", ""), (" minute", ""), (" de tous les jours", ""), ("coriandre", "cilantro"), ("thym", "thyme"), ("basilic", "basil"), (" en bol", " in a bowl"),
       (" à l'érable", " with maple"), (" à l'ail", " with garlic"), (" à l'", " with "), (" et à l'", " and with "), ("dinde rôtie entière", "a whole golden roast turkey on a platter"), ("poulet entier rôti", "a whole golden roast chicken"), ("légumes-racines", "roasted root vegetables"), (" et à la ", " and with "), ("noirci", "blackened"), ("lard salé", "salt pork"), ("sauce", "sauce")]
# longest first, so "pâté chinois" wins over "pâté" and "sous-marins au bœuf" over "sous-marin"
FR += [(" au poulet aux herbes de provence", " with sliced herb-roasted chicken"), (", poulet aux herbes de provence", ", sliced herb-roasted chicken"), ("wraps minceur en feuilles de laitue", "lettuce leaf wraps"), ("purée de pommes de terre", "mashed potatoes"), ("bols méditerranéens", "Mediterranean bowls"), ("soupe-repas minceur au poulet aux herbes de provence", "hearty chicken and vegetable soup with diced chicken"), ("aux herbes de provence", "golden roasted chicken breasts crusted with dried Provence herbs"), ("poulet aux herbes de provence", "golden roasted chicken breasts crusted with dried Provence herbs"),
       ("ratatouille express", "ratatouille vegetable stew"), ("ratatouille légère", "ratatouille vegetable stew"), ("ratatouille", "ratatouille vegetable stew"),
       ("courge musquée rôtie", "roasted butternut squash cubes"), ("courge musquée", "butternut squash"), ("tzatziki", "tzatziki sauce"), ("chou kale", "kale"),
       ("salade césar", "Caesar salad"), ("croûtons maison", "croutons"), ("gnocchis poêlés", "pan-fried gnocchi"), ("gnocchis", "gnocchi"), ("pizza maison", "homemade pizza"),
       ("légumes rôtis provençaux", "roasted Provençal vegetables"), ("champignons à la crème", "creamy mushrooms"), ("légumes grillés", "grilled vegetables"),
       ("vinaigrette citron", "lemon dressing"), ("tomates cerises", "cherry tomatoes"), ("olives", "olives"), ("feta", "feta"), ("parmesan", "parmesan"), ("pesto", "pesto"),
       ("sauce yogourt-ail", "garlic yogurt sauce"), ("laitue", "lettuce"), ("couscous", "couscous"), ("quinoa", "quinoa"), ("pommes de terre rôties", "roasted potato wedges"),
       ("carottes rôties", "roasted carrot sticks"), ("chou-fleur rôti", "roasted cauliflower florets"), ("riz basmati", "basmati rice")]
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
def save_idx(idx):
    data = json.dumps(idx, ensure_ascii=False)
    tmp = idx_path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f: f.write(data)
    for k in range(8): # the app server or the antivirus can hold the file for a moment
        try: os.replace(tmp, idx_path); return
        except PermissionError: time.sleep(0.25)
    with open(idx_path, "w", encoding="utf-8") as f: f.write(data) # still held: write it in place
    try: os.remove(tmp)
    except Exception: pass
def add_idx(pid):
    idx = load_idx()
    if pid not in idx: idx.append(pid); save_idx(idx)
def prompt_of(name, ings):
    dish = re.sub(r"\s*\([^)]*\)", "", name) # "(se congèlent)", "(15 min)" are not food
    hand = re.search(HAND, name, re.I) and not re.search("hot chicken|hot hamburger|en bol|\\bbols?\\b", name, re.I) # eaten with a fork, on a plate
    jar = re.search(r"marin[ée]s?\b.*vinaigre|\b(œufs|oeufs|betteraves|cornichons|oignons) marin", name, re.I) # pickles: shown in their glass jar
    sauce = re.match(r"\s*sauce\b", name, re.I) # a sauce alone: shown in its pot (the words "no pasta" make the model draw pasta)
    starch = None if re.match(r"\s*sauce\b", name, re.I) else re.search("riz|pâte|pates|nouille|spaghetti|macaroni|lasagne|couscous|quinoa|orge|gnocchi|pain|tortilla|pita|polenta|ravioli|penne", name + " " + ings, re.I)
    return (f"professional food photography of {en(dish)}, made with {en(ings)}, "
            + ("in a glass mason jar full of brine, a few pieces served beside it on a small plate" if jar else "in a big cooking pot with a wooden spoon, seen from above" if sauce else "served on a wooden cutting board" if hand else "served in a ceramic bowl or plate")
            + ("" if starch or sauce or jar else ", no rice, no pasta, no noodles, no bread")
            + " on a rustic wooden kitchen table, natural window light, appetizing, realistic, high detail, no text")
keep_path = os.path.join(ROOT, "photos-ia", "garder.txt") # photos picked by hand: never made again
keep = set(open(keep_path, encoding="utf-8").read().split()) if os.path.exists(keep_path) else set()
gpu = torch.cuda.is_available()
dev = "cuda" if gpu else "cpu"
def load_pipe():
    print("Carte graphique : " + (torch.cuda.get_device_name(0) if gpu else "aucune (processeur, plus lent)"), flush=True)
    pp = StableDiffusionXLPipeline.from_pretrained("stabilityai/sdxl-turbo", torch_dtype=torch.float16 if gpu else torch.float32, variant="fp16" if gpu else None)
    pp = pp.to(dev); pp.set_progress_bar_config(disable=True); return pp

if "--scan" in args:
    # Look at every recipe photo with CLIP (an AI that says how well a picture matches a text): the photos that do not
    # look like their dish, or look broken, are made again, and the missing ones are made. Each new photo: 3 tries, the best kept.
    from PIL import Image
    from transformers import CLIPModel, CLIPProcessor
    items = [l.rstrip("\n").split("|") for l in open(os.path.join(ROOT, "revue", "photos-toutes.txt"), encoding="utf-8") if l.strip()]
    # the recipes made in the app with the AI (saved in the phone's data, copied to journal/state.json): they get photos too
    try:
        ingn = json.load(open(os.path.join(ROOT, "revue", "ingredients.json"), encoding="utf-8"))
        st = json.load(open(os.path.join(ROOT, "journal", "state.json"), encoding="utf-8")); found = {}
        def walk(o):
            if isinstance(o, dict):
                if o.get("k") == "ia" and o.get("id") and o.get("n") and o.get("i"): found[o["id"]] = o
                for v in o.values(): walk(v)
            elif isinstance(o, list):
                for v in o: walk(v)
        walk(st); have = {t[0] for t in items}
        for rid, o in found.items():
            if rid in have: continue
            ings = ", ".join(ingn.get(x[0], x[0].replace("_", " ")) for x in o["i"][:4] if isinstance(x, list) and x)
            items.append([rid, str(o.get("c") or "IA").replace("|", " "), str(o["n"]).replace("|", " "), ings])
        if found: print(f"+ {len(found)} recettes faites avec l'IA dans l'app", flush=True)
    except Exception as ex: print("(recettes IA : " + str(ex) + ")", flush=True)
    print(f"{len(items)} recettes", flush=True)
    clip = CLIPModel.from_pretrained("openai/clip-vit-large-patch14").to(dev).eval()
    proc = CLIPProcessor.from_pretrained("openai/clip-vit-large-patch14")
    if gpu: clip = clip.half()
    BAD = ["text, letters, words and a watermark", "a blurry, distorted, deformed image", "a person or a hand", "an empty plate or an empty bowl",
           "a cartoon or a drawing", "raw uncooked meat", "a strange mix of melted shapes"]
    def cap(t): return "a photo of " + en(re.sub(r"\s*\([^)]*\)", "", t[2]))
    @torch.no_grad()
    def tfeat(texts):
        out = []
        for i in range(0, len(texts), 64):
            x = proc(text=texts[i:i + 64], return_tensors="pt", padding=True, truncation=True, max_length=77).to(dev)
            f = clip.text_projection(clip.text_model(input_ids=x["input_ids"], attention_mask=x["attention_mask"]).pooler_output); out.append(f / f.norm(dim=-1, keepdim=True))
        return torch.cat(out)
    @torch.no_grad()
    def ifeat(imgs):
        x = proc(images=imgs, return_tensors="pt").to(dev)
        if gpu: x["pixel_values"] = x["pixel_values"].half()
        f = clip.visual_projection(clip.vision_model(pixel_values=x["pixel_values"]).pooler_output); return f / f.norm(dim=-1, keepdim=True)
    T = tfeat([cap(t) for t in items]); B = tfeat(BAD)
    cats = [t[1] for t in items]
    def score(i, f): # (rank of its own dish among dishes of other kinds, own - best bad)
        sims = (f @ T.T).float().squeeze(0); own = sims[i].item()
        other = torch.tensor([c != cats[i] for c in cats], device=sims.device)
        rank = int((sims[other] > own).sum().item()) + 1
        bad = (f @ B.T).float().max().item()
        return rank, own - bad, own
    done = set(load_idx()); flagged, missing, rep = [], [], []
    liste = os.path.join(ROOT, "photos-ia", "a-refaire.txt")
    if "--liste" in args: # make again only the photos listed in photos-ia/a-refaire.txt (one id per line), no scan
        want = set(open(liste, encoding="utf-8").read().split()) if os.path.exists(liste) else set()
        rep_only = [i for i, t in enumerate(items) if t[0] in want]
        items_todo = rep_only
    else: items_todo = None
    t0 = time.time()
    for i, t in enumerate(items if items_todo is None else []):
        pth = os.path.join(PHOTOS, t[0] + ".jpg")
        if t[0] not in done or not os.path.exists(pth): missing.append(i); continue
        if t[0] in keep: continue
        try: f = ifeat([Image.open(pth).convert("RGB")])
        except Exception: missing.append(i); continue
        rank, margin, own = score(i, f)
        rep.append((rank, margin, t[0], t[2]))
        if rank > 25 or margin < 0.02: flagged.append(i)
        if (i + 1) % 200 == 0: print(f"  {i + 1}/{len(items)} photos regardées ({time.time() - t0:.0f} s)", flush=True)
    rep.sort(key=lambda r: (-r[0], r[1]))
    os.makedirs(os.path.join(ROOT, "photos-ia"), exist_ok=True)
    if items_todo is None:
        with open(os.path.join(ROOT, "photos-ia", "scan.txt"), "w", encoding="utf-8") as f:
            for r in rep: f.write(f"{r[0]}\t{r[1]:.3f}\t{r[2]}\t{r[3]}\n")
    if "--verifier" in args:
        print(f"Vérification finie : {len(flagged)} photos douteuses, {len(missing)} manquantes (liste dans photos-ia/scan.txt).", flush=True); sys.exit(0)
    if items_todo is not None: flagged, missing = items_todo, []
    if len(flagged) > 300: # keep the worst ones
        worst = {r[2] for r in rep[:300]}; flagged = [i for i in flagged if items[i][0] in worst]
    todo = missing + flagged
    print(f"Scan fini : {len(flagged)} photos pas bonnes, {len(missing)} photos manquantes. On les refait (3 essais chacune, la meilleure gardée).", flush=True)
    if not todo: sys.exit(0)
    pipe = load_pipe(); t0 = time.time()
    for k, i in enumerate(todo):
        t = items[i]; pr = prompt_of(t[2], t[3] if len(t) > 3 else "")
        best = None
        for s in range(3):
            g = torch.Generator(dev).manual_seed(5000 + 97 * k + s)
            img = pipe(prompt=pr, num_inference_steps=4, guidance_scale=0.0, width=1024, height=576, generator=g).images[0]
            rank, margin, own = score(i, ifeat([img]))
            val = own + 0.5 * min(margin, 0.05) - 0.002 * min(rank, 50)
            if best is None or val > best[0]: best = (val, img, rank)
        best[1].save(os.path.join(PHOTOS, t[0] + ".jpg"), quality=86)
        add_idx(t[0])
        print(f"{k + 1}/{len(todo)} {t[2]} ({time.time() - t0:.0f} s)", flush=True)
    print("Fini : photos vérifiées et refaites.", flush=True)
    sys.exit(0)

done = set(load_idx())
todo = [l.rstrip("\n").split("|") for l in open(os.path.join(ROOT, "revue", "photos-a-faire.txt"), encoding="utf-8") if l.strip()]
if redo: todo = [t for t in todo if re.search(redo, t[2], re.I) and (t[0] not in keep or "--essais" in args)][:n]
else: todo = [t for t in todo if t[0] not in done and (not ids_re or re.search(ids_re, t[0]))][:n]
print(f"{len(todo)} recettes sans photo", flush=True)
if not todo: sys.exit(0)
pipe = load_pipe()
t0 = time.time()
for i, t in enumerate(todo):
    pid, name, ings = t[0], t[2], t[3] if len(t) > 3 else ""
    prompt = prompt_of(name, ings)
    if tries:
        out = os.path.join(ROOT, "photos-ia", "essais"); os.makedirs(out, exist_ok=True)
        for k in range(tries):
            g = torch.Generator(dev).manual_seed(9100 + k)
            pipe(prompt=prompt, num_inference_steps=4, guidance_scale=0.0, width=1024, height=576, generator=g).images[0].save(os.path.join(out, f"{pid}-{k}.jpg"), quality=86)
        print(f"{tries} essais : photos-ia/essais/{pid}-*.jpg", flush=True)
        continue
    g = torch.Generator(dev).manual_seed((7000 if redo else 1000) + i)
    img = pipe(prompt=prompt, num_inference_steps=4, guidance_scale=0.0, width=1024, height=576, generator=g).images[0]
    img.save(os.path.join(PHOTOS, pid + ".jpg"), quality=86)
    add_idx(pid)
    print(f"{i + 1}/{len(todo)} {name} ({time.time() - t0:.0f} s)", flush=True)
print("Fini : toutes les recettes ont une photo.", flush=True)
