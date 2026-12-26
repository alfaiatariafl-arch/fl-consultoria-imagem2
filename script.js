const DB_NAME = "FLConsultoriaImagem";
const DB_VERSION = 1;
const STORE = "clientes";
let db;
let fotoAtual = "";
let avisoTimer;

const $ = id => document.getElementById(id);

function abrirBanco() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = e => {
      if (!e.target.result.objectStoreNames.contains(STORE)) {
        e.target.result.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => { db = req.result; resolve(db); };
    req.onerror = () => reject(req.error);
  });
}

function obterTodos() {
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

function obterCliente(id) {
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function gravarCliente(cliente) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(cliente);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

function excluirCliente(id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

function aviso(texto) {
  $("toast").textContent = texto;
  $("toast").classList.add("show");
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => $("toast").classList.remove("show"), 2800);
}

function seguro(v = "") {
  return String(v).replace(/[&<>"']/g, c => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  })[c]);
}

function iniciais(nome = "") {
  return nome.trim().split(/\s+/).slice(0,2).map(p => p[0] || "").join("").toUpperCase();
}

function imagemCliente(c, classe = "client-avatar") {
  return c.foto
    ? `<div class="${classe}"><img src="${c.foto}" alt="Foto do cliente"></div>`
    : `<div class="${classe}">${seguro(iniciais(c.nome))}</div>`;
}

function irPara(tela) {
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.querySelectorAll(".nav-button").forEach(v => v.classList.remove("active"));
  $("view-" + tela).classList.add("active");
  document.querySelector(`.nav-button[data-view="${tela}"]`)?.classList.add("active");
  $("sidebar").classList.remove("open");
  if (tela === "inicio" || tela === "clientes") atualizarPainel();
}

document.addEventListener("click", e => {
  const go = e.target.closest("[data-go]");
  if (go) {
    if (go.dataset.go === "cadastro") novoCadastro();
    else irPara(go.dataset.go);
    return;
  }

  const nav = e.target.closest(".nav-button");
  if (nav) irPara(nav.dataset.view);

  const acao = e.target.closest("[data-action]");
  if (acao) {
    const id = acao.dataset.id;
    if (acao.dataset.action === "edit") editarCliente(id);
    if (acao.dataset.action === "delete") apagarCliente(id);
    if (acao.dataset.action === "pdf") gerarPDF(id);
  }
});

$("menuButton").addEventListener("click", () => $("sidebar").classList.toggle("open"));

function valoresMarcados(nome) {
  return [...document.querySelectorAll(`input[name="${nome}"]:checked`)].map(i => i.value);
}

function definirMarcados(nome, valores = []) {
  const conjunto = new Set(valores);
  document.querySelectorAll(`input[name="${nome}"]`).forEach(i => {
    i.checked = conjunto.has(i.value);
  });
}

function campo(id) { return $(id).value.trim(); }
function preencher(id, valor) { $(id).value = valor || ""; }

function camposMedidas() {
  return {
    torax: campo("mTorax"), cintura: campo("mCintura"),
    quadril: campo("mQuadril"), ombro: campo("mOmbro"),
    manga: campo("mManga"), paleto: campo("mPaleto"),
    calca: campo("mCalca"), pescoco: campo("mPescoco"),
    observacoes: campo("measureNotes")
  };
}

function definirMedidas(m = {}) {
  preencher("mTorax",m.torax); preencher("mCintura",m.cintura);
  preencher("mQuadril",m.quadril); preencher("mOmbro",m.ombro);
  preencher("mManga",m.manga); preencher("mPaleto",m.paleto);
  preencher("mCalca",m.calca); preencher("mPescoco",m.pescoco);
  preencher("measureNotes",m.observacoes);
}

function progressoChecklist() {
  const itens = [...document.querySelectorAll('input[name="steps"]')];
  const feitos = itens.filter(i => i.checked).length;
  const total = itens.length;
  const percentual = total ? Math.round(feitos / total * 100) : 0;

  $("checkPercent").textContent = percentual + "%";
  $("checkBar").style.width = percentual + "%";
  $("checkFace").textContent = percentual === 100 ? "😊" : percentual >= 50 ? "🙂" : "😕";
  $("checkMessage").textContent =
    percentual === 100 ? "Todas as etapas concluídas." :
    percentual >= 50 ? "A consultoria está avançando." :
    "Vamos avançar com a consultoria.";

  return { feitos, total, percentual, itens: itens.filter(i => i.checked).map(i => i.value) };
}

document.querySelectorAll('input[name="steps"]').forEach(i => {
  i.addEventListener("change", progressoChecklist);
});

async function carregarFoto(arquivo) {
  if (!arquivo) return "";
  if (!arquivo.type.startsWith("image/")) throw new Error("Escolha uma imagem.");
  if (arquivo.size > 5 * 1024 * 1024) throw new Error("A foto deve ter até 5 MB.");

  // Reduz a imagem para poupar espaço no armazenamento local.
  const data = await new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(leitor.result);
    leitor.onerror = reject;
    leitor.readAsDataURL(arquivo);
  });

  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const max = 900;
      const escala = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * escala);
      canvas.height = Math.round(img.height * escala);
      canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
      resolve(canvas.toDataURL("image/jpeg",0.82));
    };
    img.onerror = () => resolve(data);
    img.src = data;
  });
}

