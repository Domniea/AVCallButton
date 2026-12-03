# In-room ops & room context (notes)

Product notes for **dedicated room operators** vs floaters, plus progressive room schedule / activity ideas.  
Not an active build doc — capture decisions so we don’t force PM footwork the market won’t do.

Companion: [`backlog.md`](./backlog.md) · [`vision.md`](./vision.md)

## Guiding principle

**Never require someone to enter information they already keep somewhere else** (or don’t have at all).

Corporate AV is often layers removed from the conference agenda. Schedules change before doors. PMs frequently lack a clean per-room schedule. The app must work for:

1. **No schedule at all**  
2. **A PDF / link / master packet** the PM already has  
3. **Structured sessions** (later, optional)

Core call loop (QR → notify → board → resolve) must not depend on schedule data.

Same philosophy for readiness checklists: **optional and configurable**, not a tax on every show.

---

## Two staffing shapes (same event can mix both)

| Role | Typical coverage | What they need day-of |
| --- | --- | --- |
| **In-room op** | Assigned to **one room** (sometimes 1–2) | “My room” home: alerts for *this* room, schedule/docs, quick status. Mostly **Resolve**. |
| **Floater / zone tech** | Zone or many rooms | Board + Claim/Pass so two people don’t walk the same call; Pass when stuck mid-job. |

Leads see the whole board; mute lead *pushes* separately ([`backlog.md`](./backlog.md) P0).

---

## Rooms vs zones (QR reality)

- **Guest QR = room only** (`EventRoom.callToken`). There is no zone QR today — keep it that way for the core loop.
- Rooms may sit in a zone; **zone coverage** still gets pushes for that room’s alerts.
- Alerts are always **room-scoped** — push, board, and Alerts list show **which room** called. Zone assignment only expands *who is paged*, not *what room it is*.

Hotel / hospital / wing pattern: assign people to a **zone**. Guest scans **room** QR → every covered tech still sees “Room 204” (or whatever). Claim matters when multiple zone mates share that coverage.

---

## Claim / Need backup vs in-room ops

One coordination model — **don’t fork the product** into “room mode” and “float mode.” Soften the UI by context instead.

| Action | Meaning |
| --- | --- |
| **Claim** | I’m handling this (anti-collision when others might also walk it) |
| **Need backup** | Stuck / overrun — get help **beyond “buzz myself again”** |
| **Resolve** | Done |

**Important:** If you’re **solo** on a 3–5 room zone, “re-notify coverage” only pages **you**. That’s useless when Room A is eating the clock and Rooms B–D may buzz. Solo ops need **Need backup → escalate**, not Pass-to-empty-pool.

### Two jobs (don’t smash them)

| Job | When it matters | Who gets interrupted |
| --- | --- | --- |
| **Claim** | `|coverage| >= 2` for that room | Nobody new — marks ownership |
| **Need backup** | Always useful, especially solo | **Smart fanout** (below) |

### Need backup — recommended fanout

One button; server picks recipients:

1. **Other people in this room’s coverage set** (exclude self) — if any (zone buddy / room backup).  
2. **Event leads** — always include on backup request.  
3. **Lead mute does not apply** to explicit backup requests (crew asked for help on purpose).  
4. Keep alert **open / red**; board copy like “Backup requested · {room}”. Optional: stay claimed by requester so the board shows who’s stuck.

**Not in v1:** geo “nearby tech,” radio bridge, pick-a-person dispatcher. Later: optional “also notify adjacent zone coverage” if we add zone adjacency — nice-to-have, not required for the solo-zone pain.

### Real show example (your usual)

You’re alone on a zone of 4 rooms. Room 2 is taking longer than expected; you still own the zone.

- Tap **Need backup** on that alert (or from the room).  
- Lead(s) get a push: “Backup — Ballroom 2 · {your name}”.  
- If a second tech were on the zone, they’d get it too.  
- You keep working; room stays red until resolved (by you or whoever shows up).

Claim stays hidden/auto because `|coverage| === 1`. **Need backup** still shows.

### How to infer Claim button (only)

1. **Coverage set** = room ∪ zone coverage for that room (**exclude lead-only**).  
2. `|set| === 1` → hide Claim or auto-claim; show **Resolve** + **Need backup**.  
3. `|set| >= 2` → show **Claim** + **Need backup** + **Resolve**.

“Assigned to a zone” alone does **not** decide Claim — **overlap** does. Solo zone coverage of 4 rooms is still Resolve-first + Need backup.

### Explicit non-goals (this slice)

