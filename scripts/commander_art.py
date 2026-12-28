"""Key the supplied M8 artwork and draw the remaining props at 4×."""
from math import cos, sin, pi
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

S = 4
INK = "#141624"
PLUSH = "#28161b"


def curve(a, b, c):
    return [tuple((1-t)**2*x+2*t*(1-t)*y+t*t*z for x,y,z in zip(a,b,c))
            for t in np.linspace(0,1,48)]


class Cel:
    def __init__(self, image):
        self.image = image
        self.draw = ImageDraw.Draw(image)

    @staticmethod
    def pt(p):
        return tuple(round(v*S) for v in p)

    def oval(self, x, y, w, h, fill, edge=None, width=2):
        self.draw.ellipse(self.pt((x-w,y-h,x+w,y+h)),fill,edge,round(width*S))

    def line(self, path, color, width):
        self.draw.line([self.pt(p) for p in path],color,round(width*S),joint="curve")
        for x,y in path[0],path[-1]:
            self.oval(x,y,width/2,width/2,color)

    def poly(self, path, fill, edge=None, width=2):
        self.draw.polygon([self.pt(p) for p in path],fill)
        if edge:
            self.line([*path,path[0]],edge,width)

    def box(self, box, radius, fill, edge=None, width=2):
        self.draw.rounded_rectangle(self.pt(box),round(radius*S),fill,edge,round(width*S))