function atualizarFoto() {
  $("photoPreview").innerHTML = fotoAtual
    ? `<img src="${fotoAtual}" alt="Foto do cliente">`
    : "FOTO";
}

$("clientPhoto").addEventListener("change", async e => {
  try {
    if (!e.target.files[0]) return;
    fotoAtual = await carregarFoto(e.target.files[0]);
    atualizarFoto();
    aviso("Foto adicionada.");
  } catch (erro) {
    aviso(erro.message);
    e.target.value = "";
  }
});

$("removePhoto").addEventListener("click", () => {
  fotoAtual = "";
  $("clientPhoto").value = "";
  atualizarFoto();
});

function limparFormulario() {
  $("clientForm").reset();
  $("clientId").value = "";
  fotoAtual = "";
  atualizarFoto();
  definirMedidas();
  definirMarcados("styles");
  definirMarcados("colors");
  definirMarcados("pieces");
  definirMarcados("steps");
  progressoChecklist();
  $("formTitle").textContent = "Novo cliente";
}

function novoCadastro() {
  limparFormulario();
  irPara("cadastro");
  $("clientName").focus();
}

function montarDados(id, anterior) {
  const checklist = progressoChecklist();

  return {
    id,
    nome: campo("clientName"),
    telefone: campo("clientPhone"),
    nascimento: campo("clientBirth"),
    profissao: campo("clientProfession"),
    consultor: $("clientConsultant").value,
    objetivo: campo("clientGoal"),

    perguntas: {
      q1: campo("q1"), q2: campo("q2"), q3: campo("q3"),
      q4: campo("q4"), q5: campo("q5")
    },

    estilos: valoresMarcados("styles"),
    observacoesEstilo: campo("styleNotes"),
    medidas: camposMedidas(),
    cores: valoresMarcados("colors"),
    observacoesCores: campo("colorNotes"),
    pecas: valoresMarcados("pieces"),
    observacoesPecas: campo("piecesNotes"),
    checklist,
    recomendacoes: campo("recommendations"),
    foto: fotoAtual,

    criadoEm: anterior?.criadoEm || new Date().toISOString(),
    atualizadoEm: new Date().toISOString()
  };
}

$("clientForm").addEventListener("submit", async e => {
  e.preventDefault();

  const id = $("clientId").value || (
    crypto.randomUUID ? crypto.randomUUID() : String(Date.now())
  );

  try {
    const anterior = await obterCliente(id);
    const cliente = montarDados(id, anterior);
    await gravarCliente(cliente);
    aviso(anterior ? "Ficha atualizada." : "Cliente cadastrado.");
    limparFormulario();
    irPara("clientes");
  } catch (erro) {
    console.error(erro);
    aviso("Não foi possível salvar. Verifique o espaço disponível.");
  }
});

function carregarDadosAntigos(c) {
  preencher("clientName",c.nome);
  preencher("clientPhone",c.telefone);
  preencher("clientBirth",c.nascimento);
  preencher("clientProfession",c.profissao);
  preencher("clientConsultant",c.consultor);
  preencher("clientGoal",c.objetivo);

  const p = c.perguntas || {};
  ["q1","q2","q3","q4","q5"].forEach(k => preencher(k,p[k]));

  definirMarcados("styles",c.estilos || []);
  preencher("styleNotes",c.observacoesEstilo || c.estilo);
  definirMedidas(c.medidas || {});
  definirMarcados("colors",c.cores || []);
  preencher("colorNotes",c.observacoesCores);
  definirMarcados("pieces",c.pecas || []);
  preencher("piecesNotes",c.observacoesPecas);
  definirMarcados("steps",c.checklist?.itens || c.etapas || []);
  preencher("recommendations",c.recomendacoes || c.consultNotes);
  fotoAtual = c.foto || "";
  atualizarFoto();
  progressoChecklist();
}

