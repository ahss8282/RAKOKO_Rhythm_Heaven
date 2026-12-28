import type { AtlasManager } from '../engine/AtlasManager'
import { setFever, type Phrase } from '../engine/ChartLinter'
import { clamp, ellipse, gold, layer, mint, polygon, rect, spark, tau, text, type Context } from './Drawing'
import { coral, currentCall, dark, ivory, meter, response } from './Part2Hud'
import { confetti } from './RemixStage'
import type { Frame } from './StageRenderer'

const lines:Record<string,string>={
  cue_ch05_dono_1:'오늘 처음 왔어요!',
  cue_ch05_dono_2_v2:'감기 조심하세요!',
  cue_ch05_meal:'🧀 1,000 치즈 · 라코코님, 식사는 하셨나요?',
  cue_ch05_slip_1:'초면인데 뿌뿌 주세요!',
  cue_ch05_slip_2:'뉴비인데 엠포즈 해주세요!'
}

export class Interview {
  private sun=layer(0,78,1280,514,c=>{
    const light=c.createRadialGradient(730,265,15,730,265,680)
    light.addColorStop(0,'#fffef3')
    light.addColorStop(.35,'#ffdf45')
    light.addColorStop(1,'#ff992700')
    c.fillStyle=light
    c.fillRect(0,78,1280,514)
    c.translate(730,265)
    for(let i=0;i<22;i++) {
      c.rotate(tau/22)
      polygon(c,[0,0,700,-63,700,20],i%2?'#ffef89b0':'#fffdddde')
    }
  })
  private alerts=[false,true].map(meal=>layer(63,143,610,169,c=>{
    rect(c,68,153,600,156,24,'#100d29a8')
    rect(c,68,145,600,156,24,'#101821',mint)
    rect(c,89,164,48,48,14,'#fff1ba')
    text(c,meal?'☀️':'🧀',113,190,30,dark)
    if(meal) text(c,'오늘처음온키몽이',154,189,30,mint,910,'left')
    else {
      text(c,'1,000 치즈',154,189,30,mint,910,'left')
      text(c,'·  오늘처음온키몽이',302,190,26,'#e1f2ee',760,'left')
    }
    rect(c,553,169,90,38,19,'#184538')
    text(c,'TTS',598,189,22,mint,920)
    rect(c,92,222,550,2,1,'#ffffff26')
  }))
  private desk=layer(0,498,1280,98,c=>{
    rect(c,0,565,1280,28,2,'#231343')
    rect(c,0,565,1280,6,2,'#89f8dd')
    rect(c,687,506,551,77,22,'#14122e','#e48aff')
    text(c,'양지 압박 게이지',716,545,25,ivory,830,'left')
    rect(c,190,535,332,55,27,'#1d1736',gold)
    text(c,'양지모드 키몽이들',356,564,27,gold,900)
  })

  constructor(private c:Context,private atlas:AtlasManager) {}

