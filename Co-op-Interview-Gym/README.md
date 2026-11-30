# Co-op Interview Gym

Interview practice I built for my first Waterloo co-op search (Mechatronics, Spring 2027). It's aimed at the roles I'm applying for: hardware and electrical, embedded firmware, robotics and autonomy, mechanical and vehicle design, and EV batteries.

**Try it: [alfietaba.github.io/Co-op-Interview-Gym](https://alfietaba.github.io/Co-op-Interview-Gym/)**. It runs in any browser and saves your progress on your own device.

## What's in it

- **127 questions across seven topics**: circuits and power, embedded and firmware, coding in C, mechanical design, controls and robotics, batteries and EV, and behavioural. 98 of them are marked *Reported in interviews*, because a candidate or interviewer wrote about being asked them or something very close (sources are listed in the app).
- **Five question types.** Multiple choice; calculations; explain-it-out-loud questions with a rubric to tick; write-the-code problems with a compiled model solution; and behavioural questions linked to my own stories.
- **31 calculation generators** (dividers, LED resistors, RC time constants, ADC counts, aliasing, UART timing, buck duty cycle, shunts, gear ratios, beam bending, stress, battery packs, C-rates, differential drive, frame transforms, bit operations, two's complement and more) that write new numbers every time.
- **Pick the co-op you're aiming for** and practice is weighted to that role's topics.
- **A 30-minute mock interview** in the shape candidates describe: tell me about yourself, a project deep dive, technical questions, a coding or design problem, behavioural, and your questions for them. No feedback until the end, then a scored review.
- **Progress charts**: questions mastered over time, a practice calendar, mock interview scores, and mastery and accuracy by topic.
- **My stories**: a STAR builder for each project on my résumé, with a two-minute timer to practise telling them.

## How it teaches

- You answer first. Explanations appear after you commit.
- Mastered means 4 right in a row; one miss resets it. Misses come back a few questions later, then at 8 hours, 1 day, 2 days and 4 days.
- Calculations with a formula hint still count as right, but don't move you toward mastery.
- In multiple choice, the right answer isn't the longest option any more often than chance (a script checks this: 23% across 26 questions, where chance is about 25%).

## AI feedback, on your own account

After you answer an explain-it, coding or behavioural question, AI can mark you against the rubric, tell you the first thing to fix and ask the follow-up an interviewer would. It never runs on my account:

- **Opened inside Claude**, it uses the viewer's own Claude account.
- **On GitHub Pages**, you paste your own Anthropic API key. It goes from your browser straight to `api.anthropic.com` (using Anthropic's browser-access header); this site is static and never sees it. You choose whether the browser remembers it. Use a key with a spending limit.

## Checking the answers

AI helped write this, and AI-written answers can be wrong, so nothing ships unchecked:

- `node tools/check.js`: every question is well-formed, sources and stories resolve, the multiple-choice length bias stays near chance, and each generator is sampled 3,000 times for broken or ungradable output.
- `python3 tools/check_gens.py`: 12,400 generated answers recomputed by an independent Python solver.
- `sh tools/check_code.sh`: every C model solution compiled with `-Wall -Wextra -Werror` and run against its tests (edge cases included).
- `python3 tools/e2e.py`: drives the real page in Chrome at desktop and phone sizes through every view and question type.

## Building

The page is one self-contained file. Edit the sources in `src/`, then:

```
python3 build.py
```

| File | What it is |
|---|---|
| `src/bank.js` | Topics, roles, sources, résumé stories and the written questions |
| `src/gens.js` | Calculation generators |
| `src/code/*.c` | C model solutions with their tests (the app shows the solution part) |
| `src/app.js`, `src/style.css`, `src/template.html` | The app |
| `index.html` | Built output that GitHub Pages serves |

## How I used AI

I used Claude (Anthropic) to research what gets asked in co-op interviews for these roles, to draft questions and to write most of the code, under my direction. The checks above are how I keep it honest.
