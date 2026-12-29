import type { AtlasManager } from '../engine/AtlasManager'
import { stretch } from '../engine/Animation'
import type { Frame } from './StageRenderer'
import type { Reactions } from './Reactions'
import { spectator, studioSeats } from './Legion'
import { studioChat } from './studioChat'
import { circle, clamp, ellipse, gold, layer, mint, polygon, rect, smooth, spark, tau, text, type Context } from './Drawing'

type State=ReturnType<Reactions['calibration']>
const ice='#73f4ff', error='#ff627d', night='#081426', paper='#f4ffff'
const padX=462, padY=554, height=294
const lenses=[[74,96],[222,99],[199,180],[578,204],[650,143],[800,167],[1128,74]]
// Shoulder, elbow, wrist, knee and ankle in the two 740 px N-pose cels.
const joints=[[64,201],[150,236],[171,328],[36,528],[32,664]]
const paints=['#ffcf52','#ffaad2','#d2baff','#8af6ff','#baffeb']
const halfWave=(t:number)=>Math.sin(Math.PI*clamp(t))

const curtainWidth=1280*.70
function curtainSlide(b:number) {
  return (.14*smooth(b-2)+.86*smooth((b-3.12)/.84))*(1-smooth((b-14)/.375))
}

function indicators(color:string) {
  return {
    monitor:layer(226,197,310,202,c=>{
      polygon(c,[230,201,530,218,530,386,230,392],'#03192cda',color,2)
      c.clip()
      // A narrow strip of the original wireframe remains behind Rakoko.
      const grad=c.createLinearGradient(350,0,525,0)
      grad.addColorStop(0,'#05192cec');grad.addColorStop(1,color+'28')
      c.fillStyle=grad;c.fillRect(228,197,310,201)
      for(let y=202;y<394;y+=5) {c.fillStyle=color+'09';c.fillRect(230,y,300,1)}
    }),
    lens:layer(-38,-38,76,76,c=>{
      c.shadowColor=color;c.shadowBlur=2
      circle(c,0,0,7,color,paper,1.5);circle(c,0,0,3,paper)
    }),
    platform:layer(-194,-66,388,132,c=>{
      c.shadowColor=color;c.shadowBlur=2
      ellipse(c,0,0,172,44,color+'13',color,2)
    }),
    pointer:layer(-34,-38,62,76,c=>{
      c.shadowColor=color;c.shadowBlur=2
      polygon(c,[1,-8,-17,0,1,8],color)
      rect(c,0,-16,6,32,3,paper)
    })
  }
}

export class Studio {
  private lights=new Map([ice,mint,gold,error].map(color=>[color,indicators(color)]))
  private avatars=paints.map(color=>layer(-12,-12,24,24,c=>{
    circle(c,0,0,11,color)
    circle(c,-3,-1,1.6,night);circle(c,3,-1,1.6,night)
  }))
  // The two backlights only change tint on completion. Cache them together
  // so Chrome never has to rasterize a new gradient on the pose downbeat.
  private beams=[mint,gold].map(left=>layer(87,134,622,422,c=>{
    for(const [from,col] of [[104,left],[692,mint]] as const) {
      const g=c.createLinearGradient(from,136,padX,553)
      g.addColorStop(0,col+'0a');g.addColorStop(.8,col+'36');g.addColorStop(1,col+'12')
      polygon(c,[from-15,136,from+15,136,622,554,302,554],g)
    }
  }))
  private joint=layer(-24,-24,48,48,c=>{
    c.shadowColor=ice;c.shadowBlur=2
    circle(c,0,0,5,'#0d2546cc',ice);circle(c,0,0,2.4,'white')
  })
  private standby=layer(0,-8,curtainWidth,730,c=>{
    const w=curtainWidth, mid=w/2
    const shade=c.createLinearGradient(0,0,w,720)
    shade.addColorStop(0,'#241a50');shade.addColorStop(.56,'#10142d');shade.addColorStop(1,'#06373d')
    c.fillStyle=shade;c.fillRect(0,-8,w,730)
    for(let x=14;x<w;x+=36) for(let y=9;y<720;y+=32) {
      c.fillStyle='#91ffee1a';c.fillRect(x,y,2,2)
    }
    for(let x=-35;x<w;x+=42) polygon(c,[x,719,x+20,719,x+40,699,x+20,699],'#27fac69c')
    rect(c,w-5,0,5,720,0,mint)
    text(c,'방송 준비 중',mid,316,61,paper,950)
    text(c,'잠시만 기다려주세요',mid,374,27,'#bdd0ef',730)
    const left=mid-251
    circle(c,left+6,453,6,gold)
    text(c,'와루도 응답 없음',left+23,454,24,gold,840,'left')
  })
  private flashing=0
  private snapped=false
  // Draw over the progress stroke so the target stays legible even at 100%.
  private pressTarget=[false,true].map(active=>layer(-30,-72,60,48,c=>{
    const noon=-tau/4, coral='#ff7b54'
    c.lineCap='round'
    c.beginPath();c.arc(0,0,39,noon-.44,noon+.44)
    c.lineWidth=active?16:12;c.strokeStyle=night;c.stroke()
    c.lineWidth=active?12:8;c.strokeStyle=active?gold:coral;c.stroke()
    rect(c,-3,-51,6,22,3,'white',night)
    polygon(c,[-13,-69,13,-69,0,-51],active?coral:gold,night,3)
  },2))
  constructor(private c:Context,private atlas:AtlasManager) {}

