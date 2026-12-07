import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { requireUserId } from '@/lib/session';
import { getStudent } from '@/lib/students';
import { formulaSheets, loadPack } from '@/lib/curriculum';
import { examOf, subsForExam } from '@edtech/engine';
import { FormulaSheets } from '@/components/FormulaSheets';

export const dynamic = 'force-dynamic';

/** Every formula of the unit, one sheet per sub-topic in the student's exam. Prints cleanly. */
export default async function Formulas() {
  const userId = await requireUserId();
  const st = await getStudent(db(), userId);
  if (!st) redirect('/onboarding');
  const { pack } = await loadPack(db(), st.packId);
  const sheets = await formulaSheets(db(), subsForExam(pack, st.examId).map(s => s.id));
  return (
    <div className="stack">
      <div><h1>Formula sheet</h1><p className="mute">{pack.unit}, up to {examOf(pack, st.examId).name} depth. Print it or save it as a PDF from your browser.</p></div>
      <FormulaSheets sheets={sheets} open />
    </div>
  );
}
