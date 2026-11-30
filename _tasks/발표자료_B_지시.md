# 발표 자료 B: 슬라이드 그리기 + 템플릿 10종 + 글꼴 (Codex 작업)

루트: `/Volumes/exDisk/AI-Work/261019_디싹_바이브코딩/happy-ai-platform`
먼저 `../_tasks/발표자료_설계.md`와 목업 `../_tasks/발표자료_목업.html`(브라우저로 열어 본다)을 읽는다. A에서 만든 `src/v3/deck.ts`를 쓴다. 이 작업은 **슬라이드 한 장을 그리는 부품**까지다. 버튼·저장·AI 호출은 다음 작업(C)이다.

## 만들 것
1. **글꼴**: 페이퍼로지 400·600·800 woff2를 `public/fonts/`에 내려받아 둔다(`https://cdn.jsdelivr.net/gh/projectnoonnu/2408-3@1.0/Paperlogy-4Regular.woff2`, `-6SemiBold`, `-8ExtraBold`). `src/v3/deck.css`에서 `@font-face`로 불러온다(`font-display:swap`). 운영 화면은 CDN을 부르지 않는다. 글꼴은 발표 자료 화면에서만 불러온다(다른 화면의 Freesentation은 그대로).
2. **`src/v3/DeckSlide.tsx`**: `DeckView({deck,index,template,team,members,mainUrl,siteUrls,editable?,onEdit?})` — 7장 가운데 `index`번째 한 장을 16:9로 그린다.
   - 모양 6가지(cover·points·cards·flow·pairs·link)는 설계의 표대로 고른다. 목업의 CSS(글자 크기 `cqw`, `container-type:inline-size`)를 그대로 옮긴다. 썸네일·본 화면·전체 화면이 같은 부품으로 크기만 달라져야 한다.
   - **줄바꿈**: `|`로 나눈 조각마다 `<span>`(nowrap)으로 감싸고 조각 사이는 보통 공백. 제목 `text-wrap:balance`, 본문 `text-wrap:pretty`, 전체 `word-break:keep-all; line-break:strict`. 조각 하나가 칸보다 넓으면 넘치지 않게 그 조각만 줄바꿈을 허용한다.
   - **넘침 막기**: 글이 길어 슬라이드 밖으로 나가면 안 된다. 제목·본문 글자 크기를 단계적으로 줄이는 class(예: 글자 수 기준 `is-long`, `is-xlong`)를 순수 함수로 정해 붙인다. 길이 제한 최댓값을 꽉 채운 글(제목 24자, 줄 34자×3)로도 모든 모양·모든 템플릿에서 넘치지 않아야 한다.
   - 빈 장(`lines`가 빔)은 "아직 쓰지 않았어요."를 흐리게 보인다.
   - 마지막 장(link): `mainUrl`을 크게(사람이 읽는 모양: `decodeURI`, `https://` 떼기), QR(`qrcode` 패키지, `Preview.tsx`의 `QR` 참고), `siteUrls`는 "팀원 페이지"로 작게(많으면 4개까지, 나머지는 "외 N개"). `mainUrl`이 없으면 팀원 페이지 첫 주소를 크게, 그것도 없으면 "아직 올린 주소가 없어요."
   - 표지: 앱 이름, 한 줄 소개, `N팀 발표`, 팀원 `역할 이름` 나열. 2장부터 아래에 `N팀 · 앱 이름`과 `n / 7`.
   - 주소·이름은 React 텍스트로만 넣는다(`dangerouslySetInnerHTML` 금지). 링크 href는 기존 `safeAppHref`로 거른다.
3. **템플릿 10종**: `src/v3/deck-templates.ts`에 `[{id,name}]`, `deck.css`에 `[data-t=<id>]`별 색 변수. id와 이름은 red 빨간 띠 / note 공책 / chalk 칠판 / night 밤하늘 / mint 민트 / news 신문 / poster 포스터 / block 블록 / peach 살구 / chip 회로.
   - 배경 그림은 다른 Codex 창이 `public/deck/<id>-cover.webp`, `<id>-body.webp`와 `public/deck/templates.json`(권장 색)으로 만들고 있다. 파일이 있으면 그 그림을 배경으로(`background-size:cover`) 쓰고 색 변수는 `templates.json` 값을 CSS에 옮겨 적는다. **아직 없으면** 목업의 CSS 배경(색·무늬)을 기본으로 두고, 그림이 나중에 생겨도 CSS 한 줄씩만 바꾸면 되게 만든다(템플릿마다 `--bg-cover`, `--bg-body` 변수). 그림이 안 불러와져도 바탕색으로 글자가 읽혀야 한다.
   - 글자가 그림 장식과 겹쳐 안 읽히는 템플릿은 글 영역 뒤에 옅은 바탕(panel 색, 반투명)을 깐다.
4. **미리 보는 화면(개발용)**: `/preview/deck` 같은 기존 미리보기 방식(다른 `preview` 경로가 어떻게 붙어 있는지 보고 같은 방식)으로, 꾸민 예시 deck 2개(보통 길이, 최대 길이)를 10종×7장 모두 늘어놓는 화면을 만든다. 운영 학생 화면에서는 링크하지 않는다.
5. 테스트 `tests/v3-deck-view.test.ts`: 모양 고르기(4단계 `→` 유무), 조각 나누기, 글자 크기 단계 함수, 주소를 읽는 모양으로 바꾸기, 팀원 주소 4개 초과 처리.

## 확인
- `npm run check` 통과.
- `npm run dev`로 띄운 로컬 미리보기를 `ego-browser`로 열어 10종×7장을 캡처(`../_tasks/발표자료_B/`). 넘침·겹침·안 읽히는 글이 없는지 직접 보고 고친다. 창 너비 1280과 700에서 본다. Playwright 금지.

## 하지 말 것
- 배포·운영 DB 쓰기·`.env` 출력 금지. `worker/`와 기존 화면(`Review.tsx`, `Preview.tsx` 등)의 동작을 바꾸지 않는다(미리보기 경로 등록만 예외).
- 새 npm 의존성 금지. `public/deck/`의 그림 파일은 지우거나 덮어쓰지 않는다.
- 학생에게 보이는 새 문구는 '~해요' 체로 짧게. 만든 문구 목록을 보고서에 적는다(윤문은 나중에 따로 한다).

## 보고 `../_tasks/발표자료_B_결과.md`
바뀐 파일, 부품 사용법, 새 문구 목록, 캡처 위치, 남은 문제.
끝나거나 막히면 `HC_SESSION=default ~/.local/bin/hc send t1d "발표자료 B 끝: _tasks/발표자료_B_결과.md"`.
