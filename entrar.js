'use strict';

/** Empty-Bus - tela de entrar/cadastrar */
(() => {
  const $ = (seletor, raiz = document) => raiz.querySelector(seletor);
  const abaEntrar = $('#aba-entrar');
  const abaCadastrar = $('#aba-cadastrar');
  const formEntrar = $('#form-entrar');
  const formCadastrar = $('#form-cadastrar');
  const mensagem = $('#mensagem-auth');

  // ---------- Erros ----------
  function limparErros(form) {
    form.querySelectorAll('[data-erro-de]').forEach((n) => (n.textContent = ''));
    form.querySelectorAll('.campo').forEach((c) => c.classList.remove('invalido'));
  }

  function mostrarErros(form, erros = {}) {
    limparErros(form);
    Object.entries(erros).forEach(([campo, texto]) => {
      const alvo = form.querySelector(`[data-erro-de="${campo}"]`);
      if (alvo) alvo.textContent = texto;
      const input = form.querySelector(`[name="${campo}"]`);
      if (input) input.closest('.campo')?.classList.add('invalido');
    });
    const primeiro = form.querySelector('.campo.invalido input');
    if (primeiro) primeiro.focus();
  }

  // ---------- Abas ----------
  function mostrarAba(qual) {
    const ehEntrar = qual === 'entrar';
    abaEntrar.classList.toggle('ativa', ehEntrar);
    abaCadastrar.classList.toggle('ativa', !ehEntrar);
    abaEntrar.setAttribute('aria-selected', String(ehEntrar));
    abaCadastrar.setAttribute('aria-selected', String(!ehEntrar));
    formEntrar.hidden = !ehEntrar;
    formCadastrar.hidden = ehEntrar;
    limparErros(formEntrar);
    limparErros(formCadastrar);
    if (!ehEntrar) mensagem.hidden = true;
  }
  abaEntrar.addEventListener('click', () => mostrarAba('entrar'));
  abaCadastrar.addEventListener('click', () => mostrarAba('cadastrar'));

  // ---------- Mostrar/ocultar senha ----------
  document.querySelectorAll('.alternar-senha').forEach((botao) => {
    botao.addEventListener('click', () => {
      const input = botao.parentElement.querySelector('input');
      const mostrar = input.type === 'password';
      input.type = mostrar ? 'text' : 'password';
      botao.setAttribute('aria-label', mostrar ? 'Ocultar senha' : 'Mostrar senha');
      botao.firstElementChild.className = mostrar ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye';
    });
  });

  // ---------- Envio ----------
  async function comCarregamento(form, funcao) {
    const botao = $('.botao-enviar', form);
    const rotulo = botao.textContent;
    botao.disabled = true;
    botao.textContent = 'Aguarde...';
    try {
      await funcao();
    } catch (erro) {
      console.error(erro);
      mostrarErros(form, { form: 'Ocorreu um erro inesperado. Tente novamente.' });
    } finally {
      botao.disabled = false;
      botao.textContent = rotulo;
    }
  }

  formEntrar.addEventListener('submit', (e) => {
    e.preventDefault();
    comCarregamento(formEntrar, async () => {
      const dados = new FormData(formEntrar);
      const resultado = await Autenticacao.entrar({
        email: dados.get('email'),
        senha: dados.get('senha'),
        lembrar: dados.get('lembrar') === 'on',
      });
      if (!resultado.ok) return mostrarErros(formEntrar, resultado.erros);
      formEntrar.reset();
      window.location.replace(Autenticacao.PAGINA_INICIAL);
    });
  });

  formCadastrar.addEventListener('submit', (e) => {
    e.preventDefault();
    comCarregamento(formCadastrar, async () => {
      const dados = new FormData(formCadastrar);
      const resultado = await Autenticacao.cadastrar({
        nome: dados.get('nome'),
        email: dados.get('email'),
        senha: dados.get('senha'),
        confirmar: dados.get('confirmar'),
      });
      if (!resultado.ok) return mostrarErros(formCadastrar, resultado.erros);

      const email = dados.get('email');
      formCadastrar.reset();
      mostrarAba('entrar');
      $('#entrar-email').value = String(email).trim();
      mensagem.textContent = 'Conta criada com sucesso! Entre com seu e-mail e senha.';
      mensagem.hidden = false;
      $('#entrar-senha').focus();
    });
  });

  // Web Crypto exige HTTPS ou localhost
  if (!window.crypto || !crypto.subtle || !crypto.randomUUID) {
    mensagem.textContent =
      'Este navegador/contexto não suporta criptografia. Abra a página via localhost ou HTTPS.';
    mensagem.style.background = '#FDECEA';
    mensagem.style.color = '#B3261E';
    mensagem.hidden = false;
  }
})();
