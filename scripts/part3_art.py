"""4× stage scenery. All dimensions are in stage pixels, including the light rigs."""
from math import cos, sin, pi, sqrt
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps
from commander_art import Cel, S, curve


def packing_bench(g):
    """Bench 12. The open order, stock and right-hand monitor are interactive."""
    steel, ink, light = "#536478", "#222d40", "#c9d5dd"
    g.gradient("#8aabbe", "#dce3df", 0, 325)
    # Daylight through the high windows, steel rafters and stacked inventory.
    for x in range(-30,1300,138):
        g.box((x,0,x+134,106),"#a4dced",0,steel,4)
        g.poly((x+44,0,x+96,0,x+35,102,x-17,102),"#fffbee88")
        g.line((x,54,x+134,54),"#6e91a1",5)
        g.line((x+67,0,x+67,106),"#6e91a1",4)
    g.box((0,78,1280,96),steel,0,ink,3)
    g.line((0,83,1280,83),light,3)
    for x in range(-16,1280,219):
        g.box((x,96,x+18,340),steel,0,ink,3)
        g.line((x+2,98,x+2,340),"#a8b7c0",4)
        for y in (179,263):
            for j in range(3):
                u=x+22+j*65
                v=y-49-((x+j*5+y)%26)
                g.box((u,v,u+62,y),"#d9a76b" if j%2 else "#b78053",2,"#745649",2)
                g.box((u+18,v+1,u+36,v+20),"#ffdb9c")
                g.box((u+32,y-23,u+55,y-10),"#f6e9ce")
            g.box((x+17,y,x+219,y+12),"#ec9857",0,ink,2)
        g.poly((x,93,x+140,93,x+212,268,x+28,268),"#fff7bc27")
    for x in (138,475,862):
        g.box((x,108,x+18,322),ink,3)
        g.box((x+5,108,x+12,322),light)
    # Pigeonholes and a small roll printer with a loose slip.
    g.box((104,104,977,203),ink,5,steel,4)
    for x in range(114,955,122):
        g.box((x,113,x+110,192),"#485264",2)
        g.poly((x,192,x+13,169,x+103,169,x+111,192),"#7f8d98")
        g.poly((x,113,x+13,113,x+13,169,x,192),"#626e80")
        g.line((x-3,112,x-3,192),light,3)
    g.box((851,130,937,177),light,8,ink,3)
    g.box((859,141,930,161),ink,4)
    g.poly((865,151,923,151,918,194,908,191,901,195,866,190),"#fff9e3")
    for i in range(4):
        g.line((873,159+i*6,912-6*(i%2),159+i*6),"#8d9292",2)
    g.oval((925,133,930,138),"#31fead")
    g.box((82,195,995,218),steel,3,ink,3)
    g.line((86,198,992,198),light,3)
    for x in range(95,994,62):
        g.box((x,211,x+56,250),"#ad670e",3,"#79501c",3)
        g.poly((x,211,x+6,207,x+12,230,x+44,230,x+51,207,x+56,211,x+56,252,x,252),"#ffc739")
        g.box((x+4,231,x+52,236),"#ffe88a")
        g.box((x+17,238,x+40,247),"#fff4ca",1)
    g.box((62,251,1010,265),steel,2,ink,3)
    g.line((65,254,1007,254),light,3)
    # Matte laminate, rounded fascia, the blue paper bin and loose rolls.
    g.gradient("#697883","#3e4a5f",274)
    g.poly((39,269,1139,269,1275,579,-68,579),"#e4e1d7")
    g.poly((52,282,1123,282,1247,568,-55,568),"#fbf6e7")
    g.poly((36,270,1073,270,1108,302,20,302),"#33476124")
    for x in (75,396,670,866):
        g.poly((x,292,x+51,292,x-49,566,x-100,566),"#ffffff66")
    g.box((-12,567,1251,590),"#c1c8cd",5,ink,3)
    g.line((0,568,1248,568),"white",4)
    for x in range(0,1300,64):
        g.poly((x,590,x+32,590,x+5,620,x-27,620),"#f6b51f")
    g.box((904,399,1287,620),"#2165a4",12,ink,4)
    g.poly((904,400,956,330,1280,330,1280,400),"#55afdc")
    g.line((906,400,1280,400),"#8ee6ff",5)
    g.box((930,427,1215,449),"#163c65",11,"#86cfe7",3)
    g.line((937,444,1206,444),"#e4c7a1",4)
    for x,y in ((-4,551),(35,572),(78,581),(-7,590)):
        g.box((x-22,y,x+22,y+110),"#cac6b4",0,"#91856f",2)
        g.oval((x-22,y-13,x+22,y+13),"#fff7d8","#b3a68c",2)
        g.oval((x-9,y-6,x+9,y+6),"#796451")
        g.line((x-12,y+13,x-12,y+80),"#fff7e1",6)


