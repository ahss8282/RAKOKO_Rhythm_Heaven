import bank from './broadcastLines.json'
import { channelCode, encoreTitle, isRemix, sceneTitles, type Scene, type Track } from './ChartLinter'
import { studioChat } from '../stages/studioChat'
import { publicUrl } from '../publicUrl'

export type Broadcast = Scene | 'launcher' | 'encore'
export type Channel = 'hub' | Broadcast
type Reaction = 'hype' | 'miss'
type Result = 'clear' | 'retry'
type Feed = { title:string } & Record<'play' | Reaction | Result, readonly string[]>

function relay(title:string,play:string[],hype:string,miss:string,clear=play[2]):Feed {
  return {title,play,hype:[hype,play[1]],miss:[miss,play[3]],clear:[hype,clear],retry:[miss,play[0]]}
}

export const emotes=['haikoko','raba','peek','zero','giteuk','onyx','mask','ingjja','mpose','petition'] as const
export type Emote=typeof emotes[number]
const codes=new RegExp(':('+emotes.join('|')+'):','g')
export function inlineChat(line:string) {
  return line.split(codes).map((part,i)=>{
    if(i%2===0) return document.createTextNode(part)
    const img=document.createElement('img')
    img.alt=':'+part+':'
    img.src=publicUrl('assets/emotes/'+part+'.png')
    img.width=img.height=26
    return img
  })
}

