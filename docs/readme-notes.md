# Notes for the README

Facts to carry into the README in Milestone 6. Every number here was measured.

## The demo scenario

The demo scenario was adjusted and its seed chosen to show a clear shortage. The benchmark was not.

## Live reliability test (27 December 2026, IST)

8 full runs on the live site with real Gemini, about 110 seconds apart.

**7 were finished by Gemini and 1 by the rule-based planner. All 8 ended with a correct plan that used every clear reply.**

| Run | Finished by | Seconds |
|---|---|---|
| 1 | Gemini | 10.3 |
| 2 | Gemini | 12.2 |
| 3 | Gemini | 15.2 |
| 4 | Gemini | 8.6 |
| 5 | Rules | 9.0 |
| 6 | Gemini | 9.2 |
| 7 | Gemini | 10.6 |
| 8 | Gemini | 8.6 |

In run 5, Gemini misquoted a two-part reply, had its plans refused and used all of its steps, so the rules finished.

These 8 runs are a small test of one scenario, and the agent was changed after them. In 7 further runs during those changes, Gemini finished 5. The other 2 were stopped by the site's own limit on runs for each visitor, which was then raised from 6 to 15 in 10 minutes. The rules finished those 2 correctly.

After a later change to how the agent asks, 3 more runs on the live site were all finished by Gemini: a check, the recorded run, and a drop-out where it asked 4 scribes until the sitting was covered.

Why earlier runs failed: the free tier allows 15 requests a minute for each model and a run used 8 to 10, backup models sometimes took over 20 seconds, and some connections dropped.

## Benchmark

`npm run bench` writes `lib/benchmark-results.json`, shown at `/results`. It uses plain code only, with no AI. Seeds 1 to 50 were fixed in advance, and none was dropped or replaced. The generator was committed before its first run on those seeds, and was not changed after it.

Results for 50 random, made-up timetables with 2,513 exam sittings:

| | No scribe | Waiting |
|---|---|---|
| Draft | 75 | 853 |
| Up to 1 exam moved | 21 | 652 |
| Up to 2 exams moved | 10 | 464 |

- 33 timetables had no shortage, so moving exams was not needed to find a scribe.
- 14 of the 17 shortages were fixed completely.
- 3 were only reduced: seed 28 (13 to 4), seed 43 (10 to 3) and seed 44 (8 to 3). For seed 44, a second move did not help.
- No shortage stayed exactly the same.

"Waiting" is not a confirmed scribe. The data is synthetic and does not prove real-world results.

### The generator (`lib/benchmark.ts`)

- Window: 1 to 20 February 2027, without Sundays and the second Saturday.
- 3 to 5 programmes with 3 exams each, on random dates and sessions that follow the timetable rules. 15% of exams are locked.
- 3 to 5 schools, each with its own exams for 4 to 8 open days in a row, in the morning, the afternoon or both.
- 16 to 32 students who need a scribe for 1 to 3 papers.
- 25 to 45 scribes with 2 of 3 languages. In their calendars, 15% of sessions are free, 30% are busy and the rest are unknown.

## Simulated parts

Messages and scribes are simulated, and all people, schools and colleges are fictional.
