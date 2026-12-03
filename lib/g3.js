// G3 — shared Three.js helpers for Parami Online Game 3D games.
// Uses the vendored lib/three.min.js (r128, global THREE). No network, no CDN.
// Every 3D game page loads lib/three.min.js then lib/g3.js, then its own
// inline script. Keep this file small and dependency-free.
(function (global) {
  var G3 = {};

  // Renderer on a canvas. Returns null when WebGL is unavailable — the game
  // logic must still run (test hooks, score) without a renderer.
  G3.renderer = function (canvas) {
    if (!global.THREE) return null;
    try {
      var r = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      r.setSize(canvas.clientWidth || 360, canvas.clientHeight || 600);
      return r;
    } catch (e) { return null; }
  };

  // Sunset scene: warm fog + hemisphere + directional sun. All our games
  // share this look (purple/orange dusk, like the runner reference).
  G3.sunsetScene = function (bg) {
    var scene = new THREE.Scene();
    scene.background = new THREE.Color(bg || 0x2a1a4a);
    scene.fog = new THREE.Fog(bg || 0x2a1a4a, 30, 90);
    var hemi = new THREE.HemisphereLight(0xffd9a0, 0x3b2a63, 0.9);
    scene.add(hemi);
    var sun = new THREE.DirectionalLight(0xffb347, 0.9);
    sun.position.set(5, 12, 6);
    scene.add(sun);
    return scene;
  };

  // Lambert material (cheap, good for low-poly) and a box mesh shortcut.
  G3.mat = function (color) {
    return new THREE.MeshLambertMaterial({ color: color });
  };
  G3.box = function (w, h, d, color) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), G3.mat(color));
    return m;
  };

  // Swipe (touch) + arrow keys. cb gets 'left' | 'right' | 'up' | 'down' | 'tap'.
  // Also binds ArrowLeft/Right/Up/Down keys to the same directions.
  G3.swipe = function (el, cb) {
    var sx = 0, sy = 0, st = 0;
    function dir(dx, dy) {
      if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return 'tap';
      return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    }
    el.addEventListener('touchstart', function (e) {
      var t = e.touches[0];
      sx = t.clientX; sy = t.clientY; st = Date.now();
    }, { passive: true });
    el.addEventListener('touchend', function (e) {
      if (!st) return;
      var t = e.changedTouches[0];
      cb(dir(t.clientX - sx, t.clientY - sy));
      st = 0;
    }, { passive: true });
    el.addEventListener('mousedown', function (e) { sx = e.clientX; sy = e.clientY; st = Date.now(); });
    el.addEventListener('mouseup', function (e) {
      if (!st) return;
      cb(dir(e.clientX - sx, e.clientY - sy));
      st = 0;
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') cb('left');
      else if (e.key === 'ArrowRight') cb('right');
      else if (e.key === 'ArrowUp') cb('up');
      else if (e.key === 'ArrowDown') cb('down');
    });
  };

  // Best score in localStorage (same pattern as the 2D games).
  G3.best = function (key) {
    try { return parseInt(localStorage.getItem(key) || '0', 10) || 0; } catch (e) { return 0; }
  };
  G3.setBest = function (key, v) {
    try { localStorage.setItem(key, String(v)); } catch (e) {}
  };

  global.G3 = G3;
})(window);
