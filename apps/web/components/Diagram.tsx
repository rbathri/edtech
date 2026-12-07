// Draws a lesson diagram as SVG from its data (Venn diagrams, arrow mappings, number lines, graphs, tables).
import type { Diagram as D } from '@/lib/lesson';

const INK = '#141a2e', MUTE = '#5b6378', LINE = '#c9cfdd', BRAND = '#2446d8', FILL = 'rgba(36,70,216,0.16)', COLORS = ['#2446d8', '#c93a2b', '#1f8a4c', '#b36b00'];
const T = (p: React.SVGProps<SVGTextElement>) => <text fontSize={15} fill={INK} textAnchor="middle" dominantBaseline="middle" {...p} />;

/** Wraps a comma list onto lines of at most `w` characters. */
function lines(s: string | undefined, w = 12): string[] {
  if (!s) return [];
  const parts = s.split(/,\s*/), out: string[] = [];
  let cur = '';
  for (const p of parts) { const next = cur ? `${cur}, ${p}` : p; if (next.length > w && cur) { out.push(cur + ','); cur = p; } else cur = next; }
  if (cur) out.push(cur);
  return out;
}
const Multi = ({ x, y, s, w, size = 15 }: { x: number; y: number; s?: string; w?: number; size?: number }) => {
  const ls = lines(s, w);
  return <>{ls.map((t, i) => <T key={i} x={x} y={y + (i - (ls.length - 1) / 2) * (size + 3)} fontSize={size}>{t}</T>)}</>;
};

function Venn1(d: Extract<D, { type: 'venn1' }>) {
  const UY = 214;
  const shIn = d.shade?.includes('in'), shOut = d.shade?.includes('out');
  return (
    <svg viewBox="0 0 400 240" role="img" aria-label={d.caption}>
      <rect x="10" y="10" width="380" height="220" rx="10" fill={shOut ? FILL : '#fff'} stroke={INK} />
      {shOut && <circle cx="200" cy="125" r="80" fill="#fff" />}
      <circle cx="200" cy="125" r="80" fill={shIn ? FILL : 'none'} stroke={BRAND} strokeWidth={2} />
      <T x={22} y={UY} textAnchor="start" fontWeight={700} fontSize={14} fill={MUTE}>{d.universe ?? 'U'}</T><T x={200} y={30} fontWeight={700} fill={BRAND}>{d.label}</T>
      <Multi x={200} y={125} s={d.inside} w={14} /><Multi x={335} y={40} s={d.outside} w={10} size={14} />
    </svg>
  );
}

