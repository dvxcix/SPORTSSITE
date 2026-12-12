import assert from 'node:assert/strict'
import test from 'node:test'
import { messageSequence } from '../src/components/chat/messageSequence.ts'

const bubble = (minute: number, sender = 'a') => ({
  sender_id: sender,
  created_at: new Date(Date.UTC(2026, 11, 12, 12, minute)).toISOString(),
})

test('adjacent short messages group only across the same author and window', () => {
  const messages = [bubble(0), bubble(1), bubble(3), bubble(4, 'b'), bubble(5), bubble(12)]
  assert.deepEqual(messages.map((_, i) => messageSequence(messages, i)), ['first','middle','last','single','single','single'])
})

test('replies, forwarded messages, deletions and invalid times start new groups', () => {
  for (const boundary of [{ reply_to_id: 'p' }, { forwarded_from_id: 'f' }, { is_deleted: true }, { created_at: 'unknown' }]) {
    const messages = [bubble(0), { ...bubble(1), ...boundary }]
    assert.equal(messageSequence(messages, 0), 'single')
    assert.equal(messageSequence(messages, 1), 'single')
  }
})
