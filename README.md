# 흐름

『업무 시각화 2/e』(도미니카 드그란디스)를 바탕으로 만든 개인 업무 보드예요. 내 업무를 스티키로 붙이고 옮기면, 그 기록으로 시간 도둑과 흐름 지표를 계산해요.

## Obsidian 플러그인으로 쓰기

1. [Releases](../../releases)에서 `main.js`, `manifest.json`, `styles.css`를 받아요.
2. 볼트의 `.obsidian/plugins/flow-board/` 폴더에 세 파일을 넣어요.
3. 설정 → 커뮤니티 플러그인에서 **흐름**을 켜요.

직접 빌드하려면:

```bash
npm install
npm run obsidian          # dist-obsidian/에 main.js, styles.css, manifest.json을 만들어요
node obsidian/build.mjs "<볼트 경로>"   # 빌드하고 그 볼트에 바로 설치해요
```

- 보드 열기: 왼쪽 리본의 스티키 아이콘, 또는 명령 "흐름: 보드 열기"
- 작성하기: Cmd/Ctrl + Shift + N
- 저장: 규칙과 모든 기록이 볼트의 `흐름/flow.json` 한 파일에 저장돼요.
- 카드 노트: 상세 패널의 "노트 만들기" → `흐름/카드/`
- 회고 노트: 회고에서 "다음 주에 바꿀 것"을 붙여 두면 `흐름/회고/YYYY-Www.md`
- 내 규칙: Obsidian 설정 → 흐름

## 웹으로 실행

```bash
npm install
npm run app      # 빌드한 앱을 http://localhost:4173 에서 열어요 (매일 쓸 때)
npm run dev      # 개발 서버 http://localhost:5173
```

`npm run app`으로 연 뒤 Chrome 주소창 오른쪽의 설치 버튼을 누르면 창 하나짜리 앱으로 설치돼요. 설치하면 인터넷이 없어도 열려요.

## 데이터

- 모든 기록은 이 브라우저의 IndexedDB에 저장돼요. 서버로 보내지 않아요.
- 브라우저 데이터를 지우면 함께 지워져요. 오른쪽 위 "나" 메뉴의 **백업 내보내기**로 가끔 파일을 받아 두세요.
- 기록은 이동 기록(이벤트)이 원본이고, 보드는 그 기록을 다시 재생해서 만들어요. 데스크탑 앱으로 옮길 때는 `src/store/repo.ts`의 저장소 구현만 바꾸면 돼요.

## 구조

```
src/domain/   types, reduce(기록 재생), metrics(시간 도둑), weekly(흐름 지표), marks, sample
src/store/    repo(저장 경계), idbRepo(IndexedDB), boardStore
src/ui/       Board, Sticky, CardPanel, Review, RulesView, Modals
src/styles/   flow.css (디자인 시스템, Obsidian 테마 변수와 연결)
obsidian/     플러그인 입구, 볼트 저장소(flow.json), 카드·회고 노트
```

## 책에서 가져온 것

| 책 | 흐름 |
|---|---|
| 다섯 시간 도둑 | 보드 위 시간 도둑 막대 (너무 많은 진행 중 업무, 계획에 없던 업무, 의존성, 방치된 업무), 할 일 순서로 우선순위 |
| 진행 중 업무 제한 | 작업 중 전체 한도, 칸마다 한도, 넘길 때 이유 기록 |
| 가로 레인 | 내 규칙에서 만드는 레인 |
| 약속선, 다음 작업 TOP N | 백로그 서랍과 할 일 사이의 약속선, 할 일 칸 한도 |
| 분홍 점 | 다른 업무로 인해 홀딩된 횟수 |
| 카드 해부도 | 표제와 하위 진행 막대, 카드 ID, 종료일, 선행 작업 |
| 흐름 지표 5가지 | 회고의 흐름 속도, 흐름 타임, 흐름 효율성, 흐름 분배, 흐름 부하 |
| 피드백으로 조정 | 회고의 "다음 주에 바꿀 것", 다음 주 맨 위에 다시 표시 |
