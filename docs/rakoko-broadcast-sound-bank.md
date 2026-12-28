# 🎙️ 라코코 RAKOKO 방송 원음 & 보이스 뱅크 카탈로그

**조사 기준일 2026.12.27 · Game7 음성 교체 및 차기 팬게임 공용 소재**

이번 조사에서 가장 먼저 확보할 가치가 높은 원음은 **잉쨔, 서부·동부 운세 발표, 봉팡 대학 드립, 뿌뿌, 방종 뽀뽀, 모캡 수리 후 사악한 웃음**입니다.

특히 `잉쨔`는 실제 방송 대사를 적어 놓은 클립 게시글까지 찾았고, Game7에서 해당 음성이 재생되는 경로도 확인했습니다.

저장소는 읽기 전용으로 조사했습니다. 파일 수정, 음원 다운로드, TTS 생성, 빌드 작업은 수행하지 않았습니다.

---

## 조사 결과 및 신뢰도

| 조사 항목 | 결과 |
|---|---|
| 현재 SFX 매니페스트 | **169개** |
| Gemini TTS 음성 정의 | **26개** — cue 12개, hit 8개, react 6개 |
| `audio/voice-defaults/` 캐시 | 41개 WAV, 현행 정의 26개 및 구형 캐시 15개 |
| `audio/voice-overrides/` | 교체 WAV 0개 |
| 현재 합본 검증 | SHA-256 일치, 개별 WAV와 169개 PCM 모두 일치 |
| 외부 조사 | 공식 유튜브, 다시보기, 쇼츠, 치지직, 팬 클립 채널, 위키, 봉누도 클립 아카이브, 커뮤니티 |
| 방송 원음 직접 청취 | **미완료** |
| 실제 발성 시작점 및 잡음 실측 | **미완료** |

공개 유튜브 자막을 직접 조회하는 명령은 네트워크 접근 승인 요청이 실패했고, 브라우저 접근 환경도 사용할 수 없었습니다. 따라서 이번 보고서는 공개 검색 결과와 프로젝트에 남아 있는 기존 자막·영상 조사 기록을 교차 대조한 결과입니다.

### 출처 표기 기준

| 표기 | 의미 |
|---|---|
| **자막** | 기존 프로젝트 조사에서 확인한 유튜브 자동 자막 구간 |
| **화면** | 기존 조사에서 실제 영상 화면이나 편집 자막을 확인한 시점 |
| **인용** | 공개 게시글이 라코코의 발언으로 명시한 문구 |
| **제목** | 영상·쇼츠·클립 제목에서 확인한 소재 |
| **진입점** | 게시자 안내 또는 원본 연결 링크에 명시된 재생 위치 |
| **탐색** | 관련 방송은 특정했지만 목표 대사 존재 여부는 미확인 |

**아래의 예상 길이는 원음을 편집했을 때의 목표 길이입니다.** 잡음 위험 역시 방송 환경과 편집 형태를 바탕으로 추정했습니다. 이번 조사에서 청취로 확정한 무잡음 원음은 없습니다.

---

# 1. Game7 TTS 대체 추천 TOP 후보표

## 1-1. 우선 확보할 방송 원음

- **S** — 가장 먼저 확보하고 게임에서 비교할 후보
- **A** — 적합성이 높지만 발화·화자·잡음 확인 필요
- **B** — 대사 각색이나 게임 연출 조정까지 고려할 후보

