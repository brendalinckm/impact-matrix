import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import express from 'express';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.NODE_ENV === 'production' ? '/data' : __dirname;
const DATA_FILE = join(DATA_DIR, 'data.json');

const app = express();
app.use(express.json());

// Serve built frontend in production
app.use(express.static(join(__dirname, 'dist')));
app.get('/{*path}', (_req, res) => res.sendFile(join(__dirname, 'dist', 'index.html')));

const server = createServer(app);
const wss = new WebSocketServer({ server });

// Load or initialize state from disk
function loadState() {
  if (existsSync(DATA_FILE)) {
    try {
      return JSON.parse(readFileSync(DATA_FILE, 'utf8'));
    } catch {
      // fall through to default
    }
  }
  return null; // null means use client's INITIAL_POINTS on first connect
}

function saveState(state) {
  writeFileSync(DATA_FILE, JSON.stringify(state), 'utf8');
}

let state = loadState();

const clients = new Set();

wss.on('connection', (ws) => {
  clients.add(ws);

  // Send current state to new client
  ws.send(JSON.stringify({ type: 'init', state }));

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    if (msg.type === 'update') {
      state = msg.state;
      saveState(state);
      // Broadcast to all other clients
      for (const client of clients) {
        if (client !== ws && client.readyState === 1) {
          client.send(JSON.stringify({ type: 'update', state }));
        }
      }
    }

    // First client initializing the server with INITIAL_POINTS
    if (msg.type === 'init_state') {
      state = msg.state;
      saveState(state);
    }
  });

  ws.on('close', () => clients.delete(ws));
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
