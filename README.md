# Tempo Trainer

A web app that helps guitarists build playing speed by automating the slow-then-faster practice loop. You record a reference melody once, then practice over a built-in backtrack; tempo speeds up on clean passes and slows down on misses. Session ends after a configurable number of clean runs at your goal tempo.

## Status
Proof-of-concept. Single-user, browser-only, no backend.

## Development

```bash
npm install
npm run dev    # http://localhost:5173
npm test       # unit + integration
npm run build  # production build into dist/
```

## Spec
`docs/superpowers/specs/2026-05-12-tempo-trainer-design.md`

## Manual testing
`MANUAL_TESTING.md`
