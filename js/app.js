(() => {
  // Tamanho final do cartão (px)
  const W = 1080;
  const H = 1920;

  // Área do círculo onde a foto entra (medida no ring.png)
  const HOLE = { x: 152, y: 452, w: 774, h: 796 };
  const HOLE_CX = HOLE.x + HOLE.w / 2;
  const HOLE_CY = HOLE.y + HOLE.h / 2;

  // Faixa branca do nome (tape.png)
  const NAME_CX = 540;
  const NAME_CY = 1212;
  const NAME_MAX_W = 400;
  const NAME_MAX_H = 150;
  const NAME_MAX_LINES = 3;
  const NAME_COLOR = '#8a2a1f';
  const NAME_FONT = '"Spicy Rice", serif';

  const MAX_ZOOM = 4;
  const BG_COLOR = '#cec2b4'; // cor de fundo do modelo original

  const $ = (id) => document.getElementById(id);
  const canvas = $('preview');
  const ctx = canvas.getContext('2d');
  const photoInput = $('photo');
  const nameInput = $('name');
  const zoomInput = $('zoom');
  const pdfBtn = $('pdf');
  const pngBtn = $('png');
  const resetBtn = $('reset');

  const assets = {};
  const state = { img: null, zoom: 1, ox: 0, oy: 0 };
  let renderQueued = false;

  // ---------- utilidades ----------

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function requestRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => {
      renderQueued = false;
      render();
    });
  }

  // ---------- foto ----------

  // Escala mínima para a foto cobrir todo o círculo
  function baseScale() {
    return Math.max(HOLE.w / state.img.naturalWidth, HOLE.h / state.img.naturalHeight);
  }

  function photoSize() {
    const s = baseScale() * state.zoom;
    return { w: state.img.naturalWidth * s, h: state.img.naturalHeight * s };
  }

  // Impede que a foto deixe uma parte do círculo sem imagem
  function clampOffsets() {
    const { w, h } = photoSize();
    const mx = Math.max(0, (w - HOLE.w) / 2);
    const my = Math.max(0, (h - HOLE.h) / 2);
    state.ox = clamp(state.ox, -mx, mx);
    state.oy = clamp(state.oy, -my, my);
  }

  function setZoom(z) {
    state.zoom = clamp(z, 1, MAX_ZOOM);
    zoomInput.value = state.zoom;
    clampOffsets();
    requestRender();
  }

  function drawPhotoLayer() {
    const layer = document.createElement('canvas');
    layer.width = W;
    layer.height = H;
    const l = layer.getContext('2d');

    if (state.img) {
      const { w, h } = photoSize();
      l.drawImage(state.img, HOLE_CX + state.ox - w / 2, HOLE_CY + state.oy - h / 2, w, h);
    } else {
      // Placeholder enquanto não há foto
      l.fillStyle = '#dbe8f0';
      l.fillRect(HOLE.x, HOLE.y, HOLE.w, HOLE.h);
    }

    // Mantém só o que está dentro do círculo
    l.globalCompositeOperation = 'destination-in';
    l.drawImage(assets.hole, 0, 0, W, H);
    return layer;
  }

  // ---------- nome ----------

  function wrapWords(words, size, maxW) {
    ctx.font = `${size}px ${NAME_FONT}`;
    const lines = [];
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (!current || ctx.measureText(test).width <= maxW) {
        current = test;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  // Maior tamanho que cabe na faixa, quebrando linha se precisar
  function fitName(text) {
    const words = text.trim().split(/\s+/).filter(Boolean);
    for (let size = 120; size >= 36; size -= 2) {
      const lines = wrapWords(words, size, NAME_MAX_W);
      if (lines.length > NAME_MAX_LINES) continue;
      ctx.font = `${size}px ${NAME_FONT}`;
      const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
      const height = lines.length * size * 1.05;
      if (widest <= NAME_MAX_W && height <= NAME_MAX_H) return { lines, size };
    }
    return { lines: wrapWords(words, 36, NAME_MAX_W), size: 36 };
  }

  function drawName(text) {
    if (!text.trim()) return;
    const { lines, size } = fitName(text);
    const lineHeight = size * 1.05;
    const firstY = NAME_CY - ((lines.length - 1) * lineHeight) / 2;

    ctx.save();
    ctx.font = `${size}px ${NAME_FONT}`;
    ctx.fillStyle = NAME_COLOR;
    ctx.textAlign = 'center';
    // Centraliza pelo desenho real das letras (não pela caixa da fonte, que varia entre fontes)
    ctx.textBaseline = 'alphabetic';
    lines.forEach((line, i) => {
      const m = ctx.measureText(line);
      const ink = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      const slotCenter = firstY + i * lineHeight;
      const baseline = slotCenter - ink / 2 + m.actualBoundingBoxAscent;
      ctx.fillText(line, NAME_CX, baseline);
    });
    ctx.restore();
  }

  // ---------- render ----------

  // Ordem das camadas, de baixo para cima
  function render() {
    ctx.fillStyle = BG_COLOR;
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(assets.strips, 0, 0);
    ctx.drawImage(drawPhotoLayer(), 0, 0);
    ctx.drawImage(assets.ring, 0, 0);
    ctx.drawImage(assets.tape, 0, 0);
    drawName(nameInput.value);
    ctx.drawImage(assets.title, 0, 0);
    ctx.drawImage(assets.ref, 0, 0);
  }

  // ---------- arrastar, pinça e roda ----------

  const pointers = new Map();
  let drag = null;
  let pinch = null;

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  canvas.addEventListener('pointerdown', (e) => {
    if (!state.img) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      drag = { x: e.clientX, y: e.clientY, ox: state.ox, oy: state.oy };
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { dist: dist(a, b), zoom: state.zoom };
      drag = null;
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const scale = W / canvas.getBoundingClientRect().width; // px da tela -> px do cartão

    if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      setZoom(pinch.zoom * (dist(a, b) / pinch.dist));
    } else if (pointers.size === 1 && drag) {
      state.ox = drag.ox + (e.clientX - drag.x) * scale;
      state.oy = drag.oy + (e.clientY - drag.y) * scale;
      clampOffsets();
      requestRender();
    }
  });

  function endPointer(e) {
    pointers.delete(e.pointerId);
    pinch = null;
    if (pointers.size === 1) {
      const p = [...pointers.values()][0];
      drag = { x: p.x, y: p.y, ox: state.ox, oy: state.oy };
    } else {
      drag = null;
    }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!state.img) return;
      e.preventDefault();
      setZoom(state.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08));
    },
    { passive: false }
  );

  // ---------- controles ----------

  photoInput.addEventListener('change', async () => {
    const file = photoInput.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('Escolha um arquivo de imagem (JPG, PNG, etc.).');
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      state.img = await loadImage(url);
      state.zoom = 1;
      state.ox = 0;
      state.oy = 0;
      zoomInput.value = 1;
      requestRender();
    } catch (err) {
      alert('Não consegui abrir essa imagem. Tente outra foto.');
    } finally {
      URL.revokeObjectURL(url);
    }
  });

  nameInput.addEventListener('input', requestRender);
  zoomInput.addEventListener('input', () => setZoom(parseFloat(zoomInput.value)));

  resetBtn.addEventListener('click', () => {
    photoInput.value = '';
    nameInput.value = '';
    state.img = null;
    state.zoom = 1;
    state.ox = 0;
    state.oy = 0;
    zoomInput.value = 1;
    requestRender();
  });

  // ---------- download ----------

  function fileBase() {
    const slug = nameInput.value
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    return `aniversario-${slug || 'cartao'}`;
  }

  function triggerDownload(href, filename) {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  pngBtn.addEventListener('click', () => {
    render();
    canvas.toBlob((blob) => {
      const url = URL.createObjectURL(blob);
      triggerDownload(url, `${fileBase()}.png`);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  });

  pdfBtn.addEventListener('click', () => {
    render();
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({
      unit: 'px',
      format: [W, H],
      orientation: 'portrait',
      hotfixes: ['px_scaling'],
    });
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, W, H);
    pdf.save(`${fileBase()}.pdf`);
  });

  // Avisa antes de sair se houver dados preenchidos (nada é salvo)
  window.addEventListener('beforeunload', (e) => {
    if (state.img || nameInput.value.trim()) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  // ---------- início ----------

  async function init() {
    const names = ['bg_strips', 'ring', 'tape', 'title', 'ref', 'hole_mask'];
    const keys = ['strips', 'ring', 'tape', 'title', 'ref', 'hole'];
    const images = await Promise.all(names.map((n) => loadImage(`assets/${n}.png`)));
    keys.forEach((k, i) => (assets[k] = images[i]));

    // Espera a fonte do nome antes de desenhar, senão o preview usa a fonte de reserva
    try {
      await document.fonts.load(`80px ${NAME_FONT}`);
    } catch (_) {
      /* segue com a fonte de reserva */
    }
    render();
  }

  init().catch(() => alert('Não foi possível carregar os arquivos do modelo.'));
})();