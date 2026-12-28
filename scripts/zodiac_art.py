"""Stitched zodiac dolls, drawn as complete four-times-resolution animation cels."""
from math import sin, cos, pi
from PIL import Image
from commander_art import Cel, curve, S

INK, OLIVE, LEAF = "#2b1c30", "#899636", "#bfca5c"
CORAL, SHADE, CREAM = "#ff9485", "#dd5e54", "#fff5da"
GOLD, BROWN, PLUM = "#ffc34c", "#99472d", "#4d3043"
SIGNS = "rat ox tiger rabbit dragon snake horse sheep monkey rooster dog pig".split()


def stitch(p, path):
    p.line(path, INK, 2)
    for x, y in path[6::12]:
        p.line([(x-5,y-1),(x+5,y+2)], INK, 2.5)


def tail(p, sign, low):
    y = 294 if low else 249
    path = curve((174,284),(257,337),(275,y))
    if sign == "monkey":
        path += [(249+26*cos(t*pi/24),y-21*sin(t*pi/24)) for t in range(34)]
    fill = GOLD if sign == "tiger" else BROWN if sign == "monkey" else PLUM
    for color,w in ((INK,24),(fill,14)):
        p.line(path,color,w)
    if sign == "tiger":
        for x,y1 in path[22::9]:
            p.line([(x-4,y1-6),(x+5,y1+7)], INK,6)
    elif sign != "monkey":
        p.poly(curve((272,y-38),(240,y-3),(273,y-7))+
               curve((273,y-7),(301,y-7),(272,y-38)),PLUM,INK,4)
        p.line([(270,y-24),(265,y-17)], "#a37a7b",3)


def crown(p, sign, front):
    for d in (-1,1):
        def shape(pts, color, w=4):
            p.poly([(165+d*x,y) for x,y in pts],color,INK if w else None,w)
        def dot(x,y,r,h,color,w=4):
            p.oval(165+d*x,y,r,h,color,INK if w else None,w)
        if not front:
            if sign in ("rat","tiger","monkey"):
                x,y,r,c = {"rat":(85,86,45,"#9e9abc"),"tiger":(80,88,32,GOLD),
                           "monkey":(109,140,40,BROWN)}[sign]
                dot(x,y,r,r,c,6)
                dot(x,y,r-12,r-12,"#ffb49b" if sign!="tiger" else INK,3)
            if sign == "ox":
                shape(curve((55,103),(115,116),(139,46))+curve((139,46),(99,79),(55,67)),CREAM,6)
                shape([(52,121),(138,106),(125,141),(99,151)],BROWN)
            if sign == "rabbit":
                shape(curve((20,91),(15,-6),(53,6))+curve((53,6),(87,12),(63,94)),CREAM,6)
                shape(curve((36,89),(32,16),(51,22))+curve((51,22),(66,24),(53,87)),"#ff857b",0)
            if sign == "dragon":
                shape([(37,94),(53,58),(50,29),(60,28),(68,51),(86,36),(98,15),
                       (107,17),(101,45),(118,39),(124,47),(89,65),(78,104)], GOLD,5)
                shape([(54,101),(122,81),(116,107),(143,111),(119,147),(133,170),
                       (109,181),(113,204),(73,194)],"#197c79",5)
            if sign == "horse":
                shape(curve((40,101),(46,44),(91,32))+curve((91,32),(102,80),(74,105)),BROWN,6)
                shape([(56,88),(83,49),(73,87)],"#ffc0a3",0)
            if sign == "sheep":
                for i in range(5):
                    dot(23*i,75+4*i*i,32,32,CREAM,5)
            if sign == "rooster":
                dot(81,144,48,44,CREAM,5)
                dot(74,184,19,29,"#f43943",5)
            if sign == "pig":
                shape(curve((46,80),(93,30),(113,66))+[(103,116),(88,91),(65,106)],CORAL,5)
                shape([(76,79),(100,62),(86,89)],"#c94457",0)
        else:
            if sign == "sheep":
                dot(97,112,39,46,"#d88947",6)
                dot(94,114,29,34,GOLD,3)
                dot(90,118,18,21,"#d88947",4)
                dot(87,120,8,10,BROWN,0)
                dot(31,76,27,24,CREAM,3)
            if sign == "dog":
                shape(curve((62,80),(105,44),(128,127))+curve((128,127),(144,188),(100,175))+
                      curve((100,175),(93,144),(94,115)),BROWN,5)
                shape(curve((94,92),(119,112),(117,149))+[(110,127)],"#dc8051",0)
            if sign == "tiger":
                for y in [145,166]:
                    shape([(106,y-8),(77,y),(100,y+7)],INK,0)
                shape([(49,97),(68,82),(53,115)],INK,0)
            if sign == "snake":
                for x,y in [(90,139),(83,158),(98,161)]:
                    shape([(x-7,y),(x,y-7),(x+7,y),(x,y+9)],LEAF,0)
    if not front:
        if sign == "snake":
            p.poly(curve((66,176),(6,90),(110,74))+curve((110,74),(279,36),(291,134))+
                   [(263,206),(236,175)],OLIVE,INK,6)
            p.poly(curve((96,90),(172,66),(134,20))+curve((134,20),(228,18),(213,95)),LEAF,INK,5)
            p.poly([(155,34),(187,51),(182,66)],OLIVE)
        if sign == "rooster":
            for x,y in [(131,58),(199,52),(161,36)]:
                p.oval(x,y+15,27,39,"#f43943",INK,5)
                p.oval(x-5,y-6,8,5,"#ff8b61")
    elif sign == "horse":
        p.poly([(107,90),(142,45),(134,28),(170,43),(197,17),(209,49),(236,54),
                (222,84),(181,114),(187,93),(140,104),(155,83)],BROWN,INK,5)
        p.poly([(135,71),(162,58),(182,56),(163,71)],"#e88646")
    elif sign == "dragon":
        p.poly([(125,71),(149,36),(156,52),(184,27),(187,47),(209,49),(176,95),(169,80),(148,94)],"#31ab99",INK,5)
        p.line([(167,68),(179,52)],"#a1e179",5)
    elif sign == "sheep":
        p.oval(164,67,30,28,CREAM,INK,4)
    elif sign == "tiger":
        for x in (135,162,189):
            p.poly([(x-9,77),(x+9,77),(x,114 if x==162 else 101)],INK)


