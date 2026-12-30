# 비 오는 밤 · Rain Simulator

A rainy park path and a desk by the window, running in your browser. Rain, puddles, lightning and window drops are drawn in real time with three.js, and the sound mixes public-domain field recordings with synthesized drops, wind and thunder.
Pick a scene, tap the screen, and leave it on. Nature mode lets the rain and thunder drift slowly on their own.

비 오는 공원길과 창가 책상을 화면과 소리로 만들었습니다. 설치 없이 브라우저에서 바로 열립니다.

**열기: https://172900.github.io/rain-simulator/**

![비 오는 밤의 공원길. 젖은 길에 가로등 불빛이 길게 비친다](docs/images/outdoor.jpg)
![비 오는 밤의 창가 책상. 유리에 물방울이 맺히고 창밖 불빛이 흐리게 번진다](docs/images/window.jpg)

## 쓰는 법

- **화면을 누르면** 빗소리가 켜집니다. `M` 이나 「소리 멈춤」으로 끕니다.
- 조작판의 항목에 **마우스를 올리면** 무엇을 조절하는지 설명이 나옵니다.
- **장면**: 야외, 창가 책상.
- **비 종류**: 가랑비, 보통비, 굵은비, 장대비, 장마비. 비의 양 · 빠르기 · 바람 · 천둥은 따로 움직일 수도 있습니다.
- **자연 모드**: 켜 두면 비의 양과 천둥이 날씨가 지나가듯 스스로 천천히 오르내립니다. 맞춰 둔 값의 둘레에서 움직이고, 큰 천둥이 가까이에서 치지 않습니다. 화면이 꺼지거나 다른 탭으로 가도 소리 쪽에서 이어지게 만들었습니다.
- **취침 타이머**: 15분에서 2시간. 걸면 자연 모드도 함께 켜지고(따로 끌 수 있습니다), 끝나기 전 30초쯤부터 서서히 조용해집니다.
- 주소 끝에 `?seed=숫자` 를 붙이면 언제나 같은 비가 옵니다.

번개가 치면 화면이 번쩍입니다. 1초에 세 번을 넘지 않게 막았고, 기기의 「움직임 줄이기」를 켜면 어둡고 느려집니다.

## 어떻게 만들었나

### 화면

사진이나 모델 파일 없이 모두 코드로 그립니다.

- **빗줄기**: 카메라 둘레의 상자 세 겹에 방울을 뿌리고 그래픽 카드가 움직입니다. 방울의 크기 분포와 떨어지는 속도는 실제 관측에서 나온 식으로 시작하고, 밝기와 굵기는 보기 좋게 올렸습니다.
- **젖은 바닥**: 풍경을 거울처럼 한 번 더 그려 길에 비춥니다. 웅덩이는 또렷하게, 거친 길은 흐리게 비칩니다. 바닥을 칸으로 나눠 칸마다 방울을 떨어뜨리고, 떨어지는 줄기 · 튀는 물 · 퍼지는 물결이 같은 자리에서 이어집니다.
- **창문 물방울**: 방울이 붙고, 이웃과 합쳐지고, 무거워지면 흘러내리며 작은 방울을 남깁니다. 방울마다 창밖 풍경이 뒤집혀 맺힙니다. 소리로 들린 방울은 유리에도 붙습니다.
- **번개**: 선을 반으로 나누며 옆으로 흔들어 줄기를 만들고, 구름은 모양을 그대로 둔 채 밝기만 바꿉니다. 천둥과 같은 번개 길을 씁니다.

### 소리

- **야외의 보통비**는 실제 녹음을 이어 붙인 바탕에, 코드로 만든 가까운 방울을 얹습니다. 녹음에서 5~9.5초 토막을 골라 겹쳐 잇고, 요즘 튼 자리는 피합니다.
- **장마비**는 코드로만 만듭니다. 굵은비와 장대비는 녹음과 코드를 섞습니다.
- **창가**는 방 안에서 녹음한 비와 열린 창으로 녹음한 비를 섞습니다. 두 녹음의 음색이 가운데에서 만나게 맞춘 뒤, 하나씩 오린 물방울을 드문드문 얹습니다.
- **천둥**은 구불구불한 번개 길의 조각마다 소리가 닿는 때가 다르다는 점으로 만듭니다. 가까우면 「짝」 하고 갈라지고, 멀수록 높은 소리가 사라져 낮고 길게 우르릉거립니다. 창가에서는 유리와 방을 거친 소리로 바뀝니다.
- **소리 전용 스레드**(AudioWorklet)에서 만들어, 화면이 멈추거나 바빠도 소리는 끊기지 않습니다. 자연 모드의 변화도 이 스레드의 시계를 따릅니다.

### 만든 방법

