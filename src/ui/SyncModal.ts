import { offsetStep, storedOffset, type AudioClock } from '../engine/AudioClock'
import { $, icons, setText } from './icons'
export const signed = (n:number) => (n>0?'+':'')+n+'ms'

export type SyncState='IDLE'|'LOADING'|'COUNT_IN'|'MEASURING'|'COMPLETE'
const tolerance=.15
// The first four half-second slots are entirely reserved for listening.
export const bellOffsets=Array.from({length:24},(_,i)=>tolerance+i*.5)
const measureAt=bellOffsets[4]-tolerance
const endAt=bellOffsets[23]+tolerance

export class Calibration {
  state:SyncState='IDLE'
  private slots=new Set<number>()
  readonly taps:number[]=[]
  private origin=0
  load() {
    this.state='LOADING'
    this.slots.clear()
    this.taps.length=0
  }
  begin(origin:number) {
    this.origin=origin
    this.state='COUNT_IN'
  }
  elapsed(now:number) {
    const elapsed=now-this.origin
    if(this.state==='COUNT_IN' && elapsed>=measureAt-1e-7) this.state='MEASURING'
    if(this.state==='MEASURING' && elapsed>endAt+1e-7) this.state='COMPLETE'
    return elapsed
  }
  press(now:number) {
    const elapsed=this.elapsed(now)
    const slot=Math.round((elapsed-bellOffsets[0])*2)
    if(this.state!=='MEASURING' || slot<4 || slot>=24 || this.slots.has(slot)) return
    const err=(elapsed-bellOffsets[slot])*1000
    if(Math.abs(err)>tolerance*1000+.00001) return
    this.slots.add(slot)
    this.taps.push(err)
    if(this.taps.length===8) this.state='COMPLETE'
    return err
  }
  result() {
    const sorted=[...this.taps].sort((a,b)=>a-b)
    const mean=sorted.reduce((a,b)=>a+b,0)/8
    const sd=Math.sqrt(sorted.reduce((sum,n)=>sum+(n-mean)**2,0)/8)
    return {trimmed:sorted.slice(1,7).reduce((a,b)=>a+b,0)/6,sd}
  }
}

export class SyncModal {
  readonly dialog=$<HTMLDialogElement>('modal')
  private readonly trigger=$<HTMLButtonElement>('again')
  private readonly slider=$<HTMLInputElement>('offsetSlider')
  private draft=0
  private generation=0
  private trial=new Calibration()
  private animation=0
  private clock?:AudioClock

  constructor(private audio:()=>AudioClock,apply:(offset:number)=>void) {
    this.dialog.onclose=()=>{ if(!this.dialog.open) this.reset() }
    $('close').onclick=()=>this.dialog.close()
    $('drum').onpointerdown=e=>{e.preventDefault();if(e.button===0) this.tap(e)}
    $('minus').onclick=()=>this.adjust(this.draft-5)
    $('plus').onclick=()=>this.adjust(this.draft+5)
    $('reset').onclick=()=>this.adjust(0)
    this.slider.oninput=()=>this.adjust(this.slider.valueAsNumber)
    this.trigger.onclick=()=>this.start()
    $('apply').onclick=()=>{
      apply(this.draft)
      this.dialog.close()
    }
  }
  open() {
    this.reset()
    this.adjust(storedOffset())
    this.dialog.showModal()
    void this.audio().ctx.resume()
  }
  private adjust(value:number) {
    this.draft=offsetStep(value)
    this.slider.valueAsNumber=this.draft
    $('draft').textContent=signed(this.draft)
  }
  private stop() {
    this.generation++
    cancelAnimationFrame(this.animation)
    this.clock?.stop()
    this.clock=undefined
    $('ring').style.transform=''
    $('drum').style.transform=''
  }
  private reset() {
    this.stop()
    this.trial=new Calibration()
    this.dialog.dataset.state=this.trial.state
    this.trigger.disabled=false
    this.trigger.textContent='측정 시작'
    $('seconds').textContent='12'
    $('taps').innerHTML='<span></span>'.repeat(8)
    $('paws').replaceChildren()
    $('readout').textContent='준비가 되면 [측정 시작]을 누른 뒤, 1·2·3·4 준비 박자 후 8번 눌러주세요'
  }
  private async start() {
    if(!this.dialog.open || this.trigger.disabled) return
    this.reset()
    const token=this.generation
    this.trial.load()
    this.dialog.dataset.state=this.trial.state
    this.trigger.textContent='다시 측정'
    this.trigger.disabled=true
    $('readout').textContent='불러오는 중…'
    try {
      const clock=this.clock=this.audio()
      await Promise.all([clock.ctx.resume(),clock.mixer.warm()])
      if(!this.dialog.open || token!==this.generation) return
      this.trigger.disabled=false
      const origin=clock.ctx.currentTime
      this.trial.begin(origin)
      for(const [i,offset] of bellOffsets.entries())
        clock.mixer.play('cue_ch02_bell','cue',origin+offset,i%4===0?.85:.6)
      $('readout').innerHTML='준비! '+[1,2,3,4].map(i=>'<b>'+i+'</b>').join(' · ')
      this.draw()
    } catch {
      if(this.dialog.open && token===this.generation)
        this.finish('오디오를 불러오지 못했어요. 다시 시도해 주세요')
    }
  }
  tap(event:Event) {
    if(!this.dialog.open || !this.clock) return
    const err=this.trial.press(this.clock.outputAt(event.timeStamp))
    if(err===undefined) return
    const count=this.trial.taps.length
    const paw=document.createElement('span')
    paw.style.left=(50+err/3)+'%'
    paw.style.top=(-4-((count-1)%3)*12)+'px'
    paw.innerHTML='<i data-lucide="paw-print"></i>'
    $('paws').append(paw)
    icons()
    $('taps').children[count-1].classList.add('lit')
    $('readout').textContent=count+' / 8'
    if(count===8) {
      const {trimmed,sd}=this.trial.result()
      this.adjust(trimmed)
      this.finish('측정 완료 · '+signed(this.draft)+(sd>45?' · 박자가 흔들렸어요. 다시 측정해 보세요!':''))
    }
  }
  private finish(message:string) {
    this.stop()
    this.trigger.disabled=false
    this.dialog.dataset.state=this.trial.state='COMPLETE'
    $('readout').textContent=message
  }
  private draw=()=>{
    if(!this.dialog.open || !this.clock) return
    const elapsed=this.trial.elapsed(this.clock.outputAt())
    const beat=(elapsed-bellOffsets[0])*2
    const phase=beat<0?1:beat%1
    const state=this.trial.state
    if(this.dialog.dataset.state!==state) this.dialog.dataset.state=state
    if(state==='COUNT_IN') {
      for(const [i,el] of [...$('readout').children].entries()) el.classList.toggle('lit',Math.floor(beat)===i)
    } else if(!this.trial.taps.length) setText($('readout'),'0 / 8')
    setText($('seconds'),String(Math.max(0,Math.min(12,Math.ceil(endAt-elapsed)))))
    $('ring').style.transform='scale('+(1.38-phase*.38)+')'
    const nod=Math.max(0,1-phase*3)
    $('drum').style.transform='translateY('+(nod*6)+'px) rotate('+(nod*5)+'deg) scale('+(1+nod*.1)+')'
    if(state==='COMPLETE') this.finish('시간 종료 · 다시 측정해 주세요')
    else this.animation=requestAnimationFrame(this.draw)
  }
}
