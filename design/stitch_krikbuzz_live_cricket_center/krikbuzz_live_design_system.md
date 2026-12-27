---
name: "Krikbuzz Live"
description: "Dark, stadium-at-night, scoreboard-first mobile cricket match centre built for one-handed use and patchy networks."
---

## Overview

Krikbuzz Live is a real-time mobile cricket match centre for Indian fans watching on the move—often one-handed and on patchy mobile data. The interface feels like a floodlit stadium at night: deep midnight-navy surfaces hold crisp, high-contrast tabular scores and unmistakable ball-by-ball status chips.

- **Target audience:** Cricket fans on phones following live ball-by-ball action, quick predictions, and match commentary.
- **Design style:** High-Contrast / Bold Sports Telemetry. Clean tonal layering without decorative blur or glow, paired with unmistakable color-plus-text ball indicators so every delivery is legible at a glance.

## Colors

The palette is anchored in a deep midnight stadium navy (`#0D1528`) with elevated card surfaces (`#16213A`) and crisp off-white typography (`#F5F7FF`). Functional accents—electric blue (`#3B6CFF`), live/wicket red (`#FF4D3D`), boundary yellow (`#FFC800`), and success green (`#22B455`)—carry strict semantic meaning and are always paired with explicit text labels (`W`, `4`, `6`, `Wd`, `Nb`, `LIVE`).

- **Surface & Cards:** `#0D1528` canvas ground with `#16213A` cards and `#283044` active rows/dividers.
- **Primary (`#3B6CFF`):** Active navigation, primary CTAs, and prediction entry points.
- **Live / Wicket (`#FF4D3D`):** Live match badge and wicket (`W`) ball chips.
- **Boundary (`#FFC800`):** Boundary (`4`, `6`) ball chips and milestone highlights.
- **Success (`#22B455`):** Connected network state and positive momentum indicators.

```yaml
colors:
  surface: "#0D1528"
  on-surface: "#F5F7FF"
  surface-container: "#16213A"
  on-surface-container: "#F5F7FF"
  surface-container-high: "#283044"
  on-surface-container-high: "#F5F7FF"
  on-surface-muted: "#A9B4CF"
  outline: "#283044"
  outline-variant: "#3F465C"
  primary: "#3B6CFF"
  on-primary: "#000000"
  primary-container: "#00277F"
  on-primary-container: "#DCE1FF"
  live-red: "#FF4D3D"
  on-live-red: "#000000"
  live-red-container: "#690002"
  on-live-red-container: "#FFDAD5"
  boundary-yellow: "#FFC800"
  on-boundary-yellow: "#0D1528"
  boundary-yellow-container: "#3E2E00"
  on-boundary-yellow-container: "#FFDF92"
  success-green: "#22B455"
  on-success-green: "#002109"
  success-green-container: "#003914"
  on-success-green-container: "#C5FFC8"
```

Every foreground role clears WCAG AA (4.5:1 for body text, 3:1 for large scores and UI shapes). Never rely on color alone: every ball chip renders its explicit delivery code (`W`, `4`, `6`, `Wd`, `Nb`, `0`, `1`, `2`), and connection status pairs its green dot with the `"Connected"` label.

## Typography

A two-family pairing built for instant score scanning and comfortable commentary reading: **Archivo** (bold, condensed geometric sports presence) drives team codes, live scores, and headings; **Inter** handles commentary, player rows, and navigation labels. All score, over, and table numerals use `tabular-nums` (`tnum`) so live updates never jitter horizontally.

```yaml
typography:
  display-score:
    fontFamily: "Archivo"
    fontSize: 40px
    fontWeight: 800
    lineHeight: 44px
    letterSpacing: -0.5px
    fontFeature: "tnum"
  display-score-mobile:
    fontFamily: "Archivo"
    fontSize: 32px
    fontWeight: 800
    lineHeight: 36px
    letterSpacing: -0.5px
    fontFeature: "tnum"
  headline-lg:
    fontFamily: "Archivo"
    fontSize: 22px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: "Archivo"
    fontSize: 18px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: -0.1px
  title-sm:
    fontFamily: "Archivo"
    fontSize: 14px
    fontWeight: 700
    lineHeight: 20px
    letterSpacing: 0.2px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.3px
```

## Layout & Spacing

Mobile-first **Fluid Grid** (`390px` reference viewport) with strict `16px` horizontal page padding and a `4px` base spacing step. Touch targets (buttons, notification bell, bottom navigation tabs, banner links) maintain a minimum `44px` hit area for reliable one-handed thumb use.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  page: 16px
  lg: 20px
  xl: 24px
  touch: 44px
```

## Elevation & Depth

Hierarchy is established through **tonal surface stepping** (`#0D1528` ground → `#16213A` card → `#283044` active row/pill) and crisp `1px` `outline` borders (`#283044`) rather than drop shadows or backdrop blur. Sticky headers and the fixed bottom navigation bar sit cleanly above scrolling commentary with solid backgrounds and `1px` hairline dividers, keeping rendering fast on low-end phones.

## Shapes

Cards use a consistent `12px` corner radius (`rounded-md`). Compact status badges and ball chips use `8px` (`rounded-sm`) or `9999px` (`rounded-full`) for circular delivery chips, keeping nested elements stepped down from their parent card radius.

```yaml
rounded:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp and minimal to preserve battery and feel instant on patchy networks. Interactive taps respond in `100ms`; live ball-by-ball updates fade in cleanly without layout shifts. Nothing loops decoratively.

```yaml
motion:
  tap-feedback:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  feed-enter:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Energetic, concise, and match-literate—like a sharp stadium announcer. No filler or hype buzzwords.
- **Capitalisation:** Sentence case for commentary and prompts; uppercase for team codes (`MUM`, `DEL`), `LIVE`, and delivery chips (`W`, `Wd`, `Nb`).
- **Terminology:** Use standard cricket shorthand (`CRR`, `RRR`, `SR`, `Ov`, `4s`, `6s`, `W`).
- **Numbers & formats:** Scores as `142/4`, overs as `14.3`, strike rates to 1 decimal (`158.8`), run rates to 2 decimals (`9.79`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
