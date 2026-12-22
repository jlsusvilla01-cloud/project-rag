import express from 'express'
import { fileURLToPath } from 'node:url'
import { MemorySaver } from '@langchain/langgraph'
import { buildGraph } from './graph.js'
import { chatModel, embedQuery } from './models.js'
import { DATA_DIR, openStore } from './store.js'

const store = await openStore(DATA_DIR)
// shortcut: conversations live in memory and are lost on restart; use the Postgres checkpointer before hosting this.
const graph = buildGraph({ llm: chatModel(), embedQuery, search: store.search, checkpointer: new MemorySaver() })
const app = express()
app.use(express.static(fileURLToPath(new URL('../public', import.meta.url))))
app.use(express.json({ limit: '4kb' }))

app.post('/ask', async (req, res) => {
  const { question, thread } = req.body ?? {}
  if (typeof question !== 'string' || !question.trim() || question.length > 500) return res.status(400).json({ error: 'Ask a question of 1 to 500 characters.' })
  if (typeof thread !== 'string' || !/^[\w-]{8,64}$/.test(thread)) return res.status(400).json({ error: 'Missing conversation id.' })
  try {
    const steps = []
    const config = { configurable: { thread_id: thread } }
    for await (const update of await graph.stream({ messages: [{ role: 'user', content: question.trim() }] }, { ...config, streamMode: 'updates' })) steps.push(...Object.keys(update))
    const { values } = await graph.getState(config)
    res.json({
      answer: values.messages.at(-1).content, refused: values.refused, steps,
      sources: values.sources.map(id => values.chunks.find(c => c.id === id)).map(({ id, text }) => ({ id, text }))
    })
  } catch (err) {
    console.error(err)
    res.status(502).json({ error: 'The AI model did not answer. Is Ollama running?' })
  }
})

const port = process.env.PORT ?? 3210
app.listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`))