- Assign-to-other-user picker  
- Requiring claim before resolve  
- Zone-level guest QR  
- “I am an in-room op” preference as the primary switch  
- Treating Need backup as “re-notify only my empty coverage set” when solo  

---

## Progressive room schedule (do not require structured uploads)

Structured per-room session grids are **high effort / low reliability** for many PMs. Prefer progressive levels:

| Level | What | Effort | When |
| --- | --- | --- | --- |
| **1. Schedule document bucket** | Room docs: Schedule / Reference / Other; later pin URL + “today’s schedule”; surface on room / “my room” | Very low | Buckets shipped; URL/pin next |
| **2. Schedule link** | URL to Sheet / conf site / EMS — client updates elsewhere, app just opens it | Very low | With #1 |
| **3. Manual room activity** | Op taps: Setting up · Ready · In session · On break · On hold · Finished — **no schedule required** | Low | Strong candidate before structured schedules |
| **4. Structured sessions** | Start/end, titles, presenters per room | Medium | Only when a segment of customers demand it |
| **5. AI combine + divvy** | Ingest master packet(s) / multi-room schedules → propose per-room slices → human confirms | Medium–high | **Major later differentiator** (see below) |
| **6. Live sync from external EMS** | Auto pull | High | Park |

### Level 5 — Schedule AI Lambda (combine + divvy)

**Pain:** Corporate AV rarely gets clean per-room agendas. PMs dump a master show flow, conf app PDF, BEO stack, or “here’s everything.” Techs need **only their room’s day**, not the whole binder. Manual split is slow and drifts when the packet updates.

**Job:** A backend job (Lambda-shaped) that:

1. **Ingests** one or more schedule sources already in the event (uploaded PDFs, links-as-files, later Sheets/EMS exports)
2. **Combines** them into a single proposed timeline (dedupe / conflict flags)
3. **Divvies** sessions onto `EventRoom`s (and optionally zones) by room name / aliases
4. **Runs at event start and/or daily** (multi-day shows: “today’s slice” per room)
5. **Never auto-publishes** — PM/lead **confirms** (or edits) before room apps see structured sessions

Fits the guiding principle: techs get useful room schedules **without** forcing PMs to re-key a grid they don’t have. Packet in → propose → confirm → per-room view.

**Sellable angle:** competitors often stop at “upload a PDF to the room” or full EMS sync. Combine-all + daily divvy + confirm is rare and production-native.

**Explicit constraints**

- Core call loop still works with **zero** schedule AI  
- Bad extractions must be easy to reject; rooms keep Level 1–3 fallbacks  
- Cost/latency: batch job, not on every guest QR  
- Org/paid candidate later (compute + value) — free tier can stay docs/links only  

### Why manual activity status is valuable early

Even with zero agenda data, an in-room op can signal **In session** vs **On break**. That can later feed floater hints (“Ballroom 204 on break — good time to fix audio”) without anyone uploading a show flow.

Complements “next break” style alerts **without** owning the conference schedule. After Level 5 exists, activity status can still override or annotate AI sessions when the real room diverges.

### “My assigned room” sketch (concept)

```text
My assigned room
Ballroom 204
No active alerts · In session

Room schedule
  Friday_Show_Flow.pdf · Updated 8:42 AM   (or: Open schedule link)

Room documents
  6 files

[ Resolve alerts ]  [ Log issue ]  (support paths TBD)
```

Reuse existing room file storage; don’t invent a parallel CMS.

---

## Optional ops extras (configurable, not default tax)

- Room readiness checklists (per workspace/event templates)  
- “Log issue” without guest QR (staff-originated alert)  
- Event-level master schedule referenced by many rooms  

Sell the **simple deploy**: coverage + QR + pushes. Layer schedule/status for teams that want oversight.

---

## Decisions

| Date | Decision |
| --- | --- |
| 2026-11 | Don’t require structured room schedules for core product |
| 2026-11 | Prefer designated file + URL + manual activity before session grids / AI |
| 2026-11 | Claim/Pass one model; in-room solo ops get Resolve-first / soft-hide or auto-claim |
| 2026-11 | Checklists optional; never block show deploy on PM data entry |
| 2026-12 | Schedule AI = combine + divvy (event start and/or daily) with human confirm — major differentiator; still after Levels 1–3 |

## Status

- [ ] Designated schedule file + schedule URL on room  
- [ ] Manual room activity status (op-tapped)  
- [ ] Soft Claim UX for solo room coverage (with Claim/Pass P0)  
- [ ] Structured sessions — when demand  
- [ ] Schedule AI Lambda (combine + divvy + confirm; event/daily) — parked until Levels 1–3 prove out  
