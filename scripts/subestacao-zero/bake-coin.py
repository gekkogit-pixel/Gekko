"""Render the two-sided enamel and gold substation token into a Canvas 2D sprite strip."""
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

SIZE, FRAMES = 96, 32
SAMPLES = SIZE * 3
row, col = np.mgrid[:SAMPLES, :SAMPLES]
x = (col + 0.5 - SAMPLES/2) / (SAMPLES*0.425)
y = (SAMPLES/2 - row - 0.5) / (SAMPLES*0.425)
screen = np.stack((x, y, np.zeros_like(x)), axis=-1)
lamp = np.array([-0.48, 0.69, 0.54])
eye = np.array([0.,0.,1.])
light_half = (eye+lamp)/np.linalg.norm(eye+lamp)


def rotation(axis, angle):
    a,b = np.cos(angle), np.sin(angle)
    return {'x': [[1,0,0],[0,a,-b],[0,b,a]], 'y': [[a,0,b],[0,1,0],[-b,0,a]],
            'z': [[a,-b,0],[b,a,0],[0,0,1]]}[axis]


def bolt_distance(u, v):
    path = [(-.02,.58),(-.48,-.06),(-.10,-.06),(-.23,-.55),(.46,.14),(.09,.14),(.31,.58)]
    inside = np.zeros_like(u, dtype=bool)
    minimum = np.full_like(u, 20)
    for i,(ax,ay) in enumerate(path):
        bx,by = path[(i+1)%len(path)]
        dx,dy = bx-ax,by-ay
        t = np.clip(((u-ax)*dx+(v-ay)*dy)/(dx*dx+dy*dy),0,1)
        minimum = np.minimum(minimum,(u-ax-t*dx)**2+(v-ay-t*dy)**2)
        if dy:
            inside ^= ((ay>v)!=(by>v)) & (u < ax+(v-ay)*dx/dy)
    return np.sqrt(minimum)*np.where(inside,1,-1)


def render(yaw):
    rot = np.asarray(rotation('z', -.18)) @ rotation('x', -.22) @ rotation('y',yaw)
    origin, ray = screen @ rot, eye @ rot
    a,b = origin[:,:,0], origin[:,:,1]
    near = np.full_like(x,-1e5)
    normal = np.zeros_like(screen)
    metal = np.zeros_like(screen)
    half = 0.135
    # Front/back faces and a fluted outer wall share an actual thickness at every angle.
    if abs(ray[2])>1e-6:
        side = np.sign(ray[2])
        t = (side*half-origin[:,:,2])/ray[2]
        u,v = a+t*ray[0], b+t*ray[1]
        r = np.hypot(u,v)
        mask = r<=1
        near[mask] = t[mask]
        bolt = bolt_distance(u*side,v)
        bevel = np.clip((bolt+.035)/.065,0,1)*.067
        rim = .072*np.exp(-((r-.916)/.050)**2)
        rim += .020*np.exp(-((r-.755)/.026)**2)
        height = bevel+rim
        # The stamped relief has its own light-facing and shadow-facing bevels.
        eps = 0.008
        def profile(uu,vv):
            rr=np.hypot(uu,vv)
            return (.067*np.clip((bolt_distance(uu*side,vv)+.035)/.065,0,1)
                    + .072*np.exp(-((rr-.916)/.050)**2) + .020*np.exp(-((rr-.755)/.026)**2))
        normal[:,:,0] = -(profile(u+eps,v)-height)/eps
        normal[:,:,1] = -(profile(u,v+eps)-height)/eps
        normal[:,:,2] = side
        base = np.zeros_like(screen)+[1.00,.75,.23]
        base[(r<.84)] = [.98,.63,.14]
        base[(r>.77)&(r<.815)] = [.68,.33,.070]
        base[(r>.958)] = [.74,.39,.087]
        base[(bolt>-.058)&(bolt<-.006)] = [.65,.31,.065]
        base[(bolt>=-.006)] = [1.,.87,.45]
        metal[mask] = base[mask]
    A = ray[0]**2 + ray[1]**2
    if A>1e-6:
        B = a*ray[0]+b*ray[1]
        disc = B*B-A*(a*a+b*b-1)
        t = (-B+np.sqrt(np.maximum(disc,0)))/A
        z = origin[:,:,2]+t*ray[2]
        mask = (disc>=0)&(np.abs(z)<=half)&(t>near)
        near[mask] = t[mask]
        u,v = a+t*ray[0],b+t*ray[1]
        grooves = np.sin(np.arctan2(v,u)*42)*.18
        normal[mask] = np.stack((u-v*grooves,v+u*grooves,np.zeros_like(x)),axis=-1)[mask]
        metal[mask] = [0.85,0.46,0.12]
        metal[mask&(np.abs(z)>half*.76)] = [1.,.70,.23]
    n = normal @ rot.T
    n /= np.maximum(0.01, np.linalg.norm(n,axis=-1,keepdims=True))
    diffuse = np.clip(n@lamp,0,1)
    spec = np.maximum(n@light_half,0)**19
    sweep = np.exp(-((x*.76+y*.91-.33)/.26)**2)
    luma = .64+.36*diffuse+.080*y+.12*sweep
    rgb = metal*luma[:,:,None]+(spec*.35+sweep*.065)[:,:,None]*[1.,.89,.58]
    mask = near>-1e4
    alpha = mask.astype('uint8')*255
    border = cv2.dilate(alpha,np.ones((6,6),'uint8'))
    rgb[~mask] = [.30,.18,.084]
    rgba = np.dstack(((rgb.clip(0,1)*255).astype('uint8'),border))
    return Image.fromarray(rgba).resize((SIZE,SIZE),Image.Resampling.LANCZOS)


strip = Image.new('RGBA',(SIZE*FRAMES,SIZE))
for i in range(FRAMES):
    strip.paste(render((i/FRAMES)*2*np.pi),(i*SIZE,0))
strip.save(Path(__file__).resolve().parents[2]/'public'/'subestacao-zero'/'moeda-da-subestacao.webp',quality=93,method=6)
