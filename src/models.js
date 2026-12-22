import { ChatOpenAI, OpenAIEmbeddings } from '@langchain/openai'

// Any OpenAI-compatible endpoint works. The default is a local Ollama, so nothing leaves the machine and nothing is billed.
const configuration = { baseURL: process.env.LLM_BASE_URL ?? 'http://127.0.0.1:11434/v1' }
const apiKey = process.env.LLM_API_KEY ?? 'ollama'

export const chatModel = () => new ChatOpenAI({
  model: process.env.LLM_MODEL ?? 'qwen3:4b-instruct', temperature: 0, maxTokens: 500, timeout: 120_000, maxRetries: 1, apiKey, configuration
})

const embeddings = new OpenAIEmbeddings({
  model: process.env.EMBED_MODEL ?? 'nomic-embed-text', encodingFormat: 'float', apiKey, configuration
})
// nomic-embed-text is trained with these prefixes and retrieves worse without them.
export const embedDocs = texts => embeddings.embedDocuments(texts.map(t => `search_document: ${t}`))
export const embedQuery = text => embeddings.embedQuery(`search_query: ${text}`)
