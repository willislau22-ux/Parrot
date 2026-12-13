"""
Builds the production-ready, rigged, morph-target-equipped Sulphur-Crested Cockatoo
(Cacatua galerita) from the Tripo Studio 3D mesh in Blender 5.3.

Upgraded anatomical hero features (referenced from real cockatoo photos):
  1. Eyes (eyes.jfif): Welded & smoothly faired skull sockets + sculpted raised powdery
     pale-blue-white periophthalmic bare eye-rings + dark lid margin + layered deep
     mahogany-obsidian iris & black pupil + glossy bulged cornea + articulated eyelids.
  2. Feet (Foot2.jfif, foot_snowball-cockatoo.avif): Trimmed raw blobby feet replaced
     with sculpted anatomical zygodactyl feet (2 toes forward, 2 toes backward) with
     organic 3D transverse scale scutes, finely pebbled powdery slate-grey tarsus,
     fluffy feathered thigh cuffs ("pants"), and 8 curved semi-glossy charcoal talons.
  3. Feathers (feather texture.jfif, eyes.jfif): Surface-conformed 3D sculpted
     overlapping wing covert tiers, primary/secondary flight feathers & tail rectrices +
     seamless 2K 3D-projected velvety powder-down plumage maps (soft pillowy chest
     scallops, ultra-fine facial velvet, subtle yellow cheek ear-patch blush, vivid
     sulphur-yellow crest, and striated powdery charcoal keratin beak).

Outputs:
  - C:/Projects/Parrot/blender/cockatoo.blend
  - C:/Projects/Parrot/public/models/cockatoo.glb
  - Verification renders in --render-dir (optional)
"""

import bpy
import bmesh
import math
import os
import sys
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

RAW_GLB = r"C:\Projects\Parrot\blender\tripo_cockatoo_raw.glb"
OUT_BLEND = r"C:\Projects\Parrot\blender\cockatoo.blend"
OUT_GLB = r"C:\Projects\Parrot\public\models\cockatoo.glb"

RENDER_DIR = None
if "--" in sys.argv:
    args = sys.argv[sys.argv.index("--") + 1 :]
    for i, a in enumerate(args):
        if a == "--render-dir" and i + 1 < len(args):
            RENDER_DIR = args[i + 1]

SCALE = 2.65
ANKLE_Y_RAW = 0.0674
PERCH_RADIUS = 0.142
PERCH_Z_OFFSET = 0.130


def smoothstep(edge0, edge1, x):
    diff = edge1 - edge0
    denom = diff if abs(diff) > 1e-6 else (1e-6 if diff >= 0 else -1e-6)
    t = max(0.0, min(1.0, (x - edge0) / denom))
    return t * t * (3.0 - 2.0 * t)


def np_smoothstep(edge0, edge1, x):
    diff = edge1 - edge0
    denom = np.where(np.abs(diff) < 1e-6, np.where(diff >= 0, 1e-6, -1e-6), diff)
    t = np.clip((x - edge0) / denom, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def make_pbr_mat(name, color, roughness=0.4, metallic=0.0, coat=0.0, coat_rough=0.03):
    m = bpy.data.materials.new(name)
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1.0)
    b.inputs["Roughness"].default_value = roughness
    b.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in b.inputs:
        b.inputs["Coat Weight"].default_value = coat
    if "Coat Roughness" in b.inputs:
        b.inputs["Coat Roughness"].default_value = coat_rough
    return m


def make_image_from_np(name, arr_rgba, is_srgb=True):
    """Creates a packed Blender image from an (H, W, 4) float32 numpy array [0..1]."""
    h, w, _ = arr_rgba.shape
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True, float_buffer=False)
    img.colorspace_settings.name = "sRGB" if is_srgb else "Non-Color"
    img.pixels.foreach_set(np.clip(arr_rgba, 0.0, 1.0).astype(np.float32).ravel())
    img.pack()
    return img


def make_textured_pbr_mat(
    name,
    albedo_arr,
    normal_arr=None,
    rough_arr=None,
    roughness=0.85,
    normal_strength=1.0,
    coat=0.0,
    coat_rough=0.03,
    specular_ior=0.25,
    sheen=0.0,
    sheen_rough=0.75,
    double_sided=False,
):
    m = bpy.data.materials.new(name)
    m.use_backface_culling = not double_sided
    nt = m.node_tree
    nodes = nt.nodes
    links = nt.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = coat_rough
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular_ior
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = sheen
    if "Sheen Roughness" in bsdf.inputs:
        bsdf.inputs["Sheen Roughness"].default_value = sheen_rough

    tex_col = nodes.new("ShaderNodeTexImage")
    tex_col.image = make_image_from_np(f"{name}_BaseColor", albedo_arr, is_srgb=True)
    links.new(tex_col.outputs["Color"], bsdf.inputs["Base Color"])

    if rough_arr is not None:
        h, w = rough_arr.shape
        orm = np.zeros((h, w, 4), dtype=np.float32)
        orm[:, :, 0] = 1.0
        orm[:, :, 1] = np.clip(rough_arr, 0.02, 1.0)
        orm[:, :, 2] = 0.0
        orm[:, :, 3] = 1.0
        tex_rm = nodes.new("ShaderNodeTexImage")
        tex_rm.image = make_image_from_np(f"{name}_ORM", orm, is_srgb=False)
        sep = nodes.new("ShaderNodeSeparateColor")
        links.new(tex_rm.outputs["Color"], sep.inputs["Color"])
        links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    if normal_arr is not None:
        tex_n = nodes.new("ShaderNodeTexImage")
        tex_n.image = make_image_from_np(f"{name}_Normal", normal_arr, is_srgb=False)
        nmap = nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = normal_strength
        links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
        links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    return m


def height_to_normal_map(height, strength=1.0, wrap_x=True, wrap_y=True):
    """Converts a 2D heightfield (H, W) into an OpenGL tangent-space normal RGBA array."""
    if wrap_x:
        dx = 0.5 * (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1))
    else:
        dx = np.gradient(height, axis=1)
    if wrap_y:
        dy = 0.5 * (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0))
    else:
        dy = np.gradient(height, axis=0)

    nx = -dx * strength
    ny = -dy * strength
    nz = np.ones_like(height, dtype=np.float32)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    nx *= inv_len
    ny *= inv_len
    nz *= inv_len

    out = np.empty((height.shape[0], height.shape[1], 4), dtype=np.float32)
    out[:, :, 0] = nx * 0.5 + 0.5
    out[:, :, 1] = ny * 0.5 + 0.5
    out[:, :, 2] = nz * 0.5 + 0.5
    out[:, :, 3] = 1.0
    return out


def value_noise_2d(u, v, freq_x, freq_y, seed=0):
    """Tileable bilinear value noise on u,v in [0, 1]."""
    rng = np.random.default_rng(seed)
    grid = rng.random((freq_y, freq_x), dtype=np.float32)
    gx = (u * freq_x) % freq_x
    gy = (v * freq_y) % freq_y
    x0 = np.floor(gx).astype(np.int32)
    y0 = np.floor(gy).astype(np.int32)
    x1 = (x0 + 1) % freq_x
    y1 = (y0 + 1) % freq_y
    fx = gx - x0
    fy = gy - y0
    fx = fx * fx * (3.0 - 2.0 * fx)
    fy = fy * fy * (3.0 - 2.0 * fy)
    c00 = grid[y0, x0]
    c10 = grid[y0, x1]
    c01 = grid[y1, x0]
    c11 = grid[y1, x1]
    return (c00 * (1 - fx) + c10 * fx) * (1 - fy) + (c01 * (1 - fx) + c11 * fx) * fy


def voronoi_pebble_2d(u, v, cells_x, cells_y, seed=11):
    """Tileable cellular Voronoi pebble heightfield (smooth rounded dome pebbles + soft crevices)."""
    rng = np.random.default_rng(seed)
    px = rng.uniform(0.15, 0.85, (cells_y, cells_x)).astype(np.float32)
    py = rng.uniform(0.15, 0.85, (cells_y, cells_x)).astype(np.float32)

    gx = u * cells_x
    gy = v * cells_y
    ix = np.floor(gx).astype(np.int32)
    iy = np.floor(gy).astype(np.int32)
    fx = gx - ix
    fy = gy - iy

    d1 = np.full_like(u, 10.0, dtype=np.float32)
    d2 = np.full_like(u, 10.0, dtype=np.float32)
    for dy in (-1, 0, 1):
        ny = (iy + dy) % cells_y
        for dx in (-1, 0, 1):
            nx = (ix + dx) % cells_x
            rx = dx + px[ny, nx] - fx
            ry = dy + py[ny, nx] - fy
            dist = np.sqrt(rx * rx + ry * ry + 1e-8)
            closer = dist < d1
            d2 = np.where(closer, d1, np.minimum(d2, dist))
            d1 = np.where(closer, dist, d1)

    edge = np.clip((d2 - d1) * 2.1, 0.0, 1.0)
    dome = np.sqrt(np.clip(edge, 0.0, 1.0)) * (1.0 - 0.30 * np.clip(d1, 0.0, 1.0))
    return dome, edge


def skin_to_single_bone(obj, arm_obj, bone_name):
    """Skins an accessory mesh 100% to one bone via Armature modifier."""
    obj.parent = arm_obj
    vg = obj.vertex_groups.new(name=bone_name)
    vg.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    mod = obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm_obj


def make_ortho_frame(normal_vec, up_hint=Vector((0.0, 0.0, 1.0))):
    n = normal_vec.normalized()
    u = up_hint.cross(n)
    if u.length < 1e-4:
        u = Vector((1.0, 0.0, 0.0)).cross(n)
    u.normalize()
    v = n.cross(u).normalized()
    return u, v, n


# ==============================================================================
# PROCEDURAL PBR TEXTURE GENERATORS (EYES, EYE-RING, FEET, SINGLE FEATHER)
# ==============================================================================

def create_eye_materials():
    """Creates realistic cockatoo eye, bare periophthalmic eye-ring, and eyelid materials."""
    # 1. Realistic Cockatoo Iris + Pupil + Glossy Cornea (512x512)
    sz = 512
    u = np.linspace(0.0, 1.0, sz, dtype=np.float32)[None, :]
    v = np.linspace(0.0, 1.0, sz, dtype=np.float32)[:, None]
    theta = (1.0 - v) * math.pi  # 0 at cornea center, pi at back of eyeball

    radial_n1 = value_noise_2d(u, v * 0.25, 96, 8, seed=7)
    radial_n2 = value_noise_2d(u, v * 0.5, 48, 12, seed=19)
    fine_crypt = value_noise_2d(u, v, 128, 32, seed=31)
    fibers = 0.55 * radial_n1 + 0.30 * radial_n2 + 0.15 * fine_crypt

    # Pupil (0..0.44 rad), rich deep mahogany-espresso iris (0.44..0.78 rad), dark limbal ring beyond
    pupil_edge = np_smoothstep(0.41, 0.45, theta)
    iris_outer = 1.0 - np_smoothstep(0.73, 0.81, theta)
    iris_mask = pupil_edge * iris_outer

    # Authentic Cacatua galerita dark warm mahogany-umber iris (eyes.jfif!)
    # Very dark soulful eye that gleams with rich deep reddish-brown iris depth in light!
    iris_band = 0.72 + 0.28 * np.sin(np.clip((theta - 0.44) / 0.34, 0.0, 1.0) * math.pi)
    iris_r = (0.088 + 0.115 * fibers) * iris_band
    iris_g = (0.026 + 0.042 * fibers) * iris_band
    iris_b = (0.012 + 0.018 * fibers) * iris_band

    albedo = np.zeros((sz, sz, 4), dtype=np.float32)
    albedo[:, :, 0] = 0.004 + iris_mask * iris_r + (1.0 - iris_outer) * 0.010
    albedo[:, :, 1] = 0.004 + iris_mask * iris_g + (1.0 - iris_outer) * 0.009
    albedo[:, :, 2] = 0.005 + iris_mask * iris_b + (1.0 - iris_outer) * 0.011
    albedo[:, :, 3] = 1.0

    mat_eye = make_textured_pbr_mat(
        "CockatooEyeMat",
        albedo,
        normal_arr=None,
        rough_arr=None,
        roughness=0.016,
        coat=1.0,
        coat_rough=0.01,
        specular_ior=0.78,
    )

    # 2. Powdery Pale Blue-White Bare Periophthalmic Eye-Ring (512x512, matches eyes.jfif!)
    u2 = np.linspace(0.0, 1.0, sz, dtype=np.float32)[None, :]
    v2 = np.linspace(0.0, 1.0, sz, dtype=np.float32)[:, None]
    wrinkle_n = value_noise_2d(u2, v2, 36, 12, seed=41)
    pore_n = value_noise_2d(u2, v2, 120, 48, seed=43)

    concentric = 0.5 + 0.5 * np.sin((v2 * 4.5 + wrinkle_n * 0.40) * 2.0 * math.pi)
    radial_crease = value_noise_2d(u2, v2 * 0.3, 84, 8, seed=47)
    ring_h = (
        0.52 * concentric * np_smoothstep(0.14, 0.28, v2) * (1.0 - np_smoothstep(0.74, 0.94, v2))
        + 0.24 * radial_crease
        + 0.24 * pore_n
    )

    # Crisp dark charcoal-brown inner lash/lid rim hugging the glossy cornea
    inner_dark = 1.0 - np_smoothstep(0.09, 0.21, v2)
    # Soft outer feather transition matching creamy-white face plumage
    outer_white = np_smoothstep(0.72, 0.96, v2)

    shade = 0.92 + 0.08 * ring_h
    r_c = (0.875 * shade) * (1.0 - outer_white) + 0.955 * outer_white
    g_c = (0.892 * shade) * (1.0 - outer_white) + 0.948 * outer_white
    b_c = (0.910 * shade) * (1.0 - outer_white) + 0.930 * outer_white

    ring_albedo = np.empty((sz, sz, 4), dtype=np.float32)
    ring_albedo[:, :, 0] = r_c * (1.0 - inner_dark) + 0.085 * inner_dark
    ring_albedo[:, :, 1] = g_c * (1.0 - inner_dark) + 0.074 * inner_dark
    ring_albedo[:, :, 2] = b_c * (1.0 - inner_dark) + 0.070 * inner_dark
    ring_albedo[:, :, 3] = 1.0

    ring_normal = height_to_normal_map(ring_h, strength=3.0, wrap_x=True, wrap_y=False)
    ring_rough = np.clip(0.84 - 0.05 * ring_h - 0.28 * inner_dark, 0.45, 0.92)

    mat_ring = make_textured_pbr_mat(
        "CockatooEyeRingMat",
        ring_albedo,
        normal_arr=ring_normal,
        rough_arr=ring_rough,
        normal_strength=0.88,
        specular_ior=0.20,
        sheen=0.20,
    )

    # 3. Articulated Bare-Skin Eyelids
    mat_eyelid = make_pbr_mat("CockatooEyelidMat", (0.855, 0.875, 0.895), roughness=0.82)

    return mat_eye, mat_ring, mat_eyelid


