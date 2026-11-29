// Server-Sent Events: a one-way live stream from server to browser over normal HTTP.
// Each request has its own channel. Late subscribers get the history replayed so a
// phone that reconnects (or opens the app later) sees the current state.

const channels = new Map(); // requestId -> { clients: Set<res>, history: [] }

function channel(id) {
  if (!channels.has(id)) channels.set(id, { clients: new Set(), history: [] });
  return channels.get(id);
}

export function subscribe(requestId, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write(': connected\n\n');
  const ch = channel(requestId);
  for (const msg of ch.history) res.write(msg);
  ch.clients.add(res);
  const ping = setInterval(() => res.write(': ping\n\n'), 15_000);
  res.on('close', () => {
    clearInterval(ping);
    ch.clients.delete(res);
  });
}

export function emit(requestId, event, data) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  const ch = channel(requestId);
  ch.history.push(msg);
  if (ch.history.length > 500) ch.history.shift();
  for (const res of ch.clients) res.write(msg);
}