function Venn2(d: Extract<D, { type: 'venn2' }>) {
  const UY = 214;
  const sh = new Set(d.shade ?? []), r = 78;
  const ax = d.disjoint ? 125 : d.subset ? 200 : 160, bx = d.disjoint ? 275 : d.subset ? 200 : 240;
  const br = d.subset ? 42 : r;
  const id = `v2${ax}${bx}`;
  return (
    <svg viewBox="0 0 400 240" role="img" aria-label={d.caption}>
      <defs>
        <clipPath id={`${id}A`}><circle cx={ax} cy={125} r={r} /></clipPath>
        <mask id={`${id}nB`}><rect width="400" height="240" fill="#fff" /><circle cx={bx} cy={d.subset ? 140 : 125} r={br} fill="#000" /></mask>
        <mask id={`${id}nA`}><rect width="400" height="240" fill="#fff" /><circle cx={ax} cy={125} r={r} fill="#000" /></mask>
      </defs>
      <rect x="10" y="10" width="380" height="220" rx="10" fill={sh.has('out') ? FILL : '#fff'} stroke={INK} />
      {sh.has('out') && <><circle cx={ax} cy={125} r={r} fill="#fff" /><circle cx={bx} cy={d.subset ? 140 : 125} r={br} fill="#fff" /></>}
      {sh.has('a') && <circle cx={ax} cy={125} r={r} fill={FILL} mask={`url(#${id}nB)`} />}
      {sh.has('b') && <circle cx={bx} cy={d.subset ? 140 : 125} r={br} fill={FILL} mask={d.subset ? undefined : `url(#${id}nA)`} />}
      {sh.has('ab') && <circle cx={bx} cy={d.subset ? 140 : 125} r={br} fill={FILL} clipPath={`url(#${id}A)`} />}
      <circle cx={ax} cy={125} r={r} fill="none" stroke={COLORS[0]} strokeWidth={2} />
      <circle cx={bx} cy={d.subset ? 140 : 125} r={br} fill="none" stroke={COLORS[1]} strokeWidth={2} />
      <T x={22} y={UY} textAnchor="start" fontWeight={700} fontSize={14} fill={MUTE}>{d.universe ?? 'U'}</T>
      <T x={d.subset ? 140 : ax - 50} y={d.subset ? 58 : 38} fontWeight={700} fill={COLORS[0]}>{d.labels[0]}</T>
      <T x={d.subset ? 200 : bx + 50} y={d.subset ? 108 : 38} fontWeight={700} fill={COLORS[1]}>{d.labels[1]}</T>
      {d.subset ? <>
        <Multi x={200} y={150} s={d.regions?.b ?? d.regions?.ab} w={9} size={14} />
        <Multi x={200} y={78} s={d.regions?.a} w={14} size={14} />
      </> : <>
        <Multi x={d.disjoint ? ax : ax - 30} y={125} s={d.regions?.a} w={d.disjoint ? 12 : 8} size={14} />
        {!d.disjoint && <Multi x={200} y={125} s={d.regions?.ab} w={6} size={14} />}
        <Multi x={d.disjoint ? bx : bx + 30} y={125} s={d.regions?.b} w={d.disjoint ? 12 : 8} size={14} />
      </>}
      <Multi x={350} y={205} s={d.regions?.out} w={10} size={13} />
    </svg>
  );
}

function Venn3(d: Extract<D, { type: 'venn3' }>) {
  const UY = 244;
  const sh = new Set(d.shade ?? []), r = 72, C = [[160, 110], [240, 110], [200, 178]] as const;
  // shading: draw each region by clipping circle intersections and masking the others
  const reg: Record<string, [number[], number[]]> = { a: [[0], [1, 2]], b: [[1], [0, 2]], c: [[2], [0, 1]], ab: [[0, 1], [2]], bc: [[1, 2], [0]], ca: [[0, 2], [1]], abc: [[0, 1, 2], []] };
  const pos: Record<string, [number, number]> = { a: [128, 92], b: [272, 92], c: [200, 222], ab: [200, 88], bc: [242, 160], ca: [158, 160], abc: [200, 134] };
  return (
    <svg viewBox="0 0 400 270" role="img" aria-label={d.caption}>
      <defs>
        {C.map(([x, y], i) => <clipPath key={i} id={`v3c${i}`}><circle cx={x} cy={y} r={r} /></clipPath>)}
        {C.map(([x, y], i) => <mask key={i} id={`v3m${i}`}><rect width="400" height="270" fill="#fff" /><circle cx={x} cy={y} r={r} fill="#000" /></mask>)}
      </defs>
      <rect x="10" y="10" width="380" height="250" rx="10" fill={sh.has('out') ? FILL : '#fff'} stroke={INK} />
      {sh.has('out') && C.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={r} fill="#fff" />)}
      {Object.entries(reg).filter(([k]) => sh.has(k)).map(([k, [ins, outs]]) => {
        let el: React.ReactElement = <rect width="400" height="270" fill={FILL} />;
        for (const o of outs) el = <g mask={`url(#v3m${o})`}>{el}</g>;
        for (const i of ins) el = <g clipPath={`url(#v3c${i})`}>{el}</g>;
        return <g key={k}>{el}</g>;
      })}
      {C.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={r} fill="none" stroke={COLORS[i]} strokeWidth={2} />)}
      <T x={22} y={UY} textAnchor="start" fontWeight={700} fontSize={14} fill={MUTE}>{d.universe ?? 'U'}</T>
      <T x={92} y={48} fontWeight={700} fill={COLORS[0]}>{d.labels[0]}</T><T x={308} y={48} fontWeight={700} fill={COLORS[1]}>{d.labels[1]}</T><T x={290} y={238} fontWeight={700} fill={COLORS[2]}>{d.labels[2]}</T>
      {Object.entries(pos).map(([k, [x, y]]) => <Multi key={k} x={x} y={y} s={d.regions?.[k as keyof typeof d.regions]} w={7} size={14} />)}
      <Multi x={350} y={238} s={d.regions?.out} w={8} size={13} />
    </svg>
  );
}

