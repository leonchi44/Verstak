// Распознавание рук в отдельном потоке: камера и рисунок его не ждут.
let eyes = null;
onmessage = async e => {
  const d = e.data;
  if (d.init) {
    try {
      const [V, { Eyes, OPT }] = await Promise.all([import(d.base + 'vision_bundle.mjs'), import('./eyes.js')]); let bin = URL.createObjectURL(new Blob([d.wasm], { type: 'application/wasm' }));
      try { await (await fetch(bin)).body.cancel(); } catch { bin = d.base + 'vision_wasm_internal.wasm'; }
      const files = { wasmLoaderPath: d.base + 'vision_wasm_internal.js', wasmBinaryPath: bin }, make = g => V.HandLandmarker.createFromOptions(files, { ...OPT, baseOptions: { modelAssetBuffer: d.model.slice(), delegate: g } });
      const warm = async g => { const y = await Eyes.open(() => make(g)), c = new OffscreenCanvas(64, 36); c.getContext('2d').fillRect(0, 0, 64, 36); for (let i = 0; i < 3; i++) y.look(c, 64, 36); return y; }; // первый запуск самый долгий
      try { eyes = await warm('GPU'); } catch { eyes = await warm('CPU'); } postMessage({ ready: true });
    } catch (x) { postMessage({ fail: String(x) }); } return;
  }
  const s = performance.now(); let r = null; try { r = eyes.look(d.bmp, d.bmp.width, d.bmp.height); } catch (x) { postMessage({ err: String(x) }); } d.bmp.close();
  postMessage({ t: d.t, ms: performance.now() - s, r });
};
