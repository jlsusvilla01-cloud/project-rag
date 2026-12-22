// Scores the real model. node eval/run.js [tune|heldout]
import { readFile } from 'node:fs/promises'
import { MemorySaver } from '@langchain/langgraph'
import { buildGraph } from '../src/graph.js'
import { chatModel, embedQuery } from '../src/models.js'
import { DATA_DIR, openStore } from '../src/store.js'

const sets = JSON.parse(await readFile(new URL('questions.json', import.meta.url), 'utf8'))
const store = await openStore(DATA_DIR)
let found = []
const search = async v => (found = await store.search(v))
const graph = buildGraph({ llm: chatModel(), embedQuery, search, checkpointer: new MemorySaver() })

for (const name of process.argv[2] ? [process.argv[2]] : ['tune', 'heldout']) {
  const tally = { answered: [0, 0], refused: [0, 0], retrieved: [0, 0] }, times = []
  for (const [i, c] of sets[name].entries()) {
    const config = { configurable: { thread_id: `${name}-${i}` } }
    let s, start
    for (const content of c.ask) { start = Date.now(); s = await graph.invoke({ messages: [{ role: 'user', content }] }, config) }
    times.push((Date.now() - start) / 1000)
    const text = s.messages.at(-1).content, starts = id => c.from.some(p => id.startsWith(p))
    const ok = c.refuse ? Boolean(s.refused)
      : !s.refused && c.has.every(g => g.some(w => text.toLowerCase().includes(w.toLowerCase()))) && s.sources.some(starts)
    const add = (key, pass) => { tally[key][0] += pass; tally[key][1]++ }
    add(c.refuse ? 'refused' : 'answered', ok)
    if (!c.refuse) add('retrieved', found.some(f => starts(f.id)))
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.ask.at(-1)}\n      ${text}${s.refused ? ` (${s.refused})` : ''} [${s.sources}]`)
  }
  const of = ([a, b]) => `${a}/${b}`
  times.sort((a, b) => a - b)
  console.log(`\n${name}: right project retrieved ${of(tally.retrieved)}, answered correctly ${of(tally.answered)}, refused correctly ${of(tally.refused)}, median ${times[times.length >> 1].toFixed(1)} s\n`)
}
await store.close()
