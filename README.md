# Project RAG

Answers questions about my 17 software projects, using only the project records, and shows the passages behind each answer.
Built with LangGraph.js, Express and Postgres with pgvector. It runs on a local model by default, so it costs nothing per question.

**Status:** demo. It is not hosted and has no real users.

```
question -> prepare (rewrite a follow-up using the conversation)
         -> retrieve (6 closest passages, pgvector)
         -> grade (model drops passages that do not help)
              |-- none left, first time --> rewrite the search --> retrieve
              |-- none left again -------> refuse
              v
            answer (structured output)
         -> check in plain code: real sources, and every number appears in them --> otherwise refuse
```

## Run
Needs Node 20+ and [Ollama](https://ollama.com).
```
ollama pull qwen3:4b-instruct
ollama pull nomic-embed-text
npm install
npm run ingest
npm start
```
Open http://localhost:3210. To use another OpenAI-compatible service, set `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` and
`EMBED_MODEL`, then run `npm run ingest` again.

## Results (22 Dec 2026, qwen3:4b-instruct on a GTX 1650 laptop)
| Question set | Right project retrieved | Answered correctly | Refused correctly | Median time |
|---|---|---|---|---|
| Used while adjusting the prompt | 9/9 | 9/9 | 5/5 | 4.8 s |
| **Held out** | **11/11** | **9/11** | **4/5** | 7.3 s |

These sets are small, so read them as a check, not a benchmark. The three held-out misses:
- Named Next.js as what ConstructAI was *first* built with. The records say Google Antigravity. **A wrong answer with a real source.**
- Refused to say how many stocks the PSE radar follows, although the records say 72.
- Said Tindahan POS does not run on iPhone. The records only say it is a Windows app, so it should have refused.

The answers from that run are in `eval/last-run.txt`. `npm test` covers the routing, storage and answer check with a stand-in model.

## Limits
- The check catches invented numbers and sources. It does not catch a wrong statement in words.
- Conversations are kept in memory and lost on restart.
- No sign-in or rate limit, so the server only listens on this computer. Add both before hosting it.
- `data/projects.json` is a copy of the public portfolio data. Replace it and run `npm run ingest` to update.
