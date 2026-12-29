// the press sound, the drop that beats, and Escape for dialogs
// the sound is the "paper press" of the blood website (MIT, Copyright (c) 2026 Anomaly)
(function () {
  var MUTE_KEY = "sfx-muted";
  var RATE = 48000;
  var root = document.documentElement;
  var button = document.querySelector(".sound");
  var reduced = matchMedia("(prefers-reduced-motion: reduce)");
  var muted = false;
  try {
    muted = localStorage.getItem(MUTE_KEY) === "1";
  } catch {}

  function biquad(x, type, hz, q) {
    var w = (2 * Math.PI * hz) / RATE, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
    var b = type === "lp" ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : type === "hp" ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [al, 0, -al];
    var a1 = (-2 * c) / a0, a2 = (1 - al) / a0;
    var y = new Float32Array(x.length), x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (var i = 0; i < x.length; i++) {
      var v = (b[0] * x[i] + b[1] * x1 + b[2] * x2) / a0 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
    }
    return y;
  }

  function press() {
    var n = Math.round(0.02 * RATE), y = new Float32Array(n), hz = 1000, s = 5, attack = 0.0014 * RATE;
    for (var i = 0; i < n; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      y[i] = (s / 2147483648 - 1) * Math.exp(-i / (0.0038 * RATE)) * Math.min(1, i / attack);
    }
    y = biquad(y, "bp", hz, 0.75);
    for (i = 0; i < n; i++) y[i] += 0.05 * Math.exp(-i / (0.0035 * RATE)) * Math.min(1, i / 48) * Math.sin((2 * Math.PI * hz * 0.82 * i) / RATE);
    y = biquad(biquad(biquad(y, "lp", 1900, 0.7), "hp", 450, 0.5412), "hp", 450, 1.3066);
    var fade = 96, peak = 0;
    for (i = 0; i < fade; i++) y[n - 1 - i] *= i / fade;
    for (i = 0; i < n; i++) peak = Math.max(peak, Math.abs(y[i]));
    for (i = 0; i < n; i++) y[i] *= Math.pow(10, -22 / 20) / peak;
    return y;
  }

  var ac, buffer;
  function tick() {
    // music that plays is not disturbed
    if (muted || reduced.matches || root.hasAttribute("data-playing")) return;
    try {
      if (!ac) {
        ac = new AudioContext();
        var pcm = press();
        buffer = ac.createBuffer(1, pcm.length, RATE);
        buffer.getChannelData(0).set(pcm);
      }
      var asked = performance.now();
      ac.resume().then(function () {
        if (performance.now() - asked > 180) return;
        var src = ac.createBufferSource();
        src.buffer = buffer;
        src.connect(ac.destination);
        src.start();
      }, function () {});
    } catch {}
  }

  document.addEventListener("click", function (e) {
    // a click on a label makes a second click on its control
    if (!(e.target instanceof Element) || !e.detail || e.target.closest("label input, label select, .waveform-wrapper")) return;
    if (e.target.closest("a[href], button, label, summary, #search-suggestions li")) tick();
  });

  function show() {
    button.setAttribute("aria-pressed", String(!muted));
    button.title = muted ? "Sound off" : "Sound on";
  }
  show();
  button.addEventListener("click", function () {
    muted = !muted;
    try {
      localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    } catch {}
    show();
  });

  // media events do not bubble, so listen in the capture phase
  function playing(e) {
    root.toggleAttribute("data-playing", !e.target.paused && !e.target.ended);
  }
  ["play", "pause", "ended"].forEach(function (name) {
    document.addEventListener(name, playing, true);
  });

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    document.querySelectorAll(".modal-cond:checked").forEach(function (el) {
      el.checked = false;
    });
  });
})();