  draw(f:Frame,s:State) {
    const c=this.c, cover=s.curtain?curtainSlide(s.b):0
    this.atlas.background(c,'ch06')
    if(s.landed && !this.snapped) this.flashing=2
    this.snapped=s.landed
    if(cover<.99) {
      this.monitor(f,s)
      this.performer(f,s)
      this.target(s,653,354)
    } else {
      // The last camera is on the uncovered right wall.
      if((s.phase==='pose' || s.success) && !s.failed)
        this.lights.get(s.success?gold:s.landed?mint:ice)!.lens(c,1128,74)
      this.flashing=0
    }
    // Keep the chat and all five spectators visible beside the wider panel.
    this.chat(s,cover)
    c.save()
    const scale=1-.22*cover
    c.translate(1280*(1-scale),0)
    c.transform(scale,0,0,scale,0,430*(1-scale))
    this.audience(f,s)
    c.restore()
    if(s.curtain) this.curtain(f,s,cover)
  }

  private monitor(f:Frame,s:State) {
    const c=this.c,{phase,b}=s
    const color=s.failed?error:s.success?mint:ice
    c.save()
    this.lights.get(color)!.monitor(c)
    c.translate(241,222);c.transform(1,.032,0,1,0,0)
    circle(c,8,0,4,color)
    text(c,'MOCAP   /   03',22,1,14,color,800,'left')
    // Status belongs on the unoccluded left side of the glass.
    if(phase==='walk') {
      text(c,'걷기!',9,42,36,paper,950,'left')
      for(let i=0;i<4;i++) {
        const event=s.steps[i], ok=event && event.grade!=='Miss'
        const lit=event ? ok?mint:error : '#102b3c'
        const x=4+37*i
        rect(c,x,74,30,37,6,lit,event?lit:b>=7+i && b<8+i?gold:ice+'b0')
        text(c,event && !ok?'×':String(i+1),x+15,94,23,event?night:paper,900)
      }
    } else if(phase==='result') {
      rect(c,0,24,154,83,7,color)
      text(c,s.failed?studioChat.miss[s.hits<4?1:s.landed?0:2]:'보정 완료!',77,51,s.failed?18:29,night,950)
      text(c,s.failed?'ERR':'100% OK',77,85,24,night,900)
    } else if(phase==='process') {
      const pct=b<13?33:b<13.65?66:99
      text(c,'처리 중입니다...',5,39,23,paper,900,'left')
      text(c,pct+'%',5,75,31,mint,900,'left')
      rect(c,5,100,139,9,4,'#244956')
      rect(c,5,100,139*pct/100,9,4,mint)
    } else if(phase==='pose') {
      c.shadowColor=color;c.shadowBlur=2
      text(c,'N-POSE로',5,45,31,color,950,'left')
      text(c,'대기해주세요',5,87,26,paper,900,'left')
      c.shadowBlur=0
    } else {
      text(c,s.poseBeat===6?'N포즈 준비!':'시작 위치로 이동',6,39,21,paper,850,'left')
      for(let i=0;i<2;i++) {
        const on=b>=s.poseBeat-2+i
        c.shadowColor=mint;c.shadowBlur=on?2:0
        circle(c,26+48*i,86,15,on?mint:'#16364b',on?paper:ice+'88')
        c.shadowBlur=0
      }
    }
    c.beginPath()
    for(let i=0;i<31;i++) {
      const h=3+Math.abs(Math.sin(i*1.76+f.sec*9)*Math.cos(i*.35+f.sec*5))*(phase==='walk'?29:17)
      c.roundRect(5+i*4.6,139-h/2,2.7,h,1)
    }
    c.fillStyle=color;c.fill()
    c.restore()
  }

