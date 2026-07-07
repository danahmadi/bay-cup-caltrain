# Bay Cup Caltrain

A small office TV display for Bay Area World Cup 2026 match days. It shows the local match schedule and estimates when southbound Caltrain crowding from San Francisco to Mountain View is likely to build before kickoff.

## What it does

- Tracks the six Bay Area World Cup 2026 matches at Levi's Stadium.
- Uses a local Caltrain schedule table for San Francisco to Mountain View service.
- Highlights the pre-match Caltrain crush window and the last train that can make kickoff.
- Runs as a static page plus a Vercel serverless function.

## Project structure

```text
.
├── api/
│   └── worldcup.js
├── caltrain.js
├── index.html
└── package.json
```

## Local development

Install the Vercel CLI, then run:

```sh
npm run dev
```

The app does not require environment variables.

## Deployment

```sh
npm run deploy
```

## License

MIT