def create_foot_materials():
    """
    Creates unified 1K powdery slate-grey cockatoo foot PBR (matched closely to Foot2.jfif
    and foot_snowball-cockatoo.avif) + curved charcoal-black talon PBR.
    """
    sz = 1024
    u = np.linspace(0.0, 1.0, sz, dtype=np.float32)[None, :]
    v = np.linspace(0.0, 1.0, sz, dtype=np.float32)[:, None]

    # Finer, softer organic pebbled reticulate scales (NOT harsh snake-grid!)
    pebble_fine, edge_fine = voronoi_pebble_2d(u, v, 64, 68, seed=101)
    pebble_med, edge_med = voronoi_pebble_2d(u, v, 34, 38, seed=107)
    micro_n = value_noise_2d(u, v, 140, 140, seed=113)
    powder_mottle = value_noise_2d(u, v, 14, 16, seed=127)
    warp_n = value_noise_2d(u, v, 12, 22, seed=131)

    # Top half (v >= 0.5): Toes (organic slightly uneven transverse scutes on dorsal top + pebbled sides/bottom!)
    # Bottom half (v < 0.5): Tarsus & sole pad (fine dusty reticulated pebble skin!)
    dorsal_w = np_smoothstep(0.18, 0.38, u) * (1.0 - np_smoothstep(0.62, 0.82, u))
    is_toe = np_smoothstep(0.47, 0.53, v)

    # Organic uneven transverse scute bands (~15 bands across v in [0.5, 1.0])
    scute_phase = (v - 0.5) * 30.0 + 0.32 * (warp_n - 0.5)
    frac = scute_phase - np.floor(scute_phase)
    # Softly shingled rounded scute band (less sharp black line, more authentic bumpy leathery fold!)
    scute_groove = np_smoothstep(0.0, 0.22, frac) * (1.0 - np_smoothstep(0.82, 1.0, frac))
    scute_ridge = np.power(np.clip(scute_groove, 0.0, 1.0), 0.65)
    # Break scutes with fine pebbled surface grain so they look leathery/organic like Foot2.jfif!
    scute_surface = scute_ridge * (0.72 + 0.28 * pebble_fine)

    toe_h = dorsal_w * (0.82 * scute_surface + 0.18 * micro_n) + (1.0 - dorsal_w) * (
        0.65 * pebble_fine + 0.20 * pebble_med + 0.15 * micro_n
    )
    tarsus_h = 0.56 * pebble_fine + 0.26 * pebble_med + 0.18 * micro_n
    foot_h = is_toe * toe_h + (1.0 - is_toe) * tarsus_h

    # Unified soft dark crevices (consistent value across tarsus AND toes!)
    crev_toe = dorsal_w * (1.0 - scute_groove) * 0.85 + (1.0 - dorsal_w) * (1.0 - np.clip(edge_fine * 1.6, 0.0, 1.0)) * 0.65
    crev_tarsus = (1.0 - np.clip(edge_fine * 1.6, 0.0, 1.0)) * 0.68
    crevice = np.clip(is_toe * crev_toe + (1.0 - is_toe) * crev_tarsus, 0.0, 1.0)

    # Cohesive dusty warm-slate cockatoo foot tone matching Foot2.jfif (#494d52 base, #787e84 chalky dust, #24272b creases)
    powder_dust = np.clip((foot_h - 0.40) * 1.55, 0.0, 1.0) * (0.55 + 0.45 * powder_mottle)
    base_lum = 0.25 + 0.19 * foot_h + 0.16 * powder_dust - 0.13 * crevice
    base_lum = np.clip(base_lum, 0.10, 0.56)

    foot_albedo = np.empty((sz, sz, 4), dtype=np.float32)
    foot_albedo[:, :, 0] = base_lum * 0.98
    foot_albedo[:, :, 1] = base_lum * 0.99
    foot_albedo[:, :, 2] = base_lum * 1.025
    foot_albedo[:, :, 3] = 1.0

    foot_normal = height_to_normal_map(foot_h, strength=7.2, wrap_x=True, wrap_y=False)
    foot_rough = np.clip(0.86 + 0.08 * crevice + 0.04 * powder_dust, 0.82, 0.96)

    mat_foot = make_textured_pbr_mat(
        "CockatooFootMat",
        foot_albedo,
        normal_arr=foot_normal,
        rough_arr=foot_rough,
        normal_strength=1.05,
        specular_ior=0.16,
        sheen=0.18,
        sheen_rough=0.90,
    )

    # Curved Charcoal-Black Keratin Talons (with subtle dusty grey cuticle fade at base)
    csz = 256
    cu = np.linspace(0.0, 1.0, csz, dtype=np.float32)[None, :]
    cv = np.linspace(0.0, 1.0, csz, dtype=np.float32)[:, None]
    grain = value_noise_2d(cu, cv * 0.25, 48, 8, seed=151)
    cuticle = 1.0 - np_smoothstep(0.0, 0.24, cv)
    claw_albedo = np.empty((csz, csz, 4), dtype=np.float32)
    c_lum = 0.032 + 0.020 * grain + 0.20 * cuticle
    claw_albedo[:, :, 0] = c_lum * 0.97
    claw_albedo[:, :, 1] = c_lum * 0.98
    claw_albedo[:, :, 2] = c_lum * 1.02
    claw_albedo[:, :, 3] = 1.0
    claw_normal = height_to_normal_map(grain * 0.35, strength=2.0, wrap_x=True, wrap_y=False)
    claw_rough = np.clip(0.26 + 0.45 * cuticle + 0.08 * grain, 0.22, 0.78)

    mat_claw = make_textured_pbr_mat(
        "CockatooClawMat",
        claw_albedo,
        normal_arr=claw_normal,
        rough_arr=claw_rough,
        normal_strength=0.40,
        coat=0.32,
        coat_rough=0.12,
        specular_ior=0.50,
    )
    return mat_foot, mat_claw


def create_feather_card_material():
    """
    Creates realistic cockatoo feather PBR textures (512x512) matching Cockatoo model .jpg
    and feather 3.jpg:
      - Top/outer vane: silky velvety powdery snow-white with ultra-fine hairline barbs
      - Underside/inner wing & tail vane: luminous pale lemon-sulphur yellow fading smoothly
        to snowy white along the outer tip & edge (signature Cacatua galerita underwing glow!)
    """
    sz = 512
    u = np.linspace(0.0, 1.0, sz, dtype=np.float32)[None, :]
    v = np.linspace(0.0, 1.0, sz, dtype=np.float32)[:, None]

    du = np.abs(u - 0.5) * 2.0
    # Fine tapered central rachis shaft
    shaft_w = 0.020 * (1.0 - 0.78 * v) + 0.0025
    shaft = 1.0 - np_smoothstep(shaft_w * 0.5, shaft_w * 1.5, du)

    # Silky hairline barbs radiating softly at ~26° from shaft (matches feather 3.jpg!)
    barb_coord = v * 190.0 - du * 48.0
    n_warp = value_noise_2d(u, v, 14, 22, seed=211)
    barbs_fine = 0.5 + 0.5 * np.sin((barb_coord + n_warp * 1.1) * 2.0 * math.pi)
    barbs_soft = value_noise_2d(du * 0.5, (barb_coord * 0.03) % 1.0, 8, 64, seed=223)

    vane_arch = np.cos(np.clip(du, 0.0, 1.0) * math.pi * 0.5) * 0.28
    h = vane_arch + 0.24 * shaft + 0.042 * barbs_fine * (1.0 - shaft) + 0.038 * barbs_soft * (1.0 - shaft)

    # Top/outer snowy white feather vane (soft creamy base & gentle overlapping edge shadow)
    root_ao = 0.925 + 0.075 * np_smoothstep(0.0, 0.30, v)
    edge_soft = 0.945 + 0.055 * (1.0 - du * du)
    tip_soft = 0.960 + 0.040 * (1.0 - np_smoothstep(0.84, 1.0, v))
    barb_shade = 0.986 + 0.014 * barbs_fine
    lum = root_ao * edge_soft * tip_soft * barb_shade

    albedo = np.empty((sz, sz, 4), dtype=np.float32)
    albedo[:, :, 0] = np.clip(0.958 * lum, 0.0, 0.982)
    albedo[:, :, 1] = np.clip(0.952 * lum, 0.0, 0.976)
    albedo[:, :, 2] = np.clip(0.935 * lum, 0.0, 0.962)
    albedo[:, :, 3] = 1.0

    normal = height_to_normal_map(h, strength=2.5, wrap_x=False, wrap_y=False)
    rough = np.clip(0.88 - 0.05 * shaft, 0.80, 0.95)

    mat_white = make_textured_pbr_mat(
        "CockatooFeatherCardMat",
        albedo,
        normal_arr=normal,
        rough_arr=rough,
        normal_strength=0.62,
        specular_ior=0.16,
        sheen=0.52,
        sheen_rough=0.78,
        double_sided=True,
    )

    # Luminous pale sulphur-yellow UNDERWING & INNER-WEB feather material (feather 3.jpg!)
    # Rich butter-lemon sulphur glow across base & inner 72% of vane, feathering cleanly into snowy white tip!
    albedo_under = np.empty((sz, sz, 4), dtype=np.float32)
    yellow_w = (1.0 - np_smoothstep(0.56, 0.92, v)) * (0.45 + 0.55 * (1.0 - np_smoothstep(0.35, 0.92, du)))
    yellow_w = np.clip(yellow_w * (1.0 - 0.65 * shaft), 0.0, 1.0)
    # Luminous pale sulphur yellow (#fdf397) blending cleanly to snowy white (#f6f4ee)
    albedo_under[:, :, 0] = np.clip((0.960 * (1.0 - yellow_w) + 0.992 * yellow_w) * lum, 0.0, 0.995)
    albedo_under[:, :, 1] = np.clip((0.954 * (1.0 - yellow_w) + 0.942 * yellow_w) * lum, 0.0, 0.985)
    albedo_under[:, :, 2] = np.clip((0.936 * (1.0 - yellow_w) + 0.480 * yellow_w) * lum, 0.0, 0.965)
    albedo_under[:, :, 3] = 1.0

    mat_underwing = make_textured_pbr_mat(
        "CockatooUnderwingYellowMat",
        albedo_under,
        normal_arr=normal,
        rough_arr=rough,
        normal_strength=0.62,
        specular_ior=0.18,
        sheen=0.55,
        sheen_rough=0.76,
        double_sided=True,
    )

    # Tail feather variant: snowy white upper web with soft butter-yellow inner-web glow (Cockatoo model .jpg & feather 3.jpg!)
    albedo_tail = np.empty((sz, sz, 4), dtype=np.float32)
    tail_yw = (1.0 - np_smoothstep(0.62, 0.94, v)) * (1.0 - np_smoothstep(0.22, 0.88, du)) * 0.62
    albedo_tail[:, :, 0] = np.clip((0.958 * (1.0 - tail_yw) + 0.990 * tail_yw) * lum, 0.0, 0.992)
    albedo_tail[:, :, 1] = np.clip((0.952 * (1.0 - tail_yw) + 0.945 * tail_yw) * lum, 0.0, 0.982)
    albedo_tail[:, :, 2] = np.clip((0.935 * (1.0 - tail_yw) + 0.520 * tail_yw) * lum, 0.0, 0.960)
    albedo_tail[:, :, 3] = 1.0

    mat_tail = make_textured_pbr_mat(
        "CockatooTailFeatherMat",
        albedo_tail,
        normal_arr=normal,
        rough_arr=rough,
        normal_strength=0.62,
        specular_ior=0.16,
        sheen=0.52,
        sheen_rough=0.78,
        double_sided=True,
    )
    return mat_white, mat_underwing, mat_tail


# ==============================================================================
# 3D-PROJECTED 2K VELVETY ANATOMICAL PLUMAGE SYNTHESIS ON COCKATOO BODY
# ==============================================================================