function Mapping(d: Extract<D, { type: 'mapping' }>) {
  const n = d.from.items.length, m = d.to.items.length, rows = Math.max(n, m), h = Math.max(200, rows * 44 + 70);
  const y = (i: number, k: number) => 55 + ((h - 90) * (i + 0.5)) / k;
  return (
    <svg viewBox={`0 0 400 ${h}`} role="img" aria-label={d.caption}>
      <defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill={BRAND} /></marker></defs>
      <ellipse cx="90" cy={h / 2 + 10} rx="62" ry={(h - 60) / 2} fill="#f3f5f9" stroke={INK} />
      <ellipse cx="310" cy={h / 2 + 10} rx="62" ry={(h - 60) / 2} fill="#f3f5f9" stroke={INK} />
      <T x={90} y={22} fontWeight={700}>{d.from.label}</T><T x={310} y={22} fontWeight={700}>{d.to.label}</T>
      {d.rule && <T x={200} y={22} fill={BRAND} fontSize={14}>{d.rule}</T>}
      {d.from.items.map((t, i) => <g key={i}><circle cx={90} cy={y(i, n)} r={4} fill={INK} /><T x={70} y={y(i, n)} textAnchor="end">{t}</T></g>)}
      {d.to.items.map((t, i) => <g key={i}><circle cx={310} cy={y(i, m)} r={4} fill={INK} /><T x={330} y={y(i, m)} textAnchor="start">{t}</T></g>)}
      {d.arrows.map(([a, b], k) => <line key={k} x1={96} y1={y(a, n)} x2={302} y2={y(b, m)} stroke={BRAND} strokeWidth={1.8} markerEnd="url(#ah)" />)}
    </svg>
  );
}

function NumberLine(d: Extract<D, { type: 'numberLine' }>) {
  const X = (v: number) => 30 + ((v - d.min) * 340) / (d.max - d.min), step = d.step ?? 1, ticks: number[] = [];
  for (let v = d.min; v <= d.max + 1e-9; v += step) ticks.push(+v.toFixed(6));
  const iv = d.intervals ?? [], multi = iv.length > 1;
  return (
    <svg viewBox={`0 0 400 ${multi ? 125 + (iv.length - 1) * 32 : 100}`} role="img" aria-label={d.caption}>
      <line x1={14} y1={60} x2={386} y2={60} stroke={INK} strokeWidth={1.5} />
      <path d="M386,60 l-8,-4 v8 z M14,60 l8,-4 v8 z" fill={INK} />
      {ticks.map(v => <g key={v}><line x1={X(v)} y1={54} x2={X(v)} y2={66} stroke={INK} /><T x={X(v)} y={82} fontSize={13} fill={MUTE}>{v < 0 ? `−${-v}` : v}</T></g>)}
      {iv.map((t, i) => {
        const c = COLORS[i % 4], yl = multi ? 116 + i * 32 : 60, openL = t.from <= d.min, openR = t.to >= d.max;
        const x1 = openL ? 16 : X(t.from), x2 = openR ? 384 : X(t.to);
        return <g key={i}>
          <line x1={x1} y1={yl} x2={x2} y2={yl} stroke={c} strokeWidth={6} opacity={0.75} />
          {openL ? <path d={`M${x1 - 4},${yl} l10,-7 v14 z`} fill={c} /> : <circle cx={x1} cy={yl} r={6} fill={t.lo === '[' ? c : '#fff'} stroke={c} strokeWidth={2} />}
          {openR ? <path d={`M${x2 + 4},${yl} l-10,-7 v14 z`} fill={c} /> : <circle cx={x2} cy={yl} r={6} fill={t.hi === ']' ? c : '#fff'} stroke={c} strokeWidth={2} />}
          {t.label && <T x={(x1 + x2) / 2} y={multi ? yl - 14 : 34} fill={c} fontSize={14} fontWeight={600}>{t.label}</T>}
        </g>;
      })}
      {(d.points ?? []).map((p, i) => <g key={i}><circle cx={X(p.x)} cy={60} r={6} fill={p.filled === false ? '#fff' : COLORS[1]} stroke={COLORS[1]} strokeWidth={2} />
        {p.label && <T x={X(p.x)} y={36} fill={COLORS[1]} fontSize={14}>{p.label}</T>}</g>)}
    </svg>
  );
}

