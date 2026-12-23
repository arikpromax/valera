import { open, sign, KepError } from './key.mjs';

let state = null;
onmessage = (e) => {
  const q = e.data;
  try {
    if (q.do === 'open') { const r = open(q.files, q.password); state = r.state; postMessage({ ok: true, ids: r.ids, ready: r.ready }); }
    else if (q.do === 'sign') { const file = sign(state, q.text, q.at, q.certs); state = null; postMessage({ ok: true, file }, [file.buffer]); }
  } catch (err) { postMessage({ ok: false, error: err instanceof KepError ? err.message : 'kep_key' }); }
};
