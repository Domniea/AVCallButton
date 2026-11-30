# Product backlog (post-MVP)

Living backlog for work after the room-alert MVP. Prefer updating this over burying decisions in chat.

Companion: [`vision.md`](./vision.md) · Active MVP log: [`room-alert-dashboard.md`](./room-alert-dashboard.md)

## How coverage works today (context)

- Crew can be assigned to **rooms**, **zones**, or both; rooms may sit inside zones.
- Alert push recipients = **room coverage ∪ zone coverage ∪ event leads** (deduped; room > zone > lead).
- Leads therefore get a push for **every** room alert on the event, even when covered techs already got it — that floods lead phones during a show.

---

## Recommended direction: Claim + Pass (works for both staffing models)

Ship **one** coordination model that covers solo room techs *and* shared/floating zone coverage — don’t fork the product into two modes.

| Action | Meaning | Room color |
| --- | --- | --- |
| **Claim** (“I’m on it”) | This person owns the alert right now | Stays red/yellow (guest still needs help) |
| **Pass** (“Need backup”) | Release claim; put it back in the pool; re-notify covered techs | Stays red/yellow |
| **Resolve** | Work is done | Clears when last active alert is gone |

### Why this fits both cases

| Staffing | How it feels |
| --- | --- |
| **1 tech per room** | Claim is optional (or auto-claim on open later). They mostly Resolve. Pass is rare. UI stays simple — buttons exist but aren’t the main ritual. |
| **Zone / shared / floater** | Claim stops double-response. Pass is the “I’m stuck on another call — someone else take this” path. |

**Do not** require claim before resolve. **Do not** invent a separate “I’m occupied” status — Pass *is* that signal (release + ask for help).

### UI sketch (Alerts list + room detail)

- Unclaimed active → **Claim** · **Resolve** · Open room  
- Claimed by me → **Pass** · **Resolve** · Open room  
- Claimed by someone else → show “Claimed by {name}” · **Resolve** (lead/override) · optional **Pass** for lead later  

Maps to existing `ACKNOWLEDGED` + `acknowledgedBy` / `acknowledgedAt`. Pass → back to `OPEN`, clear ack fields, then notify again (coverage only — respect lead mute below).

### Explicit non-goals for this slice

- Full dispatch / assign-to-other-user picker  
- SLA timers / auto-escalate  
- Hiding Claim when coverage count === 1 (can soft-optimize later; ship one UI first)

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

- [ ] Lead with mute on, not on coverage → no alert push; board/list still update  
- [ ] Lead with mute on, also on zone/room coverage → still gets alert push  
- [ ] Zone/room-only crew → unchanged; no mute control required for them  
- [ ] Lead with mute off → same as today  

### P0 — Claim (“I’m on it”) + Pass (“Need backup”)

**Problem:** Shared coverage / floaters can double-respond; a busy floater has no way to put a call back in the pool.

**Intent:** Lightweight ownership without a dispatch board.

**Acceptance**

- [ ] API: acknowledge (OPEN → ACKNOWLEDGED, set actor/timestamps) + pass/release (→ OPEN, clear ack, re-notify coverage)  
- [ ] AuthZ: event roster (same family as resolve); decide if only claimer or also lead can Pass v1  
- [ ] Mobile Alerts list + room detail show claim state and actions  
- [ ] Board/list copy: “Claimed by …” without changing severity color rules  
- [ ] Pass re-notify respects lead mute rules above  
- [ ] Resolve still allowed while claimed; last resolve still greens the room  

### P1 — Push deep link → room / alert

Notification tap opens the relevant room (or alert) instead of a generic tab.

### P1 — Smarter lead defaults (optional follow-on to mute)

If coverage exists for a room (room or zone assignee), consider **defaulting** lead push off for that event until the lead opts in — only if mute UX proves leads always turn it off manually. Don’t ship until mute exists and we’ve watched real shows.

### P2 — Auto-claim on open (solo-friendly polish)

Opening an alert detail auto-claims if unclaimed — reduces taps for 1:1 room techs without removing Claim/Pass for shared coverage.

### P2 — Post-event summary metrics

Replace Overview post-show stub: response times, alert volume, coverage load. Lead/org only. Break down by `requesterType` (PRESENTER vs ATTENDEE) once public QR always sets it.

### P2 — Attendee category routing (same QR)

After role chooser: attendee path gets categories (AV / lights / furniture / temp) with page vs House SMS vs log-only. Presenter path stays short urgency flow.

### P3 — Parked (vision, not next)

- Request categories / types  
- Presenter vs attendee QR  
- Department routing  
- Crew tab (coverage manage) — drawer may be enough  
- Web crew-dash parity  

---

## Decisions

| Date | Decision |
| --- | --- |
| 2026-11 | One Claim + Pass model for solo *and* shared coverage; no separate “occupied” status |
| 2026-11 | Claim optional before resolve; ack ≠ clear (room color unchanged) |
| 2026-11 | Lead alert-push mute is opt-in; never mute room/zone coverage recipients |
| 2026-11 | Lead mute filters `source === "lead"` only; coverage wins on dedupe |
| 2026-11 | In-app board/badge stay live for muted leads |
| 2026-11 | One room QR; first screen chooses PRESENTER vs ATTENDEE (no second sticker) |

## Status

- [x] Public QR role chooser (Speaker/staff vs Attendee) → stores `requesterType`  
- [ ] P0 Lead alert push mute  
- [ ] P0 Claim + Pass  
- [ ] P1 Push deep link  
- [ ] P1 Smarter lead defaults (after mute learns from real use)  
- [ ] P2 Auto-claim on open  
- [ ] P2 Post-event metrics  
- [ ] P2 Attendee category routing  

## How to use in a new chat

> Read `docs/backlog.md`. Implement the next open **P0** item unless the user picks otherwise. Ask before expanding scope into P2/P3.
