/* eslint-disable */
// Aplicativo principal. Usa React, ReactDOM, LOGO e window.claude como globais (definidos em main.jsx).
const { useState, useEffect, useMemo, useRef, createContext, useContext } = React;

/* ============================================================
   DADOS DE REFERÊNCIA
============================================================ */
const CATEGORIAS_PADRAO = {
  receita: ["Honorários contratuais", "Honorários de êxito", "Honorários sucumbenciais", "Consultoria jurídica", "Reembolso de custas", "Outras receitas"],
  despesa: ["Aluguel e condomínio", "Folha e pró-labore", "Impostos e taxas", "Custas processuais", "Anuidade OAB", "Software e sistemas", "Energia, água e internet", "Marketing", "Material de escritório", "Deslocamentos", "Correspondentes", "Outras despesas"],
};
const FORMAS = ["PIX", "Boleto", "Transferência", "Cartão de crédito", "Cartão de débito", "Dinheiro", "Cheque"];
const PAPEIS = {
  socio: { label: "Sócio(a)", pode: true, admin: true },
  financeiro: { label: "Financeiro", pode: true, admin: false },
  consulta: { label: "Somente consulta", pode: false, admin: false },
  semacesso: { label: "Sem acesso ao financeiro", pode: false, admin: false, bloqueado: true },
};
const STATUS = {
  pendente: { label: "Em aberto", cls: "st-pend" },
  vencido: { label: "Vencido", cls: "st-venc" },
  pago: { label: "Pago", cls: "st-pago" },
  cancelado: { label: "Cancelado", cls: "st-canc" },
};
const PERIODOS = { mensal: "Mensal", quinzenal: "Quinzenal", semanal: "Semanal" };
const CORES = ["#B8913F", "#1F1F22", "#7A5C2E", "#3D5A80", "#6B4E71", "#2F6B4F", "#9B2C2C"];
const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const MESES_LONGOS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/* ============================================================
   UTILITÁRIOS
============================================================ */
const fmtBRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
function brl(c) { return fmtBRL.format((Number(c) || 0) / 100); }
function centsToInput(c) { return ((Number(c) || 0) / 100).toFixed(2).replace(".", ","); }
function parseMoney(s) {
  if (typeof s === "number") return Math.round(s * 100);
  let t = String(s || "").trim().replace(/[R$\s]/g, "");
  if (!t) return 0;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  const v = parseFloat(t);
  return isNaN(v) ? 0 : Math.round(v * 100);
}
function pad(n) { return String(n).padStart(2, "0"); }
function hojeISO() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function isoFromDate(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function dateFromISO(iso) { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); }
function addDias(iso, n) { const d = dateFromISO(iso); d.setDate(d.getDate() + n); return isoFromDate(d); }
function addMeses(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const alvo = new Date(y, m - 1 + n, 1);
  const ult = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  alvo.setDate(Math.min(d, ult));
  return isoFromDate(alvo);
}
function dataBR(iso) { if (!iso) return "—"; const [y, m, d] = iso.split("-"); return `${d}/${m}/${y}`; }
function diffDias(iso) { if (!iso) return 999; return Math.round((dateFromISO(iso) - dateFromISO(hojeISO())) / 86400000); }
function mesKey(iso) { return (iso || "").slice(0, 7); }
function mesLabel(key) { const [y, m] = key.split("-"); return `${MESES_LONGOS[+m - 1]} de ${y}`; }
function initials(n) { const p = (n || "?").trim().split(/\s+/); return ((p[0] || "")[0] + ((p[1] || "")[0] || "")).toUpperCase(); }
function cx(...a) { return a.filter(Boolean).join(" "); }
function statusOf(l) {
  if (l.status === "pago") return "pago";
  if (l.status === "cancelado") return "cancelado";
  return diffDias(l.vencimento) < 0 ? "vencido" : "pendente";
}
function esc(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function novoCodigo(prefix) { return prefix + "-" + new Date().getFullYear() + "-" + Date.now().toString(36).toUpperCase().slice(-5); }

/* Geração das parcelas de uma guia */
function gerarParcelas({ valorTotal, entrada, entradaData, nParcelas, primeiroVenc, periodicidade, juros }) {
  const lista = [];
  const n = Math.max(1, Math.min(120, parseInt(nParcelas) || 1));
  const ent = Math.max(0, Math.min(entrada || 0, valorTotal));
  if (ent > 0) lista.push({ numero: 0, rotulo: "Entrada", valor: ent, vencimento: entradaData || primeiroVenc });
  const base = valorTotal - ent;
  const i = (parseFloat(String(juros || "0").replace(",", ".")) || 0) / 100;
  let valores = [];
  if (i > 0) {
    const pmt = Math.round(base * i / (1 - Math.pow(1 + i, -n)));
    valores = Array(n).fill(pmt);
  } else {
    const q = Math.floor(base / n);
    valores = Array(n).fill(q);
    valores[n - 1] = base - q * (n - 1);
  }
  for (let k = 0; k < n; k++) {
    let venc = primeiroVenc;
    if (periodicidade === "mensal") venc = addMeses(primeiroVenc, k);
    else if (periodicidade === "quinzenal") venc = addDias(primeiroVenc, 15 * k);
    else venc = addDias(primeiroVenc, 7 * k);
    lista.push({ numero: k + 1, rotulo: `${k + 1}/${n}`, valor: valores[k], vencimento: venc });
  }
  return lista;
}

/* ============================================================
   BIBLIOTECAS SOB DEMANDA, PIX, PLANILHAS E EXTRATOS
============================================================ */
const LIBS = {
  xlsx: ["https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"],
  qr: ["https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js"],
  pdf: ["https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js", "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"],
};
const _libs = {};
function loadScript(src) {
  return _libs[src] || (_libs[src] = new Promise((ok, fail) => {
    const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => { delete _libs[src]; fail(new Error("load")); }; document.head.appendChild(s);
  }));
}
async function loadLib(name) { for (const src of LIBS[name]) await loadScript(src); }

function semAcento(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, ""); }
function norm(s) { return semAcento(s).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim(); }
function digitos(s) { return String(s || "").replace(/\D/g, ""); }

/* PIX estático (BR Code / EMV) */
function emv(id, v) { return id + String(v.length).padStart(2, "0") + v; }
function crc16(s) {
  let c = 0xFFFF;
  for (let i = 0; i < s.length; i++) { c ^= s.charCodeAt(i) << 8; for (let j = 0; j < 8; j++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; }
  return c.toString(16).toUpperCase().padStart(4, "0");
}
function chavePix(tipo, chave) {
  const k = String(chave || "").trim();
  if (tipo === "cpf" || tipo === "cnpj") return digitos(k);
  if (tipo === "telefone") { const d = digitos(k); return "+" + (d.startsWith("55") ? d : "55" + d); }
  if (tipo === "email") return k.toLowerCase();
  return k;
}
function pixPayload({ tipo, chave, nome, cidade, valor, txid }) {
  const key = chavePix(tipo, chave);
  if (!key) return "";
  const limpa = (s, n) => semAcento(s).toUpperCase().replace(/[^A-Z0-9 ]/g, "").trim().slice(0, n) || "NA";
  const tx = (String(txid || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 25)) || "***";
  let p = emv("00", "01") + emv("26", emv("00", "br.gov.bcb.pix") + emv("01", key)) + emv("52", "0000") + emv("53", "986");
  if (valor > 0) p += emv("54", (valor / 100).toFixed(2));
  p += emv("58", "BR") + emv("59", limpa(nome, 25)) + emv("60", limpa(cidade, 15)) + emv("62", emv("05", tx)) + "6304";
  return p + crc16(p);
}
function pixConfigurado(cfg) { return !!(cfg && cfg.pix && cfg.recebedor && cfg.cidade); }

/* Leitura de planilhas (CSV ou Excel) em linhas */
function parseCSV(texto) {
  const prim = texto.split(/\r?\n/).find(l => l.trim()) || "";
  const sep = (prim.match(/;/g) || []).length >= (prim.match(/,/g) || []).length ? ";" : (prim.includes("\t") ? "\t" : ",");
  const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (q) { if (ch === '"') { if (texto[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cur); cur = ""; }
    else if (ch === "\n") { row.push(cur.replace(/\r$/, "")); rows.push(row); row = []; cur = ""; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur.replace(/\r$/, "")); rows.push(row); }
  return rows.filter(r => r.some(c => String(c).trim()));
}
async function lerLinhas(file) {
  const nome = file.name.toLowerCase();
  if (/\.(xlsx|xls|ods)$/.test(nome)) {
    await loadLib("xlsx");
    const wb = window.XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
    const ws = wb.Sheets[wb.SheetNames[0]];
    return window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "" }).filter(r => r.some(c => String(c).trim()));
  }
  let txt = await file.text();
  if (txt.includes("\uFFFD")) { try { txt = new TextDecoder("windows-1252").decode(await file.arrayBuffer()); } catch (e) {} }
  return parseCSV(txt.replace(/^\uFEFF/, ""));
}
function achaColuna(header, nomes) {
  const h = header.map(x => norm(x));
  for (const n of nomes) { const i = h.findIndex(x => x === n); if (i >= 0) return i; }
  for (const n of nomes) { const i = h.findIndex(x => x.includes(n)); if (i >= 0) return i; }
  return -1;
}
function linhaCabecalho(rows, nomes) {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const hits = nomes.filter(grupo => achaColuna(rows[i].map(String), grupo) >= 0).length;
    if (hits >= 2) return i;
  }
  return 0;
}
function valorPlanilha(v) {
  if (typeof v === "number") return Math.round(v * 100);
  let t = String(v || "").trim(); if (!t) return null;
  let neg = /^\(.*\)$/.test(t) || /-/.test(t) || /\bD\b/i.test(t);
  t = t.replace(/[^\d,.]/g, "");
  if (!t) return null;
  if (t.includes(",") && t.lastIndexOf(",") > t.lastIndexOf(".")) t = t.replace(/\./g, "").replace(",", ".");
  else t = t.replace(/,/g, "");
  const n = parseFloat(t); if (isNaN(n)) return null;
  return Math.round(n * 100) * (neg ? -1 : 1);
}
function dataPlanilha(v) {
  if (v instanceof Date && !isNaN(v)) return isoFromDate(v);
  if (typeof v === "number" && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 86400000)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; }
  const s = String(v || "").trim();
  let m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; return `${y}-${pad(m[2])}-${pad(m[1])}`; }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

/* Extratos: OFX, CSV/Excel e PDF */
function parseOFX(txt) {
  const out = [];
  const blocos = txt.split(/<STMTTRN>/i).slice(1);
  const tag = (b, t) => { const m = b.match(new RegExp("<" + t + ">([^<\\r\\n]*)", "i")); return m ? m[1].trim() : ""; };
  for (const b of blocos) {
    const d = tag(b, "DTPOSTED"); const v = parseFloat(tag(b, "TRNAMT").replace(",", "."));
    if (!d || isNaN(v)) continue;
    out.push({ data: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, valor: Math.round(v * 100), descricao: [tag(b, "NAME"), tag(b, "MEMO")].filter(Boolean).join(" · "), fitid: tag(b, "FITID") });
  }
  return out;
}
function extratoDeLinhas(rows) {
  const G = { data: ["data", "date", "dt lancamento", "data lancamento", "data mov"], valor: ["valor", "amount", "valor r", "montante"], cred: ["credito", "entrada", "credit"], deb: ["debito", "saida", "debit"], desc: ["descricao", "historico", "lancamento", "memo", "detalhe", "description", "complemento"] };
  const hi = linhaCabecalho(rows, [G.data, G.valor, G.desc, G.cred]);
  const h = rows[hi].map(String);
  const c = { data: achaColuna(h, G.data), valor: achaColuna(h, G.valor), cred: achaColuna(h, G.cred), deb: achaColuna(h, G.deb), desc: achaColuna(h, G.desc) };
  if (c.data < 0) c.data = 0;
  const out = [];
  for (const r of rows.slice(hi + 1)) {
    const data = dataPlanilha(r[c.data]); if (!data) continue;
    let valor = null;
    if (c.cred >= 0 || c.deb >= 0) {
      const cr = c.cred >= 0 ? valorPlanilha(r[c.cred]) : null; const db = c.deb >= 0 ? valorPlanilha(r[c.deb]) : null;
      if (cr) valor = Math.abs(cr); else if (db) valor = -Math.abs(db);
    }
    if (valor === null && c.valor >= 0) valor = valorPlanilha(r[c.valor]);
    if (!valor) continue;
    const desc = c.desc >= 0 ? String(r[c.desc] || "") : r.filter((x, i) => i !== c.data && i !== c.valor).join(" ");
    out.push({ data, valor, descricao: desc.trim().slice(0, 200), fitid: "" });
  }
  return out;
}
async function extratoDePDF(file, sample) {
  await loadLib("pdf");
  const pdfjs = window.pdfjsLib;
  pdfjs.GlobalWorkerOptions.workerSrc = LIBS.pdf[1];
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  let texto = "";
  for (let p = 1; p <= Math.min(doc.numPages, 15); p++) {
    const pg = await doc.getPage(p); const tc = await pg.getTextContent();
    let lastY = null, linha = [];
    for (const it of tc.items) { const y = Math.round(it.transform[5]); if (lastY !== null && Math.abs(y - lastY) > 2) { texto += linha.join(" ") + "\n"; linha = []; } linha.push(it.str); lastY = y; }
    texto += linha.join(" ") + "\n";
  }
  if (!sample) throw new Error("sem-ia");
  const r = await sample.json([{ role: "user", content: "Extraia todas as movimentações deste extrato bancário brasileiro. Responda SOMENTE com um array JSON, um objeto por movimentação: {\"data\":\"AAAA-MM-DD\",\"valor\":número em reais (positivo para crédito/entrada, negativo para débito/saída),\"descricao\":\"texto do histórico, com nome e CPF/CNPJ do pagador se houver\"}. Ignore linhas de saldo.\n\nTEXTO DO EXTRATO:\n" + texto.slice(0, 60000) }]);
  const arr = Array.isArray(r) ? r : (r && Array.isArray(r.movimentacoes) ? r.movimentacoes : []);
  return arr.filter(x => x && /^\d{4}-\d{2}-\d{2}$/.test(x.data) && typeof x.valor === "number").map(x => ({ data: x.data, valor: Math.round(x.valor * 100), descricao: String(x.descricao || "").slice(0, 200), fitid: "" }));
}
async function lerExtrato(file, sample) {
  const n = file.name.toLowerCase();
  if (n.endsWith(".ofx") || n.endsWith(".qfx")) { let t = await file.text(); if (t.includes("\uFFFD")) t = new TextDecoder("windows-1252").decode(await file.arrayBuffer()); return parseOFX(t); }
  if (n.endsWith(".pdf")) return extratoDePDF(file, sample);
  return extratoDeLinhas(await lerLinhas(file));
}

/* Sugestão de quem pagou */
const STOP = new Set(["ltda", "me", "epp", "eireli", "sa", "s", "a", "de", "da", "do", "das", "dos", "e", "com", "servicos", "comercio", "pix", "ted", "doc", "transf", "recebido", "recebimento", "pagamento", "enviado"]);
function pontuar(e, l, cliente) {
  let s = 0; const motivos = [];
  const v = Math.abs(e.valor);
  if (v === l.valor) { s += 50; motivos.push("mesmo valor"); }
  else if (Math.abs(v - l.valor) <= l.valor * 0.02) { s += 30; motivos.push("valor próximo"); }
  const dd = Math.abs((dateFromISO(e.data) - dateFromISO(l.vencimento)) / 86400000);
  if (dd <= 3) { s += 20; motivos.push("data do vencimento"); } else if (dd <= 10) s += 12; else if (dd <= 35) s += 5;
  const desc = norm(e.descricao); const ddesc = digitos(e.descricao);
  if (cliente) {
    const doc = digitos(cliente.documento);
    if (doc.length >= 11 && ddesc.includes(doc)) { s += 45; motivos.push("CPF/CNPJ do pagador"); }
    const toks = norm(cliente.nome).split(" ").filter(t => t.length >= 3 && !STOP.has(t));
    if (toks.length) { const hit = toks.filter(t => desc.split(" ").includes(t)).length; if (hit) { s += Math.round(35 * hit / toks.length); motivos.push("nome do pagador"); } }
  }
  if (l.descricao && norm(l.descricao).split(" ").filter(t => t.length >= 5 && !STOP.has(t)).some(t => desc.includes(t))) s += 5;
  return { score: s, motivos };
}
function sugerir(e, abertos, clientesMap) {
  const tipo = e.valor > 0 ? "receita" : "despesa";
  return abertos.filter(l => l.tipo === tipo).map(l => ({ l, ...pontuar(e, l, clientesMap[l.clienteId]) })).filter(x => x.score >= 45).sort((a, b) => b.score - a.score).slice(0, 4);
}

/* ============================================================
   CAPACIDADES
============================================================ */
const CapCtx = createContext({ status: "loading", db: null, sample: null, assets: null, downloads: null });
function useCap() { return useContext(CapCtx); }
const DataCtx = createContext(null);
function useData() { return useContext(DataCtx); }

function useCollection(path) {
  const { db } = useCap();
  const [st, setSt] = useState({ loading: true, docs: [], fromCache: true, error: null });
  useEffect(() => {
    if (!db) { setSt({ loading: false, docs: [], fromCache: false, error: "no-db" }); return; }
    const timer = setTimeout(() => setSt(s => s.loading ? { ...s, loading: false, error: "timeout" } : s), 10000);
    const unsub = db.collection(path).onSnapshot(
      snap => { clearTimeout(timer); setSt({ loading: false, docs: snap.docs.map(d => ({ id: d.id, ...d.data() })), fromCache: !!(snap.metadata && snap.metadata.fromCache), error: null }); },
      err => { clearTimeout(timer); setSt(s => ({ ...s, loading: false, error: err && err.code || "erro" })); }
    );
    return () => { clearTimeout(timer); unsub && unsub(); };
  }, [db, path]);
  return st;
}
function useDocument(path) {
  const { db } = useCap();
  const [st, setSt] = useState({ loading: true, data: null });
  useEffect(() => {
    if (!db) { setSt({ loading: false, data: null }); return; }
    const unsub = db.doc(path).onSnapshot(s => setSt({ loading: false, data: s.exists ? s.data() : null }), () => setSt({ loading: false, data: null }));
    return () => unsub && unsub();
  }, [db, path]);
  return st;
}

/* ============================================================
   ÍCONES
============================================================ */
const ICONS = {
  dashboard: "M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z",
  in: "M12 19V5M5 12l7 7 7-7",
  out: "M12 5v14M5 12l7-7 7 7",
  guia: "M7 3h10l4 4v14H3V3h4zM7 3v4h10M7 12h10M7 16h6",
  flow: "M3 17l5-5 4 4 8-8M15 8h5v5",
  users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.6 3.4-6 6.5-6s5.9 2.4 6.5 6M17 11a2.6 2.6 0 1 0 0-5.2M16 14.3c2.6.3 4.6 2.3 5.1 5.2",
  bank: "M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 21h18",
  chart: "M5 20V11M12 20V4M19 20v-6",
  team: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6",
  settings: "M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM12 2.5v3M12 18.5v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2.5 12h3M18.5 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0",
  search: "M11 18.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM21 21l-4.6-4.6",
  plus: "M12 5v14M5 12h14",
  x: "M18 6L6 18M6 6l12 12",
  check: "M20 6L9 17l-5-5",
  edit: "M11 4H4v16h16v-7M18.4 2.6a2.1 2.1 0 0 1 3 3L11.8 15.2l-4 1 1-4z",
  trash: "M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14",
  menu: "M3 6h18M3 12h18M3 18h18",
  logout: "M9 21H5V3h4M16 17l5-5-5-5M21 12H9",
  sparkles: "M12 2.5L13.8 8 19 9.8l-5.2 1.8L12 17l-1.8-5.4L5 9.8 10.2 8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z",
  send: "M22 2L11 13M22 2l-7 20-4-9-9-4z",
  upload: "M12 3v12M7 8l5-5 5 5M21 15v6H3v-6",
  download: "M12 3v12M7 10l5 5 5-5M21 15v6H3v-6",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  file: "M14 2H6v20h12V8zM14 2v6h6",
  arrowLeft: "M19 12H5M12 19l-7-7 7-7",
  alert: "M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h16.9a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01",
  key: "M8 19.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM11.5 11.5L20 3M16.5 6.5l3 3M14 9l2.5 2.5",
  pix: "M12 2.5l4 4-4 4-4-4zM12 13.5l4 4-4 4-4-4zM2.5 12l4-4 4 4-4 4zM13.5 12l4-4 4 4-4 4z",
  print: "M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z",
  repeat: "M17 1l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3",
};
function Icon({ name, size = 18, style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, ...style }} aria-hidden="true">
      <path d={ICONS[name] || ICONS.dashboard} />
    </svg>
  );
}

