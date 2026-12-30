// v50: the city's data tables (src/data, 1.5 MB of signs, places, footstep sounds and barriers) are JSON files now,
// cached by the browser on their own instead of sitting inside the scripts. This loads them in parallel, then adds
// the game scripts in their original order. GRData.get(name) parses a table each time it is asked, so every
// caller gets its own copy, as it did when the table was a literal in the code. The build writes the list into
// <script id="grManifest">: data [name, url, bytes], scripts [url], and workers {name: url} (GRAssets: the route
// worker's cache-busted URL, for GRCountyNav).
(() => {
  const manifest = JSON.parse(document.getElementById('grManifest').textContent);
  globalThis.GRAssets = Object.freeze({...manifest.workers});
  const text = new Map();
  globalThis.GRData = {
    get(name) {
      const t = text.get(name);
      if (t === undefined) throw new Error('City data "' + name + '" did not load.');
      return JSON.parse(t);
    },
    has: name => text.has(name),
    get names() { return [...text.keys()]; },
  };
  const total = manifest.data.reduce((a, d) => a + d[2], 0) || 1;
  let bytes = 0, count = 0;
  const boot = typeof GRBoot === 'undefined' ? null : GRBoot;   // boot.js's const: a name every script sees, never a property of globalThis
  const note = () => boot?.step(1, 'Loading city data · ' + count + ' / ' + manifest.data.length, 1 + 5 * bytes / total);
  async function load([name, url, size]) {
    for (let attempt = 0; ; attempt++) {
      try {
        const reply = await fetch(url);
        if (!reply.ok) throw new Error('Failed to fetch ' + url + ' (' + reply.status + ')');
        text.set(name, await reply.text());
        bytes += size; count++; note();
        return;
      } catch (error) {
        if (attempt >= 1) throw error;   // one quiet retry for a dropped connection
      }
    }
  }
  note();
  Promise.all(manifest.data.map(load)).then(() => {
    for (const src of manifest.scripts) {
      const script = document.createElement('script');
      script.src = src;
      script.async = false;   // run in list order, as the parser would
      document.body.appendChild(script);
    }
  }, error => {
    console.error(error);
    boot?.stop(error.message);
  });
})();
