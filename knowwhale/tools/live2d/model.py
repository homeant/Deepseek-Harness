"""Compile KnowWhale's art meshes. Uses live2d-autorig-claude for binary I/O only."""
import json
from pathlib import Path
import numpy as np
from src.autorig.build import RigBuilder, ArtMeshSpec, Mesh
from src.autorig.emit import model3, eye_blink_group, lipsync_group, cdi3

out = Path('assets/live2d')
rig = RigBuilder(680, 840)
params = {}


def parameter(name, keys=(-1, 0, 1), default=0):
    params[name] = rig.add_param('Param'+name, keys[0], keys[-1], default, list(keys))


parameter('AngleX', (-30, -15, 0, 15, 30))
for axis in 'YZ':
    parameter('Angle'+axis, (-30, 0, 30))
for side in 'LR':
    parameter('Eye'+side+'Open', (0, .5, 1, 1.16), 1)
    parameter('Brow'+side+'Y')
    parameter('Tear'+side, (0, .18, .8, 1))
for name in ['EyeBallX', 'EyeBallY', 'MouthForm', 'HairSwing', 'FrontHair', 'BodyAngleZ']:
    parameter(name)
for side in 'LR':
    parameter('Arm'+side, (-1, -.65, -.25, 0, .33, .66, 1))
parameter('BodyAngleY', (0, 1))
parameter('Breath', (0, 1))
parameter('EyeSmile', (0, 1))
parameter('Blush', (0, 1))
parameter('Step')
parameter('MouthOpenY', (0, .4, 1))
head = ['AngleX','AngleY','AngleZ','Breath','BodyAngleZ','BodyAngleY']
parts = {name: rig.add_part('Part'+name) for name in ['Body','Head','EyeL','EyeR','Mouth']}


def yaw(x, y, degrees):
    """Project the painted head and its facial layers around the same vertical axis."""
    if not degrees:
        return x, y
    angle = np.deg2rad(degrees)
    c, s = np.cos(angle), np.sin(angle)
    u = x-386
    # Fit a curved face to the front drawing. The crown recedes toward the
    # rotation axis. Rotate in XZ, then project relative to the front view.
    t = np.clip((y-167)/233, 0, 1)
    front = t*t*(3-2*t)
    radius = np.minimum(abs(u), 120)
    px = np.sign(u)*radius
    # The parting and fringe turn together, while the chin curves back
    # under the mouth. A long lens keeps the two irises at similar heights.
    z = 74+104*front-radius**2/360-.003*np.maximum(0,y-489)**2
    scale = 1250/(1250+z-(z*c-px*s))
    projected = (px*c+z*s)*scale
    # The near lock swings in front of a separate layer of back hair.
    # The far fin disappears behind the skull on the opposite side.
    side = np.sign(u)
    rim = 211
    temple = np.clip((abs(u)-120)/(rim-120), 0, 1)
    fin = np.maximum(0, abs(u)-rim)
    edge = side*rim*c + s*np.where(side*s<0, 66, 20)
    span = 1-.64*np.maximum(0,s*side)+.25*np.maximum(0,-s*side)
    X = projected*(1-temple) + edge*temple + side*fin*span
    Y = (y-486)*(scale-1)*(1-temple)*front
    return 386+X, y+Y