  draw(f:Frame,p:Phrase,rail:boolean) {
    const {c,atlas}=this, {beat,sec,reactions:r}=f
    const fever=setFever(f.chart,beat)
    const call=currentCall(f,p)
    const elapsed=beat-call.beat
    const meal=call.name==='cue_ch05_meal', slip=call.name.includes('_slip')
    const suspicious=call.name==='cue_ch05_dono_2_v2'
    const last=r.last?.chapter==='ch05'?r.last:undefined
    const age=last?sec-last.at:Infinity
    const recent=last && age<.43 && f.chart.notes[last.index].beat>=call.beat
    const miss=recent && last.grade==='Miss'
    const counter=recent && !miss && slip && last.lane==='right'
    const recoil=recent && meal && !miss
    const second=recoil && last.slot%2===1
    const punch=recent?Math.sin(Math.PI*clamp(age/.38)):0
    const bob=5*Math.cos(tau*beat)
    atlas.background(c,'ch05')
    if(fever) {
      rect(c,0,0,1280,591,0,'#ff3f8440')
      confetti(c,sec,[mint,coral,ivory,gold])
    }

    // Waist-up framing behind the lectern. Every pose uses a full atlas cel.
    c.save()
    c.beginPath();c.rect(0,0,1280,563);c.clip()
    if(recoil) {
      c.globalAlpha=second?1-clamp(age/.32):1-.4*clamp(age/.4)
      this.sun(c)
      c.globalAlpha=1
      if(second) for(let i=0;i<12;i++) {
        const angle=tau*i/12, r=60+age*410
        const x=735+r*Math.cos(angle),y=282+r*Math.sin(angle)
        polygon(c,[x,y,x+20,y-18,x+9,y+17],i%2?gold:ivory)
      }
    }
    const actor=counter?'counter_point':recoil?'sunbeam_shield':
      miss || slip || suspicious && recent?'suspicious':'polite_greet'
    const height=counter?785:recoil?745:713
    const nod=actor==='polite_greet'?punch:0
    // Anchor the zoom near the eyes so neither the ribbon nor the hands hit the HUD.
    const zoom=counter?1.05:second?1.10:recoil?1.04:1
    const tilt=miss?-.025:second?-.062:recoil?.06:counter?0:punch*.034
    const bottom=height*zoom+114+bob+nod*20-150*(zoom-1)
    atlas.draw(c,'ch05-interview/'+actor,946+(miss?9*Math.sin(age*53):recoil?32*punch:0),bottom,
      height,0,zoom,zoom-nod*.025,false,tilt)
    c.restore()
    if(recoil) {
      rect(c,682,100,190,59,27,'#7e3906','#fff6be')
      text(c,'☀️ 눈부셔!!',777,131,32,'#fff6be',950)
      spark(c,733,280,25+20*punch,ivory)
      spark(c,1162,192,25+17*punch,gold)
    }
    if(second) {
      for(let i=0;i<3;i++) {
        const x=1120+37*i,y=246+i%2*55+46*age
        c.beginPath();c.moveTo(x,y-29)
        c.bezierCurveTo(x+32,y+7,x+4,y+25,x-8,y+12)
        c.quadraticCurveTo(x-16,y+6,x,y-29)
        c.fillStyle='#54ccff';c.fill();c.lineWidth=3;c.strokeStyle=ivory;c.stroke()
      }
    }
    for(const [i,x] of [164,533,345].entries()) {
      const lead=i===2
      const y=559+(lead?0:-8)+bob*.6-(recoil?35*punch:0)
      const clap=(miss || recoil) && Math.floor(age*12+i)%2===0
      const off=lead && counter
      ellipse(c,x,557,85,11,'#100c2a77')
      atlas.draw(c,off?'expr/idle_blank':clap?'kimong/mask-clap':'kimong/mask',
        x,y,lead?234:177,0,1,1-punch*.045,i===1,(i===1?-.07:.07)+bob*.007)
      if(off) atlas.draw(c,'expr/sun_mask',x+132+254*age,y-106-157*punch,134,0,1,1,false,age*4)
    }
    this.desk(c)
    meter(c,901,535,221,r.pressure,r.pressure>=80?coral:gold)
    text(c,r.pressure+'%',1177,546,26,ivory,920)
    c.save()
    c.translate(0,-9*Math.exp(-9*Math.max(0,elapsed)))
    this.alerts[+meal](c)
    text(c,lines[call.name],368,263,meal?30:35,slip?'#ffa7bb':ivory,900)
    c.restore()

    if(recent || fever) {
      const message=miss?slip?'잉쨔!':'아 너무 건전해서 부담스러워요...':
        counter?'잉쨔!  고인물 검거!':recoil?second?'양지 너무 눈부셔!!':'으악! 양지다!!':
        recent?suspicious?'뭐야 왜 착해?!':'아… 감사합니다!':'FEVER LIVE'
      const w=miss && !slip?450:recoil?340:285
      if(recoil) polygon(c,[1028,437,1060,405,1057,437],dark,gold,2)
      const center=recoil?1058:943
      rect(c,center-w/2,431,w,59,28,dark,miss?coral:gold)
      text(c,message,center,462,miss && !slip?26:30,miss?coral:gold,930)
    }
    const action=miss?'정중한 박수…':counter?'가면이 쏙!':recoil?'양지 싫어!':meal?'넷 · 하나!':slip?'고인물이다!':'넷에 꾸벅!'
    response(c,f,p,rail,action,meal?'양지 피해!':'정중 인사','잉쨔!')
  }
}
