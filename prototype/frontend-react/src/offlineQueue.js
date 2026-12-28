const QUEUE = 'qisi_offline_answers_v1'
const DONE = 'qisi_offline_done_v1'
const read = key => JSON.parse(localStorage.getItem(key) ?? '[]')
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value))

export function getQueue() {
  return read(QUEUE).sort((a, b) => a.ts - b.ts)
}

export function pendingCount() {
  return getQueue().filter(item => item.status === 'pending').length
}

export function enqueueAnswer(item) {
  const {client_id: id, learner_id, node_id, index, answer, ts} = item
  if (!id || !learner_id || !node_id || !Number.isInteger(index) ||
      !Number.isInteger(answer) || !Number.isFinite(ts)) throw new Error('答题记录字段不全')
  const queue = getQueue()
  if (read(DONE).includes(id) || queue.some(row => row.client_id === id)) return false
  queue.push({client_id: id, learner_id, node_id, index, answer, ts, status: 'pending', attempts: 0})
  write(QUEUE, queue.sort((a, b) => a.ts - b.ts))
  return true
}

// 每次写入前重读。网络请求期间新加入的记录也要保留。
export function discard(id) {
  write(QUEUE, getQueue().filter(row => row.client_id !== id))
}

function change(id, update) {
  const queue = getQueue()
  const row = queue.find(item => item.client_id === id)
  if (!row) return
  update(row)
  write(QUEUE, queue)
}

export function retry(id) {
  change(id, row => {
    row.status = 'pending'
    delete row.error
  })
}

function isRetryable(status) {
  return !status || status === 408 || status === 429 || status >= 500
}

async function replay(send) {
  let success = 0
  for (;;) {
    const item = getQueue().find(row => row.status === 'pending')
    if (!item) break
    const id = item.client_id
    if (read(DONE).includes(id)) {
      discard(id)
      continue
    }
    try {
      await send(item)
    } catch (err) {
      const temporary = isRetryable(err.status)
      change(id, row => {
        row.attempts++
        row.error = [err.status, err.message || '网络请求失败'].filter(Boolean).join(' ')
        row.status = temporary ? 'pending' : 'failed'
      })
      if (temporary) break // 暂停本轮，后面的答案不能抢先到达。
      continue // 永久错误单独保留，其他题继续同步。
    }
    // 若在写 done 后意外退出，下一次加载会直接清除这条已确认记录。
    write(DONE, [...read(DONE).filter(key => key !== id), id].slice(-200))
    discard(id)
    success++
  }
  const failed = getQueue().filter(row => row.status === 'failed').length
  return {success, failed, pending: pendingCount()}
}

let running
export function flushQueue(send) {
  if (!running) {
    const run = () => replay(send)
    const locks = globalThis.navigator?.locks
    // 同一页面合并重复触发。支持 Web Locks 时，同源标签页之间也串行重放。
    running = (locks ? locks.request(QUEUE, run) : run()).finally(() => { running = null })
  }
  return running
}
