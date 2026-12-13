# Sunny — Interactive 3D Sulphur-Crested Cockatoo

**Live Playable Demo:** https://willislau22-ux.github.io/Parrot/

An interactive 3D Sulphur-Crested Cockatoo (*Cacatua galerita*) companion built with **Tripo Studio** + **Blender 5.3** and powered by **Three.js**, **Vite**, and a physically-inspired **Web Audio API** cockatoo sound & music engine.

## 3D Asset Pipeline (Tripo + Blender 5.3)

- **Tripo Studio Source**: Generated via Tripo HD (`blender/tripo_cockatoo_raw.glb`).
- **Blender 5.3 Anatomical Sculpting, Rigging & PBR Refinement** (`blender/build_cockatoo.py` -> `blender/cockatoo.blend` & `public/models/cockatoo.glb`):
  - **Realistic Eyes**: Smoothly contoured sockets, raised finely-wrinkled powdery pale blue-white periophthalmic bare eye-rings, dark inner lid margins, layered mahogany-obsidian iris & black pupil, glossy corneal catchlights, eye-pinning, natural blinking, and scritch-squinting eyelids
  - **Silky Feathers & Luminous Yellow Underwings**: 2K 3D-projected downy powder-down plumage maps with subtle pale-yellow cheek ear-patch blush + surface-conformed 3D overlapping wing coverts, primary/secondary flight feathers, feathered thigh cuffs, and broad tail rectrices with glowing pale sulphur-yellow undersides
  - **Anatomical Zygodactyl Feet**: Sculpted 4-toe zygodactyl feet (2 forward, 2 backward) with 3D corrugated transverse scale scutes, finely pebbled dusty slate-grey tarsus skin, and 8 curved charcoal-black keratin talons
  - **21-bone Skeleton & 5 Morph Targets**: Full anatomical rig + `cheek_fluff` (fluffenchops), `feather_ruffle`, `crest_sleek`, `crest_fan_wide`, and `beak_open`

## Real-Life Cockatoo Interactions, Perch Walking & Snowball Dancing

- **Walking Across the Perch**: Authentic lateral parrot sidestepping gait along the curved eucalyptus stick — walks over to the food bowl, water cup, or brass bell, patrols the perch via **Walk Perch**, shuffles during dance, and strolls spontaneously when idle.
- **Snowball Dance Repertoire & Extreme Headbanging**:
  - **Bites the Dust (Snowball)** (110 BPM): Beat-locked funky bassline groove cycling through Snowball's documented *Current Biology* moves (*Deep Crest Headbang, Left-Foot Lift + Head-Foot Sync, The "Vogue", Perch Sidestep Shuffle, Counter-Clockwise Head Circle, Low & High Semi-Circle Sweeps, Down-Shake & Body Roll, Crest Pose & Victory Bow*).
  - **Metal Headbang** (144 BPM) & **Headbang!** quick trick: Wide-winged extreme headbanging flashing the luminous sulphur-yellow underwings & fanned tail.
- **Anatomical Petting (Scritches & Real Parrot Boundaries)**:
  - Stroke the **head, cheeks, nape, or crest base** slowly for crest-sleek bowing, **fluffenchops**, half-closed eyes, drifting **powder-down dust**, **content beak-grinding**, and **one-foot perch tuck**.
  - Touching the **wings, back, or tail** triggers authentic real-cockatoo boundaries (stepping back, crest flare, warning hiss).
- **Realistic Feeding, Hydration & Play**:
  - **Sunflower Seeds, Raw Almonds, Walnut Halves, Apple Slices, Mango Cubes, Broccoli Florets**, **Water Sip**, **Peek-a-Boo!**, **Big Wings!**, **Wave Hi**, **Hanging Brass Bell**, **Toss Lattice Ball**, and **Shredding Chew Ring**.

## Run Locally

```powershell
cd C:\Projects\Parrot
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.
