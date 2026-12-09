---
$schema: folio-methodology/v1
name: chunk-capacity
title: Chunk capacity — what the working-memory and graphical-perception research supports for grouping, layout and charts
origin: >
  Miller, "The Magical Number Seven, Plus or Minus Two", Psychological Review
  63(2), 1956; Cowan, "The Magical Mystery Four", Current Directions in
  Psychological Science 19(1), 2010; Cleveland and McGill, "Graphical
  Perception", JASA 79(387), 1984; Franconeri et al., "The Science of Visual
  Data Communication", PSPI 22(3), 2021. The other sources below test single
  rules. All are RECORDED, not held: the library keeps their bibliographic
  record and verified notes, not their text.
evidence:
  - library/miller-1956-magical-number-seven
  - library/miller-1994-magical-number-seven-reprint
  - library/wikipedia-magical-number-seven
  - library/cowan-2010-magical-mystery-four
  - library/gobet-2001-chunking-mechanisms
  - library/rosenholtz-2005-feature-congestion
  - library/light-2019-aac-display-design
  - library/trapp-wienrich-2018-icon-similarity-search
  - library/shen-2020-icon-familiarity
  - library/russ-2014-alert-design-human-factors
  - library/carayon-2020-cds-usability
  - library/todi-2021-adaptive-ui-model-based-rl
  - library/kargaran-2023-menucraft
  - library/larkin-simon-1987-diagram-ten-thousand-words
  - library/franconeri-2021-visual-data-communication
  - library/heer-bostock-2010-crowdsourcing-graphical-perception
  - library/cleveland-mcgill-1984-graphical-perception
  - library/tufte-sparklines-notebook
  - library/tufte-lists-notebook
  - library/healey-perception-in-visualization
  - library/rougier-2014-ten-simple-rules-figures
  - library/rahman-2026-designing-annotations
  - library/wilke-fundamentals-data-visualization
  - library/healy-socviz
  - library/uw-visualization-curriculum
applies-when: >
  Anything a person must hold in mind at once is being designed or reviewed:
  a classification scheme, a menu or navigation, a table of contents or
  chapter outline, a decision card's options, a QA report, a chart. It is the
  source behind the `chunk-capacity` skill and the `check:chunk-capacity`
  check.

  Not for the content of a classification (which categories are right): that
  is the domain's call. This node only bounds how many a reader is asked to
  compare at once, and says how strong that bound is.
---

# Chunk capacity

**What this adds.** Several skills already carry a size rule: four options or
fewer on a card (`interaction-modality`), small process models
(`process-model-quality`), one accent colour and direct labels in a chart
(core `visual-development`). This node says what the research behind such
rules actually measured, so a rule is not tightened or loosened on lore, and
"Miller's law" is not quoted for something Miller never said.

## The finding, stated carefully

1. **The limit is on chunks, not items.** Miller (1956) separated two limits
   that happen to sit near seven: about 2.5 bits (≈ 6 alternatives) for
   absolute judgment on one dimension, and a span of "about seven items" for
   immediate memory. He calls equating them "a fundamental mistake". The span
   is constant in *chunks*, and recoding into larger chunks raises what fits.
2. **The working number is 3 to 5.** When rehearsal and grouping are blocked,
   capacity is "3 to 5 meaningful items in young adults" (Cowan 2010), about 3
   in strict conditions. Seven survives as "a useful heuristic" (secondary
   sources), not as the capacity.
3. **So the design lever is grouping.** Making items into a few meaningful
   groups is what Miller's recoding means in a layout. Counting items and
   cutting to seven is not.

## Rule by rule

