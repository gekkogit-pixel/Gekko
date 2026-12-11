"""Prepare the operators' aiming torsos and directional tool art for Canvas 2D.

Run offline with Pillow, NumPy, OpenCV and ModernGL. The torso cells retain the
coordinates of the original art so walking, uniforms and equipment still fit.
"""
import math
from pathlib import Path

import cv2
import moderngl
import numpy as np
from PIL import Image

ART = Path(__file__).resolve().parents[2] / 'public' / 'subestacao-zero'
VIEWS = ['side', 'rearDiagonal', 'back', 'front', 'frontDiagonal']
# Silhouette behind the relaxed arms at six heights, from shoulder to trousers.
HEIGHTS = [117, 130, 144, 158, 170, 181]
TORSOS = [
    ([94, 95, 96, 92, 88, 83], [134, 140, 143, 143, 141, 139]),
    ([83, 85, 83, 80, 77, 74], [135, 138, 140, 144, 146, 149]),
    ([80, 78, 77, 76, 74, 72], [128, 130, 131, 132, 134, 136]),
    ([79, 78, 77, 76, 74, 72], [130, 131, 132, 134, 135, 137]),
    ([89, 86, 83, 80, 77, 75], [132, 137, 139, 138, 140, 143]),
]


def aiming_torsos():
    turns = Image.open(ART / 'poses-direcionais.webp').convert('RGBA')
    original = Image.open(ART / 'turma-chibi.webp').convert('RGBA')
    sheet = Image.new('RGBA', (416, 224 * len(VIEWS)))
    yy, xx = np.mgrid[:224, :208]
    for row, name in enumerate(VIEWS):
        source = original if name == 'frontDiagonal' else turns
        sy = 0 if name == 'frontDiagonal' else row * 224
        left, right = (np.interp(yy, HEIGHTS, side) for side in TORSOS[row])
        for player in range(2):
            sx = player * 208
            pixels = np.array(source.crop((sx, sy, sx + 208, sy + 224)))
            alpha = pixels[:, :, 3]
            # P2's tied curls fall below the scarf at both sides of the jacket.
            cut_from = np.where((xx < 91) | (xx > 124), 133, 121) if player else 120
            band = (yy >= cut_from) & (yy < 181)
            boundary = np.clip(np.minimum(xx - left, right - xx) + .5, 0, 1)
            alpha[band] = np.minimum(alpha[band], (255 * boundary[band]).astype('uint8'))
            if name == 'side':
                # The profile glove overlaps the pocket. Extend the nearby fabric
                # into that patch before the articulated sleeve is drawn over it.
                opacity = np.clip((120 - xx) / 5, 0, 1) * np.clip((yy - 120) / 6, 0, 1)
                opacity *= np.clip((181 - yy) / 6, 0, 1) * (xx >= left)
                sample_x = np.clip(122 + (xx - 96) // 4, 122, 133)
                blend = opacity[:, :, None]
                rgb = pixels[:, :, :3].copy()
                pixels[:, :, :3] = rgb * (1-blend) + rgb[yy, sample_x] * blend
            sheet.paste(Image.fromarray(pixels), (sx, row * 224))
    sheet.save(ART / 'operadores-em-mira.webp', quality=95, method=6)


# The pivot is inside the painted handle. World units are fractions of the prop's length.
TOOLS = [('pistol', .23, .67, .108), ('shock', .16, .69, .143), ('chain', .16, .69, .137)]
CELL, UNIT, PIVOT_X, PIVOT_Y = 104, 66, 29, 61
STEPS = 32
ELEVATION = math.radians(43)


def tool_mesh(name, grip_x, grip_y, half_width):
    im = Image.open(ART / f'equip-{name}.webp').convert('RGBA')
    w = 148
    h = round(w * im.height / im.width)
    art = np.asarray(im.resize((w, h), Image.Resampling.LANCZOS))
    mask = (art[:, :, 3] >= 90).astype('uint8')
    # Padding makes distance-to-edge well defined on the very tip of the muzzle.
    distance = cv2.distanceTransform(np.pad(mask, 1), cv2.DIST_L2, 5)[1:-1, 1:-1]
    y, x = mask.nonzero()
    thickness = half_width * np.sqrt(np.clip(distance[y, x] / (half_width*w), 0, 1))
    thickness *= np.where(y > h*.52, .72, 1)
    longitudinal = (x + .5) / w - grip_x
    up = (grip_y * h - y - .5) / w
    vertices = np.concatenate([np.stack((longitudinal, sign*thickness, up), axis=1) for sign in (-1,1)])
    rgb = np.tile(art[y, x, :3].astype('float32') / 255, (2,1))
    ids = np.full(mask.shape,-1,dtype='int32')
    ids[y, x] = np.arange(len(x))
    a,b,c,d = ids[:-1,:-1],ids[:-1,1:],ids[1:,:-1],ids[1:,1:]
    tris = np.concatenate((np.stack((a,b,c),-1),np.stack((b,d,c),-1))).reshape(-1,3)
    tris = tris[(tris >= 0).all(axis=1)]
    edges,counts = np.unique(np.sort(tris[:,[0,1,1,2,2,0]].reshape(-1,2),axis=1),return_counts=True,axis=0)
    l,r = edges[counts==1].T
    n = len(x)
    faces = np.concatenate((tris,tris+n,np.stack((l,r,l+n),-1),np.stack((r,r+n,l+n),-1)))
    slide = np.tile(np.clip((h*.34-y)/2,0,1),2) if name=='pistol' else 0
    return vertices, rgb, faces, slide


def bake_tools():
    ctx = moderngl.create_standalone_context()
    program = ctx.program(vertex_shader="""
        #version 330
        in vec3 point;
        in vec3 pigment;
        out vec3 color;
        void main() { gl_Position=vec4(point.xy,-point.z,1.); color=pigment; }
    """, fragment_shader="""
        #version 330
        in vec3 color;
        out vec4 pixel;
        void main() { pixel=vec4(color,1.); }
    """)
    target = ctx.simple_framebuffer((CELL*2,CELL*2), components=4)
    target.use()
    ctx.enable(moderngl.DEPTH_TEST)
    sheet = Image.new('RGBA', ((STEPS+1)*CELL, len(TOOLS)*4*CELL))
    for tool, spec in enumerate(TOOLS):
        vertices, rgb, faces, slide = tool_mesh(*spec)
        x, lateral, z = vertices.T
        buf = ctx.buffer(reserve=len(vertices)*24)
        indices = ctx.buffer(faces.astype('int32').tobytes())
        mesh = ctx.vertex_array(program, [(buf, '3f 3f','point','pigment')],indices)
        for kick in range(4):
            recoil = kick / 3
            tilt = recoil * (.16 if tool==0 else .065)
            axis = x - slide*recoil*.088
            forward = axis*np.cos(tilt) - z*np.sin(tilt)
            up = axis*np.sin(tilt) + z*np.cos(tilt)
            for column in range(STEPS+1):
                yaw = math.pi * (column/STEPS - .5)
                horizontal = forward*math.cos(yaw) - lateral*math.sin(yaw)
                depth = forward*math.sin(yaw) + lateral*math.cos(yaw)
                down = depth*math.sin(ELEVATION) - up*math.cos(ELEVATION)
                points = np.stack((2*(PIVOT_X+horizontal*UNIT)/CELL-1,
                                   1-2*(PIVOT_Y+down*UNIT)/CELL,
                                   (depth*math.cos(ELEVATION)+up*math.sin(ELEVATION))*.6),axis=1)
                buf.write(np.concatenate((points,rgb),axis=1).astype('float32').tobytes())
                target.clear(0,0,0,0,depth=1)
                mesh.render()
                tile = Image.frombytes('RGBA',target.size,target.read(components=4))
                tile = tile.transpose(Image.Transpose.FLIP_TOP_BOTTOM).resize((CELL,CELL),Image.Resampling.LANCZOS)
                sheet.paste(tile,(column*CELL,(tool*4+kick)*CELL))
        mesh.release()
        indices.release()
        buf.release()
    sheet.save(ART / 'armas-em-mira.webp', quality=92,method=4)


if __name__ == '__main__':
    aiming_torsos()
    bake_tools()
