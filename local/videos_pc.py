# Exercise videos made on my own computer (Wan 2.1, 1.3B, on the NVIDIA card): one short looping clip per home exercise.
# Each clip goes to videos/<id>.mp4 and videos/index.json: the workout timer plays it while you do the move.
# usage: python robot/videos_pc.py [ids...] [--refaire]
import json, os, sys, time
import torch

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "videos")
os.makedirs(OUT, exist_ok=True)
LOG = open(os.path.join(OUT, "log.txt"), "a", encoding="utf-8")
def log(*a):
    s = " ".join(str(x) for x in a)
    print(s, flush=True); LOG.write(time.strftime("%Y-%m-%d %H:%M ") + s + "\n"); LOG.flush()

# what the person does, in English (the video model reads English); floor moves are filmed from the side, in landscape
EX = {
    "marche": ("marches in place strictly on the exact same spot without moving forward or advancing at all, lifting each knee up to a 90-degree angle at the hip, with one foot completely planted on the floor before the other foot lifts, calm steady pace, not running and not jogging, natural arm swing", "stand"),
    "genoux": ("does slow high-knee marches in place strictly on the exact same spot without moving forward, lifting each knee clearly above hip height, one foot completely planted before the other lifts, controlled pace, not running, arms bent and swinging", "stand"),
    "jacks": ("does low-impact jumping jacks without jumping, staying on the same spot: she steps one foot out to the side while raising both arms overhead, brings it back while lowering the arms, then the other foot, both feet always touching the floor, steady rhythm", "stand"),
    "boxe": ("shadow boxes in place on the exact same spot, feet planted shoulder-width apart, knees slightly bent, throwing slow alternating straight punches forward at shoulder height, the other fist guarding her chin, steady rhythm", "stand"),
    "chaise": ("does sit-to-stand repetitions with a wooden chair behind her: she sits down slowly onto the chair, then stands straight up without using her hands, arms crossed on her chest, feet flat on the floor, staying in front of the chair, steady repetitions", "stand"),
    "squat": ("does bodyweight squats on the exact same spot: feet shoulder-width apart, she pushes her hips back and bends her knees until her thighs are almost parallel to the floor, heels staying on the floor, chest up, arms reaching forward, then stands back up, steady repetitions", "stand"),
    "fente": ("does reverse lunges with one hand resting on the back of a chair beside her: she steps one foot back, bends both knees to about 90 degrees with the front knee above the ankle, then pushes back up to standing, alternating legs, slow controlled pace", "stand"),
    "mollets": ("does calf raises with both hands resting on the back of a chair in front of her: she slowly rises up onto the balls of her feet, holds a second, then lowers her heels back to the floor, legs straight, staying on the same spot, steady repetitions", "stand"),
    "mur": ("does wall push-ups: hands flat on a wall at shoulder height, feet stepped back about one arm's length, body straight from head to heels, she bends her elbows to bring her chest toward the wall, then pushes back to straight arms, steady repetitions", "stand"),
    "comptoir": ("does incline push-ups with her hands on the edge of a kitchen counter, body straight from head to heels, she lowers her chest toward the counter by bending her elbows, then pushes back up to straight arms, steady repetitions", "stand"),
    "bras": ("does arm circles standing still on the same spot: both arms straight out to the sides at shoulder height, making small controlled circles forward, steady rhythm", "stand"),
    "planchemur": ("holds a standing wall plank: forearms flat against a wall at shoulder height, feet stepped back, body straight and leaning toward the wall, core tight, holding the position completely still while breathing calmly", "stand"),
    "planche": ("holds a kneeling forearm plank on a yoga mat: forearms and knees on the mat, elbows under the shoulders, back straight from head to knees, core tight, holding still while breathing calmly", "floor"),
    "pont": ("does glute bridges on a yoga mat: lying on her back, knees bent, feet flat on the mat, arms by her sides, she lifts her hips up until her body is straight from shoulders to knees, holds one second, then lowers slowly, steady repetitions", "floor"),
    "crunch": ("does standing knee-to-elbow crunches on the exact same spot: hands behind her head, she lifts one knee up and brings the opposite elbow down to touch it, then switches sides, one foot always planted, steady rhythm", "stand"),
    "marche_esc": ("does step-ups on the bottom step of a staircase, holding the handrail: she steps up with one foot, brings the other foot up, then steps back down one foot at a time, slow controlled pace", "stand"),
    "talons": ("does butt kicks while marching in place on the exact same spot: she bends one knee to bring the heel up toward her buttock, puts it down, then the other, one foot always on the floor, calm pace, not running", "stand"),
    "equilibre": ("balances on one leg on the same spot, the other knee lifted to hip height, arms slightly out to the sides for balance, holding steady, then calmly switches legs", "stand"),
    "rotation": ("does standing torso rotations on the same spot: feet planted shoulder-width apart, elbows bent in front of her chest, she slowly turns her upper body to the left then to the right, hips facing forward", "stand"),
    "chienoiseau": ("does the bird-dog exercise on a yoga mat: on hands and knees, back flat, she slowly extends her right arm forward and her left leg straight back at the same time, holds, returns, then switches sides", "floor"),
    "deadbug": ("does the dead bug exercise on a yoga mat: lying on her back, arms pointing to the ceiling, knees bent at 90 degrees above her hips, she slowly lowers one arm overhead and the opposite leg toward the floor, lower back pressed into the mat, returns, then switches sides", "floor"),
    "superman": ("does the superman exercise on a yoga mat: lying face down, arms stretched forward, she lifts her arms, chest and legs a few centimeters off the mat, holds two seconds, then lowers slowly, steady repetitions", "floor"),
    "chaisemur": ("holds a wall sit: back flat against a wall, she slides down until her knees are bent at 90 degrees with knees above the ankles, as if sitting on an invisible chair, hands on her thighs, holding completely still while breathing", "stand"),
    "e_mollets": ("does a calf stretch: hands on a wall, one leg stepped back straight with the heel pressed on the floor, front knee bent, leaning gently toward the wall, holding still", "stand"),
    "e_cuisses": ("does a standing quadriceps stretch: one hand resting on the back of a chair, she bends one knee and holds that foot behind her toward her buttock, knees together, standing tall, holding still", "stand"),
    "e_dos": ("does the cat-cow stretch on a yoga mat: on hands and knees, she slowly rounds her back up toward the ceiling while tucking her head, then slowly arches her back down while lifting her head, smooth and slow", "floor"),
    "e_ischio": ("does a seated hamstring stretch at the edge of a chair: one leg straight in front with the heel on the floor, toes up, she leans forward from the hips with a straight back, holding still", "stand"),
    "e_epaules": ("does a shoulder stretch standing still: she pulls one straight arm across her chest with the other arm, holds, then switches arms, calm and slow", "stand"),
}
args = [a for a in sys.argv[1:] if not a.startswith("--")]
redo = "--refaire" in sys.argv
ids = args or list(EX)
idx_path = os.path.join(OUT, "index.json")
def load_idx():
    try:
        with open(idx_path, encoding="utf-8") as f: return json.load(f)
    except Exception: return []
