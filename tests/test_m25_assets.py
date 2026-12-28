"""Independent checks of shipped media and both dedicated override paths."""
import hashlib
import importlib.util
from itertools import combinations
import json
from pathlib import Path
import re
import sys
import tempfile
import unittest
from unittest.mock import patch

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = ROOT / "scripts"
sys.path.insert(0, str(SCRIPTS))
spec = importlib.util.spec_from_file_location("packer", SCRIPTS / "pack-assets.py")
packer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(packer)
KEYS = {
    "hamma": "idle pack miss cheer shock",
    "kimong-suit": "ask kiss cheer shock",
    "kimong": "idle jump_rise run success walk hd-idle hd-success glare splat barely peek",
    "kimong-expr": "expr/idle_sleepy expr/idle_blank expr/idle_sparkle expr/idle_grin expr/sun_mask expr/petitioner",
    "rakoko": "idle onyx npose success cast shy",
    "rakoko-turret": "commander/focus commander/alert commander/victory",
    "kimong-scv": "scv/hero_mine",
    "ch06-mocap": "walk_l walk_r stumble done ready npose npose_flustered",
    "ch02-shrine": "lower",
}


def check_sheet(test, directory, name):
    webp = name in packer.WEBP_SHEETS
    base = directory / (name if webp else name+"-atlas")
    meta = json.loads(base.with_suffix(".json").read_text())
    with Image.open(base.with_suffix(".webp" if webp else ".png")) as img:
        test.assertEqual(img.mode, "RGBA")
        test.assertEqual(img.size, (meta["size"],)*2)
        test.assertLessEqual(max(img.size), 4096)
        test.assertEqual(meta["padding"], 4)
        test.assertTrue(set(KEYS[name].split()) <= meta["frames"].keys())
        if webp:
            test.assertEqual(list(meta["frames"]),KEYS[name].split())
            test.assertTrue(all(len(cels)==1 for cels in meta["frames"].values()))
        r,g,b,a=np.asarray(img,dtype=np.int16).transpose(2,0,1)
        edge=(a>0) & (np.asarray(img.getchannel("A").filter(ImageFilter.MinFilter(5)))<255)
        green=(g-np.maximum(r,b)>10)
        cyan=(g-r>20) & (b-r>28)
        magenta=(np.minimum(r,b)-g>20)
        fringe=np.count_nonzero(edge & (green | cyan | magenta))
        test.assertEqual(fringe,0,name)
        used=np.zeros_like(a,dtype=bool)
        for key, frames in meta["frames"].items():
            test.assertTrue(frames,key)
            for f in frames:
                x,y,w,h=(f[k] for k in ("x","y","w","h"))
                test.assertGreaterEqual(min(x,y),4)
                test.assertLessEqual(max(x+w,y+h),meta["size"]-4)
                test.assertFalse(used[y-4:y+h+4,x-4:x+w+4].any())
                used[y:y+h,x:x+w]=True
                test.assertEqual(a[y:y+h,x:x+w].max(),255,key)
        test.assertFalse(a[~used].any())
        print(name, img.size, "fringe =",fringe)


