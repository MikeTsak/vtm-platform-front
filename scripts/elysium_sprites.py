"""Bake the Elysium residents (snow game, weekend strike) into sprite-stack sheets.

Sculpts every creature with VoxelVolume from the sprite-stacking skill
(https://github.com/danielwh2/sprite-stacking, MIT) and bakes 16 turning
directions per creature into front/public/voxels/<id>.webp (lossless) plus manifest.json.

    python -I front/scripts/elysium_sprites.py <skill scripts dir> [out dir] [--sheet check.png]

The skill folder is the one holding articulate.py and views_to_slices.py.
"""
import json
import math
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, sys.argv[1])
from articulate import VoxelVolume  # noqa: E402

OUT = Path(sys.argv[2]) if len(sys.argv) > 2 and not sys.argv[2].startswith('--') else Path(__file__).resolve().parents[1] / 'public' / 'voxels'
SHEET = sys.argv[sys.argv.index('--sheet') + 1] if '--sheet' in sys.argv else None

W = L = 26
H = 46
CX = CY = (W - 1) / 2
DIRS = 8
SCALE = 1
# poses (name, step, work, act, beat): standing, two walking steps, two beats of work (arm up, arm
# down), then the life in the Haven: dancing at a party, talking with a friend or a customer, fiddling
# with a machine (the Mental rooms), sitting down to rest (the dorm), squaring off. New rows go at the
# end, so the old row numbers never move. A body that does not know an act gets step/work for it.
POSES = [('idle', 0, 0, None, 0), ('walk', 1, 0, None, 0), ('walk', -1, 0, None, 0), ('work', 0, 1, None, 0), ('work', 0, 2, None, 0),
         ('dance', 1, 1, 'dance', 1), ('dance', -1, 2, 'dance', 2),
         ('talk', 0, 0, 'talk', 1), ('talk', 0, 2, 'talk', 2),
         ('tinker', 0, 1, 'tinker', 1), ('tinker', 0, 2, 'tinker', 2),
         ('rest', 0, 0, 'rest', 1),
         ('fight', 0, 1, 'fight', 1), ('fight', 0, 2, 'fight', 2)]
# the directions the page ever shows each act in (front, three-quarter, right, left); the rest stay
# blank so the sheets stay small. Dance spins through all eight.
ACT_DIRS = {'talk': (0, 1, 2, 6), 'tinker': (0, 1), 'rest': (0, 1), 'fight': (1, 2, 6)}
POSE = {'step': 0, 'work': 0, 'legs': False, 'act': None, 'beat': 0, 'acted': False}
SQUASH = 0.75
INK = (20, 16, 24)


