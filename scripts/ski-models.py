# Κατάβαση στην Πάρνηθα: the animals, from our own game's models (Parnitha 1937, made by its tools/).
#   python scripts/ski-models.py "X:/Vampire Game/vampire-game/entities"
# Each triangle takes the average colour of its patch of texture, so the models sit next to the flat
# coloured ones of snowSkiModels.js; only the clips the run plays are kept. Writes src/assets/ski/*.glb.
import base64, io, json, os, struct, sys
import numpy as np
from PIL import Image

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets', 'ski')
# name: file, clips, brightness, saturation
JOBS = {
    'deer': ('wildlife/models/deer_new.gltf', ['walk'], 1.5, 1.15),
    'boar': ('wildlife/models/boar_new.gltf', ['walk'], 1.5, 1.1),
    'sheep': ('wildlife/models/sheep_new.gltf', ['walk'], 1.25, 1.0),
    'mule': ('npcs/mule/mule.gltf', ['trot'], 1.7, 1.1),
    'cousin': ('monsters/skinwalker/models/source/skinwalker.glb', ['run', 'roar', 'attack_claw'], 1.7, 1.1),
}
TYPES = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def load(path):
    raw = open(path, 'rb').read()
    folder = os.path.dirname(path)
    if path.endswith('.glb'):
        n = struct.unpack('<I', raw[12:16])[0]
        g, blob = json.loads(raw[20:20 + n]), raw[28 + n:]
    else:
        g, blob = json.loads(raw), None
    bufs = [blob if 'uri' not in b else base64.b64decode(b['uri'].split(',', 1)[1]) if b['uri'].startswith('data:') else open(os.path.join(folder, b['uri']), 'rb').read() for b in g['buffers']]

    def acc(i):
        a = g['accessors'][i]
        v = g['bufferViews'][a['bufferView']]
        t, w = TYPES[a['componentType']], WIDTH[a['type']]
        size = np.dtype(t).itemsize * w
        stride = v.get('byteStride', size)
        at = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        data = np.frombuffer(b''.join(bufs[v['buffer']][at + k * stride:at + k * stride + size] for k in range(a['count'])), t).reshape(a['count'], w)
        if a.get('normalized'):
            data = data.astype(np.float32) / np.iinfo(t).max
        return data

    def image(i):
        im = g['images'][i]
        if 'bufferView' in im:
            v = g['bufferViews'][im['bufferView']]
            return Image.open(io.BytesIO(bufs[v['buffer']][v.get('byteOffset', 0):][:v['byteLength']]))
        if im['uri'].startswith('data:'):
            return Image.open(io.BytesIO(base64.b64decode(im['uri'].split(',', 1)[1])))
        path = os.path.join(folder, im['uri'])
        return Image.open(path if os.path.exists(path) else os.path.join(folder, '..', 'textures', os.path.basename(path)))
    return g, acc, image


def flat_colours(uv, tex, bright, sat):
    h, w = tex.shape[:2]
    pts = [(a, b, 1 - a - b) for a in (0.1, 0.33, 0.56, 0.8) for b in (0.1, 0.33, 0.56, 0.8) if a + b < 0.95]
    cols = np.mean([tex[np.clip(((u := uv[:, 0] * a + uv[:, 1] * b + uv[:, 2] * c)[:, 1] % 1 * h).astype(int), 0, h - 1), np.clip((u[:, 0] % 1 * w).astype(int), 0, w - 1)] for a, b, c in pts], axis=0)
    grey = cols.mean(axis=1, keepdims=True)
    cols = np.clip((grey + (cols - grey) * sat) * bright, 0, 1)
    cols = np.round(cols * 12) / 12  # a few tones, like the rest
    return cols


def inside_out(tri):
    # Which triangles look inwards: a ray from the face, along its normal, that crosses its own part of
    # the body an odd number of times started inside. Parts are triangles that share corners.
    keys = np.round(tri.reshape(-1, 3) * 2000).astype(int)
    _, ids = np.unique(keys, axis=0, return_inverse=True)
    ids = ids.ravel()
    part = np.arange(ids.max() + 1)

    def root(a):
        while part[a] != a:
            part[a] = part[part[a]]
            a = part[a]
        return a
    for a, b, c in ids.reshape(-1, 3):
        part[root(a)] = root(b)
        part[root(b)] = root(c)
    of = np.array([root(a) for a in ids[::3]])
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    out = np.zeros(len(tri), bool)
    for i in range(len(tri)):
        votes = 0
        for tilt in ((0.013, 0.021, 0.017), (-0.031, 0.011, 0.023), (0.019, -0.027, -0.014)):
            d = n[i] + tilt
            o = tri[i].mean(axis=0) + n[i] * 1e-5
            t = tri[(of == of[i]) & (np.arange(len(tri)) != i)]
            e1, e2 = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]
            h = np.cross(d, e2)
            det = (e1 * h).sum(axis=1)
            det = np.where(np.abs(det) < 1e-14, np.nan, det)
            u = ((o - t[:, 0]) * h).sum(axis=1) / det
            q = np.cross(o - t[:, 0], e1)
            v = (d * q).sum(axis=1) / det
            w = (e2 * q).sum(axis=1) / det
            votes += np.nansum((u >= 0) & (v >= 0) & (u + v <= 1) & (w > 1e-6)) % 2
        out[i] = votes >= 2
    return out


