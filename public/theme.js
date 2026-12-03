/*
 * Light or dark mode, applied before the page draws (so dark mode never flashes white).
 * The choice is shared by every Cyclo app on cyclogroup.space (the `cyclo_theme` cookie);
 * elsewhere it's remembered in this browser. With no choice yet, it follows the computer's setting.
 */
;(function () {
  var t = null
  try {
    var m = document.cookie.match(/(?:^|; )cyclo_theme=(dark|light)/)
    t = m ? m[1] : localStorage.getItem('cyclo-theme')
  } catch {
    /* storage blocked: fall back to the computer's setting */
  }
  if (t !== 'dark' && t !== 'light') t = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  document.documentElement.dataset.theme = t
})()
