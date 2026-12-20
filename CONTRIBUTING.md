# 파일 고치는 법

`src/badge.svg`, `src/mark.svg`, `src/mascot/` 아래 SVG와 `src/motion/sprout.json`이 원본입니다. 나머지 폴더(`logos/`, `mascot/`, `web/`, `social/`, `docs/`, `motion/`)는 `scripts/build.mjs`가 만들므로 손으로 고치지 않습니다.

1. 원본 SVG를 고칩니다. 색, 크기, 만들 파일 목록은 `scripts/build.mjs` 맨 위의 값에서 바꿉니다.
2. 파일을 다시 만듭니다.
   ```sh
   npm ci
   npm run build
   ```
3. 만든 파일을 원본과 함께 커밋하고 풀 리퀘스트를 엽니다. `check`가 원본과 파일이 맞는지 확인합니다.
4. 머지한 뒤 태그를 올리면 전체 파일 zip이 릴리스에 붙습니다.
   ```sh
   git tag v1.1.0
   git push origin v1.1.0
   ```

파일 이름은 `gonghunt-<로고>-<색>-<크기>.<확장자>` 꼴이고, PNG의 숫자는 한 변(px)입니다. 배지와 마크 모두 정사각형 판이라 같은 크기로 바꿔 끼울 수 있습니다. 원본 SVG의 viewBox도 정사각형이어야 하며, 아니면 빌드가 멈춥니다.

## 마스코트

마스코트 노랑이는 [마스코트 캔버스](https://claude.ai/artifact/HkuY4VEbqhKuBmyxhjLSSR)에서 그립니다. 캔버스에서 고친 그림을 `src/mascot/<이름>.svg`에 덮어쓴 뒤 위와 같이 다시 만듭니다. 새 코스튬을 더할 때는 `scripts/build.mjs`의 `mascots` 목록에 이름을 넣습니다.

마스코트 파일 이름은 `gonghunt-mascot-<이름>-<너비>.<확장자>` 꼴이고, PNG의 숫자는 너비(px)입니다. 판은 400×440이라 세로가 조금 깁니다. 크레용 결은 SVG 필터로 그리므로 원본에서 `filter`를 빼지 않습니다.

## 인트로 모션

인트로 모션은 [로고 인트로 캔버스](https://claude.ai/artifact/FCChjdRFcpHHed1BoTSHSU)에서 정했습니다. `src/motion/sprout.json`에 뿔 일곱 가지의 중심선(512 판 좌표), 굵기, 길이, 자라기 시작하는 지점(`start`)과 자라는 길이(`span`), 시간과 곡선이 있습니다. 자라는 끝 하나가 `front.start`에서 `front.end`까지 `easing.grow` 곡선으로 움직이고, 끝이 `start`를 지나면 그 가지가 자랍니다. 뿔 위에 배지의 노랑 판(`src/badge.svg`)을 얹으므로 끝 장면은 배지와 같습니다.

앱 스플래시(gonghunt-web `apps/app`)도 같은 값을 씁니다. 값을 바꾸면 앱 쪽도 함께 바꿉니다.
