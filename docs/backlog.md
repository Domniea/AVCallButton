# Product backlog (post-MVP)

Living backlog for work after the room-alert MVP. Prefer updating this over burying decisions in chat.

Companion: [`vision.md`](./vision.md) · [`in-room-ops.md`](./in-room-ops.md) · Active MVP log: [`room-alert-dashboard.md`](./room-alert-dashboard.md)

## How coverage works today (context)

- Crew can be assigned to **rooms**, **zones**, or both; rooms may sit inside zones.
- Alert push recipients = **room coverage ∪ zone coverage ∪ event leads** (deduped; room > zone > lead).
- Leads therefore get a push for **every** room alert on the event, even when covered techs already got it — that floods lead phones during a show.

---

## Recommended direction: Claim + Pass (works for both staffing models)

Ship **one** coordination model — don’t fork “room mode” vs “float mode.” Soften UI by coverage context.  
Deeper in-room / schedule notes: [`in-room-ops.md`](./in-room-ops.md).

| Action | Meaning | Room color |
| --- | --- | --- |
| **Claim** (“I’m on it”) | Ownership when others might also respond | Stays red/yellow |
| **Need backup** | Stuck / overrun — page help (peers + **leads**) | Stays red/yellow; “Backup requested” |
| **Resolve** | Work is done | Clears when last active alert is gone |

**Claim** is mainly for `|coverage| >= 2`. **Need backup** is for everyone — especially **solo zone** (3–5 rooms, just you): re-notifying coverage only buzzes yourself; backup must escalate to **leads** (and any coverage peers). Lead mute does **not** block explicit backup requests. Details: [`in-room-ops.md`](./in-room-ops.md).

### Floater vs in-room / solo zone

| Staffing | How it feels |
| --- | --- |
| **Solo** (one room *or* alone on a multi-room zone) | Resolve-first; Claim hidden/auto; **Need backup** → leads (+ peers if any) |
| **Shared** (`|coverage| >= 2`) | **Claim** anti-collision; **Need backup** pages other coverage + leads |

**Do not** require claim before resolve. **Do not** make “Need backup” = re-notify an empty pool when solo.

### UI sketch (Alerts list + room detail)

- Shared + unclaimed → **Claim** · **Need backup** · **Resolve**  
- Solo → **Need backup** · **Resolve** (Claim hidden/auto)  
- Claimed by me → **Need backup** · **Resolve**  
- Claimed by someone else → “Claimed by {name}” · **Resolve** / lead help  

Maps to `ACKNOWLEDGED` for claim. Backup may stay acknowledged by requester while flagging backup-requested (exact field TBD at implement).

### Explicit non-goals for this slice

- Full dispatch / assign-to-other-user / geo “nearby” picker  
- SLA timers / auto-escalate  
- Separate app modes — infer Claim visibility from coverage overlap

---

## Backlog

Priority: **P0** = next up · **P1** = soon · **P2** = later · **P3** = park

### P0 — Lead alert push mute (streamline lead noise)

**Problem:** Event leads are always in the alert recipient union, so the lead phone blows up even when room/zone techs are the ones who should act.

**Intent:** Leads can opt to **silence alert pushes that they only receive because they are a lead**. Covered techs (room or zone assignment) must **always** keep alert pushes — that’s the point of the app.

**Rules**

1. Mute applies only when the user’s recipient `source === "lead"` (see `resolveAlertRecipients` / `mergeAlertRecipients`).
2. If the same person is **also** on room or zone coverage, they still get the push (source is room/zone after dedupe). Mute must not suppress those.
3. Mute does **not** remove leads from the board, Alerts tab, badge counts, or Ably invalidation — in-app situational awareness stays on.
4. Mute does **not** silence Chat (or other non-alert) notifications unless we add a separate control later.
5. Default: **leads receive alert pushes** (today’s behavior). Opt-in to silence.

**Likely shape**

- Preference scoped per **user × event** (or user × workspace if we want fewer toggles — decide at implement time; event-level is safer for mixed lead habits).
- Settings or Overview/drawer: “Alert pushes (as lead)” on/off.
- Server filters lead-sourced recipients before `notifyUsers` on create (and on Pass re-notify).

**Acceptance**

- [x] Timed mute: 1h / 4h / rest of day / clear — per event (`leadAlertMuteUntil`)  
- [x] Lead with mute on, not on coverage → no guest-alert push; board/list still update  
- [x] Lead with mute on, also on zone/room coverage → still gets alert push  
- [x] Need backup still pages muted leads  
- [x] Zone/room-only crew → unchanged; snooze control only for lead+  
- [x] Mobile Alerts tab snooze (header + bottom sheet)  
- [x] Web Alerts page snooze (header + modal)  

**Shape:** `GET|PUT /me/events/{eventId}/alert-push-prefs`

### P0 — Claim (“I’m on it”) + Need backup

**Problem:** Shared coverage can double-respond; **solo zone** ops stuck on one room can’t “pass” to an empty pool — they need to pull a lead / peer.

**Intent:** Claim = ownership when shared. Need backup = smart fanout (other coverage + **leads**, bypass lead mute).

**Acceptance**

- [x] API: acknowledge (OPEN → ACKNOWLEDGED) — `POST …/claim`  
- [x] API: need-backup → peers + leads; board/list “Backup requested”; auto-claim if still OPEN — `POST …/request-backup`  
- [x] Claim button when `|room∪zone coverage| >= 2`  
- [x] Need backup visible for solo and shared  
- [x] Mobile Alerts list + room detail actions + claim/backup copy  
- [x] Resolve still allowed while claimed  
- [ ] Lead mute interaction (mute not built yet; backup always pages leads)  

