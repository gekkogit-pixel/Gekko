"""Bake the game's painted turnarounds into lit, grounded 3D fall frames.

Art tool only. Requires Pillow, NumPy, OpenCV and ModernGL. The game plays the resulting
atlases in Canvas 2D. Run with an optional list of species keys to rebuild a subset.
"""
import math
import json
import sys
from pathlib import Path

import cv2
import moderngl
import numpy as np
from PIL import Image, ImageFilter

ART = Path(__file__).resolve().parents[2] / 'public' / 'subestacao-zero'
OUT = ART / 'quedas'
OUT.mkdir(exist_ok=True)
ANGLES = [0, 4, 11, 21, 34, 50, 68, 85, 93, 88, 85, 87, 89]
ELEVATION = math.radians(39)
S, C = math.sin(ELEVATION), math.cos(ELEVATION)
context = moderngl.create_standalone_context()
program = context.program(vertex_shader="""
#version 330
in vec3 position;
in vec3 pigment;
out vec3 colour;
out vec3 world;
void main() {
    world = position;
    colour = pigment;
    gl_Position = vec4(position.x, position.y, -position.z, 1);
}
""", fragment_shader="""
#version 330
in vec3 colour;
in vec3 world;
uniform float lighting;
out vec4 pixel;
void main() {
    vec3 normal = normalize(cross(dFdx(world), dFdy(world)));
    float light = dot(normal, normalize(vec3(-0.40, 0.62, 0.68)));
    pixel = vec4(colour * mix(1.0, 0.83 + 0.19 * light, lighting), 1);
}
""")
images = {}


def cell(name, cols, rows, col, row):
    if name not in images:
        images[name] = Image.open(ART / (name + '.webp')).convert('RGBA')
    sheet = images[name]
    w, h = sheet.width // cols, sheet.height // rows
    return sheet.crop((col*w, row*h, (col+1)*w, (row+1)*h))


