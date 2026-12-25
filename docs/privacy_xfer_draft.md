# 개인정보 처리방침 추가 문구 초안 (공개 문서라 사용자 승인 후에만 privacy.html 에 반영)

## 한국어
**기록 옮기기(임시 코드)**
이용자가 「설정 → 기록 옮기기 → 임시 코드 만들기」를 누르면, 게임 진행 기록(전공, 해금한 무기, 강화 단계, 호감도, 클리어 기록, 모험 기록, 익명 통계 설정)이 무작위로 만든 8자리 임시 코드와 함께 서버(구글 시트)에 올라갑니다. 이 기록은 **2시간 뒤 자동으로 삭제**되며, 그 전까지 같은 코드를 입력하면 다른 기기에서 받을 수 있습니다. 이름, 이메일, 연락처 등 이용자를 알아볼 수 있는 정보는 함께 올리지 않으며, 이용자가 이 기능을 누르지 않으면 아무것도 서버로 보내지 않습니다.

**이용 횟수 집계** (「익명 통계」를 켠 경우에만)
이 기능을 사용할 때마다 사용 시각, 종류(만들기·받기 성공·받기 실패), 접속한 곳(웹·앱 구분), 게임 버전, 언어, 기기별 무작위 익명 번호가 별도 시트에 한 줄씩 기록되며, 기능 이용 규모를 파악하는 용도로만 쓰고 받은 날부터 **1년 보관 뒤 삭제**합니다. 옮기는 기록의 내용은 이 집계에 저장되지 않습니다. 「익명 통계」를 끄면 이 집계에도 기록되지 않습니다.

## English
**Moving your progress (temporary code)**
If you tap "Settings → Move your progress → Make temp code", your game progress (Valor, unlocked weapons, upgrades, affection, clear records, adventure progress and anonymous-stats setting) is uploaded to a server (Google Sheets) together with a randomly generated 8-character temporary code. It is **deleted automatically after 2 hours**; until then, entering the same code on another device downloads it. No name, email or contact details are uploaded, and nothing is sent unless you tap the button.

**Usage counts** (only when "anonymous stats" is on)
Each time you use this feature, one row is added to a separate sheet with the time, type (create / receive success / receive failure), where you play (web or app), game version, language and a random per-device anonymous ID. It is used only to see how much the feature is used and is **kept for 1 year, then deleted**. The contents of your progress are not stored in this log. Turning off "anonymous stats" also stops this logging.

## 스토어 쪽 확인
- 구글 플레이 「데이터 보안」 설문: 이용자가 직접 요청할 때만 앱 활동 데이터가 서버로 전송되고 2시간 뒤 삭제됨을 반영할지 확인이 필요합니다.
- 앱인토스 검수 정책에 해당 항목이 있는지 확인이 필요합니다.

---
# 자동 백업 추가 문구 초안 (승인 후에만 privacy.html 에 반영)

**라. 「설정 → 자동 백업」을 직접 켠 경우**
기기의 기록이 사라졌을 때 되찾기 위한 기능이며, 처음에는 꺼져 있습니다. 켜면 게임 진행 기록(전공, 해금한 무기, 강화 단계, 호감도, 난이도별 클리어 기록, 모험 기록, 익명 통계 설정과 익명 번호)이 무작위 12자리 복구 코드, 이 기능 전용 무작위 기기 번호, 올린 횟수·시각과 함께 서버(구글 시트)에 올라가고, 이후 기록이 바뀌면 자동으로 최신 내용으로 바뀝니다. 이름·이메일·연락처는 올리지 않습니다. 복구 코드를 아는 사람은 기록을 받을 수 있습니다. 자동 백업을 끄면 서버의 기록을 바로 삭제하고(다른 기기가 같은 코드로 이어서 쓰고 있으면 그 기록은 유지), 마지막으로 올린 뒤 1년이 지나도 삭제합니다.

- 함께 고칠 곳: 2항(보관 기간), 3항(저장 위치), 4항("기기 안에만 저장" 예외에 라.를 추가), 변경 이력.
- 스토어: 구글 플레이 「데이터 보안」 답변을 다시 확인해야 합니다.

---
2026-12-26: 자동 백업 암호화·이전 기록 문구는 승인받아 privacy.html 에 바로 반영했습니다(위 라. 초안은 이전 방식).

---
# itch.io 로그인 저장 문구 초안 (승인 후에만 privacy.html 에 반영)

**라. 「itch.io로 로그인」을 직접 누른 경우 (itch.io 버전)**
기기의 기록이 사라졌을 때 되찾거나 다른 기기에서 이어서 하기 위한 기능이며, 로그인하지 않아도 게임을 할 수 있습니다. 로그인하면 게임 서버가 itch.io 에서 공개 프로필을 받아 유저 번호만 확인하고, 이를 알아볼 수 없는 값으로 변환해 저장합니다. 이메일과 비밀번호는 받지 않으며, 별명 등 프로필의 다른 내용은 저장하지 않습니다. itch.io 가 준 접속 열쇠는 번호를 확인한 뒤 저장하지 않고 버립니다.
로그인한 동안 게임 진행 기록(전공, 해금한 무기, 강화 단계, 호감도, 난이도별 클리어 기록, 모험 기록, 익명 통계 설정과 익명 번호), 이 기능에만 쓰는 무작위 기기 번호, 저장 횟수와 시각, 로그인 상태 확인용 값이 서버에 저장되고, 기록이 바뀌면 자동으로 최신 내용으로 바뀝니다. 이전 기록은 최대 7개를 30일 동안 보관합니다. 개발자는 저장된 게임 기록을 볼 수 있습니다.
로그아웃하면 저장을 멈추지만 서버의 기록은 남습니다. 「서버에 저장한 기록 지우기」를 누르면 이전 기록까지 바로 삭제하고 모든 기기에서 로그아웃합니다. 지우지 않아도 마지막으로 저장한 뒤 1년이 지나면 삭제합니다.

**복구 코드 방식 종료:** 2026년 12월 25~26일에 제공한 복구 코드는 새로 만들지 않으며 2027년 1월 25일까지만 쓸 수 있습니다. 그 뒤 코드로 저장한 기록은 서버에서 모두 삭제합니다. 그 전에 로그인하면 기록을 계정으로 옮기고 코드로 저장한 기록을 삭제합니다.
