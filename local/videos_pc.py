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
    "marche": ("walking in place slowly at a calm pace, not running, not jogging, staying exactly on the same spot: one foot is placed fully flat on the floor before the other foot lifts, smooth alternating legs, relaxed arms", "stand"),
    "genoux": ("high knees march in place: lifting each knee high above hip height, alternating left and right, feet clearly off the floor, slow controlled pace", "stand"),
    "jacks": ("low-impact jumping jacks without jumping: stepping one foot out to the side while raising both arms overhead, then back, alternating sides", "stand"),
    "boxe": ("shadow boxing, throwing slow alternating straight punches forward, knees soft", "stand"),
    "chaise": ("sit-to-stand exercise: sitting down on a wooden kitchen chair and standing back up without using her hands, feet flat, repeated", "stand"),
    "squat": ("bodyweight squats: feet shoulder-width apart, pushing hips back and bending knees, then standing up, repeated", "stand"),
    "fente": ("reverse lunges holding the back of a chair with one hand: stepping one foot back, bending both knees a little, coming back up", "stand"),
    "mollets": ("calf raises: hands resting on a kitchen counter, rising up onto her toes then lowering her heels slowly, repeated", "stand"),
    "mur": ("wall push-ups: hands flat on a wall at shoulder height, feet stepped back, bending her elbows to bring her chest toward the wall then pushing back", "stand"),
    "comptoir": ("incline push-ups with her hands on the edge of a kitchen counter, body straight, lowering her chest then pushing up", "stand"),
    "bras": ("arm circles: arms straight out to the sides, making small circles", "stand"),
    "planchemur": ("standing wall plank: forearms on a wall, body leaning straight, holding still with a tight core, breathing", "stand"),
    "planche": ("kneeling forearm plank on a yoga mat: on forearms and knees, straight back, holding still", "floor"),
    "pont": ("glute bridge on a yoga mat: lying on her back with knees bent, lifting her hips up and lowering them slowly, repeated", "floor"),
    "crunch": ("standing knee-to-elbow crunch: lifting one knee and bringing the opposite elbow toward it, alternating sides", "stand"),
    "marche_esc": ("step-ups on the bottom step of a staircase, holding the handrail, stepping up and down", "stand"),
    "talons": ("butt kicks while marching in place: bringing her heels toward her buttocks, alternating", "stand"),
    "equilibre": ("balancing on one foot near a chair, the other knee lifted, arms relaxed, steady", "stand"),
    "rotation": ("standing torso rotations: elbows bent in front, turning her upper body left then right slowly", "stand"),
    "chienoiseau": ("bird-dog exercise on a yoga mat: on hands and knees, extending one arm forward and the opposite leg back, then switching", "floor"),
    "deadbug": ("dead bug core exercise on a yoga mat: lying on her back, arms pointing to the ceiling, knees bent in the air, slowly extending one arm overhead and the opposite leg out, then switching", "floor"),
    "superman": ("superman exercise on a yoga mat: lying face down, arms in front, lifting arms and legs slightly off the floor, holding, then lowering", "floor"),
    "chaisemur": ("wall sit: back flat against a wall, knees bent at ninety degrees as if sitting on an invisible chair, holding still, breathing", "stand"),
    "e_mollets": ("calf stretch: hands on a wall, one leg stepped back straight with the heel on the floor, holding the stretch", "stand"),
    "e_cuisses": ("standing quadriceps stretch holding a chair: holding one foot behind her toward her buttock, holding still", "stand"),
    "e_dos": ("cat-cow stretch on a yoga mat: on hands and knees, slowly rounding her back up then arching it down", "floor"),
    "e_ischio": ("seated hamstring stretch at the edge of a chair: one leg straight in front, leaning forward with a straight back", "stand"),
    "e_epaules": ("shoulder stretch: pulling one straight arm across her chest with the other arm, then tilting her head gently to the side", "stand"),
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
NEG = ("cartoon, anime, illustration, 3d render, blurry, low quality, deformed body, bad anatomy, extra limbs, extra legs, extra arms, missing limbs, "
       "fused fingers, distorted face, text, subtitles, watermark, logo, still image, frozen, jittery, feet stuck to the floor, standing still, "
       "green screen, chroma key, composited, cutout, halo around the person, outline, plain empty wall, studio backdrop, lingerie, bikini, cleavage, nudity")
t0 = time.time()
for i, eid in enumerate(todo):
    desc, pose = EX[eid]
    prompt = (f"Realistic home workout video. A slim, athletic, smiling young woman in her twenties with long blonde hair in a ponytail, with a toned stomach, wearing a short black sports crop top that shows her bare midriff, "
              f"low-rise grey athletic shorts and white sneakers, demonstrating an exercise: {desc}. She is in a real, lived-in, bright living room with a sofa, a rug, plants and a window behind her, "
              + ("filmed from the side, her whole body visible on the mat, " if pose == "floor" else "her whole body visible from head to feet, front view, ")
              + "filmed on location with a phone camera on a tripod, natural soft shadows on the floor, consistent daylight on her and the room, smooth steady repeated movement, photorealistic, sharp, real person")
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
