"""Pack read-only reference frames and Neon overrides with transparent gutters."""
import json
import shutil
import emote_art
import part3_art
import zodiac_art
from commander_art import border_key, commander, petitioner, spider_mine, sunshine
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from math import ceil, sqrt

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps, ImageSequence

ROOT = Path(__file__).resolve().parents[1]
REF = ROOT / "Rakoko&Kimong-Images"
SRC = ROOT / "assets-src"
DEFAULT = SRC / "fallback"
OUT = ROOT / "public/assets"
ATL = OUT / "atlases"
SIZE, PAD = 1024, 4
REACTIONS = ("glare", "splat", "barely", "peek")


def cyan_key(image):
    """Pull a soft matte against #00ccff, retaining the enclosed blue sweat drop."""
    rgba = np.array(image.convert("RGBA"))
    r, g, b = rgba[:, :, :3].astype("f").transpose(2, 0, 1)
    chroma = np.minimum((g-r)/204, (b-r)/255)
    # The JPEG smears 4:2:0 chroma across the dark contour. Restrict despill
    # to a band around the backing so internal highlights keep their hue.
    backing = Image.fromarray((chroma > .66).astype("uint8") * 255)
    edge = np.asarray(backing.filter(ImageFilter.MaxFilter(11))) > 0
    matte = np.clip((.85 - chroma) / .68, 0, 1)
    rgba[:, :, 3][edge] = np.rint(rgba[:, :, 3] * matte)[edge]
    spill = edge & (chroma > .015)
    rgba[:, :, 1][spill] = np.minimum(g, r+3)[spill]
    rgba[:, :, 2][spill] = np.minimum(b, r+4)[spill]
    rgba[rgba[:, :, 3] == 0] = 0
    return Image.fromarray(rgba)


def check_reactions(atlas, frames):
    for label in REACTIONS:
        f, = frames[label]
        x, y, w, h = (f[k] for k in ("x", "y", "w", "h"))
        rgba = np.asarray(atlas.crop((x-PAD, y-PAD, x+w+PAD, y+h+PAD)), dtype=int)
        r, g, b, a = rgba.transpose(2, 0, 1)
        outside = np.ones_like(a, bool)
        outside[PAD:-PAD, PAD:-PAD] = False
        # Include the opaque contour as well as antialiased pixels.
        edge = np.asarray(Image.fromarray(a.astype("uint8")).filter(ImageFilter.MinFilter(5))) < 255
        fringe = (a > 0) & edge & (g-r > 20) & (b-r > 28)
        if a[outside].any() or fringe.any() or a.max() != 255:
            raise ValueError(f"{label}: dirty gutter or {fringe.sum()} cyan fringe pixels")
        print(f"kimong/{label}: {w}x{h}, clean alpha, {fringe.sum()} cyan edge pixels")


def key(image):
    rgba = np.array(image.convert("RGBA"))
    rgb = rgba[:, :, :3].astype('f')
    delta = np.linalg.norm(rgb - [0, 255, 102], axis=2)
    matte = np.clip((delta - 40) / 100, 0, 1)
    # JPEG chroma subsampling leaves green fringes on dark hair and cuffs.
    spill = rgb[:,:,1] - np.maximum(rgb[:,:,0],rgb[:,:,2])
    matte = np.minimum(matte, 1 - np.clip((spill-26) / 124, 0, 1))
    rgba[:, :, 3] = np.rint(rgba[:, :, 3] * matte)
    edge = (matte < 1) | (spill > 10)
    rgba[:, :, 1][edge] = np.minimum(rgb[:, :, 1], rgb[:, :, 0] + 5)[edge]
    rgba[:, :, 2][edge] = np.minimum(rgb[:, :, 2], rgb[:, :, 0] + 16)[edge]
    return Image.fromarray(rgba)


def cells(im, cols, rows, inset=0):
    w, h = im.width / cols, im.height / rows
    for y in range(rows):
        for x in range(cols):
            yield im.crop((round(x*w)+inset, round(y*h)+inset, round((x+1)*w)-inset, round((y+1)*h)-inset))


def override_frames(stem, names):
    """3 x 1 (also 1 x 3 or 2 x 2) portraits or a 2 x 2 mechanic sheet."""
    path = override(stem)
    if not path:
        return
    with Image.open(path) as source:
        im = source.convert("RGBA")
    aspect = im.width / im.height
    n=len(names)
    cols,rows = (n,1) if aspect>=2 else (1,n) if aspect<=.5 else (2,2)
    corners=np.asarray(im)[[0,0,-1,-1],[0,-1,0,-1]].astype(int)
    r,g,b,a=np.median(corners,axis=0)
    if a>10 and g-r>60:
        im = cyan_key(im) if b>g-15 else key(im)
    return {name:[(cel,120)] for name,cel in zip(names,cells(im,cols,rows))}


def clean_edges(frame):
    # Audit both chroma backings after the final resize. Preserve interior
    # blue irises, LEDs and sweat highlights, including their saturation.
    image=np.array(frame)
    r,g,b,a=image.astype(np.int16).transpose(2,0,1)
    alpha=ImageOps.expand(frame.getchannel("A"),2,0)
    edge=np.asarray(alpha.filter(ImageFilter.MinFilter(5)))[2:-2,2:-2]<255
    spill=edge & ((g-np.maximum(r,b)>10) | ((g-r>16)&(b-r>22)))
    image[:,:,1][spill]=np.minimum(g,r+5)[spill]
    image[:,:,2][spill]=np.minimum(b,r+16)[spill]
    magenta=edge & (np.minimum(r,b)-g>20)
    image[:,:,0][magenta]=np.minimum(r,g+12)[magenta]
    image[:,:,2][magenta]=np.minimum(b,g+12)[magenta]
    image[a<4]=0
    return Image.fromarray(image)


def audit(name, atlas):
    r,g,b,a=np.asarray(atlas).astype(np.int16).transpose(2,0,1)
    edge=np.asarray(atlas.getchannel("A").filter(ImageFilter.MinFilter(5)))<255
    fringe=edge & (a>0) & ((g-np.maximum(r,b)>10) | ((g-r>20)&(b-r>28)) | (np.minimum(r,b)-g>20))
    if max(atlas.size)>4096 or fringe.any():
        raise ValueError(f"{name} {atlas.size}: {fringe.sum()} fringe pixels")
    print(f"{name}: {fringe.sum()} chroma fringe pixels")


WAVE2 = {"ch01-debut": 1024, "ch03-presenter": 1024, "ch08-sebae": 1344, "zodiac-kimong": 1176}
WAVE3 = {"ch02-shrine": 512, "ch06-mocap": 1392, "ch04-review": 704, "ch05-interview": 1440,
         "ch10-quiz": 1248, "ch11-karaoke": 1200, "ch12-signoff": 1104, "fever-live": 480}
WEBP_SHEETS = {"hamma": 1280, **WAVE2, **WAVE3}


def check_gutters(name, atlas, frames):
    alpha = np.asarray(atlas.getchannel("A"))
    for label,seq in frames.items():
        for f in seq:
            x,y,w,h = (f[k] for k in ("x","y","w","h"))
            padded = alpha[y-PAD:y+h+PAD, x-PAD:x+w+PAD]
            if (padded.shape != (h+2*PAD,w+2*PAD) or
                    padded[:PAD].any() or padded[-PAD:].any() or
                    padded[:,:PAD].any() or padded[:,-PAD:].any()):
                raise ValueError(f"{name}/{label}: missing {PAD}px transparent gutter")


