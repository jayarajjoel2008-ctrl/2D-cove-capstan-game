# Cove Capstan — Tidepool Ratchet Platformer

Operate tidepool-eddy capstan rigs across sheltered cove ledges to ratchet anchor chains and haul heavy barges against shifting currents without redlining the central pressure gauge.

## Project Structure

```text
cove-capstan/
├── frontend/
│   ├── index.html
│   ├── css/
│   │   └── styles.css
│   └── js/
│       ├── main.js
│       ├── game/
│       │   ├── audio.js
│       │   ├── audioParams.js
│       │   ├── editor.js
│       │   ├── levels.js
│       │   ├── particles.js
│       │   ├── pressureGauge.js
│       │   ├── renderer.js
│       │   └── simulation.js
│       └── ui/
│           ├── gameHud.js
│           ├── levelEditorHud.js
│           ├── statusModal.js
│           └── titleOverlay.js
└── README.md
```

> **Note:** Cove Capstan is a 100% client-side HTML, CSS, and Vanilla JavaScript application (Canvas 2D, Web Audio API, and `localStorage` persistence). There are no backend server files.

## Run Locally

Open `frontend/index.html` directly in your browser, or serve the `frontend/` directory with any static HTTP server.