/* ============================================================
   PRIMITIVOS
============================================================ */
function Avatar({ nome, cor, size = 32 }) {
  return <div className="avatar" style={{ width: size, height: size, background: cor || "var(--gold)", fontSize: size * 0.38 }}>{initials(nome)}</div>;
}
function Card({ children, style, className, onClick }) { return <div className={cx("card", className)} style={style} onClick={onClick}>{children}</div>; }
function Button({ children, variant = "primary", onClick, icon, disabled, small, type, style, title }) {
  return (
    <button type={type || "button"} title={title} disabled={disabled} onClick={onClick} className={cx("btn", "btn-" + variant, small && "btn-sm")} style={style}>
      {icon && <Icon name={icon} size={small ? 14 : 16} />}{children}
    </button>
  );
}
function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const k = e => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);
  return (
    <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={cx("modal", wide && "modal-wide")} role="dialog" aria-label={title}>
        <div className="modal-head"><div className="modal-title">{title}</div><button className="xbtn" onClick={onClose} aria-label="Fechar"><Icon name="x" size={19} /></button></div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
function Pill({ status }) { const s = STATUS[status] || STATUS.pendente; return <span className={cx("pill", s.cls)}><span className="pill-dot" />{s.label}</span>; }
function Empty({ children }) { return <div className="empty">{children}</div>; }
function Field({ label, children, hint }) { return <div className="field"><label>{label}</label>{children}{hint && <div className="hint">{hint}</div>}</div>; }
function MoneyInput({ value, onChange, autoFocus }) {
  return <input inputMode="decimal" autoFocus={autoFocus} value={value} onChange={e => onChange(e.target.value.replace(/[^\d,.]/g, ""))} placeholder="0,00" />;
}
function Stat({ label, value, sub, tone }) {
  return (
    <Card className="stat">
      <div className="stat-label">{label}</div>
      <div className={cx("stat-value", tone)}>{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </Card>
  );
}
function Logo({ size = 40 }) { return <img src={LOGO} alt="Moutta & Dinelis Advogados Associados" width={size} height={size} style={{ borderRadius: 999, display: "block" }} />; }

/* ============================================================
   GRÁFICOS
============================================================ */
function BarsDuplas({ data }) {
  const max = Math.max(1, ...data.flatMap(d => [d.rec, d.desp]));
  return (
    <div className="bars2">
      <div className="bars2-grid">
        {data.map((d, i) => (
          <div key={i} className="bars2-col">
            <div className="bars2-pair">
              <div className="b-rec" style={{ height: (d.rec / max * 100) + "%" }} title={"Receitas: " + brl(d.rec)} />
              <div className="b-desp" style={{ height: (d.desp / max * 100) + "%" }} title={"Despesas: " + brl(d.desp)} />
            </div>
            <div className="bars2-lbl">{d.label}</div>
          </div>
        ))}
      </div>
      <div className="legend"><span><i className="b-rec" />Receitas recebidas</span><span><i className="b-desp" />Despesas pagas</span></div>
    </div>
  );
}
function HBars({ data, tone }) {
  const max = Math.max(1, ...data.map(d => d.value));
  if (!data.length) return <Empty>Sem movimentos no período.</Empty>;
  return (
    <div className="hbars">
      {data.map((d, i) => (
        <div key={i} className="hbar">
          <div className="hbar-top"><span>{d.name}</span><b className="tabnum">{brl(d.value)}</b></div>
          <div className="hbar-track"><div className={cx("hbar-fill", tone)} style={{ width: (d.value / max * 100) + "%" }} /></div>
        </div>
      ))}
    </div>
  );
}

/* ============================================================
   LOGIN (USUÁRIO E SENHA) E PRIMEIRO ACESSO
============================================================ */
async function hashSenha(login, senha) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("md-fin|" + login + "|" + senha));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}
function slugLogin(s) { return String(s || "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9._-]/g, ""); }
function PrimeiroAcesso() {
  const { db } = useCap();
  const [f, setF] = useState({ nome: "", login: "", senha: "", senha2: "", conta: "Conta principal", saldo: "" });
  const [msg, setMsg] = useState(""); const [saving, setSaving] = useState(false);
  async function salvar(e) {
    e.preventDefault();
    const id = slugLogin(f.login);
    if (!f.nome.trim()) return setMsg("Informe seu nome.");
    if (!id) return setMsg("Escolha um usuário (letras e números, sem espaços).");
    if (f.senha.length < 6 || f.senha !== f.senha2) return setMsg("A senha precisa ter ao menos 6 caracteres e ser igual nos dois campos.");
    setSaving(true);
    try {
      await db.doc("colaboradores/" + id).set({ nome: f.nome.trim(), papel: "socio", cor: CORES[0], senhaHash: await hashSenha(id, f.senha), criadoEm: Date.now() });
      if (f.conta.trim()) await db.collection("contas").add({ nome: f.conta.trim(), banco: "", saldoInicial: parseMoney(f.saldo), saldoData: hojeISO(), criadoEm: Date.now() });
    } catch (err) { setMsg("Não foi possível salvar agora. Tente novamente."); }
    setSaving(false);
  }
  return (
    <form onSubmit={salvar}>
      <div className="section-title" style={{ textAlign: "center" }}>Primeiro acesso</div>
      <p className="muted small center" style={{ marginTop: -4 }}>Crie o usuário do primeiro sócio(a) e a conta bancária principal. A equipe é cadastrada depois, em Equipe.</p>
      <Field label="Seu nome"><input value={f.nome} onChange={e => setF({ ...f, nome: e.target.value })} placeholder="Ex.: Caroline Dinelis" autoComplete="name" /></Field>
      <Field label="Usuário"><input value={f.login} onChange={e => setF({ ...f, login: e.target.value })} placeholder="Ex.: caroline" autoComplete="username" autoCapitalize="none" /></Field>
      <div className="row2">
        <Field label="Senha"><input type="password" value={f.senha} onChange={e => setF({ ...f, senha: e.target.value })} autoComplete="new-password" /></Field>
        <Field label="Confirmar senha"><input type="password" value={f.senha2} onChange={e => setF({ ...f, senha2: e.target.value })} autoComplete="new-password" /></Field>
      </div>
      <div className="row2">
        <Field label="Conta bancária"><input value={f.conta} onChange={e => setF({ ...f, conta: e.target.value })} /></Field>
        <Field label="Saldo atual (R$)"><MoneyInput value={f.saldo} onChange={v => setF({ ...f, saldo: v })} /></Field>
      </div>
      {msg && <div className="neg small" style={{ marginBottom: 10 }}>{msg}</div>}
      <Button type="submit" disabled={saving} style={{ width: "100%", justifyContent: "center" }}>{saving ? "Salvando…" : "Criar acesso e entrar"}</Button>
    </form>
  );
}
function FormLogin({ onLogin }) {
  const { db } = useCap();
  const [u, setU] = useState(""); const [p, setP] = useState(""); const [ver, setVer] = useState(false);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  async function entrar(e) {
    e.preventDefault(); setMsg("");
    const id = slugLogin(u);
    if (!id || !p) return setMsg("Informe usuário e senha.");
    setBusy(true);
    try {
      const snap = await db.doc("colaboradores/" + id).get();
      const c = snap.exists ? snap.data() : null;
      const ok = c && (c.senhaHash ? c.senhaHash === await hashSenha(id, p) : p === (c.senhaProvisoria || ""));
      if (!ok) { setMsg("Usuário ou senha incorretos."); setBusy(false); return; }
      onLogin({ id, ...c });
    } catch (err) { setMsg("Não foi possível entrar agora. Tente novamente."); setBusy(false); }
  }
  return (
    <form onSubmit={entrar}>
      <Field label="Usuário"><input value={u} onChange={e => setU(e.target.value)} autoComplete="username" autoCapitalize="none" autoFocus /></Field>
      <Field label="Senha">
        <div className="pw"><input type={ver ? "text" : "password"} value={p} onChange={e => setP(e.target.value)} autoComplete="current-password" /><button type="button" className="link-btn" onClick={() => setVer(v => !v)}>{ver ? "ocultar" : "mostrar"}</button></div>
      </Field>
      {msg && <div className="neg small" style={{ marginBottom: 10 }}>{msg}</div>}
      <Button type="submit" disabled={busy} style={{ width: "100%", justifyContent: "center" }}>{busy ? "Entrando…" : "Entrar"}</Button>
      <div className="tiny muted center" style={{ marginTop: 12 }}>Esqueceu a senha? Peça a um sócio(a) para redefinir em Equipe.</div>
    </form>
  );
}
function TrocarSenhaObrigatoria({ me, onDone }) {
  const { db } = useCap();
  const [a, setA] = useState(""), [b, setB] = useState(""), [msg, setMsg] = useState("");
  async function salvar(e) {
    e.preventDefault();
    if (a.length < 6 || a !== b) return setMsg("A senha precisa ter ao menos 6 caracteres e ser igual nos dois campos.");
    const h = await hashSenha(me.id, a);
    await db.doc("colaboradores/" + me.id).update({ senhaHash: h, senhaProvisoria: null });
    onDone({ ...me, senhaHash: h, senhaProvisoria: null });
  }
  return (
    <div className="login-wrap"><div className="login-card">
      <div className="login-brand"><Logo size={90} /><div className="login-title" style={{ fontSize: 30 }}>Crie sua senha</div><div className="login-sub">Olá, {me.nome.split(" ")[0]}. Troque a senha provisória antes de continuar.</div></div>
      <form onSubmit={salvar}>
        <Field label="Nova senha"><input type="password" value={a} onChange={e => setA(e.target.value)} autoComplete="new-password" autoFocus /></Field>
        <Field label="Confirmar senha"><input type="password" value={b} onChange={e => setB(e.target.value)} autoComplete="new-password" /></Field>
        {msg && <div className="neg small" style={{ marginBottom: 10 }}>{msg}</div>}
        <Button type="submit" style={{ width: "100%", justifyContent: "center" }}>Salvar e entrar</Button>
      </form>
    </div></div>
  );
}
function LoginScreen({ onLogin }) {
  const { db } = useCap();
  const { docs, loading, fromCache, error } = useCollection("colaboradores");
  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="login-brand">
          <Logo size={132} />
          <div className="login-title">Financeiro</div>
          <div className="login-sub">Controle interno · Moutta &amp; Dinelis Advogados Associados</div>
        </div>
        {!db && <Empty>Não foi possível conectar ao banco de dados. Entre com sua conta Claude e recarregue a página.</Empty>}
        {db && loading && <div className="center-loading" style={{ minHeight: 120 }}><div className="spin" /></div>}
        {db && !loading && error && docs.length === 0 && <Empty>Não consegui carregar os acessos agora. Recarregue a página em instantes.</Empty>}
        {db && !loading && !error && docs.length === 0 && !fromCache && <PrimeiroAcesso />}
        {db && docs.length > 0 && <FormLogin onLogin={onLogin} />}
        <div className="login-foot">Acesso restrito à equipe do escritório</div>
      </div>
    </div>
  );
}

/* ============================================================
   NAVEGAÇÃO
============================================================ */
const NAV = [
  { id: "painel", label: "Painel", icon: "dashboard" },
  { id: "honorarios", label: "Honorários mensais", icon: "users" },
  { id: "receber", label: "Contas a receber", icon: "in" },
  { id: "pagar", label: "Contas a pagar", icon: "out" },
  { id: "guias", label: "Guias e parcelamentos", icon: "guia" },
  { id: "cobranca", label: "Cobrança e conciliação", icon: "pix" },
  { id: "fluxo", label: "Fluxo de caixa", icon: "flow" },
  { id: "clientes", label: "Clientes", icon: "users" },
  { id: "contas", label: "Contas bancárias", icon: "bank" },
  { id: "relatorios", label: "Relatórios", icon: "chart" },
  { id: "equipe", label: "Equipe", icon: "team" },
  { id: "config", label: "Configurações", icon: "settings" },
];
function Sidebar({ view, go, open, setOpen, me, onLogout }) {
  return (
    <>
      {open && <div className="sidebar-overlay" onClick={() => setOpen(false)} />}
      <nav className={cx("sidebar", open && "open")}>
        <div className="sb-brand"><Logo size={46} /><div><div className="sb-name">Moutta &amp; Dinelis</div><div className="sb-sub">Financeiro</div></div></div>
        <div className="nav">
          {NAV.map(n => (
            <a key={n.id} href={"#" + n.id} className={cx("nav-item", view === n.id && "active")} onClick={e => { e.preventDefault(); go(n.id); setOpen(false); }}>
              <Icon name={n.icon} size={17} />{n.label}
            </a>
          ))}
        </div>
        <div className="sb-foot">
          <Avatar nome={me.nome} cor={me.cor} size={34} />
          <div style={{ flex: 1 }}><div className="sb-me">{me.nome}</div><div className="sb-role">{PAPEIS[me.papel]?.label}</div></div>
          <button className="xbtn sb-out" title="Sair" onClick={onLogout} aria-label="Sair"><Icon name="logout" size={17} /></button>
        </div>
      </nav>
    </>
  );
}
function NotifBell({ items, onOpen }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ position: "relative" }}>
      <button className="icon-btn" onClick={() => setOpen(o => !o)} aria-label="Alertas"><Icon name="bell" />{items.length > 0 && <span className="dot-badge">{items.length}</span>}</button>
      {open && (
        <div className="card notif" onMouseLeave={() => setOpen(false)}>
          <div className="section-title" style={{ fontSize: 17, marginBottom: 6 }}>Alertas</div>
          {items.length === 0 && <div className="small muted">Tudo em dia por aqui.</div>}
          {items.slice(0, 10).map((n, i) => (
            <button key={i} className="notif-item" onClick={() => { setOpen(false); onOpen(n.l); }}>
              <span className={cx("ndot", n.tipo)} /><span>{n.texto}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================================================
   LANÇAMENTO: FORMULÁRIO, BAIXA, DETALHE
============================================================ */
function LancamentoModal({ tipo, inicial, onClose }) {
  const { db, assets } = useCap();
  const { me, clientes, contas, categorias } = useData();
  const editing = !!(inicial && inicial.id);
  const [f, setF] = useState(() => ({
    tipo: inicial?.tipo || tipo || "receita",
    descricao: inicial?.descricao || "",
    clienteId: inicial?.clienteId || "",
    categoria: inicial?.categoria || "",
    contaId: inicial?.contaId || contas[0]?.id || "",
    valor: inicial?.valor ? centsToInput(inicial.valor) : "",
    vencimento: inicial?.vencimento || hojeISO(),
    forma: inicial?.forma || "PIX",
    processo: inicial?.processo || "",
    obs: inicial?.obs || "",
    jaPago: false,
    repetir: false, vezes: "12",
    comprovante: inicial?.comprovante || null,
  }));
  const [saving, setSaving] = useState(false); const [up, setUp] = useState(false); const [msg, setMsg] = useState("");
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  const cats = categorias[f.tipo];
  async function upload(e) {
    const file = e.target.files?.[0]; if (!file || !assets) return;
    setUp(true);
    try { const r = await assets.upload(file); set("comprovante", { url: r.url, nome: file.name }); } catch (err) { setMsg("Não foi possível enviar o arquivo."); }
    setUp(false);
  }
  async function salvar(e) {
    e.preventDefault();
    const valor = parseMoney(f.valor);
    if (!f.descricao.trim()) return setMsg("Informe a descrição.");
    if (valor <= 0) return setMsg("Informe um valor maior que zero.");
    setSaving(true);
    const base = {
      tipo: f.tipo, descricao: f.descricao.trim(), clienteId: f.clienteId || null, categoria: f.categoria || (f.tipo === "receita" ? "Outras receitas" : "Outras despesas"),
      contaId: f.contaId || null, valor, vencimento: f.vencimento, forma: f.forma, processo: f.processo.trim(), obs: f.obs.trim(), comprovante: f.comprovante || null,
    };
    try {
      if (editing) {
        await db.doc("lancamentos/" + inicial.id).update({ ...base, atualizadoPor: me.nome, atualizadoEm: Date.now() });
      } else {
        const n = f.repetir ? Math.max(1, Math.min(60, parseInt(f.vezes) || 1)) : 1;
        const grupo = n > 1 ? "R" + Date.now().toString(36) : null;
        for (let k = 0; k < n; k++) {
          const venc = addMeses(f.vencimento, k);
          const pago = f.jaPago && k === 0;
          await db.collection("lancamentos").add({
            ...base, vencimento: venc, descricao: n > 1 ? `${base.descricao} (${k + 1}/${n})` : base.descricao,
            status: pago ? "pago" : "pendente", pagoEm: pago ? f.vencimento : null, valorPago: pago ? valor : null,
            recorrencia: grupo, criadoEm: Date.now(), criadoPor: me.nome,
          });
        }
      }
      onClose();
    } catch (err) { setMsg("Não foi possível salvar. Tente novamente."); setSaving(false); }
  }
  return (
    <Modal title={(editing ? "Editar " : "Nova ") + (f.tipo === "receita" ? "conta a receber" : "conta a pagar")} onClose={onClose}>
      <form onSubmit={salvar}>
        {!editing && (
          <div className="seg" role="tablist">
            <button type="button" className={cx(f.tipo === "receita" && "on")} onClick={() => { set("tipo", "receita"); set("categoria", ""); }}>Receita</button>
            <button type="button" className={cx(f.tipo === "despesa" && "on")} onClick={() => { set("tipo", "despesa"); set("categoria", ""); }}>Despesa</button>
          </div>
        )}
        <Field label="Descrição"><input value={f.descricao} onChange={e => set("descricao", e.target.value)} placeholder={f.tipo === "receita" ? "Ex.: Honorários contratuais — ação trabalhista" : "Ex.: Aluguel da sala"} /></Field>
        <div className="row2">
          <Field label="Valor (R$)"><MoneyInput value={f.valor} onChange={v => set("valor", v)} /></Field>
          <Field label="Vencimento"><input type="date" value={f.vencimento} onChange={e => set("vencimento", e.target.value)} /></Field>
        </div>
        <div className="row2">
          <Field label={f.tipo === "receita" ? "Cliente" : "Cliente vinculado (opcional)"}>
            <select value={f.clienteId} onChange={e => set("clienteId", e.target.value)}>
              <option value="">{f.tipo === "receita" ? "Selecionar…" : "Nenhum"}</option>
              {clientes.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </Field>
          <Field label="Categoria">
            <select value={f.categoria} onChange={e => set("categoria", e.target.value)}>
              <option value="">Selecionar…</option>
              {cats.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
        </div>
        <div className="row2">
          <Field label="Conta bancária">
            <select value={f.contaId} onChange={e => set("contaId", e.target.value)}>
              <option value="">Sem conta</option>
              {contas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </Field>
          <Field label="Forma de pagamento"><select value={f.forma} onChange={e => set("forma", e.target.value)}>{FORMAS.map(x => <option key={x}>{x}</option>)}</select></Field>
        </div>
        <Field label="Nº do processo (opcional)"><input value={f.processo} onChange={e => set("processo", e.target.value)} placeholder="0000000-00.0000.0.00.0000" /></Field>
        <Field label="Observações"><textarea value={f.obs} onChange={e => set("obs", e.target.value)} /></Field>
        <Field label="Comprovante ou documento">
          {f.comprovante ? (
            <div className="file-row"><Icon name="file" size={15} /><a href={f.comprovante.url} target="_blank" rel="noreferrer">{f.comprovante.nome}</a><button type="button" className="link-btn" onClick={() => set("comprovante", null)}>remover</button></div>
          ) : assets ? (
            <label className="btn btn-outline btn-sm" style={{ width: "fit-content" }}><Icon name="upload" size={14} />{up ? "Enviando…" : "Anexar arquivo"}<input type="file" hidden onChange={upload} /></label>
          ) : <div className="hint">Anexos indisponíveis nesta visualização.</div>}
        </Field>
        {!editing && (
          <div className="checks">
            <label className="check"><input type="checkbox" checked={f.jaPago} onChange={e => set("jaPago", e.target.checked)} />Já {f.tipo === "receita" ? "recebido" : "pago"} nesta data</label>
            <label className="check"><input type="checkbox" checked={f.repetir} onChange={e => set("repetir", e.target.checked)} /><Icon name="repeat" size={14} />Repetir todo mês</label>
            {f.repetir && <span className="inline-field">por <input inputMode="numeric" value={f.vezes} onChange={e => set("vezes", e.target.value.replace(/\D/g, ""))} style={{ width: 64 }} /> meses</span>}
          </div>
        )}
        {msg && <div className="neg small" style={{ margin: "8px 0" }}>{msg}</div>}
        <div className="modal-actions">
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving}>{saving ? "Salvando…" : editing ? "Salvar alterações" : "Lançar"}</Button>
        </div>
      </form>
    </Modal>
  );
}
function BaixaModal({ l, onClose }) {
  const { db } = useCap();
  const { me, contas } = useData();
  const [f, setF] = useState({ data: hojeISO(), valor: centsToInput(l.valor), contaId: l.contaId || contas[0]?.id || "", forma: l.forma || "PIX" });
  const [saving, setSaving] = useState(false);
  async function salvar(e) {
    e.preventDefault(); setSaving(true);
    try {
      await db.doc("lancamentos/" + l.id).update({ status: "pago", pagoEm: f.data, valorPago: parseMoney(f.valor) || l.valor, contaId: f.contaId || null, forma: f.forma, baixadoPor: me.nome, atualizadoEm: Date.now() });
      onClose();
    } catch (err) { setSaving(false); }
  }
  return (
    <Modal title={l.tipo === "receita" ? "Registrar recebimento" : "Registrar pagamento"} onClose={onClose}>
      <form onSubmit={salvar}>
        <div className="baixa-head"><div>{l.descricao}</div><div className="muted small">Vencimento {dataBR(l.vencimento)} · {brl(l.valor)}</div></div>
        <div className="row2">
          <Field label={l.tipo === "receita" ? "Data do recebimento" : "Data do pagamento"}><input type="date" value={f.data} onChange={e => setF({ ...f, data: e.target.value })} /></Field>
          <Field label="Valor efetivo (R$)" hint="Inclua juros, multa ou desconto, se houver."><MoneyInput value={f.valor} onChange={v => setF({ ...f, valor: v })} /></Field>
        </div>
        <div className="row2">
          <Field label="Conta bancária"><select value={f.contaId} onChange={e => setF({ ...f, contaId: e.target.value })}><option value="">Sem conta</option>{contas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
          <Field label="Forma"><select value={f.forma} onChange={e => setF({ ...f, forma: e.target.value })}>{FORMAS.map(x => <option key={x}>{x}</option>)}</select></Field>
        </div>
        <div className="modal-actions"><Button variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" icon="check" disabled={saving}>Confirmar baixa</Button></div>
      </form>
    </Modal>
  );
}
function LancamentoDetalhe({ l, onClose, onEdit, onBaixa }) {
  const { db } = useCap();
  const { me, clientesMap, contasMap, guiasMap, acoes } = useData();
  const pode = PAPEIS[me.papel]?.pode;
  const st = statusOf(l);
  const [confirm, setConfirm] = useState(false);
  async function estornar() { await db.doc("lancamentos/" + l.id).update({ status: "pendente", pagoEm: null, valorPago: null, atualizadoPor: me.nome, atualizadoEm: Date.now() }); onClose(); }
  async function cancelar() { await db.doc("lancamentos/" + l.id).update({ status: "cancelado", atualizadoPor: me.nome, atualizadoEm: Date.now() }); onClose(); }
  async function excluir() { await db.doc("lancamentos/" + l.id).delete(); onClose(); }
  const rows = [
    ["Tipo", l.tipo === "receita" ? "Receita (a receber)" : "Despesa (a pagar)"],
    ["Valor", brl(l.valor)],
    ["Vencimento", dataBR(l.vencimento)],
    ["Cliente", clientesMap[l.clienteId]?.nome || "—"],
    ["Categoria", l.categoria || "—"],
    ["Conta", contasMap[l.contaId]?.nome || "—"],
    ["Forma", l.forma || "—"],
    ["Processo", l.processo || "—"],
    l.guiaId ? ["Guia", (guiasMap[l.guiaId]?.numero || "") + " · parcela " + (l.parcelaRotulo || "")] : null,
    l.status === "pago" ? [l.tipo === "receita" ? "Recebido em" : "Pago em", dataBR(l.pagoEm) + " · " + brl(l.valorPago ?? l.valor)] : null,
    ["Lançado por", (l.criadoPor || "—") + (l.criadoEm ? " em " + new Date(l.criadoEm).toLocaleDateString("pt-BR") : "")],
    l.atualizadoPor ? ["Última alteração", l.atualizadoPor] : null,
  ].filter(Boolean);
  return (
    <Modal title={l.descricao} onClose={onClose}>
      <div style={{ marginBottom: 14 }}><Pill status={st} /></div>
      <dl className="dl">{rows.map(([k, v]) => <React.Fragment key={k}><dt>{k}</dt><dd>{v}</dd></React.Fragment>)}</dl>
      {l.obs && <div className="obs">{l.obs}</div>}
      {l.comprovante && <div className="file-row" style={{ marginTop: 12 }}><Icon name="file" size={15} /><a href={l.comprovante.url} target="_blank" rel="noreferrer">{l.comprovante.nome}</a></div>}
      {pode && (
        <div className="modal-actions wrap">
          {(st === "pendente" || st === "vencido") && <Button icon="check" onClick={() => onBaixa(l)}>{l.tipo === "receita" ? "Receber" : "Pagar"}</Button>}
          {l.tipo === "receita" && (st === "pendente" || st === "vencido") && <Button variant="outline" icon="pix" onClick={() => acoes.pix([l])}>Cobrar via PIX</Button>}
          {st === "pago" && <Button variant="outline" onClick={estornar}>Estornar baixa</Button>}
          <Button variant="outline" icon="edit" onClick={() => onEdit(l)}>Editar</Button>
          {st !== "cancelado" && st !== "pago" && <Button variant="outline" onClick={cancelar}>Cancelar</Button>}
          {!confirm ? <Button variant="danger" icon="trash" onClick={() => setConfirm(true)}>Excluir</Button> : <Button variant="danger" onClick={excluir}>Confirmar exclusão</Button>}
        </div>
      )}
    </Modal>
  );
}

/* ============================================================
   CONTAS A RECEBER / A PAGAR
============================================================ */
function LancamentosView({ tipo, search, setSearch }) {
  const { me, lancamentos, clientesMap, contas, categorias, acoes } = useData();
  const pode = PAPEIS[me.papel]?.pode;
  const [fStatus, setFStatus] = useState("abertos");
  const [fMes, setFMes] = useState("");
  const [fCat, setFCat] = useState("");
  const [fConta, setFConta] = useState("");
  const lista = useMemo(() => lancamentos.filter(l => l.tipo === tipo).filter(l => {
    const st = statusOf(l);
    if (fStatus === "abertos" && !(st === "pendente" || st === "vencido")) return false;
    if (fStatus && fStatus !== "abertos" && st !== fStatus) return false;
    if (fMes && mesKey(l.vencimento) !== fMes) return false;
    if (fCat && l.categoria !== fCat) return false;
    if (fConta && l.contaId !== fConta) return false;
    if (search) {
      const s = search.toLowerCase();
      if (!`${l.descricao} ${clientesMap[l.clienteId]?.nome || ""} ${l.processo || ""} ${l.categoria || ""}`.toLowerCase().includes(s)) return false;
    }
    return true;
  }).sort((a, b) => (a.vencimento || "").localeCompare(b.vencimento || "")), [lancamentos, tipo, fStatus, fMes, fCat, fConta, search, clientesMap]);
  const todos = lancamentos.filter(l => l.tipo === tipo);
  const aberto = todos.filter(l => ["pendente", "vencido"].includes(statusOf(l))).reduce((s, l) => s + l.valor, 0);
  const vencido = todos.filter(l => statusOf(l) === "vencido").reduce((s, l) => s + l.valor, 0);
  const mesAtual = mesKey(hojeISO());
  const baixadoMes = todos.filter(l => l.status === "pago" && mesKey(l.pagoEm) === mesAtual).reduce((s, l) => s + (l.valorPago ?? l.valor), 0);
  const prox7 = todos.filter(l => statusOf(l) === "pendente" && diffDias(l.vencimento) <= 7).reduce((s, l) => s + l.valor, 0);
  const meses = [...new Set(todos.map(l => mesKey(l.vencimento)))].sort().reverse();
  const totalLista = lista.reduce((s, l) => s + l.valor, 0);
  const R = tipo === "receita";
  return (
    <div className="stack-v">
      <div className="page-head">
        <div><h1>{R ? "Contas a receber" : "Contas a pagar"}</h1><div className="page-sub">{R ? "Honorários, reembolsos e demais entradas do escritório." : "Despesas fixas, custas, impostos e fornecedores."}</div></div>
        {pode && <Button icon="plus" onClick={() => acoes.novo(tipo)}>{R ? "Nova receita" : "Nova despesa"}</Button>}
      </div>
      <div className="grid-stats">
        <Stat label="Em aberto" value={brl(aberto)} />
        <Stat label="Vencido" value={brl(vencido)} tone={vencido > 0 ? "neg" : ""} />
        <Stat label="Vence em 7 dias" value={brl(prox7)} />
        <Stat label={R ? "Recebido no mês" : "Pago no mês"} value={brl(baixadoMes)} tone={R ? "pos" : ""} />
      </div>
      <div className="toolbar">
        <div className="search-box"><Icon name="search" size={16} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar descrição, cliente, processo…" aria-label="Buscar" /></div>
        <select className="fselect" value={fStatus} onChange={e => setFStatus(e.target.value)} aria-label="Status">
          <option value="abertos">Em aberto e vencidos</option><option value="">Todos</option><option value="pendente">Em aberto</option><option value="vencido">Vencidos</option><option value="pago">{R ? "Recebidos" : "Pagos"}</option><option value="cancelado">Cancelados</option>
        </select>
        <select className="fselect" value={fMes} onChange={e => setFMes(e.target.value)} aria-label="Mês"><option value="">Todos os meses</option>{meses.map(m => <option key={m} value={m}>{mesLabel(m)}</option>)}</select>
        <select className="fselect" value={fCat} onChange={e => setFCat(e.target.value)} aria-label="Categoria"><option value="">Todas as categorias</option>{categorias[tipo].map(c => <option key={c}>{c}</option>)}</select>
        {contas.length > 1 && <select className="fselect" value={fConta} onChange={e => setFConta(e.target.value)} aria-label="Conta"><option value="">Todas as contas</option>{contas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>}
      </div>
      <TabelaLancamentos lista={lista} mostrarCliente />
      {lista.length > 0 && <div className="total-line">{lista.length} lançamentos · total <b>{brl(totalLista)}</b></div>}
    </div>
  );
}
function TabelaLancamentos({ lista, mostrarCliente }) {
  const { me, clientesMap, acoes } = useData();
  const pode = PAPEIS[me.papel]?.pode;
  return (
    <Card style={{ padding: 0 }}>
      <table className="stack">
        <thead><tr><th>Vencimento</th><th>Descrição</th>{mostrarCliente && <th>Cliente</th>}<th>Categoria</th><th className="r">Valor</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {lista.map(l => {
            const st = statusOf(l); const d = diffDias(l.vencimento);
            return (
              <tr key={l.id} onClick={() => acoes.abrir(l)}>
                <td className="tabnum">{dataBR(l.vencimento)}{(st === "vencido") && <div className="neg tiny">{Math.abs(d)}d em atraso</div>}{st === "pendente" && d === 0 && <div className="gold-t tiny">Vence hoje</div>}</td>
                <td><div className="strong">{l.descricao}</div>{l.guiaId && <div className="tiny muted">Guia · parcela {l.parcelaRotulo}</div>}</td>
                {mostrarCliente && <td>{clientesMap[l.clienteId]?.nome || "—"}</td>}
                <td className="muted">{l.categoria}</td>
                <td className={cx("r tabnum strong", l.tipo === "receita" ? "pos" : "")}>{brl(l.status === "pago" ? (l.valorPago ?? l.valor) : l.valor)}</td>
                <td><Pill status={st} /></td>
                <td className="r" onClick={e => e.stopPropagation()}>
                  {pode && (st === "pendente" || st === "vencido") && <Button small variant="ghost" icon="check" onClick={() => acoes.baixar(l)}>{l.tipo === "receita" ? "Receber" : "Pagar"}</Button>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {lista.length === 0 && <Empty>Nenhum lançamento com esses filtros.</Empty>}
    </Card>
  );
}

/* ============================================================
   GUIAS COM PARCELAMENTO
============================================================ */
function NovaGuiaModal({ onClose, presetCliente }) {
  const { db } = useCap();
  const { me, clientes, contas, categorias } = useData();
  const [f, setF] = useState({
    tipo: "receita", clienteId: presetCliente || "", descricao: "", processo: "", categoria: "Honorários contratuais",
    valorTotal: "", entrada: "", entradaData: hojeISO(), nParcelas: "6", primeiroVenc: addMeses(hojeISO(), 1), periodicidade: "mensal", juros: "",
    contaId: contas[0]?.id || "", forma: "PIX", obs: "",
  });
  const [parcelas, setParcelas] = useState([]);
  const [editado, setEditado] = useState(false);
  const [saving, setSaving] = useState(false); const [msg, setMsg] = useState("");
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  const total = parseMoney(f.valorTotal);
  useEffect(() => {
    if (editado) return;
    if (total <= 0) { setParcelas([]); return; }
    setParcelas(gerarParcelas({ valorTotal: total, entrada: parseMoney(f.entrada), entradaData: f.entradaData, nParcelas: f.nParcelas, primeiroVenc: f.primeiroVenc, periodicidade: f.periodicidade, juros: f.juros }).map(p => ({ ...p, valorTxt: centsToInput(p.valor) })));
  }, [f.valorTotal, f.entrada, f.entradaData, f.nParcelas, f.primeiroVenc, f.periodicidade, f.juros, editado]);
  const somaParcelas = parcelas.reduce((s, p) => s + parseMoney(p.valorTxt), 0);
  const temJuros = (parseFloat(String(f.juros).replace(",", ".")) || 0) > 0;
  const diferenca = somaParcelas - total;
  function editParc(i, k, v) { setEditado(true); setParcelas(ps => ps.map((p, j) => j === i ? { ...p, [k]: v } : p)); }
  function recalcular() { setEditado(false); }
  async function salvar(e) {
    e.preventDefault();
    if (f.tipo === "receita" && !f.clienteId) return setMsg("Selecione o cliente da guia.");
    if (!f.descricao.trim()) return setMsg("Descreva a guia (ex.: honorários contratuais do processo).");
    if (total <= 0 || parcelas.length === 0) return setMsg("Informe o valor total.");
    if (parcelas.some(p => parseMoney(p.valorTxt) <= 0 || !p.vencimento)) return setMsg("Todas as parcelas precisam de valor e vencimento.");
    setSaving(true);
    try {
      const numero = novoCodigo("GUIA");
      const ref = await db.collection("guias").add({
        numero, tipo: f.tipo, clienteId: f.clienteId || null, descricao: f.descricao.trim(), processo: f.processo.trim(), categoria: f.categoria,
        valorTotal: total, valorParcelado: somaParcelas, entrada: parseMoney(f.entrada), nParcelas: parseInt(f.nParcelas) || 1, primeiroVenc: f.primeiroVenc,
        periodicidade: f.periodicidade, juros: f.juros || "", contaId: f.contaId || null, forma: f.forma, obs: f.obs.trim(), status: "ativa",
        criadoEm: Date.now(), criadoPor: me.nome,
      });
      const gid = ref.id || ref;
      for (const p of parcelas) {
        await db.collection("lancamentos").add({
          tipo: f.tipo, descricao: `${f.descricao.trim()} — ${p.numero === 0 ? "entrada" : "parcela " + p.rotulo}`, clienteId: f.clienteId || null, categoria: f.categoria,
          contaId: f.contaId || null, valor: parseMoney(p.valorTxt), vencimento: p.vencimento, forma: f.forma, processo: f.processo.trim(), obs: "",
          status: "pendente", pagoEm: null, valorPago: null, guiaId: gid, guiaNumero: numero, parcelaNumero: p.numero, parcelaRotulo: p.rotulo,
          criadoEm: Date.now(), criadoPor: me.nome,
        });
      }
      onClose(gid);
    } catch (err) { setMsg("Não foi possível criar a guia. Tente novamente."); setSaving(false); }
  }
  const cats = categorias[f.tipo];
  return (
    <Modal title="Nova guia com parcelamento" onClose={() => onClose()} wide>
      <form onSubmit={salvar} className="guia-form">
        <div className="guia-cols">
          <div>
            <div className="seg">
              <button type="button" className={cx(f.tipo === "receita" && "on")} onClick={() => { set("tipo", "receita"); set("categoria", "Honorários contratuais"); }}>A receber de cliente</button>
              <button type="button" className={cx(f.tipo === "despesa" && "on")} onClick={() => { set("tipo", "despesa"); set("categoria", "Impostos e taxas"); }}>A pagar pelo escritório</button>
            </div>
            <Field label={f.tipo === "receita" ? "Cliente" : "Cliente vinculado (opcional)"}>
              <select value={f.clienteId} onChange={e => set("clienteId", e.target.value)}><option value="">{f.tipo === "receita" ? "Selecionar…" : "Nenhum"}</option>{clientes.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
            </Field>
            <Field label="Descrição da guia"><input value={f.descricao} onChange={e => set("descricao", e.target.value)} placeholder={f.tipo === "receita" ? "Ex.: Honorários contratuais — revisional de aposentadoria" : "Ex.: Parcelamento Simples Nacional"} /></Field>
            <div className="row2">
              <Field label="Nº do processo"><input value={f.processo} onChange={e => set("processo", e.target.value)} placeholder="Opcional" /></Field>
              <Field label="Categoria"><select value={f.categoria} onChange={e => set("categoria", e.target.value)}>{cats.map(c => <option key={c}>{c}</option>)}</select></Field>
            </div>
            <div className="row2">
              <Field label="Valor total (R$)"><MoneyInput value={f.valorTotal} onChange={v => { setEditado(false); set("valorTotal", v); }} /></Field>
              <Field label="Nº de parcelas"><input inputMode="numeric" value={f.nParcelas} onChange={e => { setEditado(false); set("nParcelas", e.target.value.replace(/\D/g, "").slice(0, 3)); }} /></Field>
            </div>
            <div className="row2">
              <Field label="Entrada (R$, opcional)"><MoneyInput value={f.entrada} onChange={v => { setEditado(false); set("entrada", v); }} /></Field>
              <Field label="Data da entrada"><input type="date" value={f.entradaData} onChange={e => { setEditado(false); set("entradaData", e.target.value); }} disabled={!parseMoney(f.entrada)} /></Field>
            </div>
            <div className="row2">
              <Field label="1º vencimento"><input type="date" value={f.primeiroVenc} onChange={e => { setEditado(false); set("primeiroVenc", e.target.value); }} /></Field>
              <Field label="Periodicidade"><select value={f.periodicidade} onChange={e => { setEditado(false); set("periodicidade", e.target.value); }}>{Object.entries(PERIODOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            </div>
            <div className="row2">
              <Field label="Juros por parcela (% ao período)" hint="Deixe vazio para dividir sem juros."><input inputMode="decimal" value={f.juros} onChange={e => { setEditado(false); set("juros", e.target.value.replace(/[^\d,.]/g, "")); }} placeholder="0" /></Field>
              <Field label="Forma de pagamento"><select value={f.forma} onChange={e => set("forma", e.target.value)}>{FORMAS.map(x => <option key={x}>{x}</option>)}</select></Field>
            </div>
            <Field label="Conta de destino"><select value={f.contaId} onChange={e => set("contaId", e.target.value)}><option value="">Sem conta</option>{contas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
            <Field label="Observações (saem impressas na guia)"><textarea value={f.obs} onChange={e => set("obs", e.target.value)} placeholder="Ex.: Em caso de atraso, multa de 2% e juros de 1% ao mês." /></Field>
          </div>
          <div className="parc-preview">
            <div className="parc-head"><div className="section-title" style={{ margin: 0 }}>Parcelas geradas</div>{editado && <button type="button" className="link-btn" onClick={recalcular}>Recalcular</button>}</div>
            {parcelas.length === 0 && <Empty>Informe o valor total para gerar as parcelas.</Empty>}
            {parcelas.length > 0 && (
              <>
                <div className="parc-list">
                  {parcelas.map((p, i) => (
                    <div key={i} className="parc-row">
                      <span className="parc-n">{p.rotulo}</span>
                      <input type="date" value={p.vencimento} onChange={e => editParc(i, "vencimento", e.target.value)} aria-label={"Vencimento " + p.rotulo} />
                      <input inputMode="decimal" className="r" value={p.valorTxt} onChange={e => editParc(i, "valorTxt", e.target.value.replace(/[^\d,.]/g, ""))} aria-label={"Valor " + p.rotulo} />
                    </div>
                  ))}
                </div>
                <div className="parc-sum">
                  <div><span>Valor da guia</span><b>{brl(total)}</b></div>
                  <div><span>Soma das parcelas</span><b>{brl(somaParcelas)}</b></div>
                  {diferenca !== 0 && <div className={temJuros ? "gold-t" : "neg"}><span>{temJuros ? "Juros do parcelamento" : "Diferença"}</span><b>{brl(diferenca)}</b></div>}
                </div>
                <div className="hint">Você pode ajustar a data ou o valor de qualquer parcela antes de salvar.</div>
              </>
            )}
          </div>
        </div>
        {msg && <div className="neg small" style={{ margin: "8px 0" }}>{msg}</div>}
        <div className="modal-actions"><Button variant="outline" onClick={() => onClose()}>Cancelar</Button><Button type="submit" icon="guia" disabled={saving}>{saving ? "Gerando…" : `Criar guia com ${parcelas.length} ${parcelas.length === 1 ? "parcela" : "parcelas"}`}</Button></div>
      </form>
    </Modal>
  );
}
function guiaHTML(g, parcelas, cliente, esc_) {
  const cfgEsc = esc_ || {};
  const linhas = parcelas.map(p => `<tr><td>${esc(p.parcelaRotulo === "Entrada" ? "Entrada" : p.parcelaRotulo)}</td><td>${esc(dataBR(p.vencimento))}</td><td style="text-align:right">${esc(brl(p.valor))}</td><td>${esc(STATUS[statusOf(p)].label)}</td></tr>`).join("");
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(g.numero)}</title>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600;700&family=Inter:wght@400;600&display=swap" rel="stylesheet">
<style>body{font:14px/1.5 Inter,Arial,sans-serif;color:#111;max-width:760px;margin:32px auto;padding:0 24px}header{display:flex;align-items:center;gap:18px;border-bottom:2px solid #B8913F;padding-bottom:16px}h1{font-family:'Cormorant Garamond',serif;font-size:30px;margin:0}h2{font-family:'Cormorant Garamond',serif;font-size:22px;margin:24px 0 8px}table{width:100%;border-collapse:collapse}td,th{padding:8px;border-bottom:1px solid #ddd;text-align:left}th{background:#111;color:#E3C887;font-weight:600}.meta{display:grid;grid-template-columns:1fr 1fr;gap:6px 24px;margin-top:16px}.muted{color:#666}.tot{font-size:18px;font-weight:700}footer{margin-top:28px;font-size:12px;color:#666;border-top:1px solid #ddd;padding-top:10px}@media print{body{margin:0}}</style></head><body>
<header><img src="${LOGO}" width="84" height="84" alt=""><div><h1>Guia de pagamento parcelado</h1><div class="muted">${esc(cfgEsc.razao || "Moutta & Dinelis Advogados Associados")}${cfgEsc.cnpj ? " · CNPJ " + esc(cfgEsc.cnpj) : ""}</div><div class="muted">Nº ${esc(g.numero)} · emitida em ${esc(new Date().toLocaleDateString("pt-BR"))}</div></div></header>
<div class="meta"><div><b>${g.tipo === "receita" ? "Cliente" : "Referente a"}:</b> ${esc(cliente?.nome || "—")}</div><div><b>CPF/CNPJ:</b> ${esc(cliente?.documento || "—")}</div><div><b>Descrição:</b> ${esc(g.descricao)}</div><div><b>Processo:</b> ${esc(g.processo || "—")}</div><div><b>Valor total:</b> <span class="tot">${esc(brl(g.valorTotal))}</span></div><div><b>Forma:</b> ${esc(g.forma || "—")}</div></div>
<h2>Parcelas</h2><table><thead><tr><th>Parcela</th><th>Vencimento</th><th style="text-align:right">Valor</th><th>Situação</th></tr></thead><tbody>${linhas}</tbody></table>
${cfgEsc.pix ? `<h2>Dados para pagamento</h2><div><b>Chave PIX:</b> ${esc(cfgEsc.pix)}</div>` : ""}${cfgEsc.banco ? `<div><b>Dados bancários:</b> ${esc(cfgEsc.banco)}</div>` : ""}
${g.obs ? `<h2>Observações</h2><div>${esc(g.obs)}</div>` : ""}
<footer>${esc(cfgEsc.endereco || "")}${cfgEsc.telefone ? " · " + esc(cfgEsc.telefone) : ""}${cfgEsc.email ? " · " + esc(cfgEsc.email) : ""}</footer></body></html>`;
}
function guiaTexto(g, parcelas, cliente, cfg) {
  const linhas = parcelas.map(p => `${p.parcelaRotulo === "Entrada" ? "Entrada" : "Parcela " + p.parcelaRotulo}: ${dataBR(p.vencimento)} — ${brl(p.valor)}${p.status === "pago" ? " (paga)" : ""}`).join("\n");
  return `${cfg.razao || "Moutta & Dinelis Advogados Associados"}\nGuia ${g.numero}\n${g.descricao}\n${cliente ? "Cliente: " + cliente.nome + "\n" : ""}${g.processo ? "Processo: " + g.processo + "\n" : ""}Valor total: ${brl(g.valorTotal)}\n\n${linhas}${cfg.pix ? "\n\nChave PIX: " + cfg.pix : ""}${g.obs ? "\n\n" + g.obs : ""}`;
}
function GuiaDetalhe({ guiaId, onBack }) {
  const { db, downloads } = useCap();
  const { me, guiasMap, lancamentos, clientesMap, acoes, config } = useData();
  const g = guiasMap[guiaId];
  const [msg, setMsg] = useState(""); const [confirm, setConfirm] = useState(false);
  const pode = PAPEIS[me.papel]?.pode;
  if (!g) return <div><button className="back" onClick={onBack}><Icon name="arrowLeft" size={16} />Voltar</button><Empty>Guia não encontrada.</Empty></div>;
  const parcelas = lancamentos.filter(l => l.guiaId === guiaId).sort((a, b) => (a.parcelaNumero || 0) - (b.parcelaNumero || 0));
  const pagas = parcelas.filter(p => p.status === "pago");
  const recebido = pagas.reduce((s, p) => s + (p.valorPago ?? p.valor), 0);
  const abertas = parcelas.filter(p => ["pendente", "vencido"].includes(statusOf(p)));
  const saldo = abertas.reduce((s, p) => s + p.valor, 0);
  const vencidas = parcelas.filter(p => statusOf(p) === "vencido");
  const cliente = clientesMap[g.clienteId];
  const pct = parcelas.length ? Math.round(pagas.length / parcelas.length * 100) : 0;
  async function baixar() {
    if (!downloads) return setMsg("Download indisponível nesta visualização. Use “Copiar texto”.");
    try { await downloads.save({ filename: `${g.numero}.html`, data: new Blob([guiaHTML(g, parcelas, cliente, config)], { type: "text/html" }) }); setMsg("Guia baixada. Abra o arquivo e imprima ou salve em PDF."); }
    catch (e) { setMsg("O download foi cancelado."); }
  }
  async function copiar() {
    try { await navigator.clipboard.writeText(guiaTexto(g, parcelas, cliente, config)); setMsg("Texto da guia copiado. Cole no WhatsApp ou e-mail do cliente."); }
    catch (e) { setMsg("Não foi possível copiar."); }
  }
  async function cancelarGuia() {
    for (const p of abertas) await db.doc("lancamentos/" + p.id).update({ status: "cancelado", atualizadoPor: me.nome, atualizadoEm: Date.now() });
    await db.doc("guias/" + guiaId).update({ status: "cancelada", canceladaPor: me.nome, canceladaEm: Date.now() });
    setConfirm(false);
  }
  return (
    <div className="stack-v">
      <button className="back" onClick={onBack}><Icon name="arrowLeft" size={16} />Guias</button>
      <div className="page-head">
        <div><div className="tiny muted mono">{g.numero}</div><h1>{g.descricao}</h1><div className="page-sub">{cliente?.nome || "Sem cliente"}{g.processo ? " · Processo " + g.processo : ""} · {g.tipo === "receita" ? "a receber" : "a pagar"}</div></div>
        <div className="btn-row">
          {g.tipo === "receita" && abertas.length > 0 && <Button variant="outline" icon="pix" onClick={() => acoes.pix([abertas[0]])}>PIX da próxima parcela</Button>}
          <Button variant="outline" icon="copy" onClick={copiar}>Copiar texto</Button>
          <Button icon="download" onClick={baixar}>Baixar guia</Button>
        </div>
      </div>
      {msg && <div className="note">{msg}</div>}
      {g.status === "cancelada" && <div className="note neg">Guia cancelada{g.canceladaPor ? " por " + g.canceladaPor : ""}. As parcelas em aberto foram canceladas.</div>}
      <div className="grid-stats">
        <Stat label="Valor da guia" value={brl(g.valorTotal)} sub={`${parcelas.length} ${parcelas.length === 1 ? "parcela" : "parcelas"} · ${PERIODOS[g.periodicidade] || ""}`} />
        <Stat label={g.tipo === "receita" ? "Já recebido" : "Já pago"} value={brl(recebido)} tone="pos" sub={`${pagas.length} de ${parcelas.length} parcelas`} />
        <Stat label="Saldo em aberto" value={brl(saldo)} />
        <Stat label="Em atraso" value={brl(vencidas.reduce((s, p) => s + p.valor, 0))} tone={vencidas.length ? "neg" : ""} sub={vencidas.length ? `${vencidas.length} parcela(s)` : "Nenhuma"} />
      </div>
      <Card>
        <div className="progress-head"><span>Andamento do parcelamento</span><b>{pct}%</b></div>
        <div className="progress"><div style={{ width: pct + "%" }} /></div>
        <div className="parc-chips">
          {parcelas.map(p => <span key={p.id} className={cx("chip", "c-" + statusOf(p))} title={`${p.parcelaRotulo} · ${dataBR(p.vencimento)} · ${brl(p.valor)}`}>{p.parcelaRotulo === "Entrada" ? "E" : p.parcelaNumero}</span>)}
        </div>
      </Card>
      <TabelaLancamentos lista={parcelas} />
      {g.obs && <Card><div className="section-title">Observações</div><div>{g.obs}</div></Card>}
      {pode && g.status !== "cancelada" && abertas.length > 0 && (
        <div>{!confirm ? <Button variant="danger" small onClick={() => setConfirm(true)}>Cancelar guia</Button> : <span className="btn-row"><span className="small">Cancelar as {abertas.length} parcelas em aberto?</span><Button variant="danger" small onClick={cancelarGuia}>Sim, cancelar</Button><Button variant="outline" small onClick={() => setConfirm(false)}>Não</Button></span>}</div>
      )}
    </div>
  );
}
function GuiasView({ search, setSearch, abrirGuia }) {
  const { me, guias, lancamentos, clientesMap, acoes } = useData();
  const pode = PAPEIS[me.papel]?.pode;
  const [fStatus, setFStatus] = useState("ativa");
  const [fTipo, setFTipo] = useState("");
  const resumo = useMemo(() => {
    const m = {};
    lancamentos.forEach(l => {
      if (!l.guiaId) return;
      const r = m[l.guiaId] || (m[l.guiaId] = { total: 0, pagas: 0, pago: 0, aberto: 0, vencidas: 0, prox: null });
      r.total++;
      const st = statusOf(l);
      if (st === "pago") { r.pagas++; r.pago += l.valorPago ?? l.valor; }
      if (st === "pendente" || st === "vencido") { r.aberto += l.valor; if (!r.prox || l.vencimento < r.prox.vencimento) r.prox = l; }
      if (st === "vencido") r.vencidas++;
    });
    return m;
  }, [lancamentos]);
  const lista = guias.filter(g => {
    const r = resumo[g.id] || {};
    const quitada = g.status !== "cancelada" && r.total > 0 && r.pagas === r.total;
    const st = g.status === "cancelada" ? "cancelada" : quitada ? "quitada" : "ativa";
    if (fStatus && st !== fStatus) return false;
    if (fTipo && g.tipo !== fTipo) return false;
    if (search && !`${g.numero} ${g.descricao} ${clientesMap[g.clienteId]?.nome || ""} ${g.processo || ""}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }).sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0));
  const ativas = guias.filter(g => g.status !== "cancelada");
  const aReceber = ativas.filter(g => g.tipo === "receita").reduce((s, g) => s + (resumo[g.id]?.aberto || 0), 0);
  const aPagar = ativas.filter(g => g.tipo === "despesa").reduce((s, g) => s + (resumo[g.id]?.aberto || 0), 0);
  const emAtraso = ativas.filter(g => (resumo[g.id]?.vencidas || 0) > 0).length;
  return (
    <div className="stack-v">
      <div className="page-head">
        <div><h1>Guias e parcelamentos</h1><div className="page-sub">Crie guias de honorários ou de pagamentos parcelados. Cada parcela vira um lançamento com vencimento próprio.</div></div>
        {pode && <Button icon="plus" onClick={() => acoes.novaGuia()}>Nova guia</Button>}
      </div>
      <div className="grid-stats">
        <Stat label="Guias ativas" value={ativas.length} />
        <Stat label="Saldo a receber em guias" value={brl(aReceber)} tone="pos" />
        <Stat label="Saldo a pagar em guias" value={brl(aPagar)} />
        <Stat label="Guias com parcela em atraso" value={emAtraso} tone={emAtraso ? "neg" : ""} />
      </div>
      <div className="toolbar">
        <div className="search-box"><Icon name="search" size={16} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar guia, cliente, processo…" aria-label="Buscar" /></div>
        <select className="fselect" value={fStatus} onChange={e => setFStatus(e.target.value)} aria-label="Situação"><option value="ativa">Ativas</option><option value="quitada">Quitadas</option><option value="cancelada">Canceladas</option><option value="">Todas</option></select>
        <select className="fselect" value={fTipo} onChange={e => setFTipo(e.target.value)} aria-label="Tipo"><option value="">A receber e a pagar</option><option value="receita">A receber</option><option value="despesa">A pagar</option></select>
      </div>
      <div className="guia-grid">
        {lista.map(g => {
          const r = resumo[g.id] || { total: 0, pagas: 0, aberto: 0, vencidas: 0 };
          const pct = r.total ? Math.round(r.pagas / r.total * 100) : 0;
          return (
            <Card key={g.id} className="guia-card" onClick={() => abrirGuia(g.id)}>
              <div className="gc-top"><span className="tiny mono muted">{g.numero}</span><span className={cx("tag", g.tipo === "receita" ? "tag-in" : "tag-out")}>{g.tipo === "receita" ? "A receber" : "A pagar"}</span></div>
              <div className="gc-title">{g.descricao}</div>
              <div className="small muted">{clientesMap[g.clienteId]?.nome || "Sem cliente"}</div>
              <div className="gc-val">{brl(g.valorTotal)}</div>
              <div className="progress"><div style={{ width: pct + "%" }} /></div>
              <div className="gc-foot">
                <span>{r.pagas}/{r.total} pagas</span>
                {g.status === "cancelada" ? <span className="muted">Cancelada</span> : r.vencidas > 0 ? <span className="neg">{r.vencidas} em atraso</span> : r.prox ? <span>Próx.: {dataBR(r.prox.vencimento)}</span> : <span className="pos">Quitada</span>}
              </div>
            </Card>
          );
        })}
      </div>
      {lista.length === 0 && <Card><Empty>Nenhuma guia por aqui. {pode && "Use “Nova guia” para parcelar honorários ou um pagamento."}</Empty></Card>}
    </div>
  );
}

/* ============================================================
   PAINEL
============================================================ */
function saldoContas(contas, lancamentos) {
  const m = {};
  contas.forEach(c => { m[c.id] = c.saldoInicial || 0; });
  lancamentos.forEach(l => {
    if (l.status !== "pago" || !l.contaId || !(l.contaId in m)) return;
    const c = contas.find(x => x.id === l.contaId);
    if (c && c.saldoData && l.pagoEm && l.pagoEm < c.saldoData) return;
    m[l.contaId] += (l.tipo === "receita" ? 1 : -1) * (l.valorPago ?? l.valor);
  });
  return m;
}
/* ============================================================
   DASHBOARD (PAINEL)
============================================================ */
function brlCurto(c) {
  const v = (c || 0) / 100, a = Math.abs(v), s = v < 0 ? "−" : "";
  if (a >= 1e6) return s + "R$ " + (a / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mi";
  if (a >= 1e3) return s + "R$ " + (a / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: a >= 1e4 ? 0 : 1 }) + " mil";
  return s + "R$ " + a.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
}
function useLargura(ref, padrao = 600) {
  const [w, setW] = useState(padrao);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(es => { const x = Math.round(es[0].contentRect.width); if (x > 0) setW(x); });
    ro.observe(ref.current); return () => ro.disconnect();
  }, []);
  return w;
}
function escalaBonita(max) {
  if (!(max > 0)) return [100000, 400000];
  const bruto = max / 4, mag = Math.pow(10, Math.floor(Math.log10(bruto))), n = bruto / mag;
  const passo = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
  return [passo, Math.ceil(max / passo) * passo];
}
function Dica({ x, y, w, children }) {
  if (x == null) return null;
  const esq = x > w - 200;
  return <div className="dica" style={{ left: esq ? undefined : x + 14, right: esq ? w - x + 14 : undefined, top: Math.max(0, y - 10) }}>{children}</div>;
}

/* Receitas x despesas ao longo dos meses: duas linhas, uma escala */
function LinhasChart({ data }) {
  const ref = useRef(null); const W = useLargura(ref); const H = 250;
  const [hov, setHov] = useState(null);
  const L = 62, R = 16, T = 14, B = 30, pw = Math.max(10, W - L - R), ph = H - T - B;
  const [passo, topo] = escalaBonita(Math.max(...data.flatMap(d => [d.rec, d.desp]), 0));
  const X = i => L + (data.length === 1 ? pw / 2 : i * pw / (data.length - 1));
  const Y = v => T + ph - (v / topo) * ph;
  const linha = k => data.map((d, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(d[k]).toFixed(1)}`).join("");
  const area = linha("rec") + `L${X(data.length - 1)},${T + ph}L${X(0)},${T + ph}Z`;
  const ticks = []; if (passo > 0) for (let v = 0; v <= topo + 1 && ticks.length < 12; v += passo) ticks.push(v);
  function mover(e) {
    const r = ref.current.getBoundingClientRect(); const px = e.clientX - r.left;
    let best = 0, bd = 1e9; data.forEach((_, i) => { const d = Math.abs(X(i) - px); if (d < bd) { bd = d; best = i; } });
    setHov(best);
  }
  const d = hov != null ? data[hov] : null;
  const ult = data.length - 1;
  return (
    <div className="viz">
      <div className="legend top"><span><i className="sw s-rec" />Receitas recebidas</span><span><i className="sw s-desp" />Despesas pagas</span></div>
      <div ref={ref} className="viz-plot" onMouseMove={mover} onMouseLeave={() => setHov(null)}>
        <svg width={W} height={H} role="img" aria-label="Receitas e despesas por mês">
          {ticks.map(v => <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className="grid-l" /><text x={L - 8} y={Y(v) + 4} textAnchor="end" className="ax">{brlCurto(v)}</text></g>)}
          {data.map((p, i) => (data.length <= 8 || i % 2 === ult % 2) && <text key={i} x={X(i)} y={H - 8} textAnchor="middle" className="ax">{p.label}</text>)}
          <path d={area} className="area-rec" />
          <path d={linha("desp")} className="ln s-desp-st" />
          <path d={linha("rec")} className="ln s-rec-st" />
          {hov != null && <line x1={X(hov)} x2={X(hov)} y1={T} y2={T + ph} className="cross" />}
          {hov != null && <><circle cx={X(hov)} cy={Y(d.desp)} r="5" className="dot s-desp-f" /><circle cx={X(hov)} cy={Y(d.rec)} r="5" className="dot s-rec-f" /></>}
          {hov == null && <circle cx={X(ult)} cy={Y(data[ult].rec)} r="4.5" className="dot s-rec-f" />}
        </svg>
        {d && <Dica x={X(hov)} y={Math.min(Y(d.rec), Y(d.desp))} w={W}>
          <div className="dica-t">{d.longo}</div>
          <div className="dica-r"><i className="sw s-rec" />Receitas<b>{brl(d.rec)}</b></div>
          <div className="dica-r"><i className="sw s-desp" />Despesas<b>{brl(d.desp)}</b></div>
          <div className="dica-r sep">Resultado<b className={d.rec - d.desp < 0 ? "neg" : "pos"}>{brl(d.rec - d.desp)}</b></div>
        </Dica>}
      </div>
    </div>
  );
}

/* Rosca: recebimento do mês por situação */
function Rosca({ partes, centro, sub }) {
  const [hov, setHov] = useState(null);
  const total = partes.reduce((s, p) => s + p.value, 0);
  const S = 180, r = 74, rr = 52, cxp = S / 2;
  let ang = -Math.PI / 2;
  const arcos = total > 0 ? partes.filter(p => p.value > 0).map(p => {
    const a0 = ang, a1 = ang + (p.value / total) * Math.PI * 2; ang = a1;
    const big = a1 - a0 > Math.PI ? 1 : 0;
    const pt = (rad, a) => `${cxp + rad * Math.cos(a)},${cxp + rad * Math.sin(a)}`;
    const full = p.value === total;
    const d = full ? `M${cxp - r},${cxp}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0M${cxp - rr},${cxp}a${rr},${rr} 0 1,1 ${2 * rr},0a${rr},${rr} 0 1,1 ${-2 * rr},0Z`
      : `M${pt(r, a0)}A${r},${r} 0 ${big},1 ${pt(r, a1)}L${pt(rr, a1)}A${rr},${rr} 0 ${big},0 ${pt(rr, a0)}Z`;
    return { ...p, d };
  }) : [];
  const h = hov != null ? partes.find(p => p.key === hov) : null;
  return (
    <div className="rosca">
      <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} role="img" aria-label="Recebimento do mês por situação">
        {total === 0 && <circle cx={cxp} cy={cxp} r={(r + rr) / 2} fill="none" stroke="var(--border)" strokeWidth={r - rr} />}
        {arcos.map(a => <path key={a.key} d={a.d} className={cx("arc", a.cls, hov && hov !== a.key && "fade")} onMouseEnter={() => setHov(a.key)} onMouseLeave={() => setHov(null)} />)}
        <text x={cxp} y={cxp - 2} textAnchor="middle" className="rosca-v">{h ? Math.round(h.value / total * 100) + "%" : centro}</text>
        <text x={cxp} y={cxp + 18} textAnchor="middle" className="rosca-s">{h ? h.label : sub}</text>
      </svg>
      <div className="rosca-leg">
        {partes.map(p => (
          <div key={p.key} className={cx("rosca-li", hov === p.key && "on")} onMouseEnter={() => setHov(p.key)} onMouseLeave={() => setHov(null)}>
            <i className={cx("sw", p.cls)} /><span className="rosca-lbl"><Icon name={p.icon} size={14} />{p.label}<span className="tiny muted"> · {p.n} {p.n === 1 ? "título" : "títulos"}</span></span><b className="tabnum">{brl(p.value)}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

function Faisca({ valores, cls = "s-rec-st" }) {
  const w = 72, h = 28, max = Math.max(...valores, 1), min = Math.min(...valores, 0);
  const pts = valores.map((v, i) => `${(i * w / Math.max(1, valores.length - 1)).toFixed(1)},${(h - 3 - (v - min) / (max - min || 1) * (h - 6)).toFixed(1)}`).join(" ");
  return <svg width={w} height={h} className="faisca" aria-hidden="true"><polyline points={pts} className={cx("ln", cls)} /></svg>;
}
function Variacao({ atual, anterior, inverso }) {
  if (!anterior) return <span className="tiny muted">sem base no mês anterior</span>;
  const p = Math.round((atual - anterior) / Math.abs(anterior) * 100);
  const bom = inverso ? p <= 0 : p >= 0;
  return <span className={cx("var-pill", bom ? "bom" : "ruim")}>{p >= 0 ? "▲" : "▼"} {Math.abs(p)}% <span className="muted">vs mês anterior</span></span>;
}
function Kpi({ label, value, extra, faisca, cls, icon }) {
  return (
    <Card className="kpi">
      <div className="kpi-top"><span className="kpi-ic"><Icon name={icon} size={16} /></span><span className="stat-label">{label}</span>{faisca && <Faisca valores={faisca.v} cls={faisca.cls} />}</div>
      <div className={cx("stat-value", cls)}>{value}</div>
      <div className="kpi-sub">{extra}</div>
    </Card>
  );
}
function BarrasH({ data, tone, vazio, onClick }) {
  const [hov, setHov] = useState(null);
  const max = Math.max(1, ...data.map(d => d.value)); const tot = data.reduce((s, d) => s + d.value, 0);
  if (!data.length) return <Empty>{vazio || "Sem movimentos no período."}</Empty>;
  return (
    <div className="hbars">
      {data.map((d, i) => (
        <div key={i} className={cx("hbar", onClick && "clic")} onMouseEnter={() => setHov(i)} onMouseLeave={() => setHov(null)} onClick={onClick ? () => onClick(d) : undefined} title={`${d.name}: ${brl(d.value)} (${Math.round(d.value / (tot || 1) * 100)}%)`}>
          <div className="hbar-top"><span>{d.name}{d.nota && <span className="tiny muted"> · {d.nota}</span>}</span><b className="tabnum">{hov === i ? Math.round(d.value / (tot || 1) * 100) + "% · " : ""}{brl(d.value)}</b></div>
          <div className="hbar-track"><div className={cx("hbar-fill", tone)} style={{ width: (d.value / max * 100) + "%" }} /></div>
        </div>
      ))}
    </div>
  );
}

function PainelView({ go }) {
  const { me, lancamentos, contas, clientesMap, guias, acoes } = useData();
  const [janela, setJanela] = useState(6);
  const hoje = hojeISO(); const mes = mesKey(hoje); const mesAnt = mesKey(addMeses(hoje.slice(0, 8) + "01", -1));
  const v = l => l.valorPago ?? l.valor;
  const saldos = saldoContas(contas, lancamentos);
  const saldoTotal = Object.values(saldos).reduce((a, b) => a + b, 0);
  const pagos = lancamentos.filter(l => l.status === "pago");
  const somaMes = (tipo, k) => pagos.filter(l => l.tipo === tipo && mesKey(l.pagoEm) === k).reduce((s, l) => s + v(l), 0);
  const recMes = somaMes("receita", mes), despMes = somaMes("despesa", mes);
  const recAnt = somaMes("receita", mesAnt), despAnt = somaMes("despesa", mesAnt);
  const abertos = lancamentos.filter(l => ["pendente", "vencido"].includes(statusOf(l)));
  const aReceber = abertos.filter(l => l.tipo === "receita").reduce((s, l) => s + l.valor, 0);
  const inadList = abertos.filter(l => l.tipo === "receita" && statusOf(l) === "vencido");
  const inad = inadList.reduce((s, l) => s + l.valor, 0);
  const aPagar = abertos.filter(l => l.tipo === "despesa").reduce((s, l) => s + l.valor, 0);
  const pagarVenc = abertos.filter(l => l.tipo === "despesa" && statusOf(l) === "vencido").reduce((s, l) => s + l.valor, 0);
  const serie = [];
  for (let k = janela - 1; k >= 0; k--) {
    const ini = addMeses(hoje.slice(0, 8) + "01", -k); const key = mesKey(ini); const m = +key.slice(5) - 1;
    const fim = key + "-31";
    serie.push({ key, label: MESES[m], longo: `${MESES_LONGOS[m]} de ${key.slice(0, 4)}`, rec: somaMes("receita", key), desp: somaMes("despesa", key),
      saldo: Object.values(saldoContas(contas, lancamentos.filter(l => l.status !== "pago" || (l.pagoEm || "") <= fim))).reduce((a, b) => a + b, 0) });
  }
  // recebimento do mês: receitas com vencimento (ou competência) neste mês
  const doMes = lancamentos.filter(l => l.tipo === "receita" && l.status !== "cancelado" && (mesKey(l.vencimento) === mes || l.competencia === mes));
  const grupo = st => doMes.filter(l => statusOf(l) === st);
  const pRec = grupo("pago"), pPend = grupo("pendente"), pVenc = grupo("vencido");
  const sum = a => a.reduce((s, l) => s + (statusOf(l) === "pago" ? v(l) : l.valor), 0);
  const totMes = sum(doMes);
  const partes = [
    { key: "pago", label: "Recebido", value: sum(pRec), n: pRec.length, cls: "st-good", icon: "check" },
    { key: "pendente", label: "A vencer", value: sum(pPend), n: pPend.length, cls: "st-warn", icon: "bell" },
    { key: "vencido", label: "Atrasado", value: sum(pVenc), n: pVenc.length, cls: "st-crit", icon: "alert" },
  ];
  const porCat = {};
  pagos.filter(l => l.tipo === "despesa" && mesKey(l.pagoEm) === mes).forEach(l => { porCat[l.categoria] = (porCat[l.categoria] || 0) + v(l); });
  const catData = Object.entries(porCat).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 6);
  const desde = addMeses(hoje.slice(0, 8) + "01", -11);
  const porCli = {}; pagos.filter(l => l.tipo === "receita" && l.clienteId && l.pagoEm >= desde).forEach(l => { porCli[l.clienteId] = (porCli[l.clienteId] || 0) + v(l); });
  const topCli = Object.entries(porCli).map(([id, value]) => ({ id, name: clientesMap[id]?.nome || "—", value })).sort((a, b) => b.value - a.value).slice(0, 6);
  const faixas = [["Até 30 dias", 0, 30], ["31 a 60 dias", 31, 60], ["61 a 90 dias", 61, 90], ["Mais de 90 dias", 91, 1e9]].map(([name, a, b]) => {
    const it = inadList.filter(l => { const d = -diffDias(l.vencimento); return d >= a && d <= b; });
    return { name, value: it.reduce((s, l) => s + l.valor, 0), nota: it.length + (it.length === 1 ? " título" : " títulos") };
  }).filter(f => f.value > 0);
  const lim = addDias(hoje, 30);
  const prox30 = abertos.filter(l => l.vencimento <= lim);
  const ent30 = prox30.filter(l => l.tipo === "receita").reduce((s, l) => s + l.valor, 0), sai30 = prox30.filter(l => l.tipo === "despesa").reduce((s, l) => s + l.valor, 0);
  const proximos = abertos.slice().sort((a, b) => a.vencimento.localeCompare(b.vencimento)).slice(0, 7);
  const resultado = recMes - despMes;
  const hora = new Date().getHours();
  const saud = hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
  const sal = serie.map(s => s.saldo); const salMin = Math.min(...sal), salMax = Math.max(...sal);
  const hp = sal.map((s, i) => `${(i * 300 / Math.max(1, sal.length - 1)).toFixed(1)},${(78 - (s - salMin) / ((salMax - salMin) || 1) * 66).toFixed(1)}`);
  const pctRec = totMes ? Math.round(sum(pRec) / totMes * 100) : 0;
  const ultimos = serie.slice(-6);
  return (
    <div className="stack-v dash">
      <div className="hero hero2">
        <div className="hero-txt">
          <div className="hero-hi">{saud}, {me.nome.split(" ")[0]} · {new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}</div>
          <div className="hero-lbl">Saldo em contas</div>
          <div className="hero-val">{brl(saldoTotal)}</div>
          <div className="hero-sub">Resultado de {MESES_LONGOS[new Date().getMonth()]}: <b className={resultado >= 0 ? "pos-l" : "neg-l"}>{brl(resultado)}</b></div>
          {PAPEIS[me.papel]?.pode && (
            <div className="btn-row" style={{ marginTop: 18 }}>
              <Button icon="plus" onClick={() => acoes.novo("receita")}>Receita</Button>
              <Button variant="dark" icon="plus" onClick={() => acoes.novo("despesa")}>Despesa</Button>
              <Button variant="dark" icon="guia" onClick={() => acoes.novaGuia()}>Nova guia</Button>
            </div>
          )}
        </div>
        <div className="hero-graf" aria-label={`Evolução do saldo nos últimos ${janela} meses`}>
          <div className="hero-graf-t"><span>Evolução do saldo</span><span>{janela} meses</span></div>
          <svg viewBox="0 0 300 84" preserveAspectRatio="none" className="hero-svg" aria-hidden="true">
            <defs><linearGradient id="gsal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#D4B36A" stopOpacity=".45" /><stop offset="1" stopColor="#D4B36A" stopOpacity="0" /></linearGradient></defs>
            <path d={`M${hp.join("L")}L300,84L0,84Z`} fill="url(#gsal)" />
            <polyline points={hp.join(" ")} fill="none" stroke="#E3C887" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
          <div className="hero-graf-a"><span>{serie[0].label}</span><span>{brlCurto(salMin)} a {brlCurto(salMax)}</span><span>{serie[serie.length - 1].label}</span></div>
        </div>
      </div>

      <div className="grid-kpi">
        <Kpi icon="in" label="Recebido no mês" value={brl(recMes)} cls="pos" faisca={{ v: ultimos.map(s => s.rec), cls: "s-rec-st" }} extra={<Variacao atual={recMes} anterior={recAnt} />} />
        <Kpi icon="out" label="Pago no mês" value={brl(despMes)} faisca={{ v: ultimos.map(s => s.desp), cls: "s-desp-st" }} extra={<Variacao atual={despMes} anterior={despAnt} inverso />} />
        <Kpi icon="users" label="A receber em aberto" value={brl(aReceber)} extra={inad > 0 ? <span className="neg">{brl(inad)} atrasado · {aReceber ? Math.round(inad / aReceber * 100) : 0}% do total</span> : <span className="muted">Nada atrasado</span>} />
        <Kpi icon="flow" label="Próximos 30 dias" value={brl(ent30 - sai30)} cls={ent30 - sai30 < 0 ? "neg" : ""} extra={<span className="muted">+{brl(ent30)} a receber · −{brl(sai30)} a pagar{pagarVenc > 0 ? <> · <span className="neg">{brl(pagarVenc)} a pagar vencido</span></> : ""}</span>} />
      </div>

      <div className="grid-dash">
        <Card>
          <div className="card-row">
            <div className="section-title" style={{ margin: 0 }}>Receitas e despesas</div>
            <div className="seg" role="group" aria-label="Período">{[6, 12].map(n => <button key={n} className={cx(janela === n && "on")} onClick={() => setJanela(n)}>{n} meses</button>)}</div>
          </div>
          <LinhasChart data={serie} />
        </Card>
        <Card>
          <div className="section-title">Recebimento de {MESES_LONGOS[new Date().getMonth()]}</div>
          <Rosca partes={partes} centro={pctRec + "%"} sub="recebido" />
          <div className="tiny muted center">Total do mês: {brl(totMes)}</div>
          <button className="link-btn" style={{ marginTop: 8 }} onClick={() => go("honorarios")}>Ver cobranças do mês</button>
        </Card>
      </div>

      <div className="grid-3">
        <Card><div className="section-title">Despesas do mês por categoria</div><BarrasH data={catData} tone="desp" vazio="Nenhuma despesa paga neste mês." /></Card>
        <Card><div className="section-title">Clientes que mais pagaram (12 meses)</div><BarrasH data={topCli} tone="gold" vazio="Nenhum recebimento nos últimos 12 meses." /></Card>
        <Card>
          <div className="section-title">Atrasos por tempo</div>
          <BarrasH data={faixas} tone="neg" vazio="Nenhum honorário atrasado." />
          {inad > 0 && <button className="link-btn" style={{ marginTop: 8 }} onClick={() => go("cobranca")}>Cobrar atrasados</button>}
        </Card>
      </div>

      <div className="grid-2">
        <Card style={{ padding: 0 }}>
          <div className="card-head"><div className="section-title" style={{ margin: 0 }}>Próximos vencimentos</div><button className="link-btn" onClick={() => go("fluxo")}>Ver fluxo de caixa</button></div>
          {proximos.length === 0 && <Empty>Nenhuma conta em aberto.</Empty>}
          {proximos.map(l => {
            const st = statusOf(l);
            return (
              <button key={l.id} className="venc-row" onClick={() => acoes.abrir(l)}>
                <span className={cx("venc-date", st === "vencido" && "neg")}>{dataBR(l.vencimento).slice(0, 5)}</span>
                <span className="venc-desc"><span className="strong">{l.descricao}</span><span className="tiny muted">{clientesMap[l.clienteId]?.nome || l.categoria}{st === "vencido" ? " · atrasado" : ""}</span></span>
                <span className={cx("tabnum strong", l.tipo === "receita" ? "pos" : "")}>{l.tipo === "receita" ? "+" : "−"}{brl(l.valor)}</span>
              </button>
            );
          })}
        </Card>
        <Card style={{ padding: 0 }}>
          <div className="card-head"><div className="section-title" style={{ margin: 0 }}>Saldo por conta</div><button className="link-btn" onClick={() => go("contas")}>Gerenciar</button></div>
          {contas.length === 0 && <Empty>Cadastre uma conta bancária.</Empty>}
          {contas.map(c => <div key={c.id} className="venc-row static"><span className="venc-desc"><span className="strong">{c.nome}</span><span className="tiny muted">{c.banco || "—"}</span></span><span className={cx("tabnum strong", saldos[c.id] < 0 && "neg")}>{brl(saldos[c.id])}</span></div>)}
          <div className="venc-row static total"><span className="venc-desc strong">Guias ativas</span><button className="link-btn" onClick={() => go("guias")}>{(n => n + (n === 1 ? " guia" : " guias"))(guias.filter(g => g.status !== "cancelada").length)}</button></div>
        </Card>
      </div>
    </div>
  );
}

/* ============================================================
   CONTROLE FINANCEIRO POR CLIENTE (EXTRATO PARA IMPRIMIR)
============================================================ */
const SIT_EXT = { pago: "Pago", pendente: "A vencer", vencido: "Atrasado", cancelado: "Cancelado" };
function extratoDoCliente(cliente, lancamentos, f) {
  const itens = lancamentos.filter(l => l.tipo === "receita" && l.clienteId === cliente.id && l.status !== "cancelado")
    .filter(l => (!f.de || l.vencimento >= f.de) && (!f.ate || l.vencimento <= f.ate))
    .filter(l => !f.sit || f.sit === "todas" || (f.sit === "aberto" ? ["pendente", "vencido"].includes(statusOf(l)) : statusOf(l) === f.sit))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const tot = { lancado: 0, recebido: 0, aberto: 0, atrasado: 0 };
  itens.forEach(l => { const st = statusOf(l); tot.lancado += l.valor; if (st === "pago") tot.recebido += l.valorPago ?? l.valor; else { tot.aberto += l.valor; if (st === "vencido") tot.atrasado += l.valor; } });
  return { cliente, itens, tot };
}
function descExt(l) { return l.descricao + (l.guiaNumero ? ` · guia ${l.guiaNumero}` : "") + (l.parcelaRotulo ? ` (${l.parcelaRotulo})` : ""); }
function periodoTxt(f) { return f.de && f.ate ? `${dataBR(f.de)} a ${dataBR(f.ate)}` : f.de ? `a partir de ${dataBR(f.de)}` : f.ate ? `até ${dataBR(f.ate)}` : "todo o histórico"; }

async function pdfExtratos(downloads, extratos, guias, cfg, f, filename, imprimir) {
  await loadLib("jspdf");
  const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
  const W = 210, M = 14; const logo = await logoPng();
  const emitido = new Date().toLocaleDateString("pt-BR");
  const cab = () => {
    doc.setFillColor(10, 10, 11); doc.rect(0, 0, W, 26, "F");
    if (logo) doc.addImage(logo, "PNG", M, 4, 18, 18);
    doc.setTextColor(241, 227, 188); doc.setFont("times", "bold"); doc.setFontSize(15); doc.text(cfg.razao || "Moutta & Dinelis Advogados Associados", M + 22, 12);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(201, 165, 92); doc.text("Extrato financeiro do cliente" + (cfg.cnpj ? " · CNPJ " + cfg.cnpj : ""), M + 22, 18);
    doc.setTextColor(17, 17, 17);
  };
  const cols = [M, M + 21, M + 99, M + 119, M + 143, M + 164];
  const heads = ["Vencimento", "Descrição", "Competência", "Valor", "Pago em", "Situação"];
  const thead = y => { doc.setFillColor(17, 17, 17); doc.rect(M, y - 4.2, W - 2 * M, 6.2, "F"); doc.setTextColor(227, 200, 135); doc.setFont("helvetica", "bold"); doc.setFontSize(8.3); heads.forEach((h, i) => doc.text(h, cols[i] + 1, y)); doc.setTextColor(17, 17, 17); doc.setFont("helvetica", "normal"); return y + 6.5; };
  extratos.forEach((ex, n) => {
    if (n) doc.addPage();
    cab(); let y = 36; const c = ex.cliente;
    doc.setFont("times", "bold"); doc.setFontSize(17); doc.text(c.nome, M, y); y += 6;
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(90, 85, 76);
    const info = [c.documento && "CPF/CNPJ " + c.documento, c.telefone, c.email, c.honorarioMensal ? `Honorário mensal ${brl(c.honorarioMensal)} (dia ${c.diaVencimento || 10})` : ""].filter(Boolean).join("  ·  ");
    if (info) { doc.text(doc.splitTextToSize(info, W - 2 * M), M, y); y += 5; }
    doc.text(`Período: ${periodoTxt(f)}  ·  Emitido em ${emitido}`, M, y); y += 7; doc.setTextColor(17, 17, 17);
    const caixas = [["Total lançado", ex.tot.lancado, [17, 17, 17]], ["Recebido", ex.tot.recebido, [45, 122, 82]], ["Em aberto", ex.tot.aberto, [154, 118, 49]], ["Atrasado", ex.tot.atrasado, [179, 38, 30]]];
    const bw = (W - 2 * M - 9) / 4;
    caixas.forEach(([lbl, val, cor], i) => {
      const x = M + i * (bw + 3); doc.setDrawColor(228, 223, 213); doc.setFillColor(248, 246, 241); doc.roundedRect(x, y, bw, 16, 2, 2, "FD");
      doc.setFontSize(8); doc.setTextColor(107, 102, 92); doc.text(lbl, x + 3, y + 5.5);
      doc.setFont("helvetica", "bold"); doc.setFontSize(11.5); doc.setTextColor(...cor); doc.text(brl(val), x + 3, y + 12.5); doc.setFont("helvetica", "normal");
    });
    doc.setTextColor(17, 17, 17); y += 24;
    y = thead(y); doc.setFontSize(8.3);
    if (!ex.itens.length) { doc.text("Nenhum lançamento no período.", M + 1, y); y += 6; }
    ex.itens.forEach(l => {
      const st = statusOf(l); const desc = doc.splitTextToSize(descExt(l), 75);
      const alt = Math.max(1, Math.min(2, desc.length)) * 4 + 2.2;
      if (y + alt > 280) { doc.addPage(); cab(); y = 36; y = thead(y); doc.setFontSize(8.3); }
      doc.text(dataBR(l.vencimento), cols[0] + 1, y); doc.text(desc.slice(0, 2), cols[1] + 1, y);
      doc.text(compDe(l).split("-").reverse().join("/"), cols[2] + 1, y);
      doc.text(brl(l.valor), cols[3] + 1, y);
      doc.text(st === "pago" ? dataBR(l.pagoEm) + (l.valorPago != null && l.valorPago !== l.valor ? "\n" + brl(l.valorPago) : "") : "—", cols[4] + 1, y);
      doc.setTextColor(...(st === "pago" ? [45, 122, 82] : st === "vencido" ? [179, 38, 30] : [154, 118, 49])); doc.setFont("helvetica", "bold"); doc.text(SIT_EXT[st], cols[5] + 1, y); doc.setFont("helvetica", "normal"); doc.setTextColor(17, 17, 17);
      doc.setDrawColor(228, 223, 213); doc.line(M, y + alt - 4, W - M, y + alt - 4); y += alt;
    });
    const gs = guias.filter(g => g.clienteId === c.id && g.status !== "cancelada");
    if (gs.length) {
      if (y > 255) { doc.addPage(); cab(); y = 36; }
      y += 4; doc.setFont("times", "bold"); doc.setFontSize(12.5); doc.text("Guias e parcelamentos", M, y); y += 6; doc.setFont("helvetica", "normal"); doc.setFontSize(8.8);
      gs.forEach(g => { if (y > 282) { doc.addPage(); cab(); y = 36; } doc.text(`${g.numero} · ${doc.splitTextToSize(g.descricao, 110)[0]}`, M + 1, y); doc.text(`${brl(g.valorTotal)} · ${g.parcelas || ""}${g.parcelas ? " parcelas" : ""}`, W - M, y, { align: "right" }); y += 5.5; });
    }
    if (cfg.pix || cfg.banco) { if (y > 268) { doc.addPage(); cab(); y = 36; } y += 6; doc.setFontSize(8.8); doc.setTextColor(90, 85, 76); if (cfg.pix) { doc.text("Chave PIX: " + cfg.pix, M, y); y += 5; } if (cfg.banco) doc.text("Dados bancários: " + cfg.banco, M, y); doc.setTextColor(17, 17, 17); }
  });
  const np = doc.getNumberOfPages();
  for (let i = 1; i <= np; i++) { doc.setPage(i); doc.setFontSize(7.8); doc.setTextColor(140, 134, 122); doc.text([cfg.endereco, cfg.telefone, cfg.email].filter(Boolean).join(" · ") || (cfg.razao || "Moutta & Dinelis Advogados Associados"), M, 291); doc.text(`Página ${i} de ${np}`, W - M, 291, { align: "right" }); }
  if (imprimir) {
    doc.autoPrint();
    const url = URL.createObjectURL(doc.output("blob"));
    const fr = document.createElement("iframe"); fr.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0"; fr.src = url; document.body.appendChild(fr);
    const ok = await new Promise(res => { fr.onload = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); res(true); } catch (e) { res(false); } }; setTimeout(() => res(false), 6000); });
    setTimeout(() => { fr.remove(); URL.revokeObjectURL(url); }, 60000);
    if (ok) return "impresso";
  }
  await salvarArquivo(downloads, filename, doc.output("blob"));
  return imprimir ? "baixado" : "ok";
}
async function xlsxExtratos(downloads, extratos, f, filename) {
  const cab = ["Cliente", "CPF/CNPJ", "Vencimento", "Descrição", "Guia", "Parcela", "Competência", "Valor (R$)", "Situação", "Pago em", "Valor pago (R$)", "Forma"];
  const resumo = [["Cliente", "CPF/CNPJ", "Total lançado (R$)", "Recebido (R$)", "Em aberto (R$)", "Atrasado (R$)", "Títulos"], ...extratos.map(ex => [ex.cliente.nome, ex.cliente.documento || "", ex.tot.lancado / 100, ex.tot.recebido / 100, ex.tot.aberto / 100, ex.tot.atrasado / 100, ex.itens.length])];
  const linha = (ex, l) => { const st = statusOf(l); return [ex.cliente.nome, ex.cliente.documento || "", dataBR(l.vencimento), l.descricao, l.guiaNumero || "", l.parcelaRotulo || "", compDe(l), l.valor / 100, SIT_EXT[st], l.pagoEm && st === "pago" ? dataBR(l.pagoEm) : "", st === "pago" ? (l.valorPago ?? l.valor) / 100 : "", l.forma || ""]; };
  const abas = extratos.length === 1
    ? [{ nome: "Extrato", linhas: [cab, ...extratos[0].itens.map(l => linha(extratos[0], l))] }, { nome: "Resumo", linhas: resumo }]
    : [{ nome: "Resumo por cliente", linhas: resumo }, { nome: "Lançamentos", linhas: [cab, ...extratos.flatMap(ex => ex.itens.map(l => linha(ex, l)))] }];
  await exportarXLSX(downloads, filename, abas);
}
function slugArq(s) { return norm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "cliente"; }

/* Botões de extrato usados na ficha do cliente */
function ExtratoBotoes({ cliente }) {
  const { downloads } = useCap();
  const { lancamentos, guias, config } = useData();
  const [busy, setBusy] = useState(""); const [msg, setMsg] = useState("");
  async function gerar(tipo) {
    setBusy(tipo); setMsg("");
    const f = {}; const ex = [extratoDoCliente(cliente, lancamentos, f)];
    const base = `extrato-${slugArq(cliente.nome)}-${hojeISO()}`;
    try {
      if (tipo === "xlsx") await xlsxExtratos(downloads, ex, f, base + ".xlsx");
      else { const r = await pdfExtratos(downloads, ex, guias, config || {}, f, base + ".pdf", tipo === "print"); if (r === "baixado") setMsg("A impressão direta não abriu aqui, então o PDF foi baixado para você imprimir."); }
    } catch (e) { setMsg("Não foi possível gerar o arquivo agora."); }
    setBusy("");
  }
  return (
    <div style={{ marginBottom: 14 }}>
      <div className="btn-row">
        <Button small variant="outline" icon="print" disabled={!!busy} onClick={() => gerar("print")}>{busy === "print" ? "Preparando…" : "Imprimir extrato"}</Button>
        <Button small variant="outline" icon="file" disabled={!!busy} onClick={() => gerar("pdf")}>Extrato em PDF</Button>
        <Button small variant="outline" icon="download" disabled={!!busy} onClick={() => gerar("xlsx")}>Extrato em Excel</Button>
      </div>
      {msg && <div className="note" style={{ marginTop: 8 }}>{msg}</div>}
    </div>
  );
}

/* Card em Relatórios: controle financeiro de cada cliente */
function ControleClientesCard() {
  const { downloads } = useCap();
  const { clientes, lancamentos, guias, config } = useData();
  const ano = new Date().getFullYear();
  const [f, setF] = useState({ de: `${ano}-01-01`, ate: `${ano}-12-31`, sit: "todas" });
  const [quem, setQuem] = useState("todos"); const [so, setSo] = useState(true);
  const [busy, setBusy] = useState(""); const [msg, setMsg] = useState(""); const [ord, setOrd] = useState("nome");
  const todos = clientes.map(c => extratoDoCliente(c, lancamentos, f));
  const lista = todos.filter(ex => !so || ex.itens.length).sort((a, b) => ord === "nome" ? a.cliente.nome.localeCompare(b.cliente.nome) : b.tot[ord] - a.tot[ord]);
  const tot = lista.reduce((t, ex) => ({ lancado: t.lancado + ex.tot.lancado, recebido: t.recebido + ex.tot.recebido, aberto: t.aberto + ex.tot.aberto, atrasado: t.atrasado + ex.tot.atrasado }), { lancado: 0, recebido: 0, aberto: 0, atrasado: 0 });
  async function gerar(tipo, alvo) {
    const sel = alvo ? [alvo] : quem === "todos" ? lista : lista.filter(ex => ex.cliente.id === quem).concat(quem !== "todos" && !lista.some(ex => ex.cliente.id === quem) ? todos.filter(ex => ex.cliente.id === quem) : []);
    if (!sel.length) return setMsg("Nenhum cliente com lançamentos nesse filtro.");
    setBusy(tipo + (alvo ? alvo.cliente.id : "")); setMsg("");
    const base = sel.length === 1 ? `extrato-${slugArq(sel[0].cliente.nome)}` : `controle-financeiro-clientes`;
    const nome = `${base}-${f.de || "inicio"}-a-${f.ate || hojeISO()}`;
    try {
      if (tipo === "xlsx") { await xlsxExtratos(downloads, sel, f, nome + ".xlsx"); setMsg(sel.length > 1 ? `Excel com ${sel.length} clientes baixado: uma aba de resumo e uma com todos os lançamentos.` : "Excel baixado."); }
      else { const r = await pdfExtratos(downloads, sel, guias, config || {}, f, nome + ".pdf", tipo === "print"); setMsg(r === "baixado" ? "A impressão direta não abriu aqui, então o PDF foi baixado para você imprimir." : r === "ok" ? `PDF baixado, com ${sel.length === 1 ? "o extrato do cliente" : `uma página por cliente (${sel.length})`}.` : ""); }
    } catch (e) { setMsg("Não foi possível gerar o arquivo agora."); }
    setBusy("");
  }
  const th = (k, lbl) => <th className="r"><button className={cx("th-sort", ord === k && "on")} onClick={() => setOrd(k)}>{lbl}</button></th>;
  return (
    <Card style={{ padding: 0 }}>
      <div className="card-head wrap-head">
        <div><div className="section-title" style={{ margin: 0 }}>Controle financeiro por cliente</div><div className="tiny muted">Extrato de cada cliente com honorários, parcelas de guias, valores pagos, em aberto e atrasados. Imprima, baixe em PDF (uma página por cliente) ou em Excel.</div></div>
      </div>
      <div className="filtros-ext">
        <label className="mini-f"><span>Cliente</span><select className="fselect" value={quem} onChange={e => setQuem(e.target.value)}><option value="todos">Todos os clientes</option>{clientes.slice().sort((a, b) => a.nome.localeCompare(b.nome)).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
        <label className="mini-f"><span>Vencimento de</span><input type="date" className="finput" value={f.de} onChange={e => setF({ ...f, de: e.target.value })} /></label>
        <label className="mini-f"><span>até</span><input type="date" className="finput" value={f.ate} onChange={e => setF({ ...f, ate: e.target.value })} /></label>
        <label className="mini-f"><span>Situação</span><select className="fselect" value={f.sit} onChange={e => setF({ ...f, sit: e.target.value })}><option value="todas">Todas</option><option value="pago">Pagos</option><option value="aberto">Em aberto</option><option value="vencido">Atrasados</option><option value="pendente">A vencer</option></select></label>
        <label className="chk"><input type="checkbox" checked={so} onChange={e => setSo(e.target.checked)} /> Só clientes com lançamentos</label>
      </div>
      <div className="btn-row" style={{ padding: "0 18px 14px" }}>
        <Button small icon="print" disabled={!!busy} onClick={() => gerar("print")}>{busy === "print" ? "Preparando…" : "Imprimir"}</Button>
        <Button small variant="outline" icon="file" disabled={!!busy} onClick={() => gerar("pdf")}>{busy === "pdf" ? "Gerando…" : "Baixar PDF"}</Button>
        <Button small variant="outline" icon="download" disabled={!!busy} onClick={() => gerar("xlsx")}>{busy === "xlsx" ? "Gerando…" : "Baixar Excel"}</Button>
        <span className="tiny muted">{quem === "todos" ? `${lista.length} ${lista.length === 1 ? "cliente" : "clientes"} no relatório` : "1 cliente"}</span>
      </div>
      {msg && <div className="note" style={{ margin: "0 18px 14px" }}>{msg}</div>}
      <div className="scroll">
        <table className="stack">
          <thead><tr><th><button className={cx("th-sort", ord === "nome" && "on")} onClick={() => setOrd("nome")}>Cliente</button></th>{th("lancado", "Lançado")}{th("recebido", "Recebido")}{th("aberto", "Em aberto")}{th("atrasado", "Atrasado")}<th className="r">Extrato</th></tr></thead>
          <tbody>
            {lista.map(ex => (
              <tr key={ex.cliente.id} className="static">
                <td><div className="strong">{ex.cliente.nome}</div><div className="tiny muted">{ex.itens.length} {ex.itens.length === 1 ? "título" : "títulos"}{ex.cliente.documento ? " · " + ex.cliente.documento : ""}</div></td>
                <td className="r tabnum">{brl(ex.tot.lancado)}</td>
                <td className="r tabnum pos">{brl(ex.tot.recebido)}</td>
                <td className="r tabnum">{brl(ex.tot.aberto)}</td>
                <td className={cx("r tabnum", ex.tot.atrasado > 0 && "neg strong")}>{brl(ex.tot.atrasado)}</td>
                <td className="r"><div className="btn-row" style={{ justifyContent: "flex-end", flexWrap: "nowrap" }}>
                  <button className="icon-btn" title="Imprimir extrato" aria-label={"Imprimir extrato de " + ex.cliente.nome} disabled={!!busy} onClick={() => gerar("print", ex)}><Icon name="print" size={16} /></button>
                  <button className="icon-btn" title="Extrato em PDF" aria-label={"PDF de " + ex.cliente.nome} disabled={!!busy} onClick={() => gerar("pdf", ex)}><Icon name="file" size={16} /></button>
                  <button className="icon-btn" title="Extrato em Excel" aria-label={"Excel de " + ex.cliente.nome} disabled={!!busy} onClick={() => gerar("xlsx", ex)}><Icon name="download" size={16} /></button>
                </div></td>
              </tr>
            ))}
            {lista.length > 0 && <tr className="static total"><td className="strong">Total</td><td className="r tabnum strong">{brl(tot.lancado)}</td><td className="r tabnum strong pos">{brl(tot.recebido)}</td><td className="r tabnum strong">{brl(tot.aberto)}</td><td className={cx("r tabnum strong", tot.atrasado > 0 && "neg")}>{brl(tot.atrasado)}</td><td /></tr>}
          </tbody>
        </table>
        {lista.length === 0 && <Empty>Nenhum cliente com lançamentos nesse filtro.</Empty>}
      </div>
    </Card>
  );
}

/* ============================================================
   FLUXO DE CAIXA
============================================================ */
function FluxoView() {
  const { lancamentos, contas, acoes } = useData();
  const [mes, setMes] = useState(mesKey(hojeISO()));
  const [modo, setModo] = useState("previsto");
  const ini = mes + "-01";
  const saldos = saldoContas(contas, lancamentos.filter(l => l.status === "pago" && l.pagoEm < ini));
  const saldoInicial = Object.values(saldos).reduce((a, b) => a + b, 0);
  const movs = [];
  lancamentos.forEach(l => {
    const st = statusOf(l);
    if (st === "pago" && mesKey(l.pagoEm) === mes) movs.push({ l, data: l.pagoEm, valor: l.valorPago ?? l.valor, real: true });
    else if (modo === "previsto" && (st === "pendente" || st === "vencido")) {
      const data = st === "vencido" && mesKey(hojeISO()) === mes ? hojeISO() : l.vencimento;
      if (mesKey(data) === mes) movs.push({ l, data, valor: l.valor, real: false });
    }
  });
  movs.sort((a, b) => a.data.localeCompare(b.data));
  const dias = {};
  movs.forEach(m => { (dias[m.data] = dias[m.data] || []).push(m); });
  let acc = saldoInicial;
  const linhas = Object.keys(dias).sort().map(d => {
    const ent = dias[d].filter(m => m.l.tipo === "receita").reduce((s, m) => s + m.valor, 0);
    const sai = dias[d].filter(m => m.l.tipo === "despesa").reduce((s, m) => s + m.valor, 0);
    acc += ent - sai;
    return { d, ent, sai, saldo: acc, itens: dias[d] };
  });
  const totEnt = linhas.reduce((s, x) => s + x.ent, 0), totSai = linhas.reduce((s, x) => s + x.sai, 0);
  const [aberto, setAberto] = useState(null);
  const minS = Math.min(saldoInicial, ...linhas.map(x => x.saldo)), maxS = Math.max(saldoInicial, ...linhas.map(x => x.saldo));
  const mudaMes = n => setMes(mesKey(addMeses(mes + "-01", n)));
  return (
    <div className="stack-v">
      <div className="page-head">
        <div><h1>Fluxo de caixa</h1><div className="page-sub">Entradas, saídas e saldo dia a dia. Contas vencidas em aberto aparecem na data de hoje.</div></div>
        <div className="btn-row">
          <button className="icon-btn" onClick={() => mudaMes(-1)} aria-label="Mês anterior">‹</button>
          <div className="month-lbl">{mesLabel(mes)}</div>
          <button className="icon-btn" onClick={() => mudaMes(1)} aria-label="Próximo mês">›</button>
        </div>
      </div>
      <div className="seg" style={{ maxWidth: 420 }}>
        <button className={cx(modo === "previsto" && "on")} onClick={() => setModo("previsto")}>Realizado + previsto</button>
        <button className={cx(modo === "realizado" && "on")} onClick={() => setModo("realizado")}>Somente realizado</button>
      </div>
      <div className="grid-stats">
        <Stat label="Saldo inicial do mês" value={brl(saldoInicial)} />
        <Stat label="Entradas" value={brl(totEnt)} tone="pos" />
        <Stat label="Saídas" value={brl(totSai)} />
        <Stat label="Saldo final" value={brl(saldoInicial + totEnt - totSai)} tone={saldoInicial + totEnt - totSai < 0 ? "neg" : ""} />
      </div>
      <Card style={{ padding: 0 }}>
        <table className="stack">
          <thead><tr><th>Dia</th><th className="r">Entradas</th><th className="r">Saídas</th><th className="r">Saldo</th><th>Evolução</th></tr></thead>
          <tbody>
            {linhas.map(x => (
              <React.Fragment key={x.d}>
                <tr onClick={() => setAberto(aberto === x.d ? null : x.d)}>
                  <td className="tabnum strong">{dataBR(x.d)}{x.d === hojeISO() && <span className="tiny gold-t"> · hoje</span>}</td>
                  <td className="r tabnum pos">{x.ent ? brl(x.ent) : "—"}</td>
                  <td className="r tabnum">{x.sai ? brl(x.sai) : "—"}</td>
                  <td className={cx("r tabnum strong", x.saldo < 0 && "neg")}>{brl(x.saldo)}</td>
                  <td><div className="spark"><div style={{ width: (maxS === minS ? 100 : (x.saldo - minS) / (maxS - minS) * 100) + "%" }} className={x.saldo < 0 ? "negbg" : ""} /></div></td>
                </tr>
                {aberto === x.d && x.itens.map((m, i) => (
                  <tr key={x.d + i} className="sub-row" onClick={() => acoes.abrir(m.l)}>
                    <td className="tiny muted">{m.real ? "realizado" : "previsto"}</td>
                    <td colSpan={2}>{m.l.descricao}</td>
                    <td className={cx("r tabnum", m.l.tipo === "receita" ? "pos" : "")}>{m.l.tipo === "receita" ? "+" : "−"}{brl(m.valor)}</td>
                    <td />
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
        {linhas.length === 0 && <Empty>Sem movimentos em {mesLabel(mes)}.</Empty>}
      </Card>
    </div>
  );
}

/* ============================================================
   CLIENTES
============================================================ */
function ClienteModal({ inicial, onClose }) {
  const { db } = useCap(); const { me } = useData();
  const [f, setF] = useState({ nome: inicial?.nome || "", documento: inicial?.documento || "", telefone: inicial?.telefone || "", email: inicial?.email || "", area: inicial?.area || "", obs: inicial?.obs || "" });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  async function salvar(e) {
    e.preventDefault(); if (!f.nome.trim()) return; setSaving(true);
    try {
      if (inicial?.id) await db.doc("clientes/" + inicial.id).update({ ...f, atualizadoEm: Date.now() });
      else await db.collection("clientes").add({ ...f, criadoEm: Date.now(), criadoPor: me.nome });
      onClose();
    } catch (err) { setSaving(false); }
  }
  return (
    <Modal title={inicial?.id ? "Editar cliente" : "Novo cliente"} onClose={onClose}>
      <form onSubmit={salvar}>
        <Field label="Nome ou razão social"><input value={f.nome} onChange={e => set("nome", e.target.value)} autoFocus /></Field>
        <div className="row2">
          <Field label="CPF ou CNPJ"><input value={f.documento} onChange={e => set("documento", e.target.value)} /></Field>
          <Field label="Área"><input value={f.area} onChange={e => set("area", e.target.value)} placeholder="Ex.: Previdenciário" /></Field>
        </div>
        <div className="row2">
          <Field label="Telefone"><input value={f.telefone} onChange={e => set("telefone", e.target.value)} /></Field>
          <Field label="E-mail"><input value={f.email} onChange={e => set("email", e.target.value)} /></Field>
        </div>
        <Field label="Observações"><textarea value={f.obs} onChange={e => set("obs", e.target.value)} /></Field>
        <div className="modal-actions"><Button variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" disabled={saving}>Salvar</Button></div>
      </form>
    </Modal>
  );
}
function ClientesView({ search, setSearch, abrirGuia }) {
  const { me, clientes, lancamentos, guias, acoes } = useData();
  const pode = PAPEIS[me.papel]?.pode;
  const [sel, setSel] = useState(null); const [edit, setEdit] = useState(null); const [imp, setImp] = useState(false);
  const stats = useMemo(() => {
    const m = {};
    lancamentos.forEach(l => {
      if (!l.clienteId || l.tipo !== "receita") return;
      const r = m[l.clienteId] || (m[l.clienteId] = { recebido: 0, aberto: 0, vencido: 0 });
      const st = statusOf(l);
      if (st === "pago") r.recebido += l.valorPago ?? l.valor;
      if (st === "pendente") r.aberto += l.valor;
      if (st === "vencido") { r.aberto += l.valor; r.vencido += l.valor; }
    });
    return m;
  }, [lancamentos]);
  const lista = clientes.filter(c => !search || `${c.nome} ${c.documento} ${c.area}`.toLowerCase().includes(search.toLowerCase())).sort((a, b) => a.nome.localeCompare(b.nome));
  const cliente = sel && clientes.find(c => c.id === sel);
  return (
    <div className="stack-v">
      <div className="page-head">
        <div><h1>Clientes</h1><div className="page-sub">{clientes.length} clientes · histórico financeiro de cada um</div></div>
        {pode && <div className="btn-row"><Button variant="outline" icon="upload" onClick={() => setImp(true)}>Importar planilha</Button><Button icon="plus" onClick={() => setEdit({})}>Novo cliente</Button></div>}
      </div>
      <div className="toolbar"><div className="search-box"><Icon name="search" size={16} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar cliente…" aria-label="Buscar" /></div></div>
      <Card style={{ padding: 0 }}>
        <table className="stack">
          <thead><tr><th>Cliente</th><th>CPF/CNPJ</th><th className="r">Recebido</th><th className="r">Em aberto</th><th className="r">Vencido</th></tr></thead>
          <tbody>
            {lista.map(c => { const s = stats[c.id] || {}; return (
              <tr key={c.id} onClick={() => setSel(c.id)}>
                <td><div className="strong">{c.nome}</div><div className="tiny muted">{c.area || ""}</div></td>
                <td className="muted">{c.documento || "—"}</td>
                <td className="r tabnum pos">{brl(s.recebido)}</td>
                <td className="r tabnum">{brl(s.aberto)}</td>
                <td className={cx("r tabnum", s.vencido > 0 && "neg strong")}>{brl(s.vencido)}</td>
              </tr>); })}
          </tbody>
        </table>
        {lista.length === 0 && <Empty>Nenhum cliente encontrado.</Empty>}
      </Card>
      {cliente && (
        <Modal title={cliente.nome} onClose={() => setSel(null)} wide>
          <dl className="dl">
            <dt>CPF/CNPJ</dt><dd>{cliente.documento || "—"}</dd><dt>Telefone</dt><dd>{cliente.telefone || "—"}</dd><dt>E-mail</dt><dd>{cliente.email || "—"}</dd><dt>Área</dt><dd>{cliente.area || "—"}</dd>
          </dl>
          {cliente.obs && <div className="obs">{cliente.obs}</div>}
          <div className="grid-stats" style={{ margin: "14px 0" }}>
            <Stat label="Recebido" value={brl(stats[cliente.id]?.recebido)} tone="pos" />
            <Stat label="Em aberto" value={brl(stats[cliente.id]?.aberto)} />
            <Stat label="Vencido" value={brl(stats[cliente.id]?.vencido)} tone={stats[cliente.id]?.vencido ? "neg" : ""} />
          </div>
          {pode && <div className="btn-row" style={{ marginBottom: 14 }}>
            <Button small icon="plus" onClick={() => { setSel(null); acoes.novo("receita", { clienteId: cliente.id }); }}>Lançar receita</Button>
            <Button small variant="outline" icon="guia" onClick={() => { setSel(null); acoes.novaGuia(cliente.id); }}>Nova guia</Button>
            <Button small variant="outline" icon="edit" onClick={() => { setSel(null); setEdit(cliente); }}>Editar</Button>
          </div>}
          <ExtratoBotoes cliente={cliente} />
          {guias.filter(g => g.clienteId === cliente.id).length > 0 && <>
            <div className="section-title">Guias</div>
            {guias.filter(g => g.clienteId === cliente.id).map(g => <button key={g.id} className="venc-row" onClick={() => { setSel(null); abrirGuia(g.id); }}><span className="venc-desc"><span className="strong">{g.descricao}</span><span className="tiny muted">{g.numero}{g.status === "cancelada" ? " · cancelada" : ""}</span></span><span className="tabnum strong">{brl(g.valorTotal)}</span></button>)}
          </>}
          <div className="section-title" style={{ marginTop: 14 }}>Lançamentos</div>
          <TabelaLancamentos lista={lancamentos.filter(l => l.clienteId === cliente.id).sort((a, b) => b.vencimento.localeCompare(a.vencimento))} />
        </Modal>
      )}
      {edit && <ClienteModal inicial={edit.id ? edit : null} onClose={() => setEdit(null)} />}
      {imp && <ImportarClientesModal onClose={() => setImp(false)} />}
    </div>
  );
}

/* ============================================================
   CONTAS BANCÁRIAS
============================================================ */
function ContasView() {
  const { db } = useCap();
  const { me, contas, lancamentos } = useData();
  const admin = PAPEIS[me.papel]?.pode;
  const saldos = saldoContas(contas, lancamentos);
  const [ed, setEd] = useState(null);
  async function salvar(e) {
    e.preventDefault(); if (!ed.nome.trim()) return;
    const data = { nome: ed.nome.trim(), banco: ed.banco.trim(), agencia: ed.agencia.trim(), numero: ed.numero.trim(), saldoInicial: parseMoney(ed.saldo), saldoData: ed.saldoData };
    if (ed.id) await db.doc("contas/" + ed.id).update(data); else await db.collection("contas").add({ ...data, criadoEm: Date.now() });
    setEd(null);
  }
  return (
    <div className="stack-v">
      <div className="page-head"><div><h1>Contas bancárias</h1><div className="page-sub">Saldo calculado a partir do saldo inicial e de todas as baixas na conta.</div></div>{admin && <Button icon="plus" onClick={() => setEd({ nome: "", banco: "", agencia: "", numero: "", saldo: "", saldoData: hojeISO() })}>Nova conta</Button>}</div>
      <div className="guia-grid">
        {contas.map(c => {
          const mov = lancamentos.filter(l => l.status === "pago" && l.contaId === c.id);
          return (
            <Card key={c.id} className="conta-card">
              <div className="gc-top"><span className="strong">{c.nome}</span>{admin && <button className="link-btn" onClick={() => setEd({ ...c, saldo: centsToInput(c.saldoInicial), agencia: c.agencia || "", numero: c.numero || "", banco: c.banco || "", saldoData: c.saldoData || hojeISO() })}>editar</button>}</div>
              <div className="small muted">{[c.banco, c.agencia && "Ag. " + c.agencia, c.numero && "C/C " + c.numero].filter(Boolean).join(" · ") || "—"}</div>
              <div className={cx("gc-val", saldos[c.id] < 0 && "neg")}>{brl(saldos[c.id])}</div>
              <div className="tiny muted">Saldo inicial {brl(c.saldoInicial)} em {dataBR(c.saldoData)} · {mov.length} movimentos</div>
            </Card>
          );
        })}
      </div>
      {contas.length === 0 && <Card><Empty>Nenhuma conta cadastrada.</Empty></Card>}
      {ed && (
        <Modal title={ed.id ? "Editar conta" : "Nova conta"} onClose={() => setEd(null)}>
          <form onSubmit={salvar}>
            <Field label="Nome da conta"><input value={ed.nome} onChange={e => setEd({ ...ed, nome: e.target.value })} placeholder="Ex.: Conta PJ Itaú" /></Field>
            <div className="row2"><Field label="Banco"><input value={ed.banco} onChange={e => setEd({ ...ed, banco: e.target.value })} /></Field><Field label="Agência"><input value={ed.agencia} onChange={e => setEd({ ...ed, agencia: e.target.value })} /></Field></div>
            <Field label="Conta"><input value={ed.numero} onChange={e => setEd({ ...ed, numero: e.target.value })} /></Field>
            <div className="row2"><Field label="Saldo inicial (R$)"><MoneyInput value={ed.saldo} onChange={v => setEd({ ...ed, saldo: v })} /></Field><Field label="Na data"><input type="date" value={ed.saldoData} onChange={e => setEd({ ...ed, saldoData: e.target.value })} /></Field></div>
            <div className="modal-actions"><Button variant="outline" onClick={() => setEd(null)}>Cancelar</Button><Button type="submit">Salvar</Button></div>
          </form>
        </Modal>
      )}
    </div>
  );
}

/* ============================================================
   RELATÓRIOS
============================================================ */
function RelatoriosView() {
  const { downloads } = useCap();
  const { lancamentos, clientesMap, contasMap } = useData();
  const anoAtual = new Date().getFullYear();
  const anos = [...new Set([anoAtual, ...lancamentos.map(l => +((l.pagoEm || l.vencimento || "").slice(0, 4))).filter(Boolean)])].sort().reverse();
  const [ano, setAno] = useState(String(anoAtual)); const [msg, setMsg] = useState("");
  const pagos = lancamentos.filter(l => l.status === "pago" && (l.pagoEm || "").startsWith(ano));
  const v = l => l.valorPago ?? l.valor;
  const meses = MESES.map((m, i) => {
    const k = `${ano}-${pad(i + 1)}`;
    const rec = pagos.filter(l => l.tipo === "receita" && mesKey(l.pagoEm) === k).reduce((s, l) => s + v(l), 0);
    const desp = pagos.filter(l => l.tipo === "despesa" && mesKey(l.pagoEm) === k).reduce((s, l) => s + v(l), 0);
    return { m, rec, desp, res: rec - desp };
  });
  const tRec = meses.reduce((s, x) => s + x.rec, 0), tDesp = meses.reduce((s, x) => s + x.desp, 0);
  const agrupa = (tipo) => { const o = {}; pagos.filter(l => l.tipo === tipo).forEach(l => { o[l.categoria] = (o[l.categoria] || 0) + v(l); }); return Object.entries(o).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value); };
  const porCli = {}; pagos.filter(l => l.tipo === "receita" && l.clienteId).forEach(l => { porCli[l.clienteId] = (porCli[l.clienteId] || 0) + v(l); });
  const topCli = Object.entries(porCli).map(([id, value]) => ({ name: clientesMap[id]?.nome || "—", value })).sort((a, b) => b.value - a.value).slice(0, 8);
  const inad = {}; lancamentos.filter(l => l.tipo === "receita" && statusOf(l) === "vencido").forEach(l => { const k = l.clienteId || "_"; (inad[k] = inad[k] || { total: 0, n: 0, mais: l.vencimento }); inad[k].total += l.valor; inad[k].n++; if (l.vencimento < inad[k].mais) inad[k].mais = l.vencimento; });
  const inadList = Object.entries(inad).map(([id, r]) => ({ nome: clientesMap[id]?.nome || "Sem cliente", ...r })).sort((a, b) => b.total - a.total);
  async function exportar() {
    if (!downloads) return setMsg("Download indisponível nesta visualização.");
    const cab = ["Tipo", "Descrição", "Cliente", "Categoria", "Conta", "Vencimento", "Valor", "Status", "Pago em", "Valor pago", "Forma", "Processo", "Guia", "Parcela"];
    const q = s => `"${String(s ?? "").replace(/"/g, '""')}"`;
    const linhas = lancamentos.filter(l => (l.vencimento || "").startsWith(ano) || (l.pagoEm || "").startsWith(ano)).sort((a, b) => a.vencimento.localeCompare(b.vencimento)).map(l => [l.tipo === "receita" ? "Receita" : "Despesa", l.descricao, clientesMap[l.clienteId]?.nome, l.categoria, contasMap[l.contaId]?.nome, dataBR(l.vencimento), centsToInput(l.valor), STATUS[statusOf(l)].label, l.pagoEm ? dataBR(l.pagoEm) : "", l.valorPago != null ? centsToInput(l.valorPago) : "", l.forma, l.processo, l.guiaNumero, l.parcelaRotulo].map(q).join(";"));
    try { await downloads.save({ filename: `financeiro-md-${ano}.csv`, data: new Blob(["\uFEFF" + [cab.map(q).join(";"), ...linhas].join("\n")], { type: "text/csv" }) }); setMsg("Planilha baixada (abre no Excel)."); }
    catch (e) { setMsg("O download foi cancelado."); }
  }
  const maxM = Math.max(1, ...meses.map(x => Math.max(x.rec, x.desp)));
  return (
    <div className="stack-v">
      <div className="page-head">
        <div><h1>Relatórios</h1><div className="page-sub">Demonstrativo de resultado pelo regime de caixa (valores efetivamente recebidos e pagos).</div></div>
        <div className="btn-row"><select className="fselect" value={ano} onChange={e => setAno(e.target.value)} aria-label="Ano">{anos.map(a => <option key={a}>{a}</option>)}</select><Button variant="outline" icon="download" onClick={exportar}>Exportar planilha</Button></div>
      </div>
      {msg && <div className="note">{msg}</div>}
      <div className="grid-stats">
        <Stat label={"Receitas " + ano} value={brl(tRec)} tone="pos" />
        <Stat label={"Despesas " + ano} value={brl(tDesp)} />
        <Stat label="Resultado" value={brl(tRec - tDesp)} tone={tRec - tDesp < 0 ? "neg" : "pos"} />
        <Stat label="Margem" value={tRec ? Math.round((tRec - tDesp) / tRec * 100) + "%" : "—"} />
      </div>
      <ControleClientesCard />
      <Card style={{ padding: 0 }}>
        <div className="card-head"><div className="section-title" style={{ margin: 0 }}>Resultado mês a mês</div></div>
        <div className="scroll">
          <table>
            <thead><tr><th>Mês</th><th className="r">Receitas</th><th className="r">Despesas</th><th className="r">Resultado</th><th style={{ minWidth: 140 }}></th></tr></thead>
            <tbody>
              {meses.map(x => (
                <tr key={x.m} className="static">
                  <td className="strong">{x.m}</td><td className="r tabnum pos">{brl(x.rec)}</td><td className="r tabnum">{brl(x.desp)}</td><td className={cx("r tabnum strong", x.res < 0 && "neg")}>{brl(x.res)}</td>
                  <td><div className="mini2"><div className="b-rec" style={{ width: x.rec / maxM * 100 + "%" }} /><div className="b-desp" style={{ width: x.desp / maxM * 100 + "%" }} /></div></td>
                </tr>
              ))}
              <tr className="static total"><td className="strong">Total</td><td className="r tabnum pos strong">{brl(tRec)}</td><td className="r tabnum strong">{brl(tDesp)}</td><td className={cx("r tabnum strong", tRec - tDesp < 0 && "neg")}>{brl(tRec - tDesp)}</td><td /></tr>
            </tbody>
          </table>
        </div>
      </Card>
      <div className="grid-2">
        <Card><div className="section-title">Receitas por categoria</div><HBars data={agrupa("receita")} tone="pos" /></Card>
        <Card><div className="section-title">Despesas por categoria</div><HBars data={agrupa("despesa")} /></Card>
      </div>
      <div className="grid-2">
        <Card><div className="section-title">Clientes que mais pagaram em {ano}</div><HBars data={topCli} tone="pos" /></Card>
        <Card style={{ padding: 0 }}>
          <div className="card-head"><div className="section-title" style={{ margin: 0 }}>Inadimplência atual</div></div>
          {inadList.length === 0 && <Empty>Nenhum cliente com parcela vencida.</Empty>}
          {inadList.map((r, i) => <div key={i} className="venc-row static"><span className="venc-desc"><span className="strong">{r.nome}</span><span className="tiny muted">{r.n} {r.n === 1 ? "título" : "títulos"} · desde {dataBR(r.mais)}</span></span><span className="tabnum strong neg">{brl(r.total)}</span></div>)}
        </Card>
      </div>
    </div>
  );
}

/* ============================================================
   EQUIPE E CONFIGURAÇÕES
============================================================ */
function senhaProv() { const a = "abcdefghjkmnpqrstuvwxyz23456789"; const r = new Uint32Array(8); crypto.getRandomValues(r); return Array.from(r, x => a[x % a.length]).join(""); }
function EquipeView() {
  const { db, auth } = useCap();
  const { me, colaboradores, lancamentos } = useData();
  const admin = PAPEIS[me.papel]?.admin;
  const [novo, setNovo] = useState(null); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  async function salvar(e) {
    e.preventDefault();
    if (auth) {
      const email = (novo.email || "").trim().toLowerCase();
      if (!novo.nome.trim() || !/^\S+@\S+\.\S+$/.test(email)) return setMsg("Preencha nome e um e-mail válido.");
      if ((novo.senha || "").length < 6) return setMsg("A senha inicial precisa ter ao menos 6 caracteres.");
      setBusy(true);
      try {
        // E-mail que já teve acesso e foi excluído: o login dele continua existindo, então só devolvemos o acesso.
        const exc = await db.doc("excluidos/" + email.replace(/[^a-z0-9]/g, "_")).get().catch(() => null);
        if (exc && exc.exists && exc.data().uid) {
          await db.doc("colaboradores/" + exc.data().uid).set({ nome: novo.nome.trim(), email, papel: novo.papel, cor: novo.cor, criadoEm: Date.now() });
          await db.doc("excluidos/" + email.replace(/[^a-z0-9]/g, "_")).delete();
          setNovo(null); setMsg(`Acesso de ${email} restaurado. A pessoa entra com a senha que já tinha; se não lembrar, use “redefinir senha”.`);
          setBusy(false); return;
        }
        const uid = await auth.createUser(email, novo.senha);
        await db.doc("colaboradores/" + uid).set({ nome: novo.nome.trim(), email, papel: novo.papel, cor: novo.cor, criadoEm: Date.now() });
        setNovo(null); setMsg(`Acesso criado para ${email}. Passe a senha inicial para a pessoa; ela pode trocar em Configurações.`);
      } catch (err) { setMsg(err && err.message ? "Não foi possível criar o acesso: " + err.message : "Não foi possível criar o acesso."); }
      setBusy(false); return;
    }
    const id = slugLogin(novo.login);
    if (!novo.nome.trim() || !id) return setMsg("Preencha nome e usuário.");
    if (colaboradores.some(c => c.id === id)) return setMsg("Esse usuário já existe.");
    const prov = senhaProv();
    await db.doc("colaboradores/" + id).set({ nome: novo.nome.trim(), papel: novo.papel, cor: novo.cor, senhaHash: null, senhaProvisoria: prov, criadoEm: Date.now() });
    setNovo(null); setMsg(`Acesso criado. Usuário: ${id} · senha provisória: ${prov}. A pessoa cria a própria senha no primeiro login.`);
  }
  async function mudarPapel(c, papel) { await db.doc("colaboradores/" + c.id).update({ papel }); }
  async function resetPin(c) {
    if (auth) { try { await auth.resetPassword(c.email); setMsg(`Enviamos para ${c.email} um link para criar uma nova senha.`); } catch (e) { setMsg("Não foi possível enviar o e-mail agora."); } return; }
    const prov = senhaProv(); await db.doc("colaboradores/" + c.id).update({ senhaHash: null, senhaProvisoria: prov }); setMsg(`Senha de ${c.nome} redefinida. Usuário: ${c.id} · senha provisória: ${prov}.`); }
  const [excluir, setExcluir] = useState(null); const [excluindo, setExcluindo] = useState(false);
  const [mudar, setMudar] = useState(null); const [novoValor, setNovoValor] = useState(""); const [msgMudar, setMsgMudar] = useState(""); const [mudando, setMudando] = useState(false);
  async function mudarAcesso(e) {
    e.preventDefault(); setMsgMudar(""); const c = mudar;
    if (auth) {
      const email = novoValor.trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email)) return setMsgMudar("Digite um e-mail válido.");
      setMudando(true);
      try { await auth.adminSetEmail(c.id, email); setMudar(null); setMsg(`E-mail de ${c.nome} trocado para ${email}. A senha continua a mesma.`); }
      catch (err) { setMsgMudar(/admin_set_email|PGRST202|function/i.test(err.message || "") ? "Falta rodar uma vez no Supabase o arquivo supabase/mudar-email.sql (SQL Editor). Enquanto isso, a própria pessoa pode trocar o e-mail em Configurações." : (err.message || "Não foi possível trocar o e-mail.")); }
      setMudando(false); return;
    }
    const id = slugLogin(novoValor);
    if (!id) return setMsgMudar("Digite o novo usuário (sem espaços).");
    if (colaboradores.some(x => x.id === id)) return setMsgMudar("Esse usuário já existe.");
    setMudando(true);
    try {
      const prov = senhaProv(); const { id: _x, ...dados } = c;
      await db.doc("colaboradores/" + id).set({ ...dados, senhaHash: null, senhaProvisoria: prov, usuarioAnterior: c.id });
      await db.doc("colaboradores/" + c.id).delete();
      setMudar(null); setMsg(`Usuário de ${c.nome} trocado para ${id}. Senha provisória: ${prov}. A pessoa cria a própria senha no próximo login.`);
    } catch (err) { setMsgMudar("Não foi possível trocar o usuário agora."); }
    setMudando(false);
  }
  const socios = colaboradores.filter(c => c.papel === "socio");
  async function remover(c) {
    if (c.id === me.id) return setMsg("Você não pode excluir o seu próprio acesso.");
    if (c.papel === "socio" && socios.length <= 1) return setMsg("Não é possível excluir o último sócio(a).");
    setExcluindo(true);
    try {
      if (auth && c.email) await db.doc("excluidos/" + c.email.toLowerCase().replace(/[^a-z0-9]/g, "_")).set({ uid: c.id, email: c.email, nome: c.nome, excluidoEm: Date.now(), excluidoPor: me.nome });
      await db.doc("colaboradores/" + c.id).delete(); setMsg(`Acesso de ${c.nome} excluído. ${auth ? "O e-mail não consegue mais ver nem alterar nada do financeiro." : "O usuário não consegue mais entrar."} Os lançamentos feitos por essa pessoa continuam no sistema.`); }
    catch (e) { setMsg("Não foi possível excluir agora."); }
    setExcluindo(false); setExcluir(null);
  }
  return (
    <div className="stack-v">
      <div className="page-head"><div><h1>Equipe</h1><div className="page-sub">Quem acessa o financeiro e o que cada pessoa pode fazer.</div></div>{admin && <Button icon="plus" onClick={() => setNovo({ nome: "", login: "", papel: "financeiro", cor: CORES[3] })}>Adicionar pessoa</Button>}</div>
      {msg && <div className="note">{msg}</div>}
      {!admin && <div className="note">Só quem tem acesso de <b>Sócio(a)</b> pode adicionar pessoas, mudar o acesso, trocar e-mail ou excluir acessos. Seu acesso é <b>{PAPEIS[me.papel]?.label}</b>. Para mudar isso, um(a) sócio(a) ({colaboradores.filter(c => c.papel === "socio").map(c => auth ? c.email : c.nome).join(", ") || "nenhum cadastrado"}) entra na plataforma e altera o seu acesso aqui em Equipe.</div>}
      <Card style={{ padding: 0 }}>
        <table className="stack">
          <thead><tr><th>Pessoa</th><th>{auth ? "E-mail" : "Usuário"}</th><th>Acesso</th><th className="r">Lançamentos feitos</th><th></th></tr></thead>
          <tbody>
            {colaboradores.map(c => (
              <tr key={c.id} className="static">
                <td><div className="who"><Avatar nome={c.nome} cor={c.cor} size={30} /><span className="strong">{c.nome}</span></div></td>
                <td className="muted mono small">{auth ? c.email : c.id}{c.senhaProvisoria ? " · aguardando 1º acesso" : ""}</td>
                <td>{admin && c.id !== me.id ? <select className="fselect" value={c.papel} onChange={e => mudarPapel(c, e.target.value)}>{Object.entries(PAPEIS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select> : PAPEIS[c.papel]?.label}</td>
                <td className="r tabnum">{lancamentos.filter(l => l.criadoPor === c.nome).length}</td>
                <td className="r">{admin && c.id !== me.id && <span className="btn-row" style={{ justifyContent: "flex-end" }}><button className="link-btn" onClick={() => { setMudar(c); setNovoValor(""); setMsgMudar(""); }}>{auth ? "mudar e-mail" : "mudar usuário"}</button><button className="link-btn" onClick={() => resetPin(c)}>redefinir senha</button><Button small variant="danger" icon="trash" onClick={() => setExcluir(c)}>Excluir acesso</Button></span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {mudar && (
        <Modal title={auth ? "Mudar e-mail de acesso" : "Mudar usuário de acesso"} onClose={() => setMudar(null)}>
          <form onSubmit={mudarAcesso}>
            <p className="small">{mudar.nome} · atual: <b className="mono">{auth ? mudar.email : mudar.id}</b></p>
            <Field label={auth ? "Novo e-mail" : "Novo usuário"} hint={auth ? "A senha da pessoa continua a mesma." : "Uma senha provisória é gerada; a pessoa cria a própria senha no próximo login."}><input type={auth ? "email" : "text"} value={novoValor} onChange={e => setNovoValor(e.target.value)} autoCapitalize="none" autoFocus /></Field>
            {msgMudar && <div className="neg small" style={{ marginBottom: 8 }}>{msgMudar}</div>}
            <div className="modal-actions"><Button variant="outline" onClick={() => setMudar(null)}>Cancelar</Button><Button type="submit" disabled={mudando || !novoValor.trim()}>{mudando ? "Salvando…" : "Salvar"}</Button></div>
          </form>
        </Modal>
      )}
      {excluir && (
        <Modal title="Excluir acesso" onClose={() => setExcluir(null)}>
          <p>Excluir o acesso de <b>{excluir.nome}</b> ({auth ? excluir.email : excluir.id})?</p>
          <p className="small muted">A pessoa deixa de entrar no financeiro na hora. O que ela já lançou continua salvo. Se precisar, você pode cadastrá-la de novo depois em “Adicionar pessoa”.</p>
          {excluir.papel === "socio" && socios.length <= 1 && <div className="note neg">Não é possível excluir o último sócio(a).</div>}
          <div className="modal-actions"><Button variant="outline" onClick={() => setExcluir(null)}>Cancelar</Button><Button variant="danger" icon="trash" disabled={excluindo || (excluir.papel === "socio" && socios.length <= 1)} onClick={() => remover(excluir)}>{excluindo ? "Excluindo…" : "Sim, excluir acesso"}</Button></div>
        </Modal>
      )}
      <AcessoFinanceiroCard />
      <Card><div className="section-title">Níveis de acesso</div><div className="small"><p><b>Sócio(a):</b> acesso total, inclusive equipe e dados do escritório.</p><p><b>Financeiro:</b> lança, dá baixa, cria guias, clientes e contas.</p><p><b>Somente consulta:</b> vê tudo, mas não altera nada.</p><p style={{ marginBottom: 0 }}><b>Sem acesso:</b> tem login, mas não entra no financeiro.</p></div></Card>
      {novo && (
        <Modal title="Adicionar pessoa" onClose={() => setNovo(null)}>
          <form onSubmit={salvar}>
            <Field label="Nome"><input value={novo.nome} onChange={e => setNovo({ ...novo, nome: e.target.value })} autoFocus /></Field>
            {auth ? (<>
              <Field label="E-mail"><input type="email" value={novo.email || ""} onChange={e => setNovo({ ...novo, email: e.target.value })} autoCapitalize="none" /></Field>
              <Field label="Senha inicial" hint="Mínimo de 6 caracteres. Passe para a pessoa; ela pode trocar depois."><input value={novo.senha || ""} onChange={e => setNovo({ ...novo, senha: e.target.value })} autoComplete="new-password" /></Field>
            </>) : <Field label="Usuário (sem espaços)" hint="Uma senha provisória é gerada; a pessoa cria a própria senha no primeiro login."><input value={novo.login} onChange={e => setNovo({ ...novo, login: e.target.value })} placeholder="ex.: juliana" autoCapitalize="none" /></Field>}
            <Field label="Acesso"><select value={novo.papel} onChange={e => setNovo({ ...novo, papel: e.target.value })}>{Object.entries(PAPEIS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
            <Field label="Cor"><div className="colors">{CORES.map(c => <button type="button" key={c} className={cx("color", novo.cor === c && "on")} style={{ background: c }} onClick={() => setNovo({ ...novo, cor: c })} aria-label={"Cor " + c} />)}</div></Field>
            {msg && <div className="neg small">{msg}</div>}
            <div className="modal-actions"><Button variant="outline" onClick={() => setNovo(null)}>Cancelar</Button><Button type="submit" disabled={busy}>{busy ? "Criando…" : "Adicionar"}</Button></div>
          </form>
        </Modal>
      )}
    </div>
  );
}
function ConfigView() {
  const { db, auth } = useCap();
  const { me, config, categoriasCustom } = useData();
  const admin = PAPEIS[me.papel]?.admin;
  const [p0, setP0] = useState(""), [p1, setP1] = useState(""), [p2, setP2] = useState(""), [msgPin, setMsgPin] = useState("");
  const [esc_, setEsc] = useState(null); const [msgEsc, setMsgEsc] = useState("");
  const [nc, setNc] = useState({ tipo: "receita", nome: "" });
  const [nome, setNome] = useState(me.nome || ""); const [msgNome, setMsgNome] = useState("");
  async function salvarNome(e) {
    e.preventDefault(); const n = nome.trim().replace(/\s+/g, " ");
    if (n.length < 2) return setMsgNome("Digite o seu nome.");
    try { await db.doc("colaboradores/" + me.id).update({ nome: n }); setNome(n); setMsgNome("Nome atualizado."); } catch (err) { setMsgNome("Não foi possível salvar agora."); }
  }
  const [novoAcesso, setNovoAcesso] = useState(""); const [senhaAcesso, setSenhaAcesso] = useState(""); const [msgAcesso, setMsgAcesso] = useState(""); const [busyAcesso, setBusyAcesso] = useState(false);
  async function trocarAcesso(e) {
    e.preventDefault(); setMsgAcesso("");
    if (auth) {
      const email = novoAcesso.trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email)) return setMsgAcesso("Digite um e-mail válido.");
      if (email === (me.email || "").toLowerCase()) return setMsgAcesso("Esse já é o seu e-mail de acesso.");
      setBusyAcesso(true);
      try {
        const r = await auth.updateEmail(email);
        if (r.imediato) { await db.doc("colaboradores/" + me.id).update({ email }); setNovoAcesso(""); setMsgAcesso(`Pronto. A partir de agora você entra com ${email}.`); }
        else setMsgAcesso(`Enviamos um link de confirmação para ${email}. A troca vale depois que você clicar nele.`);
      } catch (err) { setMsgAcesso(/already|registered|exists/i.test(err.message || "") ? "Esse e-mail já é usado por outro login." : "Não foi possível trocar o e-mail: " + (err.message || "erro")); }
      setBusyAcesso(false); return;
    }
    const id = slugLogin(novoAcesso);
    if (!id) return setMsgAcesso("Digite o novo usuário (sem espaços).");
    if (id === me.id) return setMsgAcesso("Esse já é o seu usuário.");
    if (me.senhaHash && me.senhaHash !== await hashSenha(me.id, senhaAcesso)) return setMsgAcesso("A senha atual está incorreta.");
    setBusyAcesso(true);
    try {
      const ja = await db.doc("colaboradores/" + id).get();
      if (ja.exists) { setBusyAcesso(false); return setMsgAcesso("Esse usuário já existe."); }
      const atual = await db.doc("colaboradores/" + me.id).get(); const dados = { ...(atual.data() || {}) };
      await db.doc("colaboradores/" + id).set({ ...dados, senhaHash: await hashSenha(id, senhaAcesso), senhaProvisoria: null, usuarioAnterior: me.id });
      await db.doc("colaboradores/" + me.id).delete();
      try { localStorage.setItem("md_fin_login", id); } catch (er) {}
      location.reload();
    } catch (err) { setMsgAcesso("Não foi possível trocar o usuário agora."); }
    setBusyAcesso(false);
  }
  const tema = me.tema || "";
  async function mudarTema(t) { try { localStorage.setItem("md_fin_tema", t); } catch (e) {} aplicarTema(t); try { await db.doc("colaboradores/" + me.id).update({ tema: t }); } catch (e) {} }
  useEffect(() => { if (!esc_) setEsc({ razao: "Moutta & Dinelis Advogados Associados", cnpj: "", pix: "", banco: "", endereco: "", telefone: "", email: "", ...config }); }, [config]);
  async function trocarPin() {
    if (auth) {
      if (p1.length < 6 || p1 !== p2) return setMsgPin("A nova senha precisa ter ao menos 6 caracteres e ser igual nos dois campos.");
      try { await auth.updatePassword(p1); setP1(""); setP2(""); setMsgPin("Senha atualizada."); } catch (e) { setMsgPin("Não foi possível trocar a senha agora."); }
      return;
    }
    if (me.senhaHash && me.senhaHash !== await hashSenha(me.id, p0)) return setMsgPin("A senha atual está incorreta.");
    if (p1.length < 6 || p1 !== p2) return setMsgPin("A nova senha precisa ter ao menos 6 caracteres e ser igual nos dois campos.");
    await db.doc("colaboradores/" + me.id).update({ senhaHash: await hashSenha(me.id, p1), senhaProvisoria: null }); setP0(""); setP1(""); setP2(""); setMsgPin("Senha atualizada.");
  }
  async function salvarEsc(e) { e.preventDefault(); await db.doc("config/escritorio").set(esc_); setMsgEsc("Dados salvos. Eles aparecem nas guias."); }
  async function addCat(e) { e.preventDefault(); if (!nc.nome.trim()) return; await db.collection("categorias").add({ tipo: nc.tipo, nome: nc.nome.trim() }); setNc({ ...nc, nome: "" }); }
  async function delCat(id) { await db.doc("categorias/" + id).delete(); }
  return (
    <div className="stack-v">
      <div className="page-head"><div><h1>Configurações</h1><div className="page-sub">Seu nome, seu acesso, aparência, dados do escritório e categorias.</div></div></div>
      <div className="grid-2">
        <Card>
          <div className="section-title">Meu nome</div>
          <div className="small muted" style={{ marginBottom: 10 }}>É o nome que aparece no menu, na saudação do painel e nos registros do que você lança ou baixa.</div>
          <form onSubmit={salvarNome}>
            <Field label="Nome"><input value={nome} onChange={e => { setNome(e.target.value); setMsgNome(""); }} maxLength={60} autoComplete="name" /></Field>
            {msgNome && <div className="small gold-t" style={{ marginBottom: 8 }}>{msgNome}</div>}
            <Button small type="submit" icon="check" disabled={nome.trim() === (me.nome || "")}>Salvar nome</Button>
          </form>
        </Card>
        <Card>
          <div className="section-title">{auth ? "E-mail de acesso" : "Usuário de acesso"}</div>
          <div className="small muted" style={{ marginBottom: 10 }}>{auth ? "E-mail" : "Usuário"} atual: <b className="mono">{auth ? me.email : me.id}</b>. {auth ? "A senha continua a mesma." : "A senha continua a mesma; confirme a senha atual."}</div>
          <form onSubmit={trocarAcesso}>
            <Field label={auth ? "Novo e-mail" : "Novo usuário"}><input type={auth ? "email" : "text"} value={novoAcesso} onChange={e => { setNovoAcesso(e.target.value); setMsgAcesso(""); }} autoCapitalize="none" placeholder={auth ? "nome@exemplo.com" : "ex.: caroline"} /></Field>
            {!auth && <Field label="Senha atual"><input type="password" value={senhaAcesso} onChange={e => setSenhaAcesso(e.target.value)} autoComplete="current-password" /></Field>}
            {msgAcesso && <div className="small gold-t" style={{ marginBottom: 8 }}>{msgAcesso}</div>}
            <Button small type="submit" icon="check" disabled={busyAcesso || !novoAcesso.trim()}>{busyAcesso ? "Salvando…" : auth ? "Trocar e-mail" : "Trocar usuário"}</Button>
          </form>
        </Card>
        <Card>
          <div className="section-title">Minha senha</div>
          <div className="small muted" style={{ marginBottom: 10 }}>{auth ? "E-mail" : "Usuário"}: <b className="mono">{auth ? me.email : me.id}</b></div>
          {!auth && <Field label="Senha atual"><input type="password" value={p0} onChange={e => setP0(e.target.value)} autoComplete="current-password" /></Field>}
          <div className="row2"><Field label="Nova senha"><input type="password" value={p1} onChange={e => setP1(e.target.value)} autoComplete="new-password" /></Field><Field label="Confirmar"><input type="password" value={p2} onChange={e => setP2(e.target.value)} autoComplete="new-password" /></Field></div>
          {msgPin && <div className="small gold-t" style={{ marginBottom: 8 }}>{msgPin}</div>}
          <Button small icon="key" onClick={trocarPin}>Atualizar senha</Button>
        </Card>
        <Card>
          <div className="section-title">Aparência</div>
          <div className="small muted" style={{ marginBottom: 12 }}>Escolha entre tela clara ou escura. “Automático” segue a configuração do seu computador ou celular.</div>
          <div className="seg" role="radiogroup" aria-label="Tema">
            {[["", "Automático"], ["light", "Clara"], ["dark", "Escura"]].map(([k, l]) => <button key={k || "auto"} type="button" role="radio" aria-checked={tema === k} className={cx(tema === k && "on")} onClick={() => mudarTema(k)}>{l}</button>)}
          </div>
          <div className="tema-prev"><span className="tp tp-l">Aa</span><span className="tp tp-d">Aa</span></div>
        </Card>
        <Card>
          <div className="section-title">Categorias personalizadas</div>
          {categoriasCustom.length === 0 && <div className="small muted" style={{ marginBottom: 10 }}>Além das categorias padrão, você pode criar as suas.</div>}
          {categoriasCustom.map(c => <div key={c.id} className="cat-row"><span className={cx("tag", c.tipo === "receita" ? "tag-in" : "tag-out")}>{c.tipo === "receita" ? "Receita" : "Despesa"}</span><span style={{ flex: 1 }}>{c.nome}</span>{PAPEIS[me.papel]?.pode && <button className="link-btn neg" onClick={() => delCat(c.id)}>remover</button>}</div>)}
          {PAPEIS[me.papel]?.pode && <form onSubmit={addCat} className="btn-row" style={{ marginTop: 10 }}>
            <select className="fselect" value={nc.tipo} onChange={e => setNc({ ...nc, tipo: e.target.value })}><option value="receita">Receita</option><option value="despesa">Despesa</option></select>
            <input className="fselect" style={{ flex: 1, minWidth: 140 }} value={nc.nome} onChange={e => setNc({ ...nc, nome: e.target.value })} placeholder="Nova categoria" aria-label="Nova categoria" />
            <Button small type="submit" icon="plus">Adicionar</Button>
          </form>}
        </Card>
      </div>
      {esc_ && (
        <Card>
          <div className="section-title">Dados do escritório (aparecem nas guias, cobranças e relatórios)</div>
          <form onSubmit={salvarEsc}>
            <div className="row2"><Field label="Nome do escritório (razão social)"><input disabled={!admin} value={esc_.razao} onChange={e => setEsc({ ...esc_, razao: e.target.value })} /></Field><Field label="CNPJ"><input disabled={!admin} value={esc_.cnpj} onChange={e => setEsc({ ...esc_, cnpj: e.target.value })} /></Field></div>
            <div className="row2"><Field label="Chave PIX" hint="Tipo, recebedor e cidade ficam em Cobrança e conciliação."><input disabled={!admin} value={esc_.pix} onChange={e => setEsc({ ...esc_, pix: e.target.value })} /></Field><Field label="Dados bancários"><input disabled={!admin} value={esc_.banco} onChange={e => setEsc({ ...esc_, banco: e.target.value })} placeholder="Banco, agência e conta" /></Field></div>
            <Field label="Endereço"><input disabled={!admin} value={esc_.endereco} onChange={e => setEsc({ ...esc_, endereco: e.target.value })} /></Field>
            <div className="row2"><Field label="Telefone"><input disabled={!admin} value={esc_.telefone} onChange={e => setEsc({ ...esc_, telefone: e.target.value })} /></Field><Field label="E-mail"><input disabled={!admin} value={esc_.email} onChange={e => setEsc({ ...esc_, email: e.target.value })} /></Field></div>
            {msgEsc && <div className="small gold-t" style={{ marginBottom: 8 }}>{msgEsc}</div>}
            {admin ? <Button type="submit">Salvar dados</Button> : <div className="hint">Somente sócios alteram estes dados.</div>}
          </form>
        </Card>
      )}
    </div>
  );
}

/* ============================================================
   COBRANÇA POR PIX
============================================================ */
function QR({ texto, size = 220 }) {
  const ref = useRef(null); const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    let off = false;
    loadLib("qr").then(() => {
      if (off || !ref.current) return;
      const q = window.qrcode(0, "M"); q.addData(texto); q.make();
      const n = q.getModuleCount(), cell = size / (n + 8);
      let d = "";
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${((c + 4) * cell).toFixed(2)} ${((r + 4) * cell).toFixed(2)}h${cell.toFixed(2)}v${cell.toFixed(2)}h-${cell.toFixed(2)}z`;
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", `0 0 ${size} ${size}`); svg.setAttribute("width", size); svg.setAttribute("height", size);
      const bg = document.createElementNS(svg.namespaceURI, "rect"); bg.setAttribute("width", size); bg.setAttribute("height", size); bg.setAttribute("fill", "#fff");
      const p = document.createElementNS(svg.namespaceURI, "path"); p.setAttribute("d", d); p.setAttribute("fill", "#0A0A0B");
      svg.append(bg, p); ref.current.replaceChildren(svg);
    }).catch(() => setFalhou(true));
    return () => { off = true; };
  }, [texto, size]);
  return <div className="qr" ref={ref} style={{ width: size, height: size }}>{falhou && <span className="tiny muted">QR Code indisponível. Use o copia e cola.</span>}</div>;
}
function PixModal({ itens, onClose, go }) {
  const { config, clientesMap } = useData();
  const [msg, setMsg] = useState("");
  const total = itens.reduce((s, l) => s + l.valor, 0);
  const l0 = itens[0]; const cliente = clientesMap[l0?.clienteId];
  if (!pixConfigurado(config)) return (
    <Modal title="Cobrar via PIX" onClose={onClose}>
      <p>Para gerar o PIX, cadastre antes a chave PIX do escritório, o nome do recebedor e a cidade.</p>
      <div className="modal-actions"><Button variant="outline" onClick={onClose}>Fechar</Button><Button onClick={() => { onClose(); go("cobranca"); }}>Cadastrar chave PIX</Button></div>
    </Modal>
  );
  const txid = "MD" + (l0?.id || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 20);
  const payload = itens.length === 1 ? payloadDaCobranca(l0, config) : pixPayload({ tipo: config.pixTipo, chave: config.pix, nome: config.recebedor, cidade: config.cidade, valor: total, txid });
  const venc = itens.map(l => dataBR(l.vencimento)).join(", ");
  const texto = `Olá${cliente ? ", " + cliente.nome.split(" ")[0] : ""}! Segue a cobrança de ${itens.length > 1 ? itens.length + " parcelas" : "“" + l0.descricao + "”"} no valor de ${brl(total)} (vencimento ${venc}).\n\nPIX copia e cola:\n${payload}\n\n${config.razao || "Moutta & Dinelis Advogados Associados"}`;
  async function copiar(t, ok) { try { await navigator.clipboard.writeText(t); setMsg(ok); } catch (e) { setMsg("Não foi possível copiar. Selecione o texto e copie manualmente."); } }
  return (
    <Modal title="Cobrar via PIX" onClose={onClose}>
      <div className="pix-box">
        <QR texto={payload} />
        <div className="pix-info">
          <div className="muted small">{cliente?.nome || "Sem cliente"}</div>
          <div className="gc-val">{brl(total)}</div>
          <div className="small">{itens.length > 1 ? `${itens.length} parcelas` : l0.descricao}</div>
          <div className="pix-chave">
            <div className="tiny muted">Ou pague pela chave PIX ({PIX_TIPO_LBL[config.pixTipo] || "chave"})</div>
            <div className="mono strong">{chavePixFormatada(config)}</div>
            <div className="tiny muted">{config.recebedor}</div>
            <Button small variant="ghost" icon="copy" onClick={() => copiar(config.pix, "Chave PIX copiada.")}>Copiar chave</Button>
          </div>
        </div>
      </div>
      <Field label="PIX copia e cola"><textarea readOnly value={payload} className="mono" style={{ fontSize: 13 }} onFocus={e => e.target.select()} /></Field>
      {msg && <div className="note" style={{ marginBottom: 10 }}>{msg}</div>}
      <div className="btn-row">
        <Button icon="copy" onClick={() => copiar(payload, "Código PIX copiado.")}>Copiar código</Button>
        <Button variant="outline" icon="send" onClick={() => copiar(texto, "Mensagem copiada. Cole no WhatsApp ou e-mail do cliente.")}>Copiar mensagem de cobrança</Button>
      </div>
      <div className="hint" style={{ marginTop: 12 }}>PIX estático: o valor já vai embutido, mas o pagamento não é confirmado sozinho. Confira no extrato (ou concilie em Cobrança e conciliação) e dê baixa.</div>
    </Modal>
  );
}

/* ============================================================
   IMPORTAR CLIENTES
============================================================ */
function ImportarClientesModal({ onClose }) {
  const { db, downloads } = useCap();
  const { me, clientes } = useData();
  const [linhas, setLinhas] = useState(null); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false); const [feito, setFeito] = useState(null);
  const existentesDoc = new Set(clientes.map(c => digitos(c.documento)).filter(Boolean));
  const existentesNome = new Set(clientes.map(c => norm(c.nome)));
  async function ler(e) {
    const f = e.target.files?.[0]; if (!f) return; setMsg(""); setLinhas(null);
    try {
      const rows = await lerLinhas(f);
      const G = { nome: ["nome", "razao social", "cliente", "nome completo", "nome razao social"], doc: ["cpf cnpj", "cpf", "cnpj", "documento", "cpf ou cnpj"], tel: ["telefone", "celular", "whatsapp", "fone", "contato"], email: ["e mail", "email"], area: ["area", "materia", "tipo de acao", "assunto"], obs: ["observacoes", "observacao", "obs"] };
      const hi = linhaCabecalho(rows, [G.nome, G.doc, G.tel, G.email]);
      const h = rows[hi].map(String);
      const c = Object.fromEntries(Object.entries(G).map(([k, v]) => [k, achaColuna(h, v)]));
      if (c.nome < 0) c.nome = 0;
      const vistos = new Set();
      const out = rows.slice(hi + 1).map(r => {
        const get = k => c[k] >= 0 ? String(r[c[k]] ?? "").trim() : "";
        const x = { nome: get("nome"), documento: get("doc"), telefone: get("tel"), email: get("email"), area: get("area"), obs: get("obs") };
        const chave = digitos(x.documento) || norm(x.nome);
        x.situacao = !x.nome ? "sem-nome" : (digitos(x.documento) && existentesDoc.has(digitos(x.documento))) || existentesNome.has(norm(x.nome)) ? "existe" : vistos.has(chave) ? "repetido" : "novo";
        vistos.add(chave);
        return x;
      }).filter(x => x.nome || x.documento);
      if (!out.length) return setMsg("Não encontrei clientes nessa planilha. Confira se a primeira linha tem os títulos das colunas (Nome, CPF/CNPJ, Telefone, E-mail).");
      setLinhas(out);
    } catch (err) { setMsg("Não consegui ler o arquivo. Use .xlsx, .xls ou .csv."); }
    e.target.value = "";
  }
  async function importar() {
    const novos = linhas.filter(x => x.situacao === "novo"); setBusy(true);
    let n = 0;
    for (const x of novos) { const { situacao, ...dados } = x; try { await db.collection("clientes").add({ ...dados, criadoEm: Date.now(), criadoPor: me.nome, importado: true }); n++; } catch (e) {} }
    setBusy(false); setFeito(n);
  }
  async function modelo() {
    if (!downloads) return setMsg("Download indisponível nesta visualização.");
    try { await downloads.save({ filename: "modelo-clientes.csv", data: new Blob(["\uFEFFNome;CPF/CNPJ;Telefone;E-mail;Área;Observações\nMaria Souza;123.456.789-00;(11) 99999-0000;maria@email.com;Previdenciário;\n"], { type: "text/csv" }) }); } catch (e) {}
  }
  const cont = s => linhas ? linhas.filter(x => x.situacao === s).length : 0;
  const LBL = { novo: "Novo", existe: "Já cadastrado", repetido: "Repetido na planilha", "sem-nome": "Sem nome" };
  return (
    <Modal title="Importar clientes" onClose={onClose} wide>
      {feito !== null ? (
        <div><div className="note">{feito} {feito === 1 ? "cliente importado" : "clientes importados"}.</div><div className="modal-actions"><Button onClick={onClose}>Concluir</Button></div></div>
      ) : (
        <>
          <p className="small" style={{ marginTop: 0 }}>Envie uma planilha Excel (.xlsx) ou CSV. A primeira linha deve ter os títulos das colunas; reconheço <b>Nome</b> (ou Razão social), <b>CPF/CNPJ</b>, <b>Telefone</b>, <b>E-mail</b>, <b>Área</b> e <b>Observações</b>. Clientes já cadastrados (mesmo CPF/CNPJ ou mesmo nome) são pulados.</p>
          <div className="btn-row" style={{ marginBottom: 14 }}>
            <label className="btn btn-primary"><Icon name="upload" size={16} />Escolher planilha<input type="file" hidden accept=".xlsx,.xls,.csv,.ods,.txt" onChange={ler} /></label>
            <Button variant="outline" icon="download" onClick={modelo}>Baixar modelo</Button>
          </div>
          {msg && <div className="note neg" style={{ marginBottom: 12 }}>{msg}</div>}
          {linhas && (
            <>
              <div className="small" style={{ marginBottom: 8 }}><b>{cont("novo")}</b> novos · {cont("existe")} já cadastrados · {cont("repetido")} repetidos · {cont("sem-nome")} sem nome</div>
              <div className="scroll" style={{ maxHeight: 340, overflowY: "auto", border: "1px solid var(--border)", borderRadius: 10 }}>
                <table>
                  <thead><tr><th>Nome</th><th>CPF/CNPJ</th><th>Telefone</th><th>E-mail</th><th>Situação</th></tr></thead>
                  <tbody>{linhas.slice(0, 500).map((x, i) => <tr key={i} className="static"><td className="strong">{x.nome || "—"}</td><td>{x.documento}</td><td>{x.telefone}</td><td>{x.email}</td><td className={x.situacao === "novo" ? "pos" : "muted"}>{LBL[x.situacao]}</td></tr>)}</tbody>
                </table>
              </div>
              <div className="modal-actions"><Button variant="outline" onClick={onClose}>Cancelar</Button><Button disabled={busy || !cont("novo")} onClick={importar}>{busy ? "Importando…" : `Importar ${cont("novo")} clientes`}</Button></div>
            </>
          )}
        </>
      )}
    </Modal>
  );
}

/* ============================================================
   COBRANÇA E CONCILIAÇÃO
============================================================ */
function PixConfigCard() {
  const { db } = useCap();
  const { me, config } = useData();
  const pode = PAPEIS[me.papel]?.pode;
  const [f, setF] = useState(null); const [msg, setMsg] = useState("");
  useEffect(() => { if (!f) setF({ pixTipo: config.pixTipo || "cnpj", pix: config.pix || "", recebedor: config.recebedor || "Moutta e Dinelis Advogados", cidade: config.cidade || "" }); }, [config]);
  if (!f) return null;
  async function salvar(e) { e.preventDefault(); await db.doc("config/escritorio").set({ ...config, ...f }); setMsg("Chave PIX salva."); }
  const teste = pixPayload({ tipo: f.pixTipo, chave: f.pix, nome: f.recebedor, cidade: f.cidade, valor: 100, txid: "TESTE" });
  return (
    <Card>
      <div className="section-title">Chave PIX do escritório</div>
      <form onSubmit={salvar}>
        <div className="row2">
          <Field label="Tipo de chave"><select disabled={!pode} value={f.pixTipo} onChange={e => setF({ ...f, pixTipo: e.target.value })}><option value="cnpj">CNPJ</option><option value="cpf">CPF</option><option value="email">E-mail</option><option value="telefone">Telefone</option><option value="aleatoria">Chave aleatória</option></select></Field>
          <Field label="Chave PIX"><input disabled={!pode} value={f.pix} onChange={e => setF({ ...f, pix: e.target.value })} /></Field>
        </div>
        <Field label="Nome do recebedor (como aparece para o cliente)"><input disabled={!pode} maxLength={25} value={f.recebedor} onChange={e => setF({ ...f, recebedor: e.target.value })} /></Field>
        <Field label="Cidade"><input disabled={!pode} maxLength={15} value={f.cidade} onChange={e => setF({ ...f, cidade: e.target.value })} placeholder="Ex.: Sao Paulo" /></Field>
        {msg && <div className="small gold-t" style={{ marginBottom: 8 }}>{msg}</div>}
        {pode && <Button type="submit">Salvar chave PIX</Button>}
        {f.pix && <div className="hint" style={{ marginTop: 10 }}>Teste: um PIX de R$ 1,00 gera o código <span className="mono" style={{ wordBreak: "break-all" }}>{teste.slice(0, 48)}…</span></div>}
      </form>
    </Card>
  );
}
function HonorariosAbertosCard({ onPix }) {
  const { lancamentos, clientesMap, acoes } = useData();
  const [fil, setFil] = useState("");
  const lista = lancamentos.filter(l => l.tipo === "receita" && ["pendente", "vencido"].includes(statusOf(l))).filter(l => !fil || statusOf(l) === fil).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  return (
    <Card style={{ padding: 0 }}>
      <div className="card-head"><div className="section-title" style={{ margin: 0 }}>Honorários em aberto</div>
        <select className="fselect" value={fil} onChange={e => setFil(e.target.value)} aria-label="Situação"><option value="">Todos</option><option value="vencido">Atrasados</option><option value="pendente">A vencer</option></select></div>
      <div className="hon-list">
        {lista.length === 0 && <Empty>Nenhum honorário em aberto.</Empty>}
        {lista.map(l => { const st = statusOf(l); return (
          <div key={l.id} className="hon-row">
            <button className="hon-main" onClick={() => acoes.abrir(l)}>
              <span className="strong">{clientesMap[l.clienteId]?.nome || "Sem cliente"}</span>
              <span className="tiny muted">{l.descricao} · vence {dataBR(l.vencimento)}</span>
            </button>
            <span className="tabnum strong">{brl(l.valor)}</span>
            <span className={cx("pill", st === "vencido" ? "st-venc" : "st-pend")}><span className="pill-dot" />{st === "vencido" ? "Atrasada" : "Em aberto"}</span>
            <Button small variant="ghost" onClick={() => onPix([l])}>PIX</Button>
          </div>); })}
      </div>
      {(n => n > 0 && <div className="note neg" style={{ margin: "0 16px 14px" }}><Icon name="alert" size={14} /> {n} cobrança(s) vencida(s) sem pagamento confirmado.</div>)(lancamentos.filter(l => l.tipo === "receita" && statusOf(l) === "vencido").length)}
    </Card>
  );
}
function CobrancaView({ onPix }) {
  return (
    <div className="stack-v">
      <div className="page-head"><div><h1>Cobrança e conciliação</h1><div className="page-sub">Honorários por cliente, cobrança via PIX do escritório e conferência do extrato bancário.</div></div></div>
      <div className="note">O PIX gerado aqui é <b>estático</b>: o mesmo tipo de QR/código para cada cobrança, com o valor já embutido, usando a própria chave PIX do escritório, sem custo. Ele <b>não confirma o pagamento sozinho</b>: alguém da equipe confere o extrato e marca a cobrança como paga, ou anexa o extrato em “Conciliar extrato bancário”, e a plataforma já baixa sozinha os pagamentos que identificar com certeza.</div>
      <ConciliacaoCard />
      <div className="grid-2">
        <PixConfigCard />
        <HonorariosAbertosCard onPix={onPix} />
      </div>
    </div>
  );
}

/* ============================================================
   HONORÁRIOS MENSAIS, COBRANÇAS DA COMPETÊNCIA, BOLETO AVULSO
============================================================ */
const TIPOS_COBRANCA = ["Honorário", "Honorário de êxito", "Consultoria", "Serviço avulso", "Acordo / parcela", "Reembolso de custas"];
LIBS.jspdf = ["https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"];
function compLabel(c) { if (!c) return "—"; const [y, m] = c.split("-"); return `${MESES_LONGOS[+m - 1]} de ${y}`; }
function compDe(l) { return l.competencia || mesKey(l.vencimento); }
function situacaoCob(l) { const st = statusOf(l); return st === "pago" ? "pago" : st === "vencido" ? "atrasada" : st === "cancelado" ? "cancelada" : "pendente"; }
const SIT_LBL = { pago: "Pago", atrasada: "Atrasada", pendente: "Pendente", cancelada: "Cancelada" };

async function salvarArquivo(downloads, filename, blob) {
  if (downloads) return downloads.save({ filename, data: blob });
  throw new Error("sem-download");
}
async function exportarXLSX(downloads, filename, abas) {
  await loadLib("xlsx");
  const X = window.XLSX; const wb = X.utils.book_new();
  abas.forEach(a => { const ws = X.utils.aoa_to_sheet(a.linhas); ws["!cols"] = a.linhas[0].map((_, i) => ({ wch: Math.min(48, Math.max(10, ...a.linhas.map(r => String(r[i] ?? "").length))) })); X.utils.book_append_sheet(wb, ws, a.nome.slice(0, 31)); });
  const buf = X.write(wb, { type: "array", bookType: "xlsx" });
  await salvarArquivo(downloads, filename, new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
}
let _logoPng = null;
function logoPng() {
  if (_logoPng) return _logoPng;
  return (_logoPng = new Promise(ok => {
    const img = new Image(); img.onload = () => { const c = document.createElement("canvas"); c.width = c.height = 280; c.getContext("2d").drawImage(img, 0, 0, 280, 280); try { ok(c.toDataURL("image/png")); } catch (e) { ok(null); } }; img.onerror = () => ok(null); img.src = LOGO;
  }));
}
async function pdfRelatorio(downloads, titulo, secoes, filename, cfg) {
  await loadLib("jspdf");
  const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
  const W = 210, M = 14; let y = 18;
  const logo = await logoPng(); if (logo) doc.addImage(logo, "PNG", M, 8, 16, 16);
  doc.setFont("times", "bold"); doc.setFontSize(16); doc.text(cfg.razao || "Moutta & Dinelis Advogados Associados", M + 20, 15);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.text(titulo, M + 20, 21); y = 32;
  const cols = [M, M + 92, M + 128, M + 154];
  for (const s of secoes) {
    if (y > 260) { doc.addPage(); y = 18; }
    doc.setFont("times", "bold"); doc.setFontSize(13); doc.setTextColor(17, 17, 17); doc.text(`${s.nome} (${s.itens.length}) · ${brl(s.itens.reduce((a, l) => a + l.valor, 0))}`, M, y); y += 6;
    doc.setFillColor(17, 17, 17); doc.rect(M, y - 4, W - M * 2, 6, "F"); doc.setTextColor(227, 200, 135); doc.setFont("helvetica", "bold"); doc.setFontSize(8.5);
    ["Cliente", "Vencimento", "Valor", "Situação"].forEach((h, i) => doc.text(h, cols[i] + 1, y)); y += 6;
    doc.setFont("helvetica", "normal"); doc.setTextColor(17, 17, 17);
    if (!s.itens.length) { doc.text("Nenhum cliente nesta situação.", M + 1, y); y += 6; }
    for (const r of s.itens) {
      if (y > 282) { doc.addPage(); y = 18; }
      doc.text(doc.splitTextToSize(r.cliente, 88)[0], cols[0] + 1, y); doc.text(dataBR(r.vencimento), cols[1] + 1, y); doc.text(brl(r.valor), cols[2] + 1, y); doc.text(SIT_LBL[r.sit], cols[3] + 1, y);
      doc.setDrawColor(228, 223, 213); doc.line(M, y + 2, W - M, y + 2); y += 6;
    }
    y += 6;
  }
  await salvarArquivo(downloads, filename, doc.output("blob"));
}

/* ============================================================
   FINANCEIRO NO MODELO DO WAY APP (regras copiadas do código-fonte)
============================================================ */
LIBS.jszip = ["https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"];
const MESES_CAP = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const SIT_REL_LBL = { pago: "Em dia / pagos", atrasada: "Atrasados", pendente: "Pendentes" };
const TITULO_TIPO_PDF = { "Honorário": "Cobrança de honorários advocatícios" };
function mesReferencia(offset = 0) { const h = new Date(); const d = new Date(h.getFullYear(), h.getMonth() + offset, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; }
// Competência = mês do serviço; o vencimento cai no MÊS SEGUINTE, no dia do cliente (padrão 10, no máximo 28).
function mesSeguinte(comp) { const [a, m] = comp.split("-").map(Number); return m === 12 ? `${a + 1}-01` : `${a}-${pad(m + 1)}`; }
function vencimentoNoMes(mesVenc, dia) { return `${mesVenc}-${pad(Math.min(Number(dia) || 10, 28))}`; }
function vencimentoDaCompetencia(comp, dia) { return vencimentoNoMes(mesSeguinte(comp), dia); }
function compLegivel(c) { if (!c) return "—"; const [a, m] = c.split("-").map(Number); return `${MESES_CAP[m - 1] || m}/${a}`; }
function nomeArquivoCobranca(l, cliente) {
  const nome = semAcento(cliente?.nome || "Cliente").replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").replace(/[^\x20-\x7e]/g, "").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 120);
  return `${nome || "Cliente"} - ${compDe(l)}.pdf`;
}
function ehCobranca(l) { return l.tipo === "receita" && !!(l.tipoCobranca || l.competencia); }
function chavePixFormatada(cfg) {
  const d = digitos(cfg.pix);
  if (cfg.pixTipo === "cnpj" && d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  if (cfg.pixTipo === "cpf" && d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  return cfg.pix;
}
const PIX_TIPO_LBL = { cpf: "CPF", cnpj: "CNPJ", email: "e-mail", telefone: "telefone", aleatoria: "chave aleatória" };
function payloadDaCobranca(l, cfg) {
  return pixPayload({ tipo: cfg.pixTipo, chave: cfg.pix, nome: cfg.recebedor, cidade: cfg.cidade, valor: l.valor, txid: "MD" + compDe(l).replace("-", "") + String(l.id || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 14) });
}

/* PDF de uma cobrança: cabeçalho com a logo, campos do cliente, QR Code e chave PIX ao lado, copia e cola embaixo */
async function paginaCobranca(doc, l, cliente, cfg) {
  const W = 210, M = 18; const logo = await logoPng();
  const escuro = [17, 17, 17], cinza = [107, 102, 92], ouro = [154, 118, 49];
  let y = 22;
  if (logo) doc.addImage(logo, "PNG", M, y - 9, 16, 16);
  doc.setFont("times", "bold"); doc.setFontSize(18); doc.setTextColor(...ouro); doc.text(cfg.razao || "Moutta & Dinelis Advogados Associados", M + 21, y);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10.5); doc.setTextColor(...cinza);
  doc.text(TITULO_TIPO_PDF[l.tipoCobranca || "Honorário"] || `Cobrança · ${l.tipoCobranca}`, M + 21, y + 6.5);
  y += 16; doc.setDrawColor(...ouro); doc.setLineWidth(0.45); doc.line(M, y, W - M, y); y += 13;
  const campo = (rot, val) => { doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(...cinza); doc.text(rot, M, y); doc.setFont("helvetica", "bold"); doc.setFontSize(12.5); doc.setTextColor(...escuro); doc.text(doc.splitTextToSize(String(val), 98)[0], M, y + 6); y += 15.5; };
  const yQr = y - 4;
  campo("Cliente", cliente?.nome || "—");
  if (cliente?.documento) campo("CPF/CNPJ", cliente.documento);
  campo("Referente a", compLegivel(compDe(l)) + (l.avulso && l.descricao && !/^Honorário mensal/.test(l.descricao) ? " · " + l.descricao : ""));
  campo("Vencimento", dataBR(l.vencimento));
  campo("Valor", brl(l.valor));
  const temPix = pixConfigurado(cfg);
  if (temPix) {
    const payload = payloadDaCobranca(l, cfg);
    await loadLib("qr");
    const q = window.qrcode(0, "M"); q.addData(payload); q.make();
    const n = q.getModuleCount(), size = 62, cell = size / n, x0 = W - M - size;
    doc.setFillColor(...escuro);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) doc.rect(x0 + c * cell, yQr + r * cell, cell + 0.05, cell + 0.05, "F");
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...cinza);
    doc.text("Pague com PIX — aponte a câmera do banco", x0 + size / 2, yQr + size + 5, { align: "center" });
    doc.text(`Ou pague pela chave PIX (${PIX_TIPO_LBL[cfg.pixTipo] || "chave"}):`, x0, yQr + size + 13);
    doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(...escuro); doc.text(chavePixFormatada(cfg), x0, yQr + size + 19);
    y = Math.max(y, yQr + size + 24);
    doc.setDrawColor(220, 216, 208); doc.setLineWidth(0.2); doc.line(M, y, W - M, y); y += 8;
    doc.setFont("helvetica", "bold"); doc.setFontSize(9.5); doc.setTextColor(...cinza); doc.text("PIX Copia e Cola", M, y); y += 5.5;
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...escuro);
    const ls = doc.splitTextToSize(payload, W - 2 * M); doc.text(ls, M, y); y += ls.length * 4 + 8;
  } else { y += 4; }
  if (l.status === "pago") { doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(45, 122, 82); doc.text(`Pago em ${dataBR(l.pagoEm)}.`, M, y); y += 9; }
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...cinza);
  doc.text("Em caso de dúvidas sobre esta cobrança, entre em contato com o escritório.", M, y);
  const rod = [cfg.endereco, cfg.telefone, cfg.email].filter(Boolean).join(" · ");
  if (rod) { doc.setFontSize(8); doc.text(doc.splitTextToSize(rod, W - 2 * M), M, 287); }
}
async function bytesCobrancaPdf(l, cliente, cfg) {
  await loadLib("jspdf");
  const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
  await paginaCobranca(doc, l, cliente, cfg);
  return doc.output("blob");
}
async function pdfCobrancas(downloads, itens, clientesMap, cfg, filename) {
  if (itens.length === 1) return salvarArquivo(downloads, filename || nomeArquivoCobranca(itens[0], clientesMap[itens[0].clienteId]), await bytesCobrancaPdf(itens[0], clientesMap[itens[0].clienteId], cfg));
  await loadLib("jspdf");
  const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
  for (let i = 0; i < itens.length; i++) { if (i) doc.addPage(); await paginaCobranca(doc, itens[i], clientesMap[itens[i].clienteId], cfg); }
  await salvarArquivo(downloads, filename, doc.output("blob"));
}
/* Baixar todos em PDF: um .zip com um PDF por cliente ("Nome do Cliente - AAAA-MM.pdf") */
async function zipCobrancas(downloads, itens, clientesMap, cfg, comp) {
  await loadLib("jszip");
  const zip = new window.JSZip(); const usados = new Set();
  for (const l of itens) {
    let nome = nomeArquivoCobranca(l, clientesMap[l.clienteId]);
    if (usados.has(nome)) nome = nome.replace(/\.pdf$/, `-${String(l.id).slice(0, 8)}.pdf`);
    usados.add(nome);
    zip.file(nome, await bytesCobrancaPdf(l, clientesMap[l.clienteId], cfg));
  }
  await salvarArquivo(downloads, `cobrancas-${comp}.zip`, await zip.generateAsync({ type: "blob" }));
}

/* Relatório de cobranças por situação (Excel ou PDF deitado), igual ao do Way App */
function linhasRelatorio(lancamentos, clientesMap, comp) {
  const hoje = hojeISO();
  return lancamentos.filter(l => ehCobranca(l) && l.status !== "cancelado" && (!comp || compDe(l) === comp)).map(l => {
    const sit = situacaoCob(l); const cli = clientesMap[l.clienteId];
    return { situacao: sit, nome: cli?.nome || l.descricao || "Cliente", documento: cli?.documento || "", tipo: l.tipoCobranca || "Honorário", competencia: compDe(l), vencimento: dataBR(l.vencimento), vencISO: l.vencimento, valor: l.valor, dias_atraso: sit === "atrasada" ? -diffDias(l.vencimento) : null, pago_em: l.status === "pago" && l.pagoEm ? dataBR(l.pagoEm) : "" };
  }).filter(r => ["pago", "atrasada", "pendente"].includes(r.situacao)).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR") || a.vencISO.localeCompare(b.vencISO));
}
async function xlsxRelatorioSituacao(downloads, linhas, situacao, filename) {
  const aba = (nome, ls, comSit) => {
    const cab = ["Cliente / Razão social", "CPF/CNPJ", "Tipo", "Competência", "Vencimento", "Valor (R$)", ...(comSit ? ["Situação"] : []), "Dias em atraso", "Pago em"];
    const rows = ls.map(l => [l.nome, l.documento, l.tipo, l.competencia, l.vencimento, l.valor / 100, ...(comSit ? [SIT_REL_LBL[l.situacao]] : []), l.dias_atraso ?? "", l.pago_em]);
    const tot = ls.reduce((s, l) => s + l.valor, 0) / 100;
    const linhaTot = cab.map((_, i) => i === 0 ? `Total (${ls.length} cobrança(s))` : i === 5 ? tot : "");
    return { nome, linhas: [cab, ...rows, [], linhaTot] };
  };
  const ordem = { atrasada: 0, pendente: 1, pago: 2 };
  const abas = situacao === "todas"
    ? [aba("Todas", [...linhas].sort((a, b) => ordem[a.situacao] - ordem[b.situacao]), true), ...["atrasada", "pendente", "pago"].map(s => aba(SIT_REL_LBL[s].replace("/", "-"), linhas.filter(l => l.situacao === s), false))]
    : [aba(SIT_REL_LBL[situacao].replace("/", "-"), linhas.filter(l => l.situacao === situacao), false)];
  await exportarXLSX(downloads, filename, abas);
}
async function pdfRelatorioSituacao(downloads, linhas, situacao, comp, cfg, filename) {
  await loadLib("jspdf");
  const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const W = 297, H = 210, M = 12.7; const logo = await logoPng();
  const COR = { atrasada: [179, 38, 30], pendente: [183, 121, 31], pago: [45, 122, 82] };
  const COLS = [["nome", "Cliente / Razão social", 70], ["documento", "CPF/CNPJ", 37], ["tipo", "Tipo", 40], ["competencia", "Competência", 23], ["vencimento", "Vencimento", 25], ["valor", "Valor", 28, 1], ["dias_atraso", "Dias atraso", 20, 1], ["pago_em", "Pago em", 28.6]];
  const titulo = situacao === "todas" ? "Relatório de cobranças por situação" : `Relatório de cobranças: ${SIT_REL_LBL[situacao]}`;
  const sub = `${comp ? `Competência ${compLegivel(comp)}` : "Todas as competências"} · gerado em ${dataBR(hojeISO())}`;
  let y;
  const nova = () => {
    doc.addPage(); y = M + 2;
    if (logo) doc.addImage(logo, "PNG", M, y - 1, 11, 11);
    doc.setFont("times", "bold"); doc.setFontSize(15); doc.setTextColor(154, 118, 49); doc.text(cfg.razao || "Moutta & Dinelis Advogados Associados", M + 15, y + 4);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(17, 17, 17); doc.text(titulo, M + 15, y + 9.5);
    doc.setFontSize(8.5); doc.setTextColor(107, 102, 92); doc.text(sub, W - M, y + 4, { align: "right" });
    y += 15; doc.setDrawColor(154, 118, 49); doc.setLineWidth(0.45); doc.line(M, y, W - M, y); y += 6;
  };
  const cabT = () => {
    doc.setFillColor(17, 17, 17); doc.rect(M, y, W - 2 * M, 6.3, "F"); doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(227, 200, 135);
    let x = M; COLS.forEach(([, t, w, dir]) => { doc.text(t, dir ? x + w - 2 : x + 2, y + 4.3, dir ? { align: "right" } : undefined); x += w; }); y += 6.3;
  };
  const resumo = sits => {
    const gap = 4, w = (W - 2 * M - gap * (sits.length - 1)) / sits.length, h = 18;
    sits.forEach((s, i) => {
      const x = M + i * (w + gap), g = linhas.filter(l => l.situacao === s);
      doc.setFillColor(248, 245, 238); doc.rect(x, y, w, h, "F"); doc.setFillColor(...COR[s]); doc.rect(x, y, 1.4, h, "F");
      doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor(...COR[s]); doc.text(SIT_REL_LBL[s], x + 5, y + 5.5);
      doc.setFontSize(12.5); doc.setTextColor(17, 17, 17); doc.text(brl(g.reduce((a, l) => a + l.valor, 0)), x + 5, y + 11.8);
      doc.setFont("helvetica", "normal"); doc.setFontSize(7.8); doc.setTextColor(107, 102, 92); doc.text(`${g.length} cobrança(s)`, x + 5, y + 16);
    });
    y += h + 8;
  };
  const tabela = (grupo, tit, cor) => {
    if (tit) { if (y > H - 30) nova(); doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(...cor); doc.text(tit, M, y + 1); y += 4.5; }
    if (!grupo.length) { doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(107, 102, 92); doc.text("Nenhuma cobrança nesta situação.", M, y + 3); y += 10; return; }
    if (y > H - 26) nova(); cabT();
    grupo.forEach((l, i) => {
      if (y + 5.6 > H - M - 6) { nova(); cabT(); }
      if (i % 2) { doc.setFillColor(249, 247, 243); doc.rect(M, y, W - 2 * M, 5.6, "F"); }
      let x = M;
      COLS.forEach(([k, , w, dir]) => {
        let v = l[k]; if (k === "valor") v = brl(v); if (k === "dias_atraso") v = v != null ? String(v) : "";
        doc.setFont("helvetica", k === "nome" ? "bold" : "normal"); doc.setFontSize(8); doc.setTextColor(...(k === "dias_atraso" && l.dias_atraso ? COR.atrasada : [17, 17, 17]));
        let t = String(v ?? ""); while (t && doc.getTextWidth(t) > w - 4) t = t.slice(0, -2) + "…";
        doc.text(t, dir ? x + w - 2 : x + 2, y + 4, dir ? { align: "right" } : undefined); x += w;
      });
      y += 5.6;
    });
    doc.setDrawColor(220, 216, 208); doc.line(M, y, W - M, y);
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(17, 17, 17);
    doc.text(`Total: ${brl(grupo.reduce((a, l) => a + l.valor, 0))}  (${grupo.length} cobrança(s))`, W - M - 2, y + 5, { align: "right" }); y += 12;
  };
  nova(); doc.deletePage(1);
  if (situacao === "todas") { const o = ["atrasada", "pendente", "pago"]; resumo(o); o.forEach(s => tabela(linhas.filter(l => l.situacao === s), SIT_REL_LBL[s], COR[s])); }
  else { resumo([situacao]); tabela(linhas.filter(l => l.situacao === situacao)); }
  const np = doc.getNumberOfPages();
  for (let i = 1; i <= np; i++) { doc.setPage(i); doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(107, 102, 92); doc.text("Relatório interno do Financeiro", M, H - 6); doc.text(`Página ${i} de ${np}`, W - M, H - 6, { align: "right" }); }
  await salvarArquivo(downloads, filename, doc.output("blob"));
}
function RelatorioSituacaoCard({ comp }) {
  const { downloads } = useCap();
  const { lancamentos, clientesMap, config } = useData();
  const [periodo, setPeriodo] = useState("competencia"); const [fmt, setFmt] = useState("xlsx");
  const [gerando, setGerando] = useState(null); const [msg, setMsg] = useState("");
  async function gerar(situacao) {
    setGerando(situacao); setMsg("");
    const c = periodo === "competencia" ? comp : null;
    const linhas = linhasRelatorio(lancamentos, clientesMap, c);
    const suf = { todas: "todas", pago: "em-dia", atrasada: "atrasados", pendente: "pendentes" }[situacao];
    const base = `relatorio-cobrancas-${suf}-${c || "todas-competencias"}-${hojeISO()}`;
    try { if (fmt === "pdf") await pdfRelatorioSituacao(downloads, linhas, situacao, c, config || {}, base + ".pdf"); else await xlsxRelatorioSituacao(downloads, linhas, situacao, base + ".xlsx"); }
    catch (e) { setMsg("Não consegui gerar o relatório."); }
    setGerando(null);
  }
  return (
    <Card>
      <div className="section-title">Relatório de clientes por situação</div>
      <div className="small muted" style={{ marginBottom: 12 }}>Gera, em Excel ou PDF, a lista de clientes de cada situação de cobrança. “Todas juntas” traz tudo: no Excel, uma aba geral (coluna Situação) e uma aba para cada situação; no PDF, uma seção para cada situação. Cobranças canceladas não entram.</div>
      <div className="btn-row">
        <select className="fselect" value={periodo} onChange={e => setPeriodo(e.target.value)} aria-label="Período"><option value="competencia">Competência {comp}</option><option value="todas">Todas as competências</option></select>
        <select className="fselect" value={fmt} onChange={e => setFmt(e.target.value)} aria-label="Formato"><option value="xlsx">Excel</option><option value="pdf">PDF</option></select>
        {["pago", "atrasada", "pendente"].map(s => <Button key={s} small variant="outline" icon={fmt === "pdf" ? "file" : "download"} disabled={!!gerando} onClick={() => gerar(s)}>{gerando === s ? "Gerando…" : SIT_REL_LBL[s]}</Button>)}
        <Button small icon="download" disabled={!!gerando} onClick={() => gerar("todas")}>{gerando === "todas" ? "Gerando…" : "Todas juntas"}</Button>
      </div>
      {msg && <div className="note neg" style={{ marginTop: 10 }}>{msg}</div>}
    </Card>
  );
}

/* Honorário mensal por cliente */
function HonorarioMensalCard() {
  const { db, downloads } = useCap();
  const { me, clientes } = useData();
  const pode = PAPEIS[me.papel]?.pode;
  const [ed, setEd] = useState({}); const [busca, setBusca] = useState(""); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false); const [salvando, setSalvando] = useState(null); const [conf, setConf] = useState(false);
  const lista = clientes.slice().sort((a, b) => a.nome.localeCompare(b.nome)).filter(c => !busca || norm(c.nome).includes(norm(busca)));
  const val = c => ed[c.id] || { v: c.honorarioMensal ? centsToInput(c.honorarioMensal) : "", d: String(c.diaVencimento || 10) };
  const sujo = c => { const e = ed[c.id]; return !!e && e.v !== "" && (parseMoney(e.v) !== (c.honorarioMensal || 0) || (parseInt(e.d) || 10) !== (c.diaVencimento || 10) || !c.honorarioAtivo && !c.honorarioMensal); };
  const gravar = async c => { const e = val(c); await db.doc("clientes/" + c.id).update({ honorarioMensal: parseMoney(e.v), diaVencimento: Math.max(1, Math.min(28, parseInt(e.d) || 10)), honorarioAtivo: true, honorarioAtualizadoEm: Date.now(), honorarioAtualizadoPor: me.nome }); };
  async function salvarUm(c) { setSalvando(c.id); await gravar(c); setEd(s => { const n = { ...s }; delete n[c.id]; return n; }); setSalvando(null); }
  const sujos = clientes.filter(sujo);
  async function salvarTodos() { setBusy(true); setConf(false); try { for (const c of sujos) await gravar(c); setEd({}); setMsg(`Honorário de ${sujos.length} cliente(s) atualizado.`); } catch (e) { setMsg("Não consegui atualizar os honorários."); } setBusy(false); }
  async function excel() {
    try {
      const ord = clientes.slice().sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      const tot = ord.filter(c => c.honorarioMensal > 0 && c.honorarioAtivo !== false).reduce((s, c) => s + c.honorarioMensal, 0);
      await exportarXLSX(downloads, `relatorio-financeiro-${hojeISO()}.xlsx`, [{ nome: "Financeiro", linhas: [["Nome / Razão social", "CPF/CNPJ", "Valor do honorário (R$)", "Dia de vencimento", "Situação"], ...ord.map(c => [c.nome, c.documento || "", c.honorarioMensal ? c.honorarioMensal / 100 : "", c.honorarioMensal ? `Dia ${c.diaVencimento || 10}` : "", !c.honorarioMensal ? "Não configurado" : c.honorarioAtivo === false ? "Inativo" : "Ativo"]), [], ["Total (honorários ativos)", "", tot / 100, "", ""]] }]);
    } catch (e) { setMsg("Não consegui gerar o relatório."); }
  }
  const total = clientes.reduce((s, c) => s + (c.honorarioMensal || 0), 0);
  return (
    <Card style={{ padding: 0 }}>
      <div className="card-head wrap-head">
        <div><div className="section-title" style={{ margin: 0 }}>Honorário mensal por cliente</div><div className="tiny muted">{clientes.filter(c => c.honorarioMensal > 0).length} clientes com honorário · {brl(total)} por mês</div></div>
        <div className="btn-row">
          {pode && (!conf ? <Button small icon="check" disabled={!sujos.length || busy} onClick={() => setConf(true)}>{busy ? "Atualizando…" : `Atualizar todos${sujos.length ? " (" + sujos.length + ")" : ""}`}</Button>
            : <span className="btn-row"><span className="small">Atualizar o honorário de {sujos.length} cliente(s)?</span><Button small onClick={salvarTodos}>Sim</Button><Button small variant="outline" onClick={() => setConf(false)}>Não</Button></span>)}
          <Button small variant="outline" icon="download" onClick={excel}>Exportar Excel</Button>
        </div>
      </div>
      <div style={{ padding: "12px 20px 0" }}>
        <div className="small muted" style={{ marginBottom: 10 }}>Altere os valores e dias que quiser na lista e clique em “Atualizar todos” para gravar tudo de uma vez. O dia de vencimento vai de 1 a 28, para existir em qualquer mês.</div>
        <div className="search-box" style={{ maxWidth: "none" }}><Icon name="search" size={16} /><input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar cliente…" aria-label="Buscar cliente" /></div>
        {msg && <div className="note" style={{ marginTop: 10 }}>{msg}</div>}
      </div>
      <div className="hm-list">
        {lista.length === 0 && <Empty>Cadastre ou importe clientes para definir os honorários.</Empty>}
        {lista.map(c => { const e = val(c); return (
          <div key={c.id} className={cx("hm-row", sujo(c) && "dirty")}>
            <div className="hm-nome strong">{c.nome}</div>
            <label className="hm-f"><span className="tiny muted">R$</span><input inputMode="decimal" disabled={!pode} value={e.v} placeholder="0,00" onChange={ev => setEd(s => ({ ...s, [c.id]: { ...e, v: ev.target.value.replace(/[^\d,.]/g, "") } }))} aria-label={"Honorário de " + c.nome} /></label>
            <label className="hm-f dia"><span className="tiny muted">vence dia</span><input type="number" min="1" max="28" disabled={!pode} value={e.d} onChange={ev => setEd(s => ({ ...s, [c.id]: { ...e, d: ev.target.value.replace(/\D/g, "").slice(0, 2) } }))} aria-label={"Dia de vencimento de " + c.nome} /></label>
            {pode && <Button small variant="outline" disabled={salvando === c.id || !(e.v !== "" && (sujo(c) || !c.honorarioMensal))} onClick={() => salvarUm(c)}>{salvando === c.id ? "Salvando…" : c.honorarioMensal ? "Atualizar" : "Definir"}</Button>}
          </div>); })}
      </div>
    </Card>
  );
}

/* Emitir boleto avulso */
function BoletoAvulsoCard({ comp, setComp }) {
  const { db } = useCap();
  const { me, clientes, clientesMap, contas, lancamentos, config } = useData();
  const diaDo = id => clientesMap[id]?.diaVencimento || 10;
  const [f, setF] = useState({ clienteId: "", tipo: "Serviço avulso", valor: "", competencia: mesReferencia(-1), vencimento: vencimentoDaCompetencia(mesReferencia(-1), 10), descricao: "" });
  const [msg, setMsg] = useState(null); const [busy, setBusy] = useState(false);
  if (!PAPEIS[me.papel]?.pode) return null;
  async function emitir(e) {
    e.preventDefault();
    const valor = parseMoney(f.valor);
    if (!f.clienteId || !valor || !f.competencia || !f.vencimento) return setMsg({ erro: true, t: "Selecione o cliente e preencha valor, competência e vencimento." });
    if (!pixConfigurado(config)) return setMsg({ erro: true, t: "Configure a chave PIX do escritório antes de emitir boletos (em Cobrança e conciliação)." });
    if (lancamentos.some(l => ehCobranca(l) && l.clienteId === f.clienteId && compDe(l) === f.competencia && (l.tipoCobranca || "Honorário") === f.tipo && l.status !== "cancelado")) return setMsg({ erro: true, t: "Esse cliente já tem uma cobrança desse tipo nessa competência." });
    setBusy(true); setMsg(null);
    try {
      await db.collection("lancamentos").add({
        tipo: "receita", descricao: f.descricao.trim() || `${f.tipo} — ${compLegivel(f.competencia)}`, clienteId: f.clienteId,
        categoria: f.tipo === "Honorário" ? "Honorários contratuais" : f.tipo === "Honorário de êxito" ? "Honorários de êxito" : f.tipo === "Consultoria" ? "Consultoria jurídica" : f.tipo === "Reembolso de custas" ? "Reembolso de custas" : "Outras receitas",
        contaId: contas[0]?.id || null, valor, vencimento: f.vencimento, forma: "PIX", processo: "", obs: "", status: "pendente", pagoEm: null, valorPago: null,
        tipoCobranca: f.tipo, competencia: f.competencia, avulso: true, criadoEm: Date.now(), criadoPor: me.nome,
      });
      setMsg({ t: `Boleto de ${brl(valor)} emitido para ${clientesMap[f.clienteId]?.nome}. Ele aparece em “Cobranças da competência” ${f.competencia}.` });
      setComp(f.competencia);
      setF({ ...f, clienteId: "", valor: "", descricao: "", vencimento: vencimentoDaCompetencia(f.competencia, 10) });
    } catch (err) { setMsg({ erro: true, t: "Não consegui emitir o boleto." }); }
    setBusy(false);
  }
  return (
    <Card>
      <div className="section-title">Emitir boleto</div>
      <div className="small muted" style={{ marginBottom: 12 }}>Para o honorário mensal, use “Gerar cobranças do mês” abaixo. Este é para boleto avulso, de um serviço pontual. O PDF sai com QR Code e chave PIX do escritório.</div>
      <form onSubmit={emitir} className="boleto-grid">
        <Field label="Cliente"><select value={f.clienteId} onChange={e => { const id = e.target.value; setF(b => ({ ...b, clienteId: id, vencimento: vencimentoDaCompetencia(b.competencia, diaDo(id)) })); }}><option value="">Selecionar…</option>{clientes.slice().sort((a, b) => a.nome.localeCompare(b.nome)).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
        <Field label="Tipo de boleto"><select value={f.tipo} onChange={e => setF({ ...f, tipo: e.target.value })}>{TIPOS_COBRANCA.map(t => <option key={t}>{t}</option>)}</select></Field>
        <Field label="Valor (R$)"><MoneyInput value={f.valor} onChange={v => setF({ ...f, valor: v })} /></Field>
        <Field label="Competência"><input type="month" value={f.competencia} onChange={e => { const c = e.target.value; setF(b => ({ ...b, competencia: c, vencimento: c ? vencimentoDaCompetencia(c, diaDo(b.clienteId)) : b.vencimento })); }} /></Field>
        <Field label="Vencimento"><input type="date" value={f.vencimento} onChange={e => setF({ ...f, vencimento: e.target.value })} /></Field>
        <Field label="Descrição (opcional)"><input value={f.descricao} onChange={e => setF({ ...f, descricao: e.target.value })} placeholder="Ex.: Elaboração de contrato" /></Field>
        <div className="boleto-btn"><Button type="submit" icon="guia" disabled={busy}>{busy ? "Emitindo…" : "Emitir boleto"}</Button></div>
      </form>
      {msg && <div className={cx("note", msg.erro && "neg")} style={{ marginTop: 8 }}>{msg.t}</div>}
    </Card>
  );
}

/* Cobranças da competência */
function CobrancasCompetenciaCard({ comp, setComp }) {
  const { db, downloads } = useCap();
  const { me, lancamentos, clientes, clientesMap, contas, config, acoes } = useData();
  const pode = PAPEIS[me.papel]?.pode;
  const [mesVenc, setMesVenc] = useState(mesSeguinte(comp));
  const [busca, setBusca] = useState(""); const [ordem, setOrdem] = useState("vencimento");
  const [res, setRes] = useState(null); const [busy, setBusy] = useState(""); const [confirm, setConfirm] = useState(false); const [delId, setDelId] = useState(null); const [gerandoPdf, setGerandoPdf] = useState(null);
  useEffect(() => { if (comp) setMesVenc(mesSeguinte(comp)); setConfirm(false); }, [comp]);
  const doMes = lancamentos.filter(l => ehCobranca(l) && compDe(l) === comp);
  const lista = doMes.filter(l => !busca.trim() || (clientesMap[l.clienteId]?.nome || "").toLowerCase().includes(busca.trim().toLowerCase())).sort((a, b) => {
    const na = clientesMap[a.clienteId]?.nome || "", nb = clientesMap[b.clienteId]?.nome || "";
    if (ordem === "nome") return na.localeCompare(nb);
    if (ordem === "tipo") return (a.tipoCobranca || "Honorário").localeCompare(b.tipoCobranca || "Honorário") || na.localeCompare(nb);
    return a.vencimento.localeCompare(b.vencimento);
  });
  async function gerarMes() {
    setBusy("gerar"); setRes(null);
    try {
      if (!pixConfigurado(config)) throw new Error("Configure a chave PIX do escritório antes de gerar cobranças (em Cobrança e conciliação).");
      const jaTem = new Set(doMes.map(l => l.clienteId));
      const alvos = clientes.filter(c => c.honorarioMensal > 0 && c.honorarioAtivo !== false && !jaTem.has(c.id));
      let geradas = 0; const erros = [];
      for (const c of alvos) {
        try {
          await db.collection("lancamentos").add({
            tipo: "receita", descricao: `Honorário mensal — ${compLegivel(comp)}`, clienteId: c.id, categoria: "Honorários contratuais", contaId: contas[0]?.id || null,
            valor: c.honorarioMensal, vencimento: mesVenc ? vencimentoNoMes(mesVenc, c.diaVencimento) : vencimentoDaCompetencia(comp, c.diaVencimento), forma: "PIX", processo: "", obs: "", status: "pendente", pagoEm: null, valorPago: null,
            tipoCobranca: "Honorário", competencia: comp, criadoEm: Date.now(), criadoPor: me.nome,
          }); geradas++;
        } catch (e) { erros.push(`${c.nome}: ${e.message || e}`); }
      }
      setRes({ ok: true, t: `${geradas} cobrança(s) gerada(s)${erros.length ? ` — ${erros.length} com erro: ${erros.join("; ")}` : "."}${jaTem.size ? ` ${jaTem.size} cliente(s) já tinham cobrança nesta competência.` : ""}${!geradas && !clientes.some(c => c.honorarioMensal > 0) ? " Nenhum cliente tem honorário mensal definido." : ""}` });
    } catch (e) { setRes({ ok: false, t: e.message }); }
    setBusy("");
  }
  async function baixarTodos() {
    setBusy("zip"); setRes(null);
    try { await zipCobrancas(downloads, doMes.slice().sort((a, b) => a.vencimento.localeCompare(b.vencimento)), clientesMap, config || {}, comp); }
    catch (e) { setRes({ ok: false, t: "Não consegui gerar os PDFs." }); }
    setBusy("");
  }
  async function pdfUm(l) { setGerandoPdf(l.id); try { await pdfCobrancas(downloads, [l], clientesMap, config || {}); } catch (e) { setRes({ ok: false, t: "Não consegui gerar o PDF." }); } setGerandoPdf(null); }
  async function excluirTodos() {
    setBusy("excluir"); setConfirm(false);
    try { for (const l of doMes) await db.doc("lancamentos/" + l.id).delete(); setRes({ ok: true, t: `${doMes.length} cobrança(s) de ${comp} excluída(s).` }); }
    catch (e) { setRes({ ok: false, t: "Não consegui excluir as cobranças." }); }
    setBusy("");
  }
  async function marcar(l, novo) {
    if (novo === "pago") await db.doc("lancamentos/" + l.id).update({ status: "pago", pagoEm: hojeISO(), valorPago: l.valor, baixadoPor: me.nome, atualizadoEm: Date.now() });
    else await db.doc("lancamentos/" + l.id).update({ status: "pendente", pagoEm: null, valorPago: null, atualizadoPor: me.nome, atualizadoEm: Date.now() });
  }
  async function excluir(l) { await db.doc("lancamentos/" + l.id).delete(); setDelId(null); }
  const nPagas = doMes.filter(l => l.status === "pago").length;
  return (
    <Card style={{ padding: 0 }}>
      <div className="card-head wrap-head">
        <div className="section-title" style={{ margin: 0 }}>Cobranças da competência</div>
        <div className="btn-row">
          <label className="mini-f"><span className="tiny muted">Competência</span><input type="month" className="fselect" value={comp} onChange={e => e.target.value && setComp(e.target.value)} /></label>
          {pode && <label className="mini-f" title="Mês de vencimento das cobranças geradas. O dia é o de cada cliente (configurado no honorário)."><span className="tiny muted">Vencimento</span><input type="month" className="fselect" value={mesVenc} onChange={e => setMesVenc(e.target.value)} /></label>}
        </div>
      </div>
      <div style={{ padding: "14px 20px 4px" }}>
        <div className="btn-row" style={{ marginBottom: 12 }}>
          {pode && <Button small icon="repeat" disabled={!!busy} onClick={gerarMes}>{busy === "gerar" ? "Gerando…" : "Gerar cobranças do mês"}</Button>}
          {pode && <Button small variant="outline" icon="download" disabled={!!busy || !doMes.length} onClick={baixarTodos}>{busy === "zip" ? "Baixando…" : "Baixar todos em PDF"}</Button>}
          {pode && (!confirm ? <Button small variant="danger" icon="trash" disabled={!!busy || !doMes.length} onClick={() => setConfirm(true)}>{busy === "excluir" ? "Excluindo…" : "Excluir todos"}</Button>
            : <span className="btn-row"><span className="small">Excluir TODAS as {doMes.length} cobrança(s) de {comp}?{nPagas ? ` ${nPagas} já paga(s) também sai(em) do caixa.` : ""} Essa ação não pode ser desfeita.</span><Button small variant="danger" onClick={excluirTodos}>Sim, excluir</Button><Button small variant="outline" onClick={() => setConfirm(false)}>Não</Button></span>)}
        </div>
        <div className="toolbar" style={{ marginBottom: 6 }}>
          <div className="search-box" style={{ maxWidth: "none" }}><Icon name="search" size={16} /><input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por nome do cliente…" aria-label="Buscar por cliente" /></div>
          <select className="fselect" value={ordem} onChange={e => setOrdem(e.target.value)} aria-label="Ordenar"><option value="vencimento">Ordenar por vencimento</option><option value="nome">Ordenar por nome do cliente</option><option value="tipo">Ordenar por tipo (honorário, consultoria…)</option></select>
        </div>
        {res && <div className={cx("note", !res.ok && "neg")} style={{ margin: "8px 0" }}>{res.t}</div>}
        <div className="small muted">{doMes.length} cobranças · {brl(doMes.reduce((s, l) => s + l.valor, 0))} · recebido {brl(doMes.filter(l => l.status === "pago").reduce((s, l) => s + (l.valorPago ?? l.valor), 0))}</div>
      </div>
      <div className="cob-list">
        {doMes.length === 0 ? <Empty>Nenhuma cobrança gerada para {comp} ainda.</Empty> : lista.length === 0 && <Empty>Nenhum cliente encontrado para “{busca}”.</Empty>}
        {lista.map(l => { const s = situacaoCob(l); return (
          <div key={l.id} className="cob-row">
            <button className="cob-main" onClick={() => acoes.abrir(l)}>
              <span className="strong">{clientesMap[l.clienteId]?.nome || "Cliente"}</span>
              <span className="tiny muted">Vence {dataBR(l.vencimento)}{pode ? " · " + brl(l.valor) : ""}{l.status === "pago" ? " · pago em " + dataBR(l.pagoEm) : ""}</span>
            </button>
            <div className="cob-acts">
              <span className="tag tag-tipo">{l.tipoCobranca || "Honorário"}</span>
              <span className={cx("pill", s === "pago" ? "st-pago" : s === "atrasada" ? "st-venc" : "st-pend")}><span className="pill-dot" />{SIT_LBL[s]}</span>
              <Button small variant="outline" icon="pix" onClick={() => acoes.pix([l])}>Ver PIX</Button>
              {pode && <Button small variant="outline" icon="file" disabled={gerandoPdf === l.id} onClick={() => pdfUm(l)}>{gerandoPdf === l.id ? "Gerando…" : "PDF"}</Button>}
              {pode && (l.status === "pago" ? <Button small variant="outline" onClick={() => marcar(l, "pendente")}>Reverter</Button> : <Button small icon="check" onClick={() => marcar(l, "pago")}>Marcar pago</Button>)}
              {pode && (delId === l.id ? <Button small variant="danger" onClick={() => excluir(l)}>Confirmar exclusão</Button> : <Button small variant="danger" onClick={() => setDelId(l.id)}>Excluir</Button>)}
            </div>
          </div>); })}
      </div>
    </Card>
  );
}
function HonorariosView() {
  // Padrão: mês anterior (em dezembro, a competência a ser cobrada é novembro).
  const [comp, setComp] = useState(mesReferencia(-1));
  return (
    <div className="stack-v">
      <div className="page-head"><div><h1>Honorários mensais</h1><div className="page-sub">Honorários por cliente e cobrança via PIX do escritório.</div></div></div>
      <div className="note">O PIX gerado aqui é <b>estático</b> (o valor já vai embutido em cada cobrança) e funciona com a própria chave PIX do escritório, sem custo. Ele <b>não confirma pagamento sozinho</b>: alguém da equipe confere o extrato e marca a cobrança como paga, ou anexa o extrato em “Cobrança e conciliação”, e a plataforma já baixa sozinha os pagamentos que identificar com certeza.</div>
      <HonorarioMensalCard />
      <BoletoAvulsoCard comp={comp} setComp={setComp} />
      <RelatorioSituacaoCard comp={comp} />
      <CobrancasCompetenciaCard comp={comp} setComp={setComp} />
    </div>
  );
}

/* ============================================================
   CONCILIAÇÃO DO EXTRATO (algoritmo do Way App)
   O app SÓ SUGERE: ninguém é marcado como pago sem alguém conferir e confirmar.
============================================================ */
const PALAVRAS_VAZIAS = new Set(("LTDA ME EPP EIRELI SA S/A SS MEI DE DA DO DAS DOS E EM COM PARA POR COMERCIO SERVICOS SERVICO EMPRESA EMPREENDIMENTOS PARTICIPACOES HOLDING ADMINISTRACAO " +
  "PIX TED DOC TEV TRANSF TRANSFERENCIA RECEBIDO RECEBIDA RECEB CRED CREDITO DEPOSITO DEP PAGAMENTO PAGTO PGTO REC ENVIADO CONTA CORRENTE BANCO AG CC OUTRA INSTITUICAO MESMA " +
  "TITULARIDADE QR CODE CHAVE ESTATICO DINAMICO REMETENTE ORIGEM INTERNET ADVOGADOS ASSOCIADOS").split(" "));
function tokensNome(t) { return semAcento(t).toUpperCase().replace(/[^A-Z0-9 ]/g, " ").split(/\s+/).filter(x => x.length >= 3 && !PALAVRAS_VAZIAS.has(x) && !/^\d+$/.test(x)); }
function documentosNoTexto(e, chaveEscritorio) {
  const a = new Set(); const d = digitos(e.documento); if (d.length === 11 || d.length === 14) a.add(d);
  for (const m of String(e.descricao || "").match(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}|\d{3}\.?\d{3}\.?\d{3}-?\d{2}/g) || []) { const x = digitos(m); if (x.length === 11 || x.length === 14) a.add(x); }
  [].concat(chaveEscritorio || []).forEach(k => k && a.delete(k));
  return [...a];
}
function chavePagador(e, chaveEscritorio) {
  const doc = documentosNoTexto(e, chaveEscritorio).find(d => d.length === 11 || d.length === 14);
  if (doc) return `doc:${doc}`;
  const t = tokensNome(e.descricao); return t.length ? `nome:${t.join(" ")}` : "";
}
function cpfsMascarados(t) { const r = []; for (const m of String(t || "").matchAll(/\*{3}\.?(\d{3})\.?(\d{3})-?\*{2}/g)) r.push(m[1] + m[2]); return r; }
function semelhancaNome(nomeCli, desc) {
  const dc = tokensNome(nomeCli); if (!dc.length) return 0; const de = tokensNome(desc); if (!de.length) return 0;
  let ac = 0; for (const t of dc) if (de.some(e => e === t || (e.length >= 4 && t.startsWith(e)) || (t.length >= 4 && e.startsWith(t)))) ac++;
  return ac / dc.length;
}
const diaN = iso => new Date(`${iso}T12:00:00`).getTime() / 86400000;
function dentroDaJanela(e, c) { return e.data >= `${compDe(c)}-01` && diaN(e.data) - diaN(c.vencimento) <= 120; }
function combinacaoQueSoma(cobs, alvo) {
  const lista = cobs.slice(0, 12); let achada = null;
  (function busca(ini, esc, soma) {
    if (achada) return; if (esc.length >= 2 && soma === alvo) { achada = [...esc]; return; }
    if (esc.length === 4 || soma > alvo) return;
    for (let i = ini; i < lista.length; i++) { esc.push(lista[i]); busca(i + 1, esc, soma + lista[i].valor); esc.pop(); }
  })(0, [], 0);
  return achada;
}
function conciliarExtrato(entradas, lancamentos, clientes, pagadores, chaveEscritorio) {
  const cliMap = Object.fromEntries(clientes.map(c => [c.id, c]));
  const abertas = lancamentos.filter(l => l.tipo === "receita" && ["pendente", "vencido"].includes(statusOf(l))).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const doCliente = id => abertas.filter(c => c.clienteId === id);
  const porDoc = {}; clientes.forEach(c => { const d = digitos(c.documento); if (d.length === 11 || d.length === 14) porDoc[d] = c.id; });
  const conhecidos = Object.fromEntries(pagadores.map(p => [p.chave, p.clienteId]));
  function identificar(e) {
    for (const d of documentosNoTexto(e, chaveEscritorio)) {
      if (porDoc[d]) return { ids: [porDoc[d]], como: "CPF/CNPJ do cadastro", forte: true };
      if (d.length === 14) { const raiz = clientes.filter(c => digitos(c.documento).slice(0, 8) === d.slice(0, 8)); if (raiz.length === 1) return { ids: [raiz[0].id], como: "raiz do CNPJ (filial/matriz)", forte: false }; }
    }
    const ch = chavePagador(e, chaveEscritorio);
    if (ch && conhecidos[ch]) return { ids: [conhecidos[ch]], como: "pagador já confirmado antes", forte: true };
    const descN = semAcento(e.descricao).toUpperCase().replace(/[^A-Z0-9]/g, "");
    const tx = abertas.find(c => { const t = "MD" + compDe(c).replace("-", "") + String(c.id || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 14); return descN.includes(t.toUpperCase()); });
    if (tx) return { ids: [tx.clienteId], como: "identificador do PIX", forte: true };
    const masc = cpfsMascarados(e.descricao);
    if (masc.length) { const c = clientes.filter(c => { const d = digitos(c.documento); return d.length === 11 && masc.includes(d.slice(3, 9)); }); if (c.length === 1) return { ids: [c[0].id], como: "CPF (mascarado) do cadastro", forte: false }; }
    const pn = clientes.map(c => ({ id: c.id, s: semelhancaNome(c.nome, e.descricao) })).filter(x => x.s >= 0.6).sort((a, b) => b.s - a.s);
    if (pn.length) { const m = pn.filter(x => x.s === pn[0].s); return { ids: m.map(x => x.id), como: "nome do cliente", forte: m.length === 1 && pn[0].s >= 0.99 }; }
    return { ids: [], como: "", forte: false };
  }
  const out = [];
  for (const e of entradas) {
    if (!(e.valor > 0)) continue;
    const v = e.valor, id = identificar(e);
    const it = { e, situacao: "nao_identificado", ids: [], opcoes: [], motivo: "" };
    if (id.ids.length) {
      const dc = id.ids.flatMap(doCliente), igual = dc.filter(c => c.valor === v);
      it.opcoes = dc.map(c => c.id);
      if (id.ids.length > 1) { it.situacao = "conferir"; it.motivo = `Nome parecido com mais de um cliente (${id.ids.map(x => cliMap[x]?.nome).join(", ")}).`; if (igual.length === 1) it.ids = [igual[0].id]; }
      else if (igual.length === 1 && id.forte && dentroDaJanela(e, igual[0])) { it.situacao = "sugerido"; it.ids = [igual[0].id]; it.motivo = `Valor exato e pagador identificado pelo ${id.como}.`; }
      else if (igual.length === 1) { it.situacao = "conferir"; it.ids = [igual[0].id]; it.motivo = dentroDaJanela(e, igual[0]) ? `Valor exato; pagador reconhecido só pelo ${id.como}. Confira se é mesmo esse cliente.` : "Valor e cliente batem, mas a data do pagamento está longe do vencimento."; }
      else if (igual.length > 1) { it.situacao = "conferir"; it.ids = [igual[0].id]; it.motivo = `O cliente tem ${igual.length} cobranças em aberto com esse valor. Escolha qual foi paga (sugeri a mais antiga).`; }
      else if (dc.length) { const combo = combinacaoQueSoma(dc, v); it.situacao = "conferir"; if (combo) { it.ids = combo.map(c => c.id); it.motivo = `Parece pagamento de ${combo.length} cobranças juntas (a soma dá o valor exato).`; } else it.motivo = `Cliente reconhecido pelo ${id.como}, mas o valor não bate com nenhuma cobrança em aberto.`; }
      else { it.situacao = "conferir"; it.motivo = `Pagamento de ${cliMap[id.ids[0]]?.nome || "cliente"} reconhecido pelo ${id.como}, mas ele não tem cobrança em aberto (já foi baixada ou ainda não foi gerada?).`; }
    } else {
      const pv = abertas.filter(c => c.valor === v && dentroDaJanela(e, c));
      if (pv.length) { it.situacao = "conferir"; it.opcoes = pv.map(c => c.id); if (pv.length === 1) { it.ids = [pv[0].id]; it.motivo = `Só o valor bate com a cobrança de ${cliMap[pv[0].clienteId]?.nome || "um cliente"}. O pagador não foi reconhecido.`; } else it.motivo = `${pv.length} cobranças em aberto têm esse valor. Escolha de qual cliente é.`; }
    }
    out.push(it);
  }
  const usadas = new Set(), ord = { sugerido: 0, conferir: 1, nao_identificado: 2 };
  for (const it of [...out].sort((a, b) => ord[a.situacao] - ord[b.situacao])) {
    if (it.ids.some(x => usadas.has(x))) { it.ids = []; if (it.situacao === "sugerido") { it.situacao = "conferir"; it.motivo = "Outra entrada do extrato já foi sugerida para essa mesma cobrança. Confira se não é pagamento em duplicidade."; } }
    it.ids.forEach(x => usadas.add(x));
  }
  return out;
}
function chaveExtrato(m, vistos) {
  if (m.fitid) return `fitid:${m.fitid}`;
  const base = `${m.data}|${(m.valor / 100).toFixed(2)}|${semAcento(m.descricao).toUpperCase().replace(/\s+/g, " ").trim()}`;
  vistos[base] = (vistos[base] || 0) + 1; return `${base}|${vistos[base]}`;
}
async function idDaChave(ch) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ch)); return "x" + Array.from(new Uint8Array(b)).slice(0, 12).map(x => x.toString(16).padStart(2, "0")).join(""); }

function ConciliacaoCard() {
  const { db, sample } = useCap();
  const { me, lancamentos, clientes, clientesMap, contas, config } = useData();
  const { docs: extrato } = useCollection("extrato");
  const { docs: pagadores } = useCollection("pagadores");
  const pode = PAPEIS[me.papel]?.pode;
  const [lendo, setLendo] = useState(false); const [aviso, setAviso] = useState(null); const [autoMsg, setAutoMsg] = useState(null);
  const [desmarcados, setDesmarcados] = useState(new Set()); const [mandarConferir, setMandarConferir] = useState(new Set());
  const [escolhas, setEscolhas] = useState({}); const [salvando, setSalvando] = useState(null); const [verNao, setVerNao] = useState(false);
  const [contaId, setContaId] = useState("");
  useEffect(() => { if (!contaId && contas[0]) setContaId(contas[0].id); }, [contas]);
  const chaveEsc = [digitos(config?.pix), digitos(config?.cnpj)].filter(d => d.length === 11 || d.length === 14);
  const abertasL = lancamentos.filter(l => l.tipo === "receita" && ["pendente", "vencido"].includes(statusOf(l))).sort((a, b) => (clientesMap[a.clienteId]?.nome || "").localeCompare(clientesMap[b.clienteId]?.nome || "") || a.vencimento.localeCompare(b.vencimento));
  const cobMap = Object.fromEntries(abertasL.map(l => [l.id, l]));
  const pendentes = extrato.filter(e => (e.status === "aberto" || e.status === "pendente") && e.valor > 0).sort((a, b) => a.data.localeCompare(b.data));
  const resultado = useMemo(() => {
    const r = conciliarExtrato(pendentes, lancamentos, clientes, pagadores, chaveEsc);
    r.forEach(it => { if (it.situacao === "sugerido" && (mandarConferir.has(it.e.id) || it.e.noAuto)) { it.situacao = "conferir"; it.motivo = "Essa baixa automática foi revertida. Escolha a cobrança certa ou ignore."; } });
    return r;
  }, [pendentes.map(e => e.id).join(), lancamentos, clientes, pagadores, mandarConferir, chaveEsc.join()]);
  const sugeridos = resultado.filter(i => i.situacao === "sugerido"), conferir = resultado.filter(i => i.situacao === "conferir"), naoId = resultado.filter(i => i.situacao === "nao_identificado");
  const selecionados = sugeridos.filter(i => !desmarcados.has(i.e.id));
  // Pedido da Caroline: o que o extrato identificar com certeza já é baixado como pago, sem confirmação.
  const processados = useRef(new Set());
  useEffect(() => {
    if (!pode || salvando) return;
    const novos = sugeridos.filter(it => !processados.current.has(it.e.id));
    if (!novos.length) return;
    novos.forEach(it => processados.current.add(it.e.id));
    (async () => {
      setSalvando("auto"); let ok = 0; const erros = [];
      for (const it of novos) { try { await confirmar(it, it.ids, true); ok++; } catch (err) { erros.push(err.message || String(err)); } }
      setSalvando(null);
      if (ok || erros.length) setAutoMsg(m => ({ ok: !erros.length, n: (m?.n || 0) + ok, t: `${(m?.n || 0) + ok} pagamento(s) identificado(s) e já marcado(s) como pago(s) automaticamente.${erros.length ? ` ${erros.length} com erro: ${erros.join("; ")}` : ""}` }));
    })();
  }, [sugeridos.map(i => i.e.id).join(), pode]);
  const autoBaixados = extrato.filter(e => e.status === "conciliado" && e.auto).sort((a, b) => (b.resolvidoEm || 0) - (a.resolvidoEm || 0)).slice(0, 30);
  async function reverterAuto(e) {
    setSalvando(e.id);
    try {
      for (const id of e.cobrancaIds || []) { const c = lancamentos.find(x => x.id === id); if (c && c.conciliadoExtrato === e.id) await db.doc("lancamentos/" + id).update({ status: "pendente", pagoEm: null, valorPago: null, conciliadoExtrato: null, atualizadoPor: me.nome, atualizadoEm: Date.now() }); }
      await db.doc("extrato/" + e.id).update({ status: "aberto", auto: false, noAuto: true, cobrancaIds: [], revertidoPor: me.nome, revertidoEm: Date.now() });
      setAviso({ ok: true, t: "Baixa revertida. A entrada voltou para “Para conferir”." });
    } catch (err) { setAviso({ ok: false, t: "Não consegui reverter: " + (err.message || err) }); }
    setSalvando(null);
  }
  const descCob = c => c ? `${clientesMap[c.clienteId]?.nome || "Cliente"} · ${c.tipoCobranca || c.categoria || "Honorário"} ${compDe(c)} · vence ${dataBR(c.vencimento)} · ${brl(c.valor)}` : "Cobrança";
  async function anexar(ev) {
    const f = ev.target.files?.[0]; ev.target.value = ""; if (!f) return;
    setLendo(true); setAviso(null);
    try {
      const movs = await lerExtrato(f, sample);
      const vistos = {}; const entradas = movs.map(m => ({ ...m, chave: chaveExtrato(m, vistos) })).filter(m => m.valor > 0);
      if (!entradas.length) throw new Error("O extrato não tem nenhuma entrada (crédito) no período.");
      const existentes = new Set(extrato.map(e => e.id)); let novas = 0;
      for (const m of entradas) {
        const id = await idDaChave(m.chave); if (existentes.has(id)) continue;
        await db.doc("extrato/" + id).set({ chave: m.chave, data: m.data, valor: m.valor, descricao: m.descricao || "", documento: m.documento || null, fitid: m.fitid || "", arquivo: f.name, contaId: contaId || null, status: "aberto", cobrancaIds: [], importadoEm: Date.now(), importadoPor: me.nome });
        existentes.add(id); novas++;
      }
      const per = entradas.map(m => m.data).sort();
      setAviso({ ok: true, t: `Extrato lido${f.name.toLowerCase().endsWith(".pdf") ? " (pela IA, confira os valores)" : ""}: ${entradas.length} entrada(s) de ${dataBR(per[0])} a ${dataBR(per[per.length - 1])}. ` + (novas < entradas.length ? `${novas} nova(s); ${entradas.length - novas} já tinha(m) sido anexada(s) antes.` : `${novas} nova(s).`) });
    } catch (err) {
      setAviso({ ok: false, t: err && err.message === "sem-ia" ? "Para ler PDF preciso do assistente de IA, que não está disponível aqui. Use OFX, CSV ou Excel." : (err?.message && !/^[a-z-]+$/.test(err.message) ? err.message : "Não consegui ler o extrato. Tente OFX (o mais preciso), CSV, Excel ou PDF.") });
    }
    setLendo(false);
  }
  async function confirmar(it, ids, auto) {
    const e = it.e; if (!ids.length) return;
    const nota = `Baixa pelo extrato bancário: ${dataBR(e.data)} · ${brl(e.valor)} · ${e.descricao}`.slice(0, 300);
    for (const id of ids) {
      const c = lancamentos.find(x => x.id === id);
      await db.doc("lancamentos/" + id).update({ status: "pago", pagoEm: e.data, valorPago: ids.length === 1 ? e.valor : (c?.valor ?? 0), contaId: e.contaId || c?.contaId || null, forma: "PIX", conciliadoExtrato: e.id, obs: c?.obs ? `${c.obs}\n${nota}` : nota, baixadoPor: me.nome, atualizadoEm: Date.now() });
    }
    await db.doc("extrato/" + e.id).update({ status: "conciliado", cobrancaIds: ids, auto: !!auto, resolvidoEm: Date.now(), resolvidoPor: auto ? me.nome + " (automático)" : me.nome });
    const donos = [...new Set(ids.map(id => lancamentos.find(x => x.id === id)?.clienteId).filter(Boolean))];
    const ch = chavePagador(e, chaveEsc);
    if (donos.length === 1 && ch) await db.doc("pagadores/" + (await idDaChave(ch))).set({ chave: ch, clienteId: donos[0], atualizadoEm: Date.now(), atualizadoPor: me.nome });
  }
  async function confirmarUm(it, ids) { setSalvando(it.e.id); setAviso(null); try { await confirmar(it, ids); } catch (err) { setAviso({ ok: false, t: "Não consegui dar baixa: " + (err.message || err) }); } setSalvando(null); }
  async function confirmarSelecionados() {
    if (!selecionados.length) return; setSalvando("lote"); setAviso(null); let ok = 0; const erros = [];
    for (const it of selecionados) { try { await confirmar(it, it.ids); ok++; } catch (err) { erros.push(err.message || String(err)); } }
    setAviso({ ok: !erros.length, t: `${ok} cobrança(s) marcada(s) como paga(s).${erros.length ? ` ${erros.length} com erro: ${erros.join("; ")}` : ""}` }); setSalvando(null);
  }
  async function ignorar(it) { setSalvando(it.e.id); await db.doc("extrato/" + it.e.id).update({ status: "ignorado", resolvidoEm: Date.now(), resolvidoPor: me.nome }); setSalvando(null); }
  const escolhaDe = it => escolhas[it.e.id] ?? it.ids;
  const alternarEscolha = (it, id) => { const a = escolhaDe(it); setEscolhas(s => ({ ...s, [it.e.id]: a.includes(id) ? a.filter(x => x !== id) : [...a, id] })); };
  const linhaE = e => <div className="conc-mov"><span className="small strong">{dataBR(e.data)} · <span className="pos">{brl(e.valor)}</span></span><span className="tiny muted">{e.descricao || "(sem descrição)"}</span></div>;
  function itemConferencia(it) {
    const esc = escolhaDe(it); const rel = [...new Set([...it.ids, ...it.opcoes, ...esc])].filter(id => cobMap[id]);
    const soma = esc.reduce((s, id) => s + (cobMap[id]?.valor || 0), 0); const ocupado = salvando === it.e.id || salvando === "lote";
    return (
      <div key={it.e.id} className="conc-item">
        {linhaE(it.e)}
        {it.motivo && <div className="tiny conc-motivo"><Icon name="alert" size={13} />{it.motivo}</div>}
        <div className="conc-opts">
          {rel.map(id => <label key={id} className="chk small"><input type="checkbox" checked={esc.includes(id)} onChange={() => alternarEscolha(it, id)} />{descCob(cobMap[id])}</label>)}
          <select className="fselect" value="" onChange={ev => ev.target.value && alternarEscolha(it, ev.target.value)} aria-label="Escolher cobrança"><option value="">{rel.length ? "Outra cobrança em aberto…" : "Escolha a cobrança em aberto que foi paga…"}</option>{abertasL.filter(c => !rel.includes(c.id)).map(c => <option key={c.id} value={c.id}>{descCob(c)}</option>)}</select>
        </div>
        {pode && <div className="btn-row" style={{ marginTop: 8 }}>
          <Button small icon="check" disabled={ocupado || !esc.length} onClick={() => confirmarUm(it, esc)}>{salvando === it.e.id ? "Salvando…" : esc.length > 1 ? `Confirmar ${esc.length} como pagas` : "Confirmar como pago"}</Button>
          <Button small variant="outline" disabled={ocupado} onClick={() => ignorar(it)}>Não é cobrança (ignorar)</Button>
          {esc.length > 0 && soma !== it.e.valor && <span className="tiny neg">Soma das cobranças ({brl(soma)}) diferente da entrada ({brl(it.e.valor)})</span>}
        </div>}
      </div>
    );
  }
  return (
    <Card>
      <div className="conc-head">
        <div className="section-title" style={{ margin: 0 }}>Conciliar extrato bancário</div>
        {pode && <div className="btn-row">
          {contas.length > 1 && <select className="fselect" value={contaId} onChange={e => setContaId(e.target.value)} aria-label="Conta do extrato">{contas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>}
          <label className={cx("btn btn-primary", lendo && "disabled")}><Icon name="upload" size={16} />{lendo ? "Lendo extrato…" : "Anexar extrato"}<input type="file" hidden disabled={lendo} accept=".ofx,.qfx,.csv,.txt,.xlsx,.xls,.pdf" onChange={anexar} /></label>
        </div>}
      </div>
      <p className="small muted">Anexe o extrato da conta do escritório (<b>OFX</b> é o mais preciso; também aceita CSV, Excel .xlsx e PDF). A plataforma compara valor, data, nome e CPF/CNPJ do pagador com as cobranças em aberto. Quando o valor é exato e o pagador é identificado, a cobrança <b>já é marcada como paga</b> (dá para reverter). Os casos com dúvida ficam em “Para conferir”.</p>
      {aviso && <div className={cx("note", !aviso.ok && "neg")} style={{ marginBottom: 12 }}>{aviso.t}</div>}
      {autoMsg && <div className={cx("note", !autoMsg.ok && "neg")} style={{ marginBottom: 12 }}>{autoMsg.t}</div>}
      {resultado.length === 0 && <div className="small muted">Nenhuma entrada do extrato aguardando conferência.</div>}
      {salvando === "auto" && <div className="note" style={{ marginBottom: 12 }}>Dando baixa nos pagamentos identificados…</div>}
      {autoBaixados.length > 0 && (
        <div className="conc-sec">
          <div className="conc-sec-h"><span className="strong small"><Icon name="check" size={14} /> Baixados automaticamente pelo extrato <span className="pill st-pago">{autoBaixados.length}</span></span></div>
          <div className="tiny muted" style={{ marginBottom: 6 }}>Valor exato e pagador identificado: já foram marcados como pagos. Se algum estiver errado, use Reverter.</div>
          {autoBaixados.map(e => (
            <div key={e.id} className="conc-item conc-sug-row">
              <div style={{ flex: 1 }}>{linhaE(e)}<div className="small" style={{ marginTop: 4 }}><b>→ Pago:</b> {(e.cobrancaIds || []).map(id => { const c = lancamentos.find(x => x.id === id); return c ? `${clientesMap[c.clienteId]?.nome || "Cliente"} · ${c.tipoCobranca || c.categoria || "Honorário"} ${compDe(c)} · ${brl(c.valor)}` : "cobrança excluída"; }).join("; ")}</div></div>
              {pode && <Button small variant="outline" disabled={!!salvando} onClick={() => reverterAuto(e)}>{salvando === e.id ? "Revertendo…" : "Reverter"}</Button>}
            </div>
          ))}
        </div>
      )}
      {conferir.length > 0 && <div className="conc-sec"><div className="conc-sec-h"><span className="strong small"><Icon name="alert" size={14} /> Para conferir <span className="pill st-pend">{conferir.length}</span></span></div>{conferir.map(itemConferencia)}</div>}
      {naoId.length > 0 && <div className="conc-sec">
        <button className="link-btn" onClick={() => setVerNao(v => !v)}>{verNao ? "▾" : "▸"} Entradas sem cobrança correspondente ({naoId.length})</button>
        {verNao && <><div className="tiny muted" style={{ margin: "6px 0" }}>Nenhum valor ou pagador bateu com uma cobrança em aberto. Se alguma for de cliente, escolha a cobrança; se não for (rendimento, transferência entre contas etc.), ignore.</div>{naoId.map(itemConferencia)}</>}
      </div>}
    </Card>
  );
}

function AcessoFinanceiroCard() {
  const { db } = useCap();
  const { me, colaboradores } = useData();
  const admin = PAPEIS[me.papel]?.admin;
  async function mudar(c, on) { await db.doc("colaboradores/" + c.id).update({ papel: on ? "financeiro" : "semacesso" }); }
  return (
    <Card>
      <div className="section-title">Acesso financeiro por colaborador(a)</div>
      <div className="small muted" style={{ marginBottom: 10 }}>Quem estiver marcado aqui vê e mexe no financeiro como gestora (valores, chave PIX, PDF, Excel e exclusão de cobrança). Desmarcado, a pessoa não entra no financeiro.</div>
      {colaboradores.map(c => {
        const socio = c.papel === "socio"; const on = socio || c.papel === "financeiro";
        return (
          <label key={c.id} className="acc-row">
            <span><b>{c.nome}</b> <span className="muted">— {PAPEIS[c.papel]?.label || ""}</span></span>
            <span className="acc-r"><span className="tiny muted">{socio ? "Sócio(a)" : on ? "Acesso de gestora" : c.papel === "consulta" ? "Somente consulta" : "Sem acesso"}</span>
              <input type="checkbox" checked={on} disabled={!admin || socio || c.id === me.id} onChange={e => mudar(c, e.target.checked)} /></span>
          </label>
        );
      })}
    </Card>
  );
}

/* ============================================================
   ASSISTENTE FINANCEIRO (IA)
============================================================ */
function contexto(me, d) {
  const abertos = d.lancamentos.filter(l => ["pendente", "vencido"].includes(statusOf(l)));
  const venc = abertos.filter(l => statusOf(l) === "vencido").slice(0, 15).map(l => `${l.tipo === "receita" ? "receber" : "pagar"} ${brl(l.valor)} — ${l.descricao} (${d.clientesMap[l.clienteId]?.nome || "sem cliente"}), venceu ${dataBR(l.vencimento)}`).join("\n") || "nenhum";
  const prox = abertos.filter(l => statusOf(l) === "pendente" && diffDias(l.vencimento) <= 15).slice(0, 15).map(l => `${l.tipo === "receita" ? "receber" : "pagar"} ${brl(l.valor)} — ${l.descricao}, vence ${dataBR(l.vencimento)}`).join("\n") || "nenhum";
  const mes = mesKey(hojeISO());
  const pagos = d.lancamentos.filter(l => l.status === "pago" && mesKey(l.pagoEm) === mes);
  const rec = pagos.filter(l => l.tipo === "receita").reduce((s, l) => s + (l.valorPago ?? l.valor), 0);
  const desp = pagos.filter(l => l.tipo === "despesa").reduce((s, l) => s + (l.valorPago ?? l.valor), 0);
  return [
    "Você é o assistente financeiro interno do escritório Moutta & Dinelis Advogados Associados.",
    "Ajude a equipe a entender a situação financeira, cobranças, fluxo de caixa e organização de honorários. Responda em português do Brasil, de forma objetiva, em poucos parágrafos curtos ou lista curta.",
    "Use apenas os dados abaixo. Se faltar informação, diga claramente. Não invente valores. Para dúvidas tributárias, lembre que a decisão final é do contador.",
    `Hoje: ${dataBR(hojeISO())}. Quem pergunta: ${me.nome}.`,
    `Mês atual: recebido ${brl(rec)}, pago ${brl(desp)}.`,
    `Total a receber em aberto: ${brl(abertos.filter(l => l.tipo === "receita").reduce((s, l) => s + l.valor, 0))}. Total a pagar em aberto: ${brl(abertos.filter(l => l.tipo === "despesa").reduce((s, l) => s + l.valor, 0))}.`,
    `Guias ativas: ${d.guias.filter(g => g.status !== "cancelada").length}.`,
    `Títulos vencidos:\n${venc}`,
    `Vencem nos próximos 15 dias:\n${prox}`,
  ].join("\n");
}
function Assistente() {
  const { sample } = useCap();
  const d = useData();
  const [open, setOpen] = useState(false); const [hist, setHist] = useState([]); const [input, setInput] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState(null);
  const ctl = useRef(null); const body = useRef(null);
  useEffect(() => { if (body.current) body.current.scrollTop = body.current.scrollHeight; }, [hist, busy]);
  if (!sample) return null;
  async function send(t) {
    const texto = (t ?? input).trim(); if (!texto || busy) return;
    setInput(""); setErr(null);
    const nh = [...hist, { role: "user", content: texto }];
    setHist([...nh, { role: "assistant", content: "" }]); setBusy(true);
    const c = new AbortController(); ctl.current = c;
    try {
      const turns = [{ role: "user", content: contexto(d.me, d) + "\n\nPergunta: " + nh[0].content }, ...nh.slice(1)];
      const { text } = await sample(turns, { cache: false, signal: c.signal, onText: ({ text }) => setHist(h => [...h.slice(0, -1), { role: "assistant", content: text }]) });
      setHist(h => [...h.slice(0, -1), { role: "assistant", content: text }]);
    } catch (e) {
      if (e.code !== "cancelled") setErr({ not_granted: "Você optou por não usar o assistente nesta sessão.", rate_limited: "Muitas perguntas em pouco tempo. Aguarde um instante.", sampling_disabled: "O assistente não está disponível para esta conta." }[e.code] || "Não consegui responder agora.");
      setHist(h => h.slice(0, -1));
    } finally { setBusy(false); }
  }
  const sug = ["Quem está inadimplente?", "O que vence nesta semana?", "Como está o caixa deste mês?"];
  return (
    <>
      <button className="ai-fab" onClick={() => setOpen(o => !o)} aria-label="Assistente financeiro"><Icon name={open ? "x" : "sparkles"} size={22} /></button>
      {open && (
        <div className="ai-panel">
          <div className="ai-head"><Icon name="sparkles" size={18} /><div><div className="t1">Assistente financeiro</div><div className="tiny muted">Pergunte sobre caixa, cobranças e vencimentos</div></div></div>
          <div className="ai-body" ref={body}>
            {hist.length === 0 && <div className="ai-sug">{sug.map(s => <button key={s} onClick={() => send(s)}>{s}</button>)}</div>}
            {hist.map((m, i) => <div key={i} className={cx("ai-msg", m.role)}>{m.content || (busy && i === hist.length - 1 ? "Pensando…" : "")}</div>)}
            {err && <div className="neg small">{err}</div>}
          </div>
          <div className="ai-foot">
            <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === "Enter" && send()} placeholder="Digite sua pergunta…" disabled={busy} aria-label="Pergunta" />
            {busy ? <Button small variant="outline" onClick={() => ctl.current?.abort()}>Parar</Button> : <Button small icon="send" onClick={() => send()} disabled={!input.trim()}>Enviar</Button>}
          </div>
        </div>
      )}
    </>
  );
}

/* ============================================================
   APP
============================================================ */
const TITULOS = Object.fromEntries(NAV.map(n => [n.id, n.label]));
function aplicarTema(t) {
  try { if (!t) t = localStorage.getItem("md_fin_tema") || ""; } catch (e) {}
  const r = document.documentElement;
  if (t === "light" || t === "dark") r.setAttribute("data-theme", t); else if (r.dataset.mdTema) r.removeAttribute("data-theme");
  r.dataset.mdTema = t || "";
}
function lerHash() { const h = (location.hash || "").slice(1); return NAV.some(n => n.id === h) || h === "guia" ? h : "painel"; }
function AppShell({ me, onLogout }) {
  const [view, setView] = useState(lerHash());
  const [guiaSel, setGuiaSel] = useState(null);
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const { docs: colaboradores, loading: carregandoCol } = useCollection("colaboradores");
  const { docs: lancRaw, loading } = useCollection("lancamentos");
  const { docs: clientes } = useCollection("clientes");
  const { docs: contas } = useCollection("contas");
  const { docs: guias } = useCollection("guias");
  const { docs: categoriasCustom } = useCollection("categorias");
  const { data: config } = useDocument("config/escritorio");
  const meAtual = colaboradores.find(c => c.id === me.id) || me;
  useEffect(() => { const f = () => { const h = lerHash(); if (h !== "guia") setView(h); }; window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); }, []);
  function go(v) { setView(v); setSearch(""); try { history.replaceState(null, "", "#" + v); } catch (e) {} window.scrollTo(0, 0); }
  function abrirGuia(id) { setGuiaSel(id); setView("guia"); window.scrollTo(0, 0); }
  const lancamentos = lancRaw;
  const categorias = useMemo(() => ({
    receita: [...CATEGORIAS_PADRAO.receita, ...categoriasCustom.filter(c => c.tipo === "receita").map(c => c.nome)],
    despesa: [...CATEGORIAS_PADRAO.despesa, ...categoriasCustom.filter(c => c.tipo === "despesa").map(c => c.nome)],
  }), [categoriasCustom]);
  const byId = arr => Object.fromEntries(arr.map(x => [x.id, x]));
  const data = {
    me: meAtual, colaboradores, lancamentos, clientes, contas, guias, categoriasCustom, categorias, config: config || {},
    clientesMap: byId(clientes), contasMap: byId(contas), guiasMap: byId(guias),
    acoes: {
      novo: (tipo, preset) => setModal({ k: "lanc", tipo, inicial: preset ? { tipo, ...preset } : null }),
      abrir: l => setModal({ k: "det", l }),
      baixar: l => setModal({ k: "baixa", l }),
      novaGuia: cid => setModal({ k: "guia", cid }),
      pix: itens => setModal({ k: "pix", itens }),
    },
  };
  const alertas = useMemo(() => {
    const a = [];
    lancamentos.filter(l => statusOf(l) === "vencido").sort((x, y) => x.vencimento.localeCompare(y.vencimento)).forEach(l => a.push({ tipo: "red", l, texto: `${l.tipo === "receita" ? "A receber" : "A pagar"} vencido: ${l.descricao} · ${brl(l.valor)}` }));
    lancamentos.filter(l => statusOf(l) === "pendente" && diffDias(l.vencimento) >= 0 && diffDias(l.vencimento) <= 2).forEach(l => a.push({ tipo: "gold", l, texto: `${diffDias(l.vencimento) === 0 ? "Vence hoje" : "Vence em " + diffDias(l.vencimento) + "d"}: ${l.descricao} · ${brl(l.valor)}` }));
    return a;
  }, [lancamentos]);
  useEffect(() => { aplicarTema(meAtual.tema); }, [meAtual.tema]);
  if (!carregandoCol && colaboradores.length > 0 && !colaboradores.some(c => c.id === me.id)) return (
    <div className="login-wrap"><div className="login-card"><div className="login-brand"><Logo size={100} /><div className="login-title" style={{ fontSize: 30 }}>Acesso removido</div><div className="login-sub">Seu acesso ao financeiro foi excluído. Fale com um sócio(a) se isso for um engano.</div></div><Button variant="outline" style={{ width: "100%", justifyContent: "center" }} onClick={onLogout}>Sair</Button></div></div>
  );
  if (PAPEIS[meAtual.papel]?.bloqueado) return (
    <div className="login-wrap"><div className="login-card"><div className="login-brand"><Logo size={100} /><div className="login-title" style={{ fontSize: 30 }}>Sem acesso</div><div className="login-sub">{meAtual.nome}, seu acesso ao financeiro não está liberado. Peça a um sócio(a).</div></div><Button variant="outline" style={{ width: "100%", justifyContent: "center" }} onClick={onLogout}>Sair</Button></div></div>
  );
  const lAtual = modal && modal.l ? (lancamentos.find(x => x.id === modal.l.id) || modal.l) : null;
  return (
    <DataCtx.Provider value={data}>
      <div className="app-shell">
        <Sidebar view={view === "guia" ? "guias" : view} go={go} open={menu} setOpen={setMenu} me={meAtual} onLogout={onLogout} />
        <div className="main">
          <header className="header">
            <button className="icon-btn menu-btn" onClick={() => setMenu(true)} aria-label="Menu"><Icon name="menu" /></button>
            <div className="header-title">{view === "guia" ? "Guia" : TITULOS[view]}</div>
            <div style={{ flex: 1 }} />
            <NotifBell items={alertas} onOpen={l => data.acoes.abrir(l)} />
          </header>
          <main className="content">
            {loading && lancamentos.length === 0 ? <div className="center-loading"><div className="spin" />Carregando dados financeiros…</div> : (
              <>
                {view === "painel" && <PainelView go={go} />}
                {view === "honorarios" && <HonorariosView />}
                {view === "receber" && <LancamentosView key="r" tipo="receita" search={search} setSearch={setSearch} />}
                {view === "pagar" && <LancamentosView key="p" tipo="despesa" search={search} setSearch={setSearch} />}
                {view === "guias" && <GuiasView search={search} setSearch={setSearch} abrirGuia={abrirGuia} />}
                {view === "guia" && <GuiaDetalhe guiaId={guiaSel} onBack={() => go("guias")} />}
                {view === "cobranca" && <CobrancaView onPix={itens => data.acoes.pix(itens)} />}
                {view === "fluxo" && <FluxoView />}
                {view === "clientes" && <ClientesView search={search} setSearch={setSearch} abrirGuia={abrirGuia} />}
                {view === "contas" && <ContasView />}
                {view === "relatorios" && <RelatoriosView />}
                {view === "equipe" && <EquipeView />}
                {view === "config" && <ConfigView />}
              </>
            )}
          </main>
        </div>
        {modal?.k === "lanc" && <LancamentoModal tipo={modal.tipo} inicial={modal.inicial} onClose={() => setModal(null)} />}
        {modal?.k === "det" && lAtual && <LancamentoDetalhe l={lAtual} onClose={() => setModal(null)} onEdit={l => setModal({ k: "lanc", tipo: l.tipo, inicial: l })} onBaixa={l => setModal({ k: "baixa", l })} />}
        {modal?.k === "baixa" && lAtual && <BaixaModal l={lAtual} onClose={() => setModal(null)} />}
        {modal?.k === "guia" && <NovaGuiaModal presetCliente={modal.cid} onClose={gid => { setModal(null); if (gid) abrirGuia(gid); }} />}
        {modal?.k === "pix" && <PixModal itens={modal.itens} onClose={() => setModal(null)} go={go} />}
        <Assistente />
      </div>
    </DataCtx.Provider>
  );
}
/* ============================================================
   LOGIN POR E-MAIL (VERSÃO HOSPEDADA COM SUPABASE)
============================================================ */
function AuthShell({ titulo, sub, children }) {
  return (
    <div className="login-wrap"><div className="login-card">
      <div className="login-brand"><Logo size={120} /><div className="login-title">{titulo}</div><div className="login-sub">{sub}</div></div>
      {children}
      <div className="login-foot">Acesso restrito à equipe do escritório</div>
    </div></div>
  );
}
function LoginEmail() {
  const { auth } = useCap();
  const [email, setEmail] = useState(""); const [senha, setSenha] = useState(""); const [ver, setVer] = useState(false);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false); const [modo, setModo] = useState("entrar");
  async function entrar(e) {
    e.preventDefault(); setMsg(""); setBusy(true);
    try {
      if (modo === "esqueci") { await auth.resetPassword(email.trim()); setMsg("Se esse e-mail tiver acesso, enviamos um link para criar uma nova senha."); }
      else if (modo === "criar") { if (senha.length < 6) throw new Error("A senha precisa ter ao menos 6 caracteres."); await auth.signUp(email.trim(), senha); }
      else await auth.signIn(email.trim(), senha);
    } catch (err) { setMsg(modo === "entrar" ? "E-mail ou senha incorretos." : (err && err.message) || "Não foi possível concluir."); }
    setBusy(false);
  }
  return (
    <AuthShell titulo="Financeiro" sub="Controle interno · Moutta & Dinelis Advogados Associados">
      <form onSubmit={entrar}>
        <Field label="E-mail"><input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" autoCapitalize="none" autoFocus /></Field>
        {modo !== "esqueci" && <Field label="Senha"><div className="pw"><input type={ver ? "text" : "password"} value={senha} onChange={e => setSenha(e.target.value)} autoComplete={modo === "criar" ? "new-password" : "current-password"} /><button type="button" className="link-btn" onClick={() => setVer(v => !v)}>{ver ? "ocultar" : "mostrar"}</button></div></Field>}
        {msg && <div className={cx("small", modo === "esqueci" ? "gold-t" : "neg")} style={{ marginBottom: 10 }}>{msg}</div>}
        <Button type="submit" disabled={busy} style={{ width: "100%", justifyContent: "center" }}>{busy ? "Aguarde…" : modo === "esqueci" ? "Enviar link" : modo === "criar" ? "Criar acesso de sócio(a)" : "Entrar"}</Button>
        <div className="tiny muted center" style={{ marginTop: 12 }}>
          {modo === "entrar" ? <button type="button" className="link-btn" onClick={() => { setModo("esqueci"); setMsg(""); }}>Esqueci minha senha</button> : <button type="button" className="link-btn" onClick={() => { setModo("entrar"); setMsg(""); }}>Voltar para o login</button>}
          {modo === "entrar" && auth.semMembros && <><br /><button type="button" className="link-btn" onClick={() => { setModo("criar"); setMsg(""); }}>Primeiro acesso do escritório</button></>}
        </div>
      </form>
    </AuthShell>
  );
}
function NovaSenhaEmail({ onDone }) {
  const { auth } = useCap();
  const [a, setA] = useState(""), [b, setB] = useState(""), [msg, setMsg] = useState("");
  async function salvar(e) {
    e.preventDefault();
    if (a.length < 6 || a !== b) return setMsg("A senha precisa ter ao menos 6 caracteres e ser igual nos dois campos.");
    try { await auth.updatePassword(a); onDone(); } catch (err) { setMsg("Não foi possível salvar. Peça um novo link."); }
  }
  return (
    <AuthShell titulo="Nova senha" sub="Crie sua nova senha de acesso.">
      <form onSubmit={salvar}>
        <Field label="Nova senha"><input type="password" value={a} onChange={e => setA(e.target.value)} autoComplete="new-password" autoFocus /></Field>
        <Field label="Confirmar senha"><input type="password" value={b} onChange={e => setB(e.target.value)} autoComplete="new-password" /></Field>
        {msg && <div className="neg small" style={{ marginBottom: 10 }}>{msg}</div>}
        <Button type="submit" style={{ width: "100%", justifyContent: "center" }}>Salvar e entrar</Button>
      </form>
    </AuthShell>
  );
}
function PrimeiroAcessoEmail({ user }) {
  const { db, auth } = useCap();
  const [f, setF] = useState({ nome: "", conta: "Conta principal", saldo: "" }); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  async function salvar(e) {
    e.preventDefault(); if (!f.nome.trim()) return setMsg("Informe seu nome."); setBusy(true);
    try {
      await db.doc("colaboradores/" + user.id).set({ nome: f.nome.trim(), email: user.email, papel: "socio", cor: CORES[0], criadoEm: Date.now() });
      if (f.conta.trim()) await db.collection("contas").add({ nome: f.conta.trim(), banco: "", saldoInicial: parseMoney(f.saldo), saldoData: hojeISO(), criadoEm: Date.now() });
    } catch (err) { setMsg("Não foi possível salvar. Confira se o script do banco foi executado no Supabase."); setBusy(false); }
  }
  return (
    <AuthShell titulo="Bem-vinda" sub={"Primeiro acesso · " + user.email}>
      <form onSubmit={salvar}>
        <Field label="Seu nome"><input value={f.nome} onChange={e => setF({ ...f, nome: e.target.value })} autoFocus /></Field>
        <div className="row2">
          <Field label="Conta bancária"><input value={f.conta} onChange={e => setF({ ...f, conta: e.target.value })} /></Field>
          <Field label="Saldo atual (R$)"><MoneyInput value={f.saldo} onChange={v => setF({ ...f, saldo: v })} /></Field>
        </div>
        {msg && <div className="neg small" style={{ marginBottom: 10 }}>{msg}</div>}
        <Button type="submit" disabled={busy} style={{ width: "100%", justifyContent: "center" }}>Começar a usar</Button>
        <div className="center" style={{ marginTop: 10 }}><button type="button" className="link-btn" onClick={() => auth.signOut()}>Sair</button></div>
      </form>
    </AuthShell>
  );
}
function AppEmail() {
  const caps = useCap(); const { auth, db } = caps;
  const [user, setUser] = useState(undefined); const [recovery, setRecovery] = useState(false);
  const [me, setMe] = useState(null); const [semMembros, setSemMembros] = useState(false);
  useEffect(() => auth.onChange((evt, u) => { setUser(u || null); if (evt === "PASSWORD_RECOVERY") setRecovery(true); }), []);
  useEffect(() => {
    setMe(null);
    if (!user) { auth.temMembros().then(t => setSemMembros(!t)).catch(() => {}); return; }
    return db.doc("colaboradores/" + user.id).onSnapshot(s => {
      if (s.exists) setMe({ id: user.id, email: user.email, ...s.data() });
      else auth.temMembros().then(t => setMe({ semAcesso: true, primeiro: !t })).catch(() => setMe({ semAcesso: true }));
    });
  }, [user && user.id]);
  auth.semMembros = semMembros;
  if (user === undefined) return <div className="center-loading full"><div className="spin" /></div>;
  if (recovery && user) return <NovaSenhaEmail onDone={() => setRecovery(false)} />;
  if (!user) return <LoginEmail />;
  if (!me) return <div className="center-loading full"><div className="spin" /></div>;
  if (me.semAcesso && me.primeiro) return <PrimeiroAcessoEmail user={user} />;
  if (me.semAcesso) return <AuthShell titulo="Sem acesso" sub={user.email}><p className="small center">Seu e-mail ainda não foi liberado. Peça a um sócio(a) para cadastrar você em Equipe.</p><Button variant="outline" style={{ width: "100%", justifyContent: "center" }} onClick={() => auth.signOut()}>Sair</Button></AuthShell>;
  return <AppShell me={me} onLogout={() => auth.signOut()} />;
}

class Protecao extends React.Component {
  constructor(p) { super(p); this.state = { erro: null }; }
  static getDerivedStateFromError(erro) { return { erro }; }
  componentDidCatch(erro, info) { try { console.error("Erro na tela:", erro, info && info.componentStack); } catch (e) {} }
  render() {
    if (!this.state.erro) return this.props.children;
    return (
      <div className="center-loading full" style={{ color: "#CFC3A6", padding: 24, textAlign: "center" }}>
        <img src={LOGO} width="80" height="80" alt="" style={{ borderRadius: 999 }} />
        <div style={{ fontFamily: "var(--serif)", fontSize: 24, fontWeight: 700, color: "#F1E3BC" }}>Algo deu errado ao abrir esta tela</div>
        <div className="small" style={{ maxWidth: 520 }}>Os seus dados estão salvos. Recarregue a página; se continuar, envie esta mensagem para o suporte: <code style={{ color: "#E3C887" }}>{String(this.state.erro && this.state.erro.message || this.state.erro).slice(0, 200)}</code></div>
        <button className="btn btn-primary" onClick={() => location.reload()}>Recarregar</button>
      </div>
    );
  }
}
function App() {
  const [caps, setCaps] = useState({ status: "loading", db: null, sample: null, assets: null, downloads: null });
  const [me, setMe] = useState(null);
  useEffect(() => {
    let off = false;
    (async () => {
      const w = window.claude;
      if (!w || !w.use) { setCaps({ status: "ready", db: null, sample: null, assets: null, downloads: null }); return; }
      const [db, sample, assets, downloads, auth] = await Promise.all(["db", "sample", "assets", "downloads", "auth"].map(n => w.use(n).catch(() => null)));
      if (!off) setCaps({ status: "ready", db, sample, assets, downloads, auth });
    })();
    return () => { off = true; };
  }, []);
  useEffect(() => {
    if (!caps.db || me) return;
    let id = null; try { id = localStorage.getItem("md_fin_login"); } catch (e) {}
    if (!id) return;
    caps.db.doc("colaboradores/" + id).get().then(s => { if (s.exists && s.data().senhaHash) setMe({ id: s.id, ...s.data() }); }).catch(() => {});
  }, [caps.db]);
  function login(c) { setMe(c); try { localStorage.setItem("md_fin_login", c.id); } catch (e) {} }
  function logout() { setMe(null); try { localStorage.removeItem("md_fin_login"); } catch (e) {} }
  if (caps.auth) return <CapCtx.Provider value={caps}><AppEmail /></CapCtx.Provider>;
  if (caps.status === "loading") return <div className="center-loading full"><img src={LOGO} width="90" height="90" alt="" style={{ borderRadius: 999 }} /><div className="spin" /></div>;
  return <CapCtx.Provider value={caps}>{!me ? <LoginScreen onLogin={login} /> : !me.senhaHash ? <TrocarSenhaObrigatoria me={me} onDone={login} /> : <AppShell me={me} onLogout={logout} />}</CapCtx.Provider>;
}
aplicarTema();
ReactDOM.createRoot(document.getElementById("root")).render(<Protecao><App /></Protecao>);