- 실제 비 녹음 여럿을 숫자로 재고(음색, 튀는 정도, 출렁임, 좌우 차이) 우리 소리를 같은 자로 쟀습니다. 도구는 `tools/sound/` 에 있습니다.
- 숫자가 맞아도 귀에는 「지직거린다」고 들렸습니다. 그래서 이름을 가린 듣기 비교 페이지를 만들고, **사람이 귀로 들어** 보통비 · 장마비 · 창가의 비 · 천둥을 골랐습니다. 야외의 바람과 자연 모드의 변화는 이렇게 고른 것이 아닙니다.
- 화면은 씨앗과 시간을 고정한 그림 10장으로 견주고, 효과를 하나씩 꺼서 저마다 하는 일이 있는지 봤습니다.
- AI(Claude)와 함께 만들었습니다. 조사 · 코드 · 시험을 AI 가 하고, 방향과 소리는 사람이 정했습니다. 커밋에 공동 작성자로 적혀 있습니다.

더 자세한 기록은 [docs/소리.md](docs/소리.md)(어떤 소리가 왜 들어갔나)와 [docs/고친것.md](docs/고친것.md)(찾은 고장과 고친 방법)에 있습니다.

## 참고 자료

설계나 구현에 실제로 쓴 것만 적었습니다. 저장소의 코드는 그대로 옮기지 않고 얼개를 참고해 새로 썼습니다.

### 화면