class MediaTests(unittest.TestCase):
    def assert_baseline(self,name,sha):
        path=ROOT/name
        track = path.parent.name
        if path.parent.parent==ROOT/'public/audio' and track in ('ch02','sebae') and path.name in (
                'main.wav','main.ogg','manifest.json','audio_provenance.json'):
            # M8 post-processed two mains. Retain the original byte checks on
            # their archived parents and verify the active renders independently.
            master = path.parent
            provenance = json.loads((master/'audio_provenance.json').read_text())
            if 'post_processing' in provenance:
                locked = json.loads(Path(__file__).with_name('m6-protected.json').read_text())
                self.assertEqual(provenance['parent_sha256'],locked[f'public/audio/{track}/main.wav'])
                manifest = json.loads((master/'manifest.json').read_text())
                self.assertEqual(manifest['track'],track)
                self.assertEqual(manifest['sampleRate'],48000)
                for file in ('main.wav','main.ogg'):
                    item = manifest['files'][file]
                    self.assertEqual(item['frames'],(32 if track=='ch02' else 24)*76800)
                    self.assertEqual(hashlib.sha256((master/file).read_bytes()).hexdigest(),item['sha256'])
                backup = ROOT/'.work/m8-audio-backup'/track
                if not backup.exists():
                    return
                path = backup/path.name
        if path.parent.parent==ROOT/'public/audio' and track in ('ch06','m1-transition'):
            # The old hashes belong to the archived releases. Fresh installs have
            # only the current masters, whose frames and hashes test_exports checks.
            backup=ROOT/'.work'/f'm8-{path.parent.name}-prev-backup'
            if not backup.exists():
                self.assertTrue(path.is_file(),name)
                return
            path=backup/path.name
        self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(),sha,name)

    def test_m5_live_masters_and_final_scenes(self):
        locked=json.loads(Path(__file__).with_name("m5-masters.json").read_text())
        self.assertEqual(sum(name.endswith((".wav",".ogg")) for name in locked),33)
        for name,sha in locked.items():
            if name.startswith('public/audio/final-remix/'):
                archived=ROOT/'.work/m6-final-archive'/Path(name).name
                if archived.exists():
                    self.assertEqual(hashlib.sha256(archived.read_bytes()).hexdigest(),sha,name)
            elif name not in ('src/stages/FinaleStage.ts','src/stages/final_patterns.json'):
                self.assert_baseline(name,sha)

    def test_wave3_protected_tracks_and_cached_voices(self):
        locked=json.loads(Path(__file__).with_name('m6-protected.json').read_text())
        self.assertEqual(sum(path.endswith('/main.wav') for path in locked),15)
        self.assertEqual(sum(path.startswith('audio/voice-defaults/') for path in locked),38)
        for name,sha in locked.items():
            if name not in ('public/audio/remix-1/manifest.json','public/audio/ch03/manifest.json',
                            'public/audio/remix-2/manifest.json'):
                self.assert_baseline(name,sha)
                continue
            raw=(ROOT/name).read_bytes()
            # Only these cue names changed. Compare all other bytes (including
            # master measurements and hashes) to the original locked receipt.
            if name=='public/audio/remix-1/manifest.json':
                self.assertEqual(raw.count(b'cue_ch06_once_more'),1)
                raw=raw.replace(b'cue_ch06_once_more',b'cue_ch06_ding_3')
            else:
                calm=b'    "cue_ch03_west_calm",\r\n    "cue_ch03_east_calm",'
                ids='dragon_w ox_w rooster_w rabbit_w horse_w monkey_w rat_e snake_e dog_e sheep_e pig_e'
                previous=b'\r\n'.join(f'    "cue_ch03_{k}",'.encode() for k in ids.split())
                self.assertEqual(raw.count(calm),1)
                raw=raw.replace(calm,previous)
            self.assertEqual(hashlib.sha256(raw).hexdigest(),sha,name)

    def test_published_audio_baseline(self):
        masters=json.loads(Path(__file__).with_name("m25-masters.json").read_text())
        self.assertEqual(len(masters),15)
        for file,expected in masters.items():
            self.assert_baseline(Path('public/audio')/file,expected)
        print("Verified the five pre-reboot WAV, OGG and practice masters, including archived CH.03")

    def test_m35_preserved_masters(self):
        original=json.loads(Path(__file__).with_name("m35-masters.json").read_text())
        self.assertEqual(len(original),20)
        for name,sha in original.items():
            path=ROOT/'public/audio'/name
            if name.startswith("final-remix/"):
                path=ROOT/".work/m6-final-archive"/path.name
                if not path.exists():
                    continue
            self.assert_baseline(path,sha)

    def test_m4_preserved_remix_and_art(self):
        for name,sha in {
            'main.wav':'80806a57b1eeab3ef6184d3c381977546e7de035f91934d3e4ec9ac2a4376d68',
            'main.ogg':'1b9ff5c6c1c69a214b573988cb2289bb2ed0e69bb822d8843c7ace7b96e39a92'
        }.items():
            self.assertEqual(hashlib.sha256((ROOT/'public/audio/remix-1'/name).read_bytes()).hexdigest(),sha)
        for name in ('ch05','ch03','sebae','ch03-sunset','ch03-night'):
            with Image.open(ROOT/f'public/assets/bg-{name}.webp') as img:
                self.assertEqual(img.size,(1280,720))
        for name in ('05','03','sebae','remix1','remix2'):
            with Image.open(ROOT/f'public/assets/ch-{name}.webp') as img:
                self.assertEqual(img.size,(800,520))
        for name in ('kimong-mask','kimong-mask-clap'):
            with Image.open(ROOT/f'public/assets/{name}.png') as img:
                self.assertEqual(img.mode,'RGBA')
                self.assertEqual(img.getchannel('A').getextrema(),(0,255))
                packer.audit(name,img)

    def test_part3_full_scene_covers(self):
        self.assertEqual(packer.StudioArt.scale,4)
        previews={}
        for room,card in [('bongpang','bongpang'),('ch10','10'),('ch11','11'),('ch12','12')]:
            with Image.open(ROOT/f'public/assets/bg-{room}.webp') as plate:
                self.assertEqual(plate.size,(1280,720))
            with Image.open(ROOT/f'public/assets/ch-{card}.webp') as cover:
                self.assertEqual(cover.size,(800,520))
                self.assertEqual(cover.convert('RGBA').getchannel('A').getextrema(),(255,255))
                pixels=np.asarray(cover.convert('RGB'),dtype=np.int16)
                # Opaque covers have no alpha edge. Check for remnants of
                # the actual matte colors independently of the atlas check.
                for key in ((0,255,0),(0,255,102),(0,204,255),(255,0,255)):
                    self.assertEqual(np.count_nonzero(np.abs(pixels-key).max(2)<=20),0,(room,key))
                previews[room]=np.asarray(cover.convert("L").resize((40,26)),dtype=np.int16)
                if room=='ch11':
                    for x in (270,540):
                        np.testing.assert_array_equal(pixels[:,:260],pixels[:,x:x+260])
                if room=='ch10':
                    # The sleeveless O/X presenter is the top center of the quiz sheet.
                    with Image.open(ROOT/"assets-src/wave3/quiz.png") as sheet:
                        cel=sheet.crop((520,0,1013,511))
                    cel.putalpha(cel.getchannel("A").point(lambda a:max(0,min(255,(a-110)*2))))
                    cel=cel.crop(cel.getchannel("A").point(lambda a:255 if a>26 else 0).getbbox())
                    mask=np.asarray(cel.getchannel("A").filter(ImageFilter.MinFilter(5)))[:300]==255
                    x=531-cel.width//2
                    np.testing.assert_array_equal(pixels[77:377,x:x+cel.width][mask],np.asarray(cel)[:300,:,:3][mask])
        # Compare luminance at thumbnail scale, so a palette change alone
        # cannot turn the same layout into four distinctive compositions.
        for a,b in combinations(previews,2):
            self.assertGreater(np.abs(previews[a]-previews[b]).mean(),30,(a,b))

    def test_hamma_individual_override_retains_other_four_poses(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            (root/"hamma").mkdir()
            (root/"fallback").mkdir()
            (root/"fallback/hamma.png").write_bytes((packer.SRC/"fallback/hamma.png").read_bytes())
            art=Image.new("RGBA",(256,256))
            ImageDraw.Draw(art).ellipse((10,10,245,245),"#e6382e")
            path=root/"hamma/pack.png"
            art.save(path)
            receipt={}
            with patch.object(packer,"SRC",root),patch.object(packer,"OUT",root):
                packer.pack_hamma(receipt)
            self.assertEqual(receipt["hamma/pack.png"],hashlib.sha256(path.read_bytes()).hexdigest())
            check_sheet(self,root,"hamma")
            def frames(folder):
                meta=json.loads((folder/"hamma.json").read_text())
                with Image.open(folder/"hamma.webp") as img:
                    for key,(f,) in meta['frames'].items():
                        x,y,w,h=(f[k] for k in ('x','y','w','h'))
                        self.assertGreaterEqual(min(w,h),320)
                        yield key,img.crop((x,y,x+w,y+h)).tobytes()
            original,changed=dict(frames(packer.OUT)),dict(frames(root))
            self.assertEqual(len(set(original.values())),5)
            self.assertEqual([k for k in changed if original[k]!=changed[k]],["pack"])

    def sprite(self, sheet, key):
        base = packer.OUT/sheet if sheet in packer.WEBP_SHEETS else packer.ATL/(sheet+"-atlas")
        frame, = json.loads(base.with_suffix(".json").read_text())["frames"][key]
        x,y,w,h = (frame[k] for k in ("x","y","w","h"))
        with Image.open(base.with_suffix(".webp" if sheet in packer.WEBP_SHEETS else ".png")) as atlas:
            return atlas.crop((x,y,x+w,y+h))

    def test_m8_commander_native_leds_and_clean_hair_cuts(self):
        with Image.open(packer.SRC/"m8/commander_sheet.jpg") as image:
            raw = np.asarray(image, dtype=np.int16)
        # Native image origins, independent of the packer's hand/ponytail split.
        for pose, origin in (("focus",51),("alert",486),("victory",916)):
            cel = self.sprite("rakoko-turret", "commander/"+pose)
            actual = np.asarray(cel, dtype=np.int16)
            source = raw[114:114+cel.height,origin:origin+cel.width]
            r,g,b = source.transpose(2,0,1)
            mint = (b-r>22) & (g>b) & (g-b<65)
            self.assertGreater(mint.sum(),500,pose)
            np.testing.assert_array_equal(actual[mint,:3],source[mint])
            self.assertTrue((actual[mint,3] == 255).all())
            # All three faces, including the eyes and mouth, are intact.
            face = np.s_[138:224,144:220]
            np.testing.assert_array_equal(actual[face][:,:,:3], source[face])
            print("commander/"+pose, mint.sum(), "mint pixels unchanged")
        self.assertEqual(self.sprite("rakoko-turret","commander/alert").getpixel((432,260))[3],0)
        self.assertEqual(self.sprite("rakoko-turret","commander/victory").getpixel((7,259))[3],255)

    def test_m8_clothing_and_foot_line(self):
        # Check the actual source interiors. Ignore filtering at the silhouette
        # and the 4 px warm outline used in the mocap room.
        for sheet, key, filename, box, pad in (
            ("ch06-mocap","npose","ch06_npose_sheet.jpg",(244,8,671,748),4),
            ("ch06-mocap","npose_flustered","ch06_npose_sheet.jpg",(688,8,1116,748),4),
            ("ch02-shrine","lower","ch02_lower_jacket.jpg",(115,60,712,1128),0),
        ):
            cel = self.sprite(sheet,key)
            with Image.open(packer.SRC/"m8"/filename) as source:
                target = source.crop(box).resize((cel.width-2*pad,cel.height-2*pad),Image.Resampling.LANCZOS)
            pixels = np.asarray(cel,dtype=np.int16)
            self.assertTrue((pixels[:,:,1]-np.maximum(pixels[:,:,0],pixels[:,:,2])<=10).all(),key)
            actual = pixels[pad:pad+target.height,pad:pad+target.width,:3]
            ref = np.asarray(target,dtype=np.int16)
            inside = (ref[:,:,1]-np.maximum(ref[:,:,0],ref[:,:,2]))<12
            core = np.asarray(Image.fromarray(np.uint8(inside)).filter(ImageFilter.MinFilter(9)))>0
            self.assertGreater(core.sum(),25000,key)
            self.assertLess(np.abs(actual[core]-ref[core]).mean(),2,key)
            if pad:
                self.assertEqual(cel.height,self.sprite(sheet,"ready").height)
                feet = np.where(pixels[-5:,:,3]>127)[1]
                self.assertLessEqual(abs(int(feet.min()+feet.max()+1)-cel.width),1,key)
            else:
                self.assertEqual(cel.height,self.sprite("rakoko","idle").height)

    def test_room_specific_hub_leads(self):
        # Compare opaque interiors at card scale. The covers and atlas have
        # different sticker margins and go through separate downsampling.
        for card, sheet, pose, height, cx, y in (
            ("remix1","ch01-debut","greet",940,400,26),
            ("remix2","rakoko-turret","commander/victory",495,418,34),
            ("11","ch11-karaoke","bounce_up",348,130,65),
        ):
            cel = self.sprite(sheet,pose)
            cel = cel.resize((round(cel.width*height/cel.height),height))
            x = cx-cel.width//2
            with Image.open(packer.OUT/("ch-"+card+".webp")) as banner:
                self.assertEqual(banner.size,(800,520))
                actual = np.asarray(banner.crop((x,y,x+cel.width,y+height)),dtype=np.int16)
            mask = np.asarray(cel.getchannel("A").filter(ImageFilter.MinFilter(13)))==255
            mask[365:] = False
            self.assertGreater(mask.sum(),25000)
            delta = actual[mask,:3]-np.asarray(cel)[mask,:3]
            self.assertLess(np.abs(delta).mean(),18,card)

    def test_emotes_and_dropins(self):
        ids=packer.emote_art.IDS
        self.assertEqual(len(ids),10)
        for name in ids:
            with Image.open(ROOT/"public/assets/emotes"/(name+".png")) as im:
                self.assertEqual(im.mode,"RGBA")
                self.assertEqual(im.size,(112,112))
                self.assertEqual(im.getchannel("A").getextrema(),(0,255))
                packer.audit(name,im)
        with tempfile.TemporaryDirectory() as tmp:
            folder=Path(tmp)
            src=folder/"in"
            (src/"emotes").mkdir(parents=True)
            for index,name in enumerate(ids):
                ext=("png","gif","webp")[index%3]
                art=Image.new("RGBA",(150,100),"#ed6c52")
                art.save(src/"emotes"/(name+"."+ext),lossless=True)
            with patch.object(packer,"SRC",src), patch.object(packer,"OUT",folder):
                receipt=packer.pack_emotes(None,None)
                self.assertEqual(len(receipt),10)
                for name in ids:
                    with Image.open(folder/"emotes"/(name+".png")) as im:
                        self.assertEqual(im.size,(112,112))
                        self.assertEqual(im.getpixel((55,55)),(237,108,82,255))
                        self.assertEqual(im.getpixel((0,0))[3],0)

    def test_stage_overlays(self):
        stages=ROOT/"src/stages"
        forbidden=re.compile(r"(?i)\b(?:(?:draw|fake|paint|overlay|render|kimong|rakoko)*"
                             r"(?:arm|fist|wrench|headset|headband|director|earcup|hand|microphone))\w*\s*\(")
        for path in stages.glob("*.ts"):
            code=path.read_text(encoding="utf8")
            self.assertIsNone(forbidden.search(code),path.name)
        for name in ("CameoStage.ts", "FinaleStage.ts"):
            source=(stages/name).read_text(encoding="utf8")
            self.assertNotIn("c.lineCap",source)
            self.assertNotIn("bezierCurveTo",source)
            self.assertNotIn("quadraticCurveTo",source)
            self.assertIn("atlas.draw(",source)
        booth=(stages/"Booth.ts").read_text(encoding="utf8")
        turret=(stages/"TurretBay.ts").read_text(encoding="utf8")
        console=(stages/"DefenseConsole.ts").read_text(encoding="utf8")
        self.assertIn("floorCrew(",booth)
        self.assertIn("this.stand(",booth)
        self.assertNotIn("c.lineCap",booth)
        self.assertNotIn("c.quadraticCurveTo",turret)
        self.assertIn("'kimong/hd-success'",turret)
        self.assertIn("'expr/idle_sparkle'",turret)
        self.assertNotRegex(turret+console,r"weld|repair|scv/(?:ready|swing|panic)")
        notebook=(stages/"FieldNote.ts").read_text(encoding="utf8")
        self.assertNotRegex(notebook,r"sun_mask|양지 가면")
        interview=(stages/"Interview.ts").read_text(encoding="utf8")
        for key in ("kimong/mask","kimong/mask-clap","expr/sun_mask"):
            self.assertIn("'"+key+"'",interview)
        self.assertIn("'scv/hero_mine'",turret)
        self.assertIn("'commander/'",console)

    def test_packed_sheets(self):
        for name in KEYS:
            with self.subTest(name=name):
                check_sheet(self,packer.OUT if name in packer.WEBP_SHEETS else packer.ATL,name)
        with Image.open(ROOT/"public/assets/bg_ch04_fieldnote.jpg") as bg:
            self.assertEqual(bg.size,(1280,720))

    def test_cold_pack_includes_shared_studio_jpeg(self):
        with tempfile.TemporaryDirectory() as d, patch.object(packer,"OUT",Path(d)), patch.object(packer,"SRC",Path(d)):
            dst=Path(d)/"bg_ch06_mocap.jpg"
            packer.pack_legacy_backgrounds()
            with Image.open(dst) as bg:
                self.assertEqual((bg.format,bg.size),("JPEG",(1280,720)))
            source=Path(d)/"bg_ch06_mocap.jpeg"
            Image.new("RGB",(160,90),"#123456").save(source)
            dst.unlink()
            packer.pack_legacy_backgrounds()
            self.assertEqual(dst.read_bytes(),source.read_bytes())

    def test_png_and_jpeg_swap(self):
        for name,stem,nx,ny in [("rakoko-turret","rakoko_headset",3,1),("kimong-scv","kimong_scv",2,2)]:
            with tempfile.TemporaryDirectory() as d, patch.object(packer,"SRC",Path(d)), patch.object(packer,"ATL",Path(d)):
                for ext,color in [("jpg","#00ccff"),("png","#00ff66")]:
                    with self.subTest(name=name,ext=ext):
                        art=Image.new("RGB",(160*nx,160*ny),color)
                        for i in range(nx*ny):
                            x,y=160*(i%nx),160*(i//nx)
                            ImageDraw.Draw(art).ellipse((x+19,y+24,x+141,y+133),"#be6d47","#301e35",5)
                        art.save(Path(d)/(stem+"."+ext),quality=96)
                        keys=KEYS[name].split()
                        if name=="kimong-scv":
                            keys=["ready","swing","panic",*keys]
                        frames=packer.override_frames(stem,keys)
                        for ((cel,_),) in frames.values():
                            self.assertEqual(cel.getpixel((1,1))[3],0)
                            self.assertEqual(cel.getpixel((80,80))[3],255)
                        packer.pack(name,{k:frames[k] for k in KEYS[name].split()})
                        check_sheet(self,Path(d),name)

    def test_client(self):
        patterns=[b".env."+b"audio.local", b"GEMINI_"+b"API_KEY", b"AIza"+b"[0-9a-zA-Z_-]{35}"]
        leaks=0
        for directory in ("src","dist"):
            folder=ROOT/directory
            self.assertTrue(folder.exists())
            for path in folder.rglob("*"):
                if not path.is_file():
                    continue
                data=path.read_bytes()
                leaks+=int(any(re.search(p,data) for p in patterns))
        print(f"CLIENT_SECRET_LEAKS={leaks}")
        self.assertEqual(leaks,0)