for name, (file, clips, bright, sat) in JOBS.items():
    g, acc, image = load(os.path.join(SRC, file))
    blob, views, accs = bytearray(), [], []

    def put(arr, kind, norm=False, bounds=False):
        while len(blob) % 4:
            blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': arr.nbytes})
        blob.extend(arr.tobytes())
        a = {'bufferView': len(views) - 1, 'componentType': {v: k for k, v in TYPES.items()}[arr.dtype.type], 'count': len(arr), 'type': kind}
        if norm:
            a['normalized'] = True
        if bounds:
            a['min'], a['max'] = arr.min(axis=0).tolist(), arr.max(axis=0).tolist()
        accs.append(a)
        return len(accs) - 1

    meshes = []
    for m in g['meshes']:
        prims = []
        for pr in m['primitives']:
            at = pr['attributes']
            idx = acc(pr['indices']).ravel() if 'indices' in pr else np.arange(g['accessors'][at['POSITION']]['count'])
            pos, nor, uv = acc(at['POSITION'])[idx], acc(at['NORMAL'])[idx], acc(at['TEXCOORD_0'])[idx]
            joints, weights = acc(at['JOINTS_0'])[idx], acc(at['WEIGHTS_0'])[idx].astype(np.float32)
            tri = pos.reshape(-1, 3, 3)
            face = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
            keep = np.linalg.norm(face, axis=1) > 1e-9
            wrong = (face * nor.reshape(-1, 3, 3).mean(axis=1)).sum(axis=1) < 0 if name == 'cousin' else inside_out(tri)
            order = np.arange(len(idx)).reshape(-1, 3)
            order[wrong] = order[wrong][:, [0, 2, 1]]
            order = order[keep].ravel()
            face = np.where(wrong[:, None], -face, face)[keep]
            face /= np.linalg.norm(face, axis=1, keepdims=True)
            mat = g['materials'][pr['material']]
            tex = np.asarray(image(g['textures'][mat['pbrMetallicRoughness']['baseColorTexture']['index']]['source']).convert('RGB')).astype(np.float32) / 255
            cols = flat_colours(uv[order].reshape(-1, 3, 2), tex, bright, sat)
            lin = np.where(cols <= 0.04045, cols / 12.92, ((cols + 0.055) / 1.055) ** 2.4)
            w = weights[order]
            w = np.round(w / w.sum(axis=1, keepdims=True) * 255)
            w[np.arange(len(w)), w.argmax(axis=1)] += 255 - w.sum(axis=1)
            n8 = lambda v: np.concatenate([np.round(np.repeat(v, 3, axis=0) * 127), np.zeros((len(v) * 3, 1))], axis=1).astype(np.int8)
            c8 = np.concatenate([np.round(np.repeat(lin, 3, axis=0) * 255), np.full((len(lin) * 3, 1), 255)], axis=1).astype(np.uint8)
            rows = np.concatenate([pos[order].astype('<f4').view(np.uint8).reshape(-1, 12), n8(face).view(np.uint8), c8, joints[order].astype(np.uint8), w.astype(np.uint8)], axis=1)
            uniq, first, inv = np.unique(rows, axis=0, return_index=True, return_inverse=True)
            P, N, C, J, W = pos[order][first].astype(np.float32), n8(face)[first], c8[first], joints[order][first].astype(np.uint8), w[first].astype(np.uint8)
            prims.append({'attributes': {'POSITION': put(P, 'VEC3', bounds=True), 'NORMAL': put(N, 'VEC4', True), 'COLOR_0': put(C, 'VEC4', True), 'JOINTS_0': put(J, 'VEC4'), 'WEIGHTS_0': put(W, 'VEC4', True)}, 'indices': put(inv.ravel().astype(np.uint16), 'SCALAR')})
            accs[prims[-1]['attributes']['NORMAL']]['type'] = 'VEC3'
            views[accs[prims[-1]['attributes']['NORMAL']]['bufferView']]['byteStride'] = 4
            tris = len(order) // 3
        meshes.append({'name': name, 'primitives': prims})
    anims = []
    for want in clips:
        a = next(x for x in g['animations'] if x['name'] == want)
        samplers = []
        for s in a['samplers']:
            samplers.append({'input': put(acc(s['input']).astype(np.float32), 'SCALAR', bounds=True), 'output': put(acc(s['output']).astype(np.float32), g['accessors'][s['output']]['type']), 'interpolation': s.get('interpolation', 'LINEAR')})
        anims.append({'name': want, 'channels': a['channels'], 'samplers': samplers})
    skins = [{**{k: v for k, v in s.items() if k != 'inverseBindMatrices'}, 'inverseBindMatrices': put(acc(s['inverseBindMatrices']).astype(np.float32), 'MAT4')} for s in g['skins']]
    doc = {'asset': {'version': '2.0', 'generator': 'scripts/ski-models.py'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': g.get('scene', 0), 'scenes': g['scenes'], 'nodes': g['nodes'], 'meshes': meshes, 'skins': skins, 'animations': anims, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    for n in doc['nodes']:
        n.pop('extensions', None), n.pop('extras', None)
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    blob += b'\0' * (-len(blob) % 4)
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, f'{name}.glb'), 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
    print(name, tris, 'triangles', (28 + len(js) + len(blob)) // 1024, 'KB')