| 자료 | 무엇에 썼나 |
|---|---|
| Marshall · Palmer 1948, [The Distribution of Raindrops with Size](https://www.radartutorial.eu/15.weather/pubs/marshall-palmer-1948.pdf) | 비의 양에 따른 방울 크기 분포 |
| Guigou-Carter 외 2002, [Study of simulated rainfall noise on roofs and glazings](https://www.sea-acustica.es/archivo/publicaciones/Sevilla02_rbacib004.pdf) | 방울 크기마다 떨어지는 속도(Best 1950 의 식을 여기서 옮김) |
| Garg · Nayar 2006, [Photorealistic Rendering of Rain Streaks](https://doi.org/10.1145/1141911.1141985) | 노출 시간만큼 늘어난 빗줄기, 가까운 방울의 출렁이는 무늬 |
| Tremblay 외, [Rain Rendering for Evaluating and Improving Robustness to Bad Weather](https://arxiv.org/abs/2009.03683) | 빗줄기보다 젖은 바닥이 더 「비답다」는 평가. 바닥부터 만든 까닭 |
| Sébastien Lagarde, [Observe rainy world](https://seblagarde.wordpress.com/2012/12/10/observe-rainy-world/) · [Dynamic rain and its effects](https://seblagarde.wordpress.com/2013/01/03/water-drop-2b-dynamic-rain-and-its-effects/) · [Physically based wet surfaces](https://seblagarde.wordpress.com/2013/04/14/water-drop-3b-physically-based-wet-surfaces/) | 젖은 길이 어둡고 매끈해지는 정도, 칸마다 나는 물결, 길게 늘어난 불빛 |
| Anderson Mancini, [A wet street without screen-space reflections](https://andersonmancini.dev/blog/wet-ground-without-ssr) | 먼 물결이 자글거리기 전에 지우기 |
| [Hixly/rain-on-glass](https://github.com/Hixly/rain-on-glass) (MIT, © 2026 Matthew Hixon) | 유리 방울 움직임의 얼개 |
| [Cratez/RainyDesktop](https://github.com/Cratez/RainyDesktop) (MIT) | 유리 방울 움직임의 얼개 |
| [maxliebscher/AllWeatherJS](https://github.com/maxliebscher/AllWeatherJS) (MIT) | 번개 줄기를 반으로 나누며 꺾는 방법, 구름은 밝기만 바꾸기 |
| [Coffee Smoke, Three.js From Zero](https://masterallarts.pages.dev/learn/threejs-from-zero/s0-08-coffee-smoke/) | 머그의 김: 세로 판 하나에 위로 흐르는 잡음 |
| Jorge Jimenez, [Next Generation Post Processing in Call of Duty: Advanced Warfare](https://www.iryoku.com/next-generation-post-processing-in-call-of-duty-advanced-warfare/) | 밝은 데가 번지는 효과의 흐림 |
| Stephen Hill, [ACES 곡선의 근사](https://github.com/TheRealMJP/BakingLab/blob/master/BakingLab/ACES.hlsl) (MIT, three.js 에도 들어 있음) | 필름 같은 밝기 눌림 |
| Mikkel Gjøl, [Banding in Games](http://loopit.dk/banding_in_games.pdf) | 어두운 하늘의 계단 무늬를 없애는 작은 잡음 |
| Jarzynski · Olano 2020, [Hash Functions for GPU Rendering](https://jcgt.org/published/0009/03/02/) | 셰이더의 정수 난수(pcg3d) |
| W3C, [Three Flashes or Below Threshold](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html) | 번개의 번쩍임 제한 |

### 소리

| 자료 | 무엇에 썼나 |
|---|---|
| [madpin/hold-please](https://github.com/madpin/hold-please) (MIT, © 2026 Thiago Madeira Pinto) | 천둥의 얼개: 번개 길, 소리가 닿는 때, 거리에 따른 작아짐 |
| Reiss · Tez · Selfridge 2021, [A comparative perceptual evaluation of thunder synthesis techniques](https://joshreiss.github.io/documents/2021/21101.pdf) | 번개 길을 3차원으로 두고 여러 번 치게 한 근거 |
| Bestard 외 2023, [Acoustical Power of Lightning Flashes](https://hal.sorbonne-universite.fr/hal-04209819v1) | 천둥의 세기를 번개 길의 몇 군데에 몰리게 한 근거 |
| [ISO 9613-1](https://www.iso.org/standard/17426.html) | 멀수록 높은 소리가 먼저 사라지는 정도(원문은 유료라, 같은 식으로 셈한 표에 맞춤) |
| McDermott · Simoncelli 2011, [Sound Texture Perception via Statistics of the Auditory Periphery](https://mcdermottlab.mit.edu/papers/McDermott_Simoncelli_2011_sound_texture_synthesis.pdf) | 빗소리의 결을 통계로 재는 도구 |
| [ITU-R BS.1770](https://www.itu.int/rec/R-REC-BS.1770-5-202311-I) | 음량(LUFS) 재기 |
| Andy Farnell, [Designing Sound, Practical 18: Wind](https://mitp-content-server.mit.edu/books/content/sectbyfn/books_pres_0/8375/designing_sound.zip/practical18.html) | 바람 세기 곡선 하나로 여러 소리를 조금씩 늦게 흔들기 |
| Chrome, [Heavy throttling of chained JS timers](https://developer.chrome.com/blog/timer-throttling-in-chrome-88) | 소리를 화면에서 떼어 전용 스레드로 옮긴 근거 |

## 쓴 녹음

모두 [radio aporee ::: maps](https://aporee.org/maps/) 의 녹음으로, Internet Archive 에서 받았습니다.

| 제목 | 녹음한 사람 | 쓴 곳 | 라이선스 |
|---|---|---|---|
| [Strasbourg, Grand Est, France - Pluie matinale](https://archive.org/details/aporee_73423_85806) | Jean-François Cavro | 야외의 보통비 | [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) |
| [Morning rain and others, Malvern, UK](https://archive.org/details/aporee_73273_85624) | David Pitt | 창가의 비, 방 안 쪽 | [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) |
| [Sherwood Forest - Idle Rain](https://archive.org/details/aporee_50814_57968) | rcarlberg | 창가의 비, 열린 창 쪽 | [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) |
| [from/behind window, Mladinska, Maribor, Slovenia - rain, tea cups](https://archive.org/details/aporee_14326_17332) | OR poiesis | 창가의 물방울 | [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) |

쓸 구간을 잘라 음량과 음색을 다듬고 압축했습니다. `npm run build` 로 만든 HTML 파일의 맨 앞에도 같은 출처를 주석으로 적어 둡니다.

## 쓴 라이브러리

| 이름 | 하는 일 | 라이선스 |
|---|---|---|
| [three.js](https://threejs.org/) | 3차원 그리기 | MIT |
| [Tweakpane](https://tweakpane.github.io/docs/) | 조작판 | MIT |
| [Vite](https://vite.dev/) · [esbuild](https://esbuild.github.io/) | 만들 때만: 파일 하나로 묶기 | MIT |
| [Playwright](https://playwright.dev/) | 시험할 때만: 브라우저 띄우기 | Apache-2.0 |

## 내 컴퓨터에서 돌리기

Node.js 22 에서 만들고 시험했습니다.

```sh
git clone https://github.com/172900/rain-simulator.git
cd rain-simulator
npm install
npm run dev      # 고치면서 보기
npm run build    # dist/rain-simulator.html 하나로 묶기
```

`dist/rain-simulator.html` 은 더블클릭하면 인터넷 없이 열립니다. `main` 에 올리면 GitHub Actions 가 같은 파일을 만들어 공개 주소에 올립니다.

`npm test` 는 소리와 화면을 시험합니다. Playwright 의 Chromium 과, 녹음을 푸는 맥의 `afconvert`(또는 `ffmpeg`)가 있어야 합니다. 소리는 음소거로 돌립니다.

| 명령 | 하는 일 |
|---|---|
| `npm run check` | 실행본을 열어 실제 입력으로 눌러 본다 |
| `npm run sound` · `sound:app` · `sound:sweep` | 고른 소리 그대로인지, 넘어갈 때 매끄러운지 잰다 |
| `npm run sound:night` | 자연 모드 8시간치의 범위와 천둥 상한, 갑자기 커지는 곳이 없는지 본다 |
| `npm run nan` | 창 크기를 바꿔 가며 화면에 깨진 화소가 없는지 센다 |
| `npm run ablate` | 효과를 하나씩 꺼서 저마다 하는 일이 있는지 본다 |
| `npm run shots` · `fps` | 고정 화면 10장을 찍는다 · 초당 장면 수를 잰다 |

## 라이선스

코드 라이선스는 아직 정하지 않았습니다. 녹음과 라이브러리는 위에 적은 저마다의 라이선스를 따릅니다.

예전 판(2026년 3월)은 태그 [`v1-2026-03`](https://github.com/172900/rain-simulator/tree/v1-2026-03) 에 있습니다.
