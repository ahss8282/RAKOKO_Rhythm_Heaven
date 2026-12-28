import { channelCode, hubTracks, isRemix } from '../engine/ChartLinter'
import type { RunResult } from '../engine/SaveStore'
import { scoring, type Judgement } from '../engine/Judgement'
import { $, icons } from './icons'
import { publicUrl } from '../publicUrl'

export function resultView(judge:Judgement, {rank,clear,days}:RunResult, retry:()=>void, hub:()=>void) {
  const s=judge.score()
  const titles={
    S:'전설의 무사고 장인',
    A:'에이스 키몽이!',
    B:'무사고 턱걸이 생존!',
    C:s.accuracy>=50?'어설프지만 기특한 키몽이':'방송사고! 잉쨔 후 다시 도전'
  }
  // Keep hundredths when rounding to tenths would obscure a rank boundary.
  const accuracy=s.accuracy.toLocaleString('ko-KR',{minimumFractionDigits:1,maximumFractionDigits:2})
  const track=judge.chart.track, qa=track==='m1-transition'
  const channel=qa?'전환 특집　CH.02 → CH.03':(isRemix(track)?'':channelCode(track)+'　')+hubTracks[track]
  const level=scoring[judge.difficulty]
  const status=qa?'전환 테스트 · 기록 제외':clear?'무사고 '+days+'일 차':'무사고 0일 차 초기화'
  $('result').innerHTML=`
    <article class="report">
      <div class="report-head"><i data-lucide="radio"></i> 방송 결과 보고서 <span>${level.label} · ${channel}</span></div>
      <div class="summary">
        <div class="rank"><span>최종 등급</span><h2>${titles[rank]}</h2>
          <div class="accuracy">${accuracy}<b>%</b> <small>통과 기준 ${level.clear}%</small></div>
        </div>
        <img src="${publicUrl('assets/hd-'+(clear?'success':'idle')+'.webp')}" alt="키몽이">
        <div class="stamp">${rank}</div>
      </div>
      <div class="stats">
        <div><span>Perfect</span><strong>${s.perfect}</strong></div>
        <div><span>Good</span><strong>${s.good}</strong></div>
        <div><span>Miss</span><strong>${s.miss}</strong></div>
        <div><span>최대 콤보</span><strong>${s.best}</strong></div>
      </div>
      <div class="stamp-label"><i data-lucide="shield-check"></i> ${status}</div>
    </article>
    <div class="actions"><button id="return" class="sub"><i data-lucide="house"></i>허브로</button>
      <button id="retry" class="primary"><i data-lucide="rotate-ccw"></i>다시 도전</button>
      <button id="log" class="icon-btn" title="판정 로그 저장" aria-label="판정 로그 저장"><i data-lucide="download"></i></button></div>`
  $('retry').onclick=retry
  $('return').onclick=hub
  $('log').onclick=()=>{
    const link=document.createElement('a')
    link.download=judge.chart.track+'-judgement.json'
    link.href=URL.createObjectURL(new Blob([judge.exportLog()],{type:'application/json'}))
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  }
  icons()
}