| 우선 | 화면 CH / 현재 SFX ID | 현재 음성 → 방송 원음 후보 | 출처 및 재생 위치 | 예상 길이 / 잡음 위험 | 적용 판단 |
|---|---|---|---|---|---|
| **S** | CH.06 `hit_ch05_imcha` → `hit_ch05_crack` | 잉쨔! → **잉쨔!** | [12/12 임차잉쨔잉쨔 클립](https://m.fmkorea.com/index.php?category=1870040675&document_srl=10650733422&mid=ib) · 인용 | 0.16~0.30초 / 중~높음 | 320ms 이내 한 번만 분리. 최우선 |
| **S** | CH.07 `cue_ch03_west_calm` | 서부네요! → **서부** | [7/4 운세 2:16:13~39](https://www.youtube.com/watch?v=bDwPyfYOjUQ&t=8173s) · 자막 | 0.25~0.55초 / 낮음~중간 | 방향 정보가 그대로 유지됨 |
| **S** | CH.07 `cue_ch03_east_calm` | 동부네요! → **동부** | [7/4 운세 2:16:13~39](https://www.youtube.com/watch?v=bDwPyfYOjUQ&t=8173s) · 자막 | 0.25~0.55초 / 낮음~중간 | 서부와 같은 방송에서 확보 권장 |
| **S** | CH.09 `react_bongpang_college` | 대학 가자! → **대학** 또는 대학 보내야 | [봉누도2 Ep.3 02:10~02:37](https://www.youtube.com/watch?v=R9XugsPQDQU&t=130s) · 자막 | 0.25~0.75초 / 높음 | 원문 확인도가 높음. 580ms 상한 주의 |
| **S** | CH.06 `hit_ch05_cringe_1` | 으악! → **어?!** | [12/16 도네 반응](https://m.fmkorea.com/index.php?category=1870040675&document_srl=10662486607&mid=ib&order_type=desc&page=2) · 인용 | 0.12~0.23초 / 중간 | 230ms 제한에 적합 |
| **S** | CH.06 `hit_ch05_cringe_2` | 양지 싫어! → **뭐엇?!** | [같은 도네 반응](https://m.fmkorea.com/index.php?category=1870040675&document_srl=10662486607&mid=ib&order_type=desc&page=2) · 인용 | 0.23~0.46초 / 중간 | 첫 번째 반응과 한 쌍으로 사용 |
| **A** | CH.07 `cue_ch03_climb_dragon` | 용띠는? → 용띠 발음 | [7/11 3:57:42~58](https://www.youtube.com/watch?v=Sd9Oc8NZvb8&t=14262s) · [3:59:27~35](https://www.youtube.com/watch?v=Sd9Oc8NZvb8&t=14367s) · 자막 | 0.30~0.52초 / 낮음~중간 | 용띠 순위 발표 확인. 의문형 여부 미확인 |
| **A** | CH.06 `cue_ch05_slip_1` | 초면인데 뿌뿌 주세요! → **뿌뿌** | [공식 7만 팔로워 기념 뿌뿌](https://www.youtube.com/watch?v=As8ZcWNTzus) · [전체 34초 확인](https://ranktube.co.kr/video/As8ZcWNTzus) · 제목 | 0.28~0.65초 / 중간 | 740ms 안에 들어갈 가능성 높음. 후원자 역할 변화 주의 |
| **A** | CH.10 `react_ch10_giteuk` | 기특해! → **기특** | [먼플리 부산갈매기](https://www.monpli.net/theme/bongnudo2/playlist/0000000043/) · ‘마지막까지 기특하네’ 18초, ‘마지막까지 기~특’ 52초 · 제목 | 0.25~0.52초 / 높음 | 라코코 시점 클립. 실제 발언자 확인 필수 |
| **A** | CH.05 `hit_ch07_mine_boom` | 와아! → 승리 직후 환호 | [우주캠프 본인 시점 3:01:00](https://www.youtube.com/watch?v=F4NzhcKA1Bc&t=10860s) · [3:01:10](https://www.youtube.com/watch?v=F4NzhcKA1Bc&t=10870s) · 화면 | 0.18~0.35초 / 높음 | 승리 팝업 확인. 환호의 실제 내용은 청취 필요 |
| **A** | CH.03 `hit_ch06_complete` | 보정 완료! → 짧은 사악한 웃음 | [모캡 다 고치고 사악하게 웃는 라코코](https://www.fmkorea.com/10621591123) · 제목 | 0.35~0.80초 / 중간 | 웃음 첫 덩어리만 580ms 이내 사용 |
| **A** | CH.02 `react_ch02_phrase_clear` | 와! → **뿌!** | [7만 팔로워 기념 뿌뿌](https://www.youtube.com/watch?v=As8ZcWNTzus) · 제목 | 0.12~0.25초 / 중간 | 첫 음절을 분리할 수 있을 때 유효 |
| **B** | CH.06 `hit_ch05_cringe_2` | 양지 싫어! → 보지 마! | [공식 보지마!!!](https://www.youtube.com/watch?v=ei3NQktmAbw) · [영상 정보](https://ranktube.co.kr/video/ei3NQktmAbw) · 제목 | 0.35~0.65초 / 중~높음 | 470ms 이내 자연스러운 테이크 필요 |
| **B** | CH.07 `react_ch03_boarded` | 서부 탑승! → 서부! | [7/4 운세 발표 2:21:01~24](https://www.youtube.com/watch?v=bDwPyfYOjUQ&t=8461s) · 탐색 | 0.25~0.50초 / 낮음~중간 | 운세 안내와 다른 억양을 확보할 때 추천 |
| **B** | CH.12 `hit_ch12_stamp` | 반려! → 아니! | [하미 아니라고](https://m.fmkorea.com/10671307609) · 제목, 첨부명상 8.91초 | 0.18~0.32초 / 중간 | 거절 의미는 유지되지만 반려 도장 연출과 대사 차이 발생 |

### 가장 좋은 발견 세 가지

#### ① 잉쨔 연타 원본

[2026년 12월 12일 치지직 클립 게시글](https://m.fmkorea.com/index.php?category=1870040675&document_srl=10650733422&mid=ib)에 다음 발언이 라코코 대사로 명시돼 있습니다.

> 저거 매달아!! 저거 임차잉쨔잉쨔!

이 클립 하나에서 최소 네 가지 소재를 찾을 수 있습니다.

| 추출 대상 | 활용처 |
|---|---|
| 임차 | 경고, 도장, 임시 차단 |
| 첫 번째 잉쨔 | Game7 고인물 검거 |
| 두 번째 잉쨔 | 반복 입력용 변형 |
| 매달아!! | 차기 팬게임 보스 공격 명령 |

[나무위키 미러의 방송 밈 설명](https://d.namu.moe/w/라코코)과 [소나위키](https://sona.wiki/w/라코코)에서도 잉짜·잉쨔가 임시 차단에서 유래한 발음임을 확인했습니다.

**Game7의 정체성을 살리기 좋은 최우선 원음입니다.**

#### ② 봉팡 대학 드립

프로젝트 [README.md의 CH.09 조사 기록](./README.md#L62)에 따르면 다음 구간에서 실제 자동 자막이 확인됐습니다.

- [01:47](https://www.youtube.com/watch?v=R9XugsPQDQU&t=107s) — 포장 작업대
- [01:49](https://www.youtube.com/watch?v=R9XugsPQDQU&t=109s) — 피규어 포장 및 후원
- [02:00](https://www.youtube.com/watch?v=R9XugsPQDQU&t=120s) — 휴대폰 포장
- **[02:10~02:37](https://www.youtube.com/watch?v=R9XugsPQDQU&t=130s) — 자녀 대학 및 독일 미대 이야기**
- [02:38~02:50](https://www.youtube.com/watch?v=R9XugsPQDQU&t=158s) — 관련 기사에 놀라는 반응

자막에 기록된 핵심 문장은 **“저 애들 대학 보내야 돼요.”**입니다.

Game7에는 `대학` 중심의 짧은 컷을 사용하고, 차기 팬게임을 위해 원문 전체와 독일 미대 이야기, 이후 놀라는 반응까지 별도로 보존하는 방식을 추천합니다.

#### ③ 서부·동부 운세 발표

[7월 4일 방송 2:16:13~39](https://www.youtube.com/watch?v=bDwPyfYOjUQ&t=8173s)에서 용띠가 서부에서 동부로 내려갔다는 설명이 기존 자동 자막 조사로 확인됐습니다.

같은 방송에서 양쪽 발음을 확보하면 음색과 마이크 환경을 맞추기 좋습니다.

추가 대조 구간도 확보했습니다.

| 다시보기 | 기존 조사에서 확인한 내용 |
|---|---|
| [7/4 2:21:01~24](https://www.youtube.com/watch?v=bDwPyfYOjUQ&t=8461s) | 쥐·용·닭·말·소·개 순위 발표 |
| [7/11 3:57:42~58](https://www.youtube.com/watch?v=Sd9Oc8NZvb8&t=14262s) | 용띠 6위와 쥐띠 7위 경계 |
| [7/11 3:59:27~35](https://www.youtube.com/watch?v=Sd9Oc8NZvb8&t=14367s) | 순위 설명 |
| [7/11 4:00:03~09](https://www.youtube.com/watch?v=Sd9Oc8NZvb8&t=14403s) | 슈레딩거띠 농담 |
| [8/9 3:44:29~43](https://www.youtube.com/watch?v=iGDA_9ecpr0&t=13469s) | 닭 7위, 용 6위 등 발표 |
| [8/9 3:49:24](https://www.youtube.com/watch?v=iGDA_9ecpr0&t=13764s) | 추가 순위 발표 |

출처는 [프로젝트 음성 제안 조사 문서](./docs/part3-and-voice-proposals.md#L74)입니다.

---

## 1-2. CH.01~12 전체 음성 인벤토리

현재 [voices.py](./scripts/audio-pipeline/voices.py#L35), [banks.json](./src/engine/banks.json), [sfx-manifest.json](./public/audio/sfx-manifest.json)을 교차 대조했습니다.

화면상 채널 번호와 내부 이름이 다른 부분이 있어 주의해야 합니다. 아래 숫자는 `voices.py`의 **최대 허용 길이(ms)**입니다.

| 화면 채널 | 내부 ID | 현재 음성 정의 | 대체 방향 |
|---|---|---|---|
| CH.01 데뷔 사고 | `ch01` | TTS 없음 | 라하, 카메라 당황음 추가 |
| CH.02 폐기된 주문 | `ch02` | `react_ch02_phrase_clear` 와! 280 | 짧은 환호·뿌 |
| CH.03 모캡 | `ch06` | `cue_ch06_walk_call` 걷기! 320<br>`cue_ch06_once_more` 한 번 더! 350<br>`hit_ch06_complete` 보정 완료! 580 | 시스템 안내 유지, 성공 반응 교체 우선 |
| CH.04 키몽이 생태조사 | `ch04` | TTS 없음 | 잉쨔·영차·웃음 추가 검토 |
| CH.05 스타크래프트 | `ch07` | `hit_ch07_mine_boom` 와아! 350 | 실제 승리 환호 |
| CH.06 유입 설명회 | `ch05` | `cue_ch05_dono_1` 오늘 처음 왔어요! 720<br>`cue_ch05_dono_2_v2` 감기 조심하세요! 720<br>`cue_ch05_meal` 식사는 하셨나요? 720<br>`cue_ch05_slip_1` 초면인데 뿌뿌 주세요! 740<br>`cue_ch05_slip_2` 뉴비인데 엠포즈 해주세요! 780<br>`hit_ch05_cringe_1` 으악! 230<br>`hit_ch05_cringe_2` 양지 싫어! 470 | 후원 안내와 라코코 리액션 역할 분리 |
| CH.07 운세 | `ch03` | `cue_ch03_west_calm` 서부네요! 640<br>`cue_ch03_east_calm` 동부네요! 640<br>`cue_ch03_climb_dragon` 용띠는? 520<br>`cue_ch03_climb_tiger` 호랑이띠는? 560<br>`react_ch03_boarded` 서부 탑승! 520<br>`react_ch03_blue` 올 블루! 360 | 발표 원음 확보 최적 채널 |
| CH.08 세배 | `sebae` | TTS 없음 | 절할 때 기합·지친 숨소리 추가 |
| CH.09 봉팡 | `bongpang` | `react_bongpang_complete` 포장 완료! 490<br>`react_bongpang_college` 대학 가자! 580 | 오구라 함마 RP 원음 |
| CH.10 기특벨 | `ch10` | `react_ch10_giteuk` 기특해! 520 | 실제 화자 확인 후 교체 |
| CH.11 노래방 | `ch11` | `cue_ch11_vibrato` 고음! 310 | 비선율적 감탄사·기합 |
| CH.12 방종 | `signoff` | `hit_ch12_stamp` 반려! 320 | 거절 리액션, 뽀뽀 효과 |
| FINAL 및 공용 소재 | `final-remix` | `hit_ch05_imcha` 잉쨔! 320<br>`hit_ch05_yeongcha` 영차! 320<br>`hit_ch12_encore` 무사고 일일차! 라바! 1650 | 실제 사용 여부 구분 필수 |

### 현재 코드에서 확인한 중요한 예외

**1. `hit_ch05_imcha`를 교체하면 CH.06에도 영향을 줍니다.**

[effects.py](./scripts/audio-pipeline/effects.py#L373)에서 이 음성을 `hit_ch05_crack`에 12ms 뒤로 섞습니다. 실제 배포 WAV도 비교했으며, 12ms 정렬 후 160~300ms 구간의 파형 상관계수가 약 **0.9999**였습니다.

따라서 `hit_ch05_imcha.wav`가 실제 잉쨔 원음을 넣을 핵심 파일입니다.

**2. `hit_ch05_yeongcha`는 현재 직접 재생되는 경로를 확인하지 못했습니다.**

CH.04에서 실제 사용하는 `hit_ch04_yeongcha`는 별도의 효과음입니다. 영차 원음을 확보하면 이쪽에 추가하는 편이 효과적입니다.

**3. `hit_ch12_encore`는 현재 엔딩에서 재생되지 않습니다.**

[Reactions.ts](./src/stages/Reactions.ts#L138)와 [FINAL 테스트](./tests/final-remix.test.ts#L110)에서 확인했습니다.

- CH.12의 음성 반려 도장 — 30박, 59박
- FINAL의 음성 반려 도장 — 430박
- FINAL 마지막 입력 — 436박 `hit_signoff_offline`
- 현행 엔딩 문구 — 오늘도 고생했어, 잘자라~

실제 잘자라 원음을 확보하더라도 `hit_ch12_encore.wav`만 교체하면 들리지 않습니다.

**4. Remix는 본편 음성을 공유합니다.**

| 트랙 | 공유 범위 |
|---|---|
| REMIX 1 | CH.01~04 |
| REMIX 2 | CH.05~08 |
| FINAL REMIX | CH.01~12 본편 뱅크 및 엔딩 효과 |
| M1 전환 | CH.02와 CH.03 |

또한 REMIX 2의 스타 구간에는 마인 폭발 C 패턴이 없습니다. `hit_ch07_mine_boom` 교체 효과는 본편과 FINAL에서 우선 확인해야 합니다.

---

## 1-3. 추가 원음 적용 후보 — 현재 TTS가 없는 효과음

실제 게임에서 체감 효과가 클 수 있는 항목들입니다.

| 우선 | 현재 SFX ID | 추가할 원음 | 출처 | 예상 길이 / 위험 |
|---|---|---|---|---|
| **S** | `cue_signoff_kiss` | 입술로 내는 쪽 소리 | [한복 공개 클립](https://www.fmkorea.com/10364744460) · 인용 | 0.08~0.22초 / 중간 |
| **S** | `hit_signoff_heart` | 실제 방종 뽀뽀 | [모음집 00:20](https://www.youtube.com/watch?v=VITMocn6oY8&t=20s) · [00:35](https://www.youtube.com/watch?v=VITMocn6oY8&t=35s) · 화면 | 0.10~0.24초 / 중간 |
| **S** | `hit_ch04_imcha` | 잉쨔! | [임차 연타 클립](https://m.fmkorea.com/index.php?category=1870040675&document_srl=10650733422&mid=ib) · 인용 | 0.16~0.30초 / 중~높음 |
| **A** | `hit_ch01_miss` | 어..? | [치지직 kjs28YVCQk](https://chzzk.naver.com/clips/kjs28YVCQk) · [게시글 인용](https://m.fmkorea.com/10671656242) | 0.15~0.30초 / 중~높음 |
| **A** | `cue_ch02_hush` | 씁, 짧은 들숨 | [씁하씁하 팬 클립](https://www.youtube.com/watch?v=xwvBu9uokT0) · 제목 | 0.10~0.25초 / 중간 |
| **A** | `hit_ch02_perfect_2` | 딸꾹! | [배경 제거 소리 모음](https://www.youtube.com/watch?v=VDUqEHVowdU) · 제목 | 0.10~0.17초 / 낮음~중간 |
| **A** | `hit_ch06_miss` | 놀라서 짧게 끊기는 비명 | [치지직 모션캡처 오류](https://chzzk.naver.com/clips/4xG2vPC4Gp) · [상황 확인](https://gall.dcinside.com/mini/board/view/?id=virtual_streamer&no=2532214&page=1) | 0.15~0.30초 / 중간 |
| **A** | `react_ch04_pass` | 짧은 웃음 | [모캡 수리 후 웃음](https://www.fmkorea.com/10621591123) · 제목 | 0.15~0.28초 / 중간 |
| **B** | `hit_sebae_up` | 지친 숨 내쉬기 | [세배 2부 58:40](https://www.youtube.com/watch?v=Fy65Xnacwy0&t=3520s) · 화면 | 0.15~0.30초 / 중간 |
| **B** | `hit_ch11_high` | 짧게 튀어나오는 염소 같은 발성 | [짐볼 노래방 1:22:50](https://www.youtube.com/watch?v=Ro0DbUCnsM0&t=4970s) · 화면 | 0.12~0.25초 / 높음 |
| **B** | `hit_ch10_wrong` | 딴겜?! | [11/16 설치 사고](https://www.fmkorea.com/10563358098) · 인용 | 0.22~0.32초 / 높음 |

현재 `hit_ch02_perfect_2`의 음성 상한은 175ms, `react_ch04_pass`는 285ms입니다. 이처럼 짧은 입력에는 딸꾹질, 입술 소리, 짧은 숨소리가 유리합니다.

---

## 1-4. 요청한 대표 대사별 원본 추적 결과

### CH.01 — 데뷔 및 카메라 사고

| 목표 대사 | 원본 | 확인 결과 |
|---|---|---|
| 라하! | [1/18 데뷔 다시보기](https://www.youtube.com/watch?v=Kv03yHk6Fe8) | 영상 확인, 발화 시각 미확인 |
| 라코코입니다! | [2/10 유입 설명회](https://www.youtube.com/watch?v=yETZX_F_3NY) | 자기소개 탐색용 |
| 아 나 카메라!! | [공식 편집본 00:36](https://www.youtube.com/watch?v=kG53Nfw_of8&t=36s) · [00:40](https://www.youtube.com/watch?v=kG53Nfw_of8&t=40s) · [00:42](https://www.youtube.com/watch?v=kG53Nfw_of8&t=42s) · [00:46](https://www.youtube.com/watch?v=kG53Nfw_of8&t=46s) | **기존 화면 조사에서 ‘아 나 카메라’ 자막 확인** |
| 어어?! | [원본 12:00](https://www.youtube.com/watch?v=Kv03yHk6Fe8&t=720s) · [12:30](https://www.youtube.com/watch?v=Kv03yHk6Fe8&t=750s) · [12:40](https://www.youtube.com/watch?v=Kv03yHk6Fe8&t=760s) | 당황 장면 확인, 정확한 발화 미확인 |

카메라 대사는 0.7~1.3초로 예상됩니다. `hit_ch01_miss`에 전체 문장을 압축하기보다 미스 연출이나 스테이지 시작 이벤트에 쓰는 편이 자연스럽습니다.

공식 편집본에는 BGM 크레딧이 있으므로 원음 추출은 데뷔 다시보기를 우선 권장합니다.

### CH.02 — 폐기된 주문과 수치심

| 목표 소재 | 출처 | 확인 결과 |
|---|---|---|
| 갈 길을 잃은 불쌍한 영혼이여… | [흑역사 공개 후 오열하는 팬 클립](https://www.youtube.com/watch?v=kHCabRZQuQI) | 2/20 방송 기반 팬 영상 확인 |
| 주문 공개 직후 부끄러움 | [2/20 다시보기 6:03:00](https://www.youtube.com/watch?v=LX5ufsmZoQE&t=21780s) · [6:03:30](https://www.youtube.com/watch?v=LX5ufsmZoQE&t=21810s) | 화면상 얼굴을 가리는 동작 확인 |
| 크리스탈 오닉스 | [위키 밈 설명](https://d.namu.moe/w/라코코) · [팬카페 원글 링크](https://cafe.naver.com/rakoko/2119) | 팬카페 가입인사 댓글에서 유래했다는 기록. 방송 발성 미확인 |
| 뿌뿌 | [공식 쇼츠](https://www.youtube.com/watch?v=As8ZcWNTzus) | 제목과 전체 길이 34초 확인 |
| 중2병 반응 | [공식 쇼츠 색인](https://ranktube.co.kr/video/BrtazgTzjyI) | 전체 34초. 주문과 관련 있는지는 미확인 |

게임 채팅에 등장하는 `00:21`은 실제 원본의 검증된 타임코드로 사용하지 않았습니다.

### CH.03 — 모캡 N포즈

| 목표 소재 | 원본 위치 | 확인 결과 |
|---|---|---|
| N포즈 | [6/18 새 슈트 방송 1:31:26](https://www.youtube.com/watch?v=KA--sF_jWng&t=5486s) | 자막상 N포즈 대기 안내 |
| M포즈 말장난 | [같은 방송 1:41:01](https://www.youtube.com/watch?v=KA--sF_jWng&t=6061s) | 엠포즈 관련 언급 |
| 엠포즈 요청 | [2/7 레이튼 1부 08:58](https://www.youtube.com/watch?v=q1ZG65-Ujy4&t=538s) | 기존 자동 자막 확인 |
| 엠포즈 추가 언급 | [레이튼 2부 4:38:51](https://www.youtube.com/watch?v=Ei7wO4NO65Q&t=16731s) | 기존 자동 자막 확인 |
| 모캡 캘리브레이션 | [위키 연결 영상](https://www.youtube.com/watch?v=YDPPMm5Xin8) | 장비 안내 음성 관련 자료 |
| 실제 모캡 사고 | [치지직 4xG2vPC4Gp](https://chzzk.naver.com/clips/4xG2vPC4Gp) | 사고 상황 확인, 대사 미확인 |

**‘분명히 N포즈입니다’, ‘M포즈 아니야!’, ‘오픈더도어!’의 정확한 방송 원문은 확보하지 못했습니다.**

특히 N포즈 안내는 모션캡처 장비의 아나운서 음성일 가능성이 높습니다. 기존 Charon 안내 음성을 유지하고, 라코코의 당황·성공 리액션을 더하는 구성이 적절합니다.

### CH.05 — 스타크래프트 터렛 두 개

[게임톡 우주캠프 경기 기사](https://www.gametoc.co.kr/news/articleView.html?idxno=108789)에서 달콤레나와의 패자전에서 터렛 두 개만 남은 상황의 역전승을 확인했습니다.

| 영상 | 우선 탐색 시각 | 용도 |
|---|---|---|
| [라코코 본인 시점](https://www.youtube.com/watch?v=F4NzhcKA1Bc) | [2:52:40](https://www.youtube.com/watch?v=F4NzhcKA1Bc&t=10360s) | 위기·패닉 |
| 같은 영상 | [2:56:00](https://www.youtube.com/watch?v=F4NzhcKA1Bc&t=10560s) | 잔존 병력과 긴박한 교전 |
| 같은 영상 | [3:00:20](https://www.youtube.com/watch?v=F4NzhcKA1Bc&t=10820s) | 엘리전 막바지 |
| 같은 영상 | [3:01:00~10](https://www.youtube.com/watch?v=F4NzhcKA1Bc&t=10860s) | **승리 직전 및 승리 팝업** |
| [소풍왔니 중계](https://www.youtube.com/watch?v=DDH_AyjYv78&t=6780s) | 1:53:00~10 | 터렛 화면 대조 |
| [소풍왔니 편집본](https://www.youtube.com/watch?v=9Z7j84Cp9Zo&t=740s) | 12:20~13:10 | 경기 상황과 승자 확인 |

`터렛 두 개 남았어요!`, `영웅 마인!`, `이겼다!!`의 실제 발언은 아직 확인되지 않았습니다. 영웅 마인이 최후의 일격이었다는 근거도 확보되지 않았습니다.

### CH.06 — 뉴비 도네와 양지 알레르기

| 방송 소재 | 원본 위치 | 확인 내용 |
|---|---|---|
| 처음 왔어요 | [2/10 1:36:14](https://www.youtube.com/watch?v=yETZX_F_3NY&t=5774s) · [3:08:26](https://www.youtube.com/watch?v=yETZX_F_3NY&t=11306s) | 초면을 내세운 질문 |
| 뉴비 검거 | [11/8 5:54:05~12](https://www.youtube.com/watch?v=Srz8J3mwNHg&t=21245s) | 처음 온 시청자에 대한 반응 |
| 뉴비 코스프레 | [팬 쇼츠](https://www.youtube.com/shorts/d4awPzrbImk) | 기존 조사에서 확인한 설정 |
| 더블 피스 요청 | [2/6 55:13~25](https://www.youtube.com/watch?v=5TEsL1zqgvg&t=3313s) | 요청과 거절 |
| 손하트 요청 | [8/9 9:06:11](https://www.youtube.com/watch?v=iGDA_9ecpr0&t=32771s) | 손하트가 안 된다는 답변 |
| 애교 한 번 더 | [7/4 7:08:31](https://www.youtube.com/watch?v=bDwPyfYOjUQ&t=25711s) | 이미 해 줬다는 반응 |
| 손하트 도네에 기겁 | [위키 연결 클립](https://www.youtube.com/watch?v=P-E66nAqkbI) | 당황음 탐색 |

`으악! 양지다!`, `눈부셔!`, `양지 싫어!`의 동일 원문은 미확인입니다.

현재 후원자 역할인 `cue_ch05_dono_*`, `cue_ch05_meal`, `cue_ch05_slip_*`를 전부 라코코의 목소리로 바꾸면 대화의 화자 구분이 흐려질 수 있습니다. **후원은 현재 합성 안내음으로 두고 반응부터 실방송 원음으로 바꾸는 방식**을 추천합니다.

### CH.08~12 — 세배, 봉팡, 기특벨, 노래방, 방종

| 소재 | 원본 위치 | 추천 판단 |
|---|---|---|
| 세배 시작 | [2/17 2부 30:00](https://www.youtube.com/watch?v=Fy65Xnacwy0&t=1800s) | 세배 인사·기합 탐색 |
| 반복해서 절하기 | [30:30](https://www.youtube.com/watch?v=Fy65Xnacwy0&t=1830s) · [31:00](https://www.youtube.com/watch?v=Fy65Xnacwy0&t=1860s) | 짧은 숨소리 탐색 |
| 지친 세배 | [58:30~59:10](https://www.youtube.com/watch?v=Fy65Xnacwy0&t=3510s) | 피로·항복 리액션 |
| 봉팡 | [Ep.3 02:10~02:37](https://www.youtube.com/watch?v=R9XugsPQDQU&t=130s) | 대학 드립 최우선 |
| 기특벨 합방 | [11/16 4:10:30](https://www.youtube.com/watch?v=L2ruf7sUXgw&t=15030s) · [5:09:00](https://www.youtube.com/watch?v=L2ruf7sUXgw&t=18540s) · [5:09:40](https://www.youtube.com/watch?v=L2ruf7sUXgw&t=18580s) | 퀴즈와 설치 사고 관련 장면 |
| 짐볼 노래방 | [3/1 2부 1:22:30](https://www.youtube.com/watch?v=Ro0DbUCnsM0&t=4950s) · [1:23:50](https://www.youtube.com/watch?v=Ro0DbUCnsM0&t=5030s) | 고음 뒤 숨소리·당황 반응 |
| 방종 뽀뽀 | [1~2월 모음집](https://www.youtube.com/watch?v=VITMocn6oY8) · [3/12 개별 클립](https://www.youtube.com/watch?v=kvvW66XjDqk) | 입술 소리와 작별 인사 |

**기특벨의 화자는 특히 주의해야 합니다.** [11월 16일 클립 게시글](https://www.fmkorea.com/10563358098)은 라코코의 발언을 “딴겜이라고? 나 딴겜 깔았어?”로, 기특하다는 반응을 유니의 발언으로 구분했습니다.

---

# 2. 차기 팬게임용 공용 라코코 사운드 뱅크 카탈로그

아래는 Game7의 짧은 박자 제한에서 벗어나 사용할 수 있는 소재입니다. 시간 표시가 없는 링크는 해당 클립이나 제목까지 확인한 후보입니다.

## 2-1. 웃음 · 비명 · 당황 · 피격

| 추천 소재 | 원본 및 근거 | 예상 길이 | 잡음 위험 | 추천 용도 |
|---|---|---:|---|---|
| 사악한 웃음 | [모캡 다 고치고 사악하게 웃는 라코코](https://www.fmkorea.com/10621591123) · 제목 | 0.35~1.2초 | 중간 | 보스 등장, 도발 |
| 황당해서 터지는 웃음 | [이거 왜 만든 거야 반응](https://www.fmkorea.com/10635179835) · 인용 | 0.4~1.5초 | 높음, 영상 음원 | 밈 이벤트 |
| 웃참 실패 | [봉누도 받아주기 힘든 드립 쇼츠](https://www.youtube.com/shorts/HTNG0tnd5Dg) · 탐색 | 0.2~0.8초 | 높음 | NPC 대화 |
| 부끄러워하며 오열 | [흑역사 공개 팬 클립](https://www.youtube.com/watch?v=kHCabRZQuQI) · 제목 | 0.5~1.5초 | 중~높음 | 피격, 흑역사 해금 |
| 보지 말라고!! | [12/12 절규](https://m.fmkorea.com/index.php?category=1870040675&document_srl=10650733422&mid=ib) · 인용 | 0.55~1초 | 중~높음 | 패닉, 경고 |
| 야!!!!!!!! | [오구라함마 입사기 #3](https://wwme.kr/bongnudo2/theme/23) · 인용 | 0.15~0.45초 | 높음 | 피격, 반격 |
| 으아아앙 | [입사기 #10](https://wwme.kr/bongnudo2/theme/23) · 인용 | 0.45~1.2초 | 높음 | 패배, 게임 오버 |
| 어.. 정적 | [치지직 kjs28YVCQk](https://chzzk.naver.com/clips/kjs28YVCQk) · [인용](https://m.fmkorea.com/10671656242) | 0.15~0.35초 | 중~높음 | 잘못된 선택 |
| 어? / 뭐엇? / 리얼이가? | [12/16 도네 반응](https://m.fmkorea.com/index.php?category=1870040675&document_srl=10662486607&mid=ib&order_type=desc&page=2) · 인용 | 각 0.12~0.8초 | 중간 | 단계별 당황 |
| 딴겜이라고? | [기특벨 합방 대참사](https://www.fmkorea.com/10563358098) · 인용 | 0.5~0.9초 | 높음 | 설치 오류, 오답 |
| 초비상 | [공식 쇼츠](https://www.youtube.com/watch?v=EOHygriCuP0) · 제목 | 0.4~0.9초 | 중~높음 | 제한시간 경고 |
| 팬 그림에 기겁하는 반응 | [치지직 8cJgKNZr2V](https://chzzk.naver.com/clips/8cJgKNZr2V) · [위키 설명](https://d.namu.moe/w/라코코) | 0.2~1초 | 중간 | 함정, 이스터에그 |
| 공포게임 비명 | [8/17 공겜 고독방송](https://www.youtube.com/watch?v=lWgtFrSqx7I) · 탐색 | 0.3~1.4초 | 높음 | 피해, 점프스케어 |

## 2-2. 기쁨 · 자신감 · 도발 · 투정

| 추천 소재 | 원본 및 근거 | 예상 길이 | 잡음 위험 | 추천 용도 |
|---|---|---:|---|---|
| 기뻐서 울먹이는 목소리 | [너무 기뻐서 우는 라코코](https://www.youtube.com/watch?v=Kyxtz9Sox_w) · 제목 | 0.5~1.4초 | 중간 | 특별 승리, 엔딩 |
| 좋아! | [좋아 자연스러웠어](https://ranktube.co.kr/video/g2VXbWlCrYY) · 제목 | 0.25~0.5초 | 중간 | 성공, 콤보 |
| 으럇으럇 팡팡팡!! | [공식 유튜브](https://www.youtube.com/watch?v=M-tztNDBDw8) · 제목 | 0.2~1.3초 | 중~높음 | 연속 공격 |
| 들켰구나 | [공식 쇼츠](https://www.youtube.com/watch?v=mQo-QDKZeYU) · 제목 | 0.5~1초 | 중간 | 보스 등장, 정체 공개 |
| 매달아!! | [임차 연타 클립](https://m.fmkorea.com/index.php?category=1870040675&document_srl=10650733422&mid=ib) · 인용 | 0.35~0.7초 | 중~높음 | 공격 명령 |
| 나도 젊다고 | [같은 클립](https://m.fmkorea.com/index.php?category=1870040675&document_srl=10650733422&mid=ib) · 인용 | 0.6~1.2초 | 중~높음 | 투정, 특수 패배 |
| 하지 말라고~ | [ASMR 중 도네 반응](https://www.fmkorea.com/10692683777) · 인용 | 0.5~0.9초 | 높음, 도네 중첩 | 거절, 연타 방지 |
| 팩트는 나빠요! | [공식 쇼츠 색인](https://ranktube.co.kr/video/hm2UAGX1o-M) · 제목 | 0.7~1.3초 | 중간 | 오답, 억울함 |
| 그럼 새거잖아?! | [공식 쇼츠 색인](https://ranktube.co.kr/video/zoFzCgXotzU) · 제목 | 0.6~1.1초 | 중간 | 아이템 획득 |
| 하미 아니라고 | [개별 클립](https://m.fmkorea.com/10671307609) · 제목 | 0.5~1초 | 중간 | 별명 거부, 억울함 |
| 왜 진짜 5임? | [치지직 nK3pXnfrFg](https://chzzk.naver.com/clips/nK3pXnfrFg) · [치클 10초 목록](https://chicle.oshizi.com/clips/?categoryType=GAME&clipCategory=PUKEY_GODDESS_SHOT_TRICK) | 0.55~1초 | 중~높음 | 뽑기, 확률 밈 |

## 2-3. 짧은 생활음 · 귀여운 소리 · UI 효과

이 카테고리는 다른 장르에서도 재사용하기 좋습니다.

| 추천 소재 | 원본 및 근거 | 예상 길이 | 잡음 위험 | 추천 용도 |
|---|---|---:|---|---|
| **딸꾹질** | [딸꾹질·지퍼·먹방 소리 모음](https://www.youtube.com/watch?v=VDUqEHVowdU) · 제목상 배경 제거 | 0.10~0.28초 | 낮음~중간 | UI 클릭, 점프 |
| 딸꾹질 다른 테이크 | [4/15 개별 팬 클립](https://www.youtube.com/watch?v=GoRh1i0ldZ0) | 0.10~0.3초 | 중간 | 랜덤 피격음 |
| 지퍼 | [지퍼 소리 게시글](https://www.fmkorea.com/10581683349) · 인용 | 0.12~0.45초 | 중간 | 장비창, 의상 변경 |
| 먹방 소리 | [생활음 모음](https://www.youtube.com/watch?v=VDUqEHVowdU) | 0.15~0.6초 | 낮음~중간 | 회복 아이템 |
| **하품** | [치지직 VlnaLnLhlD](https://chzzk.naver.com/clips/VlnaLnLhlD) · **[게시자 안내 00:09부터](https://www.fmkorea.com/10650329483)** | 0.6~1.5초 | 낮음~중간 | 대기, 수면, 방종 |
| 씁하씁하 | [팬 클립](https://www.youtube.com/watch?v=xwvBu9uokT0) · [3/28 원본](https://www.youtube.com/watch?v=FvtspW-HnKA) | 0.1~0.8초 | 중간 | 스태미나, 회피 |
| 에휴·한숨 | [공식 Sigh Sigh](https://www.youtube.com/watch?v=eZDco_2u1_k) · [에휴 17초 쇼츠 색인](https://ranktube.co.kr/video/8OCAiP-RVlw) | 0.25~0.8초 | 중간 | 실패, 재시작 |
| 뿌뿌 | [7만 팔로워 기념 쇼츠](https://www.youtube.com/watch?v=As8ZcWNTzus) | 0.28~0.65초 | 중간 | 시작, 버프 |
| 쪽 | [추석 한복 공개](https://www.fmkorea.com/10364744460) · 인용 | 0.08~0.22초 | 중간 | 하트, 호감도 |
| 방종 뽀뽀 변형 | [2/22 모음집](https://www.youtube.com/watch?v=VITMocn6oY8) · [3/12 클립](https://www.youtube.com/watch?v=kvvW66XjDqk) | 0.1~0.35초 | 중간 | 클리어, 작별 |
| 코코구리 반응 | [내 별명이 왜 코코구리야](https://www.youtube.com/watch?v=Vqn8srRX68M) · 제목 | 0.2~0.8초 | 중간 | 캐릭터 선택, 변신 |

**특히 [배경 제거 생활음 모음](https://www.youtube.com/watch?v=VDUqEHVowdU)은 원음 검수 우선순위가 높습니다.** 팬 편집자가 배경을 제거했다고 제목에 명시했습니다. 분리 과정에서 발생한 음질 손상 여부는 확인해야 합니다.

## 2-4. 오구라 함마 GTA RP 전용 뱅크

봉누도2는 별도의 사운드 팩으로 관리할 만합니다. 일반 방송과 다른 말투, 장난, 조직 면접, 돈벌이 상황이 풍부합니다.

| 추천 대사·소재 | 출처 및 위치 | 예상 길이 | 잡음 위험 | 추천 용도 |
|---|---|---:|---|---|
| 저 애들 대학 보내야 돼요 | [Ep.3 02:10~37](https://www.youtube.com/watch?v=R9XugsPQDQU&t=130s) · 자막 | 1.4~2.4초 | 높음 | 상점, 노동 퀘스트 |
| 포장 기사가 뜬 뒤 놀라는 반응 | [Ep.3 02:38~50](https://www.youtube.com/watch?v=R9XugsPQDQU&t=158s) · 화면 | 0.3~1초 | 높음 | 뉴스 이벤트 |
| 면접 대기 중 반응 | [치지직 VOD 15234351, 02:15:39](https://chzzk.naver.com/video/15234351?currentTime=8139) · [봉씬 원본 진입점](https://bongscene.xindy.io/stories/m3AKVkVy?view=rp) | 0.3~1.2초 | 높음 | NPC 대기 |
| 고마워! | [입사기 #3](https://wwme.kr/bongnudo2/theme/23) · 인용 | 0.35~0.65초 | 높음 | 아이템 수령 |
| 야!! | [입사기 #3](https://wwme.kr/bongnudo2/theme/23) · 인용 | 0.15~0.45초 | 높음 | 배신, 피격 |
| 으아아앙 | [입사기 #10](https://wwme.kr/bongnudo2/theme/23) · 인용 | 0.45~1.2초 | 높음 | 탈락 |
| 뭔데? | [입사기 #11](https://wwme.kr/bongnudo2/theme/23) · 인용 | 0.25~0.45초 | 높음 | NPC 클릭 |
| 열심히 할게요 | [입사기 #14](https://wwme.kr/bongnudo2/theme/23) · 인용 | 0.65~1.1초 | 높음 | 퀘스트 수락 |
| 내가 최신식 로봇이다 | [봉씬 1일차 장면 01](https://bongscene.xindy.io/stories/cCJDxXLB?view=rp) · 제목 | 1~1.6초 | 높음 | 보스 등장 |
| 경찰 쉽노 ㅋ | [봉씬 4일차 장면 05](https://bongscene.xindy.io/stories/sqtxAiVN?view=rp) · 제목 | 0.5~1초 | 높음 | 추격전 승리 |
| 나도 취향이 있어! | [봉누도 쇼츠](https://www.youtube.com/shorts/SBjJHh072Nk) · 제목 | 0.7~1.2초 | 높음 | 선택 거부 |
| 뭘 친다구요? | [봉누도 쇼츠](https://www.youtube.com/shorts/sGr9gM2TtI4) · 제목 | 0.5~0.95초 | 높음 | 당황 |
| 역시 보스야 | [포모스 클립 게시글](https://www.fomos.kr/broadcast/article_view?bbs_id=21&indexno=2106145&lurl=%2Fbroadcast%2Farticle_list%2F%3Fbbs_id%3D21%26page%3D1) · 인용 | 0.6~1초 | 높음 | 보스 칭찬 |

### 추가로 찾아볼 RP 원본

- [봉누도2 Ep.1 — 3등시민 오구라함마의 삶](https://www.youtube.com/watch?v=aAZKPI1fAjo)
- [봉누도2 Ep.2 — 극악무도한 연쇄 납치범 오구라 함마](https://www.youtube.com/watch?v=CuUfxzX_ro4)
- [봉누도2 Ep.10 — 살기 위해 금단의 물건을 파는 오구라 함마](https://www.youtube.com/watch?v=nGNbDtMQ8XI)
- [오구라 함마 참여자별 클립 아카이브](https://bongscene.xindy.io/participants/P033?view=rp)
- [싱쿠오 라코코 클립 목록](https://www.synkuo.com/streamers/d8f74bce-7522-4ec1-b18e-2dec35d6be57)
- [오구라 함마 갱 면접 클립 37개 모음](https://wwme.kr/bongnudo2/theme/23)

### 먼플리에서 발견한 짧은 원본 후보

[부산갈매기 재생목록](https://monpli.net/theme/bongnudo2/playlist/0000000043/)의 공개 검색 결과에는 2026년 10월 4일 오구라함마 시점의 다음 클립들이 기록돼 있습니다.

| 클립 제목 | 목록 표시 시각 | 전체 클립 길이 | 추천 추출 소재 |
|---|---:|---:|---|
| 뿌뿌 | 20:31 | 10초 | 뿌뿌 0.3~0.6초 |
| 쀼쀼 | 20:56 | 10초 | 귀여운 항의 0.3~0.6초 |
| 쪽쪽 | 20:57 | 10초 | 입술 소리 0.1~0.3초 |
| 뽀뽀 | 21:19 | 10초 | 하트 0.1~0.3초 |
| 분노 코코 | 21:37 | 2분 | 분노 대사 0.4~1.5초 |
| 조용히 좀 해봐 | 22:42 | 41초 | 정지 명령 0.6~1.2초 |
| 마지막까지 기특하네 | 23:45 | 18초 | 기특 0.3~0.5초 |
| 마지막까지 기~특 | 23:45 | 52초 | 기특의 늘인 발음 0.5~1초 |

모두 합방·게임 음향 중첩 위험이 높습니다. **목록의 표시 시각은 당시 방송의 시계입니다. VOD의 재생 타임코드로 사용할 수 없습니다.**

---

## 2-5. 시그니처 밈 · 스타크래프트 · 엔딩 대사

| 소재 | 출처 및 근거 | 예상 길이 | 추천 용도 |
|---|---|---:|---|
| 아 나 카메라 | [데뷔 편집본 00:36~46](https://www.youtube.com/watch?v=kG53Nfw_of8&t=36s) · 화면 자막 | 0.7~1.3초 | 방송 사고, 튜토리얼 실패 |
| 오늘 방송 망했네… | [위키 무사고 밈 기록](https://d.namu.moe/w/라코코) | 1~1.8초 | 게임 오버 |
| 아츄츄 | [위키 방송 밈 기록](https://d.namu.moe/w/라코코) | 0.4~0.8초 | 빙결, 겨울 스테이지 |
| 슈레딩거띠 | [7/11 4:00:03~09](https://www.youtube.com/watch?v=Sd9Oc8NZvb8&t=14403s) · 자막 | 0.7~1.2초 | 랜덤 운세, 히든 캐릭터 |
| 절을 그만하게 해주세요 | [위키 설날 세배 기록](https://d.namu.moe/w/라코코) · [해당 방송 2부](https://www.youtube.com/watch?v=Fy65Xnacwy0) | 1.2~2초 | 스태미나 소진 |
| 영혼을 부르는 폐기 주문 | [2/20 흑역사 클립](https://www.youtube.com/watch?v=kHCabRZQuQI) · [위키](https://d.namu.moe/w/라코코) | 3~7초 | 보스 등장, 소환 이벤트 |
| 스타크래프트 승리 환호 | [5/25 3:01:00](https://www.youtube.com/watch?v=F4NzhcKA1Bc&t=10860s) · 화면 | 0.4~1.5초 | 역전승 |
| 스타 캐리어 교전 반응 | [강쏘전 치지직 클립](https://chzzk.naver.com/clips/4ghas5eiFA) · [맥락](https://www.fmkorea.com/10641013096) | 0.3~1.2초 | 전투 패닉 |
| 스타 패배 반응 | [강쏘전 패배 클립](https://chzzk.naver.com/clips/CwcgWJ2FPb) · [맥락](https://www.fmkorea.com/10640944673) | 0.5~1.5초 | 패배, 재도전 |
| 염소 비브라토 후 숨소리 | [노래방 클립 게시글](https://www.fmkorea.com/10635130733) | 0.2~0.7초 | 특수기, 기력 소진 |
| 지금까지 정말 감사했습니다 | [공식 쇼츠](https://www.youtube.com/watch?v=HhqnAz4CejA) · 제목 | 1.2~2초 | 가짜 엔딩 |
| 방종 인사 및 잘자라 | [방종 뽀뽀 모음집](https://www.youtube.com/watch?v=VITMocn6oY8) · 탐색 | 0.5~1.5초 | 엔딩, 세이브 종료 |

위키에서만 확인한 대사들은 원본 영상이 특정될 때까지 수집 대기 목록으로 관리하는 것이 좋습니다. 토크는 잡음 위험 낮음~중간, 스타크래프트·노래방·편집 영상은 높은 편으로 예상합니다.

노래방은 노래 전후의 말소리, 숨소리, 웃음, 균형을 잃고 놀라는 반응을 우선합니다. 기존 곡의 멜로디나 반주가 남는 구간은 공용 효과음에서 제외하는 것을 권장합니다.

책상 내리치기와 정확한 `잘자라`, `방종`, `영웅 마인` 발성은 이번 조사에서 신뢰할 만한 원본을 특정하지 못했습니다.

---

## 2-6. 장기적으로 관리할 원본 출처

| 출처 | 수집 가치 |
|---|---|
| [라코코 공식 유튜브](https://www.youtube.com/channel/UCLlI7CaFNWMu7shwBP5DH0g) | 대표 밈과 쇼츠 발굴 |
| [라코코의 코코팜](https://www.youtube.com/channel/UC_YzAA2E9EeXcfv6dSxtoIw) | **실제 추출용 다시보기 최우선** |
| [치지직 공식 채널 클립](https://chzzk.naver.com/8a933cb3a86c52aadb2483aa4eed72aa/clips) | 팬들이 직접 선정한 리액션 |
| [라코코잘썼어요](https://www.youtube.com/channel/UCZsMzWwENbjAVReM3ovLp3g) | 소리 모음, 흑역사, 짧은 반응 |
| [라코코의 점괘록](https://www.youtube.com/channel/UCxzBtQdweYhpZmpfn5bxYPQ) | 주문, 뉴비 검거, 방종 |
| [라코코의 워터쇼](https://www.youtube.com/channel/UCPMqyU8w-a52M1xz9n797pw) | 감정 표현과 방종 모음 |
| [라코코 라즈베리](https://www.youtube.com/channel/UC49da3WI0YNxM15ulnISPdw) | 쇼츠와 방송 날짜 대조 |
| [Vutton](https://www.vutton.net/ko) | 기존 팬 보이스 버튼 소재 탐색 |
| [나무위키 미러](https://d.namu.moe/w/라코코) | 밈 유래, 관련 영상 링크 |
| [소나위키](https://sona.wiki/w/라코코) | 방송 용어 교차 확인 |
| [봉씬](https://bongscene.xindy.io/participants/P033?view=rp) | 봉누도 RP 클립, 원본 VOD 연결 |
| [RankTube](https://ranktube.co.kr/channel/UCLlI7CaFNWMu7shwBP5DH0g) | 쇼츠 제목, 영상 ID, 전체 길이 대조 |

네이버 팬카페 본문과 치위키의 독립적인 라코코 자료는 이번 접근 환경에서 충분히 확인하지 못했습니다.

---

# 3. 실제 추출·적용 파이프라인 권장안

## 3-1. Game7의 시간 제약

150 BPM에서는 다음 기준이 적용됩니다.

| 박자 | 시간 | 적합한 원음 |
|---|---:|---|
| ¼박 | 100ms | 입술 소리, 짧은 클릭 |
| ½박 | 200ms | 어!, 헉!, 딸꾹 |
| ¾박 | 300ms | 잉쨔!, 뿌!, 짧은 웃음 |
| 1박 | 400ms | 기특!, 뭐엇?! |
| 1.5박 | 600ms | 서부네요!, 짧은 성공 반응 |
| 2박 | 800ms | 짧은 후원 문장 |
| 4박 | 1,600ms | 엔딩 멘트, 이벤트 연출 |

현재 게임은 [Session.ts](./src/stages/Session.ts#L185)에서 반응음을 입력 후 약 85ms 뒤에 재생하고, 다음 큐 직전에는 이전 효과음을 종료합니다.

따라서 허용 길이 안에 들어오는 WAV도 실제 플레이에서는 뒷부분이 잘릴 수 있습니다.

**실전 권장 목표는 짧은 hit 120~280ms, react 220~500ms, 안내 cue 300~650ms입니다.**

---

## 3-2. 원음 확보와 전처리

아래 명령은 향후 사용 허락이 확인된 방송 대사 구간을 제공받았을 때 사용할 예시입니다. 이번 조사에서는 실행하지 않았습니다.

### STEP 1. 원본 구간 확보

사용자가 원본 WAV나 영상 파일을 직접 제공하면 그 파일을 우선 사용합니다.

다운로드와 게임 사용이 허용된 URL의 경우 [yt-dlp의 구간 다운로드 기능](https://github.com/yt-dlp/yt-dlp)을 이용할 수 있습니다.

```powershell
yt-dlp --no-playlist `
  --download-sections "*00:02:10-00:02:37" `
  -f "bestaudio/best" `
  -x --audio-format wav `
  -o "bongpang_raw.%(ext)s" `
  "$url"
```

위 구간은 봉팡 대학 드립의 조사 범위입니다. 최종 보이스 컷은 원음을 재생한 뒤 별도로 지정합니다.

### STEP 2. BGM 및 효과음 간섭 판정

| 원음 상태 | 권장 처리 |
|---|---|
| 깨끗한 단독 마이크 | 원본에서 직접 트림 |
| 약한 방송 BGM | 원본과 보컬 분리본을 비교 |
| 강한 게임 BGM | Demucs 분리 후 잔향 확인 |
| 여러 사람의 동시 대화 | 다른 시점이나 다른 테이크 우선 |
| 도네 TTS와 중첩 | 도네 종료 이후의 반응만 확보 |
| 심한 마이크 포화 | 대체 테이크 탐색 |

[Demucs 공식 사용법](https://github.com/facebookresearch/demucs)에 따른 보컬 분리 예시입니다.

```powershell
demucs --two-stems=vocals -n htdemucs "bongpang_raw.wav"
```

Demucs는 다른 사람의 음성이나 후원 TTS까지 자동으로 라코코 목소리와 구별해 주지 않습니다. 합방 소재에서는 본인 단독 발화 구간을 확보하는 것이 가장 중요합니다.

### STEP 3. 트림 및 WAV 변환

[FFmpeg 오디오 필터](https://ffmpeg.org/ffmpeg-filters.html)를 이용해 확인한 발성 구간만 자릅니다.

```powershell
ffmpeg -i "$take" `
  -af "atrim=start=${inSec}:end=${outSec},asetpts=PTS-STARTPTS" `
  -ar 48000 -ac 1 -c:a pcm_s16le `
  "hit_ch05_imcha.wav"
```

`$inSec`, `$outSec`은 실제 청취와 파형 확인 후 정한 초 단위 값입니다.

| 항목 | 권장값 |
|---|---|
| 샘플레이트 | 48,000Hz |
| 원음 보관 | 가능하면 무손실 WAV |
| 게임 입력 WAV | PCM16 mono 또는 stereo |
| 앞 여백 | 10~30ms 정도 확보 |
| 뒤 여백 | 15~40ms 정도 확보 |
| 피치 변경 | 기본 0 |
| 속도 변경 | 가급적 원속도 유지 |
| 노이즈 제거 | 자음과 숨소리 손상 여부 확인 |

---

## 3-3. Game7 적용은 기존 Override 기능 활용

현재 프로젝트에는 실제 녹음 WAV를 우선 적용하는 기능이 이미 구현돼 있습니다.

[voices.py의 resolve 함수](./scripts/audio-pipeline/voices.py#L103)는 다음 순서로 음성을 선택합니다.

```text
audio/voice-overrides/<SFX ID>.wav
             ↓ 없으면
audio/voice-defaults/<SFX ID>.wav
             ↓ 없으면
기존 합성 효과음
```

초기 적용에는 `audio/voice-overrides/`를 추천합니다. 기존 Gemini 음성 캐시를 보존하면서 방송 원음 버전을 비교할 수 있습니다.

### 1차 적용 추천 구성

```text
audio/
├── voice-defaults/
│   └── 기존 Gemini 음성 캐시 보존
│
└── voice-overrides/
    ├── hit_ch05_imcha.wav
    ├── hit_ch05_cringe_1.wav
    ├── hit_ch05_cringe_2.wav
    ├── cue_ch03_west_calm.wav
    ├── cue_ch03_east_calm.wav
    ├── react_bongpang_college.wav
    ├── cue_signoff_kiss.wav
    └── hit_signoff_heart.wav
```

### 개별 음량 및 길이 제어

`hit_ch05_imcha.json` 예시입니다.

```json
{
  "onsetMs": 0,
  "pitchSemitones": 0,
  "gainDb": -1.5,
  "maxDurationMs": 300
}
```

현재 파이프라인이 다음 처리를 자동으로 수행합니다.

- 80Hz 하이패스
- 2kHz 중심 음성 강조
- 선행 무음 제거
- 길이 초과 시 `atempo` 기반 속도 조절
- 활성 구간 RMS 정규화
- 피크 제한 및 페이드
- 발성 시작점 5ms 이내 검사
- 기존 효과음과 믹싱

따라서 원본에 과도한 압축과 노멀라이즈를 반복 적용할 필요가 없습니다.

### 반드시 고려할 합창 처리

아래 네 ID는 현재 `choir=True`입니다.

| ID | 현재 음성 |
|---|---|
| `react_ch02_phrase_clear` | 와! |
| `react_ch03_blue` | 올 블루! |
| `hit_ch07_mine_boom` | 와아! |
| `react_ch10_giteuk` | 기특해! |

이 ID에 원음을 넣으면 기존 코드가 +2, +3, +5 반음의 겹친 음성을 만듭니다. 라코코 본인 목소리의 자연스러운 느낌을 유지하려면 향후 원음 적용 시 합창을 선택적으로 해제하는 처리가 필요합니다.

`hit_ch06_complete` 등에는 별도의 박수와 관객 음성 레이어도 추가됩니다.

또한 운세의 두 `calm` 큐는 기본 설정에서 600ms 미만의 녹음을 늘이거나 패딩하는 로직이 있습니다. 짧은 `서부`, `동부` 원음은 이 부분을 비교 청취해야 합니다.

### STEP 4. 오프라인 재빌드

향후 적용 시 우선 네 개의 관련 뱅크만 대상으로 테스트할 수 있습니다.

```powershell
python scripts/audio-pipeline/build.py --sfx-only --tracks ch05 ch03 bongpang signoff
```

전체 SFX 재빌드가 필요한 경우에는 다음 명령을 사용합니다.

```powershell
python scripts/audio-pipeline/build.py --sfx-only
```

`--tts`는 필요하지 않습니다.

현재 최신 [build.py](./scripts/audio-pipeline/build.py#L45) 기준 출력 경로는 다음과 같습니다.

```text
public/audio/cues/          전환음을 포함한 개별 효과음 169개
public/audio/sfx.wav        전체 합본
public/audio/sfx-manifest.json
```

조사 도중 프로젝트의 SFX 구성이 갱신되어 최종 상태를 다시 검증했습니다. 현재 합본과 개별 파일 169개가 일치합니다.

### STEP 5. 실제 게임 검증

```powershell
npm.cmd run build
npx.cmd vitest run
python -m unittest discover -s tests
node scripts/mix-audit.mjs
```

검수할 항목은 다음과 같습니다.

- 첫 자음이 박자에 맞는지
- 다음 입력 안내음을 가리지 않는지
- 반복 재생 시 피로감이 생기는지
- 스마트폰 스피커에서도 구분되는지
- 합창 처리로 본인 음색이 사라지지 않는지
- 본편과 해당 Remix에서 모두 정상적으로 들리는지
- 보호된 음성 캐시 및 기존 음원 해시 테스트에 영향이 없는지

상세한 기존 기능은 [voice-overrides 사용 설명서](./audio/voice-overrides/README.md)에서 확인할 수 있습니다.

---

## 3-4. 차기 팬게임 공용 뱅크 권장 구조

향후 원음 수집이 진행되면 Game7 전용 WAV와 원본 음성 라이브러리를 분리해 관리하는 것을 권장합니다.

```text
Rakoko-Voice-Bank/
├── 00_originals/
├── 01_greetings/
├── 02_laugh/
├── 03_scream/
├── 04_panic/
├── 05_victory/
├── 06_taunt/
├── 07_cute/
├── 08_breath_and_foley/
├── 09_signature_memes/
├── 10_ogura_hamma/
├── 11_starcraft/
├── 12_signoff/
├── game7_exports/
└── catalog.csv
```

원본 하나에서 여러 길이의 파생본을 만드는 방식이 좋습니다.

| 파일명 예시 | 목적 |
|---|---|
| `rk_imcha_01_raw.wav` | 편집 전 발언 |
| `rk_imcha_01_clean.wav` | 잡음 처리 완료 |
| `rk_imcha_01_280ms.wav` | 리듬 게임용 |
| `rk_imcha_01_full.wav` | 일반 팬게임용 |
| `rk_imcha_combo_01.wav` | 잉쨔 연타 전체 |

카탈로그에는 원본 URL, 실제 시작·종료 시각, 화자, 방송 날짜, 원본 길이, 추출 길이, 잡음 상태, 편집 내역, 사용 허락 상태, 대응 SFX ID를 기록하면 됩니다.

방송 원음의 게임 배포 전에는 [팬카페 규정 원문](https://cafe.naver.com/rakoko/7655)을 확인하는 것이 좋습니다. [5월 20일 규정 공유 게시글](https://m.fmkorea.com/index.php?category=497631318&document_srl=9847686388&mid=ib&page=335)에서 원문 링크는 확인했지만, 세부 규정과 최신 개정 여부는 확인하지 못했습니다.

---

# 최종 추천 — 첫 번째 원음 수집 패키지

우선 아래 **10개 출처**를 확보하면 Game7과 차기 팬게임 양쪽에서 활용할 수 있습니다.

| 순위 | 확보할 원본 | 주요 추출 대상 |
|---:|---|---|
| 1 | [임차잉쨔잉쨔](https://m.fmkorea.com/index.php?category=1870040675&document_srl=10650733422&mid=ib) | 잉쨔 2종, 임차, 매달아, 절규 |
| 2 | [운세 2:16:13](https://www.youtube.com/watch?v=bDwPyfYOjUQ&t=8173s) | 서부, 동부, 용띠 |
| 3 | [봉팡 02:10](https://www.youtube.com/watch?v=R9XugsPQDQU&t=130s) | 대학 드립, 함마 RP |
| 4 | [7만 팔로워 뿌뿌](https://www.youtube.com/watch?v=As8ZcWNTzus) | 뿌, 뿌뿌 |
| 5 | [도네 당황 반응](https://m.fmkorea.com/index.php?category=1870040675&document_srl=10662486607&mid=ib&order_type=desc&page=2) | 어?, 뭐엇?, 리얼이가? |
| 6 | [배경 제거 생활음 모음](https://www.youtube.com/watch?v=VDUqEHVowdU) | 딸꾹질, 지퍼, UI 효과 |
| 7 | [방종 뽀뽀 모음집](https://www.youtube.com/watch?v=VITMocn6oY8) | 쪽, 작별 인사 |
| 8 | [모캡 수리 후 웃음](https://www.fmkorea.com/10621591123) | 사악한 웃음, 도발 |
| 9 | [오구라함마 입사기](https://wwme.kr/bongnudo2/theme/23) | 야!, 고마워, 뭔데?, 으아아앙 |
| 10 | [스타 역전승 3:01:00](https://www.youtube.com/watch?v=F4NzhcKA1Bc&t=10860s) | 환호, 긴장, 승리 반응 |

**첫 적용 목표는 CH.06 잉쨔와 당황음, CH.07 서부·동부, CH.09 대학 드립, CH.12 방종 뽀뽀입니다.** 이 네 채널은 방송 밈과 게임 내 행동의 연결이 명확하고, 기존 오디오 교체 기능을 활용할 수 있어 우선순위가 높습니다.

이번 결과는 원본 확보와 청취 검수를 위한 카탈로그입니다. 실제 추출 가능한 길이, 화자, BGM 상태가 검증되기 전까지는 모든 후보를 교체 대기 상태로 두는 것이 정확합니다.

---

<a id="phase-2"></a>

# Phase 2 · 원음 구간 확인과 경량 추출 (2026-12-28)

[소스 매니페스트](../audio/rakoko-voice-bank/sources.json)에 **Game7 후보 9개와 공용 컷 7개**를 기록했다. 영상 9개, 중복을 합친 다운로드 구간 11개로 요청 시간은 총 73초다. 각 구간은 4~15초다. 위 1차 조사 중 방종 뽀뽀를 `hit_signoff_heart`에 넣자는 제안은 철회한다. 감사 편지 효과는 그대로 둔다.

## 원음 대조 결과

아래 링크는 **추출할 영상의 짧은 구간 시작점**으로 이동한다. 컷 열은 영상 시작 기준의 절대 시각이다. 끝 시각은 포함하지 않는다. 매니페스트에는 시작점에서 뺀 상대 오프셋과 길이를 기록했다. 밀리초 값은 편집 초안으로, 코덱과 편집점에 따라 자음을 다시 확인해야 한다.

| ID | 음성 / 단서 | 다운로드 구간 | 컷 시작–끝 | Game7 ID · 상한 또는 공용 길이 |
|---|---|---|---|---|
| `imcha` | 임차 뒤 첫 잉쨔, 도네 겹침 | [02:38:22–35](https://www.youtube.com/watch?v=Tk7IW7upt1s&t=9502s) | 02:38:32.255–32.555 | CH.06 `hit_ch05_imcha` · 320 ms |
| `cringe_eo` | 도네가 끝난 뒤 어?! | [01:04:31–46](https://www.youtube.com/watch?v=4Zm1i0Qn6fk&t=3871s) | 01:04:32.770–32.985 | CH.06 `hit_ch05_cringe_1` · 230 ms |
| `cringe_mwo` | 뭐엇?!으로 인용된 짧은 왓? | [01:04:31–46](https://www.youtube.com/watch?v=4Zm1i0Qn6fk&t=3871s) | 01:04:43.010–43.335 | CH.06 `hit_ch05_cringe_2` · 470 ms |
| `slip_ppuppu` | 이브 뒤 두 음절, 반주 겹침 | [03:50:14–20](https://www.youtube.com/watch?v=OjsGtM4D674&t=13814s) | 03:50:15.650–16.300 | CH.06 `cue_ch05_slip_1` · 740 ms, 선택 |
| `fortune_west` | 서부리그에 앞 두 음절 | [02:16:25–30](https://www.youtube.com/watch?v=bDwPyfYOjUQ&t=8185s) | 02:16:26.705–27.010 | CH.07 `cue_ch03_west_calm` · 640 ms |
| `fortune_east` | 동부리그로 앞 두 음절 | [02:16:25–30](https://www.youtube.com/watch?v=bDwPyfYOjUQ&t=8185s) | 02:16:27.900–28.250 | CH.07 `cue_ch03_east_calm` · 640 ms |
| `bongpang_college` | 함마가 말하는 대학 | [00:02:12–16](https://www.youtube.com/watch?v=R9XugsPQDQU&t=132s) | 00:02:14.350–14.720 | CH.09 `react_bongpang_college` · 580 ms |
| `kiss_cue` | 사랑해 뒤 쪽 | [00:00:18–23](https://www.youtube.com/watch?v=VITMocn6oY8&t=18s) | 00:00:20.920–21.165 | CH.12 `cue_signoff_kiss` · 320 ms |
| `kiss_signoff` | 잘자 직전 방종 뽀뽀 | [00:00:35–39](https://www.youtube.com/watch?v=VITMocn6oY8&t=35s) | 00:00:37.460–37.685 | CH.12 `hit_signoff_kiss_candidate` · 320 ms, 후보 전용 |
| `mocap_laugh` | 모캡 수리 후 사악한 웃음 | [02:51:58–02:52:02](https://www.youtube.com/watch?v=Rjem06uDlfQ&t=10318s) | 02:51:59.637–02:52:01.657 | 공용 · 2,020 ms |
| `star_victory` | 승리 직후 첫 비명 | [03:01:05–11](https://www.youtube.com/watch?v=F4NzhcKA1Bc&t=10865s) | 03:01:07.180–08.920 | 공용 · 1,740 ms |
| `hiccup` | 아니 이게 직전 딸꾹질 | [00:03:08–15](https://www.youtube.com/watch?v=VDUqEHVowdU&t=188s) | 00:03:11.675–11.930 | 공용 · 255 ms |
| `hamma_college` | 저 애들 대학 보내야 돼요 | [00:02:12–16](https://www.youtube.com/watch?v=R9XugsPQDQU&t=132s) | 00:02:13.185–15.860 | 공용 · 2,675 ms |
| `hamma_ppuppu` | 후원자 낭독 뒤 함마의 뿌뿌 | [04:38:09–13](https://www.youtube.com/watch?v=OjsGtM4D674&t=16689s) | 04:38:10.170–10.665 | 공용 · 495 ms |
| `imcha_scream` | 보지 말라고! | [02:38:22–35](https://www.youtube.com/watch?v=Tk7IW7upt1s&t=9502s) | 02:38:23.100–24.390 | 공용 · 1,290 ms |
| `imcha_combo` | 임차 잉쨔 잉쨔 연속 발화 | [02:38:22–35](https://www.youtube.com/watch?v=Tk7IW7upt1s&t=9502s) | 02:38:31.955–33.050 | 공용 · 1,095 ms |

### 화자와 출처를 구분한 방법

- [12/12 게시글](https://m.fmkorea.com/index.php?category=1870040675&document_srl=10650733422&mid=ib)의 [26초 클립](https://chzzk.naver.com/clips/5adtlNbWlS)과 [12/16 게시글](https://m.fmkorea.com/index.php?category=1870040675&document_srl=10662486607&mid=ib&order_type=desc&page=2)의 [103초 클립](https://chzzk.naver.com/clips/z9Heyh8WdT)을 확인했다. 설치된 yt-dlp는 두 클립 주소를 지원하지 않아 코코팜 같은 날짜 다시보기에서 대화 순서와 자막을 대조하고 직접 들었다. 12/12 잉쨔에는 다른 후원 음성이 겹친다. 12/16 반응의 두 번째 소리는 게시글 표기와 발음이 다르다.
- 7/4 자동 자막의 **서부리그에 8186.760초, 동부리그로 8187.960초**와 Ep.3의 **대학 134.360초**를 기준으로 앞 자음을 남겼다. 대학은 함마의 답변 중 한 단어다. 뒤이어 질문하는 상대방은 제외했다.
- [7만 기념 쇼츠](https://ranktube.co.kr/video/As8ZcWNTzus)의 제목만으로는 두 음절을 확정하기 어려웠다. [먼플리의 10/4 오구라함마 기록](https://www.monpli.net/theme/bongnudo2/playlist/0000000043/)에서 [뿌뿌](https://chzzk.naver.com/clips/axTrq05jb2)와 [쀼쀼](https://chzzk.naver.com/clips/YFnbtnzglP)의 시작 시각에서 전체 방송 시작 시각을 뺐다. 각각 13,811초와 16,686초 부근에서 본인 발화를 들었다. 둘 다 뽀뽀에 가까운 발음이다. 후원자 역할의 `cue_ch05_slip_1`과 비교할 때 역할 변화에 주의한다.
- [모캡 수리 후 웃음 게시물](https://www.fmkorea.com/10621591123)의 첨부 영상에는 별도 오디오 전용 스트림이 없다. 12.260초부터 1.8초를 8 kHz 모노로 비교한 결과, 코코팜 12/3 다시보기 **10,319.662초**와의 정규화 파형 상관이 약 **0.987**이었다. 원본 다시보기 URL을 사용한다.
- [방종 모음](https://www.youtube.com/watch?v=VITMocn6oY8)에서 두 입술 소리를, [생활음 모음](https://www.youtube.com/watch?v=VDUqEHVowdU)에서 짧은 딸꾹질을 들었다. 팬 편집본의 원방송·후시 효과 여부는 미확인이다. 승리 환호는 본인 시점의 비명이다. 특정 문구를 말한 것으로 기록하지 않았다. 유니의 기특하다는 발언과 노래방 선율은 뺐다.

### 사전 측정과 판정 한계

파일을 남기지 않고 yt-dlp의 짧은 오디오 구간을 FFmpeg로 디코딩해 12개 컷을 측정했다. 아래는 PCM16 파일 변환 전의 추정치다. **최종 결과는 실제 실행의 `catalog.json`과 청취로 확인한다.** 일시적인 HTTP 403이 있었고 스타 구간은 다시 요청해 측정했다.

| 사전 판정 | ID별 추정 SNR (dB) | 확인할 점 |
|---|---|---|
| CLEAN | `cringe_eo` 28.31, `cringe_mwo` 30.00 | 낮은 반주와 실제 발음 |
| CLEAN | `fortune_west` 18.34, `bongpang_college` 34.73 | 다음 음절 경계와 게임 내 길이 보정 |
| CLEAN | `hamma_college` 34.18, `hamma_ppuppu` 27.65, `hiccup` 45.91, `star_victory` 31.79 | 팬 편집 잔향, 게임음과 환호의 피크 왜곡 |
| NEEDS_VOCAL_SEPARATION | `fortune_east` 9.32 | 14 dB 미만. 같은 방송의 다른 발음도 검토 |
| NEEDS_VOCAL_SEPARATION | `imcha` 24.42, `imcha_scream` 25.03, `imcha_combo` 25.10 | 도네 중첩을 청취로 확인해 자동 승격 차단 |
| 반주 확인, 수치 미측정 | `slip_ppuppu`, `kiss_cue`, `kiss_signoff`, `mocap_laugh` | `known_interference`로 분리 대기 |

### 경량 추출 절차

저장소 루트에서 권한을 확인한 구간만 실행한다. 두 번째 명령은 합성 WAV만 사용하는 오프라인 점검이고, 세 번째가 실제 구간 추출이다.

```powershell
. .\scripts\env.ps1
python scripts/audio-pipeline/extract_broadcast_bank.py --self-test
python scripts/audio-pipeline/extract_broadcast_bank.py --manifest audio/rakoko-voice-bank/sources.json --stage-game7
```

1. [추출기](../scripts/audio-pipeline/extract_broadcast_bank.py)는 [yt-dlp 구간 다운로드](https://github.com/yt-dlp/yt-dlp#download-options)로 오디오만 받는다. `--subs`로 한국어 자동 자막을 추가할 수 있다. 자막 실패는 오디오 처리에 영향을 주지 않는다. 원본 임시 디렉터리는 구간별로 정리한다.
2. 수정하려면 `--only fortune_west fortune_east --keep-windows --subs`를 붙인다. `windows/`에서 앞뒤를 듣고 `catalog.json`의 상위 세 발성 후보를 참고해 `slice_offset_sec`와 `slice_duration_sec`를 조정한다. 선택 실행 시 두 보고서는 해당 실행 결과로 갱신된다.
3. 원시 구간의 15백분위 RMS와 컷의 활성 RMS로 SNR을 추정한다. 14 dB 이상이고 저역 지속 비율과 주파수 지속도 모두 0.30 미만이며 확인된 간섭이 없는 가청 컷만 `clean/<category>/`로 보낸다. 48 kHz 모노 PCM16, 90 Hz–12 kHz 필터, 약한 [afftdn](https://ffmpeg.org/ffmpeg-filters.html#afftdn), 활성 RMS 보정과 양끝 6 ms 페이드를 적용한다. 나머지는 추가 가공 없이 `needs-separation/`에 보관한다. 이 단계에서 AI 분리는 실행하지 않는다.
4. `--stage-game7`은 CLEAN 매핑만 `game7-candidates/`에 WAV와 JSON으로 내보낸다. `--apply-overrides`를 명시해야 실제 교체 파일을 쓴다. [voices.py](../scripts/audio-pipeline/voices.py)의 일곱 음성 한도와 기존 효과 `cue_signoff_kiss`의 기본 320 ms를 확인했다. **신규 `hit_signoff_kiss_candidate`는 자동 적용 대상에서 항상 제외한다.** 화자·잡음·사용 허락 검수와 [상세 실행 방법](../audio/rakoko-voice-bank/README.md)을 확인한다.
