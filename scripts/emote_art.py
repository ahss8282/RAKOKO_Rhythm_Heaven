"""Four-times supersampled expressions from the original keyed M1 and plush cels."""
from math import cos, sin, pi
import numpy as np
from PIL import Image, ImageOps, ImageFilter
from commander_art import Cel, curve, INK, PLUSH, S

IDS = ("haikoko","raba","peek","zero","giteuk","onyx","mask","ingjja","mpose","petition")
GOLD, RED = "#ffcb38", "#f63858"


def sticker(image, width=2):
    alpha=image.getchannel("A")
    margin=(width+1)*S
    alpha=ImageOps.expand(alpha,margin)
    edge=alpha.filter(ImageFilter.MaxFilter(width*2*S+1)).filter(ImageFilter.GaussianBlur(width*S*.30))
    result=Image.new("RGBA",alpha.size,"#fffbef")
    result.putalpha(edge)
    result.alpha_composite(image,(margin,margin))
    return result


def place(canvas, art, x, y, w, h, angle=0):
    art=art.crop(art.getbbox())
    scaled=ImageOps.contain(art,(w*S,h*S),Image.Resampling.LANCZOS)
    if angle:
        scaled=scaled.rotate(angle,Image.Resampling.BICUBIC,expand=True)
    canvas.alpha_composite(scaled,(round(x*S-scaled.width/2),round(y*S-scaled.height/2)))


def star(p,x,y,r):
    p.poly([(x+cos(i*pi/4)*k,y+sin(i*pi/4)*k) for i,k in enumerate([r,r*.35]*4)],GOLD,PLUSH,1.6)


def face(id, poses):
    # Keep eyes, gloved peace signs and ribbon on the happy cel. The other
    # faces stop before the card. Draw expressions before reducing the art.
    x,y,w,h={"onyx":(710,15,164,137),"ingjja":(191,15,146,127)}.get(id,(655,526,225,150))
    img=poses.crop((x,y,x+w,y+h)).resize((w*S,h*S),Image.Resampling.LANCZOS)
    p=Cel(img)
    if id=="raba":
        for u,v in [(91,87),(129,82)]:
            p.oval(u,v,12,12,"#ffe2d5")
            p.line(curve((u-10,v+1),(u,v-10),(u+10,v)),PLUSH,4)
            p.oval(u,v+11,8,3,"#ff948e")
    if id=="ingjja":
        p.line([(50,61),(59,83)],PLUSH,3)
        p.line([(84,61),(71,83)],PLUSH,3)
        p.oval(62,102,11,6,"#ffe4d5")
        p.oval(62,103,6,6,"#bd453e",PLUSH,2)
    return img


def render(id, poses, styles):
    dst=Image.new("RGBA",(112*S,112*S))
    p=Cel(dst)
    if id in ("haikoko","raba","onyx","ingjja"):
        happy=id in ("haikoko","raba")
        place(dst,face(id,poses),53,61 if happy else 54,107 if happy else 100,96,5 if happy else 0)
        if id=="haikoko":
            star(p,21,27,14)
            star(p,91,16,9)
        elif id=="raba":
            heart=curve((22,42),(-11,17),(8,11))+curve((8,11),(15,7),(20,17))
            heart+=curve((20,17),(34,-2),(40,17))+curve((40,17),(43,26),(22,42))
            p.poly(heart,RED,PLUSH,2.7)
            p.oval(11,17,3,3,"white")
        elif id=="onyx":
            p.poly([(63,74),(72,61),(95,61),(106,75),(85,105)],"#702eea",INK,3)
            p.poly([(65,75),(78,75),(85,101)],"#cf88ff")
            p.poly([(74,63),(92,63),(80,73),(66,73)],"#ffd1ff")
            p.poly([(80,75),(95,75),(85,101)],"#a95dff")
            star(p,94,59,13)
            star(p,14,37,10)
        else:
            p.oval(86,66,12,12,"#ff943f",PLUSH,2.5)
            p.box((79,72,93,90),4,"#b23e23",PLUSH,2.5)
            p.box((65,84,107,98),5,"#ff9c39",PLUSH,3)
            p.line([(65,103),(107,103)],RED,5)
        return sticker(dst)
    kind={"peek":"blank","giteuk":"sparkle","zero":"blank","mpose":"blank","petition":"grin"}.get(id,"blank")
    art=styles["expr/idle_"+kind][0][0]
    # HD source is a 512 square, with the face offset to the right of center.
    art=art.crop((117*S,0,512*S,303*S))
    place(dst,art,56,59 if id=="peek" else 45 if id in ("mpose","zero","petition") else 54,109,94)
    if id=="peek":
        p.box((0,89,112,112),0,(0,0,0,0))
        p.line([(9,90),(103,90)],PLUSH,5)
        for x in (30,85):
            p.oval(x,90,10,9,"#ff8275",PLUSH,3)
    elif id in ("zero","mpose","petition"):
        if id=="petition":
            for k in (-1,1):
                p.poly([(56,74),(56+k*15,66),(56+k*16,79)],"#344779",INK,2)
            p.oval(56,74,5,5,GOLD,INK,2)
            p.box((22,77,89,110),3,"#fff4ce",PLUSH,3)
            for y in (85,92,99):
                p.line([(32,y),(55,y)],"#c09167",2)
            p.oval(71,94,11,11,"#fffdf2",RED,3)
            p.line([(67,93),(70,98),(76,88)],RED,3)
        else:
            p.box((25,59,87,109),7,"#fff5cc",INK,3)
            if id=="zero":
                p.oval(56,84,16,20,"#fff9ed",RED,7)
                for i in range(2):
                    p.line([(9+i*10,12-i*8),(14+i*10,20-i*6)],RED,5)
            else:
                p.box((36,67,76,102),3,"white",INK,7)
        for x in (23,89):
            p.oval(x,91,10,11,"#ff8d7b",PLUSH,3)
    elif id=="mask":
        p.oval(61,59,41,37,"#fffcf0",INK,3)
        for x in (45,77):
            p.line(curve((x-8,56),(x,39),(x+8,56)),INK,4)
            p.oval(x,64,7,4,"#ffa389")
        p.line(curve((46,71),(61,85),(76,71)),INK,4)
    else:
        star(p,15,18,10)
        star(p,90,14,12)
        for x in (17,94):
            p.oval(x,84,13,16,"#ff9285",PLUSH,3)
    return sticker(dst)


def cover(portrait, plush, colors, squad=False, landscape=False):
    # A portrait composition for the tall tiles. Leave the lower quarter for type.
    w,h=(800,520) if landscape else (640,880)
    yy,xx=np.mgrid[:h,:w]
    radius=np.hypot(xx-320,yy-354)/490
    t=np.clip(radius+.12*np.sin(np.arctan2(yy-354,xx-320)*23),0,1)[:,:,None]
    a,b=colors
    canvas=Image.fromarray(np.uint8((1-t)*np.array(a)+t*np.array(b))).convert("RGBA")
    p=Cel(canvas)
    for x,y,r in [(12,37,6),(145,111,8),(26,102,3),(136,38,4),(38,147,8),(109,19,2)]:
        star(p,x,y,r)
    if landscape:
        place(canvas,sticker(portrait),126,77,162,151)
        place(canvas,plush,39,65,58,62,14)
    elif squad:
        place(canvas,sticker(portrait),81,106,155,166)
    else:
        place(canvas,sticker(portrait),79,111,152,195)
        for side in (-1,1):
            place(canvas,plush,80+side*58,128 if side==1 else 120,53,66,-17*side)
    return canvas.convert("RGB")