def turnaround(key, direction):
    if key in ('worker', 'heavy'):
        col = int(key == 'heavy') + 2
        if direction == 1:
            return cell('turma-chibi', 4, 1, col, 0)
        return cell('poses-direcionais', 4, 4, col, [3, 0, 0, 1, 2][direction])
    if key in ('runner', 'roller'):
        return cell('lebre-e-lastro', 2, 4, int(key == 'roller'), min(direction, 3))
    if key == 'ram':
        return cell('infectados-especiais', 2, 6, 0, direction)
    if key == 'dynamo':
        pose = cell('dinamo-transformador', 4, 2, min(direction, 3), 0)
        return pose.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if direction in (1, 2, 3) else pose
    group, index = key.split('-')
    col_count = 5 if group == 'rare' else 3
    name = {'major': 'guardioes', 'mini': 'sentinelas', 'rare': 'raros'}[group]
    if direction >= 3:
        name += '-costas'
    i = int(index)
    return cell(name, col_count, 2 if group == 'rare' else 3, i % col_count, i // col_count)


def volume(front, rear):
    # A closed, rounded surface on both sides of the painted silhouette. Local
    # thickness follows the distance to the contour, including fingers and ears.
    h = 112
    w = round(h * front.width / front.height)
    def sample(im):
        return np.asarray(im.resize((w, h), Image.Resampling.LANCZOS))
    face, back = sample(front), sample(rear)
    mask = (face[:, :, 3] > 80).astype('uint8')
    by, bx = np.nonzero(mask)
    distance = cv2.distanceTransform(mask, cv2.DIST_L2, 5)
    radius = min(0.29*h, max(0.14*h, distance.max()*1.12))
    depth = np.sqrt(np.maximum(0, 2*radius*distance - np.minimum(distance, radius)**2)) * 1.04
    depth = cv2.GaussianBlur(depth, (3, 3), 0.55)
    # Warp the other painted view onto the matching rows, then find a solid texel
    # for mismatched silhouettes (e.g. a raised boot or the hare's long ears).
    back_mask = back[:, :, 3] > 80
    sy, sx = np.nonzero(back_mask)
    if not len(sx) or not len(bx):
        raise ValueError('Empty turnaround')
    _, nearest = cv2.distanceTransformWithLabels((~back_mask).astype('uint8'),
        cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    back_y = np.interp(by, [by.min(), by.max()], [sy.min(), sy.max()]).round().astype(int)
    front_l, front_r = np.argmax(mask, axis=1), w-1-np.argmax(mask[:, ::-1], axis=1)
    back_l, back_r = np.argmax(back_mask, axis=1), w-1-np.argmax(back_mask[:, ::-1], axis=1)
    across = (bx - front_l[by]) / np.maximum(1, front_r[by] - front_l[by])
    back_x = (back_l[back_y] + across*(back_r[back_y]-back_l[back_y])).round().astype(int)
    back_rgb = back[sy, sx, :3][nearest[back_y, back_x]-1]
    # Mesh an entire pixel grid and join both sides along all open contour edges.
    ids = np.full((h,w), -1, 'int32')
    ids[by,bx] = np.arange(len(by))
    a,b,c,d = ids[:-1,:-1], ids[:-1,1:], ids[1:,:-1], ids[1:,1:]
    triangles = np.concatenate([np.stack((a,b,c),-1).reshape(-1,3),
                                np.stack((b,d,c),-1).reshape(-1,3)])
    triangles = triangles[(triangles >= 0).all(axis=1)]
    edges = triangles[:, [0,1,1,2,2,0]].reshape(-1,2)
    edges, counts = np.unique(np.sort(edges,axis=1), axis=0, return_counts=True)
    i,j = edges[counts == 1].T
    n = len(by)
    indices = np.concatenate((triangles, triangles[:, ::-1]+n,
        np.stack((i,j,i+n),-1), np.stack((j,j+n,i+n),-1))).astype('int32')
    x = (bx + 0.5 - w/2)/h
    up = (h - by - 0.5)/h
    layers = []
    for sign in (1,-1):
        d = sign*depth[by,bx]/h
        layers.append(np.stack((x, up/C + d*S, d*C), axis=1))
    rgb = np.concatenate((face[by,bx,:3], back_rgb)).astype('float32') / 255
    return np.concatenate(layers), rgb, indices


def pose(points, degrees, direction, frame):
    x, y, z = points.T
    dx, dz = math.sin(direction), -math.cos(direction)
    tilt = math.radians(degrees)
    fold = math.sin(min(1, frame/8)*math.pi)
    landed = math.sin(min(math.pi/2, tilt))
    # One shoulder gives way first. The boot on that side tucks under the knee.
    twist = (0.16 + 0.32*np.clip((y-0.40)*2,0,1))*landed
    x, z = x*np.cos(twist)+z*np.sin(twist), z*np.cos(twist)-x*np.sin(twist)
    # The shin buckles first, then the hip carries the torso over. The head
    # trails at the neck and settles after the shoulders have made contact.
    knee, hip, neck = 0.16, 0.36, 0.76
    tuck = (0.49 + 0.22*np.tanh(x*10))*landed
    shin = tilt-0.57*fold-tuck
    thigh = tilt+0.51*fold+0.56*tuck
    head = tilt-0.30*fold-0.23*landed
    segments = [(np.minimum(y,knee), shin), (np.clip(y-knee,0,hip-knee), thigh),
                (np.clip(y-hip,0,neck-hip), tilt), (np.maximum(0,y-neck), head)]
    along = x*dx + z*dz
    across = x*dz - z*dx
    local_tilt = shin + (thigh-shin)*np.clip((y-knee+0.05)/0.1,0,1)
    local_tilt += (tilt-thigh)*np.clip((y-hip+0.05)/0.1,0,1)
    local_tilt += (head-tilt)*np.clip((y-neck+0.07)/0.14,0,1)
    length = along*np.cos(local_tilt)
    height = -along*np.sin(local_tilt)
    for span, angle in segments:
        length += span * np.sin(angle)
        height += span * np.cos(angle)
    # Restore floor contact after rotating a solid with a nonzero radius.
    height += -height.min() * min(1, degrees/65)
    return np.stack((across*dz + length*dx, height, -across*dx + length*dz), axis=1)


def ground_model(key):
    common = ['worker','heavy','runner','ram','roller','dynamo']
    if key in common:
        group, i, cols = 'horda', common.index(key), 3
        roll = [38,44,30,43,8,43][i]
    else:
        group, index = key.split('-')
        i = int(index)
        cols = 5 if group == 'rare' else 3
        group = {'major':'guardioes','mini':'sentinelas','rare':'raros'}[group]
        roll = 30 if group != 'raros' else 17
    with Image.open(Path(__file__).parent / 'arte' / (group+'.webp')) as source:
        x,y = (i%cols)*224,(i//cols)*224
        paint = source.crop((x,y,x+224,y+224)).rotate(-roll,Image.Resampling.BICUBIC,expand=True)
    paint = paint.crop(paint.getbbox())
    # Register the overhead painting to the soles and crown of a second rounded mesh.
    points,rgb,indices = volume(paint,paint)
    x,y,z = points.T
    ratio = paint.width/paint.height
    length = (x/ratio + 0.5)*1.09 - 0.04
    side = (0.5 - (y*C-z*S))/ratio
    lift = (z/C/ratio)*0.53 + 0.10
    return (length,side,lift),rgb,indices


def ground_pose(model, angle, direction):
    length,side,lift = model
    tilt = math.radians(angle)
    # The knees settle first; the crown catches up as the shoulder touches down.
    bend = tilt - np.maximum(0,length-0.48)*0.27*math.sin(tilt*2)
    along = length*np.sin(bend)-lift*np.cos(bend)
    height = length*np.cos(bend)+lift*np.sin(bend)
    dx,dz = math.sin(direction),-math.cos(direction)
    return np.stack((along*dx-side*dz,height,along*dz+side*dx),axis=1)


def render(buffer, mesh, points, colours, lighting, elevation, shadow=False):
    x, y, z = points.T
    if shadow:
        x, z = x + 0.09*y, z + 0.06*y
        y = np.zeros_like(y)
    # Wide and tall enough for the horizontal and vertical landings respectively.
    s,c = math.sin(elevation),math.cos(elevation)
    positions = np.stack(((x+1.0)*2/3.0-1, 1-2*(1.62-y*c+z*s)/3.0, (y*s+z*c)*0.30),axis=1)
    vertices = np.concatenate((positions, colours), axis=1).astype('float32')
    buffer.write(vertices.tobytes())
    target.clear(0,0,0,0,depth=1)
    program['lighting'].value = lighting
    mesh.render()
    return Image.frombytes('RGBA', target.size, target.read(components=4)).transpose(
        Image.Transpose.FLIP_TOP_BOTTOM)


def actor_mesh(colours, indices):
    buffer = context.buffer(reserve=len(colours)*24)
    indices = context.buffer(indices.tobytes())
    mesh = context.vertex_array(program, [(buffer, '3f 3f', 'position','pigment')], indices)
    return buffer,mesh,indices


def exposed_pose(resources, xyz, colours, lighting, elevation):
    buf, mesh, _ = resources
    body = render(buf,mesh,xyz,colours,lighting,elevation)
    sh = render(buf,mesh,xyz,colours,0,elevation,shadow=True).getchannel('A')
    sh = sh.filter(ImageFilter.GaussianBlur(2.3)).point(lambda a: round(a*0.31))
    layer = Image.new('RGBA', body.size, '#182b2f')
    layer.putalpha(sh)
    layer.alpha_composite(body)
    return layer.resize((W,H),Image.Resampling.LANCZOS)


def tween(a,b,u):
    # Match the contour of the two painted poses before blending their pigment.
    images = [np.array(im.convert('RGBa')) for im in (a,b)]
    masks = [cv2.addWeighted(cv2.cvtColor(im[:,:,:3],cv2.COLOR_RGB2GRAY),0.8,im[:,:,3],0.2,0) for im in images]
    optical = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_FAST)
    coords = np.stack(np.meshgrid(np.arange(W),np.arange(H)),axis=-1).astype('float32')
    aligned = []
    for i,amount in enumerate((u,1-u)):
        flow = optical.calc(masks[i],masks[1-i],None)
        aligned.append(cv2.remap(images[i],coords-flow*amount,None,cv2.INTER_LINEAR))
    mix = cv2.addWeighted(aligned[0],1-u,aligned[1],u,0)
    return Image.frombytes('RGBa',(W,H),mix.tobytes()).convert('RGBA')


def bake(key):
    poses = []
    reclined,ground_colour,ground_indices = ground_model(key)
    ground = actor_mesh(ground_colour,ground_indices)
    for direction in range(5):
        near = turnaround(key, direction).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        far = turnaround(key, 4-direction).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        points, colours, indices = volume(near, far)
        upright = actor_mesh(colours,indices)
        for frame, angle in enumerate(ANGLES):
            az = math.radians([15,46,86,134,164][direction])
            if frame <= 5:
                xyz = pose(points, angle, az, frame)
                first = exposed_pose(upright,xyz,colours,angle/95,ELEVATION)
            if frame >= 4:
                xyz = ground_pose(reclined,angle,az)
                elevation = math.radians(43 + 20*min(1,angle/90))
                last = exposed_pose(ground,xyz,ground_colour,0.3,elevation)
            if frame < 4:
                poses.append(first)
            elif frame <= 5:
                poses.append(tween(first,last,(0.26,0.74)[frame-4]))
            else:
                poses.append(last)
        for obj in upright: obj.release()
    for obj in ground: obj.release()
    bounds = [im.getchannel('A').getbbox() for im in poses]
    w = max(r-l for l,t,r,b in bounds)+2
    h = max(b-t for l,t,r,b in bounds)+2
    atlas = Image.new('RGBA', (w*len(ANGLES), h*5))
    anchors = []
    for i, (im, box) in enumerate(zip(poses, bounds)):
        l,t,r,b = box
        if min(l,t,W-r,H-b) == 0:
            raise ValueError(f'Clipped {key} frame {i}')
        atlas.paste(im.crop(box), (i%len(ANGLES)*w+1, i//len(ANGLES)*h+1))
        anchors.extend([l-1-UNIT, t-1-round(1.62*UNIT)])
    atlas.save(OUT / (key+'.webp'), quality=84, method=4)
    print(key, flush=True)
    return anchors


UNIT = 64
W = H = 3*UNIT
target = context.simple_framebuffer((W*2,H*2), components=4)
target.use()
context.enable(moderngl.DEPTH_TEST)
keys = ['worker','heavy','runner','ram','roller','dynamo']
keys += [f'{group}-{i}' for group,n in [('major',9),('mini',9),('rare',10)] for i in range(n)]
manifest = OUT / 'frames.js'
declaration = 'const FallFrames = '
frames = json.loads(manifest.read_text().split(declaration)[1].strip().rstrip(';')) if manifest.exists() else {}
for key in sys.argv[1:] or keys:
    frames[key] = bake(key)
manifest.write_text(declaration + '{\n' + ',\n'.join(
    json.dumps(k) + ': ' + json.dumps(v, separators=(',', ':')) for k,v in frames.items()
) + '\n};\n', encoding='utf-8')