  private performer(f:Frame,s:State) {
    const c=this.c,{b,landed,success,failed}=s
    const last=f.reactions.last
    const age=last?f.sec-last.at:Infinity
    const stumble=failed || (last?.grade==='Miss' && age<.36 && b>0)
    const lastStep=last?s.steps.indexOf(last):-1
    const step=s.phase==='walk' && lastStep>=0 && last?.grade!=='Miss'
    const impact=step?1-clamp(age/.385):0
    const dir=lastStep%2===0?-1:1
    const approach=1-smooth(b/2), stride=halfWave((b+1)%1)
    const jumpAge=success?s.done?f.sec-s.done.at:(b-14)*f.beatSec:Infinity
    const jump=halfWave(jumpAge/.53)
    const color=stumble?error:success?gold:landed?mint:ice
    const lights=this.lights.get(color)!
    const pose=s.phase==='pose'
    const waiting=s.phase==='process'
    const x=padX-178*approach+dir*impact*17+18*jump
    const y=padY-10*approach*stride-60*jump
    c.save()
    if(success || (pose && landed)) this.beams[+success](c)
    for(const [i,[cx,cy]] of lenses.entries()) {
      if(!pose && !success && !stumble) continue
      if(stumble && i!==4) continue
      lights.lens(c,cx,cy)
      if(stumble) text(c,'ERR',cx+34,cy,16,error,950)
    }
    lights.platform(c,padX,padY)
    c.save();c.translate(padX,padY);c.scale(1,.26)
    c.rotate((s.hits-(step?1-smooth(age/.19):0))*tau/8)
    for(let i=0;i<4;i++) {
      c.rotate(tau/4)
      lights.pointer(c,180,0)
    }
    c.restore()
    if(step) {
      c.shadowBlur=2;c.shadowColor=color
      c.globalAlpha=impact
      ellipse(c,padX,padY,156+age*245,39+age*88,'transparent',mint,4)
      c.globalAlpha=1
    }
    c.restore()
    ellipse(c,x,padY,75-jump*22,10,'#07091c99')
    // Hold the planted foot until the next verdict, including late inputs.
    const walking=step || (b>=0 && b<2)
    const left=step?lastStep%2===0:Math.floor(b)%2===0
    const key=pose && landed ? s.poseBeat===6?'npose_flustered':'npose':
      stumble?'stumble':success?'done':walking?left?'walk_l':'walk_r':'ready'
    const lean=stumble?-.045+.04*Math.sin(f.sec*34):step?dir*impact*.036:
      waiting?-.048-.032*Math.sin(b*Math.PI):approach*Math.sin(Math.PI*b)*.057
    const body=step?stretch(age,.12,.27):success?stretch(jumpAge,.09,.32):
      pose?stretch((b-s.poseBeat)*f.beatSec,.045,.14):stretch((b%1)*f.beatSec,.032)
    const flinch=f.reactions.flinch && f.sec-f.reactions.flinch.at<.12
    this.atlas.draw(c,'ch06-mocap/'+key,x,y,height,0,
      body.scaleX,body.scaleY*(flinch?.96:1),false,lean)
    if(pose && landed) {
      for(const sign of [-1,1]) for(const [dx,dy] of joints) {
        const jx=x+sign*dx*height/740*body.scaleX
        const jy=y-height*(1-dy/740)*body.scaleY*(flinch?.96:1)
        this.joint(c,jx,jy)
      }
    }
    if(this.flashing>0) {
      c.fillStyle=this.flashing===2?'#ffffff44':'#ffffff20'
      c.fillRect(0,0,791,720);this.flashing--
    }
    if(success) this.celebrate(jumpAge)
  }