def border_key(source):
    """Key the connected #00ff00 backing, leaving mint lights inside the ink intact."""
    rgba = np.array(source.convert("RGBA"))
    r, g, b, _ = rgba.astype(np.int16).transpose(2, 0, 1)
    green = g - np.maximum(r, b)
    # Join all four edges outside the photograph. Only green connected to
    # this border can pull a soft matte from the JPEG's mixed edge pixels.
    candidates = Image.fromarray(np.uint8(green > 38))
    flood = ImageOps.expand(candidates, 1, 1)
    ImageDraw.floodfill(flood, (0, 0), 2)
    outside = np.asarray(flood)[1:-1, 1:-1] == 2
    # Open spaces between ponytail strands, gloves and sleeves contain the
    # same solid backing. A mint LED has a large blue component, unlike these.
    holes = (green > 90) & (b - r < 25)
    backing = Image.fromarray(np.uint8(outside | holes))
    edge = np.asarray(backing.filter(ImageFilter.MaxFilter(5))) != 0
    # At the outside earcup the JPEG's green channel bleeds into the
    # black outline. Keep that ink opaque and keep the LED colour behind it.
    mint = (b - r > 22) & (g > b) & (g - b < 65)
    edge &= ~mint
    alpha = np.clip((180 - green) / 100, 0, 1)
    rgba[:, :, 3][edge] = np.rint(alpha[edge] * rgba[:, :, 3][edge])
    # Even a one-pixel opening can pick up green without a solid core.
    spill = (edge & (green > 4)) | ((green > 10) & (b - r <= 22))
    rgba[:, :, 1][spill] = np.minimum(g, (r + b) // 2 + 2)[spill]
    # At a few earcup tips the ink is thinner than the two-pixel contour
    # audit. Extend only the dark outline there, leaving the mint unchanged.
    rim = np.asarray(Image.fromarray(np.uint8(mint)).filter(ImageFilter.MaxFilter(5))) != 0
    rgba[rim & (rgba[:, :, 3] < 255)] = (25, 25, 37, 255)
    rgba[rgba[:, :, 3] == 0] = 0
    return Image.fromarray(rgba)


def commander(sheet):
    """Follow the gaps in the approved sheet, including the overlapping column extents."""
    image = border_key(sheet)
    if image.size != (1344, 756):
        raise ValueError("Unexpected commander sheet size. Check the hand and hair cuts.")
    # The alert ponytail extends under the victory hand. A straight cut at
    # one or two thirds would give both right-hand portraits extra hair.
    alpha = np.array(image.getchannel("A"))
    x = np.arange(image.width)
    split = np.where(np.arange(image.height)[:, None] < 390, 900, 926)
    columns = (x < 478, (x >= 478) & (x < split), x >= split)
    frames = {}
    for name, keep in zip(("focus", "alert", "victory"), columns, strict=True):
        cel = image.copy()
        cel.putalpha(Image.fromarray(np.where(keep, alpha, 0)))
        frames["commander/" + name] = [(cel.crop(cel.getbbox()), 150)]
    return frames


def spider_mine():
    p=Cel(Image.new("RGBA",(450*S,390*S)))
    gold,steel,light="#ffc447","#455167","#8696ab"
    # Articulated tripod with a foreground leg, layered hull and glass lens.
    for k in (-1,1):
        def panel(vertices, color, edge=INK, w=7):
            p.poly([(225+k*x,y) for x,y in vertices],color,edge,w)
        panel([(66,216),(130,136),(171,143),(202,284),(178,277),(147,192),(90,252)],steel)
        panel([(138,150),(164,149),(180,226),(149,173)],light,None)
        panel([(153,208),(181,199),(187,223),(161,229)],gold,INK,4)
        panel([(174,267),(202,269),(214,305),(168,294)],"#293141")
        p.oval(225+k*148,159,34,34,gold,INK,7)
        p.oval(225+k*148,159,18,18,steel,INK,5)
        p.oval(220+k*148,154,6,6,light)
    p.oval(225,201,111,81,"#232a38",INK,8)
    p.box((201,27,249,112),12,steel,INK,7)
    p.oval(225,36,26,26,"#f74627",INK,6)
    p.oval(218,29,10,8,"#fff495")
    p.poly([(107,176),(121,114),(170,70),(277,70),(329,112),(343,178)],steel,INK,9)
    p.poly([(132,116),(171,75),(268,75),(260,88),(181,91)],light)
    p.poly([(183,98),(228,97),(214,120),(160,123)],"#65788c")
    p.poly([(282,84),(323,116),(333,161),(305,161)],"#242f43")
    p.box((97,152,353,211),23,gold,INK,8)
    p.line([(118,168),(158,168)],"#fff0ad",6)
    p.line([(303,198),(336,198)],"#d47c21",6)
    for x in (125,325):
        p.oval(x,184,8,8,steel,INK,3)
    for r,y,color in [(77,179,INK),(68,179,light),(61,181,steel),(53,181,INK),(43,181,"#c03524"),
                      (37,177,"#ff5027"),(26,173,"#ffad2c"),(15,174,"#fff599")]:
        p.oval(225,y,r,r,color)
    p.oval(206,158,12,10,"white")
    p.poly([(185,262),(225,238),(265,262),(247,308),(225,367),(203,309)],steel,INK,8)
    p.poly([(194,264),(225,248),(253,263),(244,278),(206,278)],gold,INK,5)
    p.poly([(207,285),(221,288),(222,327)],light)
    return p.image


def petitioner(cel):
    """Ribbon sewn on the HD collar, occupying an unused expression slot."""
    p=Cel(cel.copy())
    for k in (-1,1):
        def points(shape):
            return [(281+k*x,302+y) for x,y in shape]
        p.poly(points([(0,5),(14,39),(23,32),(31,35),(18,0)]),"#961e3c",PLUSH,3)
        p.poly(points([(0,0),(42,-21),(50,-17),(47,19),(40,21)]),"#e63a51",PLUSH,4)
        p.line(points([(11,0),(30,-4)]),"#9b2232",4)
        p.line(points([(31,-11),(41,-15)]),"#ffad91",3)
    p.box((268,290,294,316),8,"#ffbb51",PLUSH,4)
    p.oval(277,298,5,3,"#fff8b2")
    return p.image


def sunshine():
    p=Cel(Image.new("RGBA",(180*S,180*S)))
    gold,ink="#ffc754","#a96623"
    for i in range(12):
        a=i*pi/6
        p.poly([(90+r*cos(t),90+r*sin(t)) for r,t in [(61,a-.22),(87,a),(61,a+.22)]],gold,ink,2)
    p.oval(90,90,67,67,"#fff6da",ink,4)
    p.oval(90,86,59,59,"#fffefa",gold,2)
    for k in (-1,1):
        x=90+24*k
        p.line(curve((x-11,88),(x,66),(x+11,88)),PLUSH,6)
        p.oval(90+40*k,103,11,6,"#ff9e82")
    p.line(curve((67,104),(90,134),(113,104)),PLUSH,6)
    return p.image
