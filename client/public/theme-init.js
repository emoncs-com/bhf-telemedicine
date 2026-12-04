// Runs before the page paints, so a dark-theme visitor never sees a white flash.
;(function () {
  try {
    var saved = localStorage.getItem('bhf_theme')
    var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches
    if (dark) document.documentElement.classList.add('dark')
  } catch (e) {
    /* storage blocked: stay light */
  }
})()
