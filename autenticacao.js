'use strict';

/**
 * Empty-Bus - autenticação (cadastro, login e sessão)
 *
 * ATENÇÃO: implementação 100% no navegador (localStorage), útil para
 * protótipo/demonstração. Não existe segurança real sem um servidor: quando houver
 * backend, troque cadastrar()/entrar() por chamadas fetch() à sua API.
 * As senhas nunca são guardadas em texto puro (PBKDF2 + salt aleatório).
 */
const Autenticacao = (() => {
  const CHAVE_USUARIOS = 'painel:usuarios';
  const CHAVE_SESSAO = 'painel:sessao';
  const PAGINA_LOGIN = '#entrar';
  const PAGINA_INICIAL = '#mapa';

  // ---------- Armazenamento seguro ----------
  const ler = (chave, padrao) => {
    try {
      const bruto = localStorage.getItem(chave);
      return bruto ? JSON.parse(bruto) : padrao;
    } catch {
      return padrao;
    }
  };
  const gravar = (chave, valor) => {
    try {
      localStorage.setItem(chave, JSON.stringify(valor));
      return true;
    } catch {
      return false;
    }
  };

  // ---------- Utilitários ----------
  const normalizarEmail = (email) => String(email || '').trim().toLowerCase();
  const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  const paraHex = (buf) =>
    [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const deHex = (hex) =>
    new Uint8Array(hex.match(/.{2}/g).map((h) => parseInt(h, 16)));

  async function gerarHashSenha(senha, saltHex) {
    const salt = saltHex ? deHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
    const chave = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveBits']
    );
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, chave, 256
    );
    return { hash: paraHex(bits), salt: paraHex(salt) };
  }

  // ---------- Validação ----------
  function validarCadastro({ nome, email, senha, confirmar }) {
    const erros = {};
    if (!String(nome || '').trim() || String(nome).trim().length < 2)
      erros.nome = 'Informe seu nome (mínimo 2 letras).';
    if (!REGEX_EMAIL.test(normalizarEmail(email))) erros.email = 'Informe um e-mail válido.';
    if (!senha || senha.length < 8)
      erros.senha = 'A senha deve ter pelo menos 8 caracteres.';
    else if (!/[A-Za-z]/.test(senha) || !/\d/.test(senha))
      erros.senha = 'Use letras e números na senha.';
    if (senha !== confirmar) erros.confirmar = 'As senhas não coincidem.';
    return erros;
  }

  // ---------- Operações ----------
  async function cadastrar({ nome, email, senha, confirmar }) {
    const erros = validarCadastro({ nome, email, senha, confirmar });
    if (Object.keys(erros).length) return { ok: false, erros };

    const usuarios = ler(CHAVE_USUARIOS, []);
    const emailNormalizado = normalizarEmail(email);
    if (usuarios.some((u) => u.email === emailNormalizado))
      return { ok: false, erros: { email: 'Este e-mail já está cadastrado.' } };

    const { hash, salt } = await gerarHashSenha(senha);
    usuarios.push({
      id: crypto.randomUUID(),
      nome: String(nome).trim(),
      email: emailNormalizado,
      hash,
      salt,
      criadoEm: Date.now(),
    });
    if (!gravar(CHAVE_USUARIOS, usuarios))
      return { ok: false, erros: { form: 'Não foi possível salvar o cadastro neste navegador.' } };

    return { ok: true };
  }

  async function entrar({ email, senha, lembrar }) {
    const emailNormalizado = normalizarEmail(email);
    if (!REGEX_EMAIL.test(emailNormalizado) || !senha)
      return { ok: false, erros: { form: 'Informe e-mail e senha.' } };

    const usuario = ler(CHAVE_USUARIOS, []).find((u) => u.email === emailNormalizado);
    // Mesma mensagem para e-mail inexistente ou senha errada
    const invalido = { ok: false, erros: { form: 'E-mail ou senha incorretos.' } };
    if (!usuario) {
      await gerarHashSenha(senha); // equaliza o tempo de resposta
      return invalido;
    }
    const { hash } = await gerarHashSenha(senha, usuario.salt);
    if (hash !== usuario.hash) return invalido;

    const sessao = { id: usuario.id, nome: usuario.nome, email: usuario.email, em: Date.now() };
    // "Manter conectado" -> localStorage; caso contrário -> sessionStorage
    try {
      localStorage.removeItem(CHAVE_SESSAO);
      sessionStorage.removeItem(CHAVE_SESSAO);
      (lembrar ? localStorage : sessionStorage).setItem(CHAVE_SESSAO, JSON.stringify(sessao));
    } catch {
      return { ok: false, erros: { form: 'Não foi possível iniciar a sessão neste navegador.' } };
    }
    return { ok: true, usuario: sessao };
  }

  function usuarioAtual() {
    try {
      const bruto = sessionStorage.getItem(CHAVE_SESSAO) || localStorage.getItem(CHAVE_SESSAO);
      return bruto ? JSON.parse(bruto) : null;
    } catch {
      return null;
    }
  }

  function sair() {
    try {
      sessionStorage.removeItem(CHAVE_SESSAO);
      localStorage.removeItem(CHAVE_SESSAO);
    } catch {
      /* ignora */
    }
    window.location.replace(PAGINA_LOGIN);
  }

  return { cadastrar, entrar, sair, usuarioAtual, PAGINA_INICIAL, PAGINA_LOGIN };
})();