  // Lead the pose, walk and completion with the same closing ring. The
  // next step is visible as soon as the preceding foot lands.
  private target(s:State,x:number,y:number) {
    const c=this.c,{b,prompt}=s
    if(!prompt || b<0 || (s.auto && s.phase!=='walk')) return
    if(s.onceMore) {
      const pulse=1-smooth((b-3)/.55)
      c.save();c.translate(x,y-24);c.rotate(-.08)
      c.scale(1+.12*pulse,1+.12*pulse)
      rect(c,-96,-38,192,76,24,night,gold)
      rect(c,-89,-31,178,62,18,gold)
      text(c,prompt,0,2,36,night,950)
      for(const side of [-1,1]) spark(c,side*88,-side*37,9+9*pulse,paper)
      c.restore()
      return
    }
    const walking=s.phase==='walk'
    const slot=walking?s.steps.findIndex(e=>!e):-1
    if(walking && slot===-1) return
    const target=walking?8+slot:b>=12?14:s.poseBeat
    const t=clamp(1-(target-b)), active=target-b<=.125 && b-target<=.25
    const col=active?gold:ice
    c.save();c.translate(x,y)
    if(walking && !s.double && b<8 && slot===0) {
      for(let i=0;i<3;i++) circle(c,(i-1)*23,-82,6,b>=5+i?mint:night,ice,1.5)
    }
    if(b>=target-.25 && b<=target+.25) {
      const pulse=clamp((b-target+.25)*2)
      c.globalAlpha=1-pulse*pulse
      circle(c,0,0,48+18*pulse,'#ff7b542e',active?'#ff7b54':gold,active?5:2)
      c.globalAlpha=1
    }
    circle(c,0,0,47,active?'#482219':night+'ed',col,active?4:2)
    circle(c,0,0,39,'transparent','#395265',5)
    c.beginPath();c.arc(0,0,39,-tau/4,tau*(t-.25))
    c.lineWidth=5;c.strokeStyle=col;c.lineCap='round';c.stroke()
    this.pressTarget[Number(active)](c)
    text(c,'A',0,2,active?50:42,active?gold:paper,950)
    rect(c,-61,53,122,36,18,night,col)
    text(c,walking?'걷기  '+(slot+1)+'/4':prompt,0,72,20,col,900)
    c.restore()
  }

  private chat(s:State,cover:number) {
    const c=this.c,{b,phase}=s
    const lines=s.failed?studioChat.miss:s.success?studioChat.complete:
      s.curtain?studioChat.curtain:phase==='process'?studioChat.process:
      s.poseBeat===6 && s.landed && b<8?studioChat.double:
      phase==='pose' || b>=4 && b<5?studioChat.pose:studioChat.start
    const start=lines===studioChat.start?(b<1?0:b>=9?3:2):
      lines===studioChat.pose && b>=4?1:(lines===studioChat.complete || lines===studioChat.miss) && b>=15?1:0
    const active=phase==='walk' || phase==='process'
    const since=b-[14,12,8,s.double?7:5,s.poseBeat,0].find(v=>v<=b)!
    const rise=Number.isFinite(since)?1-smooth(since/.8):0
    const width=398-46*cover
    c.save();c.translate(825+87*cover,106)
    const accent=s.curtain && b>=8 && b<12 ? 1-smooth((b%1)/.75) : rise
    c.globalAlpha=active ? .45+.43*accent : .94
    rect(c,0,0,width,151,16,'#090f20ee','#7e95bf66')
    circle(c,24,23,5,mint)
    text(c,'LIVE CHAT',39,24,17,mint,920,'left')
    for(let i=0;i<3;i++) circle(c,width-46+12*i,23,2.6,'#b5c2d9')
    rect(c,16,41,width-32,1,0,'#b6dbff42')
    lines.slice(start,start+3).forEach((line,i)=>{
      const y=62+i*34
      this.avatars[(i+start)%paints.length](c,29,y)
      text(c,line,54,y+1,22,i===0 && s.success?mint:paper,770,'left')
    })
    c.restore()
  }