async function editarCliente(id) {
  const c = await obterCliente(id);
  if (!c) return aviso("Cadastro não encontrado.");
  limparFormulario();
  $("clientId").value = c.id;
  carregarDadosAntigos(c);
  $("formTitle").textContent = "Ficha do cliente";
  irPara("cadastro");
}

async function apagarCliente(id) {
  const c = await obterCliente(id);
  if (!c || !confirm(`Excluir o cadastro de ${c.nome}?`)) return;
  await excluirCliente(id);
  aviso("Cadastro excluído.");
  atualizarPainel();
}

function cartao(c) {
  const pct = c.checklist?.percentual || 0;
  return `
    <article class="client-card">
      ${imagemCliente(c)}
      <div class="client-info">
        <strong>${seguro(c.nome)}</strong>
        <span>${seguro(c.consultor || "Consultor não definido")}</span>
        <span>${pct}% da consultoria concluída</span>
      </div>
      <div class="client-actions">
        <button data-action="edit" data-id="${seguro(c.id)}">Abrir ficha</button>
        <button data-action="pdf" data-id="${seguro(c.id)}">Relatório</button>
        <button data-action="delete" data-id="${seguro(c.id)}">Excluir</button>
      </div>
    </article>`;
}

async function atualizarPainel() {
  if (!db) return;
  const clientes = await obterTodos();
  clientes.sort((a,b) => new Date(b.atualizadoEm || b.criadoEm) - new Date(a.atualizadoEm || a.criadoEm));

  $("totalClientes").textContent = clientes.length;
  $("totalConsultorias").textContent = clientes.filter(c =>
    (c.estilos?.length || 0) || (c.cores?.length || 0) ||
    c.recomendacoes || c.estilo || c.caimento
  ).length;

  $("recentClients").innerHTML = clientes.length
    ? clientes.slice(0,4).map(cartao).join("")
    : '<p class="empty-state">Os clientes aparecerão aqui.</p>';

  renderizarLista(clientes);
}

function renderizarLista(clientes) {
  const busca = $("searchClients").value.trim().toLocaleLowerCase("pt-BR");
  const filtrados = clientes.filter(c =>
    (c.nome || "").toLocaleLowerCase("pt-BR").includes(busca) ||
    (c.telefone || "").toLocaleLowerCase("pt-BR").includes(busca)
  );
  $("clientList").innerHTML = filtrados.length
    ? filtrados.map(cartao).join("")
    : '<p class="empty-state">Nenhum cliente encontrado.</p>';
}

$("searchClients").addEventListener("input", atualizarPainel);

function escaparRelatorio(v = "") {
  return seguro(v).replace(/\n/g,"<br>");
}

