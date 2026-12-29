import { channelCode, displayOrder, hubTracks, isTwoButton, type HubTrack, type Scene, type Track } from '../engine/ChartLinter'
import { FPS60_KEY, SKIP_PRACTICE_KEY, preferences, type SaveStore } from '../engine/SaveStore'
import { difficultyFor, scoring, type Difficulty } from '../engine/Judgement'
import { ChannelChat, emotes, inlineChat, previewLine, type Channel } from '../engine/ChannelChat'
import { demoButton, keyLabels } from '../stages/KeyGuides'
import { $, icons, setText } from './icons'
import { publicUrl } from '../publicUrl'

const banners=['remix-1','remix-2','final-remix'] as const
const names = ['라코코팬클럽','초록별','오늘처음온키몽이','무사고기록관리자','방종민원접수처','민트초코단','라코코매니저','박자타는키몽','쫀득한찹쌀떡','아기부적']
const colors = ['#91acff','#df98ff','#65dec9','#ffbd6e','#ff889d','#53daa0','#79b5ff','#ff90cf','#ffe083','#b1a3ff']
export type Mode = 'hub' | 'play' | 'result'

export class ChzzkShell {
  difficulty=difficultyFor(preferences.getItem('rakoko.difficulty'))
  track?:Track
  private part=1
  private previewAt=-Infinity
  private lastPreview=''
  mode: Mode = 'hub'
  chaos = preferences.getItem('rakoko.chaos') !== 'false'
  assistRail = preferences.getItem('rakoko.assistRail') === 'true'
  skipPractice = preferences.getItem(SKIP_PRACTICE_KEY) === 'true'
  fps60 = preferences.getItem(FPS60_KEY) === 'true'
  private pendingFeed = false
  private paused = false
  private seq = 0
  private feed!:ChannelChat
  private chatTimer = 0
  private toast = 0
  private volume = Number(preferences.getItem('rakoko.volume') ?? 80)
  private muted = false
  onStart!: (track: Track) => void
  onVolume!: (gain: number) => void
  get gain() { return this.muted ? 0 : this.volume / 100 }

