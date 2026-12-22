import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { MemorySaver } from '@langchain/langgraph'
import { chunkProjects } from '../src/chunk.js'
import { openStore } from '../src/store.js'
import { buildGraph, checkAnswer, REFUSAL } from '../src/graph.js'

const chunk = (id, text) => ({ id, project: 'P', text, score: 1 })
// Stands in for the model: replies by schema name, in order, and records what it was asked.
function fakeLlm(replies) {
  const calls = []
  return { calls, withStructuredOutput: (_, { name }) => ({ invoke: async m => { calls.push([name, m[1].content]); return replies[name].shift() } }) }
}
function graphWith(replies, search = async () => [chunk('a', 'A has 75 tests'), chunk('b', 'B is live')]) {
  const llm = fakeLlm(replies)
  const graph = buildGraph({ llm, search, embedQuery: async q => [q.length], checkpointer: new MemorySaver() })
  return { llm, ask: q => graph.invoke({ messages: [{ role: 'user', content: q }] }, { configurable: { thread_id: 't' } }) }
}

test('real records: ids are unique and no placeholder or missing value is left', async () => {
  const data = JSON.parse(await readFile(new URL('../data/projects.json', import.meta.url), 'utf8'))
  const chunks = chunkProjects(data)
  assert.equal(chunks.length, data.projects.length * 5 + 1)
  assert.equal(new Set(chunks.map(c => c.id)).size, chunks.length)
  for (const c of chunks) assert.doesNotMatch(c.text, /undefined|\{\w+\}/)
})

test('pgvector returns the closest passages first, and a second ingest replaces the first', async () => {
  const store = await openStore()
  await store.replaceAll([chunk('old', 'x')], [[1, 1]])
  await store.replaceAll([chunk('x', 'x'), chunk('y', 'y')], [[1, 0], [0, 1]])
  assert.deepEqual((await store.search([0.1, 0.9])).map(r => r.id), ['y', 'x'])
  await store.close()
})

test('answer check: needs a real source, and every number must be in it', () => {
  const chunks = [chunk('a', '54,000+ tasks'), chunk('b', '75 tests')]
  assert.equal(checkAnswer({ answer: 'It did 54,000 tasks.', sources: [1] }, chunks), true)
  assert.equal(checkAnswer({ answer: 'It did 64,000 tasks.', sources: [1] }, chunks), false)
  assert.equal(checkAnswer({ answer: 'It has 75 tests.', sources: [1] }, chunks), false)
  assert.equal(checkAnswer({ answer: 'It works.', sources: [] }, chunks), false)
  assert.equal(checkAnswer({ answer: 'It works.', sources: [3] }, chunks), false)
})

test('answers from the graded passages and cites the right one', async () => {
  const { ask } = graphWith({ grade: [{ relevant: [2] }], answer: [{ found: true, answer: 'B is live.', sources: [1] }] })
  const s = await ask('Is B live?')
  assert.equal(s.messages.at(-1).content, 'B is live.')
  assert.deepEqual(s.sources, ['b'])
})

test('nothing relevant: rewrites once, then refuses without asking for an answer', async () => {
  const { ask, llm } = graphWith({ grade: [{ relevant: [] }, { relevant: [] }], query: [{ query: 'other words' }], answer: [] })
  const s = await ask('Favourite food?')
  assert.equal(s.messages.at(-1).content, REFUSAL)
  assert.equal(s.refused, 'nothing relevant')
  assert.deepEqual(llm.calls.map(c => c[0]), ['grade', 'query', 'grade'])
})

test('a made-up number is refused, and the next question starts clean', async () => {
  const { ask, llm } = graphWith({
    grade: [{ relevant: [1] }, { relevant: [1] }], query: [{ query: 'How many tests does A have?' }],
    answer: [{ found: true, answer: 'A has 99 tests.', sources: [1] }, { found: true, answer: 'A has 75 tests.', sources: [1] }]
  })
  assert.equal((await ask('Tell me about A')).refused, 'failed check')
  const s = await ask('How many tests does it have?')
  assert.equal(s.refused, '')
  assert.equal(s.messages.at(-1).content, 'A has 75 tests.')
  assert.match(llm.calls.find(c => c[0] === 'query')[1], /Tell me about A/)
})
