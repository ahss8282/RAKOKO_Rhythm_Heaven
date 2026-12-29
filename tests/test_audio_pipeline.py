"""Offline contract tests. No real API requests, approvals, or environment files."""
import base64
import io
import json
import os
import runpy
import shutil
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import wave
import sys
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts/audio-pipeline'))
import build
import guide
import lyria
import voices
import effects
from align import align
from analyze import analyze
from master import check, check_blackout
from common import bar_frames, beat_frames, track_bpm, track_frames, REMIX_SOURCES_150
from common import BANKS, BARS, BAR, BEAT, PUBLIC, RATE, CUES, digest, ff, save, decode


class AudioTest(unittest.TestCase):
    def setUp(self):
        d = TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.work = Path(d.name)

    def fake_voice(self, rate=24000):
        # A quiet consonant, followed by a much louder vowel after 40 ms.
        t=np.arange(round(rate*.34))/rate
        pcm=np.sin(2*np.pi*950*t)*np.where(t<.04,.06,.4)
        buf=io.BytesIO()
        with wave.open(buf,'wb') as w:
            w.setparams((1,2,rate,0,'NONE','PCM'))
            w.writeframes(np.rint(np.pad(pcm,(int(.12*rate),int(.07*rate)))*32767).astype('<i2').tobytes())
        return buf.getvalue()

    def test_override_priority_sidecar_and_onset(self):
        key='cue_ch07_left'
        fallback=np.zeros((4800,2))
        self.assertIsNone(effects.voice_mix(key,fallback,self.work))
        override=self.work/'voice-overrides'/(key+'.wav')
        override.parent.mkdir()
        override.write_bytes(self.fake_voice(44100))
        self.assertEqual(voices.resolve(key,self.work),override)
        default=effects.voice_mix(key,fallback,self.work)
        self.assertLessEqual(voices.onset_frame(default),240)
        self.assertEqual(default.shape[1],2)
        self.assertLessEqual(len(default),320*48)
        settings={'onsetMs':105,'pitchSemitones':4,'gainDb':-6,'maxDurationMs':215}
        save(override.with_suffix('.json'),settings)
        actual=effects.voice_mix(key,fallback,self.work)
        self.assertLessEqual(len(actual),215*48)
        self.assertGreater(len(actual),.16*RATE)
        self.assertLessEqual(voices.onset_frame(actual),240)
        self.assertLess(actual.std(),.65*default.std())
        peak=np.argmax(abs(np.fft.rfft(actual.mean(axis=1),RATE)))
        self.assertAlmostEqual(peak,950*2**(4/12),delta=12)
        self.assertGreater(actual[:,0].std(),actual[:,1].std())
        save(override.with_suffix('.json'),{'onsetMs':900})
        with self.assertRaises(ValueError):
            voices.process_voice(override,key)
        save(override.with_suffix('.json'),{'gainDb':'broken'})
        with self.assertRaises(ValueError):
            effects.voice_mix(key,fallback,self.work)

    def test_all_cues_accept_overrides_but_only_manifest_takes_can_be_defaults(self):
        defaults=self.work/'voice-defaults'
        overrides=self.work/'voice-overrides'
        defaults.mkdir()
        overrides.mkdir()
        take=self.fake_voice()
        for key in CUES:
            cached=defaults/(key+'.wav')
            cached.write_bytes(take)
            self.assertEqual(voices.resolve(key,self.work),cached if key in voices.MANIFEST else None,key)
            override=overrides/cached.name
            override.write_bytes(take)
            self.assertEqual(voices.resolve(key,self.work),override,key)
        for key,ms in [('hit_ch02_perfect_2',175),('react_ch04_pass',285)]:
            save(overrides/(key+'.json'),{'maxDurationMs':450})
            mixed=effects.voice_mix(key,np.zeros((4800,2)),self.work)
            self.assertLessEqual(len(mixed),48*ms,key)

    def test_tts_interactions_offline(self):
        raw=base64.b64encode(self.fake_voice()).decode()
        requested=[]
        def reply(req,timeout):
            data=json.loads(req.data)
            self.assertEqual(data['model'],'gemini-3.8-flash-tts')
            self.assertTrue(req.full_url.endswith('/v1beta/interactions'))
            prompt=data['input'][0]['content'][0]
            self.assertEqual(prompt['type'],'text')
            requested.append((data['generation_config']['speech_config'][0]['voice'],prompt['text']))
            return io.BytesIO(json.dumps({'steps':[{'type':'model_output','content':[
                {'type':'audio','data':raw}]}]}).encode())
        self.assertEqual({name:spec.text for name,spec in voices.MANIFEST.items()},{
            'react_ch02_phrase_clear':'와!', 'react_ch03_blue':'올 블루!',
            'cue_ch06_walk_call':'걷기!', 'cue_ch06_once_more':'한 번 더!', 'hit_ch06_complete':'보정 완료!',
            'hit_ch07_mine_boom':'와아!', 'hit_ch05_imcha':'잉쨔!', 'hit_ch05_yeongcha':'영차!',
            'hit_ch12_stamp':'반려!', 'hit_ch12_encore':'무사고 일일차! 라바!',
            'cue_ch05_dono_1':'오늘 처음 왔어요!', 'cue_ch05_dono_2_v2':'감기 조심하세요!',
            'cue_ch05_meal':'식사는 하셨나요?', 'cue_ch05_slip_1':'초면인데 뿌뿌 주세요!',
            'cue_ch05_slip_2':'뉴비인데 엠포즈 해주세요!',
            'hit_ch05_cringe_1':'으악!', 'hit_ch05_cringe_2':'양지 싫어!',
            'cue_ch03_west_calm':'서부네요!', 'cue_ch03_east_calm':'동부네요!',
            'cue_ch03_climb_dragon':'용띠는?',
            'cue_ch03_climb_tiger':'호랑이띠는?', 'react_ch03_boarded':'서부 탑승!',
            'react_bongpang_complete':'포장 완료!', 'react_bongpang_college':'대학 가자!',
            'react_ch10_giteuk':'기특해!', 'cue_ch11_vibrato':'고음!'
        })
        self.assertEqual({k for k,s in voices.MANIFEST.items() if s.choir},
                         {'react_ch02_phrase_clear','react_ch03_blue','hit_ch07_mine_boom','react_ch10_giteuk'})
        self.assertTrue(set(voices.MANIFEST)<=set(CUES))
        with (patch.object(voices,'api_key',return_value='offline'),patch.object(voices,'urlopen',side_effect=reply),
              patch.object(voices.time,'sleep')):
            voices.generate_defaults(self.work)
            voices.generate_defaults(self.work)
        self.assertEqual(requested,[('Kore' if s.voice=='CLOVA' else s.voice,s.text) for s in voices.MANIFEST.values()])
        for name,spec in voices.MANIFEST.items():
            path=voices.resolve(name,self.work)
            with wave.open(str(path)) as w:
                self.assertEqual((w.getnchannels(),w.getframerate()),(2,RATE))
            speech=voices.process_voice(path,name)
            self.assertLessEqual(voices.onset_frame(speech),5*48,name)
            self.assertLessEqual(len(speech),48*spec.ms,name)
            if spec.choir:
                self.assertFalse(np.array_equal(speech[:,0],speech[:,1]))
                spectrum=abs(np.fft.rfft(speech.mean(axis=1),RATE))
                for st in (2,3,5):
                    hz=round(950*2**(st/12))
                    self.assertGreater(spectrum[hz-10:hz+10].max(),spectrum.max()*.2)
        effects.build_cues(self.work/'cues',voice_root=self.work)
        self.assertEqual(len(list((self.work/'cues').glob('*.wav'))),len(CUES))
        for name,spec in voices.MANIFEST.items():
            mixed=decode(self.work/'cues'/(name+'.wav'))
            self.assertLessEqual(voices.onset_frame(mixed),240,name)
            self.assertLessEqual(len(mixed),spec.ms*48,name)

    def test_ch06_tts_only_requests_the_new_prompt_and_preserves_the_cache(self):
        folder=self.work/'voice-defaults'
        folder.mkdir()
        for key in ('cue_ch06_walk_call','hit_ch06_complete','hit_ch12_stamp'):
            (folder/(key+'.wav')).write_bytes(self.fake_voice())
        before={p:(p.stat().st_mtime_ns,digest(p)) for p in folder.glob('*')}
        key='cue_ch06_once_more'
        self.assertIsNone(voices.resolve(key,self.work))
        fallback=effects.studio()[key]
        self.assertLessEqual(len(fallback),350*48)
        self.assertLessEqual(voices.onset_frame(fallback),240)
        with patch.object(voices,'synthesize',return_value=self.fake_voice()) as tts, patch.object(voices.time,'sleep'):
            for _ in range(2):
                voices.generate_defaults(self.work,only=set(BANKS['ch06']))
        tts.assert_called_once_with(voices.VoiceCue('Charon','한 번 더!',350))
        self.assertEqual(before,{p:(p.stat().st_mtime_ns,digest(p)) for p in before})
        mixed=effects.voice_mix(key,fallback,self.work)
        self.assertLessEqual(len(mixed),350*48)
        self.assertLessEqual(voices.onset_frame(mixed),240)

    def test_tts_bad_response_and_fixture_guard(self):
        with patch.object(voices,'api_key',return_value='offline'),patch.object(voices,'urlopen',return_value=io.BytesIO(b'{}')):
            with self.assertRaises(ValueError):
                voices.generate_defaults(self.work)
        self.assertFalse(list((self.work/'voice-defaults').glob('*.wav')))
        with self.assertRaises(ValueError):
            build.build('fixture',False,self.work,['ch01'],publish_remix1=True)
        live=self.work/'live/remix-1'
        live.mkdir(parents=True)
        (live/'main.wav').write_bytes(b'keep')
        save(live/'audio_provenance.json',{'provider':'lyria4'})
        with patch.object(build,'PUBLIC',live.parent),self.assertRaises(ValueError):
            build.build('fixture',False,self.work,['remix-1'],publish_remix1=True)
        self.assertEqual((live/'main.wav').read_bytes(),b'keep')

    def test_exports(self):
        self.assertEqual(BARS, {'ch01':16,'ch02':32,'ch04':24,'ch06':24,'ch07':24,'m1-transition':28,'remix-1':32,
                                'ch05':24,'ch03':24,'sebae':24,'remix-2':32,'final-remix':112,
                                'bongpang':24,'ch10':24,'ch11':24,'signoff':24})
        for track, bars in BARS.items():
            self.assertEqual(track_bpm(track),180 if track=='ch10' else 150)
            self.assertEqual(beat_frames(track)*track_bpm(track),RATE*60)
            folder = PUBLIC / track
            manifest = json.loads((folder / 'manifest.json').read_text())
            tempo = json.loads((folder / 'tempoMap.json').read_text())
            self.assertEqual(tempo, {'ppq':480,'segments':[{'beat':0,'bpm':track_bpm(track)}]})
            self.assertEqual(manifest['bars'], bars)
            self.assertEqual(manifest['sampleRate'], RATE)
            expected=BANKS.get(track,BANKS['ch02']+BANKS['ch06'])
            if track=='final-remix':
                ids=('ch01','ch02','ch06','ch04','ch07','ch05','ch03','sebae','bongpang','ch10','ch11','signoff')
                expected=[key for name in ids for key in BANKS[name]]
                expected.extend(['sfx_ch12_crt_off','cue_ch12_mic_click','hit_ch12_encore'])
            if track in ('remix-1','remix-2'):
                members=('ch01','ch02','ch06','ch04') if track=='remix-1' else ('ch07','ch05','ch03','sebae')
                expected=[key for name in members for key in BANKS[name]]
                self.assertEqual(manifest['key'],'D Major / B Minor')
                self.assertEqual(manifest['practiceBars'],0)
                self.assertFalse((folder/'practice.wav').exists())
            self.assertEqual(manifest['cues'], expected)
            self.assertEqual(manifest['practiceCues'], [] if track in ('m1-transition',*build.MEDLEYS) else BANKS['ui'])
            exports={'main.wav':bars,'main.ogg':bars}
            if track not in build.MEDLEYS:
                exports['practice.wav']=4
            self.assertEqual(set(manifest['files']),set(exports))
            for name,n in exports.items():
                self.assertEqual(len(decode(folder/name)), bar_frames(track)*n)
                record = manifest['files'][name]
                self.assertEqual(record['frames'],bar_frames(track)*n)
                self.assertEqual(record['sha256'],digest(folder/name))
                self.assertLessEqual(abs(record['LUFS_I']+16),1)
                self.assertLessEqual(record['dBTP'],-1.5)
            self.assertAlmostEqual(analyze(folder/'main.wav',track_bpm(track))['bpm'], track_bpm(track), delta=.2)
        self.assertEqual(len(set(digest(PUBLIC/'cues'/(k+'.wav')) for k in CUES)),len(CUES))
        pitches=[]
        spoken_dings=0
        for key in CUES:
            with wave.open(str(PUBLIC/'cues'/(key+'.wav'))) as w:
                self.assertEqual(w.getframerate(), RATE)
                self.assertGreater(w.getnframes(), 2400)
                pcm=np.frombuffer(w.readframes(w.getnframes()),'<i2').reshape(-1,2).mean(axis=1)
            if voices.resolve(key):
                spoken_dings+=int('ding_' in key)
                speech=decode(PUBLIC/'cues'/(key+'.wav'))
                self.assertLessEqual(voices.onset_frame(speech),240,key)
                self.assertLessEqual(len(speech),48*voices.sidecar(voices.resolve(key),key)['maxDurationMs'])
                continue
            hz=np.fft.rfftfreq(len(pcm),1/RATE)
            power=abs(np.fft.rfft(pcm))**2
            self.assertGreater(power[(hz>=800)&(hz<=4000)].sum()/power.sum(),.08,key)
            if 'ding_' in key:
                pitches.append(hz[power.argmax()])
        self.assertEqual(len(pitches)+spoken_dings,2)
        self.assertEqual(pitches,sorted(set(pitches)))
        self.assertTrue(all(490<pitch<750 for pitch in pitches))

    def test_guide_preview_cannot_replace_restored_live_masters(self):
        for track in ('ch04','ch07','sebae'):
            with self.subTest(track=track), self.assertRaises(ValueError):
                build.guard_previews([track], provider='guide')

    def test_m5_previews_fail_closed_before_rendering(self):
        root=self.work/'public'
        allowed=['bongpang','ch10','ch11','signoff']
        self.assertEqual(build.PREVIEW_TRACKS,set(allowed))
        folder=root/'ch11'
        folder.mkdir(parents=True)
        (folder/'main.wav').write_bytes(b'live')
        with patch.object(build,'PUBLIC',root), patch.object(guide,'prepare') as prepare:
            for tracks in (None, [], ['ch11'], *([*allowed,t] for t in BARS if t not in allowed)):
                with self.assertRaises(ValueError):
                    build.build('fixture',False,self.work,tracks,publish_preview=True)
            for provider in ('lyria4','cached','local-splice',None):
                save(folder/'audio_provenance.json',dict(provider=provider))
                with self.assertRaises(ValueError):
                    build.build('fixture',False,self.work,allowed,publish_preview=True)
            prepare.assert_not_called()
            self.assertEqual((folder/'main.wav').read_bytes(),b'live')
            for provider in ('fixture','guide'):
                save(folder/'audio_provenance.json',dict(provider=provider))
                build.guard_previews(allowed)

    def test_packed_sfx_matches_individual_cues(self):
        self.assert_packed_sfx(PUBLIC)

    def assert_packed_sfx(self, root):
        index=json.loads((root/'sfx-manifest.json').read_text())
        self.assertEqual(index['sha256'],digest(root/'sfx.wav'))
        self.assertEqual(list(index['cues']),CUES)
        with wave.open(str(root/'sfx.wav')) as bank:
            self.assertEqual(bank.getparams()[:3],(2,2,RATE))
            for key,item in index['cues'].items():
                with wave.open(str(root/'cues'/(key+'.wav'))) as cue:
                    self.assertEqual(item,dict(startFrame=bank.tell(),frames=cue.getnframes()))
                    self.assertEqual(bank.readframes(item['frames']),cue.readframes(item['frames']),key)
            self.assertEqual(bank.tell(),bank.getnframes())

    def test_part3_positive_answers_and_offline_takes(self):
        dry=effects.part3(self.work)
        again=effects.part3(self.work)
        for name,pcm in dry.items():
            np.testing.assert_array_equal(pcm,again[name])
            self.assertLessEqual(voices.onset_frame(pcm),240,name)
        for name in ('react_bongpang_complete','react_bongpang_college','react_ch10_giteuk','cue_ch11_vibrato'):
            self.assertIsNone(voices.resolve(name,self.work))
            self.assertLessEqual(len(dry[name]),48*voices.MANIFEST[name].ms)
        def fundamental(key):
            pcm=dry[key].mean(axis=1)
            power=abs(np.fft.rfft(pcm[48*65:48*130],RATE))
            return power[400:1520].argmax()+400
        tones=[fundamental('hit_ch11_'+part) for part in ('me','e','high')]
        self.assertTrue(tones[0]<tones[1]<tones[2],tones)
        # The launch button resolves upward to an octave A, even on the lookalike.
        launch=dry['hit_ch10_launch'].mean(axis=1)
        tail=abs(np.fft.rfft(launch[48*204:],RATE))
        self.assertGreater(tail[1720:1800].max(),tail[:880].max())

    def test_bongpang_placements_and_lids_resolve_up(self):
        for name,initial,final in [('figure',587,880),('phone',740,1175),('bottle',880,1480),
                                   ('carton',587,1175),('case',740,1480),('crate',880,1760)]:
            key='hit_bongpang_'+name
            if voices.resolve(key):
                continue
            pcm=decode(PUBLIC/'cues'/(key+'.wav')).mean(axis=1)
            for start,hz in [(10,initial),(115,final)]:
                section=pcm[start*48:(start+30)*48]
                spectrum=abs(np.fft.rfft(section*np.hanning(len(section)),RATE))
                self.assertAlmostEqual(spectrum.argmax(),hz,delta=6,msg=key)

    def test_bongpang_only_reuses_installed_pcm_and_limits_live_requests(self):
        live=self.work/'installed'
        shutil.copytree(PUBLIC/'cues',live/'cues')
        selected=set(BANKS['bongpang'])
        with patch.object(voices,'synthesize',return_value=self.fake_voice()) as tts, patch.object(voices.time,'sleep'):
            voices.generate_defaults(self.work,only=selected)
            voices.generate_defaults(self.work,only=selected)
        self.assertEqual(tts.call_count,2)
        self.assertEqual({p.stem for p in (self.work/'voice-defaults').glob('*.wav')},
                         {'react_bongpang_complete','react_bongpang_college'})
        # Use a different, valid installed take to catch unintended regeneration.
        survivor=live/'cues/hit_ch12_stamp.wav'
        shutil.copyfile(self.work/'voice-defaults/react_bongpang_college.wav',survivor)
        old=digest(survivor)
        with (patch.object(build,'PUBLIC',live),
              patch.object(build,'build_cues',side_effect=lambda dst,only: effects.build_cues(dst,self.work,only=only))):
            build.publish_effects(self.work,['bongpang'])
        self.assertEqual(digest(survivor),old)
        self.assertEqual({p.stem for p in (self.work/'cues').glob('*.wav')},selected)
        # A scoped TTS publish replaces only the selected files, but must
        # still index the entire installed bank, in order, sample for sample.
        self.assert_packed_sfx(live)

    def test_part3_arrangements(self):
        for track in build.PART3:
            sketch=self.work/(track+'-guide.wav')
            guide.arrange(track,sketch)
            receipt=json.loads((PUBLIC/track/'audio_provenance.json').read_text())
            self.assertEqual(digest(sketch),receipt['guide_sha256'])
            self.assertIn("lyrics",lyria.DIRECTION[track])
            self.assertAlmostEqual(analyze(sketch,track_bpm(track))['bpm'],track_bpm(track),delta=.1)
            loop=decode(PUBLIC/track/'practice.wav')
            self.assertEqual(loop.shape,(4*bar_frames(track),2))
            self.assertLess(abs(loop[0]-loop[-1]).max(),.001)
            main=decode(PUBLIC/track/'main.wav')
            self.assertGreater(np.corrcoef(loop.ravel(),main[:len(loop)].ravel())[0,1],.98)
            if track=='signoff':
                self.assertLess(abs(main[92*BEAT+240:95*BEAT-240]).max(),.001)
                self.assertGreater(abs(main[95*BEAT:]).max(),.04)

    def test_only_two_missing_fortune_takes(self):
        selected=set(BANKS['ch03'])
        folder=self.work/'voice-defaults'
        folder.mkdir()
        for name in ['cue_ch03_climb_dragon','cue_ch03_climb_tiger','react_ch03_blue','react_ch03_boarded','cue_ch03_rat_e']:
            (folder/(name+'.wav')).write_bytes(self.fake_voice())
        before={p:digest(p) for p in folder.glob('*')}
        with patch.object(voices,'synthesize',return_value=self.fake_voice()) as tts, patch.object(voices.time,'sleep'):
            voices.generate_defaults(self.work,only=selected)
            voices.generate_defaults(self.work,only=selected)
        self.assertEqual([c.args[0].text for c in tts.call_args_list],['서부네요!','동부네요!'])
        self.assertEqual(before,{p:digest(p) for p in before})
        for key in voices.CALM:
            voice=voices.process_voice(voices.resolve(key,self.work),key)
            self.assertTrue(600*48<=len(voice)<=640*48)
            self.assertLessEqual(voices.onset_frame(voice),240)

    def test_wave1_offline_and_scoped_tts(self):
        selected=set(BANKS['ch05']+BANKS['ch03'])
        new=set(voices.CALM) | {'cue_ch03_climb_dragon','cue_ch03_climb_tiger','react_ch03_boarded','cue_ch05_dono_2_v2','cue_ch05_meal',
                                           'hit_ch05_cringe_1','hit_ch05_cringe_2'}
        self.assertEqual(len(new),9)
        self.assertTrue(new <= selected)
        a,b=effects.part2(self.work),effects.part2(self.work)
        for key in new:
            spec=voices.MANIFEST[key]
            np.testing.assert_array_equal(a[key],b[key])
            self.assertLessEqual(len(a[key]),spec.ms*48)
            self.assertGreaterEqual(len(a[key]),(spec.ms-30)*48)
            if '_ch03_' in key:
                self.assertEqual(spec.voice,'Kore')
                if key in voices.CALM:
                    self.assertEqual(spec.ms,640)
                    self.assertEqual(len(a[key]),620*48)
                else:
                    self.assertTrue(460<=spec.ms<=560)
        with wave.open(str(PUBLIC/'cues/sfx_demo_click.wav')) as click:
            self.assertTrue(50*48<=click.getnframes()<=80*48)
        folder=self.work/'voice-defaults'
        folder.mkdir()
        old=(selected & voices.MANIFEST.keys())-new | {'cue_ch05_dono_2','cue_ch05_pose','hit_ch12_stamp'}
        for key in old:
            (folder/(key+'.wav')).write_bytes(self.fake_voice())
        before={path:digest(path) for path in folder.glob('*.wav')}
        with patch.object(voices,'synthesize',return_value=self.fake_voice()) as tts, patch.object(voices.time,'sleep'):
            voices.generate_defaults(self.work,only=selected)
            voices.generate_defaults(self.work,only=selected)
        self.assertEqual(tts.call_count,len(new))
        self.assertEqual({p.stem for p in folder.glob('*.wav')},new|old)
        self.assertEqual({path:digest(path) for path in before},before)
        live=self.work/'installed'
        shutil.copytree(PUBLIC/'cues',live/'cues')
        other={p:digest(p) for p in (live/'cues').glob('*.wav') if p.stem not in selected}
        with (patch.object(build,'PUBLIC',live),
              patch.object(build,'build_cues',side_effect=lambda dst,only: effects.build_cues(dst,self.work,only=only))):
            build.publish_effects(self.work,['ch05','ch03'])
        self.assertEqual({p:digest(p) for p in other},other)
        self.assert_packed_sfx(live)

    def test_m4_donation_cadence_and_voice_switch(self):
        dry=effects.part2(self.work)
        folder=self.work/'voice-defaults'
        folder.mkdir()
        names=BANKS['ch05'][:5]
        for key,ms in zip(names,[720,720,720,740,780],strict=True):
            spec=voices.MANIFEST[key]
            self.assertEqual((spec.voice,spec.ms),('CLOVA',ms))
            self.assertGreater(len(dry[key]),(ms-30)*48)
            (folder/(key+'.wav')).write_bytes(self.fake_voice())
        wet=effects.part2(self.work)
        for key in names:
            self.assertLess(len(wet[key]),240*48)
            self.assertTrue(np.array_equal(dry[key][:4800],wet[key][:4800]))
            mixed=effects.voice_mix(key,wet[key],self.work)
            self.assertGreater(len(mixed),len(wet[key]))
            self.assertGreater(abs(mixed[12000:]).max(),.01)

    def test_eastern_stamp_holds_low_e_through_the_tail(self):
        # Measure the published sound in overlapping windows spanning the old drop at 71 ms.
        stamp=decode(PUBLIC/'cues/hit_ch03_blue.wav').mean(axis=1)
        self.assertLess(len(stamp),.2*RATE)
        for start in range(0,121,15):
            window=stamp[start*48:(start+30)*48]
            spectrum=abs(np.fft.rfft(window*np.hanning(len(window)),RATE))
            self.assertAlmostEqual(spectrum.argmax(),effects.E/2,delta=3,msg=start)
            self.assertGreater(spectrum[round(effects.E)],.25*spectrum.max())
        west=decode(PUBLIC/'cues/hit_ch03_cheer.wav').mean(axis=1)
        self.assertGreater(abs(np.fft.rfft(west[:1440],RATE)).argmax(),effects.E)

    def test_blue_cheer_replaces_offline_chirp_with_choir(self):
        name='react_ch03_blue'
        self.assertIn(name,BANKS['ch03'])
        self.assertEqual(voices.MANIFEST[name],voices.VoiceCue('Puck','올 블루!',360,True))
        fallback=effects.part2(self.work)[name]
        self.assertIsNone(effects.voice_mix(name,fallback,self.work))
        self.assertGreater(abs(fallback[220*48:]).max(),.01)
        self.assertLessEqual(len(fallback),360*48)
        folder=self.work/'voice-defaults'
        folder.mkdir()
        (folder/(name+'.wav')).write_bytes(self.fake_voice())
        shimmer=effects.part2(self.work)[name]
        self.assertLess(len(shimmer),len(fallback))
        self.assertTrue(np.array_equal(shimmer[:40*48],fallback[:40*48]))
        mixed=effects.voice_mix(name,shimmer,self.work)
        self.assertLessEqual(voices.onset_frame(mixed),240)
        self.assertLessEqual(len(mixed),360*48)
        self.assertGreater(abs(mixed[len(shimmer):]).max(),.01)

    def test_decoded_masters(self):
        for track,bars in BARS.items():
            for name,n in (('main.wav',bars), ('practice.wav',4), ('main.ogg',bars)):
                if track in build.MEDLEYS and name=='practice.wav':
                    continue
                path=PUBLIC/track/name
                source=ff('-i',path,'-t','0.01','-f','null','-').stderr.decode(errors='replace')
                self.assertIn('48000 Hz, stereo',source.split('Stream mapping:')[0])
                report=check(path,n*bar_frames(track))
                self.assertLessEqual(abs(report['LUFS_I']+16),1)
                self.assertLessEqual(report['dBTP'],-1.5)

    def test_original_set_masters(self):
        for track,sha in [('remix-1','80806a57b1eeab3ef6184d3c381977546e7de035f91934d3e4ec9ac2a4376d68'),
                          ('remix-2','685b6be90d309f220b7ea14c9ee036c52f0618e61efda343029b4bffea8b2018')]:
            folder=PUBLIC/track
            receipt=json.loads((folder/'audio_provenance.json').read_text())
            self.assertEqual((receipt['provider'],receipt['model'],receipt['track']),('lyria4','lyria-4',track))
            self.assertEqual(digest(folder/'main.wav'),sha)
            self.assertEqual(track_frames(track),2457600)

    def test_source_fallback_and_fail_closed_on_invalid_archive(self):
        with patch.object(guide,'REMIX_SOURCES_150',self.work/'remix-sources-150'):
            with self.assertRaisesRegex(ValueError,'150 BPM master'):
                guide.medley_source('ch10')
            for track in ('ch04','ch07','sebae'):
                self.assertEqual(guide.medley_source(track)[0], PUBLIC/track/'main.wav')
            live=PUBLIC/'ch01'
            self.assertEqual(guide.medley_source('ch01')[0],live/'main.wav')
            frozen=self.work/'remix-sources-150/ch01'
            frozen.mkdir(parents=True)
            for name in ('main.wav','manifest.json','audio_provenance.json'):
                shutil.copyfile(live/name,frozen/name)
            self.assertEqual(guide.medley_source('ch01')[0],frozen/'main.wav')
            for file in ('manifest.json','audio_provenance.json'):
                data=json.loads((live/file).read_text())
                if file=='manifest.json':
                    data['files']['main.wav']['sha256']='bad'
                else:
                    data['analysis']['bpm']=160
                save(frozen/file,data)
                with self.assertRaisesRegex(ValueError,'master mismatch'):
                    guide.medley_source('ch01')
                shutil.copyfile(live/file,frozen/file)

    def test_final_remix_grid_and_blackout(self):
        folder=PUBLIC/'final-remix'
        original=self.work/'final-remix-guide.wav'
        edit=guide.arrange('final-remix',original)
        receipt=json.loads((folder/'audio_provenance.json').read_text(encoding='utf8'))
        studio,_=guide.medley_source('ch06',preview=True)
        self.assertEqual(edit['sources']['ch06'],digest(studio))
        self.assertEqual(edit['edits'][2],dict(track='ch06',sourceFrame=4*BAR,startFrame=16*BAR,frames=8*BAR))
        # Exclude only the crash and reversed pickup at the edges of the eight-bar slice.
        source=decode(studio)[4*BAR+BEAT:12*BAR-BEAT]
        actual=decode(original)[16*BAR+BEAT:24*BAR-BEAT]
        self.assertGreater(np.corrcoef(source.ravel(),actual.ravel())[0,1],.99999)
        if json.loads((studio.parent/'audio_provenance.json').read_text())['provider']=='synthetic':
            with self.assertRaisesRegex(ValueError,'live master mismatch'):
                guide.medley_source('ch06')
        else:
            self.assertEqual(digest(original),receipt['guide_sha256'])
        self.assertAlmostEqual(analyze(original)['bpm'],150,delta=.1)
        self.assertFalse((folder/'practice.wav').exists())
        for path in (original,folder/'main.wav',folder/'main.ogg'):
            data=decode(path)
            self.assertEqual(data.shape,(8601600,2))
            self.assertEqual(abs(data[432*BEAT:436*BEAT]).max(),0,path.name)
            self.assertGreater(abs(data[431*BEAT:432*BEAT]).max(),.01)
            for b in range(436,448):
                self.assertGreater(abs(data[b*BEAT:(b+1)*BEAT]).max(),.02)
            check_blackout(path)
        self.assertEqual(check(folder/'main.wav',8601600)['LUFS_I'],-16.0)

    def test_final_chunks_are_exact_master_pcm(self):
        folder=PUBLIC/'final-remix'
        chunks=json.loads((folder/'manifest.json').read_text())['chunks']
        self.assertEqual(len(chunks),14)
        with wave.open(str(folder/'main.wav')) as master:
            for i,chunk in enumerate(chunks):
                self.assertEqual(chunk['startFrame'],i*614400)
                self.assertEqual(chunk['file'],f'chunk-{i:02d}.wav')
                path=folder/chunk['file']
                self.assertEqual(digest(path),chunk['sha256'])
                with wave.open(str(path)) as wav:
                    self.assertEqual(wav.getparams()[:4],(2,2,48000,614400))
                    self.assertEqual(chunk['frames'],wav.getnframes())
                    self.assertTrue(wav.readframes(614400)==master.readframes(614400))
            self.assertEqual(master.readframes(1),b'')

    def test_qa_transition_uses_the_complete_studio_pcm(self):
        splice=json.loads((PUBLIC/'m1-transition/audio_provenance.json').read_text(encoding='utf8'))
        sources=[guide.medley_source(t)[0] for t in ('ch02','ch06')]
        self.assertEqual(splice['sources'],[digest(path) for path in sources])
        self.assertEqual(splice['cut_frame'],4*BAR)
        np.testing.assert_array_equal(decode(PUBLIC/'m1-transition/main.wav')[4*BAR:],decode(sources[1]))

    def test_final_remix_live_receipt(self):
        receipt=json.loads((PUBLIC/'final-remix/audio_provenance.json').read_text(encoding='utf8'))
        self.assertEqual((receipt['provider'],receipt['model'],receipt['track']),('lyria4-medley','lyria-4','final-remix'))
        ids=['ch01','ch02','ch06','ch04','ch07','ch05','ch03','sebae','bongpang','ch10','ch11','signoff']
        sources={t:guide.medley_source(t,preview=True)[0] for t in ids}
        for track in ('ch04','ch07','sebae','ch10'):
            self.assertEqual(sources[track],REMIX_SOURCES_150/track/'main.wav')
            self.assertEqual(digest(sources[track]) == digest(PUBLIC/track/'main.wav'), track != 'ch10', track)
        expected={t:digest(p) for t,p in sources.items()}
        # Until the paid run, the deployed FINAL still contains the previous live take.
        if json.loads((sources['ch06'].parent/'audio_provenance.json').read_text())['provider']=='synthetic':
            self.assertEqual(receipt['guide_sha256'],'70e85ae78e96b9165420c285991102175c810100e279293e1b7f3d17ab843590')
            expected['ch06']='e32af158644d6a073bc136356eb8a4bd02e622b87b8909131ceec3ab32bb5c92'
            self.assertEqual(digest(PUBLIC/'final-remix/main.wav'),
                             'ce6929d2388621849b788dba3b81380e2da947a9abb6e506d541c5021d235a0b')
            sources['ch06']=build.ROOT/'.work/m7-ch06-archive/main.wav'
        self.assertEqual(receipt['sources'],expected)
        self.assertEqual(receipt['bpm'],150)
        self.assertEqual(receipt['closing'],dict(blackout=432,click=435,cover=436))
        master=decode(PUBLIC/'final-remix/main.wav')
        for i,track in enumerate(ids+['ch01','signoff']):
            edit=receipt['edits'][i]
            self.assertEqual(edit['track'],track)
            self.assertEqual(edit['startFrame'],i*8*BAR)
            self.assertEqual(edit['sourceFrame']%BAR,0)
            if track=='ch06' and not sources[track].exists():
                # Fresh installs have no local M7 archive. The exact FINAL WAV is pinned above.
                continue
            # Between crossfades the audio must be the claimed source master.
            offset=edit['sourceFrame']+BAR
            source=decode(sources[track])[offset:offset+2*BAR]
            at=edit['startFrame']+BAR
            self.assertGreater(np.corrcoef(source.ravel(),master[at:at+2*BAR].ravel())[0,1],.999)
        with patch.object(lyria,'urlopen') as api, self.assertRaisesRegex(ValueError,'offline'):
            lyria.generate(None,'final-remix')
        api.assert_not_called()

    def test_live_arrangements_and_loops(self):
        for name in ('ch01','ch04','ch07','sebae','ch10'):
            folder=PUBLIC/name
            meta=json.loads((folder/'manifest.json').read_text())
            receipt=json.loads((folder/'audio_provenance.json').read_text())
            self.assertEqual((meta['key'],meta['practiceBars']),('D Major',4))
            bpm=track_bpm(name)
            if receipt['provider']=='guide':
                self.assertIn(name,build.PILOTS)
                self.assertFalse(receipt['approved'])
                self.assertEqual(receipt['bpm'],bpm)
                self.assertEqual(receipt['guide_sha256'],digest(build.AUDIO/'guides'/f'{name}-guide.wav'))
            else:
                self.assertEqual((receipt['provider'],receipt['model'],receipt['track']),('lyria4','lyria-4',name))
                self.assertIn('D Major',receipt['prompt'])
                self.assertIn(f'{bpm} BPM',receipt['prompt'])
                self.assertTrue(receipt['interaction_id'])
                self.assertAlmostEqual(receipt['analysis']['bpm'],bpm,delta=bpm*.025)
            self.assertEqual(meta['files']['main.wav']['frames'],track_frames(name))
            loop=decode(folder/'practice.wav')
            self.assertEqual(loop.shape,(4*bar_frames(name),2))
            self.assertLess(abs(loop[0]-loop[-1]).max(),.001)
            self.assertGreater(np.corrcoef(loop.ravel(),decode(folder/'main.wav')[:len(loop)].ravel())[0,1],.98)

    def test_studio_march_and_stop_hits(self):
        with patch.object(guide,'studio_bar',wraps=guide.studio_bar) as bars:
            guide.prepare(self.work,['ch06'])
        chords='D G Bm A D Em G A Bm F#m G A D G Em A Bm G Em A D G A D'
        self.assertEqual([c.args[4] for c in bars.call_args_list],chords.split())
        events=[]
        for call in bars.call_args_list:
            guide.studio_bar(lambda *e: events.append(e),*call.args[1:])
        self.assertTrue(all(e[0]==int(e[0]) for e in events))
        self.assertEqual([e[0] for e in events if e[1]=='march_kick'],list(range(96)))
        self.assertEqual([e[0] for e in events if e[1]=='snare'],[i for i in range(1,96,2) if i%16 not in (9,11)])
        self.assertEqual({e[0] for e in events if e[-1]=='horn'},
                         {i for i in range(96) if i%16 in (2,14)} | {38,86})
        for beat in range(96):
            if 8<=beat%16<=11:
                notes=[e for e in events if e[0]==beat]
                self.assertEqual(len(notes),2)
                self.assertEqual(notes[1][-1],'round')
        sketch=self.work/'ch06-guide.wav'
        self.assertEqual(list(self.work.glob('*-guide.wav')),[sketch])
        self.assertAlmostEqual(analyze(sketch)['bpm'],150,delta=.1)
        self.assertEqual(len(decode(sketch)),24*BAR)
        self.assertEqual(digest(sketch),json.loads((PUBLIC/'ch06/audio_provenance.json').read_text())['guide_sha256'])
        self.assertIn('No syncopated bass',lyria.DIRECTION['ch06'])

    def test_m2_guide_downbeats(self):
        tracks=['ch01','ch04','ch07','sebae','ch10']
        guide.prepare(self.work,tracks)
        for track in tracks:
            sketch=self.work/(track+'-guide.wav')
            analysis=analyze(sketch,track_bpm(track))
            self.assertAlmostEqual(analysis['bpm'],track_bpm(track),delta=.1)
            # In particular, the journal's strong eighth-note shaker must
            # never displace the downbeat onto the offbeat.
            self.assertLess(abs(analysis['onsetFrame']),RATE*.006,track)
            self.assertEqual(decode(sketch).shape,(track_frames(track),2))
        self.assertEqual(len(list(self.work.glob('*-guide.wav'))),len(tracks))

    def test_all_banks_attack_and_separation(self):
        hashes=set()
        self.assertEqual(len(set(CUES)),len(CUES))
        peaks=[]
        for key in CUES:
            path=PUBLIC/'cues'/(key+'.wav')
            hashes.add(digest(path))
            with wave.open(str(path)) as w:
                self.assertEqual((w.getnchannels(),w.getframerate()),(2,48000))
                x=np.frombuffer(w.readframes(w.getnframes()),'<i2').reshape(-1,2).astype(float)
            self.assertLessEqual(abs(x).max(),.73*32768,key)
            if voices.resolve(key):
                self.assertLessEqual(voices.onset_frame(x/32768),240,key)
                continue
            peak=max(abs(x).max(axis=1).argmax(),np.convolve((x**2).mean(axis=1),np.ones(48),'valid').argmax())
            self.assertLessEqual(peak,6*48,key)
            peaks.append(peak)
            if key in ('hit_ch07_left','hit_ch07_right','cue_ch07_left','cue_ch07_right'):
                self.assertEqual(np.argmax((x**2).mean(axis=0)),int(key.endswith('right')))
        self.assertEqual(len(hashes),len(CUES))
        print(f'{len(hashes)} distinct one-shots, latest transient {max(peaks)} frames ({max(peaks)/48:.3f} ms)')

    def test_attack_alignment_and_tuning(self):
        targets={'cue_ch01_tick_1':587,'cue_ch01_tick_2':740,'cue_ch01_tick_3':880,
                 'cue_ch07_left':880,'cue_ch07_right':294,
                 'cue_ch02_bell_1':494,'cue_ch02_bell_2':587,'cue_ch02_onyx':740,
                 'hit_ch02_perfect_1':659,'hit_ch02_perfect_2':988,
                 'cue_ch06_ding_1':494,'cue_ch06_ding_2':587}
        for key,hz in {**targets,'cue_ch02_shy':1175}.items():
            x=decode(PUBLIC/'cues'/(key+'.wav'))
            if voices.resolve(key):
                self.assertLessEqual(voices.onset_frame(x),240)
                continue
            energy=np.mean(x**2,axis=1)
            peak=np.argmax(np.convolve(energy,np.ones(48),'valid'))/48
            self.assertLessEqual(peak,5,key)
            spectrum=abs(np.fft.rfft(x.mean(axis=1),RATE))
            self.assertAlmostEqual(spectrum.argmax(),hz,delta=3,msg=key)
            if key.endswith('shy'):
                self.assertAlmostEqual(abs(np.fft.rfft(x[:2200].mean(axis=1),RATE)).argmax(),880,delta=5)

    def test_calibration_attacks_and_walk_call(self):
        ms=RATE//1000
        for key in BANKS['ch06']:
            x=decode(PUBLIC/'cues'/(key+'.wav'))
            if voices.resolve(key):
                self.assertLessEqual(voices.onset_frame(x),240)
                continue
            self.assertLessEqual(abs(x).max(axis=1).argmax(),5*ms,key)
            energy=np.convolve(np.mean(x**2,axis=1),np.ones(ms),'valid')
            self.assertLessEqual(energy.argmax(),5*ms,key)
        call=decode(PUBLIC/'cues/cue_ch06_walk_call.wav')
        if voices.resolve('cue_ch06_walk_call'):
            self.assertLessEqual(len(call),320*ms)
        else:
            self.check_walk_tones(call,ms)
        for effect,hit in [('npose','npose'),('done','complete')]:
            auto=decode(PUBLIC/'cues'/('cue_ch06_auto_'+effect+'.wav'))
            player=decode(PUBLIC/'cues'/('hit_ch06_'+hit+'.wav'))
            self.assertLess(np.mean(auto**2),np.mean(player[:7680]**2))

    def test_studio_walking_clarity(self):
        # Reuse the studio audit's centered spectral flux and lag measurements.
        audit=runpy.run_path(str(Path(__file__).resolve().parents[1]/'scripts/ch03-sync-audit.py'))
        calls,taps=audit['timeline']()
        self.assertEqual(len(taps),36)
        self.assertEqual([b for b,name in calls.items() if name=='cue_ch06_once_more'],[35,83])
        self.assertEqual([b for b,name in calls.items() if name=='cue_ch06_walk_call'],[4,20,39,52,68,87])
        for name in ('main.wav','main.ogg','practice.wav'):
            x=decode(PUBLIC/'ch06'/name).astype(float).mean(axis=1)
            metrics=audit['measure'](x)
            grid=metrics['grid']
            walk=np.isin(np.arange(len(grid))%16,[8,9,10,11])
            self.assertLess(abs(audit['lag'](metrics['pulse'],metrics['train'])),5,name)
            self.assertLess(np.max(abs(metrics['h'][walk]-grid[walk])),5,name)
            self.assertLess(np.max(metrics['ratio'][walk]),.9,name)

    def test_studio_glass_and_floor_separation(self):
        for name in BANKS['ch06']:
            if not name.startswith(('cue_ch06_ding_','cue_ch06_step_count','hit_ch06_step_','hit_ch06_curtain_')):
                continue
            if voices.resolve(name):
                continue  # An optional spoken override has its own timbre.
            x=decode(PUBLIC/'cues'/(name+'.wav')).mean(axis=1)
            power=abs(np.fft.rfft(x))**2
            low=power[np.fft.rfftfreq(len(x),1/RATE)<400].sum()/power.sum()
            if name.startswith('cue_'):
                self.assertLess(low,.02,name)
            else:
                self.assertGreater(low,.65,name)

    def check_walk_tones(self,call,ms):
        self.assertLessEqual(len(call),180*ms)
        self.assertFalse(call[71*ms:81*ms].any())
        for start,end,hz in [(0,71,659.255),(81,180,987.766)]:
            tone=call[start*ms:end*ms]
            spectrum=abs(np.fft.rfft(tone.mean(axis=1),RATE))
            self.assertAlmostEqual(spectrum.argmax(),hz,delta=1)
            self.assertGreater(spectrum[round(2*hz)],.2*spectrum.max())

    def test_no_masking_on_every_call(self):
        sounds={k:decode(PUBLIC/'cues'/(k+'.wav')) for k in CUES if 'ch02' in k}
        self.assertLessEqual(len(sounds['hit_ch02_perfect_2']),RATE*.175)
        residual=np.zeros((BAR*32,2))
        opening=round(.015*RATE)
        def layer(key,at,gain=1):
            start=round(at*RATE)
            sample=sounds[key][:len(residual)-start]
            residual[start:start+len(sample)] += sample*gain
        count=0
        for beat,key,p in guide.phrases():
            for i,call in enumerate(p['calls']):
                name={'A':'bell_'+str(i+1),'B':'onyx','C':'shy'}[key]
                start=round((beat+call)*BEAT)
                old=residual[start:start+opening]
                incoming=sounds['cue_ch02_'+name][:opening]
                self.assertLess(np.mean(old**2),np.mean(incoming**2),beat)
                count+=1
            for offset in p['responses']:
                last=offset==p['responses'][-1]
                at=(beat+offset)*BEAT/RATE
                layer('hit_ch02_perfect_'+('2' if last else '1'),at,1.05)
                if last and (p['length']-offset)*BEAT/RATE>.3:
                    layer('react_ch02_phrase_clear',at+.085,.72*.66)
        self.assertEqual(count,58)

    def test_sfx_only_and_fixture_do_not_replace_live_audio(self):
        live=self.work/'live'
        # Exercise publication on copies of all published masters.
        before={}
        for track in BARS:
            (live/track).mkdir(parents=True)
            for name in ['main.wav','manifest.json']:
                (live/track/name).write_bytes((PUBLIC/track/name).read_bytes())
            before[track]=digest(PUBLIC/track/'main.wav')
        with (patch.object(build,'PUBLIC',live), patch.object(build,'AUDIO',self.work),
              patch.object(build,'build_cues',side_effect=lambda dst: shutil.copytree(PUBLIC/'cues',dst))):
            build.publish_effects(self.work)
            build.build('fixture',False,self.work,['ch02'])
            self.assertTrue((self.work/'fixture-build/ch02/main.wav').exists())
            self.assertFalse((self.work/'fixture-build/ch06').exists())
            for track,sha in before.items():
                self.assertEqual(digest(live/track/'main.wav'),sha)
                self.assertEqual(json.loads((live/track/'manifest.json').read_text())['files']['main.wav']['sha256'],sha)

    def test_lyria_all_tracks_round_trip(self):
        self.lyria_round_trip()

    def test_lyria_pilots_only(self):
        self.assertEqual(build.PILOTS, {'ch10'})
        self.lyria_round_trip(['ch10'])

    def lyria_round_trip(self, selected=None):
        # Exercise the real client, receipt, aligner and two-pass publication.
        # Echo the exact submitted WAV instead of charging for a cloud call.
        guides=[]
        tracks=[t for t in BARS if t!='final-remix' and (not selected or t in selected)]
        def respond(req,timeout):
            body=json.loads(req.data)
            track=tracks[len(guides)]
            prompt=body['input'][0]['text']
            self.assertIn(f'strict {track_bpm(track)} BPM',prompt)
            self.assertIn(f'{track_frames(track)/RATE:.1f} second',prompt)
            if track=='ch10':
                self.assertIn('bar 13 exactly (16.0 s)',prompt)
                self.assertNotIn('19.2',prompt)
            data=body['input'][1]['data']
            with wave.open(io.BytesIO(base64.b64decode(data))) as w:
                self.assertEqual(w.getnframes(),track_frames(track))
                self.assertEqual(w.getframerate(),RATE)
                guides.append(w.readframes(w.getnframes()))
            return io.BytesIO(json.dumps({'id':'mock','steps':[{'type':'model_output','content':[
                {'type':'audio','data':data}]}]}).encode())
        with (patch.object(lyria,'ROOT',self.work),patch.object(lyria,'AUDIO',self.work),
              patch.object(lyria,'api_key',return_value='offline-test'),
              patch.object(lyria,'urlopen',side_effect=respond),
              patch.object(build,'AUDIO',self.work),patch.object(build,'PUBLIC',self.work/'export')):
            build.build('lyria4',False,self.work,selected)
            self.assertEqual(len(guides),len(tracks))
            self.assertEqual(len({guide for guide in guides}),len(tracks))
            self.assertFalse((build.PUBLIC/'final-remix').exists())
            if selected:
                self.assertEqual({p.name for p in build.PUBLIC.iterdir()},set(selected))
                self.assertEqual({p.name for p in (self.work/'raw_secrets').iterdir()},set(selected))
                self.assertEqual({p.name for p in (self.work/'guides').iterdir()},
                                 {f'{t}-guide.wav' for t in selected})
            else:
                frame_bytes=4
                self.assertEqual(len(guides[1]),24*BAR*frame_bytes)
                self.assertEqual(guides[2][4*BAR*frame_bytes:],guides[1])
            for track in tracks:
                path=build.PUBLIC/track/'main.wav'
                meta=json.loads((path.parent/'audio_provenance.json').read_text())
                self.assertEqual(meta['provider'],'lyria4')
                grid=json.loads((path.parent/'tempoMap.json').read_text())
                self.assertEqual(grid['segments'],[dict(beat=0,bpm=track_bpm(track))])
                manifest=json.loads((path.parent/'manifest.json').read_text())
                for name,record in manifest['files'].items():
                    self.assertEqual(record['sha256'],digest(path.parent/name))
                    self.assertEqual(record['frames'],4*bar_frames(track) if name=='practice.wav' else track_frames(track))
                self.assertEqual(len(decode(path)),track_frames(track))
                self.assertAlmostEqual(analyze(path,track_bpm(track))['bpm'],track_bpm(track),delta=.2)

    def test_response_pockets(self):
        def presence(track,start,n):
            step=beat_frames(track)
            x=decode(PUBLIC/track/'main.wav')[start*step:(start+n)*step].mean(axis=1)
            hz=np.fft.rfftfreq(len(x),1/RATE)
            return np.linalg.norm(np.fft.rfft(x)[(hz>=1000)&(hz<=4000)])/len(x)
        self.assertLess(presence('ch02',36,3),presence('ch02',32,3)*.4)
        guide.check_pulse(PUBLIC/'ch06/main.wav')
        studio=decode(PUBLIC/'ch06/main.wav')
        self.assertEqual(studio.shape,(96*BEAT,2))
        self.assertEqual(digest(PUBLIC/'ch02/main.wav'),
                         '1f13ebcaf5a1fcfd28baaf7765ff45a48c9e220d436470473d33997f4d24ca4d')
        loop=decode(PUBLIC/'ch06/practice.wav')
        self.assertLess(abs(loop[0]-loop[-1]).max(),.001)
        self.assertGreater(np.corrcoef(loop.ravel(),studio[:4*BAR].ravel())[0,1],.98)

    def test_studio_guide_fallback(self):
        with (patch.object(build,'PUBLIC',self.work/'export'),
              patch.object(lyria,'generate',side_effect=OSError('offline'))):
            build.build('lyria4',False,self.work,['ch06'])
            dst=build.PUBLIC/'ch06'
            receipt=json.loads((dst/'audio_provenance.json').read_text())
            self.assertEqual(receipt['provider'],'guide')
            self.assertFalse(receipt['approved'])
            self.assertAlmostEqual(analyze(dst/'main.wav')['bpm'],150,delta=.2)
            guide.check_pulse(dst/'main.wav')

    def test_offbeat_percussion_does_not_replace_the_downbeat(self):
        # Repeated bright eighths can dominate flux even though the low drum
        # accents beat one. The first signal can also follow real silence.
        # Reproduce the original 128 BPM pilot independently of the installed track.
        bpm = 128
        step = RATE*60//bpm
        audio = np.zeros(32*step, np.float32)
        t = np.arange(4800)/RATE
        bass = np.sin(2*np.pi*80*t)*np.exp(-25*t)
        tick = np.random.default_rng(5).normal(size=len(t))*np.exp(-80*t)
        for i in range(32):
            at = i*step
            audio[at:at+len(t)] += (.48 if i%4 == 0 else .10)*bass
            at += step//2
            audio[at:at+len(t)] += .10*bass + .20*tick
        for lead in (0, 11040):
            signal = np.pad(audio, (lead, 0))
            with patch('analyze.decode', return_value=signal[:, None]):
                analysis = analyze('offbeat', bpm)
            self.assertAlmostEqual(analysis['bpm'], bpm, delta=.1)
            self.assertLess(abs(analysis['onsetFrame']-lead), RATE*.002)

    def test_sebae_bar_accents_are_on_the_native_grid(self):
        # Compare the published drum on beat one against the following eighth.
        # A whole-track half-beat slip can have the right tempo and duration.
        step = beat_frames('sebae')
        pcm = decode(PUBLIC/'sebae/main.wav').mean(axis=1)
        bars = np.arange(0, track_frames('sebae'), 4*step)
        def energy(offset):
            segment = pcm[(bars+offset)[:,None] + np.arange(RATE//10)]
            return np.sum(abs(np.fft.rfft(segment))[:,4:17]**2, axis=1)
        down, half = energy(0), energy(step//2)
        self.assertGreater(down.mean(), half.mean())
        self.assertGreater(np.count_nonzero(down > half), len(bars)//2)

    def test_moderate_drift_and_rejection(self):
        raw = self.work / 'drift.wav'
        for r in (.966, .98, 1.021, 1.04):
            ff('-i', PUBLIC / 'ch02/main.wav', '-af', f'asetrate={round(RATE*r)},aresample={RATE}', raw)
            if abs(r - 1) > .025:
                with self.assertRaisesRegex(ValueError, "Re-roll"):
                    align(raw, "ch02", self.work)
            else:
                aligned, info = align(raw, "ch02", self.work)
                self.assertAlmostEqual(info['bpm'], 150*r, delta=.1)
                self.assertAlmostEqual(analyze(aligned)['bpm'], 150, delta=.1)
                self.assertEqual(len(decode(aligned)), 32*BAR)

    def test_interactions(self):
        guide.prepare(self.work)
        guide_wav = self.work / 'm1-transition-guide.wav'
        with wave.open(str(guide_wav)) as w:
            self.assertEqual(w.getnframes(), 28*BAR)
            self.assertEqual(w.getframerate(), RATE)
        data = base64.b64encode(guide_wav.read_bytes()).decode()
        body = dict(id="local-response", steps=[dict(type="model_output",content=[dict(type='audio',data=data)])])
        with (patch.object(lyria, 'AUDIO', self.work), patch.object(lyria, 'ROOT', self.work),
              patch.dict(os.environ, {}, clear=True), patch.object(lyria,'urlopen',return_value=io.BytesIO(json.dumps(body).encode())) as post):
            with self.assertRaisesRegex(ValueError, "credentials unavailable"):
                lyria.api_key()
            value = os.urandom(8).hex()
            (self.work / '.env.audio.local').write_text('GEMINI_API_KEY='+value)
            raw, meta = lyria.generate(guide_wav, 'm1-transition')
            request = post.call_args.args[0]
            self.assertTrue(request.full_url.endswith('/v1beta/interactions'))
            payload = json.loads(request.data)
            self.assertEqual(payload['model'], 'lyria-4')
            self.assertEqual(payload['input'][1]['data'],data)
            self.assertEqual(payload['response_format']['mime_type'],'audio/wav')
            self.assertEqual(meta['guide_sha256'],digest(guide_wav))
            self.assertEqual(meta['interaction_id'],'local-response')
            self.assertFalse(meta['approved'])
            self.assertEqual(raw.read_bytes(),guide_wav.read_bytes())
            self.assertNotIn(value,json.dumps(meta))

    def test_cache_and_release(self):
        with (patch.object(build,'AUDIO',self.work), patch.object(build,'PUBLIC',self.work/'export')):
            for provider in ('fixture','lyria4'):
                with self.assertRaisesRegex(ValueError, 'Release rejects'):
                    build.build(provider, True, self.work)
            raw_guides=self.work/'raw-guides'
            raw_guides.mkdir()
            guide.prepare(raw_guides, ['ch06'])
            for track in BARS:
                folder=self.work/'approved'/track
                folder.mkdir(parents=True)
                raw=folder/'raw.wav'
                src=(self.work/'raw-guides/ch06-guide.wav') if track=='ch06' else (PUBLIC/track/'main.wav')
                raw.write_bytes(src.read_bytes())
                meta=dict(provider='fixture',approved=True,track=track,raw_sha256=digest(raw))
                sidecar=folder/'audio_provenance.json'
                save(sidecar, meta)
                with self.assertRaises(ValueError):
                    build.approved(track)
                meta.update(provider='local-test', approved=False)
                save(sidecar, meta)
                with self.assertRaises(ValueError):
                    build.approved(track)
                meta['approved']=True
                save(sidecar, meta)
            hashes=[]
            for i in range(2):
                staging=self.work/f'work{i}'
                staging.mkdir()
                build.build('cached',True,staging)
                hashes.append({p.relative_to(build.PUBLIC): digest(p) for p in build.PUBLIC.rglob('*') if p.is_file()})
            self.assertEqual(hashes[0],hashes[1])


if __name__ == '__main__':
    unittest.main()