  constructor(private save:SaveStore) {
    const qa=new URLSearchParams(location.search)
    if(qa.get('dev')==='1' || qa.get('track')==='m1-transition') {
      $('openCount').insertAdjacentHTML('beforebegin',
        '<button class="sub qa" data-track="m1-transition">QA · CH.02 → CH.03</button>')
      $('hub').querySelector<HTMLButtonElement>('.qa')!.onclick=()=>this.onStart('m1-transition')
    }
    for(const tab of document.querySelectorAll<HTMLButtonElement>('[data-part]')) {
      tab.onclick=()=>{
        this.part=Number(tab.dataset.part)
        this.lastPreview=''
        this.renderPart()
        this.refreshRecords()
        icons()
      }
      tab.onkeydown=e=>{
        const move=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0
        if(!move) return
        e.preventDefault()
        const next=$('parts').children[(this.part+move+2)%3] as HTMLButtonElement
        next.click()
        next.focus()
      }
    }
    const unlock=$<HTMLInputElement>('unlockAll')
    unlock.checked=this.save.unlockAll
    unlock.onchange=()=>{
      this.save.setUnlockAll(unlock.checked)
      this.renderPart()
      this.refreshRecords()
      icons()
    }
    const options=document.querySelectorAll<HTMLButtonElement>('[data-level]')
    for(const btn of options) {
      btn.setAttribute('aria-pressed',String(btn.dataset.level===this.difficulty))
      btn.onclick=()=>{
        for(const other of options) other.setAttribute('aria-pressed',String(other===btn))
        this.difficulty=btn.dataset.level as Difficulty
        preferences.setItem('rakoko.difficulty',this.difficulty)
        this.refreshRecords()
      }
    }
    preferences.setItem('rakoko.difficulty',this.difficulty)
    this.renderPart()
    const prefs = $('preferences')
    $('settings').onclick = () => {
      prefs.hidden = !prefs.hidden
      $('settings').setAttribute('aria-expanded', String(!prefs.hidden))
    }
    document.addEventListener('click', e => {
      if (!(e.target as HTMLElement).closest('.compose')) this.closePicker()
      if (!(e.target as HTMLElement).closest('nav') && !prefs.hidden) $('settings').click()
    })
    const skip = $<HTMLInputElement>('skipPractice')
    skip.checked = this.skipPractice
    skip.onchange = () => {
      this.skipPractice = skip.checked
      preferences.setItem(SKIP_PRACTICE_KEY, String(this.skipPractice))
    }
    const fps = $<HTMLInputElement>('fps60')
    fps.checked = this.fps60
    fps.onchange = () => {
      this.fps60 = fps.checked
      preferences.setItem(FPS60_KEY,String(this.fps60))
    }
    const rail = $<HTMLInputElement>('assistRail')
    rail.checked = this.assistRail
    rail.onchange = () => {
      this.assistRail = rail.checked
      preferences.setItem('rakoko.assistRail',String(this.assistRail))
    }
    const chaos = $<HTMLInputElement>('chaos')
    chaos.checked = this.chaos
    chaos.onchange = () => {
      this.chaos = chaos.checked
      preferences.setItem('rakoko.chaos', String(this.chaos))
      this.refreshChat()
      this.scheduleChat()
    }
    const level = $<HTMLInputElement>('level')
    level.value = String(this.volume)
    const updateSound = () => {
      this.onVolume(this.gain)
      $('volume').innerHTML = '<i data-lucide="'+(this.gain?'volume-2':'volume-x')+'"></i>'
      $('volume').setAttribute('aria-label', this.gain?'소리 끄기':'소리 켜기')
      icons()
    }
    level.oninput = () => {
      this.volume = +level.value
      this.muted = false
      preferences.setItem('rakoko.volume', level.value)
      updateSound()
    }
    $('volume').onclick = () => {
      if (!this.volume) { level.value='80'; level.dispatchEvent(new Event('input')); return }
      this.muted = !this.muted
      updateSound()
    }
    if (!this.volume) $('volume').innerHTML = '<i data-lucide="volume-x"></i>'
    $('pause').onclick = () => {
      this.paused = !this.paused
      this.scheduleChat()
      $('pause').innerHTML = '<i data-lucide="'+(this.paused?'play':'pause')+'"></i>'
      $('pause').setAttribute('aria-label',this.paused?'채팅 재개':'채팅 일시 정지')
      icons()
    }
    const input = $<HTMLInputElement>('message')
    $('send').onsubmit = e => {
      e.preventDefault()
      if (input.value.trim()) this.append(input.value.trim())
      input.value = ''
    }
    const picker=$('picker')
    picker.innerHTML=emotes.map(id=>
      `<button type="button" data-emote="${id}" title=":${id}:"><img src="${publicUrl('assets/emotes/'+id+'.png')}" alt=":${id}:"></button>`).join('')
    for(const btn of document.querySelectorAll<HTMLButtonElement>('[data-emote]')) btn.onclick=()=>{
      this.append(':'+btn.dataset.emote+':')
      this.closePicker()
      $('sticker').focus()
    }
    $('sticker').onclick=()=>{
      picker.hidden=!picker.hidden
      $('sticker').setAttribute('aria-expanded',String(!picker.hidden))
      if(!picker.hidden) picker.querySelector('button')?.focus()
    }
    const start = Date.now()
    const updateTime=()=>{
      if(!document.hidden) setText($('timer'), new Date(Date.now()-start).toISOString().slice(11,19))
    }
    let timer=0
    const visibility=()=>{
      window.clearInterval(timer)
      this.scheduleChat()
      if(document.hidden) return
      if(this.pendingFeed) this.paintChannel()
      updateTime()
      timer=window.setInterval(updateTime,1000)
    }
    document.addEventListener('visibilitychange',visibility)
    this.show('hub')
    visibility()
    icons()
  }
  closePicker() {
    $('picker').hidden=true
    $('sticker').setAttribute('aria-expanded','false')
  }
  private renderPart() {
    const part=this.part
    for(const tab of document.querySelectorAll<HTMLButtonElement>('[data-part]')) {
      const active=Number(tab.dataset.part)===part
      tab.setAttribute('aria-selected',String(active))
      tab.tabIndex=active?0:-1
    }
    const ids=[...displayOrder.slice((part-1)*4,part*4),banners[part-1]]
    let count=0
    $('channels').innerHTML=ids.map((id,i)=>{
      const feature=i===4
      const playable=this.save.isOpen(id)
      if(playable) count++
      const title=hubTracks[id]
      const locked=(part===3?this.save.thirdSetClears:part===2?this.save.secondSetClears:this.save.setClears)+'/4 클리어 시 해금'
      const card=feature?['remix1','remix2','final'][part-1]:id==='signoff'?'12':id.replace(/^ch/,'')
      const code=feature?(part===3?'FINAL':'REMIX') :channelCode(id as Scene)
      const keys=playable && isTwoButton(id)
      return `<div class="channel-slot${feature?' feature':''}">
        <button class="channel ${playable?'open':'locked'}" data-id="${id}"
          data-track="${id}" aria-disabled="${!playable}" aria-label="${feature?'':code+' '}${title}${playable?'':' · '+locked}">
          <img src="${publicUrl('assets/ch-'+card+'.webp')}" alt="">
          <span class="code">${feature && playable?part===3?'112 BARS · 3 MIN':'32 BARS':code}</span>
          <span hidden class="record"></span>
          ${playable?'':`<span class="pending"><i data-lucide="lock-keyhole"></i>${locked}</span>`}
          ${keys?`<span class="card-tag keys"><b>${keyLabels.left}</b> · <b>${keyLabels.right}</b></span>`:''}
          <strong>${feature?'<em>'+title.split(' · ')[0]+'</em><span> · '+title.split(' · ')[1]+'</span>':title}</strong>
          ${playable?'<span class="go"><i data-lucide="play"></i></span>':''}
        </button></div>`
    }).join('')
    $('openCount').innerHTML='<b>'+count+'</b> / 5 OPEN'
    for(const el of document.querySelectorAll<HTMLButtonElement>('.channel')) {
      const id=el.dataset.id!
      el.onmouseenter=el.onfocus=()=>{
        const now=performance.now()
        if(document.hidden||this.paused||this.mode!=='hub'||this.lastPreview===id||now-this.previewAt<1600) return
        this.lastPreview=id
        this.previewAt=now
        this.append(id.includes('remix')?['1부 정주행 가자! :haikoko:', '2부 릴레이 막차 탑승! :peek:',
          '마지막까지 무사고 가자! :petition:'][part-1]:previewLine(id as Scene),true)
      }
      if(el.dataset.track && el.getAttribute('aria-disabled')==='false') el.onclick=()=>{
        const track=el.dataset.track as HubTrack
        if(track==='final-remix' && !this.save.unlockAll && !this.save.state.stages[track].plays)
          this.notice('열두 채널을 8마디씩! 첫 두 박은 듣고 준비해 주세요.')
        this.onStart(track)
      }
    }
  }