def head(sign, pose):
    art = Image.new("RGBA",(330*S,246*S))
    p = Cel(art)
    sad, jump = pose=="east_slump", pose=="jump"
    glad = pose in ("west_cheer","land")
    crown(p, sign, False)
    # The olive panel and stitched coral panel share a continuous outline.
    p.oval(165,146,112,84,OLIVE,INK,6)
    seam = curve((133,69),(156,92),(119,146))+curve((119,146),(112,191),(91,203))
    edge = curve((235,86),(269,151),(220,214))
    p.poly(seam+curve((91,203),(149,245),(220,214))+edge[::-1]+
           curve((235,86),(189,57),(133,69)),CORAL)
    p.poly(curve((91,203),(155,226),(234,197))+curve((234,197),(176,249),(91,203)),SHADE)
    p.line(curve((70,118),(83,90),(119,78)),LEAF,6)
    p.oval(203,96,14,5,"#ffcab0")
    stitch(p,seam)
    stitch(p,edge)
    crown(p,sign,True)
    for d in (-1,1):
        x = 169+41*d
        p.oval(x+d*11,177,15,7,"#ff6465")
        for a in [-5,3]:
            p.line([(x+d*11+a,179),(x+d*11+a+4,174)],"#ffdbbe",2)
        if sad:
            p.line(curve((x-14,146),(x-2,155),(x+14,146)),INK,7)
            p.line([(x+7*d,154),(x+7*d,183)],"#73d4ff",11)
            p.oval(x+7*d,184,6,8,"#83e0ff")
            p.line([(x+6*d,156),(x+6*d,168)],"white",3)
            p.line([(x-10*d,123),(x+11*d,130)],INK,4)
        elif glad:
            p.line([(x+d*10,134),(x-d*10,147),(x+d*11,153)],INK,8)
        else:
            p.oval(x,144,15,20,INK)
            p.oval(x-4,136,6,7,CREAM)
            p.oval(x+6,145,3,3,CREAM)
            p.oval(x,156,8,4,"#a15945")
            if not jump:
                p.line([(x-12*d,130),(x+20*d,117)],INK,5)
        if sign=="rat":
            for dy in (-10,12):
                p.line([(165+76*d,164),(165+126*d,164+dy)],INK,3)
    if sign in ("ox","pig","horse"):
        color = {"ox":"#ffcc90","pig":"#ff6887","horse":"#ffd1a6"}[sign]
        p.oval(168,169,34,18,color,INK,4)
        for x in (157,179):
            p.oval(x,169,5,8,INK)
        y=192
    elif sign=="rooster":
        p.poly([(141,170),(167,152),(196,170),(168,184)],GOLD,INK,4)
        y=188
    else:
        if sign in ("rat","dog","tiger"):
            p.oval(169,156,12,8,INK)
            p.oval(164,153,4,2,CREAM)
        y=174
    if sad:
        p.line(curve((151,y+10),(169,y-10),(187,y+10)),INK,5)
    elif sign=="snake":
        p.line([(152,y),(168,y+3),(185,y)],INK,5)
        p.line([(170,y+4),(170,202),(161,211)],"#c32248",5)
        p.line([(170,202),(179,211)],"#c32248",5)
    elif jump:
        p.oval(169,y+8,10,13,"#8a1733",INK,3)
    else:
        r = 23 if glad else 17
        p.poly(curve((169-r,y),(169,y+5),(169+r,y))+
               curve((169+r,y),(169,y+(45 if glad else 32)),(169-r,y)),"#8e1440",INK,4)
        for x in (160,178):
            p.poly([(x-4,y+3),(x+4,y+3),(x,y+10)],CREAM)
    return art