todo = [i for i in ids if i in EX and (redo or i not in load_idx())]
log(f"{len(todo)} videos a faire")
if not todo: sys.exit(0)

gpu = torch.cuda.is_available()
vram = torch.cuda.get_device_properties(0).total_memory / 2**30 if gpu else 0
log("Carte graphique : " + (f"{torch.cuda.get_device_name(0)} ({vram:.0f} Go)" if gpu else "aucune"))
if not gpu:
    log("Il faut une carte graphique NVIDIA pour les videos."); sys.exit(1)
from diffusers import AutoencoderKLWan, WanPipeline
from diffusers.utils import export_to_video
MODEL = "Wan-AI/Wan2.1-T2V-1.3B-Diffusers"
vae = AutoencoderKLWan.from_pretrained(MODEL, subfolder="vae", torch_dtype=torch.float32)
pipe = WanPipeline.from_pretrained(MODEL, vae=vae, torch_dtype=torch.bfloat16)
if vram >= 20: pipe.to("cuda")
else: pipe.enable_model_cpu_offload() # smaller cards: parts go to the card one at a time
pipe.set_progress_bar_config(disable=True)
NEG = ("moving forward, walking toward the camera, running, jogging, jumping, cartoon, anime, illustration, 3d render, blurry, low quality, deformed body, bad anatomy, extra limbs, extra legs, extra arms, missing limbs, "
       "fused fingers, distorted face, text, subtitles, watermark, logo, still image, frozen, jittery, feet stuck to the floor, standing still, "
       "green screen, chroma key, composited, cutout, halo around the person, outline, plain empty wall, studio backdrop, lingerie, bikini, cleavage, nudity")
t0 = time.time()
for i, eid in enumerate(todo):
    desc, pose = EX[eid]
    prompt = (("Full-body side or angled view" if pose == "stand" else "Full-body side view") + " of an adult woman with a slim, athletic build and a toned midsection, "
              "long blonde hair in a ponytail, wearing a black cropped athletic tank top, black low-rise athletic shorts and black sneakers. "
              f"She {desc}. Bright, airy room with large windows and a light wooden floor, natural daylight, static camera, photorealistic, real person")
    h, w = (480, 832) if pose == "floor" else (832, 480)
    g = torch.Generator("cpu").manual_seed(4242 + i)
    frames = pipe(prompt=prompt, negative_prompt=NEG, height=h, width=w, num_frames=81, guidance_scale=6.0, num_inference_steps=40, generator=g).frames[0]
    export_to_video(frames, os.path.join(OUT, eid + ".mp4"), fps=16)
    idx = load_idx()
    if eid not in idx:
        idx.append(eid)
        with open(idx_path + ".tmp", "w", encoding="utf-8") as f: json.dump(idx, f)
        os.replace(idx_path + ".tmp", idx_path)
    log(f"{i + 1}/{len(todo)} {eid} ({time.time() - t0:.0f} s)")
log("Fini : toutes les videos d'exercices sont faites.")