function Grid(d: Extract<D, { type: 'grid' }>) {
  const S = 300 / (d.max - d.min), X = (v: number) => 50 + (v - d.min) * S, Y = (v: number) => 330 - (v - d.min) * S, ks: number[] = [];
  for (let v = d.min; v <= d.max; v++) ks.push(v);
  return (
    <svg viewBox="0 0 400 360" role="img" aria-label={d.caption}>
      {ks.map(v => <g key={v}><line x1={X(v)} y1={Y(d.min)} x2={X(v)} y2={Y(d.max)} stroke="#eef0f5" /><line x1={X(d.min)} y1={Y(v)} x2={X(d.max)} y2={Y(v)} stroke="#eef0f5" /></g>)}
      {d.min <= 0 && d.max >= 0 && <><line x1={X(d.min)} y1={Y(0)} x2={X(d.max)} y2={Y(0)} stroke={INK} /><line x1={X(0)} y1={Y(d.min)} x2={X(0)} y2={Y(d.max)} stroke={INK} />
        <T x={X(d.max) + 12} y={Y(0)} fontSize={14}>x</T><T x={X(0)} y={Y(d.max) - 10} fontSize={14}>y</T></>}
      {ks.filter(v => v && (d.max - d.min <= 10 || v % 2 === 0)).map(v => <g key={v}><T x={X(v)} y={Y(0) + 14} fontSize={11} fill={MUTE}>{v < 0 ? `−${-v}` : v}</T><T x={X(0) - 12} y={Y(v)} fontSize={11} fill={MUTE}>{v < 0 ? `−${-v}` : v}</T></g>)}
      {d.points.map((p, i) => <g key={i}><circle cx={X(p.x)} cy={Y(p.y)} r={5} fill={COLORS[i % 4]} />{p.label && <T x={X(p.x) + (p.x >= 0 ? 8 : -8)} y={Y(p.y) - 12} textAnchor={p.x >= 0 ? 'start' : 'end'} fontSize={13} fill={COLORS[i % 4]}>{p.label}</T>}</g>)}
    </svg>
  );
}

