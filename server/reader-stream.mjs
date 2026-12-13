// A reader starts with a complete snapshot, including on reconnect. While it
// stays connected, only resend the document when the paper or translation changes.
export function createReaderStream({ view, libraryView, persist }) {
  const clients = new Map();
  let revision = 0;
  let frame, checkpoint;
  const send = (response, event, data) =>
    response.write((event ? 'event: ' + event + '\n' : '') + 'data: ' + JSON.stringify(data) + '\n\n');

  function update(response, client, snapshot) {
    if (client.mode === 'library') return send(response, '', libraryView());
    const { paper, translation, ...rest } = snapshot;
    if (client.mode === 'reader' && client.paper === paper && client.revision === revision) {
      send(response, 'update', rest);
    } else {
      send(response, '', snapshot);
      client.paper = paper;
      client.revision = revision;
    }
  }

  function clearPending() {
    clearTimeout(frame);
    clearTimeout(checkpoint);
    frame = checkpoint = undefined;
  }
  function broadcast() {
    clearPending();
    persist();
    let snapshot;
    for (const [response, client] of clients) {
      if (client.mode !== 'library') snapshot ??= view();
      update(response, client, snapshot);
    }
  }
  return {
    subscribe(response, mode) {
      const client = { mode };
      clients.set(response, client);
      response.once('close', () => clients.delete(response));
      update(response, client, mode === 'library' ? null : view());
    },
    broadcast,
    translationChanged() { revision++; broadcast(); },
    // Token streams change only the messages. Never resend the paper per token.
    // Send a self-contained message list so a client can join mid-answer.
    stream(state) {
      frame ??= setTimeout(() => {
        frame = undefined;
        let snapshot;
        for (const [response, client] of clients) {
          if (client.mode === 'library') continue;
          if (client.mode === 'reader') {
            send(response, 'messages', { paperId: state.paper.id,
              conversationId: state.activeConversationId, messages: state.messages });
          } else {
            send(response, '', snapshot ??= view());
          }
        }
      }, 32);
      checkpoint ??= setTimeout(() => { checkpoint = undefined; persist(); }, 750);
    },
    heartbeat() { for (const response of clients.keys()) response.write(': heartbeat\n\n'); },
    close() {
      clearPending();
      for (const response of clients.keys()) response.end();
      clients.clear();
    },
  };
}