### P1 — Push deep link → room / alert

Notification tap opens the relevant room (or alert) instead of a generic tab.

**Acceptance**

- [x] Alert / backup pushes include `type=alert` + `workspaceId` / `eventId` / `roomId`  
- [x] Mobile tap → Alerts stack room detail (cold start + warm)  
- [x] Chat pushes already deep-linked; keep working + stamp `title` in data  
- [x] Persist last session from push so tab shell matches the event

### P1 — Smarter lead defaults (optional follow-on to mute)

If coverage exists for a room (room or zone assignee), consider **defaulting** lead push off for that event until the lead opts in — only if mute UX proves leads always turn it off manually. Don’t ship until mute exists and we’ve watched real shows.

### P2 — Auto-claim / hide Claim for solo room coverage

With Claim/Pass: if effective coverage for the room is a single tech (typical in-room op), auto-claim on open or hide Claim — Resolve + Pass only. See [`in-room-ops.md`](./in-room-ops.md).

### P2 — Schedule bucket + schedule URL (partial)

Room documents now use purpose buckets: **Schedule / Reference / Other**.  
Still open: optional external schedule URL; pin/replace “today’s schedule”; surface on “my room”. **No structured session grid.** PM reuses files they already have.

**Acceptance**

- [x] `RoomFileCategory` on File (`SCHEDULE` | `REFERENCE` | `OTHER`, default OTHER)  
- [x] Upload accepts category; mobile + web Documents UI grouped by bucket  
- [ ] Optional schedule URL on room  
- [ ] Pin / replace today’s schedule (morning re-upload)

### P2 — Manual room activity status

Op-tapped: Setting up · Ready · In session · On break · On hold · Finished. No agenda upload. Later can hint floaters when a room goes on break. Details: [`in-room-ops.md`](./in-room-ops.md).

### P2 — Post-event summary metrics

Replace Overview post-show stub: response times, alert volume, coverage load. Lead/org only. Break down by `requesterType` (PRESENTER vs ATTENDEE) once public QR always sets it.

### P2 — Attendee category routing (same QR)

After role chooser: attendee path gets categories (AV / lights / furniture / temp) with page vs House SMS vs log-only. Presenter path stays short urgency flow.

### P3 — Parked (vision, not next)

- Structured per-room session schedules (high PM cost; don’t require)  
- AI schedule extraction from conference packet  
- EMS / automatic schedule sync  
- Optional readiness checklists (configurable, not default tax)  
- Department routing / House SMS pools  
- Crew tab (coverage manage) — drawer may be enough  
- Web crew-dash parity  
- Web event AppShell polish (alert board live parity, Reports, Crew nav — parked)  
- Event-scoped uploaded docs API (`File` with roomId null) — Overview packet panel already has QR pack download; uploads next  
- Schedule toolset stays separate from QR packet / event docs buckets  

---

## Decisions

| Date | Decision |
| --- | --- |
| 2026-11 | Claim = shared anti-collision; Need backup = escalate (peers + leads); solo zone must not “pass” to self |
| 2026-11 | Explicit Need backup bypasses lead alert-push mute |
| 2026-11 | Claim optional before resolve; ack ≠ clear (room color unchanged) |
| 2026-11 | Lead alert-push mute is opt-in; never mute room/zone coverage recipients |
| 2026-11 | Lead mute filters `source === "lead"` only; coverage wins on dedupe |
| 2026-11 | In-app board/badge stay live for muted leads |
| 2026-11 | One room QR; first screen chooses PRESENTER vs ATTENDEE (no second sticker) |
| 2026-11 | In-room ops: no required structured schedules; file/URL + manual activity first ([`in-room-ops.md`](./in-room-ops.md)) |
| 2026-11 | Claim UI softens when solo; Need backup always available |
| 2026-12 | Room docs: Schedule / Reference / Other buckets (AI schedule extraction later) |

## Status

- [x] Public QR role chooser (Speaker/staff vs Attendee) → stores `requesterType`  
- [x] P0 Lead alert push mute (timed snooze on Alerts — mobile + web)  
- [x] P0 Claim + Need backup (API + mobile Alerts/room detail; Claim when coverage≥2)  
- [x] Chat inbox cleanup — Event / Zones▾ / DMs▾ (mobile + web)  
- [x] Swipe to hide DMs (per-user; history kept; resurfaces on new message / reopen)  
- [x] Profile display name + chat sender labels (first + last initial) + initials avatar  
- [x] Post-auth profile onboarding gate (name required; photo picker preview)  
- [x] P1 Persist profile photo (S3 avatar upload; replace initials when set)  
      — also: remove photo, web Account profile UI, drawer avatar  
- [x] P1 Push deep link (alert → room detail; chat → thread)  
- [ ] P1 Smarter lead defaults (after mute learns from real use)  
- [ ] P2 Auto-claim / hide Claim for solo coverage (Need backup still shown)  
- [ ] P2 Schedule bucket polish (URL + pin/replace)  
- [ ] P2 Manual room activity status  
- [ ] P2 Post-event metrics  
- [ ] P2 Attendee category routing  

## How to use in a new chat

> Read `docs/backlog.md`. Implement the next open **P0** item unless the user picks otherwise. Ask before expanding scope into P2/P3.