def quiz(g):
    g.gradient("#091a60","#205ee2")
    for i in range(32):
        t=pi*i/16
        g.poly((758,249,758+1210*cos(t),249+1210*sin(t),758+1210*cos(t+.087),249+1210*sin(t+.087)),"#527af344")
    for y in (104,410,473,540):
        g.box((0,y,1280,y+44),"#0b245c",0,"#4b91eb",4)
        g.line((0,y,1280,y),"#ffc457",4)
        for x in range(0,1320,29):
            g.oval((x,y+13,x+14,y+27),"#fef6bb" if (x+y)%3 else "#75cbff")
    for x in (25,350,867,1225):
        g.poly((x,117,x+52,117,x+261,568,x-225,568),"#cbf9ff26")
    for i in range(48):
        g.star((i*137)%1280,132+(i*83)%293,5+i%12,"#fff9a6" if i%3 else "#affaff")
    for y,color in [(549,"#6788ff"),(570,"#2135a0"),(594,"#152270")]:
        g.oval((-265,y,1545,y+216),color,"#ffcd60",6)
    # Finished brass bell suspended above the contestants.
    x,y=784,247
    g.line((x,0,x,175),"#ffbc33",5)
    g.oval((x-17,y-86,x+17,y-51),"#13377c","#ffb623",9)
    g.oval((x-17,y+37,x+17,y+72),"#eb8435","#753c30",4)
    for r,fill in ((60,"#824024"),(56,"#ffae1c"),(48,"#ffdb46")):
        g.oval((x-r,y-r-8,x+r,y+r-8),fill)
        g.poly((x-r,y-6,x+r,y-6,x+r*.99,y+17,x+r+15,y+41,x-r-15,y+41,x-r*.99,y+17),fill)
    g.oval((x-38,y-41,x-20,y-10),"#fffbd3")
    g.box((x-79,y+31,x+79,y+54),"#ffaf16",11,"#87432a",4)
    g.line((x-70,y+37,x+70,y+37),"#fff5a6",6)
    g.star(x+49,y-42,27,"#fffde0")


