'use strict';

/**
 * Empty-Bus - tela do mapa (Leaflet + OpenStreetMap)
 *  - Mapa centrado no Recife com paradas (exemplo), popup e favoritos
 *  - Geolocalização do usuário
 *  - Alternância de camada (ruas / satélite)
 *  - Busca por parada ou linha (também via #mapa?q=)
 *  - Painel inferior com listas de favoritos e paradas
 *
 * As coordenadas são aproximadas: troque PARADAS por dados da sua API.
 */
(() => {
  // ---------- Dados (exemplo) ----------
  const PARADAS = [
    { id: 'ti-joana-bezerra', nome: 'Terminal Integrado Joana Bezerra', lat: -8.0716, lng: -34.8894, linhas: ['307'] },
    { id: 'terminal-central', nome: 'Terminal Central', lat: -8.0631, lng: -34.8808, linhas: ['201'] },
    { id: 'boa-vista', nome: 'Boa Vista', lat: -8.0589, lng: -34.8896, linhas: ['412'] },
    { id: 'derby', nome: 'Praça do Derby', lat: -8.0536, lng: -34.8995, linhas: ['518', '201'] },
    { id: 'marco-zero', nome: 'Marco Zero', lat: -8.0630, lng: -34.8711, linhas: ['201', '307'] },
    { id: 'boa-viagem', nome: 'Boa Viagem', lat: -8.1190, lng: -34.9000, linhas: ['623'] },
  ];
  const RECIFE = [-8.0476, -34.877];
  const CHAVE_FAVORITOS = 'painel:favoritos';

  // ---------- Utilitários ----------
  const $ = (seletor, raiz = document) => raiz.querySelector(seletor);
  const normalizar = (s) =>
    String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  const criar = (tag, classe, texto) => {
    const n = document.createElement(tag);
    if (classe) n.className = classe;
    if (texto !== undefined) n.textContent = texto;
    return n;
  };

  const armazenamento = {
    ler() {
      try { return new Set(JSON.parse(localStorage.getItem(CHAVE_FAVORITOS)) || []); }
      catch { return new Set(); }
    },
    gravar(conjunto) {
      try { localStorage.setItem(CHAVE_FAVORITOS, JSON.stringify([...conjunto])); }
      catch { /* armazenamento indisponível: segue sem salvar */ }
    },
  };
  const favoritos = armazenamento.ler();

  // ---------- Aviso (toast) ----------
  let temporizadorAviso;
  function avisar(mensagem) {
    let aviso = $('#aviso');
    if (!aviso) {
      aviso = criar('div', 'aviso');
      aviso.id = 'aviso';
      aviso.setAttribute('role', 'status');
      document.body.appendChild(aviso);
    }
    aviso.textContent = mensagem;
    aviso.style.display = 'block';
    clearTimeout(temporizadorAviso);
    temporizadorAviso = setTimeout(() => (aviso.style.display = 'none'), 3000);
  }

  // ---------- Elementos ----------
  const elMapa = $('.mapa-fundo');
  const campoBusca = $('.barra-busca input');
  const botaoLimpar = $('#botao-limpar');
  const botaoLocalizar = $('#botao-localizar');
  const botaoCamada = $('#botao-camada');
  const botaoFavoritos = $('#botao-favoritos');
  const botaoParadas = $('#botao-paradas');
  const painelInferior = $('.painel-inferior');
  const alca = $('.alca');

  $('#botao-sair').addEventListener('click', () => Autenticacao.sair());

  if (typeof L === 'undefined') {
    avisar('Não foi possível carregar o mapa. Verifique sua conexão.');
    return;
  }

  // Garante dimensão do mapa e UI acima das camadas do Leaflet
  elMapa.id = 'mapa';
  elMapa.style.position = 'absolute';
  elMapa.style.inset = '0';
  [$('.barra-busca'), $('.controles-flutuantes'), painelInferior].forEach((n) => {
    if (n) n.style.zIndex = 1000;
  });

  // ---------- Mapa ----------
  const mapa = L.map(elMapa, { zoomControl: false }).setView(RECIFE, 13);

  const camadasBase = {
    ruas: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }),
    satelite: L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 19, attribution: 'Tiles &copy; Esri' }
    ),
  };
  let camadaAtual = 'ruas';
  camadasBase[camadaAtual].addTo(mapa);

  const camadaParadas = L.layerGroup().addTo(mapa);
  const marcadores = new Map(); // id -> marcador

  const iconeParada = (ehFavorita) =>
    L.divIcon({
      className: 'marcador-parada',
      html: `<div style="width:30px;height:30px;border-radius:50%;background:${ehFavorita ? '#f1c40f' : '#1e6fff'};
        color:#fff;display:flex;align-items:center;justify-content:center;border:2px solid #fff;
        box-shadow:0 2px 6px rgba(0,0,0,.35);font-size:14px;"><i class="fa-solid fa-bus"></i></div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
      popupAnchor: [0, -14],
    });

  function montarPopup(parada) {
    const caixa = criar('div');
    caixa.append(criar('strong', '', parada.nome), criar('br'));
    caixa.append(criar('span', '', `Linhas: ${parada.linhas.join(', ')}`), criar('br'));

    const botao = criar('button', 'botao-popup', favoritos.has(parada.id) ? '★ Remover dos favoritos' : '☆ Favoritar');
    botao.type = 'button';
    botao.addEventListener('click', () => {
      alternarFavorito(parada.id);
      botao.textContent = favoritos.has(parada.id) ? '★ Remover dos favoritos' : '☆ Favoritar';
    });
    caixa.appendChild(botao);
    return caixa;
  }

  PARADAS.forEach((parada) => {
    const marcador = L.marker([parada.lat, parada.lng], {
      icon: iconeParada(favoritos.has(parada.id)),
      title: parada.nome,
      keyboard: true,
    }).bindPopup(() => montarPopup(parada));
    marcadores.set(parada.id, marcador);
    marcador.addTo(camadaParadas);
  });

  // ---------- Favoritos ----------
  function alternarFavorito(id) {
    const eraFavorita = favoritos.has(id);
    eraFavorita ? favoritos.delete(id) : favoritos.add(id);
    armazenamento.gravar(favoritos);
    marcadores.get(id)?.setIcon(iconeParada(!eraFavorita));
    avisar(eraFavorita ? 'Removido dos favoritos' : 'Adicionado aos favoritos');
    if (modoPainel) desenharPainel();
  }

  // ---------- Painel inferior ----------
  const painel = criar('div', 'lista-painel');
  painel.hidden = true;
  painelInferior.appendChild(painel);
  let modoPainel = null; // 'favoritos' | 'paradas' | null

  function focarParada(parada) {
    mapa.flyTo([parada.lat, parada.lng], 16, { duration: 0.8 });
    marcadores.get(parada.id)?.openPopup();
  }

  function desenharPainel() {
    const itens = modoPainel === 'favoritos' ? PARADAS.filter((p) => favoritos.has(p.id)) : PARADAS;
    painel.replaceChildren();

    if (!itens.length) {
      painel.appendChild(criar('p', 'lista-vazia', 'Você ainda não tem favoritos. Toque em uma parada no mapa para favoritar.'));
      return;
    }

    itens.forEach((parada) => {
      const linha = criar('button', 'linha-painel');
      linha.type = 'button';
      const info = criar('span');
      info.append(criar('strong', '', parada.nome), criar('br'), criar('small', '', `Linhas: ${parada.linhas.join(', ')}`));
      linha.append(info, criar('span', '', favoritos.has(parada.id) ? '★' : ''));
      linha.addEventListener('click', () => focarParada(parada));
      painel.appendChild(linha);
    });
  }

  function fecharPainel() {
    modoPainel = null;
    painel.hidden = true;
    botaoFavoritos.classList.remove('ativo');
    botaoParadas.classList.remove('ativo');
  }

  function definirPainel(modo) {
    modoPainel = modoPainel === modo ? null : modo;
    painel.hidden = modoPainel === null;
    botaoFavoritos.classList.toggle('ativo', modoPainel === 'favoritos');
    botaoParadas.classList.toggle('ativo', modoPainel === 'paradas');
    if (modoPainel) desenharPainel();
  }

  botaoFavoritos.addEventListener('click', () => definirPainel('favoritos'));
  botaoParadas.addEventListener('click', () => definirPainel('paradas'));
  alca.addEventListener('click', fecharPainel);

  // ---------- Localização do usuário ----------
  let marcadorUsuario;
  botaoLocalizar.addEventListener('click', () => {
    if (!navigator.geolocation) return avisar('Geolocalização não suportada neste navegador.');
    avisar('Buscando sua localização...');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const posicao = [coords.latitude, coords.longitude];
        marcadorUsuario?.remove();
        marcadorUsuario = L.circleMarker(posicao, {
          radius: 8, color: '#fff', weight: 3, fillColor: '#1e6fff', fillOpacity: 1,
        }).addTo(mapa);
        mapa.flyTo(posicao, 16);
      },
      (erro) =>
        avisar(erro.code === erro.PERMISSION_DENIED
          ? 'Permissão de localização negada.'
          : 'Não foi possível obter sua localização.'),
      { enableHighAccuracy: true, timeout: 10_000 }
    );
  });

  // ---------- Camada ruas / satélite ----------
  botaoCamada.addEventListener('click', () => {
    mapa.removeLayer(camadasBase[camadaAtual]);
    camadaAtual = camadaAtual === 'ruas' ? 'satelite' : 'ruas';
    camadasBase[camadaAtual].addTo(mapa).bringToBack();
    avisar(camadaAtual === 'ruas' ? 'Camada: ruas' : 'Camada: satélite');
  });

  // ---------- Busca ----------
  function restaurarVisao() {
    camadaParadas.clearLayers();
    marcadores.forEach((m) => m.addTo(camadaParadas));
  }

  function buscar(consulta) {
    const q = normalizar(consulta);
    if (!q) return restaurarVisao();

    const encontradas = PARADAS.filter(
      (p) => normalizar(p.nome).includes(q) || p.linhas.some((l) => normalizar(l).includes(q))
    );
    if (!encontradas.length) return avisar('Nenhuma parada ou linha encontrada.');

    camadaParadas.clearLayers();
    encontradas.forEach((p) => marcadores.get(p.id).addTo(camadaParadas));

    if (encontradas.length === 1) focarParada(encontradas[0]);
    else mapa.flyToBounds(L.latLngBounds(encontradas.map((p) => [p.lat, p.lng])), { padding: [60, 60] });
  }

  campoBusca.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') buscar(campoBusca.value);
  });

  botaoLimpar.addEventListener('click', () => {
    campoBusca.value = '';
    restaurarVisao();
    campoBusca.focus();
  });

  // ---------- Entrada na tela (#mapa ou #mapa?q=...) ----------
  window.addEventListener('painel:rota', (e) => {
    if (e.detail.nome !== 'mapa') return;
    setTimeout(() => mapa.invalidateSize(), 0); // o mapa nasce escondido: recalcula o tamanho
    const q = new URLSearchParams(e.detail.consulta).get('q') || '';
    campoBusca.value = q;
    q ? buscar(q) : restaurarVisao();
  });
})();