| Rule (`chunk-capacity` skill) | Source | What was measured | Strength |
|---|---|---|---|
| Group siblings so a reader compares 3–5 groups at once, not 7 | `cowan-2010-magical-mystery-four`; `miller-1956-magical-number-seven` | Capacity estimates with rehearsal blocked; chunk constancy of span | Strong for capacity; the design rule is an inference from it |
| Grouping beats truncation; a long list is fine if grouped | `miller-1956-magical-number-seven` (recoding); `todi-2021-adaptive-ui-model-based-rl` | Recoding argument; menus of 5–15 items where frequency reordering hurt recall and semantic groups helped | Moderate |
| Persistent menus are grouped, not capped | `todi-2021-adaptive-ui-model-based-rl`; `russ-2014-alert-design-human-factors` | Stable positions aid recall; tabular, chunked alerts cut time 246 → 195 s and errors 4 → 2 | Moderate (small samples) |
| Fewer, consistent controls; do not add steps to look tidy | `carayon-2020-cds-usability` | A chunked redesign *raised* clicks 16 → 18 while cutting time and improving decisions | Weak, single site |
| Keep what must be compared in view, adjacent; no scrolling to compare | `russ-2014-alert-design-human-factors`; `tufte-lists-notebook`; `larkin-simon-1987-diagram-ten-thousand-words` | Alerts below the fold missed by 30%; location indexing avoids search | Moderate |
| Clutter is a measurable cost, but zero clutter is not the goal | `rosenholtz-2005-feature-congestion` | Colour/luminance feature congestion against human clutter rankings | Moderate |
| Icons: familiar icons, consistent colour coding | `shen-2020-icon-familiarity`; `trapp-wienrich-2018-icon-similarity-search`; `light-2019-aac-display-design` | Unfamiliar icons load working memory (N = 20); colour similarity slows search | Moderate |
| Charts: position on a common scale before length, angle, area, colour | `cleveland-mcgill-1984-graphical-perception`; `heer-bostock-2010-crowdsourcing-graphical-perception` | Elementary perceptual tasks, replicated with 186 crowd workers | Strong |
| Charts: plot the delta you want compared | `franconeri-2021-visual-data-communication` | Review: viewers make about two or three comparisons per second | Moderate |
| Charts: label directly; a legend only when attachment fails | `wilke-fundamentals-data-visualization`; `rahman-2026-designing-annotations`; `franconeri-2021-visual-data-communication`; `rougier-2014-ten-simple-rules-figures` | Textbook and review guidance; 17 practitioner/educator interviews | Moderate (convergent, qualitative) |
| Charts: small multiples share one scale, panels in meaningful order | `wilke-fundamentals-data-visualization`; `cleveland-mcgill-1984-graphical-perception` | Guidance; juxtaposed panels with the same scales | Moderate |
| Charts: one dimension pops out; conjunctions do not | `healey-perception-in-visualization` | Preattentive search literature | Strong for the mechanism |

## What the evidence does NOT support

- **A seven-item cap on menus, tabs or navigation.** Miller says nothing about
  menus; Tufte notes that "Miller's paper neither states nor implies rules for
  the amount of information". The one tool that writes a number into a menu
  rule (`kargaran-2023-menucraft`, "no more than 6 commands" per tab) has no
  user study.
- **A four-or-five-hue maximum.** Not found in Franconeri, Wilke or Healey.
  Limiting categorical colours is our extrapolation from capacity, and is
  marked as such where used.
- **"Pair every icon with a text label"** as a finding of Shen 2020; the
  authors recommend training. It may still be good practice on other grounds.
- **"Split a seven-item rule into chunks"** as a finding of Carayon: the split
  there was between two rules (7 and 8 criteria), and clicks went up.
- **"Shared colour plus distinct shapes"** from Trapp & Wienrich: shape was
  never varied.
- **Chunking mechanisms (templates, expertise) from Gobet 2001**: no open copy
  was reachable, so nothing from it is relied on.

## Thresholds the check uses

The `check:chunk-capacity` check warns at **more than 7 ungrouped siblings**
and suggests regrouping toward **3–5**. Seven is the warning line because it is
where even the old heuristic gives out; 3–5 is the target because that is the
measured capacity. Both are review triggers, not proofs that a list is wrong:
a reference list a reader scans, rather than compares, can be long and is
exempted with a marker (see the skill).