const feeds:Record<Channel,Feed> = {
  bongpang:{
    title:'[봉누도2] 오구라함마의 봉팡 택배 포장', play:bank.bongpang,
    hype:['이렇게 성실한 함마 처음 봐요 ㅋㅋ', '한 줄 꽉 찼다!', '애들 대학 가자 :haikoko:', '유학비 모이는 중 ㅋㅋ'],
    miss:['저기 빈칸 하나요 :peek:', '다음 소리 듣고 다시 담자!', '한 칸 비었어요 함마님'],
    clear:['포장을 완료했습니다!', '그 다음날 기사까지 났어 ㅋㅋ', '눈물 젖은 맥주병 ㅠㅠ'],
    retry:['다시 포장대 앞으로!', '소리 먼저 듣고 한 칸씩!']
  },
  ch10:relay(sceneTitles.ch10,bank.ch10,'코코야 혼자 다 맞히네','손이 버저보다 빨랐다 ㅋㅋ'),
  launcher:relay('도전! 기특벨 · 딴겜 설치 사고',bank.launcher,'기~특! :giteuk:','잠깐만 목록 다시 봐요 ㅋㅋ'),
  ch11:relay(sceneTitles.ch11,bank.ch11,'메에에에 고음 뚫렸다!!','한 박 쉬고 다시 통!','염소 비브라토 대성공!'),
  signoff:relay(sceneTitles.signoff,bank.signoff,'방종 뽀뽀 처리 완료♡ :haikoko:','반려 도장이 밀렸어요 :petition:'),
  ch03:{
    title:sceneTitles.ch03, play:['6위는 서부 막차 탑승!', '7위는 내일 만나요', '국경선에 걸렸다 ㅋㅋ', '아침 운세를 밤에 보네'],
    hype:['어흐아사 역전 가자!!','7위에서 한 칸만 더!'], miss:['이쪽은 죄다 파란색이야 ㅠ','동부에 한 명 더요'],
    clear:['서부 막차 탑승!!','오늘 운세는 우리가 바꿨다'], retry:['내일은 제발 서부로…','기적 소리 듣고 두 번!']
  },
  ch05:{
    title:sceneTitles.ch05, play:['양지 가면 장착 완료 :mask:', '음지 중 양지라더니 ㅋㅋ', '방금 엠포즈라고 하셨나요 :mpose:',
      '오늘 처음 뵙겠습니다', '참으로 단정한 채팅창이네요', '이 채널은 늘 이렇습니까'],
    hype:['가면 벗겨졌다 ㅋㅋ :ingjja:', '눈부셔서 못 버티네 ㅋㅋ', '뿌뿌 한마디에 뉴비인 척 들켰네 ㅋㅋ'], miss:['정중하게 박수 드립니다 👏','아 너무 건전해서 부담스러워요...'],
    clear:['초면인 분들 내일도 처음 뵙겠습니다 :mask:', '고인물 검거 완료!'], retry:['저 방금 들어왔는데요 :peek:', '다시 초면부터 시작해요']
  },
  sebae:{
    title:sceneTitles.sebae, play:['세뱃돈은 제가 드릴게요', '방석 하나 더 가져올게요', '세배 대기 몇 번이에요?'],
    hype:['장구에 맞춰 꾸벅!', '복주머니 터졌다!!'], miss:['다리 풀린다 ㅠ','물 한 모금만 마셔요'],
    clear:['세배 그만!! 코코야 좀 쉬어!!', '양쪽에서 같이 일으켜 드려요!'], retry:['이번 설에는 진짜 한 번만!', '방석부터 다시 펴자']
  },
  ch08:relay('함마야, 너는 몇 명이니?',[
    '하나 둘 셋… 넷? :peek:', '의자는 세 개인데요', '도시락까지 챙겨 왔네', '한 자리만 더 줘요', '함마야 다시 세어 봐'
  ],'네 명 모두 출석!','의자 하나 어디 갔지?'),
  ch09:relay('봉누도2 · 주유소 두 곳, 차량 0대',[
    '차는 어디 갔어요? :zero:', '여기 주유소만 두 곳', '키몽이들 달려!!', '검댕 묻었어 ㅋㅋ', '오늘도 걸어서 퇴근'
  ],'네 걸음 만에 탈출!','연기가 자욱하네'),
  fever:relay('FEVER LIVE · '+sceneTitles.fever,[
    '전 채널 다 모였다!', '오프닝이 돌아왔어', '키몽이 전원 집합!! :haikoko:', '하나 둘 셋 ON AIR!', '민트빛 물결이다'
  ],'무대 찢었다!!','다시 큐 주세요!'),
  ch12:relay('CH.12 피날레 · 마지막 방종 민원',bank.ch12,'[반려!] 도장 소리 찰지다! :petition:','도장 한 번 더 부탁드려요'),
  encore:{
    title:encoreTitle,
    play:bank.encore,
    hype:['내 아내임ㅋㅋ :haikoko:'],miss:['한 번 더!!'],
    clear:['코코야 잘자라~ 💚', '무사고 달성! :haikoko:'],
    retry:['내일도 출석! :haikoko:','내일 또 봐!']
  },
  hub:{
    title:'오늘은 진짜 준비 다 해왔어',
    play:[
      '라하~ 오늘도 무사고 가자!', '오늘은 어떤 방송인가요', '방제부터 불안한데 ㅋㅋ',
      '오닉스 주문 언제 해요', '스타 엘리전 다시 보고 싶다', '생태조사 결과 궁금하다',
      '데뷔 방송부터 정주행 가자', '오늘의 선곡은?', '모캡 세팅 됐나요?', '키몽이들 출석 체크~',
      '오늘도 생방 사수 성공', '저는 터렛에 한 표요', '첫 방송 때부터 봤어요', '싱크 체크하고 올게요',
      '시트 준비하셨나요', '무사고 기록 이어가자', '라코코 왔다!'
    ],
    hype:['드디어 방송 시작!', '무사고 기록 가보자!'],
    miss:['방장 준비 다 한 거 맞죠?', '시작 전부터 사고인가요 ㅋㅋ'],
    clear:['오늘도 무사고!', '다음 채널 가자~'],
    retry:['한 번 더 고르자', '다시 준비하면 돼요!']
  },
  ch01:{
    title:'[데뷔] 오늘은 진짜 완벽한 오프닝',
    play:[
      '머리카락 움직이는데?', '숨 쉬는데?', '대본이 휴짓조각 ㅋㅋ', '아직 나오시면 안 됩니다!!',
      '짜잔 등장 ㅋㅋ', '거기 다 보여요', '셋 둘 하나!', '대기 화면 맞죠?', '귀가 보이는데요',
      '감독님 신호 주세요', '데뷔부터 생방의 맛 ㅋㅋ', '자 이제 나오세요!',
      '큐카드 뒤에 누구세요', '채팅창도 숨 참는 중', '아직이래요 아직!', '카메라 켜졌다', '첫인사 두근두근'
    ],
    hype:['타이밍 완벽했다!', '짜잔~ 라하!', '데뷔 무대 찢었다 ㅋㅋ', '감독님도 박수 친다'],
    miss:['아직 나오시면 안 된다고요 ㅋㅋ', '대기 화면으로 돌아가요!', '큐 사인 다시요 ㅋㅋ'],
    clear:['데뷔 무사고 성공!!', '오프닝 완벽했다', '라코코 데뷔 축하해~', '이 장면 클립 따자'],
    retry:['오프닝 한 번 더!', '감독님 다시 큐 주세요', '이번엔 숨어 있어요 ㅋㅋ', '데뷔 리허설이었다고 하자']
  },
  ch02:{
    title:'폐기된 주문은 절대 안 읽습니다',
    play:[
      '00:21 박제 완료', '크리스탈 오닉스 가즈아!', '왜 다 외우고 있냐고 ㅋㅋ', '부적 소환 미쳤다',
      '귀여워서 봐준다', '폐기했다면서요 ㅋㅋ', '종소리 들린다', '키몽이 또 소환됐어',
      '다 같이 주문 외우는 중', '한 박자 쉬고!', '오닉스 떼창 준비', '이 주문 누가 살려냈냐 ㅋㅋ',
      '귀가 쫑긋 ㅋㅋ', '폐기한 게 몇 번째예요', '한 마리씩 늘어나네', '벌써 따라 부를 수 있음', '부적 갖고 싶다'
    ],
    hype:['크리스탈 오닉스!!', '소환진 빛난다!', '00:21 또 돌려보자 ㅋㅋ', '부적 군단 늘어난다!'],
    miss:['주문 꼬였다 ㅋㅋ 폐기!!', '키몽이 도망간다 ㅋㅋ', '종소리 다시 들어봐요!'],
    clear:['소환진 완벽 전개!!', '오닉스 소환 성공!', '부적 전원 출석!', '이제 폐기 못 하겠다 ㅋㅋ'],
    retry:['주문 다시 외워보자!', '폐기 취소 ㅋㅋ', '오닉스 한 번만 더!', '00:21부터 다시 듣자']
  },
  ch04:{
    title:'[2/26] 키몽이 생태조사 (익명 보장)',
    play:[
      '10대 미자키몽 귀하다~', '20대 성인키몽 출석!', '키몽이들 덕분에 제가 정상인 같아요',
      '익명성은 지켜드립니다~!!!', '구글 시트 꿀잼 ㅋㅋ', '30대 키몽이도 있어요!',
      '응답자 직업이 왜 이렇게 다양해요', '비공개는 두 번 꾹꾹!', '미자키몽 공부도 열심히 해~',
      '저도 퇴근하고 시청 중', '성인 비율 실시간이네', '키몽이 생태조사 나도 참여했다!',
      '다들 어디서 유입됐어요?', '제 답변 언제 나오나요', '검은색 칠하는 거 봐 ㅋㅋ', '취미가 키몽이 연구요?',
      '저도 데뷔방송부터 봤어요'
    ],
    hype:['도장 소리 찰지다!', '시트 정리 속도 봐 ㅋㅋ', '익명 보장 확실하다', '통계 쌓이는 거 봐!'],
    miss:['도장 잘못 찍었어요 ㅋㅋ', '시트 한 줄 밀렸나요? :giteuk:', '응답 다시 확인해요!'],
    clear:['생태조사 통계 완료!', '24건 전부 확인!', '키몽이들 조사 끝~', '익명도 지켰다!'],
    retry:['생태조사 재검토 가자!', '도장 다시 꺼내요', '비공개는 두 번이에요!', '다음 시트 열어 주세요']
  },
  ch06:{
    title:'모캡 캘리브레이션 금방 끝나요',
    play:[
      ...studioChat.start.slice(2,4), ...studioChat.pose.slice(0,2), studioChat.process[1],
      studioChat.curtain[1], studioChat.complete[1], ...studioChat.start.slice(4),
      studioChat.curtain[0], studioChat.process[0], studioChat.curtain[2]
    ],
    hype:studioChat.pose,
    miss:studioChat.miss,
    clear:studioChat.complete,
    retry:['모캡 다시 맞춰보자!', '다시 N포즈!', '트래킹 돌아와요', '이번엔 네 걸음 끝까지!']
  },
  ch07:{
    title:'[우주캠프] 테란 라코코 출격!',
    play:[
      '터렛 두 개 남았어요!!', '본진은 다 탔는데 터렛 둘은 멀쩡해 ㅋㅋ', '저그 온다!!', '미리 깔아둔 마인!!',
      '왼쪽으로 한 무리 더!', '두 번째 마인까지 밟겠는데?', '이게 엘리전이지 ㅋㅋ',
      '마인 밟으러 온다', '두 개로 버틴다고?', '눈물 없이 볼 수 없는 명승부',
      '본진 어디 갔어요 ㅋㅋ', '제발 터렛만은!', '키몽이들 정찰 중', '저그 또 온다!',
      '마인 위치가 예술이다', '테란 라코코 믿는다', '양쪽 다 살리자!', '아직 안 끝났다!'
    ],
    hype:['저그가 마인 밟고 터졌다!!', '영웅 마인!!!', '두 번째 부대까지 펑!', '연쇄 폭발 미쳤다 ㅋㅋ'],
    miss:['위험! 터렛 피격 경고!', '터렛 쪽으로 샜다!', '저그가 밀고 들어온다!'],
    clear:['우리마을의 영웅이야!!!', '터렛 2기 끝까지 생존!!', '31:23 패자전 생존!', '영웅 마인이 해냈다!'],
    retry:['마인 쪽으로 유인해 봐요!', '다시 좌우 경보부터!', '다음 판은 이긴다!', '터렛 둘 믿고 한 판 더!']
  }
}

