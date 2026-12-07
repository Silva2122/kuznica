// Демо — тяжёлая 3D-сцена, открываем её только на компьютере: основной указатель — мышь/тачпад,
// не телефон и не планшет (iPad притворяется Маком, но у него есть мультитач), экран не меньше 700 px по короткой стороне.
window.isDesktop = function () {
  var ua = navigator.userAgent
  var ipad = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1
  var mobile = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua)
  var coarse = matchMedia('(pointer: coarse)').matches
  return !ipad && !mobile && !coarse && Math.min(screen.width, screen.height) >= 700
}
