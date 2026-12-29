import './styles.css'
import { SaveStore, preferences } from './engine/SaveStore'
import './ui/views.css'
import { ChzzkShell } from './ui/ChzzkShell'
import { AudioClock, storedOffset } from './engine/AudioClock'
import { AtlasManager } from './engine/AtlasManager'
import type { Track } from './engine/ChartLinter'
import { StagePointer, keyLane, pointerLane } from './engine/StagePointer'
import { Session } from './stages/Session'
import { StageRenderer } from './stages/StageRenderer'
import { resultView } from './ui/ResultView'
import { SyncModal, signed } from './ui/SyncModal'
import { $ } from './ui/icons'

const save=new SaveStore()
const shell = new ChzzkShell(save)
const canvas = $<HTMLCanvasElement>('game')
const atlas = new AtlasManager()
let renderer:StageRenderer|undefined
let warm = atlas.warm()
let clock:AudioClock | undefined
const sync=new SyncModal(audio,ms=>{
  preferences.setItem('rakoko.offset',String(ms))
  if(clock) clock.offsetMs=ms
  $('offset').textContent=signed(ms)
})
let session:Session | undefined
let pending = 0
let loading = false

function suspendIdle() {
  if (!loading && !session && !sync.dialog.open && clock?.ctx.state==='running')
    void clock.ctx.suspend()
}
sync.dialog.addEventListener('close',suspendIdle)

function supportsAudio() {
  if (typeof AudioContext === 'function') return true
  shell.notice('이 브라우저에서는 Web Audio를 사용할 수 없어요. 다른 브라우저에서 열어 주세요.')
  return false
}

function audio() {
  if (!clock) {
    clock = new AudioClock()
    clock.mixer.onStreamError=errorNotice
    clock.mixer.output.gain.value = shell.gain * .95
  }
  return clock
}
shell.onVolume = gain => {
  if (clock) clock.mixer.output.gain.setTargetAtTime(gain*.95,clock.ctx.currentTime,.01)
}
function hub() {
  pointer.reset()
  pending++
  loading=false
  session?.stop()
  renderer?.release()
  atlas.release()
  session=undefined
  clock?.stop()
  suspendIdle()
  $('hub').removeAttribute('aria-busy')
  shell.show('hub')
}
function errorNotice(error:unknown) {
  console.error(error)
  hub()
  const detail = error instanceof Error && error.message ? ` (${error.message})` : ''
  shell.notice('리소스를 불러오지 못했어요. 오디오와 이미지 파일을 확인해 주세요.' + detail)
}
async function start(track:Track, skip:boolean|'retry'=false) {
  if (!supportsAudio()) return
  const token=++pending
  loading=true
  $('hub').setAttribute('aria-busy','true')
  try {
    const engine = audio()
    engine.stop()
    renderer?.release()
    await Promise.all([warm,atlas.prepare(track),document.fonts.ready,engine.ctx.resume(),engine.mixer.warm(track)])
    if(token!==pending) return suspendIdle()
    loading=false
    // Cache text and portraits only after fonts and the atlas are available,
    // before the audio clock is armed.
    renderer??=new StageRenderer(canvas,atlas,()=>shell.assistRail,errorNotice)
    renderer.prepare(track)
    $('hub').removeAttribute('aria-busy')
    if(document.activeElement instanceof HTMLElement) document.activeElement.blur()
    shell.show('play')
    session=new Session(track,shell.difficulty,engine,renderer,()=>shell.miss(),judge=>{
      session=undefined
      suspendIdle()
      renderer?.release()
      atlas.release()
      const score=judge.score()
      const result=save.record(track,score,judge.difficulty)
      shell.show('result',result.clear,score)
      resultView(judge,result,()=>start(track,'retry'),hub)
    },skip,chapter=>shell.setChannel(chapter),()=>shell.hype(),()=>shell.fps60)
  } catch(error) {
    if(token!==pending) return suspendIdle()
    warm=atlas.warm()
    errorNotice(error)
  }
}
shell.onStart=track=>{
  if(!save.isOpen(track)) return
  shell.track=track
  void start(track, shell.skipPractice)
}
$('brand').onclick=hub
$('leave').onclick=hub
$('skip').onclick=()=>session?.skip()
$('offset').textContent=signed(storedOffset())
$('sync').onclick=()=>{
  if(session || !supportsAudio()) return
  pending++
  loading=false
  $('hub').removeAttribute('aria-busy')
  sync.open()
}

window.addEventListener('keydown', e=>{
  if(e.altKey || e.ctrlKey || e.metaKey) return
  if (sync.dialog.open) {
    if(e.code==='Space' && e.target instanceof HTMLButtonElement && sync.dialog.dataset.state==='IDLE') return
    if(keyLane(e.code)) { e.preventDefault(); if(!e.repeat) sync.tap(e) }
    return
  }
  if(e.code==='Escape' && !$('picker').hidden) {
    shell.closePicker()
    $('sticker').focus()
    return
  }
  if(e.target instanceof HTMLInputElement) return
  if(e.code==='Escape') {
    if(!$('preferences').hidden) $('settings').click()
    else if(shell.mode!=='hub') hub()
  }
  if (!session) return
  if (e.code==='KeyH') {
    e.preventDefault()
    if(!e.repeat) session.assist('key',true)
    return
  }
  if (e.code === 'Tab' || e.code === 'Enter') {
    e.preventDefault()
    if (!e.repeat) session.skip()
    return
  }
  const lane=keyLane(e.code,session.twoButton,session.remix)
  if (!lane) {
    if(session.twoButton && e.code==='Space') {
      e.preventDefault()
      if(!e.repeat) session.spaceHint()
    }
    return
  }
  e.preventDefault()
  if(e.repeat) return
  session.input(e,true,lane)
})
window.addEventListener('keyup', e=>{
  if(e.code==='KeyH') session?.assist('key',false)
})
const pointer=new StagePointer(e=>{
  const box=canvas.getBoundingClientRect()
  session?.input(e,true,pointerLane(e.clientX-box.left,box.width))
},(id,held)=>session?.assist(id,held))
window.addEventListener('blur',()=>{
  pointer.reset()
  session?.blur()
})
const pill=$('demoHold')
pill.onpointerdown=e=>{
  e.preventDefault()
  pill.setPointerCapture(e.pointerId)
  session?.assist('pill'+e.pointerId,true)
}
pill.onpointerup=pill.onpointercancel=pill.onlostpointercapture=e=>session?.assist('pill'+e.pointerId,false)
pill.oncontextmenu=e=>{
  e.preventDefault()
  session?.assist('pill'+e.pointerId,false)
}
canvas.oncontextmenu=e=>{
  e.preventDefault()
  pointer.reset()
}
canvas.onpointerdown=e=>{
  if((!e.isPrimary && !session?.twoButton) || (e.button!==0 && e.button!==2)) return
  canvas.setPointerCapture(e.pointerId)
  pointer.update(e)
}
canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>pointer.update(e)
