# ScribeFirst

**Other apps search for a scribe after the exam date is fixed. ScribeFirst fixes the date so that a scribe is available.**

- **Live site:** https://scribefirst.vercel.app (no login)
- **Video:** [Demo video (2 minutes)](https://drive.google.com/file/d/1yUdT-XQdKQVAafdHVpDuW0M6UgI2Fi6q/view?usp=sharing)

ScribeFirst is an AI agent for exam coordinators. It checks a draft exam timetable for scribe shortages before it is published, asks scribes when they are free, and finds the smallest date change that helps. A person approves it.

## The problem

Some disabled students need a **scribe**, a person who writes down their exam answers. Scribes are often school students. When a college holds exams while schools have exams too, the scribes are busy and the student can miss the paper.

This happened in December 2026. [Matrix News reported](https://web.matrixnews.in/news/yhtxaidnpsoiy/scribe-shortage-keeps-disabled-students-from-calicut-university-exams) that disabled students at colleges affiliated with the University of Calicut missed first-semester exams, because the new dates clashed with school half-yearly exams.

ScribeFirst is not connected with the University of Calicut.

## The solution

**1. See the shortage before the dates are published.** One student taking one exam is a "sitting". In the demo, 7 of 47 sittings have no scribe.

![The draft timetable. World History has 2 sittings with no scribe and 3 waiting. Business Law has 5 with no scribe, because the scribes have school exams at that time.](docs/images/1-draft.png)

**2. The agent asks scribes and suggests the smallest change.** This is the recorded Gemini run that you can play on the site.

![The agent's steps beside its plan: move World History and Business Law. A table shows sittings with no scribe going from 7 to 0.](docs/images/2-plan.png)

**3. The coordinator approves, and only then do the dates change.**

![The timetable after approval. World History and Business Law show where they moved from, and the exams are marked Covered.](docs/images/3-approved.png)

**Try it:** press **Check timetable**, approve the plan, then press **Reply as a scribe** and send "Sorry, I can't come."

## How the agent works

Gemini chooses which tool to use next, reads the result and decides again, until it has a plan or nothing more can help.

| Tool | What it does |
|---|---|
| `check_shortages` | Counts sittings that are covered, waiting or without a scribe |
| `rank_questions` | Lists the scribes worth asking |
| `message_scribe` | Asks one scribe about one exam session (simulated) |
| `read_replies` | Reads new replies |
| `record_availability` | Saves a clear yes or no, with the scribe's exact words |
| `test_change` | Tests a date change without saving it |
| `find_smallest_fix` | Searches every allowed change of 1 or 2 exams |
| `propose_plan` | Sends a plan to the coordinator |

- **Unclear replies:** "Maybe after 2?" is never saved as a yes. The scribe stays unknown and gets one follow-up question.
- **Drop-outs:** if a scribe cancels, the agent asks others before it moves an exam. It continues until the sitting is covered, no useful scribe is left, or its 6 messages are used.
- **A person always decides:** the agent has no tool that changes the timetable. A new date affects many students, and the coordinator knows things the data does not. They can approve the plan, see another option, or reject it with a reason.
- **If the AI stops:** a rule-based planner finishes from the same point, and the screen says so.

## What is AI and what is plain code

| AI (Gemini) | Plain code |
|---|---|
| Chooses the next step | Counts sittings and matches scribes to students |
| Writes the messages | Searches for the smallest change |
| Understands replies in English, Hindi and Hinglish | Checks each saved answer against the scribe's exact words |
| Turns a rejection reason into limits | Enforces the timetable rules and those limits |

Every count on the screen comes from plain code, never from the AI.

```mermaid
flowchart TD
    A["Coordinator's browser"] -->|timetable and replies| B[Server on Vercel]
    B <-->|next step| C[Gemini]
    B -->|runs each tool| D[Plain-code tools and safety checks]
    D --> E[Matching and smallest-fix search]
    D <-->|questions and replies| F[Simulated scribes]
    D -->|steps and plan| A
    A -->|approve| G[Timetable changes in the browser]
```

There is no database. The timetable stays in the browser and is sent to the server for each run.

## Results

**87% fewer sittings with no scribe on 50 synthetic timetables.** This benchmark uses plain code only, with no AI.

| 2,513 sittings | No scribe | Waiting for a reply |
|---|---|---|
| Draft | 75 | 853 |
| Up to 1 exam moved | 21 | 652 |
| Up to 2 exams moved | **10** | 464 |

- After the changes, 10 sittings still had no scribe and 464 were still waiting for a reply. A waiting sitting does not have a confirmed scribe.
- 33 of the 50 timetables had no shortage to fix. Of the other 17, 14 were fixed and 3 were only reduced.
- Seeds 1 to 50 were fixed in advance, and none was dropped. [See every result](https://scribefirst.vercel.app/results).

**Reliability:** in 8 spaced live runs, 7 were finished by Gemini and 1 by the rules. This is a small test of one scenario, and the agent was improved after it. [Details of each run](docs/readme-notes.md).

**The demo is different from the benchmark.** The demo data was adjusted and its seed chosen to show a shortage.

## Accessibility

- Everything works with a keyboard, with a skip link and visible focus.
- Every status has a word and an icon, never colour alone.
- The calendar can also be shown as a list with the same exams.
- Text is at least 16px and controls are at least 44px high.
- It works at phone width and at 200% zoom.
- Automated axe checks find no serious or critical problems on the tested screens.

It has not yet been tested by people who use a screen reader.

## Run it and test it

You need Node.js. It was tested with version 24.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. To use the AI, put your own Gemini API key in `.env.local` as `GEMINI_API_KEY`. Without a key, the rule-based planner runs instead.

| Command | What it does |
|---|---|
| `npm run typecheck` | Checks the types |
| `npm run lint` | Checks the code style |
| `npm test` | Runs 311 unit tests |
| `npm run test:e2e` | Runs 30 browser tests, using Microsoft Edge |
| `npm run bench` | Runs the benchmark again |

The tests use a scripted stand-in for Gemini, so they need no key.

## Limitations

- Messages and replies are simulated. No real person is contacted.
- All people, schools and colleges in the app are fictional.
- The rules are simplified: one city, two fixed sessions a day, and simple limits on who can be a scribe. Check your exam body's current rules.
- It searches changes of up to 2 exams, so a larger shortage may remain.
- The free Gemini quota is small. When it runs out, the rule-based planner takes over.
- No real college has tried it yet.

## What already exists, and what is different here

[Sahpathi](https://github.com/ivaibhavanand18/Sahpathi-for-Visually-impaired) and [Scribe4.me](https://apps.apple.com/bb/app/scribe4-me/id6742074403) connect students with volunteer scribes. [ScribeSync](https://github.com/Mayank-iitj/ScribeSync) matches students with volunteer scribes and keeps standby scribes in case one cancels. Exam schedulers arrange dates, rooms and staff.

We found none that plans the timetable around scribes. ScribeFirst works earlier, while the dates can still change.

## Author

Sambhav Barua (GitHub: [s4m-ateur](https://github.com/s4m-ateur))