def karaoke(g):
    g.gradient("#150e43","#841788")
    violet,pink,ice="#502992","#ff63ce","#7ffbff"
    for x in range(0,1300,80):
        g.line((x,0,x,440),"#af44c64a",2)
    for i in range(5):
        x,y=32+i*58,86+i*26
        g.line((x,535,x,y+86,x+91,y,1189-x,y,1280-x,y+86,1280-x,535),violet,17)
        g.line((x,535,x,y+86,x+91,y,1189-x,y,1280-x,y+86,1280-x,535),pink if i%2 else ice,5)
    for x in range(0,1296,24):
        for j in range(2+(x*19//54)%9):
            y=471-j*19
            g.box((x,y,x+18,y+11),[ice,pink,"#bb80ff"][j//4],3)
    for x in (86,1032):
        g.box((x,200,x+161,508),"#261644",21,"#514399",6)
        for y,r in ((276,52),(416,73)):
            for q,fill in ((r,"#080c32"),(r-6,pink),(r-11,"#351864"),(r*.65,"#160b37"),(r*.4,"#704adc")):
                g.oval((x+80-q,y-q,x+80+q,y+q),fill)
    g.box((0,494,1280,720),"#281854")
    for i in range(-8,9):
        g.line((640+i*91,494,640+i*251,720),"#8141a7",3)
    for y in (497,518,554,609,689):
        g.line((0,y,1280,y),"#a039b3",3)
    g.line((640,0,640,129),"#d4c9ff",5)
    for i in range(54):
        g.star((i*131)%1280,87+(i*47)%319,4+i%13,"#fff6f8")
    x,y=640,139
    g.oval((x-59,y-59,x+59,y+59),"#442e97","#fddaff",3)
    for j in range(-6,7):
        for i in range(-6,7):
            if sqrt(i*i+j*j)>6: continue
            u,v=x+i*8.7,y+j*8.7
            g.box((u-3.7,v-3.7,u+3.7,v+3.7),["#ffffff","#7fa6ff","#fc88eb",ice,"#ad62ff"][(i*7+j*11)%5],1)
    g.star(612,109,26,"white")
    g.star(683,160,20,"white")


def desk(g):
    g.gradient("#3a112b","#b64957")
    for x in range(0,1280,54):
        g.line((x,0,x,520),"#ff99871a",3)
    g.box((252,31,1016,451),"#311329",39,"#ca5a5c",6)
    g.box((268,45,1000,433),"#321943",26)
    for i in range(100):
        x,y=285+i*83%696,65+i*121%229
        g.star(x,y,i%4+2,"#ffd3b7")
    g.oval((766,99,863,196),"#fff2be")
    g.oval((747,81,844,178),"#321943")
    for x in range(270,966,49):
        h=85+(x*19)%119
        g.box((x,424-h,x+45,424),"#1a1939",3)
        for y in range(440-h,408,25):
            for k in range(3):
                g.box((x+6+12*k,y,x+11+12*k,y+11),["#9d6177","#ffcb86","#753769"][(x*k+y)%3],2)
    for x in (458,816):
        g.box((x,45,x+11,435),"#481f34")
    g.box((266,214,1001,224),"#481f34")
    for side in (-1,1):
        x=640+side*516
        for y in (158,301):
            g.box((x-105,y,x+105,y+17),"#4a1d2c",4,"#d27d61")
            for i in range(8):
                u=x-88+i*23
                g.box((u,y-56-i*29%56,u+17,y-2),["#76244f","#f6916d","#9e5452","#4f2740"][i%4],3)
                g.line((u+2,y-14,u+14,y-14),"#ffcb91",3)
        for j in range(8):
            g.oval((x-138+j*10,122+j*10,x+138-j*10,398-j*10),"#ffac5510")
        g.line((x,0,x,169),"#2e1a2a",5)
        g.oval((x-19,200,x+19,243),"#fff5a4")
        g.poly((x-31,161,x+31,161,x+68,227,x-68,227),"#f67258")
        g.line((x-66,224,x+66,224),"#ffdb83",6)
    g.gradient("#d57a58","#692236",416)
    g.line((0,416,1280,416),"#ffcf9a",7)
    for y in range(449,721,56):
        g.line((0,y,1280,y),"#863548",3)
        g.line((0,y+4,1280,y+4),"#ffa266",2)
        for x in range(0,1330,220):
            g.line((x,y-24,x+128,y-24),"#ffb86a66",1)


STUDIOS = {"bongpang":packing_bench, "ch10":quiz, "ch11":karaoke, "ch12":desk}


SIZE = (800, 520)
HAMMA = ("idle", "pack", "miss", "cheer", "shock")
FONTS = Path(__file__).resolve().parents[1] / "node_modules/pretendard/dist/public/static"


def suited_kimong(pose):
    """Full 4x cels. The jacket, expression and gesture share one silhouette."""
    art=Image.new("RGBA",(328*S,356*S))
    p=Cel(art)
    ink,coal,lapel="#211825","#242439","#474762"
    peach,shade,olive="#ff9380","#dd5e59","#879635"
    cream,gold="#fff7df","#ffca61"
    happy=pose=="cheer"
    kiss=pose=="kiss"
    upset=pose=="shock"
    # Curled spade tail and tailored trouser legs, behind the split hem.
    tail=curve((118,286),(43,342),(36,264 if happy else 278))
    for color,width in ((ink,15),("#493f41",8)):
        p.line(tail,color,width)
    y=268 if happy else 282
    p.poly(curve((36,y-44),(-8,y+7),(34,y-5))+curve((34,y-5),(75,y+7),(36,y-44)),
           "#42383c",ink,4)
    p.line(curve((33,y-31),(23,y-20),(22,y-15)),"#79615d",3)
    for d in (-1,1):
        x=168+d*34
        p.box((x-29,269,x+29,327),13,coal,ink,5)
        p.oval(x+d*5,326,32,15,ink)
        p.oval(x+d*5,322,26,9,"#37364a")
        p.oval(x+d*18,319,8,2,"#88869b")
    p.poly([(105,217),(133,178),(204,178),(232,217),(239,296),(181,304),
            (169,290),(154,304),(97,296)],coal,ink,5)
    p.poly([(125,183),(211,183),(169,277)],cream)
    p.poly([(151,201),(184,201),(177,218),(184,257),(169,277),(154,257),(161,218)],
           "#ed3654",ink,3)
    p.poly([(158,206),(177,206),(171,213),(163,213)],"#ff9988")
    p.line([(166,224),(163,244)],"#ff7965",3)
    for d in (-1,1):
        def side(path):
            return [(169+d*x,y) for x,y in path]
        p.poly(side([(38,189),(0,275),(54,230),(39,222),(57,210)]),lapel,ink,3)
        p.line(side([(36,206),(6,265),(45,232)]),"#777697",2)
        p.poly(side([(5,204),(24,225),(37,198)]),cream,"#a78282",2)
        p.line(side([(31,276),(53,273)]),"#5f6179",4)
        # Each sleeve runs continuously from the shoulder to its white cuff.
        raised=happy or upset or (kiss and d>0)
        if raised:
            p.poly(side([(51,207),(89,190),(109,218)])+
                   side(curve((109,218),(100,254),(63,259))),coal,ink,5)
            p.line(side([(76,243),(95,226)]),lapel,5)
            p.poly(side([(80,191),(93,179),(117,206),(106,221)]),cream,ink,3)
            x,y=169+d*109,185
        else:
            p.poly(side([(47,201),(69,200)])+side(curve((69,200),(91,204),(92,254)))+
                   side(curve((92,254),(91,273),(60,270)))+side([(49,240)]),coal,ink,4)
            p.line(side([(76,221),(83,248)]),lapel,4)
            p.poly(side([(54,258),(91,250),(92,264),(58,272)]),cream,ink,3)
            x,y=169+d*76,274
        p.oval(x,y,21,21,shade,ink,4)
        p.oval(x-1,y-4,16,13,peach)
        p.oval(x-5,y-9,7,3,"#ffc1a4")
    p.oval(169,283,6,6,gold,ink,2)
    p.poly([(192,248),(200,238),(207,245),(211,242),(217,249)],cream)
    p.line([(192,250),(217,250)],ink,3)
    # Round patchwork head, olive side gussets, inset seam and blanket stitches.
    contour=curve((163,12),(246,9),(281,80))+curve((281,80),(325,196),(199,203))
    contour+=curve((199,203),(54,217),(43,120))+curve((43,120),(38,20),(163,12))
    p.poly(contour,olive,ink,6)
    seam=curve((149,14),(177,52),(128,105))+curve((128,105),(134,167),(109,194))
    edge=curve((273,72),(300,159),(224,199))
    p.poly(seam+curve((109,194),(149,209),(224,199))+edge[::-1]+
           curve((273,72),(238,8),(149,14)),peach)
    p.poly(curve((61,156),(132,219),(274,161))+curve((274,161),(253,202),(190,203))+
           curve((190,203),(94,210),(61,156)),"#e57262")
    p.poly(curve((61,156),(88,177),(124,182))+[(108,194)]+
           curve((108,194),(75,184),(61,156)),"#86712e")
    p.line(contour+[contour[0]],ink,5)
    p.line(curve((64,73),(85,34),(139,25)),"#bbc55d",7)
    p.line(curve((165,22),(208,20),(240,47)),"#ffb99b",7)
    p.oval(227,39,17,6,"#ffe7cc")
    p.oval(250,54,6,4,cream)
    for path in (seam,edge):
        p.line(path,ink,2)
        for j in range(6,len(path)-2,11):
            x,y=path[j]
            dx,dy=path[j+2][0]-x,path[j+2][1]-y
            k=6/sqrt(dx*dx+dy*dy)
            p.line([(x-k*dy,y+k*dx),(x+k*dy,y-k*dx)],ink,2.6)
    for d in (-1,1):
        x=165+d*109
        p.poly([(x,82),(x+44*d,108),(x+d*7,144)],olive)
        p.poly([(x+4*d,126),(x+44*d,108),(x+7*d,144)],"#59652c")
        p.line([(x,82),(x+44*d,108),(x+7*d,144)],ink,5)
        p.line([(x+3*d,91),(x+26*d,105)],"#ccd467",3)
        x=190+46*d
        if happy or kiss:
            p.line([(x+10*d,114),(x-10*d,125),(x+11*d,133)],ink,7)
        elif upset:
            p.oval(x,122,15,19,cream,ink,4)
            p.oval(x,123,5,8,ink)
        else:
            p.oval(x,123,16,21,ink)
            p.oval(x,135,10,5,"#87513f")
            p.oval(x-4,114,6,7,cream)
            p.oval(x+6,122,3,3,cream)
            p.line([(x-12*d,110),(x+20*d,99)],ink,4)
        p.oval(x+6*d,150,16,7,"#f3696b")
        for j in (-6,1,8):
            p.line([(x+6*d+j-2,152),(x+6*d+j+1,147)],"#ffcfad",2)
    if kiss:
        p.line(curve((183,141),(205,139),(192,151))+curve((192,151),(206,164),(182,161)),ink,4)
    elif upset:
        p.oval(190,157,11,14,"#882133",ink,4)
    else:
        lip=curve((170,145),(190,153),(210,145))
        p.poly(lip+curve((210,145),(190,197 if happy else 192),(170,145)),"#911d33",ink,3)
        p.oval(190,163,8,4,"#fd8076")
        for x in (181,199):
            p.poly([(x-4,149),(x+4,149),(x,156)],cream)
    # Warm keyline against dark shelving. Keep transparent padding for filtering.
    rim=art.getchannel("A").filter(ImageFilter.MaxFilter(2*S*3+1))
    base=Image.new("RGBA",art.size,cream)
    base.putalpha(rim)
    base.alpha_composite(art)
    return base


def hamma_pose(source, bounds):
    """4× contour pass. A fine warm keyline separates blonde wisps from the bench."""
    scale, rim = 4, 4
    w, h = bounds
    cel = ImageOps.contain(source, ((w-2*rim)*scale, (h-2*rim)*scale), Image.Resampling.LANCZOS)
    cel = ImageOps.expand(cel, rim*scale)
    alpha = cel.getchannel("A")
    matte = Image.new("L", cel.size)
    for i in range(16):
        theta = i*pi/8
        expanded = ImageChops.offset(alpha, round(9*cos(theta)), round(9*sin(theta)))
        matte = ImageChops.lighter(matte, expanded)
    base = Image.new("RGBA",cel.size,"#fff5db")
    base.putalpha(matte.point(lambda a: 255 if a>110 else 0))
    base.alpha_composite(cel)
    return base.resize(tuple(round(n/scale) for n in cel.size),Image.Resampling.LANCZOS)


def label(g, x, y, message, size, fill, stroke=None, width=0, face="Black"):
    path = FONTS / f"Pretendard-{face}.otf"
    font = ImageFont.truetype(str(path) if path.is_file() else "malgunbd.ttf", size*g.scale)
    g.pen.text(g.points((x,y)), message, font=font, anchor="mm", fill=fill,
               stroke_fill=stroke, stroke_width=width*g.scale)


def prop(g, w, h):
    """An isolated 4× layer for a prop that rotates as a unit."""
    return type(g)("#00000000",(w,h),mode="RGBA")


def place(g, plate, x, y, angle=0):
    art = plate.image
    if angle:
        art = art.rotate(angle,Image.Resampling.BICUBIC,expand=True)
    g.image.paste(art,(round(x*g.scale-art.width/2),round(y*g.scale-art.height/2)),art)


def actor(g, cel, x, y, height, angle=0, rim=4):
    """Ink the silhouette without changing the orientation or the face."""
    scale = height*g.scale/cel.height
    art = cel.resize((round(cel.width*scale),height*g.scale),Image.Resampling.LANCZOS)
    if angle:
        art = art.rotate(angle, Image.Resampling.BICUBIC, expand=True)
    pos = round(x*g.scale-art.width/2), y*g.scale
    if rim:
        # A small source-space dilation avoids filtering a 4× full-scene mask.
        # A large HD source can be reduced for the mask only.
        factor = min(1, height*2/cel.height)
        alpha = cel.getchannel("A")
        if factor < 1:
            alpha = alpha.resize(tuple(round(n*factor) for n in cel.size),Image.Resampling.LANCZOS)
        mask = ImageOps.expand(alpha,12)
        radius = max(1,round(rim*g.scale*factor/scale))
        mask = mask.filter(ImageFilter.MaxFilter(2*radius+1)).filter(ImageFilter.GaussianBlur(radius*.45))
        mask = mask.point(lambda a: (a-97)*5).resize(tuple(round(n*scale/factor) for n in mask.size),Image.Resampling.BICUBIC)
        if angle:
            mask = mask.rotate(angle, Image.Resampling.BICUBIC, expand=True)
        u,v = round(x*g.scale-mask.width/2), pos[1]-(mask.height-art.height)//2
        g.image.paste("#251937",(u,v+5*g.scale),mask)
        g.image.paste("#fff5db",(u,v),mask)
    g.image.paste(art,pos,art)


def glow(g, x, y, rx, ry, color):
    for i in range(24,0,-1):
        r=i/24
        g.oval((x-rx*r,y-ry*r,x+rx*r,y+ry*r),color+"10")


def bottle(g):
    # Amber glass with gold crown, foil collar and enamel star label.
    p=prop(g,112,252)
    ink="#361827"
    p.box((34,13,78,115),ink,9)
    p.box((38,17,74,115),"#9a4119",6)
    p.box((47,17,68,108),"#e88029",4)
    p.box((4,79,108,248),ink,38)
    p.box((4,132,108,248),ink,16)
    p.box((10,86,102,241),"#72301a",36)
    p.box((10,155,102,241),"#72301a",13)
    p.box((16,88,92,236),"#bc5a18",31)
    p.box((23,89,68,234),"#ea8b22",21)
    p.box((35,76,77,103),"#ab4b1b",8)
    p.box((31,5,81,27),"#ffc037",6,ink,5)
    p.line((36,11,76,11),"#fff8b0",4)
    for x in range(39,80,8):
        p.line((x,16,x,22),"#ad571a",3)
    p.poly((38,34,74,43,74,73,38,64),"#ffe072")
    p.poly((38,39,74,48,74,67,38,58),"#e52b35")
    p.box((11,134,101,214),"#ffbd45",8,ink,3)
    p.box((14,141,98,207),"#fff4d3",6)
    p.oval((25,143,87,205),"#df3333","#f89926",3)
    p.star(56,174,28,"#fff9d1")
    p.line((44,29,44,75),"#fff7bb",4)
    p.box((19,107,28,191),"#ffedbc",4)
    p.box((29,221,66,227),"#ffd06f",3)
    p.line((92,108,92,129),"#ffbd3c",3)
    return p


def packing_cover(g, room, lead, helper):
    ink="#492338"
    g.image.paste(ImageOps.fit(room.crop((0,0,1100,700)),g.image.size,Image.Resampling.LANCZOS))
    g.box((0,0,*SIZE),"#0c356bb2")
    g.poly((0,0,317,0,112,520,0,520),"#10254955")
    g.poly((0,377,800,234,800,520,0,520),"#165198")
    for k in range(9):
        g.line((0,370+k*22,800,227+k*22),"#82cfff42",4)
    glow(g,539,204,451,357,"#ff9720")
    for i in range(19):
        a=i*.33
        g.poly((357,339,357+660*cos(a),339+660*sin(a),357+660*cos(a+.07),339+660*sin(a+.07)),"#fff6bb25")
    # Perspective tray. The front and right edges recede on different axes.
    def corner(i,j):
        return (13+100*i+25*j+3*i*j, 229-16*i+65*j+2*i*j)
    def quad(i,j,di,dj):
        return (*corner(i,j),*corner(i+di,j),*corner(i+di,j+dj),*corner(i,j+dj))
    a,b,c,d=corner(0,0),corner(4,0),corner(4,3),corner(0,3)
    g.poly((*a,*b,b[0]-45,b[1]-60,a[0]-46,a[1]-60),"#ffce72")
    g.line((a[0]-46,a[1]-60,b[0]-45,b[1]-60,*b),ink,6)
    g.poly((*b,b[0]+60,b[1]-29,c[0]+49,c[1]-39,*c),"#ffc074")
    g.poly((*a,*b,*c,*d),"#ffe0a0")
    g.line((*a,*b,*c,*d,*a),ink,7)
    g.poly((*a,*d,d[0],540,0,540),"#974634")
    g.poly((*d,*c,c[0],520,92,553),"#df823c")
    g.line((*a,*d,*c,c[0],520),ink,7)
    g.line((92,435,526,393),"#ffc671",6)
    glass=bottle(g)
    small=prop(g,62,139)
    small.image=glass.image.resize(small.image.size,Image.Resampling.LANCZOS)
    for j in range(3):
        for i in range(4):
            x,y=corner(i+.5,j+.5)
            g.poly(quad(i+.046,j+.07,.91,.86),"#7d4033")
            g.poly(quad(i+.10,j+.25,.75,.67),"#be6c36")
            if i==2 and j==1:
                continue
            if i+j<3 or (i,j)==(0,2):
                g.oval((x-32,y-3,x+42,y+19),"#541b22b5")
                place(g,small,x-10,y-53,9)
    x,y=corner(2.5,1.5)
    glow(g,x,y,142,112,"#ffbf00")
    for w,col in ((16,"#ff9800"),(9,"#fffd54"),(4,"#ffffff")):
        g.line((*quad(2.06,1.07,.88,.86),*corner(2.06,1.07)),col,w)
    g.oval((x-43,y-12,x+43,y+12),"#fffbb5","white",4)
    for i in range(3):
        g.line((x-25+i*24,y-6,x+15+i*24,y-135),"#fff374aa",8)
    for u,v in ((208,175),(361,173),(388,120)):
        g.line((u,v,u+28,v-89),"#fffed6",5)
    place(g,glass,x+32,y-144,-16)
    actor(g,lead,602,50,465,-5,5)
    slip=prop(g,275,99)
    slip.box((2,2,273,97),"#fff9da",4,ink,5)
    slip.line((12,66,262,66),"#d3a36c",2)
    label(slip,138,37,"현금 ×15750",42,"#614026")
    for i in range(45):
        slip.line((18+i*5,73,18+i*5,87),ink,1+i%4)
    place(g,slip,261,367,6)
    for u,v,r in ((388,230,30),(233,289,23),(418,80,20),(752,69,29),(197,110,18)):
        g.star(u,v,r,"#fffbc8")


def quiz_cover(g, room, lead, helper):
    ink, gold = "#171842", "#ffbb24"
    g.image.paste(ImageOps.fit(room,g.image.size,Image.Resampling.LANCZOS))
    g.box((0,0,*SIZE),"#06135988")
    # The curved marquee leads into a wall of incandescent lamps.
    for r,fill in ((507,ink),(498,gold),(491,"#7d3929"),(456,gold),(451,"#132788")):
        g.oval((424-r,461-r,424+r,461+r),fill)
    for i in range(45):
        t=i*pi/44
        u,v=424+473*cos(t),461-473*sin(t)
        g.oval((u-11,v-11,u+11,v+11),"#ffab1b")
        g.oval((u-8,v-8,u+8,v+8),"#fff6bd")
    glow(g,453,247,418,325,"#008dff")
    for i in range(35):
        t=2*i*pi/35
        g.poly((425,310,425+620*cos(t),310+620*sin(t),425+620*cos(t+.065),310+620*sin(t+.065)),"#6edfff32")
    # Luminous glass O and X tubes rising behind the plunger.
    for w,col in ((51,"#58e0ff32"),(37,"#142868"),(29,"#39beff"),(19,"#49f9fa"),(9,"#edffff")):
        g.oval((101,114,257,270),None,col,w)
    for w,col in ((53,"#ff205739"),(41,ink),(32,"#ff1846"),(20,"#ff6a79"),(9,"#fff8cc")):
        for x,d in ((301,91),(410,-127)):
            u=x+d
            g.line((x,83,u,198),col,w)
            for a,b in ((x,83),(u,198)):
                g.oval((a-w/2,b-w/2,a+w/2,b+w/2),col)
    for i in range(38):
        x,y=(i*163)%797,(i*89)%420
        if 76<x<442 and 67<y<258:
            continue
        g.line((x,y,x+9*cos(i),y+13*sin(i)),("#ff5680","#ffec60","#87eeff")[i%3],6)
    g.oval((-266,390,1060,621),"#1c2263",gold,8)
    for x in (37,686):
        actor(g,helper,x,212,160,(-1 if x>500 else 1)*13)
    # A chrome-edged brass buzzer. Stacked ellipses model the curved specular bands.
    x=352
    g.oval((132,376,566,481),"#151342a6")
    g.box((141,335,563,410),ink,27)
    for y,rx,ry,fill in ((395,211,79,ink),(387,204,71,gold),(381,203,71,"#884120"),
                          (365,203,73,"#343374"),(349,207,72,ink),(340,203,71,"#ffca42"),
                          (334,191,63,"#ffffc1"),(334,178,55,ink),(327,155,47,"#ce5613")):
        g.oval((x-rx,y-ry,x+rx,y+ry),fill)
    for i in range(13):
        t=.2+i*.23
        u,v=x+196*cos(t),369+70*sin(t)
        g.oval((u-6,v-6,u+6,v+6),"#fff8e0" if i%2 else "#90ecff")
    g.box((191,271,513,336),"#bb4715",28,ink,6)
    for rx,y,ry,col in ((161,316,54,"#9c3616"),(159,306,56,"#fd8319"),(159,292,58,"#ffcd36"),
                        (158,278,65,"#fff796"),(155,273,64,"#ffae14"),(147,261,54,"#ffcb15"),
                        (133,252,42,"#ffe842"),(104,242,28,"#fff587")):
        g.oval((x-rx,y-ry,x+rx,y+ry),col)
    g.oval((272,225,363,244),"#ffffec")
    for u,v,r in ((152,139,22),(290,227,22),(442,284,32),(657,172,30),(716,129,14)):
        g.star(u,v,r,"#fffef3")
    # Keep this tiny launcher notification clear of the victory pose.
    pop=prop(g,245,86)
    pop.box((1,1,244,85),"#13263f",9,"#71c9ff",3)
    pop.box((6,6,239,27),"#264365",5)
    label(pop,35,16,"STEAM",14,"#d3ecff")
    label(pop,223,16,"×",17,"#d3ecff")
    label(pop,96,47,"가짜 멧챠카멜레온",22,"white")
    label(pop,207,48,"100%",21,"#8bffbf")
    pop.box((14,65,231,74),"#69ecae",4)
    place(g,pop,664,59,-6)
    actor(g,helper,116,333,215,9)
    actor(g,helper,757,345,214,-9)
    # Composite the victory cel at 1:1 on the final raster, including its eyes.
    card=g.finish(SIZE)
    alpha=ImageOps.expand(lead.getchannel("A"),10)
    x,y=531-lead.width//2,77
    for color,r,dy in ((ink,17,4),("#fffde0",11,0)):
        border=alpha.filter(ImageFilter.MaxFilter(r)).filter(ImageFilter.GaussianBlur(1.4))
        card.paste(color,(x-10,y-10+dy),border.point(lambda a: (a-87)*4))
    card.paste(lead,(x,y),lead)
    return card


def karaoke_cover(g, room, lead, helper):
    # Render and downsample the broadcast once. The gutters don't participate
    # in the filter kernel, so even the outermost column repeats exactly.
    panel=type(g)("#311254",(260,520))
    panel.image.paste(ImageOps.fit(room.crop((460,37,820,707)),panel.image.size,Image.Resampling.LANCZOS))
    panel.box((0,0,260,520),"#9305724c")
    for x in (-76,156):
        panel.poly((107,36,153,36,x+206,462,x,462),"#ff8bd642")
    for i in range(3):
        x,y=10+i*10,36+i*15
        panel.line((x,385,x,y+73,x+67,y,193-x,y,260-x,y+73,260-x,385),
                   ("#ff62ba","#6afbff","#ff69cb")[i],3)
    for v in (42,105,232):
        panel.star(29,v+54,13,"#ffffbc")
        panel.star(240,v+83,10,"white")
    glow(panel,131,367,180,226,"#ff329c")
    # Ripples and ribs around a candy-pink exercise ball.
    panel.oval((2,420,258,479),"#370954")
    panel.oval((14,275,246,465),"#ab136e","white",5)
    for k,col in enumerate(("#ce1a78","#f93693","#ff6fb7","#ff96cf")):
        panel.oval((20+5*k,281+2*k,240-17*k,454-20*k),col)
    for y in range(301,394,21):
        panel.pen.arc(panel.points((32,y,228,y+58)),11,169,"#a915796e",8)
    panel.oval((45,317,88,335),"#fff8ed")
    panel.star(43,338,13,"#fffece")
    actor(panel,lead,130,105,325,0,3)
    for d in (-1,1):
        x=130+d*89
        actor(panel,helper,x,340,114,-d*11,2)
        for w,col in ((16,"#ffffff66"),(9,"#70ffff" if d<0 else "#fff168"),(4,"white")):
            panel.line((x-33*d,395,x-52*d,307),col,w)
    # Sound travels across the same live frame as the crowd.
    for w,col in ((11,"#f5299b"),(5,"white")):
        panel.line([a for i in range(131) for a in (i*2,27+sin(i*.49)*12)],col,w)
    label(panel,130,27,"메-에-에!",33,"#fff389","#3a124e",4)
    panel.box((1,2,259,518),None,0,"#ffa2f6",4)
    art=panel.finish((260,520))
    card=Image.new("RGB",SIZE,"#180c38")
    for x in (0,270,540):
        card.paste(art,(x,0))
    return card


def signoff_cover(g, room, lead, helper):
    ink, red, cream = "#4c122e", "#ca1039", "#fff4d2"
    g.image.paste(ImageOps.fit(room,g.image.size,Image.Resampling.LANCZOS))
    g.box((0,0,*SIZE),"#5d00195c")
    g.poly((0,306,800,368,800,520,0,520),"#380e29")
    for i in range(7):
        g.line((0,313+i*37,800,375+i*37),"#ac354661",4)
    glow(g,656,67,185,134,"#ff1726")
    g.box((552,28,754,104),ink,19,"#ef594e",5)
    g.box((561,36,745,96),"#df143f",14,"#ffb489",3)
    g.oval((574,58,593,77),"#fff796")
    label(g,663,66,"ON AIR",40,cream)
    sheet=prop(g,386,252)
    sheet.box((2,2,384,250),cream,7,ink,5)
    sheet.box((18,17,368,234),None,3,"#d59367",2)
    sheet.box((114,2,272,21),ink,3)
    label(sheet,193,52,"야근 연장 신청",36,ink)
    for i in range(4):
        sheet.line((38,81+i*29,348-i%2*57,81+i*29),"#e9bb8b",5)
    sheet.oval((307,180,345,218),None,red,3)
    sheet.line((86,209,288,209),"#e9bb8b",3)
    # The queue sails off the desk in a fan, leaving one slip under the stamp.
    for x,y,angle in ((-124,351,36),(35,388,-18),(133,348,26),(220,308,14)):
        place(g,sheet,x,y,angle)
    sheet.box((51,143,303,195),cream)
    label(sheet,193,169,"야근 연장 신청",33,ink)
    place(g,sheet,300,256,-6)
    hit=prop(g,317,125)
    hit.box((3,4,314,121),"#ffecc9",13,red,11)
    hit.box((18,19,299,106),None,5,red,3)
    label(hit,159,61,"[반려!]",84,red)
    place(g,hit,316,203,-6)
    # Glossy lacquered knob, ferrule and inking pad just lifting from the page.
    stamp=prop(g,295,238)
    stamp.box((106,69,189,178),ink,27)
    stamp.box((116,83,179,171),"#951530",19)
    stamp.box((124,100,146,164),"#fb5134",8)
    for box,color in (((57,4,238,128),ink),((64,11,231,119),"#a50c32"),
                      ((69,12,221,105),"#ed1d36"),((77,15,201,81),"#ff5143"),
                      ((95,24,155,43),"#fff0ca")):
        stamp.oval(box,color)
    stamp.box((80,144,215,179),"#ef832d",12,ink,6)
    stamp.line((91,154,194,154),"#ffea7a",6)
    stamp.box((5,166,290,235),ink,15)
    stamp.box((11,172,284,213),"#a00825",8)
    stamp.box((14,174,280,197),"#ff3837",5)
    stamp.line((25,180,182,180),"#ffa76f",6)
    stamp.line((20,227,274,227),"#f71f42",7)
    for i in range(3):
        g.line((228+i*15,1,217+i*13,67),"#ff947861",5)
    stamp.image=stamp.image.resize(g.points((180,143)),Image.Resampling.LANCZOS)
    place(g,stamp,331,74,-6)
    for u,v,r in ((191,86,30),(511,116,33),(471,157,16),(548,281,27)):
        g.star(u,v,r,"#ffdb4f")
    for x,y,d in ((207,120,-1),(442,128,1)):
        for i in range(3):
            g.poly((x,y,x+d*62,y-78+46*i,x+d*73,y-62+46*i),"#ff9e43")
    g.oval((523,389,755,414),"#220e26")
    actor(g,lead,635,122,278,0,0)
    # Freestanding brass-edged desk plaque below the petitioner's feet.
    g.box((485,482,787,499),ink,6,"#de9058",4)
    g.box((497,419,775,485),ink,10,cream,4)
    label(g,636,451,"방종 뽀뽀 요구",35,"#ffacc4")
    for x,y,r in ((756,184,15),(529,131,11),(769,151,9)):
        g.oval((x-r,y-r,x,y),"#ff7083")
        g.oval((x,y-r,x+r,y),"#ff7083")
        g.poly((x-r,y-r*.4,x+r,y-r*.4,x,y+r),"#ff7083")


def thumbnail(studio, name, room, lead, helper, clean_edges, audit):
    def source(label, cel):
        box=cel.getchannel("A").point(lambda a: 255 if a>26 else 0).getbbox()
        art=clean_edges(cel.crop(box))
        audit(name+"/"+label,art)
        return art

    g=studio("#141832",SIZE)
    painter={"bongpang":packing_cover,"ch10":quiz_cover,"ch11":karaoke_cover,"ch12":signoff_cover}[name]
    result=painter(g,room,source("lead",lead),source("kimong",helper))
    return result if result is not None else g.finish(SIZE)
