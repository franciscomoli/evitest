import { parentPort, workerData } from 'node:worker_threads'

const { text, rules } = workerData
const results = rules.map(({ field, pattern }) => {
  const matches = []
  for (const match of text.matchAll(new RegExp(pattern, 'gimu'))) {
    const value = match.groups?.valor ?? match[1] ?? match[0]
    if (value.length <= 120 && !matches.includes(value)) matches.push(value)
    if (matches.length > 30) return [field, null]
  }
  return [field, matches]
})
parentPort.postMessage(results)
