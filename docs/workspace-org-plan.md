# Workspace / org tools plan

Living plan for **standing shop tools** (pre-prod, team sharing, Slack bridge, org metrics) on top of the live-event loop.

Companion: [`chat-plan.md`](./chat-plan.md) · [`vision.md`](./vision.md) · [`backlog.md`](./backlog.md) · [`architecture.md`](./architecture.md)

**Not an active build doc yet** — capture direction so we don’t turn the product into Teams/Slack. Ask before big detours; ship event ops first.

---

## Problem we’re solving

Google Chat / Microsoft Teams / Slack-as-everything fail production shops because **one noisy river** mixes HR, jokes, client chatter, and show traffic.

We want:

1. **Workspace** — quiet, persistent org tools (pre-prod chat, roster, shared files)
2. **Event** — hot show ops (alerts, coverage board, zone/event chat) — already the core product
3. **Slack** — optional bridge for important signals, not a second inbox clone

Native chat stays **ops-shaped**. We are still **not building Slack**.

---

## Layer model

| Layer | Job | Noise rule |
| --- | --- | --- |
| **Workspace** | Standing company: team chat, directory, shared library, draft/prep events | Low volume; always on |
| **Event** | Live floor: QR calls, coverage, board, claim/backup, event/zone/DM chat | Hot while event accepts calls; quiet after end |
| **Slack (integration)** | Mirror *important* outs: HIGH alert, backup requested, optional digest | Crew can stay in Slack without living in-app 24/7 |

Mental model:

```text
Workspace (shop)
  └── Members / roles
  └── Standing chat + shared library
  └── Event (show)
        └── Rooms / zones / coverage / alerts / event chat
```

---

## Freemium fit (guerrilla → org)

**Free must include the real floor loop** (or adoption dies):

- Small caps (e.g. 1 workspace, 1 active event, modest rooms/crew)
- QR calls, coverage push, board, claim/backup, basic event chat

**Paid org** unlocks standing shop + proof + bridges:

- More events / rooms / seats
- Workspace chat + shared library
- Slack (and later similar) integrations
- Metrics / exports / response times
- Branding, multi-workspace, retention

Gate **capacity + org tools + metrics**, not the core coordination loop.

Rough market band (context only): RoomGrid ~$99–299/yr; BanquetAssist ~$149/venue/mo; Breakout Connect ~$199–399/mo. Org tier ~$79–149/mo is a plausible early band.

---

## Workspace features (phased)

### A — Foundations (after event chat polish)

Prereq from [`chat-plan.md`](./chat-plan.md): mute/snooze + quiet after event end (noise control before adding more chat).

| Item | Intent |
| --- | --- |
| **Workspace thread(s)** | One (or few) standing shop channels — not per-event |
| **Membership-scoped** | Only `ACTIVE` workspace members; not global DMs |
| **Quiet defaults** | No show-alert spam into workspace chat |

Likely evolve `ChatThread` with type `WORKSPACE_GROUP` (or similar) — decide at implement; don’t fork a second chat stack.

### B — Team sharing / pre-prod

| Item | Intent |
| --- | --- |
| **Shared library** | Templates, default room docs, QR packs, run-of-show PDFs — workspace-scoped S3 + File metadata |
| **Schedule AI (later)** | Combine master packets → divvy per room (event start / daily) with confirm — see [`in-room-ops.md`](./in-room-ops.md) Level 5; strong org/paid candidate |
| **Directory** | Who’s on the shop; rank/role; optional skill tags later (audio/video/stage) — don’t overbuild HR |
| **Event prep** | Draft event, assign coverage, hang docs **before** doors — reuse existing event model |

### C — Slack bridge (org / paid)

Useful hooks only:

- New **HIGH** alert → configured Slack channel (room, priority, deep link)
- **Need backup** → lead/coverage channel or usergroup
- Optional daily/weekly digest

**Explicit non-goals for Slack v1**

- Full two-way chat mirror (recreates noise)
- Reactions / threads-of-threads parity
- Replacing FreeSpeak / hardwire intercom

### D — Org metrics (paid; see vision)

- Response times, alert volume, coverage load
- Lead/org only; by presenter vs attendee when available
- Exportable; post-event first, then cross-event workspace views

Align with [`backlog.md`](./backlog.md) P2 metrics stub and [`vision.md`](./vision.md) Event Intelligence (later).

---

## Sequencing (recommended)

1. Event chat Phase 6 leftovers — mute/snooze, quiet after event end  
2. Thin **workspace** group chat (+ membership rules)  
3. Workspace **shared library** (reuse Uploads / File patterns)  
4. Slack **outbound** webhooks for alert + backup  
5. Org **metrics** dashboards / exports  

Do **not** block the production call-loop MVP or claim/backup polish on this doc.

---

## Differentiation (keep sharp)

vs Teams/Google: context by **show**, not one #general.  
vs Slack: we own **coverage + room board + claim/backup**; Slack is a notify pipe.  
vs QR-only request tools: standing **workspace** + live **event** ops in one product.

One-liner for later marketing:

> Shop tools without Teams noise — and a coverage-aware floor board when the show is live.

---

## Explicit non-goals (near-term)

- Full Slack/Teams feature set inside the app  
- HR / payroll / shift marketplace  
- Hotel-first workflows as the first org push (production-first GTM; industry-agnostic model stays)  
- Voice/PTT partyline competing with FreeSpeak (optional later: alert/zone-linked walkie-lite — separate decision)  
- Org analytics before the operational record is loved on real shows  

---

## Status

- [ ] Decisions captured (this doc)
- [ ] Event chat mute / quiet-after-end
- [ ] Workspace group thread design + schema
- [ ] Shared library v1
- [ ] Slack outbound (alert + backup)
- [ ] Org metrics v1

## How to use in a new agent chat

> Read `docs/workspace-org-plan.md` for workspace/org/Slack direction. Do not start Slack or workspace chat until event chat polish and current [`backlog.md`](./backlog.md) P0/P1 allow it. Ask before schema changes to `ChatThread`.
