export async function api(path, body) {
  const options = body ? {
    method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body)
  } : {};
  const res = await fetch('/api/' + path, {...options, cache:'no-store', signal: AbortSignal.timeout(8000)});
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(data?.detail || 'HTTP ' + res.status), {status:res.status});
  if (!data) throw new Error('未收到完整响应');
  return data;
}
export function sendAnswer({learner_id,node_id,index,answer,client_id}) {
  return api('answer', {learner_id,node_id,index,answer,client_id});
}