function Plot(d: Extract<D, { type: 'plot' }>) {
  const [x0, x1] = d.x, [y0, y1] = d.y, X = (v: number) => 40 + ((v - x0) * 330) / (x1 - x0), Y = (v: number) => 250 - ((v - y0) * 220) / (y1 - y0);
  const clamp = (v: number) => Math.max(y0 - (y1 - y0), Math.min(y1 + (y1 - y0), v));
  const paths = d.curves.map(c => { let p = '', pen = false; for (const pt of c.pts) { if (!pt || pt[1] < y0 - (y1 - y0) || pt[1] > y1 + (y1 - y0)) { pen = false; continue; } p += `${pen ? 'L' : 'M'}${X(pt[0]).toFixed(1)},${Y(clamp(pt[1])).toFixed(1)} `; pen = true; } return p; });
  return (
    <svg viewBox="0 0 400 280" role="img" aria-label={d.caption}>
      <defs><clipPath id="pc"><rect x={40} y={30} width={330} height={220} /></clipPath></defs>
      <rect x={40} y={30} width={330} height={220} fill="#fff" stroke={LINE} />
      {y0 <= 0 && y1 >= 0 && <line x1={40} x2={370} y1={Y(0)} y2={Y(0)} stroke={INK} />}
      {x0 <= 0 && x1 >= 0 && <line y1={30} y2={250} x1={X(0)} x2={X(0)} stroke={INK} />}
      {(d.hlines ?? []).map(h => <line key={h} x1={40} x2={370} y1={Y(h)} y2={Y(h)} stroke={COLORS[3]} strokeDasharray="6 4" strokeWidth={1.5} />)}
      {(d.vlines ?? []).map(v => <line key={v} y1={30} y2={250} x1={X(v)} x2={X(v)} stroke={COLORS[3]} strokeDasharray="6 4" strokeWidth={1.5} />)}
      <g clipPath="url(#pc)">{paths.map((p, i) => <path key={i} d={p} fill="none" stroke={d.curves[i].color ?? COLORS[i % 4]} strokeWidth={2.5} />)}</g>
      <T x={40} y={265} fontSize={12} fill={MUTE}>{x0}</T><T x={370} y={265} fontSize={12} fill={MUTE}>{x1}</T>
      <T x={26} y={250} fontSize={12} fill={MUTE}>{y0}</T><T x={26} y={32} fontSize={12} fill={MUTE}>{y1}</T>
      {d.curves.some(c => c.label) && <rect x={46} y={34} width={Math.max(...d.curves.map(c => (c.label ?? '').length)) * 8 + 16} height={d.curves.filter(c => c.label).length * 18 + 6} fill="#fff" opacity={0.9} rx={4} />}
      {d.curves.map((c, i) => c.label && <T key={i} x={54} y={46 + i * 18} textAnchor="start" fontSize={14} fill={c.color ?? COLORS[i % 4]} fontWeight={600}>{c.label}</T>)}
    </svg>
  );
}

function Nested(d: Extract<D, { type: 'nested' }>) {
  const n = d.labels.length;
  return (
    <svg viewBox="0 0 400 260" role="img" aria-label={d.caption}>
      {d.labels.map((l, i) => { const k = i / n, w = 380 - i * (300 / n) * 1.05, h = 240 - i * (200 / n) * 1.0, x = 200 - w / 2, y = 250 - h;
        return <g key={i}><rect x={x} y={y} width={w} height={h} rx={16} fill={`rgba(36,70,216,${0.05 + k * 0.12})`} stroke={BRAND} />
          <T x={x + 16} y={y + 18} textAnchor="start" fontWeight={700}>{l}</T>
          {d.examples?.[i] && <T x={x + w - 14} y={i === n - 1 ? y + 40 : y + 18} textAnchor="end" fontSize={13} fill={MUTE}>{d.examples[i]}</T>}</g>; })}
    </svg>
  );
}

function Flow(d: Extract<D, { type: 'flow' }>) {
  const ws = d.nodes.map(t => Math.max(70, t.length * 7.6 + 20)), gap = 46, W = ws.reduce((a, b) => a + b, 0) + gap * (d.nodes.length - 1) + 16;
  const xs = ws.map((_, i) => 8 + ws.slice(0, i).reduce((a, b) => a + b, 0) + gap * i);
  if (W > 560) {
    // too wide for a phone: stack the boxes top to bottom
    const bw = Math.max(...ws), H = d.nodes.length * 84 - 30;
    return (
      <svg viewBox={`0 0 400 ${H}`} role="img" aria-label={d.caption}>
        <defs><marker id="fv" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill={BRAND} /></marker></defs>
        {d.nodes.map((t, i) => <g key={i}>
          <rect x={200 - bw / 2} y={i * 84} width={bw} height={44} rx={10} fill={i % 2 ? '#eef1fd' : '#fff'} stroke={i % 2 ? BRAND : INK} />
          <T x={200} y={i * 84 + 22} fontSize={14}>{t}</T>
          {i < d.nodes.length - 1 && <><line x1={200} y1={i * 84 + 48} x2={200} y2={i * 84 + 80} stroke={BRAND} strokeWidth={2} markerEnd="url(#fv)" />
            {d.edges?.[i] && <T x={212} y={i * 84 + 64} textAnchor="start" fill={BRAND} fontSize={13} fontWeight={600}>{d.edges[i]}</T>}</>}
        </g>)}
      </svg>
    );
  }
  return (
    <svg viewBox={`0 0 ${Math.max(400, W)} 100`} role="img" aria-label={d.caption}>
      <defs><marker id="fh" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill={BRAND} /></marker></defs>
      {d.nodes.map((t, i) => <g key={i}>
        <rect x={xs[i]} y={40} width={ws[i]} height={44} rx={10} fill={i % 2 ? '#eef1fd' : '#fff'} stroke={i % 2 ? BRAND : INK} />
        <T x={xs[i] + ws[i] / 2} y={62} fontSize={13}>{t}</T>
        {i < d.nodes.length - 1 && <><line x1={xs[i] + ws[i] + 4} y1={62} x2={xs[i + 1] - 4} y2={62} stroke={BRAND} strokeWidth={2} markerEnd="url(#fh)" />
          {d.edges?.[i] && <T x={xs[i] + ws[i] + gap / 2} y={26} fill={BRAND} fontSize={13} fontWeight={600}>{d.edges[i]}</T>}</>}
      </g>)}
    </svg>
  );
}

function Arrow(d: Extract<D, { type: 'arrow' }>) {
  const n = d.nodes.length, R = 85, P = d.nodes.map((_, i) => [200 + R * Math.cos(-Math.PI / 2 + (2 * Math.PI * i) / n), 130 + R * Math.sin(-Math.PI / 2 + (2 * Math.PI * i) / n)]);
  return (
    <svg viewBox="0 0 400 260" role="img" aria-label={d.caption}>
      <defs><marker id="rh" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill={BRAND} /></marker></defs>
      {d.edges.map(([a, b], k) => {
        const [x1, y1] = P[a], [x2, y2] = P[b];
        if (a === b) { const ox = (x1 - 200) / R, oy = (y1 - 130) / R, cx = x1 + ox * 26, cy = y1 + oy * 26;
          return <circle key={k} cx={cx} cy={cy} r={13} fill="none" stroke={BRAND} strokeWidth={1.6} />; }
        const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, bend = d.edges.some(([p, q]) => p === b && q === a) ? 14 : 0;
        const mx = (x1 + x2) / 2 - uy * bend, my = (y1 + y2) / 2 + ux * bend;
        return <path key={k} d={`M${x1 + ux * 16},${y1 + uy * 16} Q${mx},${my} ${x2 - ux * 17},${y2 - uy * 17}`} fill="none" stroke={BRAND} strokeWidth={1.6} markerEnd="url(#rh)" />;
      })}
      {d.nodes.map((t, i) => <g key={i}><circle cx={P[i][0]} cy={P[i][1]} r={15} fill="#fff" stroke={INK} strokeWidth={1.5} /><T x={P[i][0]} y={P[i][1] + 1} fontWeight={700}>{t}</T></g>)}
    </svg>
  );
}

function Table(d: Extract<D, { type: 'table' }>) {
  const hi = new Set((d.highlight ?? []).map(([r, c]) => `${r},${c}`));
  return (
    <table className="dtable">
      <thead><tr>{d.head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
      <tbody>{d.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={hi.has(`${i},${j}`) ? 'hl' : undefined}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
}

export function Diagram({ d }: { d: D }) {
  const body = (() => {
    switch (d.type) {
      case 'venn1': return <Venn1 {...d} />;
      case 'venn2': return <Venn2 {...d} />;
      case 'venn3': return <Venn3 {...d} />;
      case 'mapping': return <Mapping {...d} />;
      case 'numberLine': return <NumberLine {...d} />;
      case 'grid': return <Grid {...d} />;
      case 'plot': return <Plot {...d} />;
      case 'nested': return <Nested {...d} />;
      case 'flow': return <Flow {...d} />;
      case 'table': return <Table {...d} />;
      case 'arrow': return <Arrow {...d} />;
    }
  })();
  return <figure className="diagram">{body}<figcaption>{d.caption}</figcaption></figure>;
}
