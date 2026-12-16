# KC Stories: fully automated operation

**Goal:** outreach. Grow KC's audience with entertaining stories, made and published by the growth engine with no human in the loop. The owner gets reports and can stop everything with `gme pause`.

## Decisions (owner, 14–15 Dec 2026)
- **Cadence:** 2 long-form episodes a week. Each whole story is also posted in order as 4 to 7 numbered parts of about a minute (owner, 16 Dec 2026: the first clips started mid-story and confused people).
- **Platforms:**
  - Episodes: YouTube, **public**.
  - Shorts: YouTube Shorts, Instagram Reels, Facebook Reels, Threads and Bluesky.
  - TikTok is on hold. X and Pinterest are dropped.
- **Lead:** Kaos in every episode. Recurring cast from `story/characters.json`.
- **Parts (shorts):** back to back, part 1 starts at the very beginning, nothing is skipped. "Part 2 of 7" is on the video and first in the caption. Cut from the landscape master and letterboxed to 9:16. No vertical re-render.
- **Look:** `story/STYLE.md` is the standard.

## Budget
**ElevenLabs Starter, measured.** The pilot cost 2,772 credits for 6,627 characters (0.42 credits per character on v4). The daily engine uses about 140 credits a day.

| Item | Credits a month |
|---|---|
| 2 episodes a week (8.7 episodes) | about 24k |
| Daily engine | about 4.2k |
| **Total** | **about 28k** of 38.5k |

No upgrade is needed. The local guard now records credits actually charged, and story narration refuses to run if it would leave fewer than 4,000 credits.

**Anthropic:** Opus 5.5 writes the script and the staging; Haiku 5.5 is the independent judge. The first automatic episode cost £0.80; staging now runs at low effort and weak clips are re-chosen with a small call instead of a full rewrite, aiming for about £0.45. The writer has its own ceiling of £4.50 a month (`configs/models.json`, `story.monthly_gbp`), under the £5 a month set in the Anthropic console. When it is reached, no new episode is written until the next month and Telegram says so. **Music and sound effects** are procedural, so £0.

## Weekly loop

| When (Europe/London) | Unit on the N95 | What it does |
|---|---|---|
| Mon and Thu, 08:00 (again at 20:00 if the first run stopped) | `gme-story.timer` | `gme story auto`: makes and queues the next episode. Skips if the next Tuesday or Friday slot already has one |
| Tue and Fri, 19:00 | `gme-publish.timer` | The episode goes public on YouTube |
| Daily, 12:30 and 20:30 | `gme-publish.timer` | One part per slot, in order, starting 20:30 on release day, on YouTube, Instagram, Facebook, Threads and Bluesky |
| Sun, 18:00 | `gme-story-report.timer` | `gme story report`: Telegram summary of what was posted, failed, is coming up, and AI spend |

`gme story auto` (`gme/story_auto.py`, `gme/story_writer.py`):
1. **Script.** Reads the series bible (`$GME_HOME/story/series.json`, seeded from `story/series.json`: world, cast, past episodes, open threads) and takes the least recently used genre. Code checks length, second person, no numerals, new title, and distinct-looking new characters. A draft that fails goes back with the reasons, at most twice.
2. **Judge.** A second model checks safety (nothing real, nothing explicit, not mistakable for news, not a retelling), second person and sense. Unsafe never passes.
3. **Staging.** The model picks from a fixed library: 14 sets (`sets.js`), 22 actions, 9 camera moves, 4 effects and the sound list. `compile_scene` drops anything the library cannot do. `director.js` turns the result into animation and adds cuts to any shot longer than 9 s.
4. **Narrate, render, look.** The picture is rendered once (about 15 minutes on the N95), then a vision check looks at two frames of every scene. Broken scenes are restaged simply and only those re-render; too many broken scenes stop the run.
5. **Mix, QA, parts, thumbnail, text checks, queue.** Code cuts the parts in the silences between lines, at scene changes where possible (`story.parts`); the model writes one hook line per part and the judge checks them. The thumbnail is the still the model picks, with the title. A missing hook or thumbnail does not stop an episode. Otherwise all or nothing: no post is queued unless everything passed.

A run that stops resumes at the stage it reached. After three failed runs an episode is set aside and the next run starts a new one. Generated episodes live in `$GME_HOME/story/episodes/`.

**Stop everything:** `gme pause`. **Make one by hand:** `gme story auto [--no-queue]`. **Swap an episode's unsent parts:** `gme story shorts <dir>`, then `gme story queue <dir> --replace`.

## Outreach levers built in
- Every short opens on a hook card in the first 3 s and ends by naming the next part.
- Episode titles are written for search and click-through, and each has its own thumbnail (channel verified 16 Dec 2026).
- Series continuity: each episode ends on a thread for the next one. Playlists by series.
- Weekly learning: the hooks, premises and lengths that retain best are weighted up in the next premise and script prompts.

## Results
`gme metrics collect` (`gme/metrics.py`, `gme-metrics.timer`, four times a day) stores dated snapshots of every post and channel in `$GME_HOME/metrics.db`, for the app videos as well as the stories:
- **Posts:** YouTube (views, likes, comments), Instagram (views, reach, likes, comments, shares, saves), Facebook (views, reactions), Threads (views, likes, replies, reposts, quotes), Bluesky (likes, replies, reposts, quotes, saves; it has no view count).
- **Channels:** YouTube watch time, average view length and percentage, subscribers gained and lost; Instagram reach; Facebook views and follows; Threads views; Bluesky followers.
- **YouTube, once a day** (`gme/youtube_insights.py`, through the one-hour token Postiz holds, read only): retention curve, traffic sources and watch time per video; audience country, device, age and gender; comment text without authors; total subscribers.
- **What each post was:** link, hook, length, format, genre or kind, episode.

`gme metrics show` ranks videos against the normal video of the same kind on the same platform. Once at least 5 story shorts are 3 days old, the same ranking goes to the writer as a hint.

## Not built yet
- Playlists.
- Rig v2 toward `STYLE.md` (tapered limbs, blended expressions, blinking).