async function gerarPDF(id) {
  const janela = window.open("", "_blank");
  if (!janela) return aviso("Permita a abertura de janelas para gerar o relatório.");

  const c = await obterCliente(id);
  if (!c) { janela.close(); return aviso("Cliente não encontrado."); }

  const bloco = (titulo, texto) => `
    <section><h2>${titulo}</h2><p>${escaparRelatorio(texto || "Não informado")}</p></section>`;

  const p = c.perguntas || {};
  const perguntas = [
    ["Ocasiões",p.q1],["Imagem desejada",p.q2],["Peças favoritas",p.q3],
    ["Preferências",p.q4],["Dificuldades",p.q5]
  ].map(([t,v]) => `<p><b>${t}:</b> ${escaparRelatorio(v || "Não informado")}</p>`).join("");

  const medidas = c.medidas || {};
  const medidasTexto = Object.entries({
    "Tórax":medidas.torax,"Cintura":medidas.cintura,"Quadril":medidas.quadril,
    "Ombro":medidas.ombro,"Manga":medidas.manga,"Paletó":medidas.paleto,
    "Calça":medidas.calca,"Pescoço":medidas.pescoco
  }).filter(([,v]) => v).map(([k,v]) => `${k}: ${v} cm`).join(" · ");

  janela.document.open();
  janela.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>FL - ${seguro(c.nome)}</title>
  <style>
  body{font-family:Arial,sans-serif;color:#383B35;max-width:820px;margin:35px auto;padding:0 25px}
  header{display:flex;align-items:center;gap:18px;border-bottom:2px solid #7C8775;padding-bottom:18px}
  header img{width:60px;height:60px;object-fit:contain}h1{font-family:Georgia,serif;font-size:25px;font-weight:normal;margin:0}
  header p{font-size:10px;letter-spacing:2px;color:#7C8775}
  .profile{display:flex;gap:18px;align-items:center;margin:25px 0}
  .profile img{width:95px;height:95px;object-fit:cover;border-radius:5px}
  .name{font-family:Georgia,serif;font-size:23px}
  .meta{font-size:12px;color:#777;line-height:1.8}
  section{margin:22px 0}h2{font-family:Georgia,serif;font-size:17px;font-weight:normal;color:#65725F;border-bottom:1px solid #E6E1D7;padding-bottom:7px}
  p{font-size:12px;line-height:1.7}footer{margin-top:35px;border-top:1px solid #ddd;padding-top:12px;text-align:center;color:#999;font-size:10px}
  @media print{body{margin:15mm auto}}
  </style></head><body>
  <header><img src="logo.png" alt="FL"><div><h1>Consultoria de Imagem</h1><p>FL ALFAIATARIA</p></div></header>
  <div class="profile">${c.foto?`<img src="${c.foto}" alt="Cliente">`:""}<div><div class="name">${seguro(c.nome)}</div><div class="meta">Telefone: ${seguro(c.telefone || "Não informado")}<br>Profissão: ${seguro(c.profissao || "Não informada")}<br>Consultor: ${seguro(c.consultor || "Não definido")}<br>Objetivo: ${seguro(c.objetivo || "Não informado")}</div></div></div>
  ${bloco("Construção da imagem",perguntas)}
  ${bloco("Estilo pessoal",(c.estilos || []).join(", ") + (c.observacoesEstilo ? " · " + c.observacoesEstilo : ""))}
  ${bloco("Medidas",medidasTexto + (medidas.observacoes ? " · " + medidas.observacoes : ""))}
  ${bloco("Cores que favorecem",(c.cores || []).join(", ") + (c.observacoesCores ? " · " + c.observacoesCores : ""))}
  ${bloco("Peças adquiridas",(c.pecas || []).join(", ") + (c.observacoesPecas ? " · " + c.observacoesPecas : ""))}
  ${bloco("Recomendações",c.recomendacoes)}
  ${bloco("Acompanhamento",`${c.checklist?.percentual || 0}% concluído · ${(c.checklist?.itens || []).join(", ") || "Nenhuma etapa marcada"}`)}
  <footer>FL Alfaiataria · Elegância em cada detalhe.</footer>
  <script>window.onload=()=>setTimeout(()=>window.print(),600);<\/script>
  </body></html>`);
  janela.document.close();
}

$("exportBackup").addEventListener("click", async () => {
  const dados = await obterTodos();
  const blob = new Blob([JSON.stringify({
    sistema:"FL Consultoria de Imagem",versao:2,exportadoEm:new Date().toISOString(),clientes:dados
  },null,2)],{type:"application/json"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `FL-backup-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
  aviso("Backup exportado.");
});

$("importBackup").addEventListener("change", async e => {
  const arquivo = e.target.files[0];
  if (!arquivo) return;
  try {
    const dados = JSON.parse(await arquivo.text());
    const clientes = Array.isArray(dados) ? dados : dados.clientes;
    if (!Array.isArray(clientes)) throw new Error("Arquivo de backup inválido.");
    if (!confirm("A restauração substituirá os cadastros atuais. Continuar?")) return;

    const tx = db.transaction(STORE,"readwrite");
    const store = tx.objectStore(STORE);
    store.clear();
    clientes.forEach(c => { if (c && c.id && c.nome) store.put(c); });
    tx.oncomplete = () => { aviso("Backup restaurado."); atualizarPainel(); };
    tx.onerror = () => aviso("Erro ao restaurar backup.");
  } catch (erro) {
    aviso(erro.message || "Não foi possível ler o backup.");
  } finally {
    e.target.value = "";
  }
});

async function iniciar() {
  try {
    await abrirBanco();
    await atualizarPainel();
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
      navigator.serviceWorker.register("./service-worker.js").catch(console.error);
    }
  } catch (erro) {
    console.error(erro);
    aviso("Não foi possível iniciar o sistema.");
  }
}

iniciar();