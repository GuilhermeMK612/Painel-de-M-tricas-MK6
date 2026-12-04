(() => {
  const storageKey = 'mk6-closers-acesso-v1';
  const file = new URL('dados/registros.enc.json', document.baseURI);
  const bytes = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
  const remembered = () => {
    try { return localStorage.getItem(storageKey) || ''; }
    catch { return ''; }
  };

  async function decrypt(key, data) {
    const value = key.replaceAll('-', '').replace(/\s/g, '').toLowerCase();
    if (!/^[0-9a-f]{32}$/.test(value)) throw Error('Chave inválida.');
    const raw = Uint8Array.from(value.match(/../g), x => parseInt(x, 16));
    const aes = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    const payload = await crypto.subtle.decrypt({name:'AES-GCM', iv:bytes(data.iv)}, aes, bytes(data.content));
    const rows = JSON.parse(new TextDecoder().decode(payload));
    if (!Array.isArray(rows)) throw Error('Base inválida.');
    return rows;
  }

  async function abrir(root) {
    root.innerHTML = '<main class="mk6-gate"><h1>Carregando o painel de Closers…</h1></main>';
    const response = await fetch(file,{cache:'no-cache'});
    if (!response.ok) throw Error('Base indisponível.');
    const data = await response.json();
    const key = remembered();
    if (key) {
      try { return await decrypt(key,data); } catch { /* Solicita a chave novamente. */ }
    }
    return new Promise(resolve => {
      root.innerHTML = '<main class="mk6-gate"><p>MK6 · GESTÃO COMERCIAL</p><h1>Painel de Closers</h1><p>Digite a chave de acesso para abrir as métricas.</p><form><label for="mk6-chave">Chave de acesso</label><input id="mk6-chave" type="password" required autocomplete="off" spellcheck="false" autocapitalize="off"><label class="mk6-remember"><input type="checkbox" id="mk6-lembrar" checked> Lembrar neste navegador</label><button type="submit">Abrir painel</button><p role="status"></p></form></main>';
      const form = root.querySelector('form');
      const input = form.querySelector('#mk6-chave');
      const status = form.querySelector('[role=status]');
      const submit = form.querySelector('button');
      form.onsubmit = async event => {
        event.preventDefault();
        submit.disabled = true;
        status.textContent = '';
        try {
          const rows = await decrypt(input.value, data);
          try {
            if (form.querySelector('#mk6-lembrar').checked) localStorage.setItem(storageKey,input.value);
            else localStorage.removeItem(storageKey);
          } catch { /* Armazenamento desativado. */ }
          resolve(rows);
        } catch {
          status.textContent = 'A chave não abriu a base. Confira e tente de novo.';
          input.select();
        } finally {
          submit.disabled = false;
        }
      };
      input.focus();
    });
  }

  window.mk6Acesso = {abrir, sair() {
    try {localStorage.removeItem(storageKey);} finally {location.reload();}
  }};
})();
