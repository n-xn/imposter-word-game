# Imposter Word

Bogos-Binted–style “imposter word” party game (NOT Among Us). One imposter, one target word, clues and votes.

## Tech stack

- **Monorepo**: `shared` (types), `server` (Fastify + Socket.IO), `client` (Vite + React + TypeScript)
- **No database** – in-memory room state only
- **Server-authoritative** – 30s clue phase, 30s vote phase, timers and phase advances on server

## Local development

```bash
npm install
npm run dev
```

- Builds `shared` then runs server and client concurrently.
- **Server**: http://localhost:3000  
- **Client**: http://localhost:5173 (proxies `/socket.io` to server)

If you change code in `shared`, run `npm run build -w shared` and restart dev (or restart `npm run dev`).

## Render deployment

### Client (Static Site)

- **Build command**: `npm install && npm run build -w shared && npm run build -w client`
- **Publish directory**: `client/dist`
- **Environment**: optional – `VITE_SOCKET_URL` = full URL of your backend (e.g. `https://your-app.onrender.com`) so the client connects to the right WebSocket server. If unset, the client uses the same origin (works when served from the same domain as the API).

### Server (Web Service)

- **Build command**: `npm install && npm run build -w shared && npm run build -w server`
- **Start command**: `npm run start -w server` (runs `node server/dist/index.js`)
- **Environment variables**:
  - `PORT` – set by Render (e.g. 10000). Optional locally; default 3000.
  - `HOST` – optional; default `0.0.0.0` for Render.
  - `CORS_ORIGIN` – allowed origin for CORS and Socket.IO (e.g. `https://your-client.onrender.com`). Use `*` for open (not recommended in production) or leave unset to allow any (Fastify CORS `origin: true`).

### CORS + Socket.IO production

- **CORS**: Set `CORS_ORIGIN` on the server to your client’s URL (e.g. `https://your-frontend.onrender.com`) so browser requests and Socket.IO handshake are allowed.
- **Socket.IO**: Same-origin: if client is served from the same Render URL as the server, no extra config. Cross-origin: set `VITE_SOCKET_URL` on the client build to your server URL (e.g. `https://your-backend.onrender.com`). The client then connects to that URL for Socket.IO.

## Repo structure

```
├── package.json          # workspace root, dev runs shared build + server + client
├── README.md
├── shared/
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts
│       └── types.ts      # shared socket payloads and room types
├── server/
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts      # Fastify + CORS + fastify-socket.io
│       ├── rooms.ts      # in-memory rooms, create/join/start/clue/vote/reveal/playAgain
│       ├── socketHandlers.ts
│       └── wordBank.ts   # categories + words, getRandomCategory, pickNWords, pickTargetWord
└── client/
    ├── package.json
    ├── vite.config.ts
    ├── index.html
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── index.css
        ├── context/SocketContext.tsx
        └── pages/
            ├── Home.tsx
            ├── Lobby.tsx
            ├── CluePhase.tsx
            ├── VotePhase.tsx
            └── Reveal.tsx
```

## Game flow

1. **Home** – Create room (host) or join with room code + name.
2. **Lobby** – Players list, ready, host starts (2–8 players). Optional category override.
3. **Clue** – Category + 16 words. Non-imposters see one highlighted target word; imposter sees no highlight. Everyone submits one short clue (30s).
4. **Vote** – Everyone votes for who the imposter is (30s).
5. **Reveal** – Imposter, target word, vote counts, correct/incorrect. Host can “Play again” → back to lobby.
