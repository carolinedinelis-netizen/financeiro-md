// Camada que oferece ao app a mesma interface que ele usa dentro do Claude
// (db, assets, downloads) e acrescenta "auth", tudo em cima do Supabase.
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

export function criarShim() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const T = "docs";
  const colOf = p => p.split("/").slice(0, -1).join("/");
  const idOf = p => p.split("/").pop();
  const listeners = new Set();
  const avisar = path => listeners.forEach(l => { try { l(path); } catch (e) {} });

  sb.channel("docs-mudancas")
    .on("postgres_changes", { event: "*", schema: "public", table: T }, payload => {
      avisar((payload.new && payload.new.path) || (payload.old && payload.old.path) || "*");
    })
    .subscribe();
  sb.auth.onAuthStateChange(() => setTimeout(() => avisar("*"), 50));

  const snapDoc = (path, row) => ({ id: idOf(path), exists: !!row, data: () => (row ? row.data : undefined) });
  const falha = error => { const e = new Error(error.message || "erro"); e.code = error.code; throw e; };

  async function lerColecao(col) {
    const out = []; const passo = 1000;
    for (let de = 0; ; de += passo) {
      const { data, error } = await sb.from(T).select("path,data").eq("col", col).order("path").range(de, de + passo - 1);
      if (error) falha(error);
      out.push(...data);
      if (data.length < passo) break;
    }
    return out;
  }
  async function lerDoc(path) {
    const { data, error } = await sb.from(T).select("path,data").eq("path", path).maybeSingle();
    if (error) falha(error);
    return data;
  }
  async function gravar(path, valor) {
    const agora = new Date().toISOString();
    const up = await sb.from(T).update({ data: valor, updated_at: agora }).eq("path", path).select("path");
    if (up.error) falha(up.error);
    if (!up.data.length) {
      const ins = await sb.from(T).insert({ path, col: colOf(path), data: valor, updated_at: agora });
      if (ins.error) falha(ins.error);
    }
    avisar(path);
  }
  function inscrever(filtro, carregar) {
    let vivo = true, timer = null;
    const rodar = () => { clearTimeout(timer); timer = setTimeout(() => vivo && carregar(), 120); };
    const l = p => { if (p === "*" || filtro(p)) rodar(); };
    listeners.add(l); carregar();
    return () => { vivo = false; listeners.delete(l); clearTimeout(timer); };
  }
  function docRef(path) {
    return {
      id: idOf(path),
      get: async () => snapDoc(path, await lerDoc(path)),
      set: v => gravar(path, JSON.parse(JSON.stringify(v))),
      update: async v => { const atual = await lerDoc(path); await gravar(path, { ...((atual && atual.data) || {}), ...JSON.parse(JSON.stringify(v)) }); },
      delete: async () => { const { error } = await sb.from(T).delete().eq("path", path); if (error) falha(error); avisar(path); },
      onSnapshot: (cb, onErr) => inscrever(p => p === path, () => lerDoc(path).then(r => cb(snapDoc(path, r)), e => onErr && onErr(e))),
      collection: c => colRef(path + "/" + c),
    };
  }
  function colRef(path) {
    return {
      add: async v => { const id = crypto.randomUUID().replace(/-/g, "").slice(0, 20); await gravar(path + "/" + id, JSON.parse(JSON.stringify(v))); return { id }; },
      doc: id => docRef(path + "/" + id),
      where() { return this; }, orderBy() { return this; }, limit() { return this; },
      onSnapshot: (cb, onErr) => inscrever(p => colOf(p) === path, () => lerColecao(path).then(
        rows => cb({ metadata: { fromCache: false }, docs: rows.map(r => snapDoc(r.path, r)) }), e => onErr && onErr(e))),
    };
  }
  const db = { collection: colRef, doc: docRef };

  const assets = {
    upload: async file => {
      const nome = Date.now() + "-" + file.name.normalize("NFD").replace(/[^\w.-]+/g, "_");
      const { error } = await sb.storage.from("comprovantes").upload(nome, file);
      if (error) falha(error);
      const { data, error: e2 } = await sb.storage.from("comprovantes").createSignedUrl(nome, 60 * 60 * 24 * 365 * 10);
      if (e2) falha(e2);
      return { id: nome, url: data.signedUrl };
    },
  };
  const downloads = {
    save: async ({ filename, data }) => {
      const blob = data instanceof Blob ? data : new Blob([data]);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    },
  };
  const auth = {
    onChange: cb => { const { data } = sb.auth.onAuthStateChange((evt, s) => setTimeout(() => cb(evt, s ? s.user : null), 0)); return () => data.subscription.unsubscribe(); },
    signIn: async (email, password) => { const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) falha(error); },
    signUp: async (email, password) => { const { error } = await sb.auth.signUp({ email, password }); if (error) falha(error); },
    signOut: () => sb.auth.signOut(),
    resetPassword: async email => { const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin }); if (error) falha(error); },
    updatePassword: async password => { const { error } = await sb.auth.updateUser({ password }); if (error) falha(error); },
    updateEmail: async email => { const { data, error } = await sb.auth.updateUser({ email }); if (error) falha(error); return { imediato: !!(data && data.user && (data.user.email || "").toLowerCase() === email.toLowerCase()) }; },
    adminSetEmail: async (uid, email) => { const { error } = await sb.rpc("admin_set_email", { target: uid, novo: email }); if (error) falha(error); },
    temMembros: async () => { const { data, error } = await sb.rpc("has_members"); if (error) falha(error); return !!data; },
    createUser: async (email, password) => {
      const tmp = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: "md-cadastro-tmp" } });
      const { data, error } = await tmp.auth.signUp({ email, password });
      if (error) falha(error);
      if (!data.user || (data.user.identities && data.user.identities.length === 0)) throw new Error("esse e-mail já tem cadastro");
      return data.user.id;
    },
  };
  const caps = { db, assets, downloads, auth };
  return { use: async n => caps[n] || null };
}
