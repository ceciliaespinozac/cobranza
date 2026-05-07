import { db } from '@/lib/db'

const INSTRUCCIONES_INICIALES = [
  {
    procedencia: 'BUPA',
    instruccion: 'Usar código 0801007 en lugar de 0801005 SOLAMENTE si el campo SUBTIPO EXAMEN dice exactamente "biopsia rapida" o "biopsia rápida". Para biopsias de piel también usar 0801007. En cualquier otro subtipo, usar 0801005.',
  },
  {
    procedencia: 'BICE',
    instruccion: 'Usar código 0801007 en lugar de 0801005 SOLAMENTE si el campo SUBTIPO EXAMEN dice exactamente "biopsia rapida" o "biopsia rápida". En cualquier otro subtipo, usar 0801005.',
  },
  {
    procedencia: 'CMEDS',
    instruccion: 'Usar código 0801007 en lugar de 0801005 SOLAMENTE si el campo SUBTIPO EXAMEN dice exactamente "biopsia rapida" o "biopsia rápida". Para biopsias de piel también usar 0801007. En cualquier otro subtipo, usar 0801005.',
  },
  {
    procedencia: 'FACH',
    instruccion: 'Usar código 0801007 en lugar de 0801005 SOLAMENTE si el campo SUBTIPO EXAMEN dice exactamente "biopsia rapida" o "biopsia rápida". En cualquier otro subtipo, usar 0801005.',
  },
  {
    procedencia: 'CHP',
    instruccion: 'Usar código 0801007 en lugar de 0801005 SOLAMENTE si el campo SUBTIPO EXAMEN dice exactamente "biopsia rapida" o "biopsia rápida". En cualquier otro subtipo, usar 0801005.',
  },
  {
    procedencia: 'INDISA',
    instruccion: 'Usar código 0801007 en lugar de 0801005 SOLAMENTE si el campo SUBTIPO EXAMEN dice exactamente "biopsia rapida" o "biopsia rápida". En cualquier otro subtipo, usar 0801005.',
  },
   {
    procedencia: 'CVONCO',
    instruccion: 'Siempre cobrar los tres códigos juntos: 0801005 + 0801008 + 0801007, independientemente del tipo de muestra.',
  },
  {
    procedencia: 'CTAB',
    instruccion: 'Para biopsias de mama core (cuando la muestra menciona "mama", "core", "CNB" o "aguja"): cobrar 0801005 + 0801008 + 0801007. Para cualquier otro tipo de muestra, usar reglas generales.',
  },
  {
    procedencia: 'ONCOM',
    instruccion: 'Para biopsias de mama core (cuando la muestra menciona "mama", "core", "CNB" o "aguja"): cobrar SOLO 0801007, sin agregar 0801005 ni 0801008. Para cualquier otro tipo de muestra, usar reglas generales.',
  },
]

export async function GET() {
  try {
    for (const inst of INSTRUCCIONES_INICIALES) {
      await db.instruccionProcedencia.upsert({
        where: { procedencia: inst.procedencia },
        update: { instruccion: inst.instruccion },
        create: inst,
      })
    }
    const todas = await db.instruccionProcedencia.findMany()
    return Response.json({ ok: true, total: todas.length, instrucciones: todas })
  } catch (error) {
    return Response.json({ ok: false, mensaje: String(error) }, { status: 500 })
  }
}