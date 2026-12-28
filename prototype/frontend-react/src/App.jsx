import React, {useEffect, useState, useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {api, sendAnswer} from './api';
import {getQueue, enqueueAnswer, flushQueue, retry, discard} from './offlineQueue';
import {usePwa} from './pwa';
import './style.css';

const VERSION = 'v7';
const learners = ['u_1001','u_1002','u_1003','u_1004'];
function App() {
  const {standalone, install} = usePwa();
  const [learner, setLearner] = useState(() => localStorage.getItem('qisi_student') || learners[0]);
  const [nodes, setNodes] = useState([]);
  const [quiz, setQuiz] = useState(null);
  const [choice, setChoice] = useState(null);
  const [queue, setQueue] = useState(getQueue);
  const [online, setOnline] = useState(navigator.onLine);
  const [fault, setFault] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState(false);
  const seq = useRef(0);
  const pending = queue.filter(x => x.status === 'pending').length;
  const failed = queue.length - pending;
  const node = nodes.find(x => x.node_id === quiz?.node_id);
  async function refresh(id = quiz?.node_id || 'convergence_test', next = false) {
    const token = ++seq.current;
    try {
      const report = await api('report/' + encodeURIComponent(learner));
      const q = (!quiz || next) ? await api('quiz',{learner_id:learner,node_id:id}) : quiz;
      if (token !== seq.current) return;
      setNodes(report.nodes); setQuiz(q); setFault(false);
      if (next) { setChoice(null); setNotice(''); }
    } catch { if (token === seq.current) setFault(true); }
  }
  async function sync() {
    if (!navigator.onLine) { setDetail(true); return; }
    const r = await flushQueue(sendAnswer);
    setQueue(getQueue());
    if (r.success || r.failed || r.pending) {
      setNotice('同步成功 ' + r.success + ' 条，失败 ' + r.failed + ' 条，待同步 ' + r.pending + ' 条');
    }
    await refresh();
  }
  useEffect(() => {
    const back = () => { setOnline(true); sync(); };
    const gone = () => setOnline(false);
    const changed = () => setQueue(getQueue());
    if (navigator.onLine) sync(); else setFault(true);
    window.addEventListener('online',back);
    window.addEventListener('offline',gone);
    window.addEventListener('storage',changed);
    return () => {
      ++seq.current;
      window.removeEventListener('online',back);
      window.removeEventListener('offline',gone);
      window.removeEventListener('storage',changed);
    };
  }, [learner, quiz]);
  async function answer(index) {
    if (choice !== null || busy) return;
    setBusy(true);
    const ts = Date.now();
    const item = {client_id: learner + '_' + ts + '_' + crypto.randomUUID().slice(0,12),
      learner_id:learner, node_id:quiz.node_id, index:quiz.index, answer:index, ts};
    try {
      enqueueAnswer(item);
      setChoice(index); setQueue(getQueue());
      if (!navigator.onLine) {
        setNotice('已离线保存，联网后自动同步');
      } else {
        let result;
        const r = await flushQueue(async row => {
          const data = await sendAnswer(row);
          if (row.client_id === item.client_id) result = data;
        });
        setQueue(getQueue());
        if (result) { setNotice((result.correct ? '回答正确。' : '再想想。') + result.explanation); await refresh(); }
        else if (r.pending) setNotice('已离线保存，联网后自动同步');
        else if (r.failed) { setNotice('有答案未提交，请查看失败原因。'); setDetail(true); }
        else await refresh();
      }
    } catch(e) { setNotice('暂存或同步失败，请检查本地存储。' + e.message); }
    finally { setBusy(false); }
  }
  const pct = n => n.events ? Math.round(n.mastery * 100) + '%' : '—';
  return <>
    <header><div className="wrap bar">
      <img width="40" height="40" alt="" src="/app/icons/icon-192.png"/>
      <h1>启思</h1><span className="tag">个人学习智能体</span><a href="/lesson/" target="_blank" rel="noopener" className="lessonLink">摄影微课 ↗</a>
      {standalone && <span id="standalone">独立窗口</span>}
      <div className="spacer"/>
      {install && <button onClick={install}>安装应用</button>}
      <span className={'status ' + (online && !fault ? '' : 'down')}>{fault ? '连接中断' : online ? '在线' : '离线'}</span>
      <button id="badge" className={queue.length ? 'warn' : ''} onClick={() => {setDetail(!detail); sync();}}>
        待同步 {pending} 条{failed ? ' · 失败 ' + failed + ' 条' : ''}</button>
      <select aria-label="学习者" value={learner} onChange={e => {
        setLearner(e.target.value); localStorage.setItem('qisi_student', e.target.value);
        setNodes([]); setQuiz(null); setChoice(null); setNotice('');
      }}>{learners.map(x => <option key={x}>{x}</option>)}</select>
    </div></header>
    <main className="wrap">
      <div className="course"><h2>无穷级数</h2><span>高等数学　/　单项选择</span></div>
      {detail && <div className="panel">
        <b>本机同步记录</b>　{!queue.length && '没有待处理的答案'}
        {queue.map(row => <p key={row.client_id}>{row.learner_id} · {row.node_id} · 第 {row.index+1} 题　{row.error || '等待联网'}
          {row.status === 'failed' && <> <button onClick={() => {retry(row.client_id);setQueue(getQueue());sync();}}>重试</button>
          <button onClick={() => {if(confirm('确定丢弃此记录？')) {discard(row.client_id);setQueue(getQueue());}}}>丢弃</button></>}
        </p>)}
      </div>}
      {fault && <div role="alert" className="error">无法连接后端服务。应用壳可用，学习路径和题目需联网加载。<button onClick={sync}>重试</button></div>}
      {!online && !fault && <div className="offline">网络已断开，当前题目仍可作答。联网后将更新学习记录。</div>}
      <div className="grid">
        <section><h3>学习路径</h3>
          {nodes.map((x,i) => <button key={x.node_id} className={'topic ' + (node===x ? 'chosen':'')}
            disabled={!online || busy} onClick={() => refresh(x.node_id,true)}><small>0{i+1}</small>{x.title}</button>)}
          {!nodes.length && <p>等待连接后加载</p>}
        </section>
        <section className="quiz"><h3>{node ? node.title : '随堂练习'}<small>{quiz && '第 0'+(quiz.index+1)+' 题'}</small></h3>
          {quiz ? <><strong>{quiz.question}</strong>
            {quiz.options.map((opt,i) => <button className={'option '+(choice===i?'chosen':'')} key={i}
             disabled={choice!==null || busy} onClick={() => answer(i)}><b>{'ABCD'[i]}</b>{opt}</button>)}</>
           : <p>暂无题目，请联网后重试。</p>}
          {notice && <div className="notice" role="status">{notice}</div>}
          {online && choice!==null && !busy && !pending && <button className="next" onClick={() => refresh(node.node_id,true)}>下一题 →</button>}
        </section>
        <section><h3>学习记录</h3>
          <p>{node?.title || '当前知识点'}</p>
          <div id="rate">{node ? pct(node) : '—'}</div>
          <p>掌握度（正确率）</p>
          <div className="metric">作答事件 <b id="events">{node?.events ?? '—'}</b></div>
          <div className="metric">回答正确 <b>{node?.correct ?? '—'}</b></div>
        </section>
      </div>
      <footer>启思 · {VERSION}　 {VERSION === 'v6' ? '随堂练习' : '支持离线暂存与自动同步'}</footer>
    </main>
  </>;
}
createRoot(document.getElementById('root')).render(<App/>);
