// Formula sheet for each sub-topic: the formulas, with a short note on when to use each.
import type { FormulaSheet } from '@/lib/lesson';

export function FormulaSheets({ sheets, open = false }: { sheets: FormulaSheet[]; open?: boolean }) {
  return (
    <div className="sheets">
      {sheets.map(s => (
        <details key={s.subTopicId} className="sheet" open={open}>
          <summary>{s.title}</summary>
          {s.groups.map((g, i) => (
            <div key={i}>
              <h4>{g.heading}</h4>
              <table className="ftable"><tbody>{g.items.map((it, k) => <tr key={k}><td className="f">{it.f}</td><td className="small mute">{it.note}</td></tr>)}</tbody></table>
            </div>
          ))}
        </details>
      ))}
    </div>
  );
}
