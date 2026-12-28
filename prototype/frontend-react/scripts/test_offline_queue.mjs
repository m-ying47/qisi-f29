// 运行：node scripts/test_offline_queue.mjs。只使用内存存储，不影响浏览器中的答案。
import assert from 'node:assert/strict'
import {getQueue, pendingCount, enqueueAnswer, discard, retry, flushQueue} from '../src/offlineQueue.js'

const storage = new Map()
Object.defineProperty(globalThis, 'localStorage', {value: {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value)
}})
const item = ts => ({client_id: 'u_1_' + ts, learner_id: 'u_1', node_id: 'convergence_test',
  index: 0, answer: 2, ts})
const queue = (...times) => times.forEach(ts => enqueueAnswer(item(ts)))
const ok = async () => ({duplicate: false})
let passed = 0
async function check(name, fn) {
  storage.clear()
  await fn()
  console.log('PASS', ++passed, name)
}

await check('按时间串行提交，保留题目与选项下标', async () => {
  queue(3, 1, 2)
  const sent = []
  let inFlight = 0
  await flushQueue(async row => {
    assert.equal(++inFlight, 1)
    await Promise.resolve()
    sent.push([row.ts, row.index, row.answer])
    inFlight--
  })
  assert.deepEqual(sent, [[1, 0, 2], [2, 0, 2], [3, 0, 2]])
})

await check('成功出队，重复入队与已确认记录均去重', async () => {
  queue(1, 1)
  assert.equal(pendingCount(), 1)
  const saved = storage.get('qisi_offline_answers_v1')
  assert.deepEqual(await flushQueue(ok), {success: 1, failed: 0, pending: 0})
  assert.equal(enqueueAnswer(item(1)), false)
  storage.set('qisi_offline_answers_v1', saved)
  let calls = 0
  await flushQueue(async () => calls++)
  assert.equal(calls, 0)
  assert.deepEqual(getQueue(), [])
})

await check('网络、408、429、503 暂停重放，恢复后按原顺序提交', async () => {
  queue(1, 2)
  for (const status of [undefined, 408, 429, 503]) {
    const result = await flushQueue(async () => { throw Object.assign(new Error('超时'), {status}) })
    assert.deepEqual(result, {success: 0, failed: 0, pending: 2})
  }
  assert.deepEqual(getQueue().map(row => row.attempts), [4, 0])
  const sent = []
  await flushQueue(async row => sent.push(row.ts))
  assert.deepEqual(sent, [1, 2])
})

await check('404、422 标记失败并跳过，支持手动重试或丢弃', async () => {
  queue(1, 2, 3)
  const result = await flushQueue(async row => {
    if (row.ts < 3) throw Object.assign(new Error('无效数据'), {status: row.ts === 1 ? 404 : 422})
  })
  assert.deepEqual(result, {success: 1, failed: 2, pending: 0})
  assert.match(getQueue()[0].error, /404/)
  assert.match(getQueue()[1].error, /422/)
  assert.equal((await flushQueue(ok)).failed, 2)
  discard(item(1).client_id)
  retry(item(2).client_id)
  assert.equal(pendingCount(), 1)
  assert.deepEqual(await flushQueue(ok), {success: 1, failed: 0, pending: 0})
})

await check('同页并发触发合并，等待期间追加的记录不丢失', async () => {
  queue(1)
  const sent = []
  async function send(row) {
    await Promise.resolve()
    if (row.ts === 1) queue(2)
    sent.push(row.ts)
  }
  await Promise.all([flushQueue(send), flushQueue(send)])
  assert.deepEqual(sent, [1, 2])
  assert.equal(pendingCount(), 0)
})

await check('仅保留最近 200 个成功 ID', async () => {
  queue(...Array.from({length: 201}, (_, i) => i))
  assert.equal((await flushQueue(ok)).success, 201)
  const ids = JSON.parse(storage.get('qisi_offline_done_v1'))
  assert.equal(ids.length, 200)
  assert.equal(ids[0], item(1).client_id)
  assert.equal(ids.at(-1), item(200).client_id)
})
console.log(passed + '/' + passed + ' 通过')