def rasterize_mesh_to_uv(me, w, h):
    """Rasterizes all mesh triangles into (H, W) UV buffers for seamless 3D feather projection."""
    pos_map = np.zeros((h, w, 3), dtype=np.float32)
    nrm_map = np.zeros((h, w, 3), dtype=np.float32)
    tan_map = np.zeros((h, w, 3), dtype=np.float32)
    bit_map = np.zeros((h, w, 3), dtype=np.float32)
    mask = np.zeros((h, w), dtype=bool)

    uv_layer = me.uv_layers.active.data
    verts = me.vertices
    loops = me.loops

    for poly in me.polygons:
        lis = poly.loop_indices
        n_l = len(lis)
        for k in range(1, n_l - 1):
            l0, l1, l2 = lis[0], lis[k], lis[k + 1]
            u0, v0 = uv_layer[l0].uv.x * (w - 1), uv_layer[l0].uv.y * (h - 1)
            u1, v1 = uv_layer[l1].uv.x * (w - 1), uv_layer[l1].uv.y * (h - 1)
            u2, v2 = uv_layer[l2].uv.x * (w - 1), uv_layer[l2].uv.y * (h - 1)

            x0 = max(0, int(math.floor(min(u0, u1, u2))))
            x1 = min(w - 1, int(math.ceil(max(u0, u1, u2))))
            y0 = max(0, int(math.floor(min(v0, v1, v2))))
            y1 = min(h - 1, int(math.ceil(max(v0, v1, v2))))
            if x1 < x0 or y1 < y0:
                continue

            denom = (v1 - v2) * (u0 - u2) + (u2 - u1) * (v0 - v2)
            if abs(denom) < 1e-8:
                continue
            inv_d = 1.0 / denom

            vi0, vi1, vi2 = loops[l0].vertex_index, loops[l1].vertex_index, loops[l2].vertex_index
            p0, p1, p2 = verts[vi0].co, verts[vi1].co, verts[vi2].co
            n0, n1, n2 = verts[vi0].normal, verts[vi1].normal, verts[vi2].normal

            du1 = uv_layer[l1].uv.x - uv_layer[l0].uv.x
            dv1 = uv_layer[l1].uv.y - uv_layer[l0].uv.y
            du2 = uv_layer[l2].uv.x - uv_layer[l0].uv.x
            dv2 = uv_layer[l2].uv.y - uv_layer[l0].uv.y
            det_uv = du1 * dv2 - du2 * dv1
            if abs(det_uv) > 1e-10:
                inv_uv = 1.0 / det_uv
                e1 = p1 - p0
                e2 = p2 - p0
                T = (e1 * dv2 - e2 * dv1) * inv_uv
                B = (e2 * du1 - e1 * du2) * inv_uv
                if T.length > 1e-8:
                    T.normalize()
                if B.length > 1e-8:
                    B.normalize()
            else:
                T = Vector((1.0, 0.0, 0.0))
                B = Vector((0.0, 1.0, 0.0))

            xs = np.arange(x0, x1 + 1, dtype=np.float32)[None, :] + 0.5
            ys = np.arange(y0, y1 + 1, dtype=np.float32)[:, None] + 0.5

            w0 = ((v1 - v2) * (xs - u2) + (u2 - u1) * (ys - v2)) * inv_d
            w1 = ((v2 - v0) * (xs - u2) + (u0 - u2) * (ys - v2)) * inv_d
            w2 = 1.0 - w0 - w1

            inside = (w0 >= -0.02) & (w1 >= -0.02) & (w2 >= -0.02)
            if not np.any(inside):
                continue

            sub_m = mask[y0 : y1 + 1, x0 : x1 + 1]
            sub_p = pos_map[y0 : y1 + 1, x0 : x1 + 1]
            sub_n = nrm_map[y0 : y1 + 1, x0 : x1 + 1]
            sub_t = tan_map[y0 : y1 + 1, x0 : x1 + 1]
            sub_b = bit_map[y0 : y1 + 1, x0 : x1 + 1]

            sub_m[inside] = True
            iw0, iw1, iw2 = w0[inside], w1[inside], w2[inside]

            sub_p[inside, 0] = iw0 * p0.x + iw1 * p1.x + iw2 * p2.x
            sub_p[inside, 1] = iw0 * p0.y + iw1 * p1.y + iw2 * p2.y
            sub_p[inside, 2] = iw0 * p0.z + iw1 * p1.z + iw2 * p2.z

            nx = iw0 * n0.x + iw1 * n1.x + iw2 * n2.x
            ny = iw0 * n0.y + iw1 * n1.y + iw2 * n2.y
            nz = iw0 * n0.z + iw1 * n1.z + iw2 * n2.z
            nl = np.sqrt(nx * nx + ny * ny + nz * nz + 1e-10)
            sub_n[inside, 0] = nx / nl
            sub_n[inside, 1] = ny / nl
            sub_n[inside, 2] = nz / nl

            sub_t[inside, 0], sub_t[inside, 1], sub_t[inside, 2] = T.x, T.y, T.z
            sub_b[inside, 0], sub_b[inside, 1], sub_b[inside, 2] = B.x, B.y, B.z

    cur_mask = mask.copy()
    for _ in range(4):
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            shifted_m = np.roll(cur_mask, (dy, dx), axis=(0, 1))
            fill = (~cur_mask) & shifted_m
            if np.any(fill):
                for arr in (pos_map, nrm_map, tan_map, bit_map):
                    arr[fill] = np.roll(arr, (dy, dx), axis=(0, 1))[fill]
                cur_mask[fill] = True

    return pos_map, nrm_map, tan_map, bit_map, cur_mask


def eval_soft_feathers(s_across, t_along, scale_s, scale_t, roundness=0.40, fluff=0.65, barb_amp=0.025):
    """
    Evaluates SOFT, PILLOWY, ORGANIC overlapping rounded cockatoo feathers (matching eyes.jfif
    and feather texture.jfif — NO harsh triangular scales, NO loud corduroy stripes!).
    """
    def _eval(sa, ta):
        # Smooth organic low-frequency domain warp so feather rows flow naturally, never grid-like!
        w_s = 0.09 * np.sin(sa * scale_s * 1.3 + ta * scale_t * 0.7) + 0.05 * np.cos(ta * scale_t * 1.9)
        w_t = 0.08 * np.cos(sa * scale_s * 1.7 - ta * scale_t * 0.9)

        def _layer(off_u, off_v, seed_a, seed_b):
            u = (sa + w_s / max(1.0, scale_s)) * scale_s + off_u
            v = (ta + w_t / max(1.0, scale_t)) * scale_t + off_v
            col = np.floor(u)
            row = np.floor(v)
            hsh = np.sin(col * seed_a + row * seed_b) * 43758.5453
            jit = (hsh - np.floor(hsh)) - 0.5
            hsh2 = np.sin(col * (seed_a + 13.7) + row * (seed_b - 9.3)) * 28471.13
            jit2 = (hsh2 - np.floor(hsh2)) - 0.5

            fu = (u - col) * 2.0 - 1.0 + jit * 0.22
            fv = (v - row) + jit2 * 0.14

            # Broad, softly rounded semicircle/pillow feather tip (NOT sharp pointed triangle!)
            tip_y = 0.96 - roundness * (fu * fu) - 0.10 * (fu * fu * fu * fu)
            # Soft downy edge falloff
            in_m = np_smoothstep(tip_y + 0.12, tip_y - 0.16, fv) * np_smoothstep(-0.10, 0.22, fv)
            # Soft pillowy dome height across each feather + ultra-subtle whisper-soft down barbs
            prog = np.clip(fv / np.maximum(0.30, tip_y), 0.0, 1.0)
            pillow = np.sin(prog * math.pi * 0.78) * (1.0 - 0.35 * np.clip(fu * fu, 0.0, 1.0))
            # Whisper-fine high-frequency silky down (very tiny amplitude!)
            barbs = 0.5 + 0.5 * np.sin((fv * 52.0 - np.abs(fu) * 20.0) * math.pi)
            h_l = in_m * (0.28 + 0.62 * pillow * fluff + barb_amp * barbs)
            # Soft, airy ambient occlusion tucked gently beneath the curved tip!
            rim = np.exp(-((fv - tip_y - 0.04) ** 2) / 0.022) * np_smoothstep(1.10, 0.55, np.abs(fu))
            return h_l, rim, in_m

        h_a, r_a, in_a = _layer(0.0, 0.0, 12.9898, 78.233)
        h_b, r_b, in_b = _layer(0.5, 0.5, 19.193, 61.711)

        # Smooth-max blend so overlapping feathers transition like real downy plumes!
        h = np.maximum(h_a, h_b)
        ao = np.clip(np.maximum(r_a * (1.0 - 0.55 * in_a), r_b * (1.0 - 0.55 * in_b)), 0.0, 1.0)
        return h, ao

    eps_s = 0.015 / max(1.0, scale_s)
    eps_t = 0.015 / max(1.0, scale_t)
    h0, ao = _eval(s_across, t_along)
    hs, _ = _eval(s_across + eps_s, t_along)
    ht, _ = _eval(s_across, t_along + eps_t)
    dH_ds = (hs - h0) / eps_s
    dH_dt = (ht - h0) / eps_t
    return h0, ao, dH_ds, dH_dt


def synthesize_body_plumage_maps(me, base_px, rm_px, norm_px, eye_L_surf, eye_R_surf):
    """
    Synthesizes realistic, velvety, powder-down 2048x2048 cockatoo plumage PBR maps:
      - Zero smudges on wings or around eyes
      - Soft pillowy scalloped chest/neck feathers (eyes.jfif)
      - Broad smooth overlapping wing covert flow (feather texture.jfif)
      - Ultra-fine velvety face/head down + pale lemon-yellow cheek ear-patch blush
      - Vivid sulphur-yellow crest & textured dark charcoal keratin beak
      - Zero poles on back/spine!
    """
    bh, bw, _ = base_px.shape
    print(f"Rasterizing {len(me.polygons)} polys into {bw}x{bh} UV space for velvety 3D feather synthesis...")
    pos_map, nrm_map, tan_map, bit_map, uv_mask = rasterize_mesh_to_uv(me, bw, bh)

    px = pos_map[:, :, 0]
    py = pos_map[:, :, 1]
    pz = pos_map[:, :, 2]
    nz = nrm_map[:, :, 2]

    r0, g0, b0 = base_px[:, :, 0].copy(), base_px[:, :, 1].copy(), base_px[:, :, 2].copy()
    lum0 = 0.30 * r0 + 0.59 * g0 + 0.11 * b0

    # --- 1. ANATOMICAL MASKS ---
    # Beak: strictly front hooked beak, tapering cleanly above z=1.82 so old eye smudges are NEVER kept!
    max_beak_x = 0.118 - 0.034 * np_smoothstep(1.80, 1.94, pz)
    beak_spatial = (
        (1.0 - np_smoothstep(max_beak_x - 0.025, max_beak_x + 0.015, np.abs(px)))
        * (1.0 - np_smoothstep(-1.07, -1.00, py))
        * np_smoothstep(1.58, 1.66, pz)
        * (1.0 - np_smoothstep(1.92, 1.98, pz))
    )
    beak_mask = np.clip(beak_spatial * np_smoothstep(0.62, 0.42, lum0), 0.0, 1.0)
    beak_core = (
        (1.0 - np_smoothstep(0.068, 0.095, np.abs(px)))
        * (1.0 - np_smoothstep(-1.11, -1.04, py))
        * np_smoothstep(1.62, 1.68, pz)
        * (1.0 - np_smoothstep(1.89, 1.95, pz))
    )
    beak_mask = np.maximum(beak_mask, beak_core * np_smoothstep(0.72, 0.45, lum0))

    # Sulphur-yellow crest plumes
    not_rump = 1.0 - (np_smoothstep(0.05, 0.25, py) * (1.0 - np_smoothstep(1.30, 1.55, pz)))
    already_yellow = (
        np_smoothstep(0.08, 0.16, r0 - b0)
        * np_smoothstep(0.28, 0.45, r0)
        * np_smoothstep(1.98, 2.12, pz)
        * not_rump
    )
    tip_halo = (
        np_smoothstep(2.20, 2.30, pz)
        * np_smoothstep(-1.35, -1.18, py)
        * (1.0 - np_smoothstep(0.76, 0.88, lum0))
        * np_smoothstep(0.15, 0.30, lum0)
    )
    crest_yellow = np.clip(np.maximum(already_yellow, tip_halo), 0.0, 1.0)

    # Erase ALL old dark Tripo eye smudges around & in front of BOTH eye sockets (lores)!
    d_eye_L = np.sqrt((px - eye_L_surf.x) ** 2 + (py - eye_L_surf.y) ** 2 + (pz - eye_L_surf.z) ** 2)
    d_eye_R = np.sqrt((px - eye_R_surf.x) ** 2 + (py - eye_R_surf.y) ** 2 + (pz - eye_R_surf.z) ** 2)
    d_lore_L = np.sqrt((px - (eye_L_surf.x - 0.045)) ** 2 + (py - (eye_L_surf.y - 0.055)) ** 2 + (pz - (eye_L_surf.z - 0.015)) ** 2)
    d_lore_R = np.sqrt((px - (eye_R_surf.x + 0.045)) ** 2 + (py - (eye_R_surf.y - 0.055)) ** 2 + (pz - (eye_R_surf.z - 0.015)) ** 2)
    near_eye = np.maximum(
        np.maximum(1.0 - np_smoothstep(0.06, 0.17, d_eye_L), 1.0 - np_smoothstep(0.06, 0.17, d_eye_R)),
        np.maximum(1.0 - np_smoothstep(0.05, 0.12, d_lore_L), 1.0 - np_smoothstep(0.05, 0.12, d_lore_R)),
    )
    near_eye *= (1.0 - beak_mask)

    # Plumage zones
    head_w = np_smoothstep(1.62, 1.84, pz) * (1.0 - crest_yellow)
    wing_w = (
        np_smoothstep(0.22, 0.36, np.abs(px))
        * np_smoothstep(0.55, 0.72, pz)
        * (1.0 - np_smoothstep(1.36, 1.56, pz))
        * np_smoothstep(-0.46, -0.16, py)
    )
    tail_w = np_smoothstep(0.54, 0.74, py) * (1.0 - np_smoothstep(0.88, 1.06, pz))
    body_w = np.clip(1.0 - np.maximum(np.maximum(head_w, wing_w), np.maximum(tail_w, crest_yellow)), 0.0, 1.0)

    # --- 2. SILKY DOWNY ANATOMICAL PLUMAGE FIELDS (MATCHING Cockatoo model .jpg & feather 3.jpg!) ---
    # A. Chest / Breast / Back / Neck: soft silky flowing downy feather tufts (NOT uniform fish-scale grid!)
    s_body = px * 1.18 + np.where(px >= 0.0, 1.0, -1.0) * 0.22 * np.maximum(0.0, py + 0.3)
    t_body = -pz + 0.28 * py
    h_body, ao_body, dHs_body, dHt_body = eval_soft_feathers(
        s_body, t_body, scale_s=5.8, scale_t=6.2, roundness=0.28, fluff=0.52, barb_amp=0.014
    )
    # Add silky longitudinal downy tuft waves along breast/neck (authentic fluffy contour plumage in Cockatoo model .jpg!)
    tuft_wave = (
        0.55 * np.sin(s_body * 18.0 + 1.4 * np.sin(t_body * 4.5))
        + 0.45 * np.sin(s_body * 33.0 - 0.9 * np.cos(t_body * 7.2))
    )
    # Gentle natural breastbone center contour cleft (very visible in Cockatoo model .jpg!)
    chest_cleft = np.exp(-((px / 0.055) ** 2)) * np_smoothstep(0.70, 1.05, pz) * (1.0 - np_smoothstep(1.38, 1.56, pz)) * (1.0 - np_smoothstep(-0.35, 0.05, py))
    h_body = 0.55 * h_body + 0.25 * (0.5 + 0.5 * tuft_wave) + 0.20 - 0.18 * chest_cleft
    ao_body = np.clip(ao_body * 0.42 + 0.16 * (1.0 - (0.5 + 0.5 * tuft_wave)) + 0.22 * chest_cleft, 0.0, 1.0)

    # B. Wings: Long, sleek, broad overlapping covert & flight-feather flow (feather texture.jfif & Cockatoo model .jpg!)
    t_wing = 0.82 * py - 0.57 * pz
    s_wing = 0.57 * py + 0.82 * pz + 0.22 * np.abs(px)
    h_wing, ao_wing, dHs_wing, dHt_wing = eval_soft_feathers(
        s_wing, t_wing, scale_s=4.8, scale_t=3.6, roundness=0.38, fluff=0.72, barb_amp=0.020
    )

    # C. Head & Face: Ultra-soft powdery velvet down (ZERO visible scales on head/cheeks!)
    s_head = px * 1.15
    t_head = -pz * 0.82 + 0.56 * (py + 0.85)
    h_head, ao_head, dHs_head, dHt_head = eval_soft_feathers(
        s_head, t_head, scale_s=26.0, scale_t=24.0, roundness=0.30, fluff=0.32, barb_amp=0.010
    )

    # D. Tail: Long sleek parallel overlapping feathers
    s_tail = px
    t_tail = py
    h_tail, ao_tail, dHs_tail, dHt_tail = eval_soft_feathers(
        s_tail, t_tail, scale_s=6.5, scale_t=2.0, roundness=0.40, fluff=0.68, barb_amp=0.022
    )

    # E. Crest: Fine silky longitudinal plume striations
    crest_barbs = 0.5 + 0.5 * np.sin((px * 115.0 + py * 80.0) * math.pi)
    h_crest = 0.30 * crest_barbs

    w_sum = body_w + wing_w + head_w + tail_w + crest_yellow + 1e-5
    f_h = (body_w * h_body + wing_w * h_wing + head_w * h_head + tail_w * h_tail + crest_yellow * h_crest) / w_sum
    # Airy soft downy crevices — silky & fluffy like real Cacatua galerita in Cockatoo model .jpg!
    f_ao = (body_w * ao_body * 0.62 + wing_w * ao_wing * 0.78 + head_w * ao_head * 0.16 + tail_w * ao_tail * 0.72) / w_sum

    # --- 3. DELICATE VELVETY 3D GRADIENT -> TANGENT-SPACE NORMAL MAP ---
    sgn_x = np.where(px >= 0.0, 1.0, -1.0)
    gx_b = dHs_body * 1.18 * 0.55 + np.cos(s_body * 18.0 + 1.4 * np.sin(t_body * 4.5)) * 2.2
    gy_b = (dHs_body * 0.22 * sgn_x * (py > -0.3) + dHt_body * 0.28) * 0.55
    gz_b = dHt_body * (-1.0) * 0.55

    gx_w = dHs_wing * 0.22 * sgn_x
    gy_w = dHs_wing * 0.60 + dHt_wing * 0.80
    gz_w = dHs_wing * 0.80 + dHt_wing * (-0.60)

    gx_h = dHs_head * 1.15
    gy_h = dHt_head * 0.56
    gz_h = dHt_head * (-0.82)

    gx_t = dHs_tail
    gy_t = dHt_tail
    gz_t = np.zeros_like(gx_t)

    # Soft silky normal amplitude (downy & natural, zero harsh embossed plastic!)
    g_x = (body_w * gx_b * 0.015 + wing_w * gx_w * 0.028 + head_w * gx_h * 0.005 + tail_w * gx_t * 0.024) / w_sum
    g_y = (body_w * gy_b * 0.015 + wing_w * gy_w * 0.028 + head_w * gy_h * 0.005 + tail_w * gy_t * 0.024) / w_sum
    g_z = (body_w * gz_b * 0.015 + wing_w * gz_w * 0.028 + head_w * gz_h * 0.005 + tail_w * gz_t * 0.024) / w_sum

    # Longitudinal keratin grain on beak
    beak_grain = np.cos((px * 140.0 + np.sin(pz * 35.0) * 1.2) * math.pi) * 0.16
    plumage_m = (1.0 - beak_mask) * (1.0 - crest_yellow * 0.65)
    g_x = g_x * plumage_m + beak_mask * beak_grain * 0.45
    g_y = g_y * plumage_m
    g_z = g_z * plumage_m

    dH_dT = np.clip(g_x * tan_map[:, :, 0] + g_y * tan_map[:, :, 1] + g_z * tan_map[:, :, 2], -0.55, 0.55)
    dH_dB = np.clip(g_x * bit_map[:, :, 0] + g_y * bit_map[:, :, 1] + g_z * bit_map[:, :, 2], -0.55, 0.55)

    # Blend smoothly with Tripo's macro normals (zeroing noisy eye-socket normal lumps!)
    t_nx = (norm_px[:, :, 0] * 2.0 - 1.0) * (1.0 - 0.90 * near_eye)
    t_ny = (norm_px[:, :, 1] * 2.0 - 1.0) * (1.0 - 0.90 * near_eye)
    t_nz = np.maximum(0.30, norm_px[:, :, 2] * 2.0 - 1.0)

    comb_nx = t_nx * 0.40 - dH_dT * 0.72
    comb_ny = t_ny * 0.40 - dH_dB * 0.72
    comb_nz = t_nz
    inv_nl = 1.0 / np.sqrt(comb_nx * comb_nx + comb_ny * comb_ny + comb_nz * comb_nz + 1e-8)
    new_norm = np.empty_like(norm_px)
    new_norm[:, :, 0] = np.clip((comb_nx * inv_nl) * 0.5 + 0.5, 0.0, 1.0)
    new_norm[:, :, 1] = np.clip((comb_ny * inv_nl) * 0.5 + 0.5, 0.0, 1.0)
    new_norm[:, :, 2] = np.clip((comb_nz * inv_nl) * 0.5 + 0.5, 0.0, 1.0)
    new_norm[:, :, 3] = 1.0

    # --- 4. SOFT SNOWY POWDER-DOWN ALBEDO (ZERO SMUDGES, WARM CREAMY DEPTH, CHEEK BLUSH!) ---
    macro_ao = np.clip(lum0, 0.84, 0.99)
    # Clean away stray wing-front dark smudge & old eye smudges completely
    wing_front_smudge = np_smoothstep(0.22, 0.34, np.abs(px)) * (1.0 - np_smoothstep(-0.38, -0.06, py))
    clean_override = np.clip(np.maximum(near_eye, wing_front_smudge), 0.0, 1.0)
    macro_ao = macro_ao * (1.0 - clean_override) + 0.955 * clean_override

    # Delicate pillowy feather shading (soft 5-6% warm ivory crevices — looks fluffy, NOT graphic!)
    feather_shade = macro_ao * (0.968 + 0.032 * f_h - 0.058 * f_ao)
    white_r = np.clip(0.974 * feather_shade, 0.0, 0.986)
    white_g = np.clip(0.966 * feather_shade - 0.008 * f_ao, 0.0, 0.980)
    white_b = np.clip(0.946 * feather_shade - 0.018 * f_ao, 0.0, 0.964)

    # Signature Sulphur-Crested Cockatoo soft pale lemon-yellow ear-patch blush on cheeks (eyes.jfif!)
    d_cheek_L = np.sqrt(((px - 0.205) / 0.085) ** 2 + ((py + 0.89) / 0.12) ** 2 + ((pz - 1.84) / 0.10) ** 2)
    d_cheek_R = np.sqrt(((px + 0.205) / 0.085) ** 2 + ((py + 0.89) / 0.12) ** 2 + ((pz - 1.84) / 0.10) ** 2)
    cheek_blush = np.maximum(np.exp(-d_cheek_L * d_cheek_L * 1.5), np.exp(-d_cheek_R * d_cheek_R * 1.5))
    cheek_blush *= (1.0 - beak_mask) * (1.0 - near_eye) * 0.32
    white_r = np.clip(white_r + cheek_blush * 0.025, 0.0, 0.99)
    white_g = np.clip(white_g + cheek_blush * 0.010, 0.0, 0.985)
    white_b = np.clip(white_b - cheek_blush * 0.28, 0.0, 0.96)

    # Subtle luminous pale lemon-sulphur glow under the wing edge & under the tail
    # (exact Cacatua galerita signature from Cockatoo model .jpg & feather 3.jpg!)
    under_tail = tail_w * np_smoothstep(0.15, -0.35, nz) * 0.55
    under_wing = (
        wing_w
        * (1.0 - np_smoothstep(0.60, 0.92, pz))
        * np_smoothstep(0.12, -0.35, nz)
        * 0.52
    )
    under_yellow = np.clip(np.maximum(under_tail, under_wing), 0.0, 0.68)
    white_r = np.clip(white_r + under_yellow * 0.03, 0.0, 0.992)
    white_g = np.clip(white_g - under_yellow * 0.01, 0.0, 0.985)
    white_b = np.clip(white_b - under_yellow * 0.44, 0.0, 0.96)

    # Vivid sulphur-yellow crest plumes
    crest_luma = np.clip(lum0, 0.56, 1.0)
    crest_shade = (0.78 + 0.22 * ((crest_luma - 0.56) / 0.44)) * (0.94 + 0.06 * crest_barbs)
    y_r = np.clip(1.00 * crest_shade, 0.0, 1.0)
    y_g = np.clip(0.84 * crest_shade, 0.0, 0.94)
    y_b = np.clip(0.025 * crest_shade, 0.0, 0.06)

    # Authentic charcoal-slate powdery keratin beak (eyes.jfif!)
    beak_striation = 0.5 + 0.5 * np.sin((px * 155.0 + pz * 24.0) * math.pi)
    beak_bloom = np_smoothstep(1.74, 1.92, pz) * (1.0 - np_smoothstep(0.03, 0.10, np.abs(px))) * 0.10
    beak_lum = np.clip(lum0 * 0.65 + 0.055 + 0.032 * beak_striation + beak_bloom, 0.04, 0.34)
    bk_r, bk_g, bk_b = beak_lum * 0.95, beak_lum * 0.98, beak_lum * 1.05

    new_base = np.empty_like(base_px)
    comp_r = white_r * (1.0 - crest_yellow) + y_r * crest_yellow
    comp_g = white_g * (1.0 - crest_yellow) + y_g * crest_yellow
    comp_b = white_b * (1.0 - crest_yellow) + y_b * crest_yellow

    new_base[:, :, 0] = comp_r * (1.0 - beak_mask) + bk_r * beak_mask
    new_base[:, :, 1] = comp_g * (1.0 - beak_mask) + bk_g * beak_mask
    new_base[:, :, 2] = comp_b * (1.0 - beak_mask) + bk_b * beak_mask
    new_base[:, :, 3] = 1.0

    # --- 5. VELVETY POWDER-DOWN ROUGHNESS ---
    new_rm = rm_px.copy()
    new_rm[:, :, 0] = 1.0
    new_rm[:, :, 2] = 0.0
    feather_rough = np.clip(0.88 + 0.06 * f_ao - 0.02 * f_h, 0.84, 0.96)
    beak_rough = np.clip(0.38 + 0.14 * beak_bloom + 0.05 * beak_striation, 0.32, 0.56)
    new_rm[:, :, 1] = feather_rough * (1.0 - beak_mask) + beak_rough * beak_mask
    new_rm[:, :, 3] = 1.0

    return new_base, new_rm, new_norm


# ==============================================================================
# 3D HERO GEOMETRY BUILDERS (EYES, ZYGODACTYL FEET, SURFACE-CONFORMED FEATHERS)
# ==============================================================================

def build_hero_eyes(arm_obj, eye_L_surf, eye_R_surf, eye_L_dir, eye_R_dir, mat_eye, mat_ring, mat_eyelid):
    """Builds periophthalmic bare eye-rings, layered anatomical eyeballs, and blinking eyelids."""
    eye_r = 0.0445
    eye_centers = {}

    for side, s_name, surf, edir in [
        (1, "L", eye_L_surf, eye_L_dir),
        (-1, "R", eye_R_surf, eye_R_dir),
    ]:
        u_ax, v_ax, n_ax = make_ortho_frame(edir, Vector((0.0, 0.0, 1.0)))
        if v_ax.z < 0:
            v_ax = -v_ax
            u_ax = -u_ax

        # Seat eyeball snugly inside the raised bare eye-ring collar
        epos = surf - n_ax * 0.014
        eye_centers[s_name] = epos

        # 1. SCULPTED PERIOPHTHALMIC BARE EYE-RING (skinned to Head)
        # Compact, realistic proportion matching eyes.jfif!
        profile = [
            (0.036, -0.010, 0.00),  # inner tuck behind cornea
            (0.039, 0.002, 0.11),   # dark inner lash margin hugging eyeball
            (0.043, 0.011, 0.24),   # inner rim crest
            (0.049, 0.0145, 0.40),  # raised fleshy bare-skin cushion peak
            (0.055, 0.0128, 0.55),  # subtle concentric wrinkle trough
            (0.060, 0.0132, 0.67),  # secondary outer bare-skin ring
            (0.067, 0.005, 0.80),   # smooth slope into face
            (0.074, -0.007, 0.93),  # outer skirt tucked cleanly under facial feathers
            (0.079, -0.016, 1.00),
        ]
        n_seg = 40
        bm = bmesh.new()
        uv_layer = bm.loops.layers.uv.new("UVMap")
        rings = []
        for rad, n_off, v_uv in profile:
            ring_verts = []
            for i in range(n_seg):
                ang = (i / n_seg) * 2.0 * math.pi
                cu = math.cos(ang) * rad * 1.04
                cv = math.sin(ang) * rad * 0.97
                skull_curve = -(rad * rad) * 1.65
                pos = surf + u_ax * cu + v_ax * cv + n_ax * (n_off + skull_curve)
                ring_verts.append(bm.verts.new(pos))
            rings.append((ring_verts, v_uv))

        for r_i in range(len(rings) - 1):
            r0, v0 = rings[r_i]
            r1, v1 = rings[r_i + 1]
            for i in range(n_seg):
                inext = (i + 1) % n_seg
                f = bm.faces.new((r0[i], r0[inext], r1[inext], r1[i]))
                f.smooth = True
                u0 = i / n_seg
                u1 = (i + 1) / n_seg
                for loop, uv_val in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                    loop[uv_layer].uv = uv_val

        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        ring_me = bpy.data.meshes.new(f"EyeRing_{s_name}_Mesh")
        bm.to_mesh(ring_me)
        bm.free()
        ring_me.materials.append(mat_ring)
        ring_obj = bpy.data.objects.new(f"EyeRing_{s_name}", ring_me)
        bpy.context.scene.collection.objects.link(ring_obj)
        skin_to_single_bone(ring_obj, arm_obj, "Head")

        # 2. LAYERED ANATOMICAL EYEBALL (pole aligned strictly to optical axis n_ax + corneal bulge!)
        bm = bmesh.new()
        uv_layer = bm.loops.layers.uv.new("UVMap")
        u_segs, v_segs = 32, 22
        sphere_rings = []
        for j in range(v_segs + 1):
            frac = j / v_segs
            theta = frac * math.pi
            cornea_bulge = 0.0040 * (1.0 - smoothstep(0.0, 0.72, theta)) ** 1.5
            r_cur = eye_r + cornea_bulge
            ring_v = []
            sin_t, cos_t = math.sin(theta), math.cos(theta)
            for i in range(u_segs):
                phi = (i / u_segs) * 2.0 * math.pi
                local_dir = n_ax * cos_t + (u_ax * math.cos(phi) + v_ax * math.sin(phi)) * sin_t
                ring_v.append(bm.verts.new(epos + local_dir * r_cur))
            sphere_rings.append((ring_v, 1.0 - frac))

        for j in range(v_segs):
            r0, v0 = sphere_rings[j]
            r1, v1 = sphere_rings[j + 1]
            for i in range(u_segs):
                inext = (i + 1) % u_segs
                f = bm.faces.new((r0[i], r1[i], r1[inext], r0[inext]))
                f.smooth = True
                u0, u1 = i / u_segs, (i + 1) / u_segs
                for loop, uv_val in zip(f.loops, [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]):
                    loop[uv_layer].uv = uv_val

        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        eye_me = bpy.data.meshes.new(f"Eyeball_{s_name}_Mesh")
        bm.to_mesh(eye_me)
        bm.free()
        eye_me.materials.append(mat_eye)
        eye_obj = bpy.data.objects.new(f"Eyeball_{s_name}", eye_me)
        bpy.context.scene.collection.objects.link(eye_obj)
        skin_to_single_bone(eye_obj, arm_obj, f"Eye_{s_name}")

        # 3. ARTICULATED UPPER & LOWER EYELIDS
        for is_upper in [True, False]:
            bm = bmesh.new()
            bmesh.ops.create_uvsphere(bm, u_segments=22, v_segments=14, radius=eye_r * 1.09)
            to_del = [v for v in bm.verts if (v.co.z < -0.002 if is_upper else v.co.z > 0.002)]
            bmesh.ops.delete(bm, geom=to_del, context="VERTS")
            bmesh.ops.scale(bm, vec=(0.84, 0.84, 0.84), verts=bm.verts)
            for v in bm.verts:
                v.co += epos
            lid_me = bpy.data.meshes.new(f"Eyelid{'Up' if is_upper else 'Lo'}_{s_name}_Mesh")
            bm.to_mesh(lid_me)
            bm.free()
            for p in lid_me.polygons:
                p.use_smooth = True
            lid_me.materials.append(mat_eyelid)
            lid_obj = bpy.data.objects.new(f"Eyelid{'Up' if is_upper else 'Lo'}_{s_name}", lid_me)
            bpy.context.scene.collection.objects.link(lid_obj)
            skin_to_single_bone(lid_obj, arm_obj, f"Eyelid{'Up' if is_upper else 'Lo'}_{s_name}")

    return eye_centers["L"], eye_centers["R"]


def add_swept_tube(bm, uv_layer, centers, radii, dorsal_dirs, n_radial, v_range, scute_count=0,
                   scute_amp=0.0, pad_indices=(), cap_start=True, cap_end=True, claw_profile=False):
    """Appends an organic swept tube with cylindrical UVs, optional 3D scutes, pads, or keeled claw shape."""
    rings = []
    n_pts = len(centers)
    v0_uv, v1_uv = v_range

    for idx in range(n_pts):
        t = idx / max(1, n_pts - 1)
        c = centers[idx]
        if idx == 0:
            tang = (centers[1] - centers[0]).normalized()
        elif idx == n_pts - 1:
            tang = (centers[-1] - centers[-2]).normalized()
        else:
            tang = (centers[idx + 1] - centers[idx - 1]).normalized()

        d_up = dorsal_dirs[idx]
        d_up = d_up - tang * d_up.dot(tang)
        if d_up.length < 1e-5:
            d_up = Vector((0.0, 0.0, 1.0))
        d_up.normalize()
        d_side = tang.cross(d_up).normalized()

        base_r = radii[idx]

        # Organic slightly-shingled 3D transverse scute rings (less robotic accordion, more authentic!)
        scute_mod = 0.0
        if scute_count > 0 and 0.05 < t < 0.93:
            phase = t * scute_count + 0.15 * math.sin(t * 7.3)
            frac = phase - math.floor(phase)
            band = math.sin(min(1.0, max(0.0, (frac - 0.06) / 0.88)) * math.pi)
            scute_mod = (band - 0.32) * scute_amp

        pad_swell = 0.0
        for p_t, p_w, p_amp in pad_indices:
            pad_swell += p_amp * math.exp(-((t - p_t) / p_w) ** 2)

        ring_v = []
        for k in range(n_radial):
            u_uv = k / n_radial
            ang = u_uv * 2.0 * math.pi
            ca = math.cos(ang)  # +1 bottom, -1 top
            sa = math.sin(ang)

            dorsal_amt = smoothstep(-0.20, 0.65, -ca)
            plantar_amt = smoothstep(0.15, 0.85, ca)

            if claw_profile:
                rx = base_r * 0.80
                ry_top = base_r * 1.18
                ry_bot = base_r * 0.65
                y_off = (-ca) * (ry_top if ca < 0 else ry_bot)
                x_off = sa * rx
                pt = c + d_side * x_off + d_up * y_off
            else:
                r_local = base_r * (1.0 + scute_mod * dorsal_amt)
                rx = r_local * (1.06 + 0.09 * pad_swell)
                ry_up = r_local * (0.98 + 0.07 * pad_swell)
                ry_dn = r_local * (0.92 + 0.25 * pad_swell * plantar_amt)
                y_off = (-ca) * (ry_up if ca < 0 else ry_dn)
                x_off = sa * rx
                pt = c + d_side * x_off + d_up * y_off

            ring_v.append(bm.verts.new(pt))
        rings.append((ring_v, v0_uv + (v1_uv - v0_uv) * t))

    for j in range(n_pts - 1):
        r0, va = rings[j]
        r1, vb = rings[j + 1]
        for k in range(n_radial):
            kn = (k + 1) % n_radial
            f = bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
            f.smooth = True
            ua, ub = k / n_radial, (k + 1) / n_radial
            for loop, uv_val in zip(f.loops, [(ua, va), (ub, va), (ub, vb), (ua, vb)]):
                loop[uv_layer].uv = uv_val

    if cap_start:
        c0 = bm.verts.new(centers[0])
        r0, va = rings[0]
        for k in range(n_radial):
            kn = (k + 1) % n_radial
            f = bm.faces.new((c0, r0[kn], r0[k]))
            f.smooth = True
            for loop in f.loops:
                loop[uv_layer].uv = (0.5, va)

    if cap_end:
        c1 = bm.verts.new(centers[-1])
        r1, vb = rings[-1]
        for k in range(n_radial):
            kn = (k + 1) % n_radial
            f = bm.faces.new((c1, r1[k], r1[kn]))
            f.smooth = True
            for loop in f.loops:
                loop[uv_layer].uv = (0.5, vb)


def build_hero_zygodactyl_feet(arm_obj, mat_foot, mat_claw, mat_feather_white):
    """
    Builds high-detail anatomical zygodactyl cockatoo feet (2 toes forward, 2 toes backward),
    with organic corrugated scutes, cohesive dusty slate-grey tarsus, lush feathered thigh
    cuffs hiding the trim seam 100%, and 8 curved sharp charcoal-black keratin talons.
    """
    for side, s_name in [(1, "L"), (-1, "R")]:
        x_leg = side * 0.180
        bm_foot = bmesh.new()
        uv_foot = bm_foot.loops.layers.uv.new("UVMap")

        bm_claw = bmesh.new()
        uv_claw = bm_claw.loops.layers.uv.new("UVMap")

        # 1. TARSUS (slim top r=0.052 tucked cleanly INSIDE the fluffy white thigh cuff,
        # tapering down to scaly ankle r=0.040 and flaring subtly to sole pad at perch!)
        tarsus_pts, tarsus_r, tarsus_up = [], [], []
        n_tars = 18
        for i in range(n_tars):
            t = i / (n_tars - 1)
            z = 0.505 - t * 0.335
            y = 0.018 - 0.030 * (t ** 1.2) + 0.010 * math.sin(t * math.pi)
            x = x_leg + side * 0.004 * math.sin(t * math.pi)
            r = 0.012 * (1.0 - t) ** 1.4 + 0.041 * (1.0 - 0.12 * math.sin(t * math.pi)) + 0.014 * (t ** 3)
            tarsus_pts.append(Vector((x, y, z)))
            tarsus_r.append(r)
            tarsus_up.append(Vector((0.0, -1.0, 0.0)))

        add_swept_tube(
            bm_foot, uv_foot, tarsus_pts, tarsus_r, tarsus_up,
            n_radial=20, v_range=(0.02, 0.45), scute_count=0, cap_start=True, cap_end=True,
        )

        # Fleshy sole pad resting squarely atop the eucalyptus perch
        hub_pos = Vector((x_leg, -0.010, 0.168))
        sole_mat = Matrix.Translation(Vector((x_leg, -0.008, 0.163))) @ Matrix.Diagonal((0.058, 0.070, 0.034, 1.0))
        res_sole = bmesh.ops.create_uvsphere(bm_foot, u_segments=16, v_segments=10, radius=1.0, matrix=sole_mat)
        for v in res_sole["verts"]:
            for f in v.link_faces:
                f.smooth = True
                for l in f.loops:
                    l[uv_foot].uv = (0.5 + (l.vert.co.x - x_leg) * 3.0, 0.22 + l.vert.co.y * 2.0)

        # 2. FOUR ZYGODACTYL TOES (authentic stocky proportions & natural splay matching Foot2.jfif!)
        toe_specs = [
            # Digit III: Outer-Front (longest front toe)
            ("D3_OuterFront", True, side * 21.0, 0.285, 0.032, 0.0195, 14, 0.098, 0.0145,
             [(0.34, 0.11, 0.22), (0.68, 0.11, 0.20)]),
            # Digit II: Inner-Front (medium front toe)
            ("D2_InnerFront", True, side * -20.0, 0.232, 0.030, 0.0185, 12, 0.090, 0.0138,
             [(0.45, 0.12, 0.22)]),
            # Digit IV: Outer-Back (long rear opposable toe)
            ("D4_OuterBack", False, side * 23.0, 0.258, 0.0295, 0.0185, 13, 0.092, 0.0138,
             [(0.36, 0.11, 0.20), (0.70, 0.11, 0.18)]),
            # Digit I: Inner-Back / Hallux (short gripping rear toe)
            ("D1_InnerBack", False, side * -18.0, 0.182, 0.028, 0.0175, 9, 0.082, 0.0130,
             [(0.50, 0.13, 0.20)]),
        ]

        for t_name, is_fwd, yaw_deg, arc_len, r_base, r_tip, n_scutes, claw_len, claw_r, pads in toe_specs:
            yaw = math.radians(yaw_deg)
            fwd_sign = -1.0 if is_fwd else 1.0
            n_steps = 36
            pts, rads, ups = [], [], []

            start_x = x_leg + math.sin(yaw) * 0.036
            start_y = -0.008 + fwd_sign * 0.026

            for i in range(n_steps):
                t = i / (n_steps - 1)
                # Taper smoothly into the claw cuticle at the very distal tip!
                tip_taper = 1.0 - 0.16 * smoothstep(0.84, 1.0, t)
                r_cur = (r_base * (1.0 - t) + r_tip * t) * tip_taper
                r_wrap = PERCH_RADIUS + r_cur * 0.80
                arc_angle = 0.15 + t * (arc_len / PERCH_RADIUS)
                radial_lift = 0.007 * (1.0 - smoothstep(0.0, 0.20, t))
                rr = r_wrap + radial_lift

                y_cyl = fwd_sign * math.sin(arc_angle) * rr
                z_cyl = math.cos(arc_angle) * rr
                x_pos = start_x + math.sin(yaw) * (t * arc_len * 0.56)

                blend_hub = 1.0 - smoothstep(0.0, 0.14, t)
                y_pos = y_cyl * (1.0 - blend_hub) + start_y * blend_hub
                z_pos = z_cyl * (1.0 - blend_hub) + (hub_pos.z + 0.004) * blend_hub

                pts.append(Vector((x_pos, y_pos, z_pos)))
                rads.append(r_cur)
                ups.append(Vector((0.0, y_pos, z_pos)).normalized())

            add_swept_tube(
                bm_foot, uv_foot, pts, rads, ups,
                n_radial=18, v_range=(0.51, 0.99),
                scute_count=n_scutes, scute_amp=0.105,
                pad_indices=pads, cap_start=True, cap_end=True,
            )

            # 3. CURVED SHARP CHARCOAL-BLACK KERATIN TALON HUGGING BARK!
            tip_pos = pts[-1]
            tip_dir = (pts[-1] - pts[-2]).normalized()
            tip_up = ups[-1]
            c_pts, c_rads, c_ups = [], [], []
            n_claw = 16
            c_side = tip_dir.cross(tip_up).normalized()
            cur_p = tip_pos - tip_dir * 0.014 + tip_up * 0.001
            total_hook = math.radians(82.0)  # snug inward talon curl matching Foot2.jfif!
            step_len = claw_len / (n_claw - 1)
            for ci in range(n_claw):
                ct = ci / (n_claw - 1)
                c_pts.append(cur_p.copy())
                c_rads.append(claw_r * ((1.0 - ct) ** 0.80) + 0.0018)
                ang = total_hook * (ct ** 1.12)
                rot_m = Matrix.Rotation(ang, 3, c_side)
                cur_dir = (rot_m @ tip_dir).normalized()
                cur_up = (rot_m @ tip_up).normalized()
                c_ups.append(cur_up)
                cur_p = cur_p + cur_dir * step_len

            add_swept_tube(
                bm_claw, uv_claw, c_pts, c_rads, c_ups,
                n_radial=12, v_range=(0.0, 1.0),
                scute_count=0, cap_start=True, cap_end=True, claw_profile=True,
            )

        bmesh.ops.recalc_face_normals(bm_foot, faces=bm_foot.faces)
        foot_me = bpy.data.meshes.new(f"CockatooFoot_{s_name}_Mesh")
        bm_foot.to_mesh(foot_me)
        bm_foot.free()
        foot_me.materials.append(mat_foot)
        foot_obj = bpy.data.objects.new(f"CockatooFoot_{s_name}", foot_me)
        bpy.context.scene.collection.objects.link(foot_obj)

        foot_obj.parent = arm_obj
        vg_leg = foot_obj.vertex_groups.new(name=f"Leg_{s_name}")
        vg_ft = foot_obj.vertex_groups.new(name=f"Foot_{s_name}")
        for vi, v in enumerate(foot_me.vertices):
            w_leg = smoothstep(0.24, 0.36, v.co.z)
            if w_leg > 0.005:
                vg_leg.add([vi], w_leg, "REPLACE")
            if 1.0 - w_leg > 0.005:
                vg_ft.add([vi], 1.0 - w_leg, "REPLACE")
        mod_f = foot_obj.modifiers.new(name="Armature", type="ARMATURE")
        mod_f.object = arm_obj

        bmesh.ops.recalc_face_normals(bm_claw, faces=bm_claw.faces)
        claw_me = bpy.data.meshes.new(f"CockatooClaws_{s_name}_Mesh")
        bm_claw.to_mesh(claw_me)
        bm_claw.free()
        claw_me.materials.append(mat_claw)
        claw_obj = bpy.data.objects.new(f"CockatooClaws_{s_name}", claw_me)
        bpy.context.scene.collection.objects.link(claw_obj)
        skin_to_single_bone(claw_obj, arm_obj, f"Foot_{s_name}")

        # 4. LUSH FLUFFY FEATHERED THIGH CUFF ("COCKATOO PANTS") wrapping OUTSIDE body trim seam!
        bm_cuff = bmesh.new()
        uv_cuff = bm_cuff.loops.layers.uv.new("UVMap")
        for tier, (z_top, r_ring, f_len, f_wid, n_f, inward) in enumerate([
            (0.555, 0.112, 0.165, 0.086, 14, -0.34),
            (0.505, 0.090, 0.145, 0.072, 16, -0.30),
            (0.455, 0.072, 0.112, 0.056, 16, -0.24),
        ]):
            for fi in range(n_f):
                ang = (fi / n_f + tier * 0.37 / n_f) * 2.0 * math.pi
                rad_dir = Vector((math.cos(ang), math.sin(ang), 0.0))
                tan_dir = Vector((-math.sin(ang), math.cos(ang), 0.0))
                root_c = Vector((x_leg, 0.015, z_top)) + rad_dir * r_ring
                _add_free_feather_card(
                    bm_cuff, uv_cuff,
                    root_pos=root_c,
                    length_dir=(Vector((0.0, 0.0, -1.0)) + rad_dir * inward).normalized(),
                    width_dir=tan_dir,
                    normal_dir=rad_dir,
                    length=f_len + 0.010 * math.sin(fi * 2.7 + tier),
                    width=f_wid, arch=0.012, curl=-0.016, thickness=0.004,
                )
        bmesh.ops.recalc_face_normals(bm_cuff, faces=bm_cuff.faces)
        cuff_me = bpy.data.meshes.new(f"ThighCuff_{s_name}_Mesh")
        bm_cuff.to_mesh(cuff_me)
        bm_cuff.free()
        cuff_me.materials.append(mat_feather_white)
        cuff_obj = bpy.data.objects.new(f"ThighCuff_{s_name}", cuff_me)
        bpy.context.scene.collection.objects.link(cuff_obj)
        skin_to_single_bone(cuff_obj, arm_obj, f"Leg_{s_name}")


def _add_free_feather_card(bm, uv_layer, root_pos, length_dir, width_dir, normal_dir,
                           length, width, arch=0.014, curl=-0.018, thickness=0.004, n_len=9, n_wid=5):
    """Appends a softly cambered free-standing 3D feather card (used for thigh cuffs & tail tips)."""
    L = length_dir.normalized()
    W = width_dir.normalized()
    N = normal_dir.normalized()

    top_grid, bot_grid = [], []
    for j in range(n_len):
        v = j / (n_len - 1)
        w_env = (smoothstep(0.0, 0.18, v) * 0.82 + 0.18) if v < 0.18 else math.pow(max(0.0, 1.0 - ((v - 0.18) / 0.82) ** 2.3), 0.58)
        n_curve = arch * math.sin(v * math.pi) + curl * (v * v)
        row_t, row_b = [], []
        for i in range(n_wid):
            u = i / (n_wid - 1)
            s = (u - 0.5) * 2.0
            t_arch = -0.006 * (s * s) * w_env + 0.002 * math.exp(-(s * s) / 0.08) * (1.0 - 0.6 * v)
            p_mid = root_pos + L * (v * length) + W * (s * 0.5 * width * w_env) + N * (n_curve + t_arch)
            th = thickness * (1.0 - 0.65 * v) * (1.0 - 0.7 * (s * s))
            row_t.append(bm.verts.new(p_mid + N * (0.5 * th)))
            row_b.append(bm.verts.new(p_mid - N * (0.5 * th)))
        top_grid.append((row_t, v))
        bot_grid.append((row_b, v))

    for j in range(n_len - 1):
        rt0, v0 = top_grid[j]
        rt1, v1 = top_grid[j + 1]
        rb0, _ = bot_grid[j]
        rb1, _ = bot_grid[j + 1]
        for i in range(n_wid - 1):
            u0, u1 = i / (n_wid - 1), (i + 1) / (n_wid - 1)
            ft = bm.faces.new((rt0[i], rt0[i + 1], rt1[i + 1], rt1[i]))
            ft.smooth = True
            for loop, uvv in zip(ft.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                loop[uv_layer].uv = uvv
            fb = bm.faces.new((rb0[i + 1], rb0[i], rb1[i], rb1[i + 1]))
            fb.smooth = True
            for loop, uvv in zip(fb.loops, [(u1, v0), (u0, v0), (u0, v1), (u1, v1)]):
                loop[uv_layer].uv = uvv


def _add_surface_conformed_feather(bm, uv_layer, bvh, root_seed, flow_dir, length, width,
                                   lift_root=0.001, lift_tip=0.011, thickness=0.004, n_len=11, n_wid=5,
                                   top_mat_idx=0, bot_mat_idx=0):
    """
    Appends a 3D sculpted overlapping feather vane whose ENTIRE length conforms tightly
    to the underlying wing/tail body surface via BVH projection (ZERO awkward sticking-out
    petals!), rising subtly from root to tip for real shingled shadow depth (feather texture.jfif!).
    """
    # Trace smooth centerline along the body surface
    spine_pts = []
    spine_nrms = []
    cur = root_seed.copy()
    step = length / (n_len - 1)
    fdir = flow_dir.normalized()

    for j in range(n_len):
        v = j / (n_len - 1)
        loc, nrm, _, dist = bvh.find_nearest(cur)
        if loc is None or dist > 0.12:
            # Past trailing edge (feather tip extends cleanly along flow tangent!)
            nrm = spine_nrms[-1] if spine_nrms else Vector((1.0, 0.0, 0.0))
            p_base = cur
        else:
            nrm = nrm.normalized()
            p_base = loc
        # Gentle shingled lift: root tucks seamlessly under upper row, tip lifts cleanly above lower row!
        lift = lift_root + (lift_tip - lift_root) * (v ** 1.15)
        spine_pts.append(p_base + nrm * lift)
        spine_nrms.append(nrm)
        # Advance along surface tangent
        tang = fdir - nrm * fdir.dot(nrm)
        if tang.length < 0.15:
            tang = fdir
        tang.normalize()
        cur = p_base + tang * step

    top_grid, bot_grid = [], []
    for j in range(n_len):
        v = j / (n_len - 1)
        p_c = spine_pts[j]
        n_c = spine_nrms[j]
        if j == 0:
            t_c = (spine_pts[1] - spine_pts[0]).normalized()
        elif j == n_len - 1:
            t_c = (spine_pts[-1] - spine_pts[-2]).normalized()
        else:
            t_c = (spine_pts[j + 1] - spine_pts[j - 1]).normalized()
        w_c = n_c.cross(t_c).normalized()

        # Broad rounded-square/ovate cockatoo flight & tail feather silhouette
        if v < 0.16:
            w_env = smoothstep(0.0, 0.16, v) * 0.80 + 0.20
        elif v < 0.78:
            w_env = 1.0 - 0.10 * ((v - 0.16) / 0.62) ** 2
        else:
            w_env = 0.90 * math.pow(max(0.0, 1.0 - ((v - 0.78) / 0.22) ** 2.2), 0.50)
        row_t, row_b = [], []
        for i in range(n_wid):
            u = i / (n_wid - 1)
            s = (u - 0.5) * 2.0
            cand = p_c + w_c * (s * 0.5 * width * w_env)
            # Gently conform lateral vane edges to body curvature too!
            loc_e, nrm_e, _, dist_e = bvh.find_nearest(cand)
            if loc_e is not None and dist_e < 0.08:
                lift_e = (lift_root + (lift_tip - lift_root) * (v ** 1.15)) * (1.0 - 0.35 * (s * s))
                p_mid = loc_e + nrm_e.normalized() * lift_e
                n_use = nrm_e.normalized()
            else:
                p_mid = cand - n_c * (0.005 * s * s * w_env)
                n_use = n_c
            th = thickness * (1.0 - 0.65 * v) * (1.0 - 0.65 * (s * s))
            row_t.append(bm.verts.new(p_mid + n_use * (0.5 * th)))
            row_b.append(bm.verts.new(p_mid - n_use * (0.5 * th)))
        top_grid.append((row_t, v))
        bot_grid.append((row_b, v))

    for j in range(n_len - 1):
        rt0, v0 = top_grid[j]
        rt1, v1 = top_grid[j + 1]
        rb0, _ = bot_grid[j]
        rb1, _ = bot_grid[j + 1]
        for i in range(n_wid - 1):
            u0, u1 = i / (n_wid - 1), (i + 1) / (n_wid - 1)
            ft = bm.faces.new((rt0[i], rt0[i + 1], rt1[i + 1], rt1[i]))
            ft.smooth = True
            ft.material_index = top_mat_idx
            for loop, uvv in zip(ft.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                loop[uv_layer].uv = uvv
            fb = bm.faces.new((rb0[i + 1], rb0[i], rb1[i], rb1[i + 1]))
            fb.smooth = True
            fb.material_index = bot_mat_idx
            for loop, uvv in zip(fb.loops, [(u1, v0), (u0, v0), (u0, v1), (u1, v1)]):
                loop[uv_layer].uv = uvv


def build_hero_3d_feathers(body_obj, arm_obj, mat_feather_white, mat_underwing_yellow, mat_feather_tail):
    """
    Sculpts sleek, surface-conformed 3D overlapping wing primary/secondary flight feathers
    (snowy-white top vanes + luminous pale sulphur-yellow undersides matching feather 3.jpg!),
    greater covert tiers, and long broad overlapping tail rectrices matching Cockatoo model .jpg!
    """
    bm_ref = bmesh.new()
    bm_ref.from_mesh(body_obj.data)
    bm_ref.faces.ensure_lookup_table()
    bvh = BVHTree.FromBMesh(bm_ref)

    for side, s_name in [(1, "L"), (-1, "R")]:
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new("UVMap")

        # Tier A: 9 long sleek Primary & Secondary Flight Feathers (white top = mat 0, glowing yellow underside = mat 1!)
        n_prim = 9
        for i in range(n_prim):
            t = i / (n_prim - 1)
            seed = Vector((side * (0.48 - 0.12 * t), -0.02 + t * 0.56, 0.92 - t * 0.18))
            f_dir = Vector((-side * (0.14 + 0.08 * t), 0.94, -0.30 + 0.10 * t)).normalized()
            _add_surface_conformed_feather(
                bm, uv, bvh, root_seed=seed, flow_dir=f_dir,
                length=0.44 + 0.12 * t, width=0.135 - 0.018 * t,
                lift_root=0.001, lift_tip=0.010 + 0.003 * t,
                top_mat_idx=0, bot_mat_idx=1,
            )

        # Tier B: Broad overlapping Greater Wing Coverts (white top, subtle yellow inner lining!)
        n_gcov = 6
        for i in range(n_gcov):
            t = i / (n_gcov - 1)
            seed = Vector((side * (0.53 - 0.09 * t), -0.16 + t * 0.50, 1.09 - t * 0.17))
            f_dir = Vector((-side * 0.12, 0.88, -0.46 + 0.10 * t)).normalized()
            _add_surface_conformed_feather(
                bm, uv, bvh, root_seed=seed, flow_dir=f_dir,
                length=0.25 + 0.04 * t, width=0.155,
                lift_root=0.001, lift_tip=0.012,
                top_mat_idx=0, bot_mat_idx=1,
            )

        # Tier C: Soft overlapping Median Wing Coverts on upper shoulder
        n_mcov = 5
        for i in range(n_mcov):
            t = i / (n_mcov - 1)
            seed = Vector((side * (0.54 - 0.08 * t), -0.26 + t * 0.42, 1.26 - t * 0.17))
            f_dir = Vector((-side * 0.10, 0.82, -0.56 + 0.08 * t)).normalized()
            _add_surface_conformed_feather(
                bm, uv, bvh, root_seed=seed, flow_dir=f_dir,
                length=0.18 + 0.03 * t, width=0.145,
                lift_root=0.001, lift_tip=0.011,
                top_mat_idx=0, bot_mat_idx=0,
            )

        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        w_me = bpy.data.meshes.new(f"WingFeathers_{s_name}_Mesh")
        bm.to_mesh(w_me)
        bm.free()
        w_me.materials.append(mat_feather_white)
        w_me.materials.append(mat_underwing_yellow)
        w_obj = bpy.data.objects.new(f"WingFeathers_{s_name}", w_me)
        bpy.context.scene.collection.objects.link(w_obj)
        skin_to_single_bone(w_obj, arm_obj, f"Wing_{s_name}")

    # Layered overlapping Tail Rectrices (snowy white top, luminous pale yellow underside matching feather 3.jpg & Cockatoo model .jpg!)
    bm_t = bmesh.new()
    uv_t = bm_t.loops.layers.uv.new("UVMap")
    n_tail = 7
    for i in range(n_tail):
        s = (i / (n_tail - 1)) * 2.0 - 1.0
        seed = Vector((s * 0.23, 0.52 + 0.03 * (1.0 - abs(s)), 0.82 - 0.05 * abs(s)))
        f_dir = Vector((s * 0.05, 0.96, -0.27)).normalized()
        _add_surface_conformed_feather(
            bm_t, uv_t, bvh, root_seed=seed, flow_dir=f_dir,
            length=0.64 - 0.04 * abs(s), width=0.148,
            lift_root=0.001, lift_tip=0.006 + 0.002 * (1.0 - abs(s)),
            top_mat_idx=0, bot_mat_idx=1,
        )

    bmesh.ops.recalc_face_normals(bm_t, faces=bm_t.faces)
    t_me = bpy.data.meshes.new("TailFeathers_Mesh")
    bm_t.to_mesh(t_me)
    bm_t.free()
    t_me.materials.append(mat_feather_tail)
    t_me.materials.append(mat_underwing_yellow)
    t_obj = bpy.data.objects.new("TailFeathers", t_me)
    bpy.context.scene.collection.objects.link(t_obj)
    skin_to_single_bone(t_obj, arm_obj, "Tail")

    bm_ref.free()


# ==============================================================================
# MAIN BUILD PIPELINE
# ==============================================================================

def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=RAW_GLB)

    body_obj = next(o for o in bpy.data.objects if o.type == "MESH")
    body_obj.name = "CockatooBody"
    me = body_obj.data
    me.name = "CockatooBodyMesh"

    # ------------------------------------------------------------------
    # 1. ORIENT, SCALE, WELD UV-SEAM DUPLICATES, AND TRIM RAW BLOBBY FEET
    # ------------------------------------------------------------------
    me.transform(body_obj.matrix_world)
    body_obj.matrix_world = Matrix.Identity(4)
    me.transform(Matrix.Rotation(-math.pi * 0.5, 4, "Z"))
    me.transform(Matrix.Translation(Vector((0.0, -ANKLE_Y_RAW, 0.0))))
    me.transform(Matrix.Scale(SCALE, 4))
    for v in me.vertices:
        v.co.z += PERCH_Z_OFFSET
    me.update()

    # Weld duplicate UV-seam vertices cleanly in bmesh + trim blobby Tripo feet below z=0.465
    # (safely tucked ABOVE the lush 3-tier feathered thigh cuff!)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0008)
    del_verts = [v for v in bm.verts if v.co.z < 0.465 and abs(v.co.y) < 0.58]
    bmesh.ops.delete(bm, geom=del_verts, context="VERTS")
    for v in bm.verts:
        if 0.460 <= v.co.z < 0.535 and abs(v.co.y) < 0.35:
            tuck = 1.0 - smoothstep(0.465, 0.535, v.co.z)
            cx = 0.180 if v.co.x >= 0.0 else -0.180
            cy = 0.015
            v.co.x = v.co.x * (1.0 - 0.38 * tuck) + cx * (0.38 * tuck)
            v.co.y = v.co.y * (1.0 - 0.38 * tuck) + cy * (0.38 * tuck)
    bm.to_mesh(me)
    bm.free()
    me.update()

    # ------------------------------------------------------------------
    # 2. SMOOTH CHEEK LUMPS ON WELDED MESH & SEAT EYES AT TRUE ANATOMICAL SOCKET!
    # ------------------------------------------------------------------
    mat = me.materials[0]
    mat.name = "CockatooPlumageMat"
    nodes = mat.node_tree.nodes
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    base_img = bsdf.inputs["Base Color"].links[0].from_node.image
    rm_sep = bsdf.inputs["Roughness"].links[0].from_node
    rm_img = rm_sep.inputs[0].links[0].from_node.image
    norm_node = next(n for n in nodes if n.type == "NORMAL_MAP")
    norm_img = norm_node.inputs["Color"].links[0].from_node.image

    bw, bh = base_img.size
    base_px = np.array(base_img.pixels[:], dtype=np.float32).reshape((bh, bw, 4))
    rm_px = np.array(rm_img.pixels[:], dtype=np.float32).reshape((rm_img.size[1], rm_img.size[0], 4))
    norm_px = np.array(norm_img.pixels[:], dtype=np.float32).reshape((norm_img.size[1], norm_img.size[0], 4))

    def to_final(raw_x, raw_y, raw_z):
        return Vector((raw_x * SCALE, (raw_y - ANKLE_Y_RAW) * SCALE, raw_z * SCALE + PERCH_Z_OFFSET))

    # True anatomical Sulphur-Crested Cockatoo eye position (just behind/above upper beak cere!)
    target_eye_L = Vector((0.168, -1.032, 1.936))
    target_eye_R = Vector((-0.168, -1.032, 1.936))

    n_verts = len(me.vertices)
    adj = [[] for _ in range(n_verts)]
    for e in me.edges:
        a, b = e.vertices[0], e.vertices[1]
        adj[a].append(b)
        adj[b].append(a)

    # Smooth out the protruding raw Tripo bulge around & behind each eye cleanly (welded mesh -> ZERO tears!)
    eye_smooth_w = np.zeros(n_verts, dtype=np.float32)
    for vi, v in enumerate(me.vertices):
        p = v.co
        if abs(p.x) < 0.112 and p.y < -1.03 and p.z < 1.96:
            continue
        dL = (p - Vector((0.175, -1.005, 1.928))).length
        dR = (p - Vector((-0.175, -1.005, 1.928))).length
        eye_smooth_w[vi] = max(1.0 - smoothstep(0.02, 0.175, dL), 1.0 - smoothstep(0.02, 0.175, dR))

    coords = np.array([v.co[:] for v in me.vertices], dtype=np.float32)
    for _ in range(20):
        new_c = coords.copy()
        for vi in range(n_verts):
            w = eye_smooth_w[vi]
            if w < 0.01 or not adj[vi]:
                continue
            avg = coords[adj[vi]].mean(axis=0)
            new_c[vi] = coords[vi] * (1.0 - 0.60 * w) + avg * (0.60 * w)
        coords = new_c
    for vi, v in enumerate(me.vertices):
        v.co = Vector(coords[vi])
    me.update()

    # Snap directly to the exact skull surface at the true anatomical eye landmark!
    bm_tmp = bmesh.new()
    bm_tmp.from_mesh(me)
    bm_tmp.faces.ensure_lookup_table()
    bvh_head = BVHTree.FromBMesh(bm_tmp)

    hit_L, nrm_L, _, _ = bvh_head.find_nearest(Vector((0.210, -1.035, 1.938)))
    hit_R, nrm_R, _, _ = bvh_head.find_nearest(Vector((-0.210, -1.035, 1.938)))
    bm_tmp.free()

    sx = 0.5 * (abs(hit_L.x) + abs(hit_R.x))
    sy = 0.5 * (hit_L.y + hit_R.y)
    sz = 0.5 * (hit_L.z + hit_R.z)
    eye_L_surf = Vector((sx, sy, sz))
    eye_R_surf = Vector((-sx, sy, sz))

    # Anatomical cockatoo gaze direction: outward + slightly forward (~32° forward, level horizon!)
    base_dir_L = Vector((0.82, -0.56, 0.08)).normalized()
    if nrm_L is not None and nrm_L.length > 0.1:
        eye_L_dir = (base_dir_L * 0.72 + nrm_L.normalized() * 0.28).normalized()
    else:
        eye_L_dir = base_dir_L
    eye_L_dir.z = max(0.02, eye_L_dir.z)
    eye_L_dir.normalize()
    eye_R_dir = Vector((-eye_L_dir.x, eye_L_dir.y, eye_L_dir.z)).normalized()

    # Gentle circular socket depression right behind eye aperture so eyeball never clips body
    for v in me.vertices:
        for esurf, edir in [(eye_L_surf, eye_L_dir), (eye_R_surf, eye_R_dir)]:
            d = (v.co - esurf).length
            if d < 0.055:
                w = 1.0 - smoothstep(0.012, 0.055, d)
                v.co -= edir * (0.016 * w)
    me.update()

    print("Exact anatomical Eye_L surf:", tuple(round(c, 4) for c in eye_L_surf), "dir:", tuple(round(c, 3) for c in eye_L_dir))

    # ------------------------------------------------------------------
    # 3. 2K 3D-PROJECTED VELVETY ANATOMICAL FEATHER PBR MAPS ON BODY
    # ------------------------------------------------------------------
    new_base, new_rm, new_norm = synthesize_body_plumage_maps(
        me, base_px, rm_px, norm_px, eye_L_surf, eye_R_surf
    )
    base_img.pixels.foreach_set(new_base.ravel())
    base_img.pack()
    rm_img.pixels.foreach_set(new_rm.ravel())
    rm_img.pack()
    norm_img.pixels.foreach_set(new_norm.ravel())
    norm_img.pack()

    norm_node.inputs["Strength"].default_value = 0.72
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.18
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.50
    if "Sheen Roughness" in bsdf.inputs:
        bsdf.inputs["Sheen Roughness"].default_value = 0.80

    # ------------------------------------------------------------------
    # 4. BUILD ANATOMICAL ARMATURE (PRESERVING ALL 21 BONE NAMES!)
    # ------------------------------------------------------------------
    eye_L_pos = eye_L_surf - eye_L_dir * 0.014
    eye_R_pos = eye_R_surf - eye_R_dir * 0.014

    beak_hinge = to_final(0.0, -0.352, 0.618)
    head_center = to_final(0.0, -0.268, 0.675)
    neck_base = to_final(0.0, -0.215, 0.515)
    chest_center = to_final(0.0, -0.085, 0.375)
    pelvis_center = to_final(0.0, 0.045, 0.245)
    tail_root = to_final(0.0, 0.250, 0.225)
    tail_tip = to_final(0.0, 0.455, 0.195)
    crest_base = to_final(0.0, -0.285, 0.755)
    crest_mid = to_final(0.0, -0.295, 0.865)
    crest_tip = to_final(0.0, -0.355, 0.990)
    ankle_L = Vector((0.180, -0.008, 0.240))
    ankle_R = Vector((-0.180, -0.008, 0.240))
    hip_L = Vector((0.180, 0.020, 0.540))
    hip_R = Vector((-0.180, 0.020, 0.540))
    wing_L_sh = to_final(0.118, -0.055, 0.455)
    wing_L_tip = to_final(0.165, 0.295, 0.230)
    wing_R_sh = to_final(-0.118, -0.055, 0.455)
    wing_R_tip = to_final(-0.165, 0.295, 0.230)

    arm_data = bpy.data.armatures.new("CockatooArmature")
    arm_obj = bpy.data.objects.new("CockatooRig", arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones

    def add_bone(name, head, tail, parent=None, use_deform=True):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent is not None:
            b.parent = eb[parent]
        b.use_deform = use_deform
        return b

    add_bone("Root", (0.0, 0.0, 0.0), (0.0, 0.0, 0.28), None, use_deform=False)
    add_bone("Pelvis", pelvis_center, chest_center, "Root")
    add_bone("Spine", chest_center, neck_base, "Pelvis")
    add_bone("Neck", neck_base, head_center, "Spine")
    add_bone("Head", head_center, head_center + Vector((0.0, -0.22, 0.14)), "Neck")

    add_bone("CrestBase", crest_base, crest_mid, "Head")
    add_bone("CrestMid", crest_mid, crest_tip, "CrestBase")

    add_bone("BeakLower", beak_hinge, beak_hinge + Vector((0.0, -0.10, -0.04)), "Head")
    add_bone("Tongue", beak_hinge + Vector((0.0, -0.02, -0.01)), beak_hinge + Vector((0.0, -0.09, -0.02)), "BeakLower")

    for s_name, epos in [("L", eye_L_pos), ("R", eye_R_pos)]:
        add_bone(f"Eye_{s_name}", epos, epos + Vector((0.0, 0.0, 0.06)), "Head")
        add_bone(f"EyelidUp_{s_name}", epos, epos + Vector((0.0, 0.0, 0.06)), "Head")
        add_bone(f"EyelidLo_{s_name}", epos, epos + Vector((0.0, 0.0, 0.06)), "Head")

    add_bone("Wing_L", wing_L_sh, wing_L_tip, "Spine")
    add_bone("Wing_R", wing_R_sh, wing_R_tip, "Spine")
    add_bone("Tail", tail_root, tail_tip, "Pelvis")

    add_bone("Leg_L", hip_L, ankle_L, "Root")
    add_bone("Foot_L", ankle_L, ankle_L + Vector((0.0, -0.18, -0.12)), "Leg_L")
    add_bone("Leg_R", hip_R, ankle_R, "Root")
    add_bone("Foot_R", ankle_R, ankle_R + Vector((0.0, -0.18, -0.12)), "Leg_R")

    bpy.ops.object.mode_set(mode="OBJECT")

    # ------------------------------------------------------------------
    # 5. SMOOTH ANATOMICAL VERTEX WEIGHTS ON BODY
    # ------------------------------------------------------------------
    deform_bones = [
        "Pelvis", "Spine", "Neck", "Head", "CrestBase", "CrestMid",
        "BeakLower", "Wing_L", "Wing_R", "Tail", "Leg_L", "Foot_L", "Leg_R", "Foot_R"
    ]
    vg_map = {bn: body_obj.vertex_groups.new(name=bn) for bn in deform_bones}
    b_idx = {name: i for i, name in enumerate(deform_bones)}
    weights = np.zeros((n_verts, len(deform_bones)), dtype=np.float32)

    for vi, v in enumerate(me.vertices):
        x, y, z = v.co.x, v.co.y, v.co.z

        if z < 0.68 and abs(y) < 0.56:
            leg_blend = 1.0 - smoothstep(0.45, 0.68, z)
            weights[vi, b_idx["Leg_L" if x >= 0.0 else "Leg_R"]] += leg_blend
            rem = 1.0 - leg_blend
        else:
            rem = 1.0

        if rem > 1e-4:
            crest_w = smoothstep(2.06, 2.22, z)
            if crest_w > 0.0:
                tip_w = smoothstep(2.30, 2.55, z)
                weights[vi, b_idx["CrestMid"]] += rem * crest_w * tip_w
                weights[vi, b_idx["CrestBase"]] += rem * crest_w * (1.0 - tip_w)
            rem *= (1.0 - crest_w)

            tail_w = smoothstep(0.50, 0.74, y) * (1.0 - smoothstep(0.95, 1.25, z))
            if tail_w > 0.0:
                weights[vi, b_idx["Tail"]] += rem * tail_w
            rem *= (1.0 - tail_w)

            wing_z = smoothstep(0.50, 0.72, z) * (1.0 - smoothstep(1.36, 1.62, z))
            wing_y = smoothstep(-0.55, -0.18, y) * (1.0 - smoothstep(0.76, 1.06, y))
            wing_lat = smoothstep(0.18, 0.36, abs(x)) * wing_z * wing_y
            if wing_lat > 0.0:
                weights[vi, b_idx["Wing_L" if x > 0.0 else "Wing_R"]] += rem * wing_lat
            rem *= (1.0 - wing_lat)

            lb_w = (
                (1.0 - smoothstep(0.04, 0.095, abs(x)))
                * smoothstep(-1.14, -1.07, y)
                * (1.0 - smoothstep(-0.98, -0.92, y))
                * smoothstep(1.63, 1.69, z)
                * (1.0 - smoothstep(1.75, 1.80, z))
            )
            if lb_w > 0.0:
                weights[vi, b_idx["BeakLower"]] += rem * lb_w * 0.85
                weights[vi, b_idx["Head"]] += rem * lb_w * 0.15
            rem *= (1.0 - lb_w)

            head_w = smoothstep(1.58, 1.78, z)
            neck_w = smoothstep(1.22, 1.48, z) * (1.0 - head_w)
            spine_w = smoothstep(0.72, 1.04, z) * (1.0 - head_w - neck_w)
            pelvis_w = max(0.0, 1.0 - head_w - neck_w - spine_w)

            weights[vi, b_idx["Head"]] += rem * head_w
            weights[vi, b_idx["Neck"]] += rem * neck_w
            weights[vi, b_idx["Spine"]] += rem * spine_w
            weights[vi, b_idx["Pelvis"]] += rem * pelvis_w

    for _ in range(7):
        new_w = weights.copy()
        for vi in range(n_verts):
            nbrs = adj[vi]
            if not nbrs:
                continue
            avg = weights[nbrs].mean(axis=0)
            if me.vertices[vi].co.z < 0.62:
                new_w[vi] = weights[vi] * 0.72 + avg * 0.28
            else:
                new_w[vi] = weights[vi] * 0.52 + avg * 0.48
        weights = new_w

    for vi in range(n_verts):
        row = weights[vi]
        top4 = np.argpartition(row, -4)[-4:]
        vals = row[top4]
        s = float(vals.sum())
        if s < 1e-6:
            vg_map["Pelvis"].add([vi], 1.0, "REPLACE")
            continue
        for idx, val in zip(top4, vals):
            w = float(val) / s
            if w > 0.005:
                vg_map[deform_bones[int(idx)]].add([vi], w, "REPLACE")

    body_obj.parent = arm_obj
    arm_mod = body_obj.modifiers.new(name="Armature", type="ARMATURE")
    arm_mod.object = arm_obj

    # ------------------------------------------------------------------
    # 6. EXPRESSIVE REAL-COCKATOO SHAPE KEYS (ALL 5 MORPHS PRESERVED!)
    # ------------------------------------------------------------------
    body_obj.shape_key_add(name="Basis", from_mix=False)

    sk_cheek = body_obj.shape_key_add(name="cheek_fluff", from_mix=False)
    for vi, v in enumerate(me.vertices):
        p = v.co
        w_x = smoothstep(0.06, 0.16, abs(p.x)) * (1.0 - smoothstep(0.27, 0.36, abs(p.x)))
        w_y = smoothstep(-1.12, -0.98, p.y) * (1.0 - smoothstep(-0.76, -0.58, p.y))
        w_z = smoothstep(1.58, 1.74, p.z) * (1.0 - smoothstep(1.85, 1.92, p.z))
        w = w_x * w_y * w_z
        if w > 0.001:
            sign_x = 1.0 if p.x >= 0 else -1.0
            sk_cheek.data[vi].co = p + Vector((sign_x * 0.068 * w, -0.026 * w, -0.014 * w))

    sk_ruffle = body_obj.shape_key_add(name="feather_ruffle", from_mix=False)
    for vi, v in enumerate(me.vertices):
        p = v.co
        w_body = smoothstep(0.60, 0.86, p.z) * (1.0 - smoothstep(1.94, 2.08, p.z))
        not_beak = 1.0 - (
            (1.0 - smoothstep(0.10, 0.19, abs(p.x)))
            * (1.0 - smoothstep(-1.02, -0.90, p.y))
            * smoothstep(1.56, 1.70, p.z)
        )
        not_eye = smoothstep(0.075, 0.135, min((p - eye_L_surf).length, (p - eye_R_surf).length))
        w = w_body * not_beak * not_eye
        if w > 0.001:
            sk_ruffle.data[vi].co = p + v.normal * (0.048 * w)

    sk_sleek = body_obj.shape_key_add(name="crest_sleek", from_mix=False)
    rot_back = Matrix.Rotation(math.radians(-46.0), 3, "X")
    for vi, v in enumerate(me.vertices):
        p = v.co
        w = smoothstep(2.06, 2.26, p.z)
        if w > 0.001:
            rotated = crest_base + (rot_back @ (p - crest_base))
            rotated.z -= 0.035 * w
            sk_sleek.data[vi].co = p.lerp(rotated, w)

    sk_fan = body_obj.shape_key_add(name="crest_fan_wide", from_mix=False)
    rot_fwd = Matrix.Rotation(math.radians(15.0), 3, "X")
    for vi, v in enumerate(me.vertices):
        p = v.co
        w = smoothstep(2.06, 2.26, p.z)
        if w > 0.001:
            rotated = crest_base + (rot_fwd @ ((p - crest_base) * Vector((1.16, 1.08, 1.07))))
            sk_fan.data[vi].co = p.lerp(rotated, w)

    sk_beak = body_obj.shape_key_add(name="beak_open", from_mix=False)
    rot_jaw = Matrix.Rotation(math.radians(-26.0), 3, "X")
    for vi, v in enumerate(me.vertices):
        p = v.co
        w = (
            (1.0 - smoothstep(0.035, 0.095, abs(p.x)))
            * smoothstep(-1.14, -1.07, p.y)
            * (1.0 - smoothstep(-0.96, -0.90, p.y))
            * smoothstep(1.62, 1.68, p.z)
            * (1.0 - smoothstep(1.75, 1.81, p.z))
        )
        if w > 0.001:
            rotated = beak_hinge + (rot_jaw @ (p - beak_hinge))
            sk_beak.data[vi].co = p.lerp(rotated, w)

    # ------------------------------------------------------------------
    # 7. BUILD HERO EYES, ZYGODACTYL FEET, SURFACE-CONFORMED 3D FEATHERS & TONGUE
    # ------------------------------------------------------------------
    mat_eye, mat_ring, mat_eyelid = create_eye_materials()
    mat_foot, mat_claw = create_foot_materials()
    mat_feather_white, mat_underwing_yellow, mat_feather_tail = create_feather_card_material()
    mat_tongue = make_pbr_mat("CockatooTongueMat", (0.64, 0.30, 0.34), roughness=0.42, coat=0.35)

    build_hero_eyes(arm_obj, eye_L_surf, eye_R_surf, eye_L_dir, eye_R_dir, mat_eye, mat_ring, mat_eyelid)
    build_hero_zygodactyl_feet(arm_obj, mat_foot, mat_claw, mat_feather_white)
    build_hero_3d_feathers(body_obj, arm_obj, mat_feather_white, mat_underwing_yellow, mat_feather_tail)

    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=14, ring_count=10, radius=0.032,
        location=beak_hinge + Vector((0.0, -0.020, -0.015))
    )
    tongue_obj = bpy.context.active_object
    tongue_obj.name = "CockatooTongue"
    tongue_obj.scale = (0.70, 1.15, 0.45)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.shade_smooth()
    tongue_obj.data.materials.append(mat_tongue)
    skin_to_single_bone(tongue_obj, arm_obj, "Tongue")

    # ------------------------------------------------------------------
    # 8. SAVE .BLEND & EXPORT CLEAN GLB
    # ------------------------------------------------------------------
    bpy.ops.file.pack_all()
    os.makedirs(os.path.dirname(OUT_BLEND), exist_ok=True)
    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
    print("SAVED_BLEND:", OUT_BLEND)

    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        use_selection=False,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_skins=True,
        export_morph=True,
        export_morph_normal=True,
        export_yup=True,
        export_animations=False,
    )
    print("EXPORTED_GLB:", OUT_GLB, "bytes:", os.path.getsize(OUT_GLB))

    # ------------------------------------------------------------------
    # 9. RENDER MULTI-ANGLE & CLOSE-UP VERIFICATION SHOTS
    # ------------------------------------------------------------------
    if RENDER_DIR:
        os.makedirs(RENDER_DIR, exist_ok=True)
        scene = bpy.context.scene
        try:
            scene.render.engine = "BLENDER_EEVEE_NEXT"
        except TypeError:
            scene.render.engine = "BLENDER_EEVEE"
        scene.render.resolution_x = 720
        scene.render.resolution_y = 720

        world = bpy.data.worlds.new("StudioWorld")
        scene.world = world
        bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
        bg.inputs[0].default_value = (0.68, 0.76, 0.72, 1.0)
        bg.inputs[1].default_value = 0.85

        sun_d = bpy.data.lights.new("KeySun", type="SUN")
        sun_d.energy = 2.8
        sun_d.color = (1.0, 0.96, 0.89)
        sun_o = bpy.data.objects.new("KeySun", sun_d)
        scene.collection.objects.link(sun_o)
        sun_o.rotation_euler = (math.radians(46), math.radians(12), math.radians(-30))

        rim_d = bpy.data.lights.new("RimSun", type="SUN")
        rim_d.energy = 1.5
        rim_d.color = (1.0, 0.93, 0.76)
        rim_o = bpy.data.objects.new("RimSun", rim_d)
        scene.collection.objects.link(rim_o)
        rim_o.rotation_euler = (math.radians(55), math.radians(-10), math.radians(145))

        bpy.ops.mesh.primitive_cylinder_add(radius=PERCH_RADIUS, depth=2.6, location=(0.0, 0.0, 0.0))
        perch = bpy.context.active_object
        perch.rotation_euler = (0.0, math.pi * 0.5, 0.0)
        perch.data.materials.append(make_pbr_mat("PerchRef", (0.34, 0.23, 0.15), roughness=0.88))

        cam_d = bpy.data.cameras.new("RenderCam")
        cam_o = bpy.data.objects.new("RenderCam", cam_d)
        scene.collection.objects.link(cam_o)
        scene.camera = cam_o

        def snap(fname, loc, tgt, lens=55):
            cam_d.lens = lens
            cam_o.location = Vector(loc)
            cam_o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
            scene.render.filepath = os.path.join(RENDER_DIR, fname)
            bpy.ops.render.render(write_still=True)

        snap("v2_full.png", (2.2, -3.1, 1.75), (0.0, -0.1, 1.35), 50)
        snap("v2_eye_close.png", (0.68, -1.48, 1.98), (0.14, -1.02, 1.94), 85)
        snap("v2_feathers_close.png", (1.65, -1.15, 1.25), (0.18, 0.08, 1.05), 60)
        snap("v2_feet_close.png", (0.72, -1.10, 0.42), (0.0, 0.0, 0.14), 65)
        snap("v2_back.png", (-1.1, 3.2, 1.55), (0.0, 0.15, 1.15), 55)

        pb = arm_obj.pose.bones
        pb["Leg_L"].rotation_mode = "XYZ"
        pb["Foot_L"].rotation_mode = "XYZ"
        pb["Leg_L"].rotation_euler = (math.radians(64), 0.0, 0.0)
        pb["Foot_L"].rotation_euler = (math.radians(-22), 0.0, 0.0)
        bpy.context.view_layer.update()
        snap("v2_foot_wave.png", (0.65, -2.05, 0.85), (0.12, -0.10, 0.45), 62)

        # Big Wings Spread shot to verify luminous pale sulphur-yellow underwings & fanned tail!
        pb["Leg_L"].rotation_euler = (0.0, 0.0, 0.0)
        pb["Foot_L"].rotation_euler = (0.0, 0.0, 0.0)
        pb["Wing_L"].rotation_mode = "XYZ"
        pb["Wing_R"].rotation_mode = "XYZ"
        pb["Wing_L"].rotation_euler = (0.0, math.radians(-42), math.radians(26))
        pb["Wing_R"].rotation_euler = (0.0, math.radians(42), math.radians(-26))
        pb["Tail"].scale = (1.28, 1.0, 1.0)
        bpy.context.view_layer.update()
        snap("v5_bigwings.png", (0.2, -3.55, 1.45), (0.0, 0.0, 1.25), 48)

        print("VERIFICATION_RENDERS_V4_DONE")


if __name__ == "__main__":
    build()
