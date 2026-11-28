'use strict';

/** Empty-Bus - navegação entre as telas (#entrar e #mapa) */
(() => {
  const telas = {
    entrar: document.getElementById('tela-entrar'),
    mapa: document.getElementById('tela-mapa'),
  };

  function rotear() {
    const [nome, consulta = ''] = location.hash.slice(1).split('?');
    const usuario = Autenticacao.usuarioAtual();

    if (!usuario && nome !== 'entrar') return location.replace(Autenticacao.PAGINA_LOGIN);
    if (usuario && nome !== 'mapa') return location.replace(Autenticacao.PAGINA_INICIAL);

    const atual = nome === 'mapa' ? 'mapa' : 'entrar';
    Object.entries(telas).forEach(([chave, no]) => (no.hidden = chave !== atual));
    document.title = nome === 'mapa' ? 'Mapa - Empty-Bus' : 'Entrar - Empty-Bus';
    window.dispatchEvent(new CustomEvent('painel:rota', { detail: { nome, consulta } }));
  }

  window.addEventListener('hashchange', rotear);
  rotear();
})();
