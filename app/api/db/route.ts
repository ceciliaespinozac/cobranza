import { db } from '@/lib/db'

const CAMPOS_INICIALES = [
  { id: 1, nombre: 'Texto del informe',     campo_fm: 'TEXTO BIOPSIAS::TEXTO', activo: true, orden: 1 },
  { id: 2, nombre: 'Diagnóstico',           campo_fm: 'DIAGNOSTICO',           activo: true, orden: 2 },
  { id: 3, nombre: 'Tipo de muestra',       campo_fm: 'MUESTRA DE',            activo: true, orden: 3 },
  { id: 4, nombre: 'Antecedentes clínicos', campo_fm: 'ANTECEDENTES',          activo: true, orden: 4 },
  { id: 5, nombre: 'Macroscopía',           campo_fm: 'MACRO PATOLOGO',        activo: true, orden: 5 },
  { id: 6, nombre: 'Patólogo informante',   campo_fm: 'PATOLOGO INFORMANTE',   activo: true, orden: 6 },
  { id: 7, nombre: 'Número de informe',     campo_fm: 'INFORME Nº',            activo: true, orden: 7 },
  { id: 8, nombre: 'Fecha',                 campo_fm: 'FECHA',                 activo: true, orden: 8 },
  { id: 9, nombre: 'Códigos de orden',      campo_fm: 'TIPO ORDEN ATENCION',   activo: false, orden: 9 },
]

export async function GET() {
  try {
    for (const campo of CAMPOS_INICIALES) {
      await db.mapeoCampo.upsert({
        where: { id: campo.id },
        update: campo,
        create: campo,
      })
    }

    const campos = await db.mapeoCampo.findMany({ orderBy: { orden: 'asc' } })
    return Response.json({ ok: true, total: campos.length, campos })

  } catch (error) {
    return Response.json({ ok: false, mensaje: String(error) }, { status: 500 })
  }
}