def C(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


SKIN, SKIN_D, PALE, GREY_SKIN = C('#e8b48c'), C('#b9825c'), C('#e6e2dc'), C('#9aa39a')
WHITE, SNOW, BLACK, GOLD, BRONZE = C('#f2efe8'), C('#f4f8ff'), C('#25222a'), C('#e9b73c'), C('#b87a34')
RED, CRIMSON, GREEN, BROWN, WOOD = C('#c8302c'), C('#7a1424'), C('#3f8a3a'), C('#6b4528'), C('#8a5a32')
BEARD_W, BEARD_G, STEEL = C('#ece8e0'), C('#a8a49c'), C('#9aa2ac')


def vol():
    return VoxelVolume(W, L, H)


# ---- shared parts ------------------------------------------------------------
def humanoid(v, skin, shirt, pants, *, s=1.0, g=1.0, robe=None, shoes=C('#3a2a20'), hr=4.0,
             hunch=0.0, hold=None, sleeves=None):
    """A standing figure facing +y. hold: None | 'r' | 'both' raises hands forward."""
    hip, sh = 11 * s, 22 * s
    lx = 2.3 * g
    st, wk = POSE['step'], POSE['work']
    act, beat = POSE['act'], POSE['beat']
    if act:  # a body with arms acts it out itself; the builder's own work beats stay down
        POSE['acted'] = True
        POSE['work'] = wk = 0
    sit = act == 'rest'
    if sit:  # sat on the floor: everything above the hips comes down, and a tired slump
        drop = hip - 4.5
        hip, sh = hip - drop, sh - drop
        hunch += 1.5
    POSE['legs'] = True
    if robe is None and sit:
        for sx in (-1, 1):  # thighs forward, shins down, feet flat in front
            knee = (CX + sx * lx, CY + 4.5 * s, hip + 0.5)
            v.tapered_limb((CX + sx * lx * 0.9, CY, hip), knee, 2.0 * g, 1.8 * g, pants)
            v.tapered_limb(knee, (CX + sx * lx, CY + 5.0 * s, 1.5), 1.8 * g, 1.6 * g, pants)
            v.ellipsoid(CX + sx * lx, CY + 5.9 * s, 1.0, 1.6 * g, 2.4, 1.1, shoes)
    elif robe is None:
        for sx in (-1, 1):
            fy = CY + sx * st * 1.8  # the feet swing forward and back
            lift = 2.0 if act == 'dance' and sx == (1 if beat == 2 else -1) else 0  # a heel kicked up
            if act == 'fight':
                fy = CY + sx * 1.4  # a boxer's stance
            v.tapered_limb((CX + sx * lx, fy, 1.5 + lift), (CX + sx * lx * 0.9, CY, hip), 1.6 * g, 2.0 * g, pants)
            v.ellipsoid(CX + sx * lx, fy + 0.9, 1.0 + lift, 1.6 * g, 2.4, 1.1, shoes)
    else:
        for z in range(0, int(hip) + 3):
            r = 4.8 * g - (z / hip) * 1.0 * g
            v.cyl_z(CX, CY, r, z, z, robe)
    ty = CY - hunch * 0.5
    v.ellipsoid(CX, ty, (hip + sh) / 2 + 0.5, 4.2 * g, 3.0 * g, (sh - hip) / 2 + 1.6, shirt)
    v.ellipsoid(CX, ty, sh - 0.5, 5.0 * g, 2.8 * g, 1.8, shirt)
    arm = sleeves or shirt
    hands = []
    for sx in (-1, 1):
        shp = (CX + sx * 4.8 * g, ty, sh - 1)
        up = hold == 'both' or (hold == 'r' and sx == 1)
        hand = _act_hand(act, beat, sx, g, s, ty, sh, hip, lx)
        if hand:
            v.tapered_limb(shp, hand, 1.6 * g, 1.3 * g, arm)
            v.ellipsoid(*hand, 1.3, 1.3, 1.3, skin)
            hands.append(hand)
            continue
        if hold == 'cross' and not (sx == 1 and wk):  # arms folded across the chest
            elbow = (CX + sx * 5.4 * g, ty + 1.4, sh - 6.5 * s)
            hand = (CX - sx * 2.8 * g, ty + 3.9 * g, sh - (5.6 if sx < 0 else 4.6) * s)
            v.tapered_limb(shp, elbow, 1.6 * g, 1.45 * g, arm)
            v.tapered_limb(elbow, hand, 1.45 * g, 1.3 * g, arm)
            v.ellipsoid(*hand, 1.2, 1.2, 1.2, skin)
            hands.append(hand)
            continue
        if hold == 'clasp' and not (sx == 1 and wk):  # hands clasped in front of the waist
            elbow = (CX + sx * 5.2 * g, ty + 0.6, hip + 4 * s)
            hand = (CX + sx * 0.9, ty + 4.0 * g, hip + 2.2 * s)
            v.tapered_limb(shp, elbow, 1.6 * g, 1.45 * g, arm)
            v.tapered_limb(elbow, hand, 1.45 * g, 1.3 * g, arm)
            v.ellipsoid(*hand, 1.3, 1.3, 1.2, skin)
            hands.append(hand)
            continue
        if hold == 'up' and sx == 1 and not wk:  # a long arm thrown up and over the head (Karagiozis)
            elbow = (CX + 6.6 * g, ty - 1.0, sh + 8 * s)
            hand = (CX + 3.4 * g, ty + 3.6, sh + 12 * s)
            v.tapered_limb(shp, elbow, 1.5 * g, 1.4 * g, arm)
            v.tapered_limb(elbow, hand, 1.4 * g, 1.3 * g, arm)
            v.ellipsoid(*hand, 1.5, 1.5, 1.4, skin)
            hands.append(hand)
            continue
        if sx == 1 and wk == 1:  # work: the right arm swings up ...
            hand = (CX + 4.4 * g, CY + 2.5, sh + 4 * s)
        elif sx == 1 and wk == 2:  # ... and down in front
            hand = (CX + 4.2 * g, CY + 6.0, hip + 1.5 * s)
        elif up:
            hand = (CX + sx * 4.6 * g, CY + 4.5, hip + 5 * s)
        else:
            hand = (CX + sx * 5.8 * g, ty + 0.6 - sx * st * 1.6, hip + 0.5)
        v.tapered_limb(shp, hand, 1.6 * g, 1.3 * g, arm)
        v.ellipsoid(*hand, 1.3, 1.3, 1.3, skin)
        hands.append(hand)
    head = (CX, CY - hunch * 1.4 + hunch * 0.8, sh + hr + 0.6 - hunch)
    if act == 'talk':  # the head tips one way, then the other, as people do mid-sentence
        head = (head[0] + (0.6 if beat == 1 else -0.6), head[1], head[2])
    elif act == 'tinker':  # eyes on the work
        head = (head[0], head[1] + 0.8, head[2] - 0.8)
    v.ellipsoid(CX, ty, sh + 0.8, 1.5, 1.5, 1.4, skin)
    v.ellipsoid(*head, hr, hr * 0.95, hr * 1.05, skin)
    return {'head': head, 'hr': hr, 'l': hands[0], 'r': hands[1], 'sh': sh, 'hip': hip, 'g': g, 'ty': ty}


def _act_hand(act, beat, sx, g, s, ty, sh, hip, lx):
    """Where a hand goes for an act (sx: -1 left, 1 right; +y is the front), or None."""
    if act == 'dance':  # hands in the air, then arms flung out wide, on the beat
        if beat == 1:
            return (CX + sx * 4.6 * g, ty + 0.8, sh + 8 * s)
        return (CX + sx * 7.4 * g, ty + 1.0, sh + 0.5 * s)
    if act == 'talk':  # beat 1: one hand up making the point; beat 2: both open, "you see?"
        if beat == 1:
            return (CX + 3.0 * g, ty + 4.6, sh - 2.5 * s) if sx == 1 else (CX - 5.6 * g, ty + 0.6, hip + 0.5)
        return (CX + sx * 4.8 * g, ty + 4.0, hip + 3.5 * s)
    if act == 'tinker':  # both hands busy in front, one up while the other goes down
        hi = sx == (1 if beat == 1 else -1)
        return (CX + sx * 1.8 * g, ty + 4.8, hip + (4.6 if hi else 3.0) * s)
    if act == 'rest':  # hands on the knees
        return (CX + sx * lx * 1.1, CY + 4.0 * s, hip + 1.6)
    if act == 'fight':  # fists up; on the second beat the right one goes in
        if sx == 1 and beat == 2:
            return (CX + 1.6 * g, ty + 8.0, sh - 1.0 * s)
        return (CX + sx * 2.0 * g, ty + 4.4, sh - 1.5 * s)
    return None


def eyes(v, P, col=C('#1c1418'), gap=1.6, glow=False, dz=0.4):
    hx, hy, hz = P['head']
    y = hy + P['hr'] * 0.95 - 0.2
    for sx in (-1, 1):
        v.set(hx + sx * gap, y, hz + dz, col, emissive=glow)


def one_eye(v, P, col=C('#f2efe8'), iris=C('#3a7ad0')):
    hx, hy, hz = P['head']
    y = hy + P['hr'] * 0.95 - 0.6
    v.ellipsoid(hx, y, hz + 0.6, 1.6, 0.8, 1.6, col)
    v.set(hx, y + 0.9, hz + 0.6, iris)
    v.set(hx, y + 0.9, hz + 1.5, BLACK)


def beard(v, P, col, long=4.0, wide=1.0):
    hx, hy, hz = P['head']
    r = P['hr']
    v.ellipsoid(hx, hy + r * 0.55, hz - r * 0.55, r * 0.85 * wide, r * 0.55, long * 0.6, col)
    v.ellipsoid(hx, hy + r * 0.7, hz - r * 0.75 - long * 0.35, r * 0.55 * wide, r * 0.4, long * 0.5, col)


def hair(v, P, col, back=1.0, top=1.0):
    hx, hy, hz = P['head']
    r = P['hr']
    v.ellipsoid(hx, hy - 0.8, hz + 0.9 * top, r + 0.6, r * 0.9, r * 0.9, col)
    if back > 1.0:  # long hair down the back: same length as ever, but its top stays under the crown
        top_, low_ = hz + r * 0.7, hz - r * 0.6 - r * back
        v.ellipsoid(hx, hy - r * 0.7, (top_ + low_) / 2, r * 0.9, r * 0.5, (top_ - low_) / 2, col)
    v.ellipsoid(hx, hy + r * 0.3, hz - 0.6, r * 0.8, r * 0.75, r * 0.7, P.get('skin', SKIN))  # keep the face open


def staff(v, hand, top, col=WOOD, r=0.7, bottom=1.0):
    x, y, z = hand
    v.tube((x, y, bottom), (x, y, top), r, col)


def horns(v, P, col, spread=4.0, rise=4.0, out=2.0, r0=1.0):
    hx, hy, hz = P['head']
    for sx in (-1, 1):
        a = (hx + sx * (P['hr'] - 0.8), hy, hz + P['hr'] * 0.6)
        b = (hx + sx * (P['hr'] + out), hy, hz + P['hr'] * 0.6 + rise * 0.4)
        c = (hx + sx * (P['hr'] + out + spread * 0.25), hy + 0.5, hz + P['hr'] * 0.6 + rise)
        v.tapered_limb(a, b, r0, r0 * 0.8, col)
        v.tapered_limb(b, c, r0 * 0.8, 0.45, col)


def cape(v, P, col, low=2.0, wide=1.0):
    g = P['g']
    for z in range(int(low), int(P['sh']) + 1):
        t = (z - low) / max(1, P['sh'] - low)
        half = (6.2 - 1.4 * t) * g * wide
        v.box(CX - half, CX + half, P['ty'] - 3.6 * g, P['ty'] - 2.6 * g, z, z, col)


def quadruped(v, fur, *, length=9.0, height=8.0, girth=3.2, leg=1.4, legs_col=None, lies=True):
    """A four-legged body along y, head end at +y. Returns the shoulder point."""
    lie = lies and POSE['act'] == 'rest'  # lies=False: parts hung at fixed heights would float
    z = girth * 0.9 + 0.5 if lie else height + girth * 0.4  # resting: belly on the floor
    v.ellipsoid(CX, CY, z, girth, length * 0.55, girth * 0.9, fur)
    for sx in (-1, 1):
        for sy in (-1, 1):
            top = (CX + sx * girth * 0.6, CY + sy * length * 0.35, z - 1)
            if lie:  # legs folded under, paws peeking out
                v.ellipsoid(CX + sx * girth * 0.9, CY + sy * length * 0.35 + 1.2, 1.0, leg * 1.1, leg * 2.0, 1.0, legs_col or fur)
                continue
            swing = POSE['step'] * sx * sy * 1.6  # diagonal pairs move together
            v.tapered_limb(top, (CX + sx * girth * 0.65, CY + sy * length * 0.38 + swing, 0.8), leg * 1.2, leg, legs_col or fur)
    POSE['legs'] = True
    if lie:
        POSE['acted'] = True
    return (CX, CY + length * 0.45, z + girth * 0.4)


# ---- the residents -----------------------------------------------------------
def minotaur():
    v = vol()
    fur, dark = C('#6b4024'), C('#3e2414')
    P = humanoid(v, fur, fur, dark, s=1.05, g=1.3, hr=3.6, shoes=C('#2a1a10'))
    v.box(CX - 5.5, CX + 5.5, CY - 3.5, CY + 3.5, P['hip'] - 1.5, P['hip'] + 1, C('#8a2a20'))  # belt cloth
    hx, hy, hz = P['head']
    v.ellipsoid(hx, hy + 3.0, hz - 1.2, 2.4, 2.4, 2.0, C('#9a6a4a'))  # snout
    v.set(hx - 0.9, hy + 5.2, hz - 1.2, BLACK); v.set(hx + 0.9, hy + 5.2, hz - 1.2, BLACK)
    v.tube((hx - 1.2, hy + 5.1, hz - 2.4), (hx + 1.2, hy + 5.1, hz - 2.4), 0.5, GOLD)  # nose ring
    eyes(v, P, C('#e04020'), gap=2.0, glow=True, dz=1.2)
    horns(v, P, C('#efe2c4'), spread=5, rise=5, out=2.5, r0=1.1)
    return v


def sisyphus():
    v = vol()
    P = humanoid(v, SKIN_D, C('#cdbb92'), SKIN_D, s=0.95, g=0.9, hr=3.6, hold='both', hunch=1.5)
    beard(v, P, BEARD_G, long=3.5)
    eyes(v, P)
    v.ellipsoid(CX, CY + 8.5, 5.2, 5.0, 4.0, 5.0, SNOW)  # the snowball he will never stop pushing
    v.ellipsoid(CX + 1.5, CY + 9.5, 7.5, 1.4, 1.0, 1.2, C('#dfe8f6'))
    return v


def cyclops():
    v = vol()
    skin = C('#c99a6e')
    P = humanoid(v, skin, C('#7c6a4a'), C('#5a4a32'), s=1.2, g=1.35, hr=4.4, hold='r')
    one_eye(v, P)
    hx, hy, hz = P['head']
    v.box(hx - 2, hx + 2, hy + 3.6, hy + 4.4, hz - 2.6, hz - 2.4, C('#4a2a1a'))  # mouth
    x, y, z = P['r']
    v.tube((x, y, z - 6), (x, y + 1, z + 8), 0.8, WOOD)  # shovel
    v.box(x - 2.2, x + 2.2, y - 0.2, y + 1.6, z - 10, z - 6, STEEL)
    return v


def hephaestus():
    v = vol()
    P = humanoid(v, SKIN_D, C('#5a3a28'), C('#3a2a20'), g=1.2, hr=3.8, hold='r')
    v.box(CX - 3.6, CX + 3.6, CY + 2.4, CY + 3.4, P['hip'] - 4, P['sh'] - 2, C('#3a2418'))  # leather apron
    beard(v, P, C('#3a2a1c'), long=4.5)
    hair(v, {**P, 'skin': SKIN_D}, C('#3a2a1c'))
    eyes(v, P)
    x, y, z = P['r']
    v.tube((x, y, z - 1), (x, y + 2, z + 7), 0.7, WOOD)
    v.box(x - 2.2, x + 2.2, y + 1, y + 3.2, z + 6, z + 8.5, C('#5a5e66'))  # hammer head
    for dx, dz in ((-2, 2), (1, 4), (2.5, 1)):  # embers
        v.set(CX + dx, CY + 3.6, P['hip'] + dz, C('#ff8a2a'), emissive=True)
    return v


def ares():
    v = vol()
    P = humanoid(v, SKIN, C('#b0762e'), SKIN, g=1.15, hr=3.7, hold='r', sleeves=SKIN)
    cape(v, P, CRIMSON)
    v.box(CX - 4.5, CX + 4.5, CY - 3.2, CY + 3.2, P['hip'] - 3, P['hip'], C('#8a2a20'))  # pteruges
    hx, hy, hz = P['head']
    v.ellipsoid(hx, hy, hz + 0.6, 4.1, 4.0, 4.0, BRONZE)  # helmet
    v.box(hx - 2.6, hx + 2.6, hy + 3.2, hy + 4.6, hz - 1, hz + 1.2, (0, 0, 0), fill=False)  # face slot
    v.box(hx - 0.5, hx + 0.5, hy - 6, hy + 4, hz + 3.5, hz + 6.5, RED)  # crest
    eyes(v, P, gap=1.4, dz=0.1)
    x, y, z = P['r']
    v.tube((x, y, 1), (x, y, z + 14), 0.6, WOOD)
    v.tapered_limb((x, y, z + 14), (x, y, z + 17.5), 1.1, 0.3, STEEL)
    lx, ly, lz = P['l']
    v.cyl_x(ly + 0.5, lz + 3, 4.2, lx - 1.6, lx - 0.6, BRONZE)  # shield
    v.cyl_x(ly + 0.5, lz + 3, 1.2, lx - 2.2, lx - 1.6, GOLD)
    return v


def athena():
    v = vol()
    P = humanoid(v, SKIN, WHITE, WHITE, robe=WHITE, g=1.0, hr=3.6, hold='r')
    v.box(CX - 3.6, CX + 3.6, CY - 3, CY + 3, P['hip'] + 2, P['hip'] + 2.6, GOLD)
    hx, hy, hz = P['head']
    v.ellipsoid(hx, hy - 0.4, hz + 1.0, 3.9, 3.8, 3.4, C('#d8a640'))  # helmet pushed back
    v.box(hx - 0.5, hx + 0.5, hy - 5, hy + 2, hz + 3.5, hz + 6, C('#2c4a8a'))
    eyes(v, P)
    x, y, z = P['r']
    v.tube((x, y, 1), (x, y, z + 14), 0.6, WOOD)
    v.tapered_limb((x, y, z + 14), (x, y, z + 17), 1.0, 0.3, GOLD)
    ox, oz = CX - 4.5, P['sh'] + 1.6  # the owl on her shoulder
    v.ellipsoid(ox, CY, oz, 1.5, 1.4, 1.8, C('#8a7a66'))
    v.set(ox - 0.6, CY + 1.4, oz + 0.6, C('#ffd23a'), emissive=True)
    v.set(ox + 0.6, CY + 1.4, oz + 0.6, C('#ffd23a'), emissive=True)
    return v


def poseidon():
    v = vol()
    sea = C('#1f6a8a')
    P = humanoid(v, SKIN_D, sea, sea, robe=sea, g=1.2, hr=3.9, hold='r')
    v.box(CX - 4, CX + 4, CY - 3.3, CY + 3.3, P['hip'] + 1, P['hip'] + 1.8, C('#7ad2e0'))
    beard(v, P, BEARD_W, long=6)
    hair(v, {**P, 'skin': SKIN_D}, BEARD_W, back=1.2)
    hx, hy, hz = P['head']
    for dx in (-2.5, 0, 2.5):  # crown
        v.box(hx + dx - 0.5, hx + dx + 0.5, hy - 0.5, hy + 0.5, hz + 3.5, hz + 5.5, GOLD)
    v.cyl_z(hx, hy, 3.6, hz + 3.2, hz + 3.6, GOLD, r_in=2.6)
    eyes(v, P)
    x, y, z = P['r']
    v.tube((x, y, 1), (x, y, z + 13), 0.6, GOLD)
    v.box(x - 2.4, x + 2.4, y - 0.4, y + 0.4, z + 13, z + 13.8, GOLD)
    for dx in (-2.4, 0, 2.4):
        v.tapered_limb((x + dx, y, z + 13.5), (x + dx, y, z + 17.5), 0.6, 0.3, GOLD)
    return v


def dionysus():
    v = vol()
    purple = C('#6a2a7a')
    P = humanoid(v, SKIN, purple, purple, robe=purple, g=1.25, hr=3.8, hold='r')
    hair(v, P, C('#3a2418'))
    hx, hy, hz = P['head']
    v.cyl_z(hx, hy - 0.6, 4.0, hz + 2.8, hz + 3.4, C('#4a9a3a'), r_in=3.0)  # ivy wreath
    for a in range(0, 360, 60):
        v.set(hx + 3.8 * math.cos(math.radians(a)), hy - 0.6 + 3.8 * math.sin(math.radians(a)), hz + 3.6, C('#7a2a6a'))
    eyes(v, P)
    v.set(hx - 2.6, hy + 3.3, hz - 1, C('#e07a7a')); v.set(hx + 2.6, hy + 3.3, hz - 1, C('#e07a7a'))  # flushed
    x, y, z = P['r']
    v.cyl_z(x, y, 1.6, z + 1, z + 3, GOLD, r_in=1.0)  # kantharos
    v.cyl_z(x, y, 1.0, z + 2.6, z + 2.8, C('#8a1a3a'))
    v.cyl_z(x, y, 0.6, z, z + 1, GOLD)
    return v


def satyr():
    v = vol()
    fur, horn = C('#7a5434'), C('#d8c8a8')
    P = humanoid(v, SKIN, SKIN, fur, g=1.0, hr=3.5, shoes=C('#2a1c14'), hold='both')
    for sx in (-1, 1):  # goat knees bend back
        v.tapered_limb((CX + sx * 2.3, CY, 6), (CX + sx * 2.3, CY - 1.8, 4), 1.8, 1.6, fur)
    hair(v, P, C('#4a2a18'))
    horns(v, P, horn, spread=1.5, rise=3.5, out=0.3, r0=0.8)
    eyes(v, P)
    hx, hy, hz = P['head']
    v.ellipsoid(hx, hy + 3.4, hz - 3.2, 1.4, 0.8, 1.6, C('#4a2a18'))  # goatee
    for i, dx in enumerate((-2, -1, 0, 1, 2)):  # pan pipes
        v.box(CX + dx - 0.4, CX + dx + 0.4, CY + 5.2, CY + 5.8, P['hip'] + 4, P['hip'] + 8 - i * 0.6, C('#c89a4a'))
    return v


def nymph():
    v = vol()
    leaf = C('#5aa04a')
    P = humanoid(v, C('#d8e8c0'), leaf, leaf, robe=C('#4a8a3a'), g=0.9, hr=3.5)
    hair(v, {**P, 'skin': C('#d8e8c0')}, C('#2e6a4a'), back=2.4)
    hx, hy, hz = P['head']
    for a in range(0, 360, 45):
        c = (C('#f2d24a'), C('#f2f2f2'), C('#e86aa0'))[a // 45 % 3]
        v.set(hx + 3.6 * math.cos(math.radians(a)), hy + 3.6 * math.sin(math.radians(a)), hz + 2.4, c)
    eyes(v, P, C('#2a5a3a'))
    for dz in (3, 6, 9):  # leaves on the dress
        v.set(CX - 3.6, CY + 3, dz, C('#8ad06a')); v.set(CX + 3.4, CY + 3.2, dz + 1.5, C('#8ad06a'))
    return v


def medusa():
    v = vol()
    scale = C('#6a9a4a')
    P = humanoid(v, scale, C('#c8a040'), scale, robe=C('#a87a2a'), g=1.0, hr=3.6)
    eyes(v, P, C('#ffe040'), glow=True)
    hx, hy, hz = P['head']
    snake = C('#3a7a2a')
    for i, a in enumerate(range(0, 360, 30)):
        r = math.radians(a)
        base = (hx + 3 * math.cos(r), hy + 3 * math.sin(r) - 0.5, hz + 2)
        mid = (hx + 5 * math.cos(r), hy + 5 * math.sin(r) - 0.5, hz + 3.5 + (i % 2) * 1.5)
        tip = (hx + 5.6 * math.cos(r + 0.5), hy + 5.6 * math.sin(r + 0.5) - 0.5, hz + 5.5 + (i % 3))
        v.tapered_limb(base, mid, 0.9, 0.7, snake)
        v.tapered_limb(mid, tip, 0.7, 0.5, snake)
        v.set(*tip, C('#c8302c'))
    return v


def hades():
    v = vol()
    robe, skin = C('#1c1824'), C('#8a8a9a')
    P = humanoid(v, skin, robe, robe, robe=robe, g=1.15, hr=3.7, hold='r')
    cape(v, P, C('#12101a'))
    hx, hy, hz = P['head']
    flame = C('#5ac8ff')
    for i, (dx, dy) in enumerate(((-2, -1), (0, -1.5), (2, -1), (-1, 1), (1, 1), (0, 0))):
        v.tapered_limb((hx + dx, hy + dy, hz + 2.5), (hx + dx * 1.2, hy + dy - 1, hz + 6 + (i % 3)), 1.2, 0.4, flame, emissive=True)
    eyes(v, P, C('#5ac8ff'), glow=True)
    x, y, z = P['r']
    v.tube((x, y, 1), (x, y, z + 12), 0.6, C('#3a3a44'))
    for dx in (-1.4, 1.4):  # bident
        v.tapered_limb((x + dx, y, z + 12), (x + dx, y, z + 16), 0.6, 0.3, C('#6a6a7a'))
    v.box(x - 1.4, x + 1.4, y - 0.3, y + 0.3, z + 12, z + 12.6, C('#6a6a7a'))
    return v


def demeter():
    v = vol()
    wheat = C('#d8a640')
    P = humanoid(v, SKIN, C('#8a6a2a'), wheat, robe=C('#b88a30'), g=1.05, hr=3.6, hold='r')
    hair(v, P, C('#7a4a20'), back=2.0)
    eyes(v, P)
    hx, hy, hz = P['head']
    v.cyl_z(hx, hy, 4.2, hz + 1.6, hz + 2.2, wheat, r_in=3.3)
    x, y, z = P['r']
    for dx in (-1, 0, 1):  # a sheaf of wheat
        v.tube((x + dx * 0.6, y, z - 3), (x + dx * 1.4, y + 0.6, z + 7), 0.4, C('#c8a03a'))
        v.ellipsoid(x + dx * 1.5, y + 0.6, z + 8, 0.7, 0.7, 1.6, wheat)
    v.box(x - 1, x + 1, y - 0.6, y + 0.6, z, z + 0.6, GREEN)
    return v


def cerberus():
    v = vol()
    fur, head, dark, muzzle = C('#4a3a44'), C('#6e5866'), C('#2a2028'), C('#a8909c')
    quadruped(v, fur, length=10, height=7, girth=4.2, leg=1.8, lies=False)
    for dx, turn in ((-5.2, -1), (0, 0), (5.2, 1)):
        hx, hy, hz = CX + dx, CY + 6.5 - abs(dx) * 0.25, 18.5 - abs(dx) * 0.3
        v.tapered_limb((CX + dx * 0.35, CY + 3, 11), (hx, hy - 1, hz - 1), 2.0, 1.6, fur)
        v.ellipsoid(hx, hy, hz, 3.1, 3.0, 2.8, head)
        v.ellipsoid(hx + turn * 0.6, hy + 3.0, hz - 0.8, 1.7, 2.0, 1.4, muzzle)  # snout
        v.set(hx + turn * 0.6, hy + 4.9, hz - 0.2, BLACK)
        v.box(hx + turn * 0.6 - 1.2, hx + turn * 0.6 + 1.2, hy + 3.4, hy + 4.6, hz - 2.0, hz - 1.8, C('#e8e0d0'))  # teeth
        v.set(hx - 1.2, hy + 2.6, hz + 0.9, C('#ff4a2a'), emissive=True)
        v.set(hx + 1.2, hy + 2.6, hz + 0.9, C('#ff4a2a'), emissive=True)
        for ex in (-1.7, 1.7):
            v.tapered_limb((hx + ex, hy - 0.6, hz + 2.0), (hx + ex * 1.3, hy - 1.2, hz + 5.0), 1.0, 0.3, dark)
    v.cyl_z(CX, CY + 3.5, 4.2, 10, 11, C('#b02424'))  # one collar for three necks
    for a in range(0, 360, 40):
        v.set(CX + 4.5 * math.cos(math.radians(a)), CY + 3.5 + 4.5 * math.sin(math.radians(a)), 10.5, STEEL)
    v.tapered_limb((CX, CY - 5.5, 11), (CX + 1, CY - 9, 15), 1.0, 0.5, dark)  # tail
    return v


def helios():
    v = vol()
    gold, white = C('#f0c040'), C('#fff2c0')
    P = humanoid(v, C('#f2c890'), gold, white, robe=white, g=1.05, hr=3.7, hold='r')
    hair(v, {**P, 'skin': C('#f2c890')}, C('#e8a020'))
    eyes(v, P, C('#a0601a'))
    hx, hy, hz = P['head']
    for a in range(0, 360, 30):  # crown of rays
        r = math.radians(a)
        v.tapered_limb((hx + 3.6 * math.cos(r), hy + 3.6 * math.sin(r) * 0.4 - 0.6, hz + 2 + 3.2 * math.sin(r) * 0.0 + 1),
                       (hx + 6.5 * math.cos(r), hy - 1.2, hz + 3 + 4.5 * abs(math.sin(r / 2 + 0.8))), 0.6, 0.3,
                       C('#ffd84a'), emissive=True)
    x, y, z = P['r']
    v.ellipsoid(x, y + 0.6, z + 2, 1.6, 1.6, 1.6, C('#ffe680'), emissive=True)  # a pocket sun
    return v


def vrykolakas():
    v = vol()
    coat = C('#1e1a22')
    P = humanoid(v, PALE, coat, coat, g=1.0, hr=3.6, shoes=BLACK)
    for z in range(1, int(P['hip'])):  # long coat tails
        v.cyl_z(CX, CY, 4.4 - z * 0.05, z, z, coat, r_in=3.4)
    hair(v, {**P, 'skin': PALE}, C('#14121a'))
    eyes(v, P, C('#ff2a2a'), glow=True)
    hx, hy, hz = P['head']
    v.box(hx - 4.6, hx + 4.6, hy - 3.6, hy - 2.6, P['sh'] - 1, hz + 1, CRIMSON)  # high collar
    v.set(hx - 0.8, hy + 3.4, hz - 2.2, WHITE); v.set(hx + 0.8, hy + 3.4, hz - 2.2, WHITE)  # fangs
    return v


def nosferatu():
    v = vol()
    skin, coat = C('#a8b4a0'), C('#2a2620')
    P = humanoid(v, skin, coat, coat, g=0.95, hr=3.8, hunch=2.5, hold='both', shoes=BLACK)
    hx, hy, hz = P['head']
    v.ellipsoid(hx, hy - 0.4, hz + 1.4, 3.6, 3.4, 3.4, skin)  # bald dome
    for sx in (-1, 1):
        v.tapered_limb((hx + sx * 3.4, hy, hz + 0.5), (hx + sx * 6, hy - 1, hz + 3.5), 1.0, 0.3, skin)  # bat ears
        x, y, z = P['l'] if sx < 0 else P['r']
        for dz in (-0.8, 0, 0.8):
            v.tapered_limb((x, y + 0.8, z + dz), (x, y + 3.2, z + dz - 1.2), 0.4, 0.3, C('#e8e0c8'))  # claws
    eyes(v, P, C('#e8e040'), glow=True, gap=1.4)
    v.set(hx - 0.6, hy + 3.7, hz - 2.0, WHITE); v.set(hx + 0.6, hy + 3.7, hz - 2.0, WHITE)
    return v


def toreador():
    v = vol()
    velvet = C('#7a1a3a')
    P = humanoid(v, PALE, velvet, BLACK, g=1.0, hr=3.6, hold='r', shoes=BLACK)
    v.ellipsoid(CX, CY + 2.6, P['sh'] - 2.5, 1.6, 1.0, 2.2, WHITE)  # ruffled cravat
    hair(v, {**P, 'skin': PALE}, C('#d8b048'), back=1.6)
    eyes(v, P, C('#8a2a4a'))
    x, y, z = P['r']
    v.box(x - 1.8, x + 1.8, y - 0.2, y + 1.2, z, z + 3, C('#3a1a12'))  # a book of sonnets
    v.box(x - 1.6, x + 1.6, y + 1.2, y + 1.4, z + 0.2, z + 2.8, C('#f2e8d0'))
    v.tube((x + 2.4, y + 0.6, z + 2), (x + 3.4, y + 0.6, z + 6), 0.4, WHITE)  # quill
    return v


def brujah():
    v = vol()
    jacket, jeans = C('#1a1a1e'), C('#3a5a8a')
    P = humanoid(v, PALE, jacket, jeans, g=1.1, hr=3.6, shoes=BLACK)
    hx, hy, hz = P['head']
    v.box(hx - 0.6, hx + 0.6, hy - 3.5, hy + 3, hz + 2.5, hz + 6.5, C('#e0203a'))  # mohawk
    eyes(v, P, C('#ff3a2a'), glow=True)
    for dz in (0, 2.5, 5):  # studs
        v.set(CX - 4.4, CY + 1.6, P['hip'] + 3 + dz, STEEL); v.set(CX + 4.4, CY + 1.6, P['hip'] + 3 + dz, STEEL)
    v.box(CX - 1.4, CX + 1.4, CY + 2.7, CY + 3.1, P['hip'] + 4, P['hip'] + 7, C('#e0203a'))  # band logo
    return v


def tremere():
    v = vol()
    robe = C('#8a1420')
    P = humanoid(v, PALE, robe, robe, robe=robe, g=1.05, hr=3.6, hold='r')
    hx, hy, hz = P['head']
    v.ellipsoid(hx, hy - 0.8, hz + 0.6, 4.4, 4.2, 4.6, robe)  # hood
    v.ellipsoid(hx, hy + 2.8, hz - 0.4, 3.2, 2.4, 3.4, (0, 0, 0), fill=False)
    v.ellipsoid(hx, hy + 0.6, hz - 0.4, 3.2, 3.0, 3.4, PALE)
    eyes(v, P, C('#ff2a4a'), glow=True)
    v.box(CX - 0.5, CX + 0.5, CY + 3, CY + 4.6, 1, P['sh'], GOLD)  # trim
    x, y, z = P['r']
    v.ellipsoid(x, y + 1, z + 3, 1.5, 1.5, 1.5, C('#e01030'), emissive=True)  # a floating drop of blood
    return v


def werewolf():
    v = vol()
    fur, dark = C('#6a6a70'), C('#3a3a40')
    P = humanoid(v, fur, fur, C('#3a4a6a'), s=1.1, g=1.35, hr=3.4, hunch=2.0, hold='both', shoes=fur)
    hx, hy, hz = P['head']
    v.ellipsoid(hx, hy + 3.4, hz - 0.8, 1.8, 3.0, 1.6, fur)  # snout
    v.set(hx, hy + 6.3, hz - 0.4, BLACK)
    v.box(hx - 1.4, hx + 1.4, hy + 3, hy + 5.6, hz - 2.4, hz - 2.0, C('#e8e0d0'))  # teeth
    for sx in (-1, 1):
        v.tapered_limb((hx + sx * 2, hy - 0.5, hz + 2.4), (hx + sx * 2.8, hy - 1, hz + 5.5), 1.2, 0.3, dark)  # ears
        x, y, z = P['l'] if sx < 0 else P['r']
        for dx in (-0.8, 0, 0.8):
            v.tapered_limb((x + dx, y + 0.8, z), (x + dx, y + 3, z - 1.4), 0.4, 0.3, C('#e8e0c8'))
    eyes(v, P, C('#ffd23a'), glow=True, gap=1.8, dz=1.2)
    v.ellipsoid(CX, CY + 2.4, P['sh'] - 4, 3, 1, 3, C('#9a9aa0'))  # chest tuft
    return v


def mage():
    v = vol()
    robe = C('#2a3a8a')
    P = humanoid(v, SKIN, robe, robe, robe=robe, g=1.0, hr=3.6, hold='r')
    beard(v, P, BEARD_W, long=6)
    eyes(v, P)
    hx, hy, hz = P['head']
    v.cyl_z(hx, hy, 5.2, hz + 2, hz + 2.6, robe)  # brim
    for i in range(10):  # tall crooked hat
        v.cyl_z(hx - i * 0.25, hy - i * 0.15, 3.6 - i * 0.34, hz + 2.6 + i, hz + 3.6 + i, robe)
    for (dx, dy, dz) in ((-3, 2.6, 6), (2.6, 2.8, 10), (-1, 3.2, 14), (3, -2, 4)):
        v.set(CX + dx, CY + dy, dz, C('#f2d24a'), emissive=True)
    x, y, z = P['r']
    v.tube((x, y, 1), (x, y, z + 10), 0.6, WOOD)
    v.ellipsoid(x, y, z + 11.5, 1.4, 1.4, 1.4, C('#8ae0ff'), emissive=True)
    return v


def santa():
    v = vol()
    red, fur = C('#c8202a'), C('#f6f2ea')
    P = humanoid(v, SKIN, red, red, g=1.4, hr=3.8, shoes=BLACK)
    v.box(CX - 5.8, CX + 5.8, CY - 4.2, CY + 4.2, P['hip'] + 1, P['hip'] + 2.2, BLACK)  # belt
    v.box(CX - 1.2, CX + 1.2, CY + 3.8, CY + 4.4, P['hip'] + 0.8, P['hip'] + 2.6, GOLD)
    v.box(CX - 0.6, CX + 0.6, CY + 3.6, CY + 4.2, P['hip'] + 3, P['sh'] - 1, fur)
    beard(v, P, fur, long=5.5, wide=1.15)
    eyes(v, P)
    hx, hy, hz = P['head']
    v.cyl_z(hx, hy, 4.2, hz + 1.8, hz + 3, fur)
    for i in range(6):
        v.cyl_z(hx - i * 0.5, hy - i * 0.4, 3.4 - i * 0.5, hz + 3 + i, hz + 4 + i, red)
    v.ellipsoid(hx - 3.4, hy - 2.6, hz + 8, 1.2, 1.2, 1.2, fur)  # pompom
    v.ellipsoid(CX, CY - 6.2, P['sh'] - 2, 4.2, 3.2, 5.0, C('#8a5a2a'))  # the sack
    v.ellipsoid(CX, CY - 6.2, P['sh'] + 3.2, 1.4, 1.4, 1.0, C('#d8b048'))
    return v


def elf():
    v = vol()
    green = C('#2a8a3a')
    P = humanoid(v, SKIN, green, C('#c8202a'), s=0.75, g=0.85, hr=3.6, hold='r', shoes=C('#2a6a2a'))
    hx, hy, hz = P['head']
    for sx in (-1, 1):
        v.tapered_limb((hx + sx * 3.2, hy, hz), (hx + sx * 5.4, hy - 0.6, hz + 1.8), 0.9, 0.3, SKIN)  # pointy ears
    for i in range(7):
        v.cyl_z(hx - i * 0.4, hy - i * 0.6, 3.8 - i * 0.5, hz + 2 + i, hz + 3 + i, green)
    v.ellipsoid(hx - 2.8, hy - 4.2, hz + 9, 1.0, 1.0, 1.0, C('#c8202a'))
    eyes(v, P)
    x, y, z = P['r']
    v.box(x - 1.8, x + 1.8, y - 0.4, y + 2.4, z, z + 3, C('#2a6ac8'))  # a present
    v.box(x - 0.4, x + 0.4, y - 0.5, y + 2.5, z, z + 3.2, GOLD)
    return v


def kallikantzaros():
    v = vol()
    fur = C('#3a2a22')
    P = humanoid(v, C('#5a4a3a'), fur, fur, s=0.8, g=0.95, hr=3.8, hunch=2.0, hold='r', shoes=C('#2a1a14'))
    hx, hy, hz = P['head']
    for sx in (-1, 1):
        v.tapered_limb((hx + sx * 3.4, hy, hz + 0.5), (hx + sx * 6.2, hy - 0.4, hz + 2.4), 1.1, 0.3, C('#5a4a3a'))
    v.ellipsoid(hx, hy - 0.6, hz + 2.2, 3.8, 3.4, 2.0, C('#2a1e18'))  # shaggy hair
    v.tapered_limb((hx, hy + 3.4, hz), (hx, hy + 5.8, hz - 1.6), 0.9, 0.5, C('#6a5040'))  # long nose
    eyes(v, P, C('#ff5a1a'), glow=True, gap=1.8, dz=0.8)
    v.tapered_limb((CX, CY - 3, 6), (CX + 2, CY - 8, 4), 0.7, 0.5, fur)  # tail
    v.tapered_limb((CX + 2, CY - 8, 4), (CX + 1, CY - 10, 8), 0.5, 0.4, fur)
    x, y, z = P['r']
    v.box(x - 0.3, x + 0.3, y, y + 7, z - 0.6, z + 1.4, STEEL)  # the saw for the world tree
    for i in range(7):
        v.set(x, y + i, z - 1.0, C('#c8ccd4'))
    v.box(x - 0.8, x + 0.8, y - 2, y, z - 0.8, z + 1.6, WOOD)
    return v


def krampus():
    v = vol()
    fur = C('#3a2620')
    P = humanoid(v, C('#5a2a22'), fur, fur, s=1.1, g=1.25, hr=3.6, hold='r', shoes=BLACK)
    for sx in (-1, 1):
        v.tapered_limb((CX + sx * 2.6, CY, 6.5), (CX + sx * 2.6, CY - 2, 4), 2.0, 1.7, fur)
    hx, hy, hz = P['head']
    for sx in (-1, 1):  # big curling goat horns
        a = (hx + sx * 2.4, hy - 0.5, hz + 2.8)
        b = (hx + sx * 5, hy - 2.5, hz + 6)
        c = (hx + sx * 6.5, hy - 1, hz + 9)
        d = (hx + sx * 5.5, hy + 1, hz + 10.5)
        v.tapered_limb(a, b, 1.2, 1.0, C('#2a221e'))
        v.tapered_limb(b, c, 1.0, 0.7, C('#2a221e'))
        v.tapered_limb(c, d, 0.7, 0.35, C('#2a221e'))
    v.tapered_limb((hx, hy + 3.4, hz - 1.8), (hx + 0.4, hy + 5, hz - 5), 0.8, 0.5, C('#d02a3a'))  # the tongue
    eyes(v, P, C('#ffb21a'), glow=True, gap=1.6, dz=0.8)
    x, y, z = P['r']
    for i in range(5):  # birch switch
        v.tube((x, y, z), (x - 2 + i, y + 1.5, z + 7 + (i % 2)), 0.3, C('#d8cfc0'))
    lx, ly, lz = P['l']
    for i in range(6):  # chain
        v.cyl_x(ly + 0.6, lz - i * 1.4, 0.8, lx - 0.4, lx + 0.4, STEEL, r_in=0.3)
    return v


def snowman():
    v = vol()
    v.ellipsoid(CX, CY, 6, 6.5, 6.5, 6.2, SNOW)
    v.ellipsoid(CX, CY, 15.5, 4.8, 4.8, 4.6, SNOW)
    v.ellipsoid(CX, CY, 23, 3.6, 3.6, 3.6, SNOW)
    for dz in (13, 16, 19):
        v.set(CX, CY + 4.7 - abs(dz - 16) * 0.25, dz, BLACK)
    v.set(CX - 1.4, CY + 3.3, 24, BLACK); v.set(CX + 1.4, CY + 3.3, 24, BLACK)
    v.tapered_limb((CX, CY + 3.2, 22.8), (CX, CY + 6.8, 22.4), 0.8, 0.3, C('#ff7a1a'))  # carrot
    v.cyl_z(CX, CY, 4.4, 19.5, 20.8, C('#c8202a'))  # scarf
    v.box(CX + 2.5, CX + 4, CY + 3.5, CY + 4.3, 13, 19.5, C('#c8202a'))
    v.cyl_z(CX, CY, 3.8, 26, 26.6, BLACK)  # hat
    v.cyl_z(CX, CY, 2.7, 26.6, 31, BLACK)
    v.cyl_z(CX, CY, 2.75, 27, 27.6, C('#c8202a'))
    for sx in (-1, 1):  # stick arms
        v.tube((CX + sx * 4.4, CY, 16), (CX + sx * 9.5, CY + 1, 20), 0.4, BROWN)
        v.tube((CX + sx * 8.5, CY + 1, 19.4), (CX + sx * 9.8, CY + 1.5, 17.6), 0.3, BROWN)
    return v


def priest():
    v = vol()
    rasa = C('#16141a')
    P = humanoid(v, SKIN, rasa, rasa, robe=rasa, g=1.15, hr=3.7, hold='r')
    beard(v, P, BEARD_G, long=6.5, wide=1.1)
    eyes(v, P)
    hx, hy, hz = P['head']
    v.cyl_z(hx, hy - 0.8, 3.0, hz + 2.6, hz + 7.4, rasa)  # kalimafki
    v.cyl_z(hx, hy - 0.8, 3.3, hz + 7.2, hz + 7.8, rasa)
    hair(v, P, BEARD_G)
    v.box(CX - 0.4, CX + 0.4, CY + 3.0, CY + 3.6, P['sh'] - 8, P['sh'] - 3, GOLD)  # cross
    v.box(CX - 1.6, CX + 1.6, CY + 3.0, CY + 3.6, P['sh'] - 5, P['sh'] - 4.4, GOLD)
    x, y, z = P['r']
    v.tube((x, y, z), (x + 0.6, y + 2.6, z + 4), 0.4, C('#3a6a2a'))  # basil for the holy water
    v.ellipsoid(x + 0.8, y + 3.2, z + 5, 1.6, 1.4, 1.4, C('#4a9a3a'))
    lx, ly, lz = P['l']
    v.cyl_z(lx, ly + 1.2, 2.0, lz - 2, lz, C('#c8ccd4'), r_in=1.3)  # the bowl
    v.cyl_z(lx, ly + 1.2, 1.3, lz - 0.6, lz - 0.4, C('#9ad8ff'), emissive=True)
    return v


# ---- a kit of parts, so the other eighty come from one line each ---------------
def _kv(s):
    name, _, col = s.partition(':')
    return name, (C(col) if col else None)


def headwear(v, P, item, col):
    hx, hy, hz = P['head']
    r = P['hr']
    top = hz + r
    if item == 'helmet':
        v.ellipsoid(hx, hy - 0.3, hz + 1.3, r + 0.4, r + 0.3, r * 0.75, col)
        v.box(hx - 0.5, hx + 0.5, hy - 5, hy + 2, top, top + 2.5, C('#c8302c'))
    elif item == 'crown':
        v.cyl_z(hx, hy, r * 0.9, top - 1, top - 0.4, col, r_in=r * 0.9 - 1)
        for a in range(0, 360, 60):
            v.tapered_limb((hx + r * 0.85 * math.cos(math.radians(a)), hy + r * 0.85 * math.sin(math.radians(a)), top - 0.5),
                           (hx + r * 0.85 * math.cos(math.radians(a)), hy + r * 0.85 * math.sin(math.radians(a)), top + 1.6), 0.6, 0.3, col)
    elif item == 'wreath':
        v.cyl_z(hx, hy - 0.4, r * 0.95, top - 1.2, top - 0.6, col, r_in=r * 0.95 - 1)
    elif item == 'hood':
        v.ellipsoid(hx, hy - 0.8, hz + 0.6, r + 0.8, r + 0.6, r + 1, col)
        v.ellipsoid(hx, hy + r * 0.8, hz - 0.4, r * 0.85, r * 0.6, r * 0.9, (0, 0, 0), fill=False)
        v.ellipsoid(hx, hy + 0.6, hz - 0.4, r * 0.85, r * 0.8, r * 0.9, P['skin'])
    elif item == 'pointy':
        v.cyl_z(hx, hy, r + 1.2, top - 1.4, top - 0.8, col)
        for i in range(9):
            v.cyl_z(hx - i * 0.25, hy - i * 0.15, r - i * 0.38, top - 0.8 + i, top + 0.2 + i, col)
    elif item == 'tophat':
        v.cyl_z(hx, hy, r + 0.8, top - 0.8, top - 0.2, col)
        v.cyl_z(hx, hy, r * 0.75, top - 0.2, top + 4.5, col)
    elif item == 'halo':
        v.cyl_z(hx, hy, 3.0, top + 1.6, top + 2.0, C('#ffe680'), r_in=2.1, emissive=True)
    elif item == 'horns':
        horns(v, P, col or C('#efe2c4'), spread=2, rise=3.5, out=0.6, r0=0.8)
    elif item == 'goathorns':
        for sx in (-1, 1):
            a, b, c = (hx + sx * 2.2, hy - 0.5, hz + 2.6), (hx + sx * 4.6, hy - 2.4, hz + 5.2), (hx + sx * 5.4, hy - 0.6, hz + 7.6)
            v.tapered_limb(a, b, 1.0, 0.8, col)
            v.tapered_limb(b, c, 0.8, 0.35, col)
    elif item == 'antlers':
        for sx in (-1, 1):
            base = (hx + sx * 2, hy - 0.5, top - 0.5)
            tip = (hx + sx * 5, hy - 1, top + 5)
            v.tube(base, tip, 0.45, col)
            for f in (0.4, 0.75):
                p = tuple(base[i] + (tip[i] - base[i]) * f for i in range(3))
                v.tube(p, (p[0] + sx * 0.5, p[1] + 1.4, p[2] + 2.2), 0.35, col)
    elif item == 'ears':
        for sx in (-1, 1):
            v.tapered_limb((hx + sx * (r - 0.4), hy, hz), (hx + sx * (r + 2.4), hy - 0.6, hz + 1.8), 0.9, 0.3, P['skin'])
    elif item == 'catears':
        for sx in (-1, 1):
            v.tapered_limb((hx + sx * 2, hy, top - 1), (hx + sx * 2.6, hy - 0.4, top + 2.2), 1.1, 0.3, col or P['skin'])
    elif item == 'mohawk':
        v.box(hx - 0.6, hx + 0.6, hy - r, hy + r * 0.7, top - 1, top + 3, col)
    elif item == 'kerchief':
        v.ellipsoid(hx, hy - 0.6, hz + 0.8, r + 0.6, r + 0.4, r + 0.4, col)
        v.ellipsoid(hx, hy + r * 0.9, hz - 0.6, r * 0.8, r * 0.6, r * 0.8, (0, 0, 0), fill=False)
        v.ellipsoid(hx, hy + 0.6, hz - 0.6, r * 0.8, r * 0.75, r * 0.75, P['skin'])
    elif item == 'flame':
        for i, (dx, dy) in enumerate(((-2, -1), (0, -1.5), (2, -1), (-1, 1), (1, 1))):
            v.tapered_limb((hx + dx, hy + dy, top - 1), (hx + dx * 1.2, hy + dy - 1, top + 3 + (i % 3)), 1.1, 0.4, col, emissive=True)
    elif item == 'snakes':
        for i, a in enumerate(range(0, 360, 36)):
            q = math.radians(a)
            v.tapered_limb((hx + 2.8 * math.cos(q), hy + 2.8 * math.sin(q) - 0.5, top - 1.5),
                           (hx + 5 * math.cos(q + 0.4), hy + 5 * math.sin(q + 0.4) - 0.5, top + 1 + i % 3), 0.8, 0.5, col)
    elif item == 'nemes':
        v.ellipsoid(hx, hy - 0.4, hz + 0.6, r + 0.6, r + 0.4, r + 0.3, col)
        for sx in (-1, 1):
            v.box(hx + sx * (r - 0.2) - 0.8, hx + sx * (r - 0.2) + 0.8, hy - 0.5, hy + 1.5, hz - 5, hz, col)
        v.ellipsoid(hx, hy + r * 0.9, hz - 0.6, r * 0.8, r * 0.6, r * 0.8, (0, 0, 0), fill=False)
        v.ellipsoid(hx, hy + 0.6, hz - 0.6, r * 0.8, r * 0.75, r * 0.75, P['skin'])
    elif item == 'cap':
        v.ellipsoid(hx, hy - 0.2, top - 0.6, r + 0.3, r + 0.3, 1.8, col)
        v.box(hx - 2, hx + 2, hy + 2, hy + 5, top - 1.4, top - 0.8, col)
    elif item in ('glasses', 'shades', 'mask', 'blindfold'):  # over the eyes: col = lens / cloth
        y = hy + r * 0.95 + 0.3
        if item == 'blindfold':
            v.box(hx - r, hx + r, y - 0.4, y + 0.3, hz - 0.1, hz + 0.8, col)
            for i, sx in enumerate((-2.2, -1.1, 0, 1.1, 2.2)):  # red drops hanging off the lace
                v.set(hx + sx, y + 0.3, hz - 1.0, C('#d81a2a'), emissive=True)
        elif item == 'mask':
            v.box(hx - 2.6, hx + 2.6, y - 0.3, y + 0.3, hz - 0.3, hz + 1.1, col)
            for sx in (-1, 1):
                v.set(hx + sx * 1.6, y + 0.4, hz + 0.4, C('#1c1418'))
        else:
            # shades: dark lenses; glasses: a lens tint (col) only on the eye itself, the frame around it
            frame = C('#1a1a1a') if item == 'shades' else C('#3a3a3a')
            for sx in (-1, 1):
                ex = hx + sx * 1.6
                if item == 'shades':
                    v.box(ex - 0.9, ex + 0.9, y, y + 0.5, hz, hz + 0.9, col)
                else:
                    for dx, dz in ((-1, 0), (1, 0), (0, 1), (0, -1)):  # the rim
                        v.set(ex + dx, y, hz + 0.4 + dz, col)
            v.set(hx, y, hz + 0.9, col if item == 'glasses' else frame)  # the bridge
    elif item == 'tinted':  # rectangular coloured glasses, frame and lens one colour
        y = hy + r * 0.95 + 0.3
        lens = tuple(min(255, int(c * 0.75 + 70)) for c in col)
        for sx in (-1, 1):
            ex = hx + sx * 1.6
            v.box(ex - 1.1, ex + 1.1, y, y + 0.4, hz - 0.3, hz + 1.1, col)
            v.box(ex - 0.5, ex + 0.5, y + 0.3, y + 0.6, hz + 0.2, hz + 0.6, lens)
            v.set(ex, y + 0.6, hz + 0.4, C('#3a1a2a'))
        v.set(hx, y, hz + 0.8, col)
    elif item == 'aviators':  # teardrop lenses on a thin metal frame
        y = hy + r * 0.95 + 0.3
        zr = round(hz + 0.4)
        for xs in ((10, 11), (14, 15)) if abs(hx - 12.5) < 0.1 else ():
            for x in xs:
                v.set(x, y, zr, col); v.set(x, y, zr - 1, col)
            v.set(xs[0] if xs[0] < 12 else xs[1], y, zr + 1, C('#c8b070'))
        v.set(12, y, zr, C('#c8b070')); v.set(13, y, zr, C('#c8b070'))
    elif item == 'sunburst':  # a golden crown of rays, standing up
        v.cyl_x(hy - 0.4, top - 0.6, 0.5, hx - r * 0.9, hx + r * 0.9, col)  # the band
        for i, a in enumerate(range(-75, 76, 25)):
            ra = math.radians(a)
            base = (hx + r * 0.85 * math.sin(ra), hy - 0.4, top - 0.6 + r * 0.25 * math.cos(ra))
            tip = (hx + (r + 2.6) * math.sin(ra), hy - 0.4, top + (3.6 if i % 2 else 2.2) * math.cos(ra))
            v.tube(base, tip, 0.3, col)
    elif item == 'kalimafki':  # the Orthodox priest's tall black hat
        v.cyl_z(hx, hy - 0.4, r * 0.85, top - 1.5, top + 3.5, col)
        v.cyl_z(hx, hy - 0.4, r * 0.95, top + 3.3, top + 3.9, col)
    elif item == 'turban':  # a wrapped cloth crown, sitting above the brow
        v.ellipsoid(hx, hy - 0.6, top + 0.6, r + 0.5, r + 0.3, 2.4, col)
        v.cyl_z(hx, hy - 0.4, r + 0.2, hz + 2.3, hz + 3.0, col)
    elif item == 'goldmask':  # a metal face over the whole face
        fy = hy + r * 0.55
        v.ellipsoid(hx, fy, hz - 0.2, r * 0.85, r * 0.55, r * 0.95, col)
        for sx in (-1.3, 1.3):
            v.set(hx + sx, fy + r * 0.5, hz + 0.4, C('#1c1418'))
        v.set(hx, fy + r * 0.62, hz - 0.5, C('#f0c890'))  # the nose catching the light
    elif item == 'lacering':  # lace rings framing a masked face
        for rr, yy in ((r + 1.4, hy + r * 0.4), (r * 0.8, hy + r * 1.15)):
            for a in range(0, 360, 12):
                q = math.radians(a)
                v.set(hx + rr * math.cos(q), yy, hz - 0.2 + rr * math.sin(q), col)
    elif item == 'nose':  # a long false nose
        v.tapered_limb((hx, hy + r * 0.9, hz - 0.2), (hx + 0.6, hy + r + 2.6, hz - 4.2), 0.9, 0.6, col)
    elif item == 'glyph':  # a glowing word on the brow
        v.box(hx - 1.4, hx + 1.4, hy + r * 0.95 - 0.4, hy + r * 0.95, hz + 1.8, hz + 2.2, col, emissive=True)
    elif item == 'thirdeye':
        v.set(hx, hy + r * 0.95 - 0.2, hz + 2, C('#ff4a6a'), emissive=True)
    elif item == 'bald':
        v.ellipsoid(hx, hy - 0.3, hz + 1, r * 0.95, r * 0.9, r * 0.9, P['skin'])


def prop(v, P, item, col):
    x, y, z = P['r']
    if item == 'spear':
        v.tube((x, y, 1), (x, y, z + 13), 0.6, WOOD)
        v.tapered_limb((x, y, z + 13), (x, y, z + 16.5), 1.0, 0.3, col or STEEL)
    elif item == 'staff':
        v.tube((x, y, 1), (x, y, z + 9), 0.6, WOOD)
        v.ellipsoid(x, y, z + 10.4, 1.2, 1.2, 1.2, col or C('#8ae0ff'), emissive=True)
    elif item == 'orb':
        v.ellipsoid(x, y + 1, z + 2.6, 1.5, 1.5, 1.5, col or C('#8ae0ff'), emissive=True)
    elif item == 'lyre':
        for dx in (-1.6, 1.6):
            v.tube((x + dx * 0.4, y + 1, z), (x + dx, y + 1, z + 5), 0.4, GOLD)
        v.box(x - 1.8, x + 1.8, y + 0.6, y + 1.4, z + 4.6, z + 5.2, GOLD)
        for dx in (-0.6, 0, 0.6):
            v.tube((x + dx, y + 1, z + 0.5), (x + dx, y + 1, z + 4.6), 0.2, WHITE)
    elif item == 'bow':
        for i in range(-5, 6):
            v.set(x, y + 1 + 1.6 * math.cos(i / 5 * 1.3), z + 1 + i, col or WOOD)
        v.tube((x, y + 0.6, z - 4), (x, y + 0.6, z + 6), 0.2, WHITE)
    elif item == 'torch':
        v.tube((x, y + 0.5, z - 2), (x, y + 0.5, z + 4), 0.6, WOOD)
        v.tapered_limb((x, y + 0.5, z + 4.5), (x, y + 0.5, z + 7.5), 1.3, 0.3, C('#ffa030'), emissive=True)
    elif item == 'sword':
        v.box(x - 1.2, x + 1.2, y + 0.4, y + 1.2, z + 1, z + 1.6, GOLD)
        v.box(x - 0.4, x + 0.4, y + 0.5, y + 1.1, z + 1.6, z + 9, col or STEEL)
    elif item == 'book':
        v.box(x - 1.8, x + 1.8, y - 0.2, y + 1.4, z, z + 3, col or C('#5a2a1a'))
        v.box(x - 1.6, x + 1.6, y + 1.4, y + 1.6, z + 0.2, z + 2.8, C('#f2e8d0'))
    elif item == 'broom':
        v.tube((x, y + 1, z + 6), (x + 0.5, y + 3, 1.5), 0.5, WOOD)
        v.ellipsoid(x + 0.6, y + 3.2, 1.6, 1.6, 1.4, 1.8, col or C('#c8a040'))
    elif item == 'shovel':
        v.tube((x, y, z - 6), (x, y + 1, z + 7), 0.7, WOOD)
        v.box(x - 2, x + 2, y - 0.2, y + 1.6, z - 10, z - 6, col or STEEL)
    elif item == 'hammer':
        v.tube((x, y, z - 1), (x, y + 2, z + 6), 0.6, WOOD)
        v.box(x - 2, x + 2, y + 1, y + 3, z + 5.5, z + 7.8, col or C('#5a5e66'))
    elif item == 'candle':
        v.cyl_z(x, y + 0.8, 0.8, z, z + 4, col or C('#f6efe0'))
        v.set(x, y + 0.8, z + 4.8, C('#ffc040'), emissive=True)
    elif item == 'cup':
        v.cyl_z(x, y, 1.5, z + 1, z + 3, col or GOLD, r_in=0.9)
        v.cyl_z(x, y, 0.6, z, z + 1, col or GOLD)
    elif item == 'scroll':
        v.cyl_x(y + 1, z + 1.5, 1.0, x - 2.2, x + 2.2, col or C('#efe2c4'))
    elif item == 'trident':
        v.tube((x, y, 1), (x, y, z + 12), 0.6, col or GOLD)
        v.box(x - 2.2, x + 2.2, y - 0.4, y + 0.4, z + 12, z + 12.8, col or GOLD)
        for dx in (-2.2, 0, 2.2):
            v.tapered_limb((x + dx, y, z + 12.4), (x + dx, y, z + 16), 0.5, 0.3, col or GOLD)
    elif item == 'wand':
        v.tube((x, y + 0.5, z), (x + 0.5, y + 2.5, z + 4), 0.3, C('#3a2a1a'))
        v.set(x + 0.6, y + 2.8, z + 4.6, col or C('#fff2a0'), emissive=True)
    elif item == 'oar':
        v.tube((x, y + 0.5, z + 6), (x + 0.5, y + 2.5, 2), 0.5, WOOD)
        v.box(x - 0.2, x + 1.2, y + 2, y + 3.4, 0, 3, WOOD)
    elif item == 'mirror':
        v.tube((x, y + 0.5, z - 1), (x, y + 0.5, z + 1), 0.4, GOLD)
        v.ellipsoid(x, y + 0.8, z + 3, 1.6, 0.5, 2.0, C('#d8f0ff'), emissive=True)
    elif item == 'lantern':
        v.box(x - 1, x + 1, y, y + 2, z - 3, z - 0.5, C('#ffd060'), emissive=True)
        v.box(x - 1.2, x + 1.2, y - 0.2, y + 2.2, z - 0.5, z, BLACK)
    elif item == 'stake':
        v.tapered_limb((x, y + 0.5, z - 1), (x, y + 3.5, z + 4), 0.6, 0.2, C('#a07a4a'))
    elif item == 'pipe':
        for i, dx in enumerate((-2, -1, 0, 1, 2)):
            v.box(x + dx - 0.4, x + dx + 0.4, y + 0.8, y + 1.4, z, z + 4 - i * 0.6, C('#c89a4a'))
    elif item == 'gift':
        v.box(x - 1.8, x + 1.8, y - 0.4, y + 2.4, z, z + 3, col or C('#2a6ac8'))
        v.box(x - 0.4, x + 0.4, y - 0.5, y + 2.5, z, z + 3.2, GOLD)
    elif item == 'saw':
        v.box(x - 0.3, x + 0.3, y, y + 7, z - 0.6, z + 1.4, STEEL)
    elif item == 'scythe':
        v.tube((x, y, 1), (x, y, z + 10), 0.5, WOOD)
        v.tapered_limb((x, y, z + 10), (x - 5, y + 1, z + 8), 0.8, 0.3, STEEL)
    elif item == 'flower':
        v.tube((x, y + 0.5, z), (x, y + 1, z + 4), 0.3, GREEN)
        v.ellipsoid(x, y + 1, z + 4.6, 1.1, 1.1, 1.0, col or C('#f2d24a'))
    elif item == 'lamp':  # a golden oil lamp held out
        v.ellipsoid(x, y + 1.6, z + 1.4, 2.4, 1.4, 1.3, col or GOLD)
        v.tapered_limb((x + 1, y + 1.6, z + 1.2), (x + 4.6, y + 1.8, z + 2.8), 0.8, 0.4, col or GOLD)
        v.tube((x - 1.6, y + 1.6, z + 1.2), (x - 2.2, y + 1.6, z + 2.2), 0.3, col or GOLD)
        v.set(x, y + 1.6, z + 2.4, col or GOLD)
    elif item == 'openbook':  # an old book held open in both hands
        yb, zb = y + 1.4, z + 0.8
        v.box(CX - 3.2, CX + 3.2, yb - 1.0, yb + 1.4, zb - 0.4, zb, col or C('#2a2626'))
        v.box(CX - 2.8, CX - 0.4, yb - 0.8, yb + 1.2, zb + 0.1, zb + 0.6, C('#e0d2ac'))
        v.box(CX + 0.4, CX + 2.8, yb - 0.8, yb + 1.2, zb + 0.1, zb + 0.6, C('#e0d2ac'))
        v.box(CX - 2.8, CX - 1.0, yb, yb + 0.6, zb + 0.8, zb + 0.9, C('#6a6050'))  # a printed plate
    elif item == 'thunder':
        for i in range(6):
            v.set(x + (1 if i % 2 else -0.5), y + 1, z + 1 + i * 1.2, C('#fff27a'), emissive=True)


def extra(v, P, item, col):
    g, ty, sh, hip = P['g'], P['ty'], P['sh'], P['hip']
    flap = POSE['step'] * 1.2
    if item == 'wings':
        for sx in (-1, 1):
            v.ellipsoid(CX + sx * 5.5 * g, ty - 3.6, sh + 0.5 + flap * sx, 3.6, 0.8, 5.2, col or WHITE)
            v.ellipsoid(CX + sx * 8.2 * g, ty - 3.8, sh + 4 + flap * sx, 1.8, 0.7, 3.0, col or WHITE)
    elif item == 'armwings':  # feathers hanging off the arms, the arms are the wings
        for sx in (-1, 1):
            v.ellipsoid(CX + sx * 6.4 * g, ty - 0.6, sh - 3 + flap * sx, 2.6, 0.9, 5.2, col)
            v.ellipsoid(CX + sx * 8.4 * g, ty - 0.8, sh - 5 + flap * sx, 1.6, 0.7, 4.0, col)
    elif item == 'tail':
        v.tapered_limb((CX, ty - 2.5, hip), (CX + 1, ty - 7, 3), 1.0, 0.5, col)
    elif item == 'cape':
        cape(v, P, col)
    elif item == 'belt':
        v.box(CX - 4.4 * g, CX + 4.4 * g, CY - 3.3 * g, CY + 3.3 * g, hip + 1, hip + 2, col)
    elif item == 'apron':
        v.box(CX - 3.4, CX + 3.4, CY + 2.4 * g, CY + 3.2 * g, hip - 4, sh - 2, col)
    elif item == 'sash':
        for i in range(9):
            v.set(CX - 3.5 + i * 0.9, CY + 2.9 * g, hip + 1 + i * 1.1, col)
    elif item == 'tie':
        v.box(CX - 0.5, CX + 0.5, CY + 2.8 * g, CY + 3.2 * g, hip + 3, sh - 1, col or RED)
    elif item == 'cravat':  # a white jabot under the chin
        v.ellipsoid(CX, CY + 3.0 * g, sh - 1.5, 1.6, 0.9, 2.4, col)
    elif item == 'frogs':  # black frog closures down a coat front
        for i in range(4):
            v.box(CX - 1.1, CX + 1.1, CY + 3.0 * g, CY + 3.4 * g, hip + 1.5 + i * 1.8, hip + 2.0 + i * 1.8, col)
    elif item == 'pendant':  # a cord and a pale bead on the chest
        for i in range(5):
            v.set(CX + 1.2 - i * 0.2, CY + 3.1 * g, sh - 1 - i, C('#c8c0b0'))
        v.ellipsoid(CX + 0.4, CY + 3.3 * g, sh - 6.5, 0.9, 0.6, 0.9, col)
    elif item == 'pouch':  # leather pouches on the belt
        for s in (-1, 1):  # one on each hip
            v.box(CX + s * 4.3 - 0.8, CX + s * 4.3 + 0.8, CY - 0.6, CY + 2.0 * g, hip - 1.8, hip + 0.6, col)
            v.box(CX + s * 4.3 - 0.8, CX + s * 4.3 + 0.8, CY + 2.0 * g, CY + 2.3 * g, hip + 0.1, hip + 0.6, C('#4a2c18'))  # the flap
    elif item == 'bandage':
        for z in range(2, int(P['head'][2] + P['hr']), 3):
            v.cyl_z(CX, CY, 4.8 * g, z, z, col, r_in=0)
    elif item == 'eyesmany':
        for i in range(26):
            a = i * 2.4
            zz = 3 + (i * 7) % int(sh)
            v.set(CX + 4.3 * g * math.cos(a), CY + 3.1 * g * math.sin(a), zz, C('#ffd23a'), emissive=True)
    elif item == 'scarf':
        hx, hy, hz = P['head']
        v.cyl_z(CX, ty, 2.4, sh + 0.2, sh + 1.4, col)
        v.box(CX + 1, CX + 2.2, ty + 1.8, ty + 2.6, sh - 5, sh + 1, col)
    elif item == 'claws':
        for hand in (P['l'], P['r']):
            x, y, z = hand
            for dz in (-0.8, 0.8):
                v.tapered_limb((x, y + 0.8, z + dz), (x, y + 3, z + dz - 1.2), 0.4, 0.3, C('#e8e0c8'))
    elif item == 'fangs':
        hx, hy, hz = P['head']
        v.set(hx - 0.7, hy + P['hr'] * 0.9, hz - 2.0, WHITE); v.set(hx + 0.7, hy + P['hr'] * 0.9, hz - 2.0, WHITE)
    elif item == 'globe':
        v.ellipsoid(CX, CY, sh + P['hr'] * 2 + 5, 5.5, 5.5, 5.0, C('#3a6ab0'))
        for a in range(0, 360, 50):
            v.set(CX + 5.4 * math.cos(math.radians(a)), CY + 5.4 * math.sin(math.radians(a)), sh + P['hr'] * 2 + 5, C('#f2e8a0'), emissive=True)
    elif item == 'chain':
        x, y, z = P['l']
        for i in range(6):
            v.cyl_x(y + 0.6, z - i * 1.4, 0.8, x - 0.4, x + 0.4, STEEL, r_in=0.3)
    elif item == 'sack':
        v.ellipsoid(CX, ty - 6, sh - 2, 4.0, 3.0, 5.0, col or C('#8a5a2a'))
    elif item == 'aura':
        for i in range(10):
            a = i * 0.63
            v.set(CX + 7 * math.cos(a), CY + 7 * math.sin(a), 2 + i * 2.2, col or C('#ffe680'), emissive=True)
    elif item == 'rocks':
        v.ellipsoid(CX - 6, CY + 4, 1.5, 2.2, 2, 1.6, C('#8a8a8a'))


def figure(skin, top, low=None, *, robe=None, s=1.0, g=1.0, hr=3.7, hunch=0.0, hold=None, shoes=C('#3a2a20'),
           hair=None, back=1.0, beard=None, eyes_=None, head=(), props=(), extras=(), sleeves=None, after=None):
    """One line per resident: a figure, then headwear, things in hand and extras ('name:#hex')."""
    def make():
        v = vol()
        sk = C(skin)
        hold_ = hold or ('r' if props else None)
        P = humanoid(v, sk, C(top), C(low or top), robe=C(robe) if robe else None, s=s, g=g, hr=hr, hunch=hunch,
                     hold=hold_, shoes=shoes, sleeves=C(sleeves) if sleeves else None)
        P['skin'] = sk
        for e in extras:
            n, c = _kv(e)
            if n in ('wings', 'cape', 'tail', 'sack'):
                extra(v, P, n, c)
        if hair:
            globals()['hair'](v, P, C(hair), back=back)
        if beard:
            globals()['beard'](v, P, C(beard[0]), long=beard[1], wide=beard[2] if len(beard) > 2 else 1.0)
        ec, glow = eyes_ or ('#1c1418', False)
        eyes(v, P, C(ec), glow=glow)
        for h in head:
            n, c = _kv(h)
            headwear(v, P, n, c)
        for p in props:
            n, c = _kv(p)
            prop(v, P, n, c)
        for e in extras:
            n, c = _kv(e)
            if n not in ('wings', 'cape', 'tail', 'sack'):
                extra(v, P, n, c)
        if after:
            after(v, P)
        return v
    return make


def beast(fur, *, head='horse', length=10, height=8, girth=3.6, leg=1.4, wings=None, horns_=None, tail=None,
          mane=None, eyes_=('#1c1418', False), rider=None, face=None, legs_col=None, scale_=1.0):
    def make():
        v = vol()
        f = C(fur)
        sx_, sy, sz = quadruped(v, f, length=length * scale_, height=height * scale_, girth=girth * scale_, leg=leg * scale_,
                                legs_col=C(legs_col) if legs_col else None)
        nod = 1.5 if POSE['work'] == 2 else 0
        if rider:  # a centaur: a human torso where the neck would be
            P = {'g': 1.0, 'ty': sy - 1}
            v.ellipsoid(CX, sy - 1, sz + 3.5, 3.6, 2.6, 4.2, C(rider[0]))
            hz = sz + 10.5
            v.ellipsoid(CX, sy - 0.6, hz, 3.4, 3.2, 3.5, C(rider[1]))
            for s in (-1, 1):
                v.tapered_limb((CX + s * 3.8, sy - 1, sz + 6), (CX + s * 4.6, sy + 3, sz + 3 + (POSE['work'] == 1) * 6 * (s > 0)), 1.2, 1.0, C(rider[1]))
            v.set(CX - 1.3, sy + 2.5, hz + 0.4, BLACK); v.set(CX + 1.3, sy + 2.5, hz + 0.4, BLACK)
            if rider[2]:
                v.ellipsoid(CX, sy - 1.4, hz + 1.2, 3.8, 3.4, 3.2, C(rider[2]))
                v.ellipsoid(CX, sy + 0.4, hz - 0.4, 2.9, 2.7, 2.9, C(rider[1]))
                v.set(CX - 1.3, sy + 2.5, hz + 0.4, BLACK); v.set(CX + 1.3, sy + 2.5, hz + 0.4, BLACK)
            if len(rider) > 3:
                prop(v, {'r': (CX + 4.6, sy + 3, sz + 3)}, rider[3], None)
        else:
            if head == 'horse':
                hp = (CX, sy + 3, sz + 6 - nod)
                v.tapered_limb((CX, sy - 1, sz), hp, 1.8, 1.4, f)
                v.ellipsoid(hp[0], hp[1] + 2, hp[2] - 0.5, 1.6, 3.0, 1.8, f)
                v.set(CX - 1.4, hp[1] + 1.4, hp[2] + 0.3, BLACK); v.set(CX + 1.4, hp[1] + 1.4, hp[2] + 0.3, BLACK)
                for s in (-1, 1):
                    v.tapered_limb((CX + s * 1, hp[1] - 0.6, hp[2] + 1.2), (CX + s * 1.3, hp[1] - 1, hp[2] + 3), 0.6, 0.3, f)
                hz_ = hp
            elif head in ('cat', 'lion', 'dog', 'woman'):
                hp = (CX, sy + 2, sz + 3.5 - nod)
                big = 3.2 if head in ('cat', 'lion') else 2.8
                if mane:
                    v.ellipsoid(hp[0], hp[1] - 0.6, hp[2], big + 1.6, 2.6, big + 1.4, C(mane))
                skin = C(face) if face else f
                v.ellipsoid(*hp, big, big * 0.9, big * 0.9, skin)
                if head == 'dog':
                    v.ellipsoid(hp[0], hp[1] + 2.4, hp[2] - 0.6, 1.4, 1.8, 1.2, f)
                if head in ('cat', 'dog'):
                    for s in (-1, 1):
                        v.tapered_limb((hp[0] + s * 1.8, hp[1] - 0.5, hp[2] + 1.8), (hp[0] + s * 2.4, hp[1] - 0.8, hp[2] + 4.4), 1.0, 0.3, f)
                ec, glow = eyes_
                v.set(hp[0] - 1.2, hp[1] + big * 0.85, hp[2] + 0.6, C(ec), emissive=glow)
                v.set(hp[0] + 1.2, hp[1] + big * 0.85, hp[2] + 0.6, C(ec), emissive=glow)
                if head == 'woman':
                    headwear(v, {'head': hp, 'hr': big, 'skin': skin}, 'nemes', C('#2a4a9a'))
                hz_ = hp
            elif head == 'dragon':
                hp = (CX, sy + 5, sz + 9 - nod)
                v.tapered_limb((CX, sy - 1, sz), hp, 2.4, 1.6, f)
                v.ellipsoid(hp[0], hp[1] + 1.6, hp[2], 2.2, 3.4, 2.0, f)
                v.set(CX - 1.3, hp[1] + 1.0, hp[2] + 1.4, C('#ffd23a'), emissive=True)
                v.set(CX + 1.3, hp[1] + 1.0, hp[2] + 1.4, C('#ffd23a'), emissive=True)
                if POSE['work']:
                    v.tapered_limb((hp[0], hp[1] + 4.5, hp[2] - 0.5), (hp[0], hp[1] + 8, hp[2] - 2), 1.0, 1.8, C('#ffa030'), emissive=True)
                hz_ = hp
            if horns_:
                for s in (-1, 1):
                    v.tapered_limb((hz_[0] + s * 1.4, hz_[1] - 0.6, hz_[2] + 1.6), (hz_[0] + s * 2.8, hz_[1] - 2.4, hz_[2] + 4.4), 0.7, 0.3, C(horns_))
        if wings:
            flap = POSE['step'] * 1.6
            for s in (-1, 1):
                v.ellipsoid(CX + s * (girth + 2.5), CY, sz + 3 + flap * s, 3.4, 4.6, 0.8, C(wings))
                v.ellipsoid(CX + s * (girth + 5.5), CY - 1, sz + 5 + flap * s, 2.0, 3.0, 0.7, C(wings))
        if tail:
            v.tapered_limb((CX, CY - length * 0.5, sz), (CX + 1, CY - length * 0.5 - 4, sz + 3), 0.9, 0.4, C(tail))
        return v
    return make


def _bob_only():  # marks a body with no legs: walking is a hop
    POSE['legs'] = False


def ghost(col, *, hair_=None, glow='#9ad8ff', mouth=False, runes=None):
    def make():
        v = vol()
        c = C(col)
        for z in range(1, 24):
            r = 3.4 + (z / 24) * 1.2 + (0.6 if z < 4 and z % 2 else 0)
            v.cyl_z(CX, CY, r, z, z, c)
        v.ellipsoid(CX, CY, 26, 4.2, 4.0, 4.2, c)
        for s in (-1, 1):
            lift = 4 if (POSE['work'] == 1 and s > 0) else 0
            v.tapered_limb((CX + s * 4, CY, 20), (CX + s * 6.5, CY + 3, 15 + lift), 1.2, 0.8, c)
        if hair_:
            v.ellipsoid(CX, CY - 1.6, 26, 4.6, 3.4, 5.5, C(hair_))
            v.ellipsoid(CX, CY + 2, 25.5, 3.4, 2.6, 3.6, c)
        v.set(CX - 1.5, CY + 3.9, 26.6, C(glow), emissive=True); v.set(CX + 1.5, CY + 3.9, 26.6, C(glow), emissive=True)
        if mouth:
            v.ellipsoid(CX, CY + 3.8, 24.2, 1.0, 0.6, 1.4, BLACK)
        if runes:  # glowing marks scattered on the body
            for i in range(9):
                a = i * 2.1
                z = 4 + (i * 5) % 17
                r = 3.4 + (z / 24) * 1.2 + 0.2
                v.set(CX + r * math.cos(a), CY + r * math.sin(a), z, C(runes), emissive=True)
        for i in range(5):  # wisps trailing off the hem
            a = i * 1.26 + POSE['step'] * 0.4
            v.tapered_limb((CX + 3.6 * math.cos(a), CY + 3.6 * math.sin(a), 2), (CX + 5 * math.cos(a + 0.5), CY + 5 * math.sin(a + 0.5), 0.5), 0.8, 0.4, c)
        _bob_only()
        return v
    return make


def firtree():
    v = vol()
    v.cyl_z(CX, CY, 1.4, 0, 4, BROWN)
    for i in range(7):
        v.cyl_z(CX, CY, 8 - i * 1.05, 4 + i * 3.4, 7 + i * 3.4, C('#2a6a3a') if i % 2 else C('#357a44'))
    for i, a in enumerate(range(0, 720, 47)):
        z = 6 + (i * 17) % 22
        r = 7.6 - (z - 4) / 3.4 * 1.05
        v.set(CX + r * math.cos(math.radians(a)), CY + r * math.sin(math.radians(a)), z,
              (C('#e83a3a'), C('#f2d24a'), C('#4a8ae8'))[i % 3], emissive=i % 2 == 0)
    v.ellipsoid(CX, CY, 31, 1.4, 1.4, 1.4, C('#ffe680'), emissive=True)
    v.set(CX - 1.5, CY + 5.5, 14, BLACK); v.set(CX + 1.5, CY + 5.5, 14, BLACK)
    _bob_only()
    return v


def sweet(body, top=None):
    def make():
        v = vol()
        b = C(body)
        for s in (-1, 1):  # little legs
            fy = CY + s * POSE['step'] * 1.6
            v.tube((CX + s * 2, fy, 0.5), (CX + s * 2, CY, 5), 0.9, b)
        if top:  # κουραμπιές: a dome under sugar
            v.ellipsoid(CX, CY, 10, 6.2, 5.0, 5.5, b)
            v.ellipsoid(CX, CY, 11, 6.0, 4.8, 5.0, C(top))
        else:  # μελομακάρονο: an oval with walnut on top
            v.ellipsoid(CX, CY, 10, 6.0, 3.6, 6.4, b)
            for dx, dz in ((-2, 15), (1, 16), (2.5, 14), (-0.5, 13)):
                v.ellipsoid(CX + dx, CY + 0.5, dz, 1.0, 3.4, 0.7, C('#c89a5a'))
        lift = 4 if POSE['work'] == 1 else 0
        for s in (-1, 1):
            v.tube((CX + s * 5.5, CY, 10), (CX + s * 8, CY + 1, 12 + (lift if s > 0 else 0)), 0.8, b)
        v.set(CX - 2, CY + 4.6, 11.5, BLACK); v.set(CX + 2, CY + 4.6, 11.5, BLACK)
        v.box(CX - 1, CX + 1, CY + 4.4, CY + 4.8, 9, 9.3, C('#7a1a1a'))
        POSE['legs'] = True
        return v
    return make


def hydra():
    v = vol()
    sk = C('#3a7a4a')
    for i in range(14):  # a coiled body on the floor
        a = i * 0.55
        r = 6.5 - i * 0.25
        v.ellipsoid(CX + r * math.cos(a), CY + r * math.sin(a), 2.5 + i * 0.25, 2.2, 2.2, 2.0, sk)
    for k, dx in enumerate((-5, -2.5, 0, 2.5, 5)):
        sway = POSE['step'] * (1 if k % 2 else -1) * 1.2 + (2 if POSE['work'] == 1 else 0)
        top = (CX + dx * 1.1, CY + 2 + sway * 0.5, 16 + (k % 2) * 3 - (3 if POSE['work'] == 2 else 0))
        v.tapered_limb((CX + dx * 0.4, CY, 5), top, 1.6, 1.1, sk)
        v.ellipsoid(top[0], top[1] + 1.2, top[2] + 0.6, 1.6, 2.4, 1.4, C('#4a9a5a'))
        v.set(top[0] - 0.8, top[1] + 2.2, top[2] + 1.4, C('#ffd23a'), emissive=True)
        v.set(top[0] + 0.8, top[1] + 2.2, top[2] + 1.4, C('#ffd23a'), emissive=True)
    _bob_only()
    return v


def marilwyd():
    v = vol()
    sheet = C('#ece6da')
    for z in range(1, 22):
        v.cyl_z(CX, CY, 3.2 + z * 0.05, z, z, sheet)
    v.tube((CX, CY + 1, 20), (CX, CY + 2, 27), 0.6, WOOD)
    v.ellipsoid(CX, CY + 3, 28, 2.0, 4.0, 2.2, C('#f6f2ea'))  # the horse skull
    v.set(CX - 1.2, CY + 4.2, 29, BLACK); v.set(CX + 1.2, CY + 4.2, 29, BLACK)
    v.box(CX - 1.6, CX + 1.6, CY + 6, CY + 7, 27, 27.4, BLACK)
    for i, c in enumerate(('#e83a3a', '#4a8ae8', '#3aa04a', '#f2d24a')):
        v.tapered_limb((CX - 1.5 + i, CY + 1, 27), (CX - 3 + i * 2, CY - 1, 20), 0.5, 0.4, C(c))
    _bob_only()
    return v


S = SKIN
NEW = {
    # Ο Όλυμπος και οι μύθοι
    'zeus': figure('#e0a882', '#f2efe8', robe='#f2efe8', g=1.3, hr=4.0, beard=('#e8e4da', 6), hair='#e8e4da', head=('crown:#e9b73c',), props=('thunder',), extras=('sash:#3a5ab0',)),
    'hera': figure('#f0c4a0', '#8a3a8a', robe='#6a2a6a', hair='#2a1a12', back=2.2, head=('crown:#e9b73c',), props=('staff:#e9b73c',)),
    'hermes': figure('#e8b48c', '#f2efe8', '#e8b48c', g=0.9, hair='#c88a3a', head=('cap:#c8a040',), props=('staff:#e9b73c',), extras=('sash:#e9b73c',), shoes=C('#e9b73c')),
    'apollo': figure('#f0c890', '#f6e6a0', robe='#fff2c0', hair='#e8b030', head=('wreath:#e9b73c',), props=('lyre',), extras=('aura:#ffe680',)),
    'artemis': figure('#f0c4a0', '#e8e4da', '#6a8a5a', g=0.9, hair='#5a3a1a', back=1.8, props=('bow',), extras=('sash:#8a6a3a',)),
    'aphrodite': figure('#f6d0b8', '#f0a0b8', robe='#f6c8d8', hair='#e8c050', back=2.6, head=('wreath:#e86aa0',), props=('mirror',)),
    'persephone': figure('#e6d8d0', '#3a2a4a', robe='#5a2a3a', hair='#1a1018', back=2.4, head=('wreath:#c83a4a',), props=('flower:#c83a4a',)),
    'pan': figure('#e0a882', '#7a5434', '#7a5434', hair='#4a2a18', beard=('#4a2a18', 2.5), head=('horns:#d8c8a8',), props=('pipe',), shoes=C('#2a1c14'), extras=('tail:#7a5434',)),
    'centaur': beast('#8a5a32', head='horse', length=11, height=8, girth=3.8, tail='#3a2418', rider=('#c88a5a', '#d8a07a', '#5a3a1a', 'bow')),
    'harpy': figure('#d8b8a0', '#6a5a4a', '#c8a030', g=0.9, hunch=1.5, hair='#3a2a1a', back=2.4, eyes_=('#ffd23a', True), shoes=C('#c8a030'), extras=('armwings:#b89870', 'claws', 'tail:#8a6a4a')),
    'siren': figure('#e0d8f0', '#3a8aa0', robe='#2a6a8a', hair='#8a3aa0', back=2.8, eyes_=('#9ad8ff', True), props=('lyre',), extras=('wings:#c8d8e8',)),
    'pegasus': beast('#f2efe8', head='horse', length=11, height=8, girth=3.6, wings='#f6f2ea', tail='#e8e4da'),
    'chimera': beast('#c8902a', head='lion', mane='#8a4a1a', length=11, height=7, girth=4.2, horns_='#e8dcc0', tail='#3a7a3a', eyes_=('#ff6a2a', True)),
    'hydra': hydra,
    'sphinx': beast('#d8a85a', head='woman', face='#c88a5a', length=11, height=6, girth=4.0, wings='#c89a4a', tail='#d8a85a'),
    'talos': figure('#c88a3a', '#b87a34', '#b87a34', s=1.2, g=1.4, hr=3.8, shoes=C('#8a5a24'), eyes_=('#ffb040', True), head=('helmet:#a86a2a',), props=('hammer',)),
    'argus': figure('#e0a882', '#5a6a8a', '#3a4a6a', g=1.1, hair='#2a1a12', extras=('eyesmany',), props=('staff',)),
    'prometheus': figure('#d8a07a', '#a89a8a', '#6a5a4a', g=1.1, hair='#3a2a1a', beard=('#3a2a1a', 3), props=('torch',), extras=('chain', 'rocks')),
    'atlas': figure('#c89a70', '#6a5a4a', '#5a4a3a', s=1.1, g=1.45, hr=3.6, hold='both', beard=('#5a4a3a', 3), extras=('globe',)),
    'tantalus': figure('#c8a080', '#8a7a6a', '#6a5a4a', g=0.8, hunch=1.5, hair='#6a6a6a', beard=('#8a8a8a', 3), props=('cup:#7a7a7a',)),
    'icarus': figure('#f0c4a0', '#f2efe8', '#e8b48c', g=0.85, hr=3.4, hair='#d8a040', extras=('wings:#f6efe0',), props=('candle',)),
    'daedalus': figure('#d8a07a', '#6a5a3a', '#4a3a2a', g=1.0, beard=('#bab4a8', 5), hair='#bab4a8', props=('scroll',), extras=('apron:#5a3a24',)),
    'narcissus': figure('#f6d6c0', '#e8e4f2', '#c8c4e2', g=0.9, hair='#e8c050', head=('wreath:#f2f2f2',), props=('mirror',)),
    'echo': figure('#e8e0f0', '#b8c8e8', robe='#a8b8e0', g=0.85, hair='#8aa0c8', back=2.4, eyes_=('#5a7ab0', False)),
    'orpheus': figure('#e0a882', '#3a8a6a', '#2a5a4a', hair='#3a2a1a', head=('wreath:#4a9a3a',), props=('lyre',)),
    'charon': figure('#a8a8b0', '#2a2a30', robe='#1a1a20', hunch=1.5, head=('hood:#1a1a20',), eyes_=('#9ad8ff', True), props=('oar',)),
    'hecate': figure('#d0c8e0', '#3a1a4a', robe='#2a1038', hair='#1a0a20', back=2.2, head=('crown:#c0c0d8',), props=('torch',), eyes_=('#c88aff', True)),
    'eros': figure('#f6d0b8', '#f6c8d8', '#f6d0b8', s=0.75, g=0.9, hr=3.8, hair='#e8c050', extras=('wings:#ffffff',), props=('bow:#e86aa0',)),
    'nike': figure('#f0c4a0', '#f2efe8', robe='#f2efe8', hair='#5a3a1a', back=1.8, head=('wreath:#e9b73c',), extras=('wings:#f6efe0', 'sash:#e9b73c')),
    'morpheus': figure('#d8c8e8', '#3a3a7a', robe='#2a2a6a', hair='#1a1a3a', head=('pointy:#2a2a6a',), eyes_=('#8a8ae8', False), extras=('aura:#a8a8ff',)),
    'empusa': figure('#e6d8d0', '#5a1a2a', robe='#3a0a18', hair='#e86a2a', back=2.6, eyes_=('#ff3a2a', True), extras=('fangs',), shoes=BRONZE),

    # Βρικόλακες
    'ventrue': figure('#e6e2dc', '#1a1a2a', '#1a1a2a', hair='#c8a050', eyes_=('#8a2a4a', False), shoes=BLACK, extras=('tie:#a01a2a',), props=('book:#1a1a1a',)),
    'gangrel': figure('#d8c8b0', '#5a4a3a', '#3a3a3a', g=1.1, hair='#6a4a2a', back=2.0, eyes_=('#ffb21a', True), extras=('claws',), head=('catears:#6a4a2a',)),
    'malkavian': figure('#e6e2dc', '#e8e4da', '#e8e4da', hair='#6a3a8a', eyes_=('#c83aff', True), extras=('belt:#3a3a3a',), props=('flower:#e83a3a',)),
    'lasombra': figure('#c8c4cc', '#0e0c12', robe='#0e0c12', hair='#0e0c12', eyes_=('#5a3aff', True), extras=('cape:#0e0c12',)),
    'ministry': figure('#c89a70', '#e9b73c', robe='#5a3a1a', hair='#1a1210', head=('nemes:#e9b73c',), eyes_=('#3aff8a', True), props=('staff:#3aff8a',)),
    'hecata': figure('#d0c8c0', '#1a1a1a', '#1a1a1a', hair='#1a1210', eyes_=('#e8e8e8', True), extras=('tie:#5a1a3a',), props=('lantern',), shoes=BLACK),
    'ravnos': figure('#c89a70', '#a0302a', '#3a2a5a', hair='#1a1210', back=1.6, eyes_=('#ffd23a', True), extras=('sash:#e9b73c',), props=('orb:#c88aff',)),
    'salubri': figure('#e6e2dc', '#f2efe8', robe='#e8e4da', hair='#bab4a8', head=('thirdeye',), props=('book:#e9b73c',)),
    'tzimisce': figure('#d8d0c8', '#3a1a1a', '#2a1010', g=1.15, hair='#1a1018', eyes_=('#ff3a2a', True), extras=('claws', 'cape:#5a0a18')),
    'caitiff': figure('#e0d8d0', '#5a6a5a', '#3a4a6a', hair='#3a2a1a', head=('cap:#3a3a3a',), props=('shovel',)),
    'thinblood': figure('#e8c8b0', '#f2efe8', '#3a4a6a', g=0.9, hair='#5a3a1a', props=('cup:#c83a4a',), extras=('apron:#e8e4da',)),

    # Θηρία, νεκροί και μάγοι
    'witch': figure('#a8c890', '#2a1a2a', robe='#2a1a2a', hair='#6a6a6a', back=2.0, head=('pointy:#1a101a',), props=('broom',)),
    'hunter': figure('#d8a07a', '#4a3a2a', '#3a3a3a', hair='#3a2a1a', beard=('#3a2a1a', 2), head=('tophat:#2a2018',), props=('stake',), extras=('cape:#2a2018',)),
    'alchemist': figure('#e0a882', '#6a3a1a', robe='#4a2a12', beard=('#8a8a8a', 4), head=('cap:#8a4a1a',), props=('orb:#7aff4a',), extras=('belt:#e9b73c',)),
    'necromancer': figure('#b8b0b8', '#1a1a1a', robe='#101010', head=('hood:#101010',), eyes_=('#7aff4a', True), props=('scythe',)),
    'golem': figure('#a07a5a', '#8a6a4a', '#8a6a4a', s=1.15, g=1.5, hr=3.6, shoes=C('#6a4a3a'), eyes_=('#ffe680', True), head=('bald', 'glyph:#ffb040')),
    'ghost': ghost('#dde6f2'),
    'zombie': figure('#8aa07a', '#5a6a5a', '#3a4a5a', hunch=1.5, hair='#3a3a2a', hold='both', eyes_=('#e8e040', False)),
    'mummy': figure('#d8ccb0', '#d8ccb0', '#d8ccb0', g=1.05, hold='both', eyes_=('#ffe040', True), extras=('bandage:#bcae90',), shoes=C('#bcae90')),
    'banshee': ghost('#c8d0e0', hair_='#e8e4f0', glow='#9ad8ff', mouth=True),
    'yeti': figure('#c8d0e0', '#f2f4fa', '#e8ecf4', s=1.15, g=1.45, hr=3.8, shoes=C('#c8d0e0'), eyes_=('#3a5aa0', False), extras=('claws',)),
    'troll': figure('#6a8a4a', '#5a4a3a', '#4a3a2a', s=1.1, g=1.45, hr=3.4, hunch=1.5, eyes_=('#ffe040', False), head=('ears',), props=('hammer:#7a7a7a',)),
    'dragon': beast('#a02a2a', head='dragon', length=13, height=8, girth=4.6, leg=1.8, wings='#6a1a1a', tail='#a02a2a'),

    # Χριστούγεννα από όλο τον κόσμο
    'reindeer': beast('#8a5a3a', head='horse', length=12, height=10, girth=3.8, tail='#f2efe8', horns_='#d8c0a0'),
    'melomakarono': sweet('#6a3a1a'),
    'kourabies': sweet('#e8d8b8', top='#fbfbfb'),
    'firtree': firtree,
    'angel': figure('#f6d8c0', '#f6f2ea', robe='#f6f2ea', hair='#e8c050', back=1.8, head=('halo',), extras=('wings:#ffffff',), props=('candle',)),
    'melchior': figure('#e8c0a0', '#e9b73c', robe='#a02a2a', beard=('#ece8e0', 5), head=('crown:#e9b73c',), props=('gift:#e9b73c',)),
    'gaspar': figure('#d8a07a', '#2a6a3a', robe='#2a5a8a', beard=('#5a3a1a', 3), head=('crown:#c0c0d8',), props=('cup:#c0c0d8',)),
    'balthazar': figure('#7a4a2a', '#8a2a8a', robe='#5a1a6a', beard=('#2a1a12', 3), head=('crown:#e9b73c',), props=('gift:#8a2a8a',)),
    'befana': figure('#e0b090', '#5a3a2a', robe='#3a2a2a', hunch=1.5, head=('kerchief:#a02a2a',), props=('broom',), extras=('sack:#5a4a3a',)),
    'dedmoroz': figure('#f0c4a0', '#2a5ab0', robe='#2a5ab0', g=1.3, beard=('#f6f2ea', 6), head=('cap:#2a5ab0',), props=('staff:#9ad8ff',), extras=('belt:#f2efe8',)),
    'snegurochka': figure('#f6e0d8', '#8ab8e8', robe='#a8d0f0', g=0.9, hair='#e8d890', back=2.4, head=('crown:#e8f4ff',), extras=('belt:#ffffff',)),
    'joulupukki': figure('#e0a882', '#c8202a', '#3a2a20', g=1.25, beard=('#f6f2ea', 5), head=('goathorns:#d8c8a8',), props=('gift:#3aa04a',), extras=('belt:#2a2a2a',)),
    'yulecat': beast('#262630', head='cat', length=12, height=7, girth=4.4, tail='#262630', eyes_=('#ffd23a', True)),
    'gryla': figure('#7a8a6a', '#5a4a3a', '#3a3a2a', s=1.15, g=1.5, hr=3.8, hair='#3a3a2a', back=2.0, head=('ears',), extras=('sack:#6a5a3a', 'claws')),
    'candlethief': figure('#e0b090', '#6a5a3a', '#4a3a2a', s=0.8, hr=3.6, hunch=1.5, head=('pointy:#5a2a1a',), props=('candle',), beard=('#6a6a6a', 2)),
    'marilwyd': marilwyd,
    'perchta': figure('#f0d8c8', '#f2efe8', robe='#e8e4da', hair='#e8e4da', back=2.4, eyes_=('#3a5aa0', False), props=('sword',), head=('kerchief:#f2efe8',)),
    'nutcracker': figure('#f0c4a0', '#c8202a', '#1a1a2a', g=1.0, hr=3.8, shoes=BLACK, head=('tophat:#1a1a2a',), beard=('#f2efe8', 2), extras=('belt:#e9b73c',), props=('sword',)),
    'toysoldier': figure('#f0c4a0', '#2a4ab0', '#f2efe8', g=0.9, hr=3.4, shoes=BLACK, head=('tophat:#1a1a1a',), props=('spear:#e9b73c',), extras=('belt:#f2efe8',)),

    # Λαογραφία
    'neraida': figure('#f0e0e8', '#f2f2ff', robe='#e0e8ff', g=0.85, hair='#e8d890', back=2.8, head=('wreath:#f2d24a',), extras=('wings:#d8f0ff',)),
    'telonio': figure('#8a7a6a', '#4a3a2a', '#3a2a1a', s=0.75, hr=4.0, hunch=1, eyes_=('#ffb21a', True), head=('cap:#a02a2a',), props=('lantern',)),
    'aeriko': ghost('#d8f0ff', glow='#3a9ae8', runes='#ffffff'),
    'strigla': figure('#c8c0b8', '#2a2a2a', robe='#1a1a1a', hunch=2, hair='#9a9a9a', back=2.2, eyes_=('#ff3a2a', True), extras=('wings:#2a2a2a', 'claws', 'fangs')),
    'koutsavlos': figure('#4a3a2a', '#3a2a22', '#3a2a22', s=0.85, g=1.1, hr=3.8, hunch=2.5, eyes_=('#ff5a1a', True), head=('goathorns:#2a1e18', 'ears'), extras=('tail:#3a2a22',), props=('saw',)),
    'lamia': figure('#b8c8a8', '#3a6a5a', robe='#2a5a4a', hair='#1a3a2a', back=2.6, eyes_=('#ffd23a', True), extras=('fangs', 'claws')),
    'drakos': figure('#c8a080', '#5a4a3a', '#4a3a2a', s=1.2, g=1.5, hr=4.0, beard=('#2a1a12', 4), hair='#2a1a12', props=('hammer:#5a5a5a',)),
    'vrontisas': beast('#262630', head='dog', length=12, height=8, girth=4.0, tail='#262630', eyes_=('#ff4a2a', True)),
}


def swirl(col, eye='#9ad8ff'):
    """Charybdis: a standing whirlpool with two eyes in it."""
    def make():
        v = vol()
        c = C(col)
        turn = POSE['step'] * 0.5 + POSE['work'] * 0.4
        for z in range(1, 26):
            r = 2.2 + z * 0.22
            a = z * 0.55 + turn
            v.cyl_z(CX, CY, r, z, z, c if z % 3 else C('#e8f4ff'), r_in=max(0, r - 1.4))
            v.set(CX + r * math.cos(a), CY + r * math.sin(a), z, C('#ffffff'))
        v.set(CX - 1.6, CY + 6.5, 20, C(eye), emissive=True); v.set(CX + 1.6, CY + 6.5, 20, C(eye), emissive=True)
        _bob_only()
        return v
    return make


def mermaid(skin, tail_col, hair_col):
    """The Gorgona: a woman's top on a fish tail, standing on its curl."""
    def make():
        v = vol()
        t = C(tail_col)
        for i, z in enumerate(range(1, 13)):
            v.ellipsoid(CX, CY - 1 + (i % 4 == 3) * 0.6, z, 3.2 - z * 0.08, 2.6 - z * 0.06, 1.0, t)
        v.ellipsoid(CX, CY - 4, 1.5, 3.4, 1.4, 1.0, t)  # the fin on the floor
        v.ellipsoid(CX, CY, 16, 3.0, 2.2, 4.0, C(skin))
        v.ellipsoid(CX, CY + 0.4, 23, 2.8, 2.6, 2.9, C(skin))
        v.ellipsoid(CX, CY - 1.2, 23.6, 3.2, 2.6, 3.8, C(hair_col))
        v.ellipsoid(CX, CY - 1.8, 18, 2.8, 1.6, 4.5, C(hair_col))
        lift = 4 if POSE['work'] == 1 else 0
        for s in (-1, 1):
            v.tapered_limb((CX + s * 3, CY, 18), (CX + s * 5, CY + 2, 13 + (lift if s > 0 else 0)), 0.9, 0.7, C(skin))
        v.set(CX - 1, CY + 2.7, 23.4, BLACK); v.set(CX + 1, CY + 2.7, 23.4, BLACK)
        v.box(CX - 1.2, CX + 1.2, CY + 1.2, CY + 2.2, 14.5, 17, C('#e9b73c'))  # a shell top
        _bob_only()
        return v
    return make


def heads(body, head, n=6, eye='#ffd23a', torso=None):
    """Scylla: a woman's torso rising out of a ring of dog heads on long necks."""
    def make():
        v = vol()
        b = C(body)
        for i in range(10):
            a = i * 0.63
            v.ellipsoid(CX + 5 * math.cos(a), CY + 5 * math.sin(a), 2.5, 2.2, 2.2, 2.0, b)
        for k in range(n):
            a = k * (2 * math.pi / n) + POSE['step'] * 0.25
            reach = 8 + (2.5 if POSE['work'] == 1 and k % 2 else 0)
            top = (CX + reach * math.cos(a), CY + reach * math.sin(a), 10 + (k % 3) * 2 - (2 if POSE['work'] == 2 else 0))
            v.tapered_limb((CX + 3 * math.cos(a), CY + 3 * math.sin(a), 4), top, 1.2, 0.9, b)
            v.ellipsoid(*top, 2.0, 2.0, 1.8, C(head))
            v.ellipsoid(top[0] + 1.6 * math.cos(a), top[1] + 1.6 * math.sin(a), top[2] - 0.4, 1.2, 1.2, 1.0, C(head))  # the snout
            v.set(top[0] + 0.8 * math.cos(a), top[1] + 0.8 * math.sin(a), top[2] + 1.4, C(eye), emissive=True)
        if torso:
            v.ellipsoid(CX, CY, 11, 3.2, 2.4, 5.0, C(torso[0]))
            v.ellipsoid(CX, CY + 0.2, 19, 3.0, 2.8, 3.1, C(torso[0]))
            v.ellipsoid(CX, CY - 1, 19.8, 3.4, 2.8, 4.0, C(torso[1]))
            v.ellipsoid(CX, CY + 1.2, 18.6, 2.4, 2.0, 2.2, C(torso[0]))
            v.set(CX - 1.1, CY + 2.9, 19.2, BLACK); v.set(CX + 1.1, CY + 2.9, 19.2, BLACK)
        _bob_only()
        return v
    return make


def firefly():
    """The Adze: a glowing firefly the size of a cat, with a vampire's grin."""
    v = vol()
    bob = POSE['step'] * 1.0 + (1.5 if POSE['work'] == 1 else 0)
    z0 = 16 + bob
    v.ellipsoid(CX, CY - 2, z0, 4.2, 6.0, 4.0, C('#3a3a26'))
    v.ellipsoid(CX, CY - 7, z0 - 0.5, 3.8, 3.6, 3.6, C('#e8ff6a'), emissive=True)
    v.ellipsoid(CX, CY + 4, z0 + 0.8, 3.2, 2.8, 3.0, C('#4a4a32'))
    v.set(CX - 1.4, CY + 6.6, z0 + 1.6, C('#ff3a2a'), emissive=True); v.set(CX + 1.4, CY + 6.6, z0 + 1.6, C('#ff3a2a'), emissive=True)
    flap = POSE['step'] * 1.2
    for s in (-1, 1):
        v.ellipsoid(CX + s * 5.5, CY - 1, z0 + 3.5 + flap * s, 5.0, 2.6, 0.7, C('#d8f0ff'))
        v.tube((CX + s * 1.5, CY + 1, z0 - 3), (CX + s * 2.5, CY + 2, z0 - 7), 0.4, C('#2a2a1a'))  # dangling legs
    v.set(CX - 0.7, CY + 6.6, z0 - 0.6, WHITE); v.set(CX + 0.7, CY + 6.6, z0 - 0.6, WHITE)
    _bob_only()
    return v


def manananggal():
    """The Manananggal: the top half of a woman, flying on bat wings, her insides trailing."""
    v = vol()
    sk, hr_ = C('#b88a78'), C('#1a1010')
    bob = POSE['step'] * 1.0 + (1.5 if POSE['work'] == 1 else 0)
    z0 = 14 + bob
    v.ellipsoid(CX, CY, z0 + 3, 3.4, 2.4, 4.2, sk)  # the torso
    v.ellipsoid(CX, CY, z0 + 3.5, 3.6, 2.6, 2.6, C('#5a1a2a'))  # a torn dark dress
    v.ellipsoid(CX, CY + 0.4, z0 + 10, 3.2, 3.0, 3.3, sk)  # the head
    v.ellipsoid(CX, CY - 1, z0 + 10.6, 3.6, 3.0, 3.6, hr_)
    v.ellipsoid(CX, CY - 2, z0 + 5, 3.2, 1.6, 6, hr_)  # long hair down the back
    v.ellipsoid(CX, CY + 1.4, z0 + 9.6, 2.6, 2.2, 2.4, sk)  # keep the face open
    v.set(CX - 1.2, CY + 3.3, z0 + 10.2, C('#ff3a2a'), emissive=True); v.set(CX + 1.2, CY + 3.3, z0 + 10.2, C('#ff3a2a'), emissive=True)
    v.set(CX - 0.5, CY + 3.3, z0 + 8.6, WHITE); v.set(CX + 0.5, CY + 3.3, z0 + 8.6, WHITE)
    flap = POSE['step'] * 1.6
    for s in (-1, 1):
        v.ellipsoid(CX + s * 6.5, CY - 2, z0 + 7 + flap * s, 4.6, 0.8, 3.4, C('#2a1418'))
        v.ellipsoid(CX + s * 10, CY - 2, z0 + 9 + flap * s, 2.4, 0.7, 2.4, C('#2a1418'))
        v.tapered_limb((CX + s * 3.2, CY, z0 + 6), (CX + s * 4.6, CY + 3, z0 + 1), 0.9, 0.7, sk)  # arms reaching
    for i, c in enumerate(('#a02a3a', '#c85a6a', '#7a1a2a')):  # what hangs below
        v.tapered_limb((CX - 1 + i, CY, z0 - 0.5), (CX - 2 + i * 2, CY + 0.5 * i, z0 - 6 - i), 0.7, 0.4, C(c))
    _bob_only()
    return v


NEW2 = {
    # Ήρωες, Τιτάνες και ό,τι άλλο έφερε ο μύθος
    'heracles': figure('#c8885a', '#c8902a', '#7a5434', s=1.1, g=1.4, beard=('#3a2a1a', 3), hair='#3a2a1a', head=('helmet:#c8902a',), props=('hammer:#6a4a2a',), extras=('cape:#c8902a',)),
    'odysseus': figure('#d8a07a', '#a07a4a', '#6a5a3a', g=1.05, beard=('#5a3a1a', 3), hair='#5a3a1a', head=('cap:#6a4a2a',), props=('oar',)),
    'penelope': figure('#f0c4a0', '#e8e4da', robe='#c8b8a0', hair='#3a2a1a', back=2.2, head=('kerchief:#8a6a4a',), props=('scroll:#e8e4da',)),
    'circe': figure('#e8c8a8', '#3a6a3a', robe='#2a5a3a', hair='#e8a030', back=2.6, eyes_=('#7aff4a', True), props=('wand:#7aff4a',), extras=('aura:#7aff4a',)),
    'perseus': figure('#e8b48c', '#c8a040', '#5a3a2a', hair='#5a3a1a', head=('helmet:#a8a8b0',), props=('mirror',), extras=('wings:#f6efe0', 'sack:#5a4a3a'), shoes=C('#e9b73c')),
    'gorgons': figure('#7aa07a', '#5a2a5a', robe='#3a1a3a', g=1.1, eyes_=('#ffd23a', True), head=('snakes:#3a7a3a',), extras=('wings:#c8902a', 'claws')),
    'tiresias': figure('#d8b090', '#8a8a7a', robe='#6a6a5a', hunch=1.5, beard=('#e8e4da', 5), hair='#e8e4da', eyes_=('#e8e8e8', False), props=('staff:#8a6a4a',)),
    'graeae': figure('#b8b0a8', '#6a6a6a', robe='#4a4a4a', hunch=2.5, hair='#d8d8d8', back=2.2, eyes_=('#ffe680', True), props=('staff:#6a5a4a',)),
    'kronos': figure('#b89a70', '#3a3a3a', robe='#2a2a2a', s=1.2, g=1.5, hr=4.0, beard=('#d8d8d0', 7), hair='#d8d8d0', eyes_=('#ff6a2a', True), props=('scythe',)),
    'eris': figure('#e0c0a0', '#6a1a2a', robe='#4a0a18', hair='#1a1018', back=2.4, eyes_=('#ff3a2a', True), props=('orb:#e9b73c',)),
    'hypnos': figure('#e0d8f0', '#5a5a9a', robe='#4a4a8a', hair='#2a2a5a', eyes_=('#6a6aa8', False), head=('wreath:#c83a8a',), extras=('wings:#8a8ad8', 'aura:#c8c8ff'), props=('cup:#c83a8a',)),
    'thanatos': figure('#c8c4cc', '#1a1a22', robe='#101018', hair='#101018', eyes_=('#9ad8ff', True), extras=('wings:#1a1a22',), props=('sword:#a8a8b0',)),
    'nemesis': figure('#f0c4a0', '#e8e4da', robe='#a8a8b0', hair='#3a2a1a', back=1.8, head=('crown:#a8a8b0',), props=('sword',), extras=('wings:#e8e4da',)),
    'midas': figure('#e8c090', '#e9b73c', robe='#c8902a', g=1.2, beard=('#8a6a3a', 3), head=('crown:#e9b73c', 'ears'), props=('cup:#e9b73c',), extras=('aura:#ffe680',), shoes=GOLD),
    'arachne': figure('#d8b8a8', '#3a2a3a', robe='#2a1a2a', g=0.95, hair='#1a1018', back=2.0, eyes_=('#c83a3a', True), extras=('claws', 'eyesmany')),
    'asclepius': figure('#d8a07a', '#f2efe8', robe='#e8e4da', beard=('#bab4a8', 4), hair='#bab4a8', props=('staff:#3a7a3a',), extras=('sash:#3a7a3a',)),
    'scylla': heads('#3a5a6a', '#5a5a4a', n=6, torso=('#b8c8c0', '#2a4a5a')),
    'charybdis': swirl('#2a6a9a'),
    'typhon': figure('#6a7a4a', '#4a3a2a', '#3a5a3a', s=1.25, g=1.55, hr=3.8, eyes_=('#ff6a1a', True), head=('snakes:#4a7a3a', 'horns:#2a2a2a'), extras=('wings:#3a2a1a', 'tail:#3a5a3a', 'claws')),
    'moirai': figure('#e8d0c0', '#e8e4da', robe='#a8a0b8', hunch=1, hair='#c8c8c8', back=2.4, head=('kerchief:#6a5a8a',), props=('scroll:#e8e4da',)),
    'pandora': figure('#f0c4a0', '#f0a0b8', robe='#e8c8d8', hair='#c88a3a', back=2.4, head=('wreath:#e9b73c',), props=('gift:#e9b73c',)),
    'theseus': figure('#d8a07a', '#a02a2a', '#6a5a3a', hair='#3a2a1a', head=('helmet:#b87a34',), props=('sword',), extras=('sash:#e8e4da',)),
    'achilles': figure('#e0a882', '#c8902a', '#a02a2a', g=1.15, hair='#e8b030', head=('helmet:#c8902a',), props=('spear',), extras=('cape:#a02a2a',), shoes=C('#5a3a1a')),

    # Νεοελληνική λαογραφία
    'digenis': figure('#d0956a', '#6a2a2a', '#3a3a3a', s=1.15, g=1.45, beard=('#2a1a12', 4), hair='#2a1a12', head=('helmet:#8a8a9a',), props=('hammer:#6a4a2a',), extras=('cape:#3a2a5a',)),
    'gorgona': mermaid('#e8d0c0', '#2a8a8a', '#e8c050'),
    'karagiozis': figure('#f0c2ae', '#4a9a5a', '#f0c2ae', g=0.95, hr=4.5, hunch=2.5, hold='up', shoes=C('#f0c2ae'), head=('nose:#f0b0a0',),
                         eyes_=('#141014', False), after=lambda v, P: _karagiozis(v, P)),
    'hatziavatis': figure('#e0b090', '#3a6a3a', robe='#2a4a2a', g=1.0, beard=('#6a6a6a', 2), head=('cap:#c8302c',), props=('book:#5a3a1a',)),
    'veligekas': figure('#e0b090', '#f2efe8', '#2a2a2a', g=1.2, beard=('#2a1a12', 2), head=('cap:#a02a2a',), props=('sword',), extras=('belt:#c8302c', 'sash:#e9b73c')),
    'baboulas': figure('#6a6070', '#342a32', robe='#262026', s=1.15, g=1.35, hunch=2, eyes_=('#ffd23a', True), head=('hood:#262026',), extras=('sack:#5a4a32', 'claws')),
    'stoicheio': ghost('#6a7a5e', glow='#7aff4a', runes='#7aff4a'),
    'mora': ghost('#5a4a6e', hair_='#1a1020', glow='#e85aff', mouth=True),
    'vasilopita': sweet('#d89a4a', top='#e8b860'),
    'babayaga': figure('#c8b090', '#5a4a3a', robe='#3a3a2a', hunch=2.5, hair='#d8d8d8', back=1.6, eyes_=('#ffd23a', True), head=('kerchief:#a02a2a',), props=('broom',), extras=('claws',)),

    # Βρικόλακες από παντού
    'banuhaqim': figure('#a87a5a', '#2a2a2a', '#2a2a2a', hair='#1a1210', eyes_=('#3affd8', True), head=('hood:#3a3a3a',), props=('sword:#c8c8d0',), extras=('sash:#a02a2a',)),
    'baali': figure('#c8b0a8', '#3a0a10', robe='#2a0508', eyes_=('#ff3a2a', True), head=('horns:#2a1a1a',), extras=('tail:#3a0a10', 'claws', 'aura:#ff3a2a')),
    'ghoul': figure('#d8b8a0', '#5a5a6a', '#3a3a4a', g=0.95, hunch=1, hair='#5a4a3a', props=('lantern',), extras=('apron:#8a7a6a',)),
    'inquisitor': figure('#e0b090', '#2a3a2a', '#2a2a2a', hair='#3a2a1a', head=('cap:#1a1a1a',), props=('torch:#c83aff',), extras=('belt:#1a1a1a',), shoes=BLACK),
    'dhampir': figure('#e6e0d8', '#3a2a2a', '#2a2a2a', hair='#e8e4da', back=1.8, eyes_=('#c8202a', True), props=('stake',), extras=('cape:#5a0a18', 'fangs')),
    'lilith': figure('#e8d8d0', '#1a0a10', robe='#2a0a18', hair='#1a0a10', back=3.0, eyes_=('#ff3a2a', True), head=('crown:#8a1a2a',), extras=('wings:#1a0a10', 'aura:#8a1a2a')),
    'jiangshi': figure('#c8d8c0', '#2a3a6a', robe='#1a2a5a', hold='both', eyes_=('#e8e8e8', False), head=('cap:#1a1a2a', 'kerchief:#f2d24a'), shoes=BLACK),
    'strigoi': figure('#d8d0c8', '#4a2a1a', robe='#2a1a10', hunch=1, hair='#c83a1a', back=1.8, eyes_=('#ff3a2a', True), extras=('fangs', 'claws')),
    'upir': figure('#d0b8b0', '#7a2a2a', '#3a2a2a', g=1.1, hair='#3a2a1a', beard=('#3a2a1a', 2), eyes_=('#ff3a2a', True), head=('cap:#5a3a2a',), extras=('fangs',)),
    'adze': firefly,
    'aswang': figure('#a8806a', '#1a1a1a', robe='#2a2a2a', hunch=1.5, hair='#1a1210', back=2.8, eyes_=('#ffd23a', True), extras=('claws', 'tail:#1a1a1a')),
    'manananggal': manananggal,
    'chupacabra': beast('#6e7e64', head='dog', length=12, height=8, girth=3.8, tail='#4a5a4a', horns_='#2a3a2a', eyes_=('#ff3a2a', True)),
    'baobhansith': figure('#f0e0e0', '#2a8a4a', robe='#1a6a3a', g=0.9, hair='#e8c050', back=3.0, eyes_=('#c83a3a', True), extras=('fangs',)),
    'vetala': figure('#b8a8c0', '#5a3a6a', robe='#3a2a4a', hunch=1, hair='#e8e4f0', back=2.4, eyes_=('#c88aff', True), extras=('aura:#c88aff', 'claws')),
    'impundulu': beast('#e8e4f0', head='dragon', length=9, height=7, girth=3.0, wings='#f6f2ff', tail='#c8c8e8', scale_=0.9),
    'draugr': figure('#8a9a9a', '#4a4a4a', '#3a3a3a', g=1.25, beard=('#a8a8a0', 5), hair='#a8a8a0', eyes_=('#9ad8ff', True), head=('helmet:#6a6a6a',), props=('sword',), extras=('cape:#3a3a5a',)),
    'camazotz': figure('#5a3c3a', '#3e2826', '#3e2826', g=1.1, hunch=1.5, eyes_=('#ffd23a', True), head=('catears:#3e2826',), extras=('wings:#2e1a1c', 'claws', 'fangs')),
    'count': figure('#e6e2dc', '#1a1a1a', '#1a1a1a', g=1.05, hair='#1a1210', eyes_=('#c8202a', True), extras=('cape:#7a0a18', 'tie:#f2efe8'), shoes=BLACK),

    # Και τρεις ακόμα
    'scrooge': figure('#e8c8b0', '#2a2a2a', '#2a2a2a', g=0.85, hunch=2, hair='#d8d8d8', head=('tophat:#1a1a1a',), props=('candle',), extras=('scarf:#5a2a2a',), shoes=BLACK),
    'evander': figure('#f0c8a8', '#2a5ad8', '#1e1e26', g=0.95, hair='#1a1210', back=1.2, head=('ears',), sleeves='#f4f4f6',
                      extras=('cravat:#ffffff', 'belt:#6a4428', 'pouch:#7a4a28'), shoes=C('#2a1c14')),
    'halanor': figure('#e8c0a0', '#2a5ad8', '#2a5ad8', g=1.1, hair='#1a1210', back=0.8, beard=('#1a1210', 2.5), head=('ears',),
                      extras=('frogs:#15151c', 'pendant:#eee6c8', 'belt:#6a4428', 'pouch:#7a4a28'), shoes=C('#2a1c14')),
}


# ---- tailoring: paint onto what is already sculpted --------------------------
def _exposed(v):
    p = np.pad(v.occ, 1)
    inner = p[2:, 1:-1, 1:-1] & p[:-2, 1:-1, 1:-1] & p[1:-1, 2:, 1:-1] & p[1:-1, :-2, 1:-1] & p[1:-1, 1:-1, 2:] & p[1:-1, 1:-1, :-2]
    return v.occ & ~inner


def recolor(v, col, fn):
    """Repaint the outside of everything in one colour: fn(x, y, z) gives the new colour or None."""
    m = _exposed(v) & (v.rgb == np.array(col, np.uint8)).all(-1)
    for z, y, x in zip(*np.nonzero(m)):
        c = fn(int(x), int(y), int(z))
        if c is not None:
            v.rgb[z, y, x] = c


def front(v, x0, x1, z0, z1, col, only=None, emissive=False):
    """Paint the voxel nearest the viewer in each column of a block. col may be fn(x, z).
    only: paint just where that voxel is one of these colours (so a beard or a hand in front is left alone)."""
    keep = [np.array(c, np.uint8) for c in only] if only else None
    for z in range(int(round(z0)), int(round(z1)) + 1):
        for x in range(int(round(x0)), int(round(x1)) + 1):
            if not (0 <= z < H and 0 <= x < W):
                continue
            ys = np.nonzero(v.occ[z, :, x])[0]
            if not len(ys):
                continue
            y = ys.max()
            if keep is not None and not any((v.rgb[z, y, x] == k).all() for k in keep):
                continue
            c = col(x, z) if callable(col) else col
            if c is not None:
                v.rgb[z, y, x] = c
                v.emi[z, y, x] = emissive


def vee(v, P, col, low, w_top=1.8, w_low=0.3, only=None):
    """A V of shirt (or tee) in an open collar, from the neck down to z = low."""
    sh = P['sh']
    for z in range(int(low), int(sh) + 1):
        w = w_low + (w_top - w_low) * (z - low) / max(1, sh - low)
        front(v, CX - w, CX + w, z, z, col, only=only)


def curls(v, P, col, n=8, lift=0.6):
    """Curly hair: bumps over the crown, ear to ear, clear of the face."""
    hx, hy, hz = P['head']
    r = P['hr']
    for i in range(n):
        a = math.pi * i / (n - 1)
        v.ellipsoid(hx + r * 0.9 * math.cos(a), hy - 0.6 + 0.8 * (i % 2), hz + r * 0.8 * math.sin(a) + lift, 1.4, 1.4, 1.2, col)


def side_hair(v, P, col, low=4.2):
    """Long straight hair falling in front of the shoulders, framing the face."""
    hx, hy, hz = P['head']
    r = P['hr']
    for sx in (-1, 1):
        v.ellipsoid(hx + sx * (r - 0.2), hy - 0.2, hz - low * 0.8, 1.3, 1.6, low, col)


# The clans, each on one of the chronicle's own (user's picks, 12-16): the look only, names stay.
# Each one is tailored from its photo: sculpt with figure(), then paint the clothes on in after().
JACKET_B, FLEECE, TURTLE = C('#7a4a2c'), C('#e6dcc6'), C('#f2f0ea')


def _brujah(v, P):  # suede shearling jacket worn open over a white turtleneck, a pendant on a cord, aviators
    sh, hip, ty = P['sh'], P['hip'], P['ty']
    v.cyl_z(CX, ty, 1.9, sh - 0.4, sh + 0.4, TURTLE)
    front(v, CX - 1.6, CX + 1.6, hip, sh, TURTLE, only=(JACKET_B,))
    for z in range(int(sh - 7), int(sh) + 1):  # the fleece lapels down both edges
        w = 1.7 + (z - (sh - 7)) * 0.22
        front(v, CX - w - 1.0, CX - w, z, z, FLEECE, only=(JACKET_B,))
        front(v, CX + w, CX + w + 1.0, z, z, FLEECE, only=(JACKET_B,))
    for a in range(0, 360, 10):  # the big fleece collar round the back of the neck
        if 45 < a < 135:
            continue
        q = math.radians(a)
        for rr in (2.8, 3.6):
            for dz in (-0.6, 0.3):
                v.set(CX + rr * math.cos(q), ty + rr * math.sin(q), sh + dz, FLEECE)
    cord = C('#26262e')
    for i in range(6):
        front(v, CX - 1.4 + i * 0.25, CX - 1.4 + i * 0.25, sh - i, sh - i, cord, only=(TURTLE,))
        front(v, CX + 1.4 - i * 0.25, CX + 1.4 - i * 0.25, sh - i, sh - i, cord, only=(TURTLE,))
    front(v, CX - 0.4, CX + 0.4, sh - 7, sh - 6, C('#d8d8e0'), only=(TURTLE,))


LEATHER = C('#18181c')


def _gangrel(v, P):  # black leather jacket with a zip, round gold glasses, long straight black hair
    sh, hip = P['sh'], P['hip']
    side_hair(v, P, C('#0e0a0c'))
    recolor(v, LEATHER, lambda x, y, z: C('#30303a') if (x * 7 + z * 3 + y) % 9 == 0 else None)  # the leather's shine
    front(v, CX + 1, CX + 1, hip, sh - 1, C('#8a8a94'), only=(LEATHER, C('#30303a')))
    front(v, CX - 2.6, CX - 1.2, sh - 2, sh, C('#26262e'), only=(LEATHER, C('#30303a')))
    front(v, CX + 1.8, CX + 3.0, sh - 2, sh, C('#26262e'), only=(LEATHER, C('#30303a')))


SUIT_H, SHIRT_H, SKIN_H = C('#1c1e2a'), C('#9aa8c0'), C('#e0c0a0')


def _hecata(v, P):  # dark suit, blue-grey shirt, black tie, a watch chain, sunken black eyes, an old book open
    sh, hip, ty, g = P['sh'], P['hip'], P['ty'], P['g']
    hx, hy, hz = P['head']
    v.ellipsoid(CX, ty, hip + 0.4, 4.5 * g, 3.2 * g, 2.4, SUIT_H)  # the jacket's skirt over the trousers
    lapel = C('#2c2e40')
    vee(v, P, SHIRT_H, sh - 5, only=(SUIT_H,))
    for z in range(int(sh - 5), int(sh) + 1):
        w = 0.3 + 1.5 * (z - (sh - 5)) / 5 + 1
        front(v, CX - w, CX - w, z, z, lapel, only=(SUIT_H,))
        front(v, CX + w, CX + w, z, z, lapel, only=(SUIT_H,))
    front(v, CX - 0.4, CX + 0.4, sh - 5, sh - 0.5, C('#0c0c10'), only=(SHIRT_H,))
    for dx, dz in ((-2.6, -2), (-2.9, -3), (-2.8, -4), (-2.4, -5)):
        front(v, CX + dx, CX + dx, sh + dz, sh + dz, C('#c8ccd4'), only=(SUIT_H, lapel))
    for sx in (-1, 1):
        ex = hx + sx * 1.6
        front(v, ex - 0.5, ex + 0.5, hz - 0.6, hz - 0.6, C('#5a3e40'), only=(SKIN_H,))  # the shadow under each eye
        front(v, ex - 0.5, ex + 0.5, hz + 0.4, hz + 0.4, C('#0a0608'))
    curls(v, P, C('#1e1410'))


RASSA = C('#101012')


def _lasombra(v, P):  # an Orthodox priest: black rassa, kalimafki, long grey beard, hair in a bun, pectoral cross
    sh = P['sh']
    hx, hy, hz = P['head']
    r = P['hr']
    gold = C('#e9b73c')
    front(v, CX - 0.4, CX + 0.4, sh - 12, sh - 6, gold, only=(RASSA, C('#141416')))
    front(v, CX - 1.6, CX + 1.6, sh - 8, sh - 8, gold, only=(RASSA, C('#141416')))
    for i in range(4):  # its chain
        front(v, CX - 2 + i * 0.4, CX - 2 + i * 0.4, sh - 2 - i, sh - 2 - i, gold, only=(C('#141416'),))
        front(v, CX + 2 - i * 0.4, CX + 2 - i * 0.4, sh - 2 - i, sh - 2 - i, gold, only=(C('#141416'),))
    v.ellipsoid(hx, hy - r - 0.4, hz - 1.4, 1.6, 1.4, 1.6, C('#6a6a6a'))


DRESS_M, DRESS_M2 = C('#1e3a6a'), C('#1a3260')


def _malkavian(v, P):  # gold mask in lace rings, a sheer blue high-necked dress with faded flowers
    def flowers(x, y, z):
        h = (x * 31 + y * 17 + z * 13) % 19
        return C('#8a6a96') if h == 0 else C('#4a6aaa') if h in (5, 11) else None
    recolor(v, DRESS_M, flowers)
    recolor(v, DRESS_M2, flowers)


SKIN_N, JACK_N = C('#c84434'), C('#3a4458')


def _nosferatu(v, P):  # raw red skin, black round the eyes, pale blue eyes, pointed ears, plaid shirt, grey jacket
    sh = P['sh']
    hx, hy, hz = P['head']
    dark, light = C('#8a1e1a'), C('#e8907a')
    recolor(v, SKIN_N, lambda x, y, z: (dark if (x * 13 + y * 7 + z * 29) % 9 in (0, 4) else light if (x * 13 + y * 7 + z * 29) % 9 == 2 else None) if z > sh else None)
    for sx in (-1, 1):
        ex = hx + sx * 1.6
        front(v, ex - 0.5, ex + 0.5, hz - 0.6, hz + 0.4, C('#1a1214'), only=(SKIN_N, dark, light))
        front(v, ex, ex, hz + 0.4, hz + 0.4, C('#cfeeff'), emissive=True)
    vee(v, P, lambda x, z: C('#8a9ac8') if x % 3 == 0 or z % 3 == 0 else C('#2e3e72'), sh - 6, w_top=2.2, only=(JACK_N,))
    curls(v, P, C('#141014'))


HAIR_R, SKIN_M = C('#3a1a14'), C('#f0d8cc')


def _ministry(v, P):  # black lace blindfold with red drops, a gold crown of rays, dark hair going red, red lips, cowl
    sh, ty = P['sh'], P['ty']
    hx, hy, hz = P['head']
    r = P['hr']
    side_hair(v, P, HAIR_R, low=5.0)
    recolor(v, HAIR_R, lambda x, y, z: C('#a03c1e') if z < hz - 3 else C('#6a2818') if z < hz - 1 else None)
    front(v, hx - 0.5, hx + 0.5, hz - 2.4, hz - 2.4, C('#c81a2a'), only=(SKIN_M,))
    v.cyl_z(CX, ty, 2.9, sh - 1.6, sh - 0.6, C('#1a1a1e'), r_in=1.8)  # the cowl, under the chin


DRESS_T, SKIRT_T, SKIN_T, LACE = C('#a8182a'), C('#8a1020'), C('#f6d8c4'), C('#140a0c')


def _toreador(v, P):  # red-and-black damask gown, square lace neckline, laced corset, black mask with a red flower
    sh, hip = P['sh'], P['hip']
    hx, hy, hz = P['head']
    r = P['hr']
    front(v, CX - 2.2, CX + 2.2, sh - 2.5, sh, SKIN_T, only=(DRESS_T,))
    front(v, CX - 2.6, CX + 2.6, sh - 3, sh - 3, LACE, only=(DRESS_T,))
    front(v, CX - 1.2, CX + 1.2, hip - 1, sh - 4, LACE, only=(DRESS_T, SKIRT_T))
    for z in range(int(hip), int(sh - 4), 2):
        front(v, CX - 1, CX - 1, z, z, C('#b8b8c0'), only=(LACE,))
        front(v, CX + 1, CX + 1, z, z, C('#b8b8c0'), only=(LACE,))
    damask = lambda x, y, z: C('#24080e') if (x * 5 + y * 3 + z * 7) % 7 in (0, 3) else None
    recolor(v, DRESS_T, damask)
    recolor(v, SKIRT_T, damask)
    v.set(hx, hy + r * 0.95 + 0.6, hz + 1.3, C('#e81a2a'))
    v.set(hx, hy + r * 0.95 + 0.6, hz + 2.0, C('#e81a2a'))
    front(v, hx - 0.5, hx + 0.5, hz - 2, hz - 2, C('#c81a2a'), only=(SKIN_T,))
    side_hair(v, P, C('#e8c878'), low=3.6)


HAIR_T, SKIN_TR = C('#141014'), C('#ece4ec')


def _tremere(v, P):  # a cloud of black curls with a fringe, white face, pink glasses, black lips, silver pendants
    sh = P['sh']
    hx, hy, hz = P['head']
    r = P['hr']
    for a in range(0, 360, 30):  # big curly hair all round, clear of the face
        if 45 < a < 135:
            continue
        q = math.radians(a)
        for dz in (-3.4, -1.0, 1.6):
            v.ellipsoid(hx + (r + 0.8) * math.cos(q), hy + (r + 0.4) * math.sin(q) * 0.85, hz + dz, 1.6, 1.6, 1.5, HAIR_T)
    curls(v, P, HAIR_T, n=9, lift=1.0)
    front(v, hx - 2.6, hx + 2.6, hz + 1.7, hz + 2.8, HAIR_T, only=(SKIN_TR,))
    front(v, hx - 0.6, hx + 0.6, hz - 1.9, hz - 1.9, C('#1a1018'), only=(SKIN_TR,))
    silver = C('#c8c8d0')
    front(v, CX, CX, sh - 4, sh - 3, silver, only=(C('#141418'),))
    front(v, CX - 2.4, CX - 2.4, sh - 2, sh - 2, silver, only=(C('#141418'),))
    front(v, CX + 2.4, CX + 2.4, sh - 2, sh - 2, silver, only=(C('#141418'),))


VEST, SHIRT_V = C('#1e2a52'), C('#f2f2f6')


def _ventrue(v, P):  # navy waistcoat over a white shirt, red-and-blue striped tie, full beard, arms folded
    sh, hip, g = P['sh'], P['hip'], P['g']
    recolor(v, VEST, lambda x, y, z: SHIRT_V if (abs(x - CX) > 3.9 * g and z > sh - 5.5) or z > sh + 0.4 else None)
    vee(v, P, SHIRT_V, sh - 4.5, w_top=1.4, w_low=0.4, only=(VEST,))
    front(v, CX - 0.4, CX + 0.4, sh - 7, sh - 0.4, lambda x, z: C('#b81a2a') if z % 2 else C('#2a3a8a'), only=(SHIRT_V, VEST))
    for z in (hip + 1, hip + 3, hip + 5):
        front(v, CX + 0.4, CX + 0.4, z, z, C('#4a5a8a'), only=(VEST,))


CARD, SHIRT_B, SKIN_B = C('#141418'), C('#b8c4d4'), C('#d8b090')


def _banuhaqim(v, P):  # black turban, script on the brow, marks under the eyes, open black cardigan with white trim
    sh, hip = P['sh'], P['hip']
    hx, hy, hz = P['head']
    front(v, CX - 1.3, CX + 1.3, hip - 2, sh, SHIRT_B, only=(CARD,))
    for sx in (-1, 1):
        front(v, CX + sx * 2.1, CX + sx * 2.1, hip - 2, sh, lambda x, z: C('#5a6a8a') if z % 3 == 0 else C('#e8e8f0'), only=(CARD,))
        front(v, CX + sx * 1.2, CX + sx * 1.2, sh - 1, sh, C('#dae2ec'), only=(SHIRT_B,))
        front(v, hx + sx * 2.3, hx + sx * 2.3, hz - 0.6, hz - 0.6, CARD, only=(SKIN_B,))
    front(v, CX - 0.4, CX + 0.4, sh - 4, sh - 4, C('#c8c8d0'), only=(SHIRT_B,))


JACK_R, SKIN_R = C('#a8182a'), C('#ecd4c4')


def _ravnos(v, P):  # red houndstooth jacket over a black tee, black and red paint round the eyes, a long nose
    sh, hip = P['sh'], P['hip']
    hx, hy, hz = P['head']
    tee = C('#141418')
    vee(v, P, tee, sh - 5, w_top=2.0, only=(JACK_R,))
    front(v, CX - 1.5, CX + 1.5, hip, sh - 5, tee, only=(JACK_R,))
    recolor(v, JACK_R, lambda x, y, z: C('#16101a') if (x + z) % 2 == 0 and (x // 2 + z // 2) % 2 == 0 else None)
    front(v, hx + 0.6, hx + 2.6, hz - 0.8, hz + 1.4, C('#1a1218'), only=(SKIN_R,))
    front(v, hx - 2.6, hx - 0.6, hz - 0.4, hz + 1.0, C('#c84a2a'), only=(SKIN_R,))
    curls(v, P, C('#120c0e'))


KG_SKIN, KG_GREEN = C('#f0c2ae'), C('#4a9a5a')


def _karagiozis(v, P):  # the shadow puppet: bald with a black tuft, huge eyes, long nose, red cheek, a long jointed arm,
    sh, hip, ty, g = P['sh'], P['hip'], P['ty'], P['g']  # a hump, a patched green vest and shorts, bare legs and feet
    hx, hy, hz = P['head']
    r = P['hr']
    dark, yellow, red, ink = C('#2c6a3a'), C('#f2d040'), C('#d8344a'), C('#141014')
    v.ellipsoid(CX, ty - 3.0, sh - 2.5, 3.4 * g, 2.2, 3.2, KG_GREEN)  # the hump
    recolor(v, KG_SKIN, lambda x, y, z: KG_GREEN if hip - 4 <= z <= hip + 1 and abs(x - CX) <= 4.3 else None)  # shorts
    # the arm's rivets, as on the leather puppet: shoulder, upper arm, elbow, forearm
    elbow, hand = (CX + 6.6 * g, ty - 1.0, sh + 8), P['r']
    joints = [(CX + 4.8 * g, ty, sh - 1), (CX + 5.7 * g, ty - 0.5, sh + 3.5), elbow,
              tuple((a + b) / 2 for a, b in zip(elbow, hand))]
    recolor(v, KG_GREEN, lambda x, y, z: dark if z > sh - 2 and any(
        (x - jx) ** 2 + (y - jy) ** 2 + (z - jz) ** 2 < 2.2 for jx, jy, jz in joints) else None)
    # the vest: yellow trim down both edges, a white shirt with a chain between, a red patch, a red sash
    front(v, CX - 1.3, CX + 1.3, hip + 2, sh - 0.5, WHITE, only=(KG_GREEN,))
    for z in range(int(hip + 2), int(sh)):
        front(v, CX, CX, z, z, ink if z % 2 else WHITE, only=(WHITE,))
    front(v, CX - 2.2, CX - 1.6, hip + 2, sh - 0.5, yellow, only=(KG_GREEN,))
    front(v, CX + 1.6, CX + 2.2, hip + 2, sh - 0.5, yellow, only=(KG_GREEN,))
    front(v, CX - 3.6, CX - 2.8, sh - 4, sh - 3, red, only=(KG_GREEN,))
    front(v, CX - 4.2, CX + 4.2, hip + 0.5, hip + 1.5, C('#8a2a3a'), only=(KG_GREEN,))
    # the shorts' patches, stitched
    front(v, CX - 3.4, CX - 1.6, hip - 3, hip - 1, red, only=(KG_GREEN,))
    front(v, CX + 1.6, CX + 3.4, hip - 2, hip - 0.5, yellow, only=(KG_GREEN,))
    front(v, CX - 2.5, CX - 2.5, hip - 3, hip - 1, ink, only=(red,))
    # the head: bald and pink, a black tuft on the crown curling back, big white eyes,
    # a red cheek, a black moustache under the nose
    v.ellipsoid(hx, hy - r * 0.45, hz + r * 0.75, r * 0.5, r * 0.5, r * 0.35, ink)
    v.tapered_limb((hx, hy - r * 0.8, hz + r * 0.5), (hx, hy - r - 2.2, hz + r * 0.1), 0.9, 0.5, ink)
    for sx in (-1, 1):
        front(v, hx + sx * 2.6, hx + sx * 2.6, hz + 0.4, hz + 1.2, WHITE, only=(KG_SKIN,))
        front(v, hx + sx * 2.6 - 0.5, hx + sx * 2.6 + 0.5, hz - 1.4, hz - 0.6, C('#e03a3a'), only=(KG_SKIN,))
    front(v, hx - 1.4, hx + 1.4, hz - 1.6, hz - 1.6, ink, only=(KG_SKIN,))


CLANS = {
    'brujah': figure('#d8a07a', '#7a4a2c', '#2a2c38', hair='#1a1210', back=0.8, beard=('#2a1c14', 1.4), head=('aviators:#2a3a50',),
                     shoes=C('#2a1c14'), after=_brujah),
    'gangrel': figure('#ecd0bc', '#18181c', '#1e1e24', g=0.92, hair='#0e0a0c', back=3.2, head=('glasses:#c8a870',), shoes=BLACK, after=_gangrel),
    'hecata': figure('#e0c0a0', '#1c1e2a', '#1c1e2a', hair='#1e1410', back=0.9, hold='both', props=('openbook',), shoes=BLACK, after=_hecata),
    'lasombra': figure('#d8b090', '#141416', robe='#101012', beard=('#8a8a88', 4.5, 0.9), hair='#6a6a6a', back=1.6, head=('kalimafki:#0e0e10',),
                       eyes_=('#4a3aa0', False), shoes=BLACK, after=_lasombra),
    'malkavian': figure('#ecd0bc', '#1e3a6a', robe='#1a3260', g=0.92, hair='#1a1210', back=2.0,
                        head=('goldmask:#c8946a', 'lacering:#c8b898'), extras=('scarf:#1e3a6a',), after=_malkavian),
    'banuhaqim': figure('#d8b090', '#141418', '#1e1e24', hair='#1a1210', back=0.6, beard=('#1a1210', 1.6, 0.8), head=('turban:#141418',),
                        extras=('fangs',), shoes=BLACK, after=_banuhaqim),
    'ravnos': figure('#ecd4c4', '#a8182a', '#1e1e24', hair='#120c0e', back=1.0, head=('nose:#e8b098',), props=('lamp',), shoes=BLACK, after=_ravnos),
    'nosferatu': figure('#c84434', '#3a4458', '#22242c', hair='#141014', back=0.8, eyes_=('#cfeeff', True), head=('ears',), after=_nosferatu),
    'ministry': figure('#f0d8cc', '#2c2c30', robe='#26262a', g=0.92, hair='#3a1a14', back=3.4, head=('blindfold:#0e0e10', 'sunburst:#d8b040'), after=_ministry),
    'toreador': figure('#f6d8c4', '#a8182a', robe='#8a1020', g=0.92, hair='#e8c878', back=2.6, head=('mask:#141014',), props=('cup:#c81a2a',), after=_toreador),
    'tremere': figure('#ece4ec', '#141418', robe='#141418', g=0.92, hair='#141014', back=2.6, eyes_=('#2a1a2a', False), head=('tinted:#e83a8a',), after=_tremere),
    'ventrue': figure('#e8c4a4', '#1e2a52', '#1e2230', hair='#1a1210', back=0.8, beard=('#1a1210', 2.4, 0.78), hold='cross', sleeves='#f2f2f6',
                      shoes=BLACK, after=_ventrue),
}



ROYAL, SHIRT_E = C('#2058d8'), C('#f4f4f6')


def _brocade(v, col):
    recolor(v, col, lambda x, y, z: C('#1846b4') if (x * 11 + y * 5 + z * 7) % 9 == 0 else C('#3a6ae4') if (x * 11 + y * 5 + z * 7) % 17 == 1 else None)


def _evander(v, P):  # blue brocade waistcoat with gold buttons over a white shirt, a big ruffled jabot, curls, elf ears
    sh, hip, g, ty = P['sh'], P['hip'], P['g'], P['ty']
    recolor(v, ROYAL, lambda x, y, z: SHIRT_E if (abs(x - CX) > 3.7 * g and z > sh - 5) or z > sh + 0.4 else None)
    vee(v, P, SHIRT_E, sh - 4, w_top=1.6, only=(ROYAL,))
    v.ellipsoid(CX, ty + 3.2 * g, sh - 1.8, 1.9, 1.0, 2.6, SHIRT_E)  # the jabot, two ruffles
    v.ellipsoid(CX + 0.3, ty + 3.8 * g, sh - 3.6, 1.5, 0.9, 1.8, SHIRT_E)
    v.set(CX - 0.6, ty + 4.5 * g, sh - 3, C('#d8dce8')); v.set(CX + 0.8, ty + 4.4 * g, sh - 2, C('#d8dce8'))
    v.cyl_z(CX, ty, 1.7, sh, sh + 0.6, SHIRT_E)  # the shirt collar
    for z in (hip + 1.5, hip + 3.5, hip + 5.5):
        front(v, CX + 0.4, CX + 0.4, z, z, GOLD, only=(ROYAL,))
    _brocade(v, ROYAL)
    curls(v, P, C('#1a1210'))


def _halanor(v, P):  # long blue brocade coat, stand collar, black frogs with silver buttons, black cuffs, pendant, hands clasped
    sh, hip, g, ty = P['sh'], P['hip'], P['g'], P['ty']
    hx, hy, hz = P['head']
    r = P['hr']
    for z in range(int(hip - 4), int(hip + 1)):  # the coat's skirt over the trousers
        v.cyl_z(CX, ty, 4.5 * g - (hip - z) * 0.05, z, z, ROYAL)
    v.cyl_z(CX, ty, 2.2, sh, sh + 0.8, ROYAL, r_in=1.4)  # the stand collar
    front(v, CX - 0.4, CX + 0.4, sh - 1, sh + 0.8, C('#141418'), only=(ROYAL,))  # black at the throat
    black, silver = C('#141418'), C('#c8ccd4')
    for i in range(5):  # frog closures, a silver button in each
        z = sh - 2.5 - i * 2.0
        front(v, CX - 0.6, CX + 1.8, z, z, black, only=(ROYAL,))
        front(v, CX - 0.6, CX - 0.6, z, z, silver, only=(black,))
    for hand in (P['l'], P['r']):  # black cuffs above the hands
        x0, y0, z0 = hand
        recolor(v, ROYAL, lambda x, y, z, x0=x0, y0=y0, z0=z0: black if (x - x0) ** 2 + (y - y0) ** 2 + (z - z0) ** 2 < 7.5 else None)
    for i in range(7):  # the pendant on a pale cord: a crystal, then a cream bead
        front(v, CX + 1.6 - i * 0.2, CX + 1.6 - i * 0.2, sh - 1 - i, sh - 1 - i, C('#c8c0b0'), only=(ROYAL, C('#1846b4'), C('#3a6ae4')))
    front(v, CX + 0.4, CX + 0.4, sh - 9, sh - 8, C('#f0ead0'), only=(ROYAL, black, C('#1846b4'), C('#3a6ae4')))
    _brocade(v, ROYAL)
    v.ellipsoid(hx, hy - 0.2, hz + r * 0.95, r * 0.7, r * 0.6, 1.6, C('#1a1210'))  # hair swept up


NEW2['evander'] = figure('#f0c8a8', '#2058d8', '#1e1e26', g=0.95, hair='#1a1210', back=1.2, head=('ears',), sleeves='#f4f4f6',
                         extras=('belt:#6a4428', 'pouch:#7a4a28'), shoes=C('#2a1c14'), after=_evander)
NEW2['halanor'] = figure('#e8c0a0', '#2058d8', '#1e1e26', g=1.1, hair='#1a1210', back=0.8, beard=('#1a1210', 2.4, 0.82), head=('ears',),
                         hold='clasp', extras=('belt:#6a4428', 'pouch:#7a4a28'), shoes=C('#2a1c14'), after=_halanor)

CREATURES = {f.__name__: f for f in (
    minotaur, sisyphus, cyclops, hephaestus, ares, athena, poseidon, dionysus, satyr, nymph, medusa, hades,
    demeter, cerberus, helios, vrykolakas, nosferatu, toreador, brujah, tremere, werewolf, mage, santa, elf,
    kallikantzaros, krampus, snowman, priest)}
CREATURES.update(NEW)
CREATURES.update(NEW2)
CREATURES.update(CLANS)


def _periptero(v, P):  # the kiosk man on the street over the Haven: a thick grey moustache under the nose
    hx, hy, hz = P['head']
    front(v, hx - 2.0, hx + 2.0, hz - 1.5, hz - 1.5, C('#4a4540'), only=(P['skin'],))
    r = P['hr']
    for sx in (-1, 1):  # grey hair left round the sides, the crown bald
        v.ellipsoid(hx + sx * r * 0.82, hy - 0.6, hz + 0.6, 1.0, r * 0.75, 1.4, C('#9a948c'))


# not a resident: the kiosk keeper on the street (Haven only). Kept last so no one else's atlas cell moves.
CREATURES['periptero'] = figure('#eab48c', '#7a5236', '#4a4a50', g=1.15, hr=4.1, head=('bald', 'glasses:#1e1e22'),
                                props=('book:#efe9dc',), extras=('scarf:#8a2a2a',), sleeves='#6a4630', shoes=C('#2a1c14'), after=_periptero)


# ---- baking ------------------------------------------------------------------
def face_masks(occ):
    """Open faces per voxel: top, and the four sides as image-space normals."""
    pad = np.pad(occ, 1)
    top = occ & ~pad[2:, 1:-1, 1:-1]
    sides = [
        (occ & ~pad[1:-1, 1:-1, :-2], (-1.0, 0.0)),  # -x
        (occ & ~pad[1:-1, 1:-1, 2:], (1.0, 0.0)),    # +x
        (occ & ~pad[1:-1, :-2, 1:-1], (0.0, -1.0)),  # -y (back)
        (occ & ~pad[1:-1, 2:, 1:-1], (0.0, 1.0)),    # +y (front, toward the viewer)
    ]
    return top, sides


LIGHT = np.array([-0.55, 0.83])  # from the front left, in image coordinates (y down = toward the viewer)


def lit(v, theta):
    """Colours lit for one turn of the model: the light stays put while the model turns."""
    occ, emi = v.occ, v.emi
    rgb = 16 + v.rgb.astype(np.float32) * (1 - 16 / 255)  # no colour quite black: dark cloth keeps its folds
    top, sides = face_masks(occ)
    c, s = math.cos(theta), math.sin(theta)
    best = np.full(occ.shape, -1.0, np.float32)
    for m, (nx, ny) in sides:
        rx, ry = nx * c + ny * s, -nx * s + ny * c  # PIL rotates counter-clockwise on screen
        d = float(rx * LIGHT[0] + ry * LIGHT[1])
        best[m] = np.maximum(best[m], d)
    f = np.ones(occ.shape, np.float32)
    side = best > -1.0
    f[side] = 0.82 + 0.26 * best[side]
    f[top] = np.maximum(f[top], 1.16)
    z = np.linspace(0.84, 1.02, occ.shape[0], dtype=np.float32)[:, None, None]
    f *= z
    f *= _texture(occ.shape) * ao(occ)
    f[emi] = 1.0
    out = np.clip(rgb * f[..., None], 0, 255).astype(np.uint8)
    vol_ = np.zeros(occ.shape + (4,), np.uint8)
    vol_[occ, :3] = out[occ]
    vol_[occ, 3] = 255
    return vol_


def ao(occ):
    """Crevices darker, convex edges a touch brighter: occupied neighbours in the 3x3x3 around each voxel.
    A voxel on a flat wall has about 17 of 27."""
    p = np.pad(occ, 1).astype(np.int8)
    n = np.zeros(occ.shape, np.int16)
    Z, Y, X = occ.shape
    for dz in range(3):
        for dy in range(3):
            for dx in range(3):
                n += p[dz:dz + Z, dy:dy + Y, dx:dx + X]
    return np.clip(1 + 0.03 * (17 - n), 0.74, 1.1).astype(np.float32)


def _texture(shape):
    """A fixed grain per voxel (cloth, fur, stone): the same voxel keeps its shade as the model turns."""
    z, y, x = np.indices(shape)
    h = (x * 73856093 ^ y * 19349663 ^ z * 83492791) % 997
    return (0.955 + 0.09 * h / 996).astype(np.float32)


D = int(math.ceil(math.hypot(W, L))) + 2
D += (D - W) % 2
FW = D * SCALE
GROUND = round(D * SQUASH * SCALE)
FH = GROUND + H * SCALE + 4


def outline(frame):
    a = np.asarray(frame)[..., 3] > 0
    p = np.pad(a, 1)
    ring = (p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]) & ~a
    out = np.asarray(frame).copy()
    # a rim of light on the top-left edges, so dark clothes still read against a dark room
    rim = a & ~(p[:-2, 1:-1] & p[1:-1, :-2])
    c = out[rim, :3].astype(np.int16)
    out[rim, :3] = (c + (255 - c) * 0.16).astype(np.uint8)
    out[ring] = INK + (255,)
    return Image.fromarray(out, 'RGBA')


def bake(make):
    """Every pose x every direction of one resident: rows are POSES, columns DIRS."""
    rows = []
    for name, step, work, act, beat in POSES:
        POSE.update(step=step, work=work, legs=False, act=act, beat=beat, acted=False)
        v = make()
        arrs = (v.occ, v.rgb, v.emi, v.mat)
        if not POSE['legs'] and ((beat == 1 and act == 'dance') if act else (step == -1 or work == 1)):  # no legs: a little hop
            for arr in arrs:
                arr[1:] = arr[:-1].copy()
                arr[0] = 0
        if act == 'rest' and not POSE['acted']:  # a body that cannot sit settles: squashed down to 80%
            src = (np.arange(v.H) / 0.8).astype(int)
            keep = src < v.H
            for arr in arrs:
                squashed = np.zeros_like(arr)
                squashed[keep] = arr[src[keep]]
                arr[...] = squashed
        v.bevel_edges()
        row = []
        for k in range(DIRS):
            if act in ACT_DIRS and k not in ACT_DIRS[act]:  # never shown from here: leave it blank
                row.append(Image.new('RGBA', (FW, FH)))
                continue
            theta = 2 * math.pi * k / DIRS
            rgba = lit(v, theta)
            frame = Image.new('RGBA', (FW, FH))
            off = (D - W) // 2
            for z in range(v.H):
                sl = rgba[z]
                if not sl[..., 3].any():
                    continue
                pad = Image.new('RGBA', (D, D))
                pad.paste(Image.fromarray(sl, 'RGBA'), (off, off))
                img = pad.rotate(math.degrees(theta), resample=Image.NEAREST)
                img = img.resize((FW, GROUND), Image.NEAREST)
                y = FH - 2 - GROUND - z * SCALE
                for t_ in range(SCALE):
                    frame.alpha_composite(img, (0, y - t_))
            row.append(outline(frame))
        rows.append(row)
    sheet = Image.new('RGBA', (FW * DIRS, FH * len(POSES)))
    for r, row in enumerate(rows):
        for k, f in enumerate(row):
            sheet.paste(f, (k * FW, r * FH))
    a = np.asarray(sheet)[..., 3].reshape(len(POSES), FH, -1).any(axis=(0, 2))
    top = max(0, int(np.where(a)[0][0]) - 1)  # the same empty sky trimmed off every row
    fh = FH - top
    out = Image.new('RGBA', (FW * DIRS, fh * len(POSES)))
    for r in range(len(POSES)):
        out.paste(sheet.crop((0, r * FH + top, FW * DIRS, (r + 1) * FH)), (0, r * fh))
    return out, fh, top


# lossless WebP: the same pixels as PNG at a quarter of the bytes (12.8 MB -> 3.1 MB measured, 12-2026)
EXT = 'webp'
SAVE = {'lossless': True, 'method': 6}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    only = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else None
    man_path = OUT / 'manifest.json'
    manifest = json.loads(man_path.read_text()) if only and man_path.exists() else {'creatures': {}}
    manifest.update(dirs=DIRS, fw=FW, poses=[p[0] for p in POSES], thumb={'h': FH, 'ay': FH - 2 - GROUND // 2})
    order = list(CREATURES)
    cols = 16
    thumbs = Image.new('RGBA', (FW * cols, FH * ((len(order) + cols - 1) // cols)))
    old_thumbs = Image.open(OUT / f'thumbs.{EXT}') if only and (OUT / f'thumbs.{EXT}').exists() else None
    for i, name in enumerate(order):
        cell = ((i % cols) * FW, (i // cols) * FH)
        if only and name not in only and old_thumbs is not None:
            thumbs.paste(old_thumbs.crop((*cell, cell[0] + FW, cell[1] + FH)), cell)
            continue
        sheet, fh, top = bake(CREATURES[name])
        sheet.save(OUT / f'{name}.{EXT}', **SAVE)
        tq = sheet.crop((FW, 0, FW * 2, fh))  # a three-quarter view
        # ht: the row in the thumb where the figure starts, so a small round icon can frame the head
        manifest['creatures'][name] = {'fh': fh, 'ax': FW // 2, 'ay': FH - 2 - GROUND // 2 - top, 'i': i, 'ht': top + (tq.getbbox() or (0, 0))[1]}
        thumbs.paste(tq, (cell[0], cell[1] + top))
    manifest['thumb']['cols'] = cols
    manifest['ext'] = EXT
    manifest['v'] = int(time.time())  # the page asks for <id>.webp?v=..: the server caches images for a year
    thumbs.save(OUT / f'thumbs.{EXT}', **SAVE)
    man_path.write_text(json.dumps(manifest, separators=(',', ':')))
    if SHEET:
        img = Image.new('RGBA', thumbs.size, (58, 62, 74, 255))
        img.alpha_composite(thumbs)
        img.resize((img.width * 2, img.height * 2), Image.NEAREST).save(SHEET)
    print('baked', len(order), 'residents into', OUT, 'frame', FW, 'x', FH)


if __name__ == '__main__':
    main()
