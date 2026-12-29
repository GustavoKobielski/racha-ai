// Quem já usa o app não precisa ver a página de apresentação
try { if (/^#(senha-|conta|adm|novo|entrar|criar|usuario|termos|privacidade)/.test(location.hash) || localStorage.getItem('racha_email')) location.replace('/app' + location.hash); } catch { /* sem armazenamento: fica na página */ }