def doll(sign,pose):
    art=Image.new("RGBA",(352*S,376*S))
    p=Cel(art)
    down, jump, land = pose=="east_slump",pose=="jump",pose=="land"
    up = pose=="west_cheer" or jump
    tail(p,sign,down)
    for d in (-1,1):
        x = 165+d*(57 if up or land else 26)
        y = 305 if jump and d<0 else 318 if up else 340
        p.line([(165+d*24,284),(x,y)],INK,49)
        p.line([(165+d*24,284),(x,y)],CORAL if d<0 else OLIVE,39)
        p.oval(x,y+7,16,6,SHADE if d<0 else "#72712e")
    p.oval(165,276,60,64,CORAL,INK,5)
    p.poly(curve((203,232),(241,282),(205,318))+curve((205,318),(153,321),(203,232)),OLIVE)
    stitch(p,curve((203,232),(172,307),(205,318)))
    p.box((102,217,229,254),16,PLUM,INK,5)
    p.oval(165,254,16,18,GOLD,INK,5)
    p.oval(165,257,5,5,INK)
    # Each expression has a matching shoulder, arm and foot silhouette.
    for d in (-1,1):
        x=165+d*(118 if up else 93 if land else 63 if down else 76)
        y=175 if jump and d<0 else 215 if up else 254 if land else 333 if down else 292
        for color,w in ((INK,48),(CORAL,39)):
            p.line([(165+d*50,254),(x,y)],color,w)
        p.oval(x,y,23,23,SHADE,INK,5)
        p.oval(x,y-4,17,13,CORAL)
        p.oval(x-5,y-9,7,3,"#ffcdac")
    face=head(sign,pose)
    angle,dx,dy = (13,21,56) if down else (10,-6,-3) if up else (-5,0,21) if land else (0,0,6)
    if angle:
        face=face.rotate(-angle if down else angle,Image.Resampling.BICUBIC)
    art.alpha_composite(face,(dx*S,dy*S))
    return art


def groups():
    return {sign+"_"+pose:[(doll(sign,pose),120)] for sign in SIGNS
            for pose in (["idle","west_cheer","east_slump"]+(["jump","land"] if sign in ("dragon","tiger") else []))}