def mesh(label, part, center, half_size, uv, grid, controls, deform, zoom=1, flip=1, shoulder_x=None, deform_yaw=yaw):
    nx, ny = grid
    w, h = half_size
    xx, yy = np.meshgrid(np.linspace(-w, w, nx+1), np.linspace(-h, h, ny+1))
    x, y = xx.ravel(), yy.ravel()
    tex = np.column_stack(((uv[0]+x*zoom*flip)/1024, 1-(uv[1]+y*zoom)/1024))
    indices = []
    for j in range(ny):
        for i in range(nx):
            a = j*(nx+1)+i
            b = a + nx + 1
            indices.extend([a,b,a+1, a+1,b,b+1])
    bound = [params[k] for k in controls]

    def keyform(cell):
        v = {k:rig.params[p].keys[i] for k,p,i in zip(controls, bound, cell)}
        dx, dy = deform(x, y, v)
        X, Y = center[0]+dx, center[1]+dy
        bow = v['BodyAngleY']
        # Forward pitch about the hips. The feet stay planted. The shoulders
        # approach the viewer as the projected length of the torso shortens.
        hip, collar, shoulder = 708, 564, 621
        pitch = 1 - np.cos(np.deg2rad(58))
        if part != 'Body':
            # Yaw in head space before rolling about the collar.
            X, Y = deform_yaw(X, Y, v['AngleX'])
            a = np.deg2rad(.29*v['AngleZ'])
            u, t = X-386, Y-564
            X = 386 + np.cos(a)*u - np.sin(a)*t
            Y = 564 + np.sin(a)*u + np.cos(a)*t
            depth = np.clip(1 - (u/320)**2 - ((Y-455)/395)**2, .08, 1)
            Y -= v['AngleY'] * (.1 + .44*depth)
            # The whole head follows the collar; show more crown as it tips.
            X += bow * .035 * (X-386)
            forehead = np.exp(-((Y-414)/105)**2)
            Y += bow * (pitch*(hip-collar) + .085*(collar-Y) + 13*depth + 17*forehead - 5)
        elif label == 'DressCurls':
            chest = np.clip((hip-Y)/(hip-shoulder), 0, 1)
            locks = np.clip((np.abs(X-390)-120)/85, 0, 1)
            X += bow * chest * .075 * (X-390) * (1-locks)
            Y += bow * pitch * np.maximum(0,hip-Y) * (1-.44*locks)
        else:
            # Carry both sleeve pivots with the shoulders. Let forearms hang
            # under gravity rather than compressing them with the chest.
            X += bow * .075 * (shoulder_x-390)
            Y += bow * pitch * (hip-shoulder)
        # Shoulders, head and sleeves share the same balance over the feet.
        weight = np.clip((855-Y)/224, 0, 1) if label == 'DressCurls' else 1
        X += weight * 26*v['BodyAngleZ']
        Y -= weight * (19*v['Breath'] - 5 + (X-390)*.052*v['BodyAngleZ'])
        return np.column_stack((X-400, 525-Y))
    geometry = Mesh(np.column_stack((x,y)), tex, indices)
    rig.add_mesh(ArtMeshSpec('Art'+label,geometry,parts[part],draw_order=100+len(rig.meshes),
                             bound_params=bound,deform=keyform))


def body(x, y, v):
    # During a stride only the swinging foot leaves the floor.
    outside = np.clip((abs(x)-130)/82, 0, 1)
    stride = np.maximum(0, np.sign(x+9)*v['Step']) * np.clip((y-127)/47,0,1)
    return (x+outside*16*v['HairSwing'] + 16*v['Step']*stride,
            y-30*stride)


def hair(x, y, v):
    strand = np.clip((-y-85)/119,0,1)**2
    tips = np.clip((abs(x+14)-218)/68,0,1)**2
    return x+(strand*17+tips*9)*v['FrontHair'], y+strand*5*v['FrontHair']


mesh('DressCurls','Body',(400,696),(300,222),(302,654),(24,21),
     ['Breath','BodyAngleZ','HairSwing','BodyAngleY','Step'],body)


def sleeve(side, left, shoulder, sign):
    key = 'Arm'+side
    def arm(x,y,v):
        # Bend a little more past the elbow. The shoulder stays in the bodice.
        dx, dy = x+left+64-shoulder, y+620-579
        bend = np.clip((dy-30)/65, 0, 1)
        angle = sign*np.deg2rad((53+22*bend)*v[key])
        if v[key] >= -.25:
            return (x + (np.cos(angle)-1)*dx - np.sin(angle)*dy,
                    y + np.sin(angle)*dx + (np.cos(angle)-1)*dy)
        # Fold the forearm in front of the apron, rotating about the elbow.
        fold = (-v[key]-.25)/.75
        upper = -sign*np.deg2rad(13.25+22*fold)
        lower = -sign*np.deg2rad(18.75+(84-5*sign)*fold)
        ex, ey = -sign*19, 45
        def rotate(x,y,a):
            return np.cos(a)*x-np.sin(a)*y, np.sin(a)*x+np.cos(a)*y
        ax, ay = rotate(dx,dy,upper)
        bx, by = rotate(ex,ey,upper)
        fx, fy = rotate(dx-ex,dy-ey,lower)
        f = np.clip((dy-26)/41,0,1)
        f = f*f*(3-2*f)
        return x-dx+ax+f*(bx+fx-ax), y-dy+ay+f*(by+fy-ay)
    mesh('Sleeve'+side,'Body',(left+64+98,662),(64,88),(704 if sign == 1 else 878,874),
         (12,20),[key,'Breath','BodyAngleZ','BodyAngleY'],arm,shoulder_x=shoulder+98)


