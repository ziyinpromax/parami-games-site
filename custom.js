// PARAMI_CUSTOM — shared "make it yourself" choices for the runner.
// Single source of truth for customize.html (the no-code page) and
// runner.html (which reads window.PARAMI_CUSTOM at load).
// Choices live in localStorage on this phone only — the account Worker
// has no settings route, so nothing syncs to an account. If nothing is
// saved, PARAMI_CUSTOM is null and the runner behaves exactly as before.
(function (global) {
  var KEY = 'parami-runner-custom';
  var COLORS = {
    shirt: ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#ec4899', '#8b5cf6'],
    pants: ['#1e293b', '#1d4ed8', '#92400e', '#64748b', '#111827', '#166534'],
    cap: ['#1e293b', '#dc2626', '#2563eb', '#facc15', '#db2777', '#f8fafc'],
    hair: ['#facc15', '#111827', '#78350f', '#dc2626', '#f472b6', '#3b82f6']
  };
  var DEFAULTS = {
    character: 'boy',
    shirt: '#ef4444', pants: '#1e293b', cap: '#1e293b', hair: '#facc15',
    theme: 'sunset', speed: 'normal', obstacles: 'normal', sound: true
  };
  var ENUMS = {
    character: ['boy', 'girl'],
    theme: ['sunset', 'night', 'day'],
    speed: ['slow', 'normal', 'fast'],
    obstacles: ['few', 'normal', 'many']
  };

  function inList(list, v) {
    for (var i = 0; i < list.length; i++) if (list[i] === v) return true;
    return false;
  }
  // Validate a raw object; unknown/missing fields fall back to defaults.
  // Returns a clean choices object, or null when the input is not an object.
  function validate(o) {
    if (!o || typeof o !== 'object') return null;
    var out = {};
    var k;
    for (k in ENUMS) out[k] = inList(ENUMS[k], o[k]) ? o[k] : DEFAULTS[k];
    for (k in COLORS) out[k] = inList(COLORS[k], o[k]) ? o[k] : DEFAULTS[k];
    out.sound = (o.sound === false) ? false : true;
    return out;
  }
  function load() {
    try {
      var raw = global.localStorage.getItem(KEY);
      if (!raw) return null;
      return validate(JSON.parse(raw));
    } catch (e) { return null; }
  }
  function save(c) {
    var v = validate(c);
    if (!v) return false;
    try { global.localStorage.setItem(KEY, JSON.stringify(v)); return true; }
    catch (e) { return false; }
  }
  function reset() {
    try { global.localStorage.removeItem(KEY); } catch (e) {}
  }
  function hexNum(h) {
    return parseInt(String(h).slice(1), 16);
  }

  var current = load();
  global.PARAMI_CUSTOM = current; // null when nothing saved
  global.PARAMI_SOUND_ON = !current || current.sound !== false;
  global.PARAMI_CUSTOM_API = {
    KEY: KEY, COLORS: COLORS, DEFAULTS: DEFAULTS,
    load: load, save: save, reset: reset, validate: validate, hexNum: hexNum
  };
})(typeof window !== 'undefined' ? window : this);
