// Interactive place-and-route viewer for the SIMD processor page.
// Steps through the five Innovus stages of the 16-node chip. Each stage has
// one or two screenshots, a note on what to look for, and the numbers that
// stage's timing report gave. Zoom with the buttons, then drag or scroll to pan.
(() => {
  const root = document.querySelector('[data-layout]');
  if (!root) return;
  const base = root.dataset.layout;

  const STAGES = [
    { tab: 'Floorplan', title: 'Stage 1: floorplan',
      note: 'The empty core with its power grid. Nothing is placed yet.',
      facts: [['Core area', '4.50 mm²'], ['Die area', '4.67 mm²'], ['Target utilization', '0.60']],
      views: [
        { name: 'Full chip', file: 'pnr-1-floorplan.webp', alt: 'Floorplan of the chip: an empty blue square core crossed by vertical power stripes.', look: 'The vertical lines are pairs of power and ground stripes. The ring around the edge carries power to them.' },
        { name: 'Corner detail', file: 'pnr-1-floorplan-detail.webp', alt: 'Close view of the top right corner of the floorplan: power and ground rings, one vertical stripe pair, and thin horizontal rails joined to the ring by vias.', look: 'Top right corner. The thin horizontal rails feed each row of cells and connect to the ring through vias.' } ] },
    { tab: 'Placement', title: 'Stage 2: placement',
      note: 'About 806,000 standard cells placed, with wires hidden.',
      facts: [['Cells', 'about 806,000'], ['Density', '58%'], ['Setup slack', '+2.578 ns'], ['Violating paths', '0']],
      views: [
        { name: 'Full chip', file: 'pnr-2-place.webp', alt: 'Placement view: a square of grey standard cells with darker gaps between clusters of logic, and yellow pins around the edge.', look: 'The darker channels are empty space between clusters of logic. The yellow marks on the edge are the chip’s pins.' } ] },
    { tab: 'Clock tree', title: 'Stage 3: clock tree',
      note: 'The clock network, drawn over the placed cells.',
      facts: [['Insertion delay', '0.82 to 0.90 ns'], ['Skew', '0.083 ns'], ['Setup slack', '+1.842 ns'], ['Hold slack', '+0.067 ns']],
      views: [
        { name: 'Full chip', file: 'pnr-3-clock-tree.webp', alt: 'The placed chip with only the clock wires shown, as thin green and yellow lines spread across the whole core.', look: 'Only clock wires are shown. The tree reaches the flip-flops of all 16 nodes with 0.083 ns between the earliest and latest arrival.' } ] },
    { tab: 'Routing', title: 'Stage 4: routing',
      note: 'Every signal wire routed, colored by metal layer.',
      facts: [['Setup slack', '+1.579 ns'], ['Violating paths', '0'], ['Wire length', '17.4 m']],
      views: [
        { name: 'Full chip', file: 'pnr-4-route.webp', alt: 'The routed chip colored by metal layer in red, orange, yellow, green, and blue, with small X markers scattered across it.', look: 'Each color is one metal layer. The X markers are the router’s own design-rule markers at this stage; the final check comes in the next stage.' },
        { name: 'Edge detail', file: 'pnr-4-route-detail.webp', alt: 'Close view of the bottom edge of the routed chip: dense signal wires above the horizontal power and ground rings.', look: 'Bottom edge of the core. Signal wires run on the metal layers above the power and ground rings.' } ] },
    { tab: 'Final', title: 'Stage 5: final design',
      note: 'Filler cells added, then the layout checks.',
      facts: [['Connectivity check', 'clean'], ['Design-rule check', '1 metal-1 spacing violation'], ['Clock period', '13 ns']],
      views: [
        { name: 'Routing', file: 'pnr-5-final.webp', alt: 'The final routed chip colored by metal layer, with a single small X marker left of center.', look: 'The single X, left of center, is the one metal-1 spacing violation. An ECO fix removed it but added 259,399 max-capacitance violations, so we kept it and documented it.' },
        { name: 'Cells', file: 'pnr-5-final-cells.webp', alt: 'The final chip with wires hidden: every row filled with standard cells and filler cells, giving an even grey square.', look: 'Wires hidden. Every row is now filled with standard cells or filler cells, so the gaps from stage 2 are gone.' } ] },
  ];
  const ZOOMS = [1, 1.5, 2, 3, 4];

  const el = (tag, attrs = {}, text) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text != null) n.textContent = text;
    return n;
  };

  root.replaceChildren();
  const bar = el('div', { class: 'wave-bar' });
  const tabs = el('div', { class: 'wave-tabs', role: 'group', 'aria-label': 'Place-and-route stage' });
  const tabBtns = STAGES.map((s, i) => {
    const b = el('button', { type: 'button', class: 'wave-btn', 'aria-pressed': 'false' }, (i + 1) + '. ' + s.tab);
    b.addEventListener('click', () => load(i, 0));
    tabs.append(b);
    return b;
  });
  const zoom = el('div', { class: 'wave-zoom', role: 'group', 'aria-label': 'Zoom' });
  const zOut = el('button', { type: 'button', class: 'wave-btn wave-btn-sq', 'aria-label': 'Zoom out' }, '−');
  const zIn = el('button', { type: 'button', class: 'wave-btn wave-btn-sq', 'aria-label': 'Zoom in' }, '+');
  zoom.append(zOut, zIn);
  bar.append(tabs, zoom);

  const title = el('p', { class: 'wave-title' });
  const sub = el('p', { class: 'wave-sub' });
  const body = el('div', { class: 'layout-body' });
  const pane = el('div', { class: 'layout-pane', tabindex: '0', role: 'group', 'aria-label': 'Layout picture. When zoomed in, drag or use the arrow keys to move around.' });
  const img = el('img', { class: 'layout-img', width: '1200', height: '1200', alt: '', draggable: 'false' });
  pane.append(img);
  const side = el('div', { class: 'layout-side' });
  const views = el('div', { class: 'wave-tabs', role: 'group', 'aria-label': 'View' });
  const look = el('p', { class: 'layout-look', role: 'status' });
  const facts = el('dl', { class: 'specline layout-facts' });
  side.append(views, look, facts);
  body.append(pane, side);
  const hint = el('p', { class: 'wave-hint' }, 'Pick a stage, then zoom in and drag the picture to look around.');
  root.append(bar, title, sub, body, hint);

  let si = 0, vi = 0, zi = 0;

  function setZoom(n) {
    const cx = (pane.scrollLeft + pane.clientWidth / 2) / pane.scrollWidth;
    const cy = (pane.scrollTop + pane.clientHeight / 2) / pane.scrollHeight;
    zi = Math.max(0, Math.min(ZOOMS.length - 1, n));
    img.style.width = (ZOOMS[zi] * 100) + '%';
    pane.classList.toggle('is-zoomed', zi > 0);
    pane.scrollLeft = cx * pane.scrollWidth - pane.clientWidth / 2;
    pane.scrollTop = cy * pane.scrollHeight - pane.clientHeight / 2;
    zOut.disabled = zi === 0;
    zIn.disabled = zi === ZOOMS.length - 1;
  }

  function load(s, v) {
    si = s; vi = v;
    const st = STAGES[si], view = st.views[vi];
    tabBtns.forEach((b, i) => b.setAttribute('aria-pressed', i === si ? 'true' : 'false'));
    title.textContent = st.title;
    sub.textContent = st.note;
    img.src = base + view.file;
    img.alt = view.alt;
    look.textContent = view.look;
    views.replaceChildren();
    views.hidden = st.views.length < 2;
    st.views.forEach((w, i) => {
      const b = el('button', { type: 'button', class: 'wave-btn', 'aria-pressed': i === vi ? 'true' : 'false' }, w.name);
      b.addEventListener('click', () => load(si, i));
      views.append(b);
    });
    facts.replaceChildren();
    for (const [k, val] of st.facts) facts.append(el('dt', {}, k), el('dd', { class: 'nums' }, val));
    setZoom(0);
  }

  zOut.addEventListener('click', () => setZoom(zi - 1));
  zIn.addEventListener('click', () => setZoom(zi + 1));

  // Drag to pan when zoomed in.
  let drag = null;
  pane.addEventListener('pointerdown', (e) => {
    if (zi === 0 || e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, l: pane.scrollLeft, t: pane.scrollTop };
    pane.setPointerCapture(e.pointerId);
  });
  pane.addEventListener('pointermove', (e) => {
    if (!drag) return;
    pane.scrollLeft = drag.l - (e.clientX - drag.x);
    pane.scrollTop = drag.t - (e.clientY - drag.y);
  });
  const end = () => { drag = null; };
  pane.addEventListener('pointerup', end);
  pane.addEventListener('pointercancel', end);

  load(4, 0);
})();
