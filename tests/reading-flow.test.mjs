import { pageSelection } from "../server/page-selection.mjs";
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { createReaderStream } from '../server/reader-stream.mjs';
import { createSearch } from '../server/discovery.mjs';
import { newConversation, recordAgentTurn } from '../server/conversations.mjs';

test('reading stream keeps documents out of library and replies, refreshes on translation and restart', async () => {
  let writes = 0;
  const state = { paper: { id: 'one', blocks: [{ text: 'paper text' }] }, translation: { version: 1 }, messages: [] };
  const updates = createReaderStream({
    view: () => state, libraryView: () => ({ library: ['one'] }), persist: () => writes++,
  });
  const subscribe = mode => {
    const client = new EventEmitter();
    client.frames = [];
    client.write = data => client.frames.push(data);
    client.end = () => client.emit("close");
    updates.subscribe(client, mode);
    return client;
  };
  const reader = subscribe('reader'), home = subscribe('library');
  assert.match(reader.frames[0], /paper text/);
  assert.doesNotMatch(home.frames[0], /paper text/);
  for (let i = 0; i < 120; i++) {
    state.messages = [{ text: 'X'.repeat(i + 1) }];
    updates.stream(state);
  }
  await delay(65);
  assert.equal(writes, 0);
  assert.equal(reader.frames.length, 2);
  assert.equal(home.frames.length, 1);
  assert.match(reader.frames.at(-1), /event: messages/);
  assert.ok(reader.frames.at(-1).includes('X'.repeat(120)));
  assert.doesNotMatch(reader.frames.at(-1), /paper text/);
  updates.stream(state);
  updates.broadcast();
  assert.equal(writes, 1);
  assert.match(reader.frames.at(-1), /event: update/);
  assert.doesNotMatch(reader.frames.at(-1), /paper text/);
  updates.translationChanged();
  assert.match(reader.frames.at(-1), /paper text/);
  state.paper = { id: 'two', blocks: [] };
  updates.broadcast();
  assert.match(reader.frames.at(-1), /"paper":{"id":"two"/);
  assert.match(subscribe('reader').frames[0], /"paper":{"id":"two"/);
  const previous = reader.frames.length;
  reader.end();
  updates.broadcast();
  assert.equal(previous, reader.frames.length);
  updates.close();
});

test('annotation replies require an explicit, successful request and keep only its final answer once', () => {
  const c = newConversation('claude');
  const note = { annotationId: 'note' };
  const state = { activeConversationId: c.id, conversations: [c], annotations: [note], messages: [
    { role: 'assistant', text: 'final', complete: true, requestId: 'r', phase: 'final_answer' },
    { role: 'assistant', text: 'working', complete: true, requestId: 'r', phase: 'commentary' },
    { role: 'assistant', text: 'unrelated', complete: true, requestId: 's' },
  ] };
  const request = { requestId: 'r', status: 'completed', replyTo: 'note', provider: 'claude' };
  recordAgentTurn(state, { ...request, replyTo: undefined });
  recordAgentTurn(state, { ...request, status: 'cancelled' });
  recordAgentTurn(state, { ...request, status: 'failed' });
  assert.equal(note.replies, undefined);
  recordAgentTurn(state, request);
  recordAgentTurn(state, request);
  assert.deepEqual(note.replies.map(r => [r.body,r.provider]), [['final','claude']]);
});

test('paper search sends only the supplied terms to arXiv and caches repeats', async () => {
  let n = 0;
  const search = createSearch(async url => {
    n++;
    assert.equal(url.origin, 'https://export.arxiv.org');
    assert.equal(url.searchParams.get('search_query'), 'all:diffusion AND all:model');
    return new Response('<feed></feed>');
  });
  await assert.rejects(search(' '));
  await search('diffusion model');
  await search(' diffusion  model ');
  assert.equal(n, 1);
  await assert.rejects(search('different'), /3 秒/);
});

test('page choices preserve noncontiguous pages and reject invalid or excessive ranges', () => {
  assert.equal(pageSelection(), 'all');
  assert.equal(pageSelection('1-400,201-500'), '1-400,201-500');
  assert.equal(pageSelection('1-3,7'), '1-3,7');
  for (const input of ['', '0', '5-2', '1,', '-2', '1-501', '1-250,251-501', '1.2', null, 1]) assert.throws(() => pageSelection(input));
});