def check_covers():
    # The cards are opaque, full bleed. Check for backing colors directly
    # on the shipped WebPs, separately from the transparent atlas edges.
    for path in sorted(OUT.glob("ch-*.webp")):
        with Image.open(path) as card:
            pixels = np.asarray(card.convert("RGBA"), dtype=np.int16)
        if pixels[:,:,3].min() < 255:
            raise ValueError(f"{path.name}: incomplete cover")
        for key in ((0,255,0),(0,255,102),(0,204,255),(255,0,255)):
            count = np.count_nonzero(np.abs(pixels[:,:,:3]-key).max(2)<=20)
            if count:
                raise ValueError(f"{path.name}: {count} backing pixels near {key}")
        print(f"{path.name}: 0 chroma fringe pixels")


def pack(name, groups):
    size = {**WEBP_SHEETS, "kimong-expr": 1536, "kimong-suit": 704,
            "rakoko-turret": 1088, "kimong-scv": 512}.get(name, SIZE)
    total = sum(map(len, groups.values()))
    grid = ceil(sqrt(total))
    width, height = size // grid, size // ceil(total / grid)
    atlas = Image.new("RGBA", (size, size))
    frames = {}
    count = 0
    for label, seq in groups.items():
        frames[label] = []
        for source, ms in seq:
            box = source.getchannel("A").point(lambda a: 255 if a > 26 else 0).getbbox()
            if not box:
                raise ValueError(f"Empty sprite in {label}")
            bounds = (width - PAD*2, height - PAD*2)
            if name == "rakoko-turret":
                # Native 536 px portraits preserve both the ink and the mint LEDs.
                frame = source.crop(box)
                frame.thumbnail(bounds, Image.Resampling.LANCZOS)
            elif name in WEBP_SHEETS and name != "ch02-shrine":
                # The interview camera uses a full-height close-up.
                limit = bounds[1] if name == "ch05-interview" else 456
                frame = part3_art.hamma_pose(source.crop(box), (bounds[0], min(limit, bounds[1])))
            else:
                frame = ImageOps.contain(source.crop(box), bounds, Image.Resampling.LANCZOS)
            frame = clean_edges(frame)
            x, y = count % grid * width + PAD, count // grid * height + PAD
            atlas.paste(frame, (x, y))
            frames[label].append(dict(x=x, y=y, w=frame.width, h=frame.height, ms=ms))
            count += 1
    if name == "kimong":
        check_reactions(atlas, frames)
    audit(name, atlas)
    check_gutters(name, atlas, frames)
    meta = dict(size=size, padding=PAD, frames=frames)
    if name in WEBP_SHEETS:
        # Preserve zero RGB under transparent texels too. Otherwise WebP
        # can borrow colors from a neighboring pose during compression.
        atlas.save(OUT / (name + ".webp"), lossless=True, exact=True, method=6)
        (OUT / (name + ".json")).write_text(json.dumps(meta, indent=2), encoding="utf8")
    else:
        # Leave existing identical atlases alone, including the shared Rakoko pair.
        encoded = BytesIO()
        atlas.save(encoded, format="PNG", optimize=True)
        image_path, meta_path = ATL / f"{name}-atlas.png", ATL / f"{name}-atlas.json"
        if not image_path.exists() or image_path.read_bytes() != encoded.getvalue():
            image_path.write_bytes(encoded.getvalue())
        data = json.dumps(meta, indent=2)
        if not meta_path.exists() or meta_path.read_text(encoding="utf8") != data:
            meta_path.write_text(data, encoding="utf8")
    print(name, count, "frames", atlas.size, "padding", PAD)


def pack_hamma(sources):
    """Overrides are independent. Missing poses come from the 3 × 2 source sheet."""
    sheet = SRC / "fallback/hamma.png"
    sources["fallback/hamma.png"] = sha256(sheet.read_bytes()).hexdigest()
    poses = {}
    with Image.open(sheet) as im:
        for name, original in zip(part3_art.HAMMA, cells(im.convert("RGBA"), 3, 2)):
            art = None
            for ext in ("png", "webp", "jpg", "jpeg"):
                path = SRC / "hamma" / f"{name}.{ext}"
                if not path.is_file():
                    continue
                sources[path.relative_to(SRC).as_posix()] = sha256(path.read_bytes()).hexdigest()
                if art is None:
                    with Image.open(path) as override:
                        art = ImageOps.exif_transpose(override).convert("RGBA")
                    r, g, b, a = art.getpixel((0, 0))
                    if a > 10 and g-r > 60:
                        art = cyan_key(art) if b > g-15 else key(art)
            if art is None:
                art = original
                # Preserve the source's antialiasing, discarding low alpha noise.
                art.putalpha(art.getchannel("A").point(lambda a: 0 if a < 8 else 255 if a > 247 else a))
            poses[name] = [(art, 120)]
    pack("hamma", poses)
    return poses


def override(stem):
    for suffix in (".png", ".jpg", ".jpeg"):
        file = SRC / (stem + suffix)
        if file.is_file():
            print("Using", file.name)
            return file
    return None


def expressions(source):
    """Repair only the face on the first standing cel. Work at 4x source scale."""
    scale = 4
    size = tuple(n * scale for n in source.size)
    clean = source.resize(size, Image.Resampling.LANCZOS)
    # Borrow adjacent fabric, keeping the original color grain and lighting.
    mask = Image.new("L", size)
    m = ImageDraw.Draw(mask)
    def pts(points):
        return [(round(x*scale), round(y*scale)) for x, y in points]

    m.polygon(pts([(224,187),(251,185),(293,208),(282,248),(260,249),(227,239)]), fill=255)
    m.polygon(pts([(337,209),(380,184),(381,219),(373,244),(346,245)]), fill=255)
    m.rounded_rectangle((291*4,228*4,341*4,272*4), radius=27, fill=255)
    # Clone olive from the left and coral from above, then restore the curved seam.
    patch = np.asarray(clean.crop((278*4,132*4,323*4,184*4)))
    coral = Image.fromarray(np.pad(patch, ((0,size[1]-len(patch)), (0,size[0]-patch.shape[1]), (0,0)), mode="reflect"))
    olive = Image.new("RGBA", size)
    olive.paste(clean, (41*scale, 0))
    seam = [(251,184),(254,197),(259,212),(261,225),(259,238),(255,248)]
    region = Image.new("L", size)
    ImageDraw.Draw(region).polygon(pts([(210,182),*seam,(210,252)]), fill=255)
    coral.paste(olive, mask=region.filter(ImageFilter.GaussianBlur(3)))
    clean.paste(coral, mask=mask.filter(ImageFilter.GaussianBlur(4)))
    ink = "#2A1718"
    def line(points, width=4, color=ink):
        points = pts(points)
        d.line(points, fill=color, width=round(width*4), joint="curve")
        r = round(width*2)
        for x,y in (points[0],points[-1]):
            d.ellipse((x-r,y-r,x+r,y+r), fill=color)

    def oval(x, y, rx, ry, color, stroke=None, w=3):
        d.ellipse(pts([(x-rx,y-ry),(x+rx,y+ry)]), fill=color, outline=stroke, width=w*4)

    def curve(a, b, c):
        return [tuple((1-t)**2*u+2*t*(1-t)*v+t*t*w for u,v,w in zip(a,b,c))
                for t in np.linspace(0,1,32)]

    d = ImageDraw.Draw(clean)
    line(seam, 1.65)
    for x,y in [(256,199),(260,218),(259,237)]:
        line([(x-5,y+1),(x+5,y-1)], 2)

    frames = {}
    for style in ("sleepy","blank","sparkle","grin"):
        cel = clean.copy()
        d = ImageDraw.Draw(cel)
        for x,y,k in [(257,213,1),(360,211,-1)]:
            w = 1 if k>0 else .78
            if style in ("grin","sparkle"):
                oval(x-12*k, y+27, 15*w, 7, "#F07177")
                for i in [-4,2]:
                    line([(x-12*k+i,y+29),(x-9*k+i,y+25)],1.6,"#FFB5A4")
            if style == "sleepy":
                # A flat upper lid cuts across the dark half-open eye.
                lid=curve((x-17*w,y),(x-10*w,y+28),(x+17*w,y))
                d.polygon(pts(lid),fill=ink)
                line(lid, 4)
                line(curve((x-21*w,y-3),(x,y+3),(x+21*w,y-3)), 6)
                line(curve((x-13*w,y-12),(x,y-7),(x+10*w,y-11)),2.5,"#763C35")
            elif style == "blank":
                oval(x, y, 8.5*w, 9, ink)
            elif style == "sparkle":
                oval(x, y-2, 25*w, 27, "#4B2934",ink,4)
                oval(x, y+12, 14*w, 8, "#C56653")
                star = [(0,-21),(5,-7),(20,-1),(5,4),(0,19),(-5,4),(-20,-1),(-5,-7)]
                d.polygon(pts([(x+u*w,y+v-3) for u,v in star]),fill="#FFFEF3")
                oval(x+12*w,y-16,4*w,4,"white")
                oval(x-11*w,y+9,3*w,3,"white")
            else:
                line([(x-17*k*w,y-15),(x+17*k*w,y+1),(x-16*k*w,y+12)],7)
        if style == "sleepy":
            oval(314,244,6,8,"#A34241",ink)
            line([(397,247),(416,244),(402,264),(420,262)],4)
            line([(420,227),(431,225),(424,237),(435,235)],3)
        elif style == "blank":
            line([(304,240),(324,240)],4)
        else:
            lip = curve((292,233),(314,240),(336,232))
            if style == "grin":
                lip = curve((291,232),(302,242),(314,230))+curve((314,230),(325,242),(338,231))
            lower = curve(lip[-1],(316,292 if style=="sparkle" else 284),lip[0])
            d.polygon(pts(lip+lower),fill="#A32A3C")
            oval(314,253 if style=="sparkle" else 250,11,6,"#FF796F")
            line(lip+lower,3.5)
            if style=="grin":
                d.polygon(pts([(299,237),(307,237),(303,244)]),fill="#FFF9E4")
        frames["expr/idle_"+style] = [(cel, 120)]
    return frames