  private audience(f:Frame,s:State) {
    const c=this.c, {b,success,failed}=s
    const last=f.reactions.last, age=last?f.sec-last.at:Infinity
    const glare=failed || b>0 && last?.grade==='Miss' && age<.4
    const pose=s.landed && b<(s.double?7.75:4.75)
    const repeat=pose && s.poseBeat===6
    const march=b>=7.75 && b<12
    for(const [i,seat] of studioSeats.entries()) {
      const x=843+i*91, floor=412+i*9, h=90
      const wave=Math.sin(b*tau+i*.72)
      const pulse=success?halfWave(((s.done?age:(b-14)*f.beatSec)-i*.035)/.45):0
      const y=floor-34*pulse
      ellipse(c,x,floor+1,h*.46,7,'#05081999')
      if((pose && !repeat) || ((repeat || success) && i%2===1)) {
        const joke=i===2 && !s.auto && !s.double && !s.curtain && b>=3
        const label=success?'오픈더도어!!!':repeat?'M포즈 확정!!':joke?'M포즈 ㅋㅋ':i%2?'M포즈':'ㅁ'
        const top=Math.max(281,y-h-28+wave*4)
        const width=success || repeat?139:joke?86:77
        c.save()
        c.lineWidth=7;c.lineCap='round';c.strokeStyle='#241831'
        rect(c,x-4,floor-4,40,8,4,night)
        c.beginPath();c.moveTo(x+16,floor);c.lineTo(x+35,top);c.stroke()
        c.lineWidth=4;c.strokeStyle='#ffdda1';c.stroke()
        c.translate(x,top);c.rotate(wave*.075)
        rect(c,-width/2-3,-22,width+6,44,9,night)
        rect(c,-width/2,-19,width,37,7,success?mint:repeat?gold:paints[i],paper)
        text(c,label,0,1,success || repeat?20:joke?16:i%2?21:27,night,950)
        c.restore()
      }
      if(glare || success || march) {
        const key=glare?'glare':success?'hd-success':'walk'
        const stride=march && !glare?Math.sin(Math.PI*b):0
        this.atlas.draw(c,'kimong/'+key,x+stride*6,y-Math.abs(stride)*8,h,Math.floor(b*4),1,1,true,wave*.064)
      } else spectator(c,this.atlas,seat,b,x,y,h,true,true,wave*.045)
      if(pulse>.1) spark(c,x-40,y-53,7+pulse*6,gold)
    }
  }

  private curtain(f:Frame,s:State,cover:number) {
    const c=this.c,{b,hits,steps}=s
    const last=steps.filter(e=>e && e.grade!=='Miss').at(-1)
    const age=last?f.sec-last.at:Infinity
    const thump=3*halfWave(age/.126)
    const w=curtainWidth, mid=w/2
    c.save()
    c.beginPath();c.rect(0,0,w,720);c.clip()
    c.translate(0,Math.round(-734*(1-cover)+thump))
    this.standby(c)
    // Standby graphic with a live antenna and a blinking signal.
    c.save();c.translate(mid,205);c.rotate(-.065+.024*Math.sin(b*Math.PI))
    c.lineCap='round';c.strokeStyle=mint;c.lineWidth=6
    c.beginPath();c.moveTo(-27,-62);c.lineTo(0,-36);c.lineTo(33,-69);c.stroke()
    circle(c,33,-69,7,gold)
    rect(c,-64,-40,128,88,18,mint)
    rect(c,-56,-32,112,72,12,night)
    for(const d of [-1,1]) {
      const x=d*26
      c.strokeStyle=paper;c.lineWidth=5
      c.beginPath();c.moveTo(x-7,-8);c.lineTo(x+7,6);c.moveTo(x-7,6);c.lineTo(x+7,-8);c.stroke()
      for(let i=0;i<2;i++) {
        const a=clamp((b%1)*1.5-i*.35)
        c.strokeStyle='#a2fff4';c.globalAlpha=1-a*.85;c.lineWidth=4
        c.beginPath();c.arc(d*54,3,33+i*16+7*a,d===1?-.65:Math.PI-.65,d===1?.65:Math.PI+.65);c.stroke()
        c.globalAlpha=1
      }
    }
    rect(c,-11,19,22,4,2,paper)
    c.restore()
    const left=mid-251
    text(c,hits*25+'%',w-left,453,31,mint,950,'right')
    for(let i=0;i<4;i++) {
      const x=left+i*128
      rect(c,x,480,118,28,6,i<hits?mint:'#29364f',i<hits?paper:'#647794')
      if(i===hits-1 && age<.34) {
        c.save();c.globalAlpha=1-age/.34
        for(let k=0;k<14;k++) {
          const dx=Math.sin(k*7.12), dy=Math.cos(k*5.76)
          const px=x+55+dx*(48+age*146),py=493+dy*(19+age*158)+210*age*age
          polygon(c,[px-7,py+4,px+6,py-5,px+3,py+5],k%2?paper:mint)
        }
        c.restore()
      }
    }
    if(b<14) this.target(s,mid,603)
    c.restore()
  }

  private celebrate(age:number) {
    if(age>.77) return
    const c=this.c,t=clamp(age/.77)
    c.save();c.globalAlpha=1-t*t
    for(let i=0;i<32;i++) {
      const angle=i*2.4,d=76+(1-(1-t)**2)*(54+(i%7)*22)
      const x=padX+Math.cos(angle)*d,y=348+Math.sin(angle)*d+104*t*t
      if((Math.abs(x-padX)>76 || y<225) && (x>397 || y<200 || y>398))
        spark(c,x,y,5+i%10,[gold,'white',mint][i%3])
    }
    c.restore()
  }
}