// Keep scene-specific reactions and older viewer pools. The source bank uses
// stable scene IDs so renumbering a channel never changes its conversation.
export const channelFeeds:Record<Channel,Feed>=feeds
for(const [key,feed] of Object.entries(channelFeeds)) {
  const id=key as Channel
  if(id in bank && id!=='ch12' && id!=='encore') {
    const added=bank[id as Exclude<keyof typeof bank,'final'>]
    const play=[...new Set([...added,...feed.play])]
    if(id==='hub') play.splice(8,0,'오늘은 0일 차 탈출하자 :zero:', '이제 곧 시작이야 :peek:', '하이코코! :haikoko:')
    if(id==='ch06') play.splice(5,0,':mpose: :mpose:')
    feed.play=play
  }
  feed.clear=[...feed.clear,...bank.clear]
  feed.retry=[...feed.retry,...bank.retry]
}
const remixClear=[...bank.remixClear,...channelFeeds.encore.clear]

export function previewLine(channel:Scene) {
  const pool=channelFeeds[channel].play
  return pool.find(s=>s.includes(':'))??pool[0]
}

// Each cut gets fresh cursors. Several judgments in one chat interval produce
// at most one reaction, without skipping the next regular viewer message.
export class ChannelChat {
  readonly lines:Feed
  readonly divider:string
  private cursors={play:0,hype:0,miss:0,result:0}
  private reaction?:Reaction
  private result?:readonly string[]
  private intro:string[]=[]