  private get quiet() { return this.mode==='play' && !this.chaos && this.feed?.channel!=='encore' }
  private refreshChat() {
    if(this.quiet) this.closePicker()
    document.querySelector('aside')!.classList.toggle('quiet',this.quiet)
    for (const el of document.querySelectorAll<HTMLInputElement>('.compose input, .compose button'))
      if(el.disabled!==this.quiet) el.disabled=this.quiet
  }
  setChannel(channel:Channel) {
    this.feed=new ChannelChat(channel,this.track==='remix-2',this.track==='final-remix')
    this.pendingFeed=true
    if(!document.hidden) this.paintChannel()
    this.scheduleChat()
  }
  private paintChannel() {
    this.pendingFeed=false
    const fever=this.feed.channel==='fever'
    document.body.dataset.fever=String(fever)
    $('play').classList.toggle('fever',fever)
    const offline=this.feed.channel==='encore'
    document.body.dataset.offline=String(offline)
    setText($('liveBadge'),offline?'OFFLINE':fever?'FEVER LIVE':'LIVE')
    this.refreshChat()
    const prefix=this.mode==='play' && (this.track==='remix-1'||this.track==='remix-2')?hubTracks[this.track]+'  /  ':''
    setText($('title'),prefix+this.feed.lines.title)
    setText($('chatChannel'),this.feed.divider)
    const seeds=this.feed.channel==='hub'?12:5
    $('chat').replaceChildren(...Array.from({length:seeds},()=>this.row()))
  }
  private scheduleChat() {
    window.clearTimeout(this.chatTimer)
    if(this.paused || document.hidden) return
    const delay=this.mode==='play' && this.feed.channel==='encore'?115:
      this.feed.bursting?180:this.quiet?3200:this.mode==='play'?1000:2400
    this.chatTimer=window.setTimeout(this.tickChat,delay)
  }
  private tickChat=()=>{
    if(this.paused || document.hidden) return
    this.append()
    this.scheduleChat()
  }
  private row(custom?:string,viewer=false) {
    const i = this.seq++, id = i%names.length
    const row = document.createElement('div')
    row.className = 'row'
    const user = document.createElement('b')
    const mine=!!custom && !viewer
    user.textContent=mine?'나':names[id]
    user.style.color=mine?'#00ffa3':colors[id]
    const badge=document.createElement('span')
    const tier=mine?0:id%3
    badge.className='subscriber tier-'+tier
    badge.title=['새싹 구독자','민트 구독자','골드 구독자'][tier]
    badge.textContent=tier===0?'🌱':'◆'
    row.append(badge,user,...inlineChat(custom??this.feed.next()))
    return row
  }
  private append(custom?: string, viewer = false) {
    if(document.hidden) return
    const chat = $('chat')
    const row=this.row(custom,viewer)
    if(!this.quiet) row.className+=' incoming'
    if(chat.children.length>=32) chat.firstElementChild?.remove()
    chat.append(row)
  }
  private refreshRecords() {
    $('allClear').hidden=!this.save.allClear
    const {accidentFreeDays}=this.save.state
    const days=String(accidentFreeDays).padStart(2,'0')
    if($('days').textContent!==days) $('days').innerHTML=days.split('').map(n=>'<b>'+n+'</b>').join('')
    for(const card of document.querySelectorAll<HTMLButtonElement>('.channel.open')) {
      const id=card.dataset.track as HubTrack
      const records=this.save.state.byDifficulty
      const stats=records[this.difficulty][id], hard=records.hard[id]
      const badge=card.querySelector<HTMLElement>('.record')!
      badge.hidden=!stats.cleared && !hard.cleared
      badge.classList.toggle('hard',hard.cleared)
      setText(badge,(stats.cleared?'✓ '+(stats.bestRank??''):'')+(hard.cleared?' ★ 어려움':''))
      card.title=(['normal','hard'] as const).map(level=>{
        const rec=records[level][id]
        return scoring[level].label+' · '+rec.bestAccuracy+'% · 최대 콤보 '+rec.bestStreak+' · '+rec.plays+'회'
      }).join('\n')
      if(id==='bongpang') card.title='오구라함마의 택배 포장 · 피규어 8개, 휴대폰 10개, 맥주 12병\n'+card.title
    }
  }
  show(mode: Mode, clear = false, score?:{miss:number; accuracy:number}) {
    const previous=this.mode
    this.mode = mode
    this.closePicker()
    if(mode==='hub' && previous!=='hub') {
      this.renderPart()
      icons()
    }
    for (const id of ['hub','play','result']) $(id).hidden = mode !== id
    document.body.dataset.view = mode
    if(mode==='play' && this.track) {
      // Same native rectangle as the canvas, including launcher scene changes.
      const {x,y,width,height}=demoButton(this.track)
      Object.assign($('demoHold').style,{
        left:(x-width/2)/1280*100+'%',top:(y-height/2)/720*100+'%',
        width:width/1280*100+'%',height:height/720*100+'%'
      })
    }
    $<HTMLButtonElement>('sync').disabled = mode === 'play'
    this.refreshChat()
    if(mode!=='play') this.refreshRecords()
    if(mode==='hub') {
      this.lastPreview=''
      if(previous!=='hub') this.previewAt=performance.now()
      this.setChannel('hub')
    }
    if(mode==='result') {
      this.feed.finish(clear,score?.miss===1,score?.accuracy,this.track)
      this.tickChat()
    }
  }
  miss() {
    if(!this.paused && !document.hidden) this.feed.react('miss')
  }
  hype() {
    if(!this.paused && !document.hidden) this.feed.react('hype')
  }
  notice(message: string) {
    const el = $('notice')
    el.hidden = false
    el.textContent = message
    clearTimeout(this.toast)
    this.toast = window.setTimeout(()=>el.hidden=true,3200)
  }
}
