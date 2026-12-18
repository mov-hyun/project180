# AGENTS.md — project180

작업 전에 반드시 읽을 것 (저장소 밖, 절대 경로):
1. `/Users/hyun/workspace/61_projects/2026/서울 야간 해커톤/AGENTS.md` — 대회 맥락·심사기준·절대 규칙
2. `/Users/hyun/workspace/61_projects/2026/서울 야간 해커톤/codex-work/brief.md` — 전략·정직성 규칙
3. `/Users/hyun/workspace/61_projects/2026/서울 야간 해커톤/codex-work/specs/mvp.md` — 개발 스펙(데이터 계약·화면·완료 기준)

## 저장소 규칙
- `pipeline/` = Python 데이터 파이프라인, `src/`·`public/`·`e2e/` = Next.js 웹. 지시서가 정한 폴더만 수정한다.
- 키는 `.env.local`에서만 읽는다. 키 값을 출력·로그·산출물에 남기지 않는다. `NEXT_PUBLIC_` 접두 금지.
- 커밋·푸시·배포 금지.
- 사용자에게 보이는 모든 문구는 한국어, 짧고 구체적으로. 출처와 "추정/시연용" 표기를 빠뜨리지 않는다.
<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
