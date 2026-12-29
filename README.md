# 비 오는 밤 · Rain Simulator

비 오는 공원길과 창가 책상을 화면과 소리로 만든 것입니다. 파일 하나(`dist/rain-simulator.html`)를 더블클릭하면 인터넷 없이 열립니다.

- **화면을 누르면** 빗소리가 켜집니다. `M` 이나 「소리 멈춤」으로 끕니다.
- **비 조절**에서 장면(야외 · 창가), 비 종류(가랑비부터 장마비까지), 바람, 천둥, 시각을 바꿉니다.
- 취침 타이머를 걸면 끝나기 전 30초쯤부터 서서히 조용해집니다.
- 주소 끝에 `?seed=숫자` 를 붙이면 언제나 같은 비가 옵니다.

## 소리

야외의 보통비와 창가의 비는 실제 녹음을 이어 붙인 것이고, 장마비 · 바람 · 천둥은 코드로 만듭니다. 사람이 이름을 가린 채 들어 보고 고른 소리입니다. 보통비는 조금 단조롭다는 평이 남아 있습니다. 느린 오르내림을 더한 후보를 견줬지만 같게 들려 넣지 않았습니다. 자세한 것은 [docs/소리.md](docs/소리.md) 에 있습니다.

### 쓴 녹음

| 제목 | 녹음한 사람 | 출처 | 라이선스 |
|---|---|---|---|
| Strasbourg, Grand Est, France - Pluie matinale | Jean-François Cavro | https://archive.org/details/aporee_73423_85806 | [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) |
| Morning rain and others, Malvern, UK | David Pitt | https://archive.org/details/aporee_73273_85624 | [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) |
| Sherwood Forest - Idle Rain | rcarlberg | https://archive.org/details/aporee_50814_57968 | [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) |
| from/behind window, Mladinska, Maribor, Slovenia - rain, tea cups | OR poiesis | https://archive.org/details/aporee_14326_17332 | [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) |

첫 번째는 야외의 보통비입니다. 50초를 잘라 음량을 고르게 하고 압축했습니다. 나머지 셋은 창가입니다. 방 안에서 들은 비(100초)와 열린 창으로 들은 비(103초)를 섞고, 하나씩 오린 물방울 30개를 드문드문 얹습니다. 앱에서는 「쓴 녹음」 단추에 같은 내용이 나옵니다.

## 만들기

```sh
npm install
npm run dev      # 고치면서 보기
npm run build    # dist/rain-simulator.html 하나로 묶기
npm test         # 만들고, 소리와 화면을 시험하기
```

시험은 Playwright 의 Chromium 과, 녹음을 푸는 맥의 `afconvert`(또는 `ffmpeg`)를 씁니다. 소리는 늘 음소거로 돌립니다. `npm run check -- --webkit` 은 음소거여도 진짜 소리 장치를 열어, 도중에 이어폰 연결이 바뀌면 소리 항목이 떨어질 수 있습니다.

| 명령 | 하는 일 |
|---|---|
| `npm run check` | 실행본을 열어 실제 입력으로 눌러 본다 |
| `npm run sound` · `sound:app` · `sound:sweep` | 고른 소리 그대로인지, 넘어갈 때 매끄러운지 잰다 |
| `npm run ablate` | 효과를 하나씩 꺼서 저마다 하는 일이 있는지 본다 |
| `npm run shots` · `fps` | 고정 화면 10장을 찍는다 · 초당 장면 수를 잰다 |

## 문서

- [docs/소리.md](docs/소리.md): 어떤 소리가 왜 들어갔나
- [docs/고친것.md](docs/고친것.md): 찾은 고장과 고친 방법

천둥과 유리 방울의 얼개는 MIT 코드의 설명을 참고했습니다. 출처는 docs/소리.md 끝에 있습니다.
