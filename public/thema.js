// Früh setzen, damit beim Laden nichts aufblitzt.
(function () {
  var t = 'system';
  try { t = localStorage.getItem('wolke.thema') || 'system'; } catch (e) {}
  if (t !== 'system') document.documentElement.setAttribute('data-theme', t);
  document.documentElement.setAttribute('data-v', document.currentScript ? (document.currentScript.src.split('v=')[1] || '') : '');
})();