sleeve('R',128,215,1)
sleeve('L',331,371,-1)


def back_hair(x,y,degrees):
    return x-9*np.sin(np.deg2rad(degrees)), y


for side, sign in [('R',-1), ('L',1)]:
    mesh('BackHair'+side,'Head',(394+sign*156,400),(63,175),(966,178),(4,9),head,
         lambda x,y,v: (x,y),zoom=.8,flip=sign,deform_yaw=back_hair)

mesh('FringeFace','Head',(400,355),(300,224),(302,225),(32,26),head+['FrontHair'],hair)


def eye(side, cx, flip):
    lid = 'Eye'+side+'Open'
    brow = 'Brow'+side+'Y'
    part = 'Eye'+side
    def white(x,y,v):
        return x, (y-12)*v[lid]+12
    def iris(x,y,v):
        pupil = 1-1.45*max(0,v[lid]-1)
        return x*pupil+v['EyeBallX']*6, (y*pupil-12-v['EyeBallY']*3)*v[lid]+12
    def lash(x,y,v):
        f = v[lid]
        curve = (1-f)*(1-2.6*v['EyeSmile'])*(8-16*(x/51)**2)
        return x, (y+5)*(.62+.38*f)+13-40*f + curve
    def arch(x,y,v):
        return x, y-11*v[brow]-flip*x*v[brow]*.19
    def tear(x,y,v):
        p = v['Tear'+side]
        scale = min(1,p/.18,(1-p)/.2)
        return x*scale-16*flip*p, y*scale+107*p**2
    def blush(x,y,v):
        return x*v['Blush'], y*v['Blush']
    mesh(part+'Blush',part,(cx-13*flip,532),(35,21),(949,551),(3,2),head+['Blush'],blush,1.8,flip)
    mesh(part+'White',part,(cx,494),(47,37),(800,120),(3,3),head+[lid],white,2,flip)
    mesh(part+'Iris',part,(cx,494),(32,38),(800,300),(3,3),head+[lid,'EyeBallX','EyeBallY'],iris,2,flip)
    mesh(part+'Lash',part,(cx,494),(58,30),(800,420),(10,2),head+[lid,'EyeSmile'],lash,2,flip)
    mesh(part+'Brow',part,(cx,425),(36,15),(800,520),(3,1),head+[brow],arch,2,flip)
    mesh(part+'Tear',part,(cx-24*flip,513),(15,22),(944,700),(2,3),head+['Tear'+side],tear,2,flip)


eye('R',319,1)
eye('L',455,-1)


def lips(x,y,v):
    f, a = v['MouthForm'],v['MouthOpenY']
    width = .85+.42*f
    curve = (.9-f)*5*(x/23)**2
    return x*width, (y+curve-1)*a


def smile(x,y,v):
    f = v['MouthForm']
    curve = 2*max(0,f)+9*min(0,f)
    return x*(1+.38*f), (y-curve*(x/13)**2)*(1-min(1,v['MouthOpenY']/.4))


for name, extent, uv, fn in [('Smile',(17,8),(800,730),smile),('Lips',(27,20),(800,634),lips)]:
    mesh(name,'Mouth',(384,541),extent,uv,(8,3),head+['MouthForm','MouthOpenY'],fn,3)
moc = rig.build()
(out/'KnowWhale.moc3').write_bytes(moc.to_bytes())
ids = [p.pid for p in rig.params]
manifest = model3('KnowWhale',['KnowWhale.png'],False,True,[eye_blink_group(ids),lipsync_group(ids)])
manifest['FileReferences']['Motions'] = {'Shake': [{'File': 'motions/shake.motion3.json'}]}
for ext, data in [('model3',manifest),('cdi3',cdi3(rig.params,rig.parts))]:
    (out/f'KnowWhale.{ext}.json').write_text(json.dumps(data,indent=2)+'\n')