class Background:
    """Flat cel shapes in stage coordinates, downsampled only at export."""
    scale = 3

    def __init__(self, color):
        self.image = Image.new("RGB", (1280*self.scale, 720*self.scale), color)
        self.pen = ImageDraw.Draw(self.image, "RGBA")

    def points(self, xy):
        return tuple(round(n*self.scale) for n in xy)

    def box(self, xy, color, r=0, stroke=None, w=2):
        self.pen.rounded_rectangle(self.points(xy), r*self.scale, color, stroke, w*self.scale)

    def oval(self, xy, color, stroke=None, w=2):
        self.pen.ellipse(self.points(xy), color, stroke, w*self.scale)

    def poly(self, xy, color):
        self.pen.polygon(self.points(xy), color)

    def line(self, xy, color, w=2):
        self.pen.line(self.points(xy), color, w*self.scale, joint="curve")


class StudioArt(Background):
    """PART 2 and PART 3 stage and card art share a 4x coordinate system."""
    scale = 4

    def __init__(self, color, size=(1280,720), mode="RGB"):
        self.image = Image.new(mode, self.points(size), color)
        self.pen = ImageDraw.Draw(self.image, "RGBA")

    def gradient(self, top, bottom, y=0, end=720):
        strip = Image.new("RGB", (1,2))
        strip.putpixel((0,0), bytes_to_rgb(top))
        strip.putpixel((0,1), bytes_to_rgb(bottom))
        self.image.paste(strip.resize(self.points((self.image.width//self.scale,end-y)),Image.Resampling.BILINEAR),
                         (0,y*self.scale))

    def star(self,x,y,r,color="#fff4b6"):
        from math import cos, sin, pi
        self.poly([n for i in range(8) for n in (x+cos(i*pi/4)*r*(.26 if i%2 else .85),
                                                y+sin(i*pi/4)*r*(.26 if i%2 else 1))],color)

    def blossom(self,x,y,r,color):
        from math import cos, sin, pi
        for i in range(5):
            u,v=x+cos(i*2*pi/5)*r*.58,y+sin(i*2*pi/5)*r*.58
            self.oval((u-r*.49,v-r*.49,u+r*.49,v+r*.49),color)
        self.oval((x-r*.25,y-r*.25,x+r*.25,y+r*.25),"#ffd473")

    def actor(self,cel,x,y,height,angle=0):
        cel = cel.crop(cel.getchannel("A").point(lambda a:255 if a>26 else 0).getbbox())
        # Outline the original artwork once at source resolution.
        cel = emote_art.sticker(cel,1)
        scale = height*self.scale/cel.height
        cel = cel.resize((round(cel.width*scale),height*self.scale),Image.Resampling.LANCZOS)
        if angle:
            cel = cel.rotate(angle, Image.Resampling.BICUBIC,expand=True)
        self.image.paste(cel,(round(x*self.scale-cel.width/2),round(y*self.scale)),cel)

    def finish(self,size):
        return self.image.resize(size,Image.Resampling.LANCZOS)


def bytes_to_rgb(hex_color):
    return tuple(bytes.fromhex(hex_color.lstrip("#")))


def interview_room(bg):
    from math import cos, sin, pi
    bg.gradient("#151335","#54266e")
    for i in range(-5,22):
        x=82*i
        bg.poly([x,0,x+35,0,x+311,515,x+276,515],"#e6bafe0e")
    # Curved neon proscenium, a fan of marquee lights and backlit fluting.
    for x,y in [(342,345),(942,337)]:
        for r,col in [(334,"#1c184c"),(324,"#653f9e"),(318,"#24134c"),(301,"#975dff"),
                      (296,"#ff9fe5"),(292,"#3c246f"),(261,"#974399"),(257,"#382465"),
                      (249,"#65fbd5"),(244,"#227282"),(238,"#24244f")]:
            bg.oval((x-r,y-r,x+r,y+r),col)
        for i in range(46):
            a=i*pi/23
            u,v=x+278*cos(a),y+278*sin(a)
            for r,col in [(10,"#ffbd5477"),(6,"#fff7ba")]:
                bg.oval((u-r,v-r,u+r,v+r),col)
        for i in range(-10,11):
            u=x+i*22
            h=sqrt(238**2-(u-x)**2)
            bg.line([u,y-h,u,y+h],"#ac92ff29",5)
        for i in range(3):
            bg.poly([x-204+i*160,0,x-152+i*160,0,x+32+i*188,514,x-126+i*155,514],"#fffded13")
    bg.box((0,459,1280,720),"#150f35")
    for y,col in [(465,"#9569db"),(477,"#fe81cf"),(484,"#682d74"),(551,"#7649ab"),(582,"#78ffe4")]:
        bg.box((0,y,1280,y+5),col)
    for x in range(-22,1280,27):
        bg.box((x,501,x+14,542),"#442c77",4)
        bg.box((x,506,x+14,540),"#4edaba" if x%5 else "#f383c6",3)
    for x,y,r in [(68,207,19),(574,353,22),(680,265,11),(1175,156,14),(745,403,31),(1191,318,29)]:
        bg.star(x,y,r)
    bg.gradient("#261e4f","#100f2d",590)


def forecast_room(bg, phase):
    # Three exposure plates share exactly the same mountains, towers and bridge.
    rng=np.random.default_rng(307)
    sky,glow,ridge,far,near,river,wood=[
        ("#68bce9","#ffda89","#e99882","#c28186","#875982","#f2a779","#764364"),
        ("#5652b7","#ff945f","#eb616f","#a04979","#56376e","#d06180","#452858"),
        ("#171849","#7548a0","#624892","#3b3674","#252452","#534080","#201d47")
    ][phase]
    bg.gradient(sky,glow,0,440)
    if phase:
        for i in range(75):
            x,y=int(rng.integers(1280)),int(rng.integers(290))
            bg.star(x,y,(i%4)+1,"#fff1bcaa" if phase==2 else "#fff6d18a")
    rng=np.random.default_rng(735)
    x,y=883,232
    for r,col in [(124,"#fff7bf18"),(101,"#fff7d826"),(81,"#fff2962f"),(66,"#fff1ac")]:
        if phase==2:r*=.59
        bg.oval((x-r,y-r,x+r,y+r),col)
    for i in range(22):
        x,y=int(rng.integers(1330)),int(rng.integers(92,308))
        w=int(rng.integers(39,152))
        bg.oval((x-w,y,x+w,y+5+i%6),"#fff1c845" if phase!=2 else "#e2b1ee20")
        bg.oval((x-w*.35,y-5,x+w*.5,y+4+i%6),"#fff1c835")
    for j,col in enumerate([ridge,far]):
        peaks=[(i*42,302+37*j+int(rng.integers(-37,26))) for i in range(32)]
        bg.poly([0,415,*[z for xy in peaks for z in xy],1280,415],col)
    bg.box((0,397,1280,495),river)
    for i in range(165):
        x,y=int(rng.integers(1270)),int(rng.integers(399,486))
        bg.line([x,y,x+int(rng.integers(13,78)),y],"#ffe3a353",1+i%3)
    for i in range(43):
        x=i*31
        y=391-int(rng.integers(17,89))
        w=int(rng.integers(18,42))
        bg.box((x,y,x+w,398),near)
        bg.box((x+4,y-5,x+w-5,y),near)
        for v in range(y+6,391,11):
            for u in range(x+4,x+w-4,8):
                if (u*3+v)%7<3:
                    bg.box((u,v,u+3,v+5),"#ffdc86aa" if phase else "#ffd79966")
    # Broadcast tower above a low cable bridge.
    for x in (795,1195):
        bg.line([x,208,x,340],near,4)
        bg.box((x-12,248,x+12,266),near,3)
        bg.box((x-9,251,x+9,255),"#ffdd92")
        bg.oval((x-3,202,x+3,208),"#ff486a")
        bg.line([x-66,430,x,356,x+69,430],near,4)
        bg.line([x,348,x,460],near,7)
    bg.box((0,428,1280,438),near)
    bg.line([0,427,1280,427],"#ffce97",2)
    for x in (0,328,662,989,1268):
        bg.box((x,0,x+12,488),wood)
        bg.line([x+13,0,x+13,488],"#ffc897a3")
        bg.poly([x+65,0,x+133,0,x+41,486,x+15,486],"#ffffff0c")
    bg.box((0,0,1280,85),wood)
    bg.line([0,85,1280,85],"#ffce89",4)
    bg.box((0,475,1280,492),wood)
    bg.line([0,476,1280,476],"#ffd9a3",4)
    bg.gradient(wood,"#211d43",492)
    for x in range(-350,1620,71):
        bg.line([x,494,x+(x-640)*.72,720],"#ffffff12")
    for y in (525,582,662):
        bg.line([0,y,1280,y],"#25153154",3)
    bg.box((373,336,430,557),"#1d1c42",6)
    bg.box((229,553,574,566),"#2c2c52",6)
    bg.box((37,118,762,540),"#211e48",22,"#f8c49f",5)


def hanok(bg):
    from math import sin
    bg.gradient("#ffc980","#ffedba")
    # Snow-covered ridges visible through paper screens.
    bg.gradient("#f99c70","#fff3cc",45,406)
    for i in range(2):
        for x in range(-100,1400,160):
            y=232+int(sin(x)*34)+i*45
            bg.poly([x-140,410,x,y,x+177,410],"#cf8874" if not i else "#ad6061")
            bg.poly([x-59,y+74,x,y,x+71,y+68,x+16,y+51,x-6,y+70,x-22,y+54],"#fff1db")
    bg.box((0,391,1280,475),"#ffdbb0")
    for x in (0,253,780,1033):
        bg.box((x,72,x+246,466),"#fbe1a5",6,"#8b3b28",10)
        for v in range(82,461,47):
            bg.line([x,v,x+244,v],"#c37445",4)
            bg.line([x,v+4,x+244,v+4],"#fff3c2",2)
        for u in range(x+9,x+241,38):
            bg.line([u,77,u,460],"#c37445",4)
        for u in range(x+9,x+227,76):
            for v in (82,364):
                bg.box((u+9,v+10,u+67,v+84),None,0,"#be6433",4)
                bg.box((u+28,v+35,u+48,v+59),"#dc9153")
    for x in (-11,232,474,760,1002,1244):
        bg.box((x,48,x+44,495),"#7e3327",6)
        bg.box((x+4,63,x+30,475),"#ad5132",6)
        bg.line([x+8,55,x+8,467],"#ed9455",4)
        for y in (82,438):
            bg.box((x-4,y,x+48,y+23),"#532b28",3,"#e59141")
            bg.box((x,y+5,x+43,y+17),"#296962",2)
    for y,col in [(0,"#561f20"),(21,"#953f2c"),(54,"#286866"),(70,"#ffb747"),(76,"#652526")]:
        bg.box((0,y,1280,88),col)
    for i in range(34):
        x=13+i*39
        bg.poly([x,54,x+19,34,x+38,54,x+19,69],"#1f5854")
        bg.blossom(x+19,51,11,"#fd9c66")
    for side in (1,-1):
        x=0 if side==1 else 1280
        for pts,w in [([0,225,91,192,156,198,243,150,338,156,412,125],9),
                      ([130,196,182,147,189,94],5),([220,160,260,118,300,100],5),
                      ([290,153,330,190,374,181],4)]:
            bg.line([x+v*side if j%2==0 else v for j,v in enumerate(pts)],"#73352a",w)
        for i,(u,v) in enumerate([(93,192),(186,120),(178,151),(196,178),(231,157),(282,110),
                                   (266,134),(312,152),(338,189),(355,151),(400,124)]):
            bg.blossom(x+side*u,v,11+i%3*3,"#c63441" if i%2 else "#ff7070")
        # Pair of silk lanterns with brass caps and fringe.
        for u,v in [(69,166),(429,123)]:
            cx=x+side*u
            bg.line([cx,68,cx,v],"#632c2a",5)
            for j in range(-3,4):
                bg.line([cx+2*j,v+40,cx+3*j,v+85-abs(j)*3],"#c13535",3)
            bg.oval((cx-38,v-42,cx+38,v+44),"#9a2532","#772532",3)
            for k,col in ((33,"#e04132"),(25,"#fa6637"),(13,"#ff8a40")):
                bg.oval((cx-k,v-41,cx+k,v+42),col,"#ffc45a",1)
            for y in (v-42,v+35):
                bg.box((cx-21,y,cx+21,y+9),"#612e28",3,"#ffcf6c")
            bg.blossom(cx,v,16,"#ffe69d")
    bg.box((0,462,1280,488),"#692d25")
    bg.gradient("#ec9a55","#9c402d",488)
    for x in range(-400,1720,117):
        bg.line([x,488,x+(x-640)*.74,720],"#8a4128",3)
    for y in (513,563,645):
        bg.line([0,y,1280,y],"#8b3927",4)
        bg.line([0,y+3,1280,y+3],"#ffd589",2)
    # Piped silk cushion with a double border and plum embroidery.
    bg.oval((413,535,867,608),"#702c2475")
    for dy,col in [(24,"#93313a"),(16,"#f2af53"),(12,"#ae2833"),(0,"#d64039")]:
        bg.box((435,498+dy,845,569+dy),col,34,"#782435",3)
    for inset in (7,13):
        bg.box((435+inset,498+inset,845-inset,569-inset),None,32-inset,"#ffcf68",2)
    for i in range(13):
        x=471+i*28
        bg.blossom(x,534,10,"#ffb250" if i%2 else "#ffda8d")
        bg.poly([x,574,x+7,580,x,586,x-7,580],"#ffc759")

def remix_cover(lead, helper, cheer, second=False):
    """Keep the face and raised hands in the tall Hub tile's central crop."""
    from math import cos, sin, tau
    size = (800, 520)
    bg = StudioArt("#361874", size)
    top, bottom, rim, sun = (("#392092", "#f34277", "#e44972", "#ffaf45") if second else
                             ("#26337b", "#3432b7", "#247caa", "#1ecebb"))
    bg.gradient(top, bottom, 0, size[1])
    cx, cy = 400, 242
    for radius, color in ((580, "#fff7e325"), (229, "#fff8d453")):
        if radius == 229:
            for r, fill in ((264, "#311a62"), (259, "#ffdf96"), (254, rim), (233, "#fffbe9"), (229, sun)):
                bg.oval((cx-r, cy-r, cx+r, cy+r), fill)
        for i in range(24):
            a, b = tau*i/24, tau*(i+.5)/24
            bg.poly((cx, cy, cx+radius*cos(a), cy+radius*sin(a),
                     cx+radius*cos(b), cy+radius*sin(b)), color)
    for i in range(48):
        a = tau*i/48
        x, y = cx+244*cos(a), cy+244*sin(a)
        bg.oval((x-6, y-6, x+6, y+6), "#fffbd6")
    for side in (-1, 1):
        for u, v, r in ((320, 92, 24), (286, 148, 13), (152, 56, 18), (328, 436, 32)):
            bg.star(cx+side*u, v, r)
    bg.actor(lead, cx+18 if second else cx, 26, 510 if second else 940)
    bg.actor(helper, 115, 181 if second else 160, 175 if second else 245, 14)
    bg.actor(ImageOps.mirror(cheer), 684, 173, 229, -14)
    return bg.finish(size)


def karaoke_card(room, lead, cheer):
    # The singer's own pose already includes the ball, microphone and goggles.
    panel = StudioArt("#311254", (260, 520))
    panel.image.paste(ImageOps.fit(room, panel.image.size, Image.Resampling.LANCZOS))
    panel.box((0, 0, 260, 520), "#580e8377")
    for i, color in enumerate(("#ff69cb", "#77faff")):
        d = 9+9*i
        panel.box((d, d, 260-d, 520-d), None, 33, color, 4)
    for x, y in ((42, 62), (212, 91), (38, 248)):
        panel.star(x, y, 16)
    panel.actor(lead, 130, 65, 348)
    for side in (-1, 1):
        panel.actor(cheer, 130+side*84, 354, 123, -side*13)
    art = panel.finish((260, 520))
    card = Image.new("RGB", (800, 520), "#180c38")
    for x in (0, 270, 540):
        card.paste(art, (x, 0))
    return card


def wave2_assets(sources):
    """Retain the source alpha, excluding faint matte haze outside the ink."""
    root = SRC/"wave2"

    def source(name):
        path = root/(name+".png")
        sources[path.relative_to(SRC).as_posix()] = sha256(path.read_bytes()).hexdigest()
        im = Image.open(path)
        if im.mode == "RGBA":
            im.putalpha(im.getchannel("A").point(lambda a: max(0, min(255, (a-110)*2))))
        return im

    def sheet(name, labels, split, cols=2):
        im = source(name)
        frames = {}
        for i,label in enumerate(labels.split()):
            x,y = i%cols, i//cols
            frame = im.crop((im.width*x//cols, split if y else 0,
                             im.width*(x+1)//cols, im.height if y else split))
            frames[label] = [(frame.crop(frame.getbbox()), 120)]
        return frames

    debut = sheet("debut","wait flinch cover_face greet",715)
    presenter = sheet("presenter","idle west_present east_pointer train_call miss_flustered",600,3)
    bows = sheet("sebae1","stand hands_together kneel_down kneel_ready",737)
    bows.update(sheet("sebae2","deep_bow rise_kneel tired miss",499))
    zodiac = zodiac_art.groups()
    for name,frames in (("ch01-debut",debut),("ch03-presenter",presenter),
                        ("ch08-sebae",bows),("zodiac-kimong",zodiac)):
        pack(name,frames)
    chapel = source("chapel")
    ImageOps.fit(chapel,(1280,720),Image.Resampling.LANCZOS).save(OUT/"bg-ch01-chapel.webp",quality=95)
    coffin = source("coffin")
    prop = ImageOps.contain(coffin.crop(coffin.getbbox()), (880*4,360*4), Image.Resampling.LANCZOS)
    prop = clean_edges(ImageOps.expand(prop.resize(tuple(round(n/4) for n in prop.size),
                                                Image.Resampling.LANCZOS),PAD))
    audit("ch01-coffin",prop)
    prop.save(OUT/"ch01-coffin.webp",lossless=True,exact=True,method=6)
    cover = StudioArt("#152b49",(800,520))
    cover.image.paste(ImageOps.fit(chapel,cover.image.size,Image.Resampling.LANCZOS))
    cover.actor(coffin,382,208,288)
    cover.actor(debut["flinch"][0][0],541,15,917)
    for x,y in [(73,83),(325,187),(134,143),(724,88)]:
        cover.star(x,y,20)
    card = cover.finish((800,520))
    audit("ch-01",card.convert("RGBA"))
    card.save(OUT/"ch-01.webp",lossless=True,method=6)
    return presenter, bows, zodiac, debut


def wave3_assets(sources):
    """Split on the clear strips of the supplied sheets, before the 4× contour pass."""
    def sheet(name, cols, row, labels):
        path = SRC/"wave3"/(name+".png")
        sources[path.relative_to(SRC).as_posix()] = sha256(path.read_bytes()).hexdigest()
        with Image.open(path) as im:
            im = im.convert("RGBA")
        im.putalpha(im.getchannel("A").point(lambda a: max(0, min(255, (a-110)*2))))
        xs = [0, *cols, im.width]
        boxes = [(x,y,right,bottom) for y,bottom in ((0,row),(row,im.height))
                 for x,right in zip(xs,xs[1:])]
        cells = {}
        for key,box in zip(labels.split(),boxes,strict=True):
            if key == "-":
                continue
            frame = im.crop(box)
            bounds = frame.getbbox()
            if not bounds or min(bounds[0], bounds[1], frame.width-bounds[2], frame.height-bounds[3]) < 1:
                raise ValueError(f"Check the {name}/{key} source cut at {box}")
            cells[key] = [(frame.crop(bounds),120)]
        return cells

    motion = sheet("mocap",[445,835],592,"walk_l walk_r stumble done ready -")
    with Image.open(SRC/"m8/ch06_npose_sheet.jpg") as poses:
        keyed = border_key(poses)
        for label, frame in zip(("npose", "npose_flustered"), cells(keyed, 2, 1), strict=True):
            motion[label] = [(frame, 120)]
    with Image.open(SRC/"m8/ch02_lower_jacket.jpg") as lower:
        pack("ch02-shrine", {"lower": [(border_key(lower), 120)]})
    interview = sheet("interview",[510],718,"polite_greet sunbeam_shield suspicious counter_point")
    signoff = sheet("signoff",[509,985],502,"desk_listen stamp_reject flustered_kiss closeup_wave fever_mic group_wave")
    pack("ch06-mocap", motion)
    pack("ch04-review", sheet("review",[630],613,"read squint nod smile"))
    pack("ch05-interview", interview)
    quiz = sheet("quiz",[520,1013],511,"focus present_ox buzzer_press launcher_click face_cover pc_focus")
    quiz["focus"] += quiz.pop("pc_focus")  # Frame 1 has the mouse and keyboard at rest.
    pack("ch10-quiz", quiz)
    karaoke = sheet("karaoke",[440,995],545,
                    "sit_neutral bounce_squash bounce_up high_note_vibrato wobble_miss -")
    pack("ch11-karaoke", karaoke)
    pack("fever-live", {"fever_mic":signoff.pop("fever_mic")})
    pack("ch12-signoff", signoff)
    return interview, quiz, karaoke


def pack_part2(groups, portraits, styles, mine):
    sources={}
    def custom(name):
        art=None
        for ext in ("png","jpg","jpeg","webp"):
            path=SRC/"backgrounds"/f"{name}.{ext}"
            if path.is_file():
                sources[path.relative_to(SRC).as_posix()]=sha256(path.read_bytes()).hexdigest()
                if art is None:
                    with Image.open(path) as im:
                        art=ImageOps.exif_transpose(im).convert("RGB")
        return art

    def export(name,bg,size=(1280,720),artist=None):
        art=custom(name) if artist is None else artist
        image=ImageOps.fit(art,size,Image.Resampling.LANCZOS) if art else bg.finish(size)
        image.save(OUT/(name+".webp"),quality=96,method=6)
        return image

    # The mask is composited on each actual HD pose before it reaches Canvas.
    mask=styles["expr/sun_mask"][0][0]
    for key,index,name in [("hd-idle",0,"kimong-mask"),("hd-success",1,"kimong-mask-clap")]:
        source=groups[key][index][0]
        cel=source.crop(source.getbbox())
        cel=cel.resize(tuple(n*4 for n in cel.size),Image.Resampling.LANCZOS)
        w=round(cel.width*.68)
        cel.alpha_composite(mask.resize((w,w),Image.Resampling.LANCZOS),
                            (round(cel.width*.61-w/2),round(cel.height*.32-w/2)))
        cel=clean_edges(ImageOps.contain(cel,(512,512),Image.Resampling.LANCZOS))
        audit(name,cel)
        cel.save(OUT/(name+".png"),optimize=True)
        if key=="hd-idle":
            masked=cel

    rooms={}
    for name,painter in [("ch05",interview_room),("sebae",hanok)]:
        bg=StudioArt("#231846")
        painter(bg)
        rooms[name]=export("bg-"+name,bg)
    artist=custom("bg-ch03")
    for phase,suffix in enumerate(["","-sunset","-night"]):
        bg=StudioArt("#1b235e")
        forecast_room(bg,phase)
        plate=artist
        if phase:
            plate=custom("bg-ch03"+suffix)
            if not plate and artist:
                tint=Image.new("RGB",artist.size,["#f07647","#191445"][phase-1])
                plate=Image.blend(artist,tint,[.28,.62][phase-1])
        image=export("bg-ch03"+suffix,bg,artist=plate)
        if phase==1:
            rooms["ch03"]=image

    presenter, bows, zodiac, debut = wave2_assets(sources)
    interview, quiz, karaoke = wave3_assets(sources)
    cheer = groups["hd-success"][1][0]

    for name,card in [("ch05","05"),("ch03","03"),("sebae","sebae")]:
        bg=StudioArt("#482457",(800,520))
        room=rooms[name]
        if name=="ch03":
            room=room.crop((770,90,1266,470))
        bg.image.paste(ImageOps.fit(room,bg.image.size,Image.Resampling.LANCZOS))
        if name=="ch05":
            bg.actor(interview["sunbeam_shield"][0][0],529,14,1048)
            bg.actor(masked,178,127,306,12)
            bg.star(705,108,37)
            bg.star(82,286,26)
        if name=="ch03":
            bg.actor(presenter["west_present"][0][0],420,13,966)
            bg.actor(zodiac["dragon_west_cheer"][0][0],133,177,245,8)
            points=[(592,137),(653,78),(730,98),(701,158),(632,180),(592,137)]
            bg.line([v for p in points for v in p],"#fffade",4)
            for i,(x,y) in enumerate(points):
                bg.star(x,y,16 if i%2 else 23)
        if name=="sebae":
            bg.actor(bows["hands_together"][0][0],404,11,929)
            for side in (-1,1):
                bg.actor(groups["hd-success"][1][0],395+side*262,167,246,-side*16)
                bg.blossom(392+side*278,107,34,"#ed344a")
                bg.star(390+side*219,67,24)
        cover=export("ch-"+card,bg,(800,520))
        audit("ch-"+card,cover.convert("RGBA"))

    remix1 = remix_cover(debut["greet"][0][0], cheer, cheer)
    remix1.save(OUT/"ch-remix1.webp", lossless=True, method=6)
    art = custom("ch-remix2")
    remix2 = ImageOps.fit(art, (800, 520), Image.Resampling.LANCZOS) if art else remix_cover(
        portraits["commander/victory"][0][0], mine, cheer, second=True)
    remix2.save(OUT/"ch-remix2.webp", lossless=True, method=6)
    hamma=pack_hamma(sources)
    suits={pose:[(part3_art.suited_kimong(pose),120)] for pose in ("ask","kiss","cheer","shock")}
    pack("kimong-suit",suits)
    leads={"bongpang":hamma["pack"][0][0], "ch10":quiz["present_ox"][0][0],
           "ch11":karaoke["bounce_up"][0][0],
           "ch12":suits["kiss"][0][0]}
    for name,painter in part3_art.STUDIOS.items():
        bg=StudioArt("#141832")
        painter(bg)
        room=export("bg-"+name,bg)
        stem="ch-"+name.removeprefix("ch")
        art=custom(stem)
        if art:
            card=ImageOps.fit(art,part3_art.SIZE,Image.Resampling.LANCZOS)
        elif name == "ch11":
            card = karaoke_card(room, leads[name], cheer)
        else:
            card=part3_art.thumbnail(StudioArt,name,room,leads[name],cheer,clean_edges,audit)
        audit(stem,card.convert("RGBA"))
        card.save(OUT/(stem+".webp"),lossless=True,method=6)
    return sources


def onair(bg):
    dark, mint = "#0c0e17", "#00ffa3"
    for x in range(0, 1280, 24):
        bg.box((x, 0, x+18, 562), "#222638")
        bg.box((x+1, 0, x+3, 562), "#313549")
    for y in (84, 325, 540):
        bg.box((0, y, 1280, y+5), dark)
    bg.poly([255,0,1025,0,1208,562,72,562], "#b0caff08")
    # Pair of near-field monitors and the mint edge of the control-room glass.
    for k in (0, 1):
        x = 177 if not k else 957
        bg.box((x,162,x+146,423), dark, 16)
        bg.box((x+6,167,x+140,411), "#303548", 12, "#42475a")
        for y, r in ((221,30),(328,58)):
            for size, color in [(r,dark),(r*.86,"#3e455a"),(r*.72,"#1e2131"),(r*.37,dark),(r*.29,"#353c52")]:
                bg.oval((x+73-size,y-size,x+73+size,y+size),color)
        bg.box((x+107,393,x+126,398), mint, 2)
        x = 344 if not k else 929
        for w, color in ((18,"#00ffa310"),(10,"#00ffa323"),(2,mint)):
            bg.box((x-w,112,x+w,528), color, w)
    bg.box((0,425,1280,448), "#0c1019")
    bg.box((0,426,1280,430), "#525668")
    bg.box((0,437,1280,439), "#00bd97")
    for k in (0, 1):
        def curtain(points, color):
            bg.poly([1280-v if k and i%2==0 else v for i,v in enumerate(points)],color)
        curtain([0,0,221,0,161,341,175,564,0,564], "#090b13")
        for x in (0, 42, 92, 143):
            curtain([x,0,x+60,0,x+11,321,x+23,555,x-22,555,x-11,316], "#191925")
            curtain([x+27,0,x+47,0,x,310,x+9,518,x-9,314], "#292938")
        curtain([0,311,154,323,154,347,0,336], "#37334a")
        curtain([0,318,154,330,154,334,0,322], "#81728b")
    # Tally bezel. The illuminated face and captions are animated on canvas.
    bg.box((482,84,798,179), "#080912", 19, "#474e66", 3)
    bg.box((494,94,786,167), "#272130", 14, "#6c4350", 2)
    for x in (487,793):
        bg.oval((x-2,128,x+2,132), "#7d8398")
    bg.box((0,546,1280,720), "#232738")
    bg.box((0,548,1280,556), "#535870")
    bg.box((0,560,1280,620), "#363b50")
    bg.box((0,622,1280,634), dark)
    bg.box((0,624,1280,626), mint)
    for i in range(14):
        x=34+i*91
        bg.box((x,647,x+72,701), "#181b29", 10, "#3a4052")
        for j in range(4):
            bg.box((x+11,655+j*11,x+61,658+j*11), "#090d15", 1)
    for x in (65, 1070):
        bg.oval((x-15,572,x+173,601), "#141827")
        bg.box((x,562,x+152,586), dark, 8)
        bg.box((x+6,563,x+146,568), "#484e63", 2)
    for off in (0, 16):
        bg.line([87+off,566,31+off,347,193+off,262], dark, 10)
    for x,y in ((42,348),(207,267),(95,563)):
        bg.oval((x-19,y-19,x+19,y+19), dark, "#474e62")
        bg.oval((x-6,y-6,x+6,y+6), "#586078")
    bg.line([202,267,233,302], dark, 16)
    bg.box((200,282,261,387),dark,28,"#45495a",3)
    for y in range(300,339,9):
        bg.box((214,y,246,y+3),"#34394c",1)
    bg.box((217,355,244,359),mint,2)


def fieldnote(bg):
    """Frozen spreadsheet chrome, leaving cells and status text to FieldNote."""
    green, pale, grey, ink = "#188038", "#E6F4EA", "#DADCE0", "#303a43"
    def label(x,y,message,size,bold=False,color=ink,align="lm"):
        face = "Bold" if bold else "Medium"
        path = ROOT / f"node_modules/pretendard/dist/public/static/Pretendard-{face}.otf"
        font=ImageFont.truetype(str(path) if path.exists() else "malgun.ttf", size*bg.scale)
        bg.pen.text(bg.points((x,y)),message,font=font,fill=color,anchor=align)

    bg.box((0,0,1280,104),"white")
    bg.poly([36,19,62,19,75,32,75,73,36,73],green)
    bg.poly([62,19,62,32,75,32],"#90d2a3")
    for i in range(4):
        bg.line([44,41+i*7,67,41+i*7],"white",1)
    for x in (44,53,67):
        bg.line([x,41,x,62],"white",1)
    label(91,31,"키몽이 생태조사 (응답)",25,True)
    label(92,65,"파일    수정    보기    삽입    서식    데이터    도구    도움말",17)
    bg.box((1130,23,1240,69),green,23)
    bg.box((1153,43,1166,54),"white",2)
    bg.box((1156,37,1163,46),None,4,"white")
    label(1180,46,"공유",19,True,"white")
    bg.box((36,88,1240,94),pale,3)
    bg.box((36,104,840,668),"white")
    bg.box((36,104,840,132),"#f3f6f8")
    bg.box((36,132,840,172),pale)
    xs=[36,116,321,473,732,840]
    for x in xs:
        bg.line([x,104,x,668],grey,1)
    for y in [104,132,*range(172,669,62)]:
        bg.line([36,y,840,y],grey,1)
    for i,(letter,name) in enumerate(zip("ABCDE",["번호","나이·직업","유입","특이사항","심사"])):
        mid=(xs[i]+xs[i+1])/2
        label(mid,118,letter,14,True,"#616971","mm")
        label(mid,152,name,18,True,green,"mm")
    bg.line([36,172,840,172],"#acc7b4",2)
    bg.box((860,104,1240,668),"#f2faf5",18,"#bfdecb")
    bg.box((861,105,1239,159),pale,17)
    bg.box((861,137,1239,159),pale)
    bg.line([861,159,1239,159],"#bfdecb",1)
    label(888,132,"실시간 심사",21,True,green)
    label(1215,132,"2026.02.26",17,True,"#527863","rm")
    for x in range(877,1236,18):
        for y in range(175,550,18):
            bg.oval((x,y,x+2,y+2),"#cfe6d9")
    bg.line([0,682,1280,682],grey,1)
    label(45,701,"＋      ☰",18,True)
    bg.box((125,683,320,720),pale)
    label(147,702,"설문지 응답 시트   ▾",17,True,green)
    label(1227,702,"24개 응답    ·    자동 저장됨",15,False,"#67756e","rm")


def battlefield(bg):
    """Original, moonlit impact site. The intact bay survives in the console trim."""
    rng=np.random.default_rng(3123)
    def rand(a,b):
        return int(rng.integers(a,b))
    bg.image.paste(Image.open(OUT/"bg_ch07_turret.jpg").resize(bg.image.size))
    bg.box((0,0,1280,720),"#091324ac")
    bg.box((0,77,1280,538),"#564451")
    # Low-frequency dithered rock, with a warmer landing strip down the center.
    for i in range(4000):
        x,y=rand(-50,1300),rand(70,550)
        d=rand(6,39)
        shade=("#ffd5980a","#120f260f","#d2a37f0d")[i%3]
        bg.poly([x-d,y,x-d*.6,y-d*.4,x+d,y-d*.2,x+d*.5,y+d*.28,x-d*.5,y+d*.35],shade)
    for i in range(1100):
        x,y=rand(0,1280),rand(76,530)
        bg.box((x,y,x+rand(2,10),y+rand(1,4)),"#ffdcad26" if i%2 else "#16192c38")
    for x,y,r in [(130,206,100),(403,155,69),(755,383,57),(985,219,109),(1215,423,111),(580,468,100),(60,461,58)]:
        for k,dy,color in [(1,4,"#362c4170"),(.95,0,"#886659"),(.89,-3,"#443849"),(.72,0,"#372d3d"),(.51,7,"#50414d")]:
            bg.oval((x-r*k,y+dy-r*k*.43,x+r*k,y+dy+r*k*.43),color)
    for k in [-1,1]:
        for i in range(18):
            x=640+k*(113+13*i)
            y=87+i*23
            bg.line([x,y,x+k*9,y+14],"#dec29e35",5)
        # Burnt shell of the former command post.
        x=640+396*k
        bg.oval((x-207,96,x+207,236),"#28223588")
        bg.poly([x-155,108,x+146,108,x+178,163,x+129,211,x-115,211,x-173,161],"#232535")
        bg.poly([x-151,105,x+144,105,x+172,153,x+128,197,x-115,197,x-167,151],"#595766")
        bg.poly([x-127,118,x+119,118,x+145,153,x+117,184,x-109,184,x-149,149],"#191929")
        for i in range(28):
            u,v=x+rand(-139,139),rand(99,201)
            w,h=rand(16,43),rand(9,48)
            bg.poly([u-w,v,u-w+6,v-h,u,v-h-8,u+w*.6,v-h,u+w,v,u,v+12],"#242535")
            bg.poly([u-w+6,v-h,u,v-h-8,u+w*.6,v-h,u+w*.3,v-h+9,u-w+9,v-h+5],"#76707a")
            bg.line([u-w+7,v-h+8,u-8,v-h+14,u-1,v+6],"#454254",4)
            if i%4==0:
                bg.oval((u-32,v-35,u+35,v+13),"#ff510c22")
                bg.poly([u-15,v,u-17,v-18,u-10,v-12,u,v-43,u+8,v-15,u+15,v-22,u+13,v],"#e6653a")
                bg.poly([u-9,v,u,v-22,u+9,v],"#ffd176")
    for i in range(195):
        x,y=rand(1,1279),rand(115,532)
        r=rand(3,16)
        if 461<x<820: r*=.43
        bg.poly([x-r,y,x-r*.7,y-r*.54,x+r*.5,y-r*.61,x+r,y,x-r*.3,y+r*.45],"#332f40")
        bg.poly([x-r,y,x-r*.7,y-r*.54,x+r*.5,y-r*.61,x,y],"#917869")
    bg.box((0,0,1280,76),"#101b2a")
    bg.line([0,76,1280,76],"#87929c",2)


def install_jpeg(artist, dst):
    if artist.suffix in (".jpg", ".jpeg"):
        if not dst.exists() or dst.read_bytes()!=artist.read_bytes():
            shutil.copyfile(artist, dst)
    else:
        with Image.open(artist) as image:
            image.convert("RGB").save(dst, quality=97, subsampling=0)


def pack_legacy_backgrounds():
    with Image.open(DEFAULT / "stages.png") as stages:
        for name, bg in zip(("bg_ch02_occult", "bg_ch06_mocap"), cells(stages, 1, 2, 3), strict=True):
            custom = override(name)
            # AtlasManager.warm loads the studio JPEG for every track.
            if name == "bg_ch06_mocap":
                dst = OUT / (name + ".jpg")
                if custom:
                    install_jpeg(custom, dst)
                else:
                    ImageOps.fit(bg.convert("RGB"), (1280,720)).save(dst, quality=97, subsampling=0)
            if custom:
                with Image.open(custom) as image:
                    bg = key(image)
            bg.save(OUT / (name + ".webp"), quality=94, method=6)


def stage_backgrounds():
    for stem, painter, color in [("bg_ch01_onair",onair,"#14161d"),
                                 ("bg_ch04_fieldnote",fieldnote,"#f8fafc"),
                                 ("bg_ch07_turret",None,None),
                                 ("bg_ch07_field",battlefield,"#252737")]:
        dst = OUT / (stem+".jpg")
        artist = override(stem)
        if artist:
            install_jpeg(artist, dst)
        elif painter:
            bg = Background(color)
            painter(bg)
            bg.image.resize((1280,720),Image.Resampling.LANCZOS).save(dst, quality=97, subsampling=0)
        elif not dst.exists():
            raise ValueError(f"Missing {stem} artwork")


def pack_emotes(poses,styles):
    folder=OUT/"emotes"
    folder.mkdir(exist_ok=True)
    sources={}
    for name in emote_art.IDS:
        art=None
        for ext in ("png","gif","webp"):
            path=SRC/"emotes"/f"{name}.{ext}"
            if path.is_file():
                sources[path.relative_to(SRC).as_posix()]=sha256(path.read_bytes()).hexdigest()
                if art is None:
                    with Image.open(path) as im:
                        art=ImageOps.exif_transpose(im).convert("RGBA")
        if art is None:
            art=emote_art.render(name,poses,styles)
            art=art.crop(art.getbbox())
        if not art.getbbox():
            raise ValueError(f"{name}: empty emote")
        image=ImageOps.pad(art,(112,112),Image.Resampling.LANCZOS,color=(0,0,0,0))
        image=clean_edges(image)
        audit(name,image)
        image.save(folder/(name+".png"),optimize=True)
    return sources


def build():
    ATL.mkdir(parents=True, exist_ok=True)
    stage_backgrounds()
    groups = {}
    for path in sorted((REF / "Animated-Kimong").glob("*.gif")):
        with Image.open(path) as im:
            groups[path.stem.removeprefix("Kimong-")] = [
                (f.convert("RGBA"), f.info.get("duration", 90)) for f in ImageSequence.Iterator(im)]
    for path in sorted(REF.glob("**/HD-Originals/*.png")):
        label = path.stem.replace("hero-", "hd-").removesuffix("-source")
        groups[label] = [(f, 110) for f in cells(Image.open(path).convert("RGBA"), 2, 2)]
    sheet = override("kimong_m15_reactions")
    if not sheet:
        raise ValueError("Missing Kimong reaction sheet")
    for label, frame in zip(REACTIONS, cells(Image.open(sheet), 2, 2), strict=True):
        groups[label] = [(cyan_key(frame), 120)]
    pack("kimong", groups)
    with Image.open(REF / "Kimong/HD-Originals/hero-idle-source.png") as source:
        idle = next(cells(source.convert("RGBA"), 2, 2))
        styles = expressions(idle)
        styles["expr/sun_mask"] = [(sunshine(),120)]
        styles["expr/petitioner"] = [(petitioner(styles["expr/idle_grin"][0][0]),120)]
        pack("kimong-expr", styles)
    # Spotters use the shared Kimong poses. Only the mine slot of an older
    # four-cell override is used by this room.
    props = override_frames("kimong_scv", ["ready", "swing", "panic", "scv/hero_mine"])
    mine = props["scv/hero_mine"][0][0] if props else spider_mine()
    pack("kimong-scv", {"scv/hero_mine": [(mine, 120)]})
    for group, index in (("hd-idle", 0), ("hd-success", 1)):
        frame = groups[group][index][0]
        frame.crop(frame.getbbox()).save(OUT / (group + ".webp"), lossless=True)

    custom = override("rakoko_m1_poses")
    poses = key(Image.open(custom)) if custom else Image.open(DEFAULT / "rakoko.png").convert("RGBA")
    alternate = custom and custom.suffix != ".png"
    labels = ("idle", "onyx", "npose", "success") if alternate else ("idle", "cast", "shy", "npose")
    actors = {label: [(frame, 150)] for label, frame in zip(labels, cells(poses, 2, 2), strict=True)}
    if alternate:
        extra = DEFAULT / "supplement.png"
        if extra.exists():
            cast, shy = cells(Image.open(extra).convert("RGBA"), 2, 1)
            actors.update(cast=[(cast, 150)], shy=[(shy, 150)])
        else:
            actors.update(cast=actors["idle"], shy=actors["onyx"])
    pack("rakoko", actors)
    portraits = override_frames("rakoko_headset", ["commander/focus","commander/alert","commander/victory"])
    if not portraits:
        with Image.open(SRC/"m8/commander_sheet.jpg") as sheet:
            portraits = commander(sheet)
    pack("rakoko-turret", portraits)

    pack_legacy_backgrounds()
    for name, card in zip(("01", "02", "04", "06", "07", "final"),
                          cells(Image.open(DEFAULT / "channels.png"), 3, 2, 2), strict=True):
        card.save(OUT / ("avatar-debut.webp" if name=="01" else f"ch-{name}.webp"), quality=93)
    sources = {p.name: sha256(p.read_bytes()).hexdigest() for p in sorted(SRC.iterdir())
               if p.is_file() and p.stem in ("rakoko_headset", "kimong_scv", "rakoko_m1_poses", "kimong_m15_reactions", "bg_ch02_occult", "bg_ch06_mocap",
                                             "bg_ch01_onair", "bg_ch04_fieldnote", "bg_ch07_turret", "bg_ch07_field")
               and p.suffix.lower() in (".png", ".jpg", ".jpeg")}
    original=key(Image.open(SRC/"rakoko_m1_poses.jpg"))
    sources.update(pack_emotes(original,styles))
    from emote_art import cover, sticker
    happy=sticker(groups["hd-success"][1][0])
    sources.update(pack_part2(groups, portraits, styles, mine))
    cover(portraits["commander/focus"][0][0],happy,((70,231,194),(13,46,87)),landscape=True).save(OUT/"ch-07.webp",quality=95)
    check_covers()
    (OUT / "sources.json").write_text(json.dumps(sources, indent=2), encoding="utf8")
    print("Saved backgrounds and channel covers in", OUT)


if __name__ == "__main__":
    build()
