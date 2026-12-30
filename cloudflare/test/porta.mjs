// Só nos testes: dá acesso direto às peças do banco. Nunca é publicado.
import app from '../index.mjs'; import * as S from '../store.mjs'; import { cfg } from '../../netlify/lib/contas.mjs'; import { env } from 'cloudflare:workers'; import { copiaFora } from '../fora.mjs';
const T = {
  put: b => S[b.c].put(b.k, b.o, b.cond), get: b => S[b.c].get(b.k), del: b => S[b.st]().delete(b.k), list: b => S.listar(S[b.st], b.p), saved: b => S.saved().get(b.k), grupo: b => S.readGroup(b.g), repair: b => S.repair(b.g), cfg: () => cfg(),
  soma: b => S.G.change(b.k, o => ({ n: o.n + 1 })), sql: async b => (await env.DB.prepare(b.q).all()).results,
  foto: async b => { await S.guardaFoto(b.k, new Uint8Array(b.v).buffer); }, lefoto: async b => { const x = await S.leFoto(b.k); return x && [...new Uint8Array(x)]; }, delfoto: b => env.FOTOS.delete('fotos/' + b.k), igual: b => S.igualAinda(b.g, b.v, b.u), apagaC: b => S.apagaCopias(b.p),
  diario: () => app.scheduled({ scheduledTime: Date.now() }, env), noite: b => S.noite(b.t),
  rele: async b => { const J = x => JSON.stringify(x), igual = [], lidos = []; await new Promise(r => setTimeout(r, 1100)); let d = await S.readGroup(b.g); for (const muda of [() => S.G.put(b.g + '/e/novo', { id: 'novo', kind: 'exp', total: 5, at: 9 }), () => S.G.change(b.g + '/e/id3', e => ({ ...e, total: 1 })), () => S.live().delete(b.g + '/e/id2')]) { const velho = d; await muda(); d = await S.readGroup(b.g, velho); igual.push(J(d) === J(await S.readGroup(b.g))); lidos.push((await env.DB.prepare('SELECT count(*) n FROM registros WHERE em >= ? AND loja = ?').bind(velho.lido.em + 1000, 'racha').first()).n); } return { igual, lidos }; }, fora: b => copiaFora(b.dia),
};
export default { async fetch(q) { const b = await q.json(); try { return Response.json({ r: await T[b.f](b) ?? null }); } catch (e) { return Response.json({ e: e.message }, { status: 500 }); } } };
