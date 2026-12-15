# KC Stories: fully automated operation

**Goal:** outreach. Grow KC's audience with entertaining stories, made and published by the growth engine with no human in the loop. The owner gets reports and can stop everything with `gme pause`.

## Decisions (owner, 14–15 Dec 2026)
- **Cadence:** 2 long-form episodes a week, and 5 shorts from each episode.
- **Platforms:**
  - Episodes: YouTube, **public**.
  - Shorts: YouTube Shorts, Instagram Reels, Facebook Reels, Threads and Bluesky.
  - TikTok is on hold. X and Pinterest are dropped.
- **Lead:** Kaos in every episode. Recurring cast from `story/characters.json`.
- **Shorts:** cut from the landscape master and letterboxed to 9:16. No vertical re-render.
- **Look:** `story/STYLE.md` is the standard.

## Budget
**ElevenLabs Starter, measured.** The pilot cost 2,772 credits for 6,627 characters (0.42 credits per character on v4). The daily engine uses about 140 credits a day.

| Item | Credits a month |
|---|---|
| 2 episodes a week (8.7 episodes) | about 24k |
| Daily engine | about 4.2k |
| **Total** | **about 28k** of 38.5k |

No upgrade is needed. The local guard now records credits actually charged, and story narration refuses to run if it would leave fewer than 4,000 credits.

**Anthropic** (premise, script, shot list) runs inside the existing `ai` cap. **Music and sound effects** are procedural, so £0.

## Weekly loop

| When (Europe/London) | What runs on the N95 | Output |
|---|---|---|
| Mon and Thu, 01:00 | `gme story auto` produces the next episode | Episode, 5 shorts, QA |
| Tue and Fri, 17:00 | The episode publishes to YouTube | Public long-form |
| Every day, at the slots in `configs/content.json` | One short per platform | Shorts feed |
| Sun, 18:00 | `gme story report` | Telegram: views, retention, subs, credits, £ |

`gme story auto` runs these steps:
1. **Premise:** the LLM picks a logline. It reads the series bible (`story/series.json`: cast, open threads such as "Article 89. Ask Mira.", what has already happened) and the analytics ranking of past hooks.
2. **Script:** the LLM writes `episode.json`, which is validated:
   - 1,000–1,300 words;
   - second person;
   - a fiction notice;
   - 5 shorts, each 30–60 s, with a hook (60 s or less is best for reach);
   - a known music mood for every scene.
3. **Shot list:** the LLM writes `shots.json`, which is declarative and contains no code. For each scene it gives:
   - a set from the library;
   - the time of day and weather;
   - the cast and their blocking, cued by spoken phrase (enter, walk to, face, expression, gesture, ride, hand over);
   - props;
   - camera (wide, medium, close or track, on a character);
   - effects;
   - sound cues.

   It is validated against the set, prop and action library.
4. **Narrate**, cached and budget-guarded, then build the timeline.
5. **Direct:** the generic director (`render/story/director.js`) turns `shots.json` into scenes, using CINE, KIT and CAST.
6. **Render** the episode, mix it and run technical QA.
7. **Visual QA:**
   - Stills are rendered at every cue.
   - Automated checks: characters inside the frame and big enough, nothing blank, text readable.
   - Optionally, a small vision-model review.

   A failure retries once with a simpler shot list. If that also fails, nothing is posted and a Telegram alert goes out.
8. **Shorts** are cut and pass QA.
9. **Queue:** the episode and shorts go into the existing queue and are published by the existing Postiz flow. No new posting engine.

## Outreach levers built in
- Every short opens on a hook card in the first 3 s and ends with "Full story on the channel".
- Episode titles are written for search and click-through, and the thumbnail is a rendered frame with a big headline.
- Series continuity: each episode ends on a thread for the next one. Playlists by series.
- Weekly learning: the hooks, premises and lengths that retain best are weighted up in the next premise and script prompts.

## Build order
1. ✅ Pipeline, pilot, letterboxed shorts, credit-accurate guard.
2. **Director and shot-list schema:** generalise the ep001 staging into templates, then re-stage ep001 from a shot list to prove it.
3. **Writer:** premise, script and shot list from the LLM, validated against the schemas.
4. **Visual QA**, plus a retry with a simpler fallback.
5. **Publishing:** queue integration and the publish schedule.
6. **N95 deployment:** Chromium for the renderer, systemd timers, Telegram alerts, a test run.
7. **Reports and the analytics feedback loop.**
8. **Rig v2** toward `STYLE.md`, in steps, each checked on a test scene.

The pilot goes public only when the owner says "launch". After that, the loop runs on its own.
