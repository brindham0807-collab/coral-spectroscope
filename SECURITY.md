# Security Policy

## What this project is

Coral Spectroscope is a static browser game. It has **no backend, no
accounts, no network requests and no runtime dependencies**. Everything runs
in the page, and the only thing it stores is progress and audio settings in
the browser's own `localStorage`, under:

- `coral-spectroscope/progress/v1`
- `coral-spectroscope/settings/v1`

Nothing is transmitted anywhere. Clearing site data removes all of it.

## Supported versions

The deployed site always tracks `main`. Only the latest release receives
fixes.

| Version | Supported |
| ------- | --------- |
| 1.2.x   | Yes       |
| < 1.2   | No        |

## Reporting a vulnerability

Please **do not open a public issue** for a security problem.

Use GitHub's private reporting — _Security_ → _Report a vulnerability_ on
this repository — or contact the maintainer through their GitHub profile.

Include what you found, how to reproduce it, and what an attacker could do
with it. You should get an acknowledgement within a week.

## Scope

Given the architecture, the realistic concerns are:

- A cross-site scripting hole in the UI layer. The game builds its DOM with
  `document.createElement` and `textContent` rather than `innerHTML`, so
  report anything that breaks that pattern.
- A supply-chain problem in a build-time dependency. The shipped bundle has
  none, but `vite`, `vitest`, `eslint` and `prettier` are present at build
  time.

Out of scope: anything that requires the attacker to already control the
visitor's machine or browser, and the contents of `localStorage`, which is
the visitor's own data and is not sensitive.