  constructor(readonly channel:Channel,part2Fever=false,final=false) {
    const feed=channel==='fever' && part2Fever?channelFeeds.ch05:channelFeeds[channel]
    const intro=final?bank.final[channel as keyof typeof bank.final]:undefined
    this.lines=intro?{...feed,play:[...intro,...feed.play]}:feed
    this.divider=channel==='hub'?'채널 선택':channel==='encore'?'방종 확정 · 무사고 1일 차':
      channel==='fever'?'FEVER LIVE':channel==='launcher'?'CH.10 딴겜 설치 사고':
      channel==='ch12'?'CH.12 피날레':channelCode(channel)+' '+sceneTitles[channel]
  }
  react(kind:Reaction) {
    if(this.reaction!=='miss') this.reaction=kind
  }
  finish(clear:boolean,nearMiss=false,accuracy=0,track?:Track) {
    this.intro=[]
    if(!clear && nearMiss) this.intro.push(...bank.nearMiss)
    if(!clear && accuracy>=50) this.intro.push(...bank.stumble)
    // The last cut can be a regular chapter, FEVER, or the offline encore.
    this.result=clear?this.lines.clear:this.lines.retry
    if(clear && track && isRemix(track)) this.result=remixClear
    this.cursors.result=0
  }
  get bursting() {
    return !!this.result && this.cursors.result<this.result.length
  }
  next() {
    if(this.intro.length) return this.intro.shift()!
    if(this.result) return this.result[this.cursors.result++%this.result.length]
    const kind=this.reaction??'play'
    this.reaction=undefined
    const pool=this.lines[kind]
    return pool[this.cursors[kind]++%pool.length]
  }
}
