import { isRemix, type Chart } from '../engine/ChartLinter'
import { buildCycles } from './Cycles'

export const {main:ch04,steps:ch04Steps}=buildCycles('ch04')

// Preserve the original bank IDs so existing charts and replay logs still work.
export type Review='reward'|'imcha'|'yeongcha'
export interface Survey { kind:Review; job:string; source:string; detail:string; quip:string }
type Prefix={reward:'10대'; imcha:'20대'|'30대'; yeongcha:'비공개'}
const responses:{[K in Review]:[job:`${Prefix[K]} · ${string}`,source:string,detail:string][]}={
  reward:[
    ['10대 · 고등학생','추천 방송','리듬게임'],
    ['10대 · 중학생','친구 추천','그림 그리기'],
    ['10대 · 수험생','유튜브','라코코 방송 시청'],
    ['10대 · 예고생','노래 클립','노래 부르기'],
    ['10대 · 고등학생','친구 추천','맛집탐방'],
    ['10대 · 학생','데뷔방송','데뷔방송 유입'],
    ['10대 · 고등학생','유튜브','유튜브 키리누키'],
    ['10대 · 중학생','추천 방송','학교 끝나고 출석'],
    ['10대 · 특성화고생','다시보기','방송 하이라이트 편집'],
    ['10대 · 고등학생','노래 클립','밴드부 드럼 담당']
  ],
  imcha:[
    ['20대 · 평범한 회사원','추천 방송','맛집탐방'],
    ['30대 · 연구원','친구 추천','러닝'],
    ['20대 · 개발자','추천 방송','새벽 방송 상주'],
    ['20대 · 기계설계직','친구 추천','키몽이 연구'],
    ['30대 · 교사','유튜브 키리누키','라코코 시청'],
    ['20대 · 대학생','유튜브','리듬게임'],
    ['30대 · 그래픽 디자이너','데뷔방송','산책'],
    ['20대 · 엔지니어','다시보기','출퇴근 다시보기']
  ],
  yeongcha:[
    ['비공개 · 공인이라 밝힐 수 없음','비공개','○○방송국'],
    ['비공개 · 직장인','친구 추천','○○구 ○○회사 3년차'],
    ['비공개 · 실제 지인','지인 소개','비밀 유지 필수'],
    ['비공개 · 기록관','클립','폐기된 주문 00:21 소장'],
    ['비공개 · 현직 ○○팀장','추천 방송','회사 몰래 시청'],
    ['비공개 · ○○대 방송부','데뷔방송','매주 ○요일 ○○역에서 시청']
  ]
}
const quips={
  reward:['어?! 미자키몽 귀하다~','공부도 열심히 해!'],
  imcha:['성인키몽 출석!','오늘도 야근 화이팅!','키몽이들 덕분에 정상인 같아요'],
  yeongcha:['익명성은 지켜드립니다~!!!']
}

export function reviewAt(chart:Chart,beat:number):Review {
  const cue=chart.cues.find(c=>c.beat===4*Math.floor(beat/4))!
  return cue.name.slice('cue_ch04_'.length) as Review
}
const next={reward:0,imcha:0,yeongcha:0}
export const survey:Survey[]=Array.from({length:ch04.length/4},(_,i)=>{
  const kind=reviewAt(ch04,i*4)
  const n=next[kind]++
  const [job,source,detail]=responses[kind][n]
  return {kind,job,source,detail,quip:quips[kind][n%quips[kind].length]}
})
export function sheetIndex(chart:Chart,beat:number) {
  if(isRemix(chart.track)) {
    const row=chart.phrases.find(p=>beat>=p.beat && beat<p.beat+p.length)!
    return (ch04.phrases.find(p=>p.pattern===row.pattern)!.beat+Math.floor((beat-row.beat)/4)*4)/4
  }
  const first=ch04.phrases.find(p=>p.pattern===chart.phrases[0].pattern)!
  return Math.floor((Math.max(0,beat)+first.beat)/4)
}
