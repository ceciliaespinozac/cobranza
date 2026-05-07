// app/api/training/extraer/route.ts
// Extrae exámenes de FileMaker en lotes y los guarda en SQLite
// Soporta: extracción de datos del examen + obtención de códigos históricos
// Usa paginación para manejar >20.000 registros

import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { Agent, fetch as undiciFetch } from 'undici'

const agent = new Agent({ connect: { rejectUnauthorized: false } })

const FM_HOST = process.env.FILEMAKER_HOST
const FM_DB = process.env.FILEMAKER_DATABASE
const FM_USER = process.env.FILEMAKER_USERNAME
const FM_PASS = process.env.FILEMAKER_PASSWORD

// Obtiene token FileMaker
async function getToken(): Promise<string> {
  const url = FM_HOST + '/fmi/data/v2/databases/' + FM_DB + '/sessions'
  const credentials = Buffer.from(FM_USER + ':' + FM_PASS).toString('base64')
  const res = await undiciFetch(url, {
    method: 'POST',
    headers: {
      'Authorization': 'Basic ' + credentials,
      'Content-Type': 'application/json'
    },
    body: '{}',
    // @ts-ignore
    dispatcher: agent
  })
  const data = await res.json() as any
  if (!data.response?.token) {
    throw new Error('No token: ' + JSON.stringify(data))
  }
  return data.response.token
}

async function deleteToken(token: string) {
  const url = FM_HOST + '/fmi/data/v2/databases/' + FM_DB + '/sessions/' + token
  await undiciFetch(url, {
    method: 'DELETE',
    headers: { 'Authorization': 'Bearer ' + token },
    // @ts-ignore
    dispatcher: agent
  })
}

// Rango de fechas por mes
function getRangoFecha(mes: string): string {
  if (mes === '2026-02') return '02/01/2026...02/28/2026'
  if (mes === '2026-03') return '03/01/2026...03/31/2026'
  if (mes === '2026-04') return '04/01/2026...04/30/2026'
  throw new Error('Mes no válido: ' + mes)
}

function getPeriodo(mes: string): string {
  if (mes === '2026-02' || mes === '2026-03') return 'entrenamiento'
  if (mes === '2026-04') return 'control'
  return 'desconocido'
}

// Extrae un lote de exámenes desde FileMaker
async function extraerLoteExamenes(
  token: string,
  mes: string,
  offset: number,
  limit: number
): Promise<{ records: any[], totalCount: number }> {
  const layout = 'TEXTO*'
  const url = FM_HOST + '/fmi/data/v2/databases/' + FM_DB + '/layouts/' + encodeURIComponent(layout) + '/_find'
  const rangoFecha = getRangoFecha(mes)

  const body = {
    query: [{ FECHA: rangoFecha }],
    limit: limit,
    offset: offset + 1  // FileMaker usa offset base 1
  }

  const res = await undiciFetch(url, {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + token,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body),
    // @ts-ignore
    dispatcher: agent
  })

  const data = await res.json() as any

  if (data.messages?.[0]?.code === '401') {
    // Sin resultados
    return { records: [], totalCount: 0 }
  }

  if (data.messages?.[0]?.code !== '0') {
    throw new Error('Error FM: ' + JSON.stringify(data.messages))
  }

  const totalCount = parseInt(data.response?.dataInfo?.foundCount || '0')
  const records = data.response?.data || []
  return { records, totalCount }
}

// Obtiene códigos históricos para múltiples informes a la vez (OR query)
async function obtenerCodigosLote(
  token: string,
  informeNumeros: string[]
): Promise<Record<string, string>> {
  if (informeNumeros.length === 0) return {}

  const layout = 'Biopsias Ingresos Camilo'
  const url = FM_HOST + '/fmi/data/v2/databases/' + FM_DB + '/layouts/' + encodeURIComponent(layout) + '/_find'

  // FileMaker OR query: array de condiciones
  const query = informeNumeros.map(num => ({ '_fk_Informe_Número': num }))

  const body = {
    query: query,
    limit: informeNumeros.length * 20  // máx 20 códigos por informe
  }

  const res = await undiciFetch(url, {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + token,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body),
    // @ts-ignore
    dispatcher: agent
  })

  const data = await res.json() as any

  if (data.messages?.[0]?.code === '401') return {}

  const records = data.response?.data || []

  // Agrupa por informe número (igual que obtenerCodigosHistoricos en lib/filemaker.ts)
  const codigosPorInforme: Record<string, string[]> = {}
  for (const rec of records) {
    const fields = rec.fieldData
    const informeNum = String(fields['_fk_Informe_Número'] || '').trim()
    if (!informeNum) continue
    const codigo = String(fields['Códigos Prestación'] || '').trim()
    if (!codigo) continue
    if (!codigosPorInforme[informeNum]) codigosPorInforme[informeNum] = []
    codigosPorInforme[informeNum].push(codigo)
  }

  // Formatea igual que el sistema existente: join con ' + '
  const resultado: Record<string, string> = {}
  for (const [informeNum, codigos] of Object.entries(codigosPorInforme)) {
    const filtrados = codigos.filter(c => c && c.trim() !== '')
    if (filtrados.length > 0) {
      resultado[informeNum] = filtrados.join(' + ')
    }
  }

  return resultado
}

// POST /api/training/extraer
// Body: { mes: "2026-02" | "2026-03" | "2026-04", accion: "examenes" | "codigos" | "estado" }
// Para "examenes": extrae un lote de exámenes (sin códigos, más rápido)
// Para "codigos": obtiene códigos para registros que no los tienen
// Para "estado": devuelve el estado actual
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { mes, accion = 'examenes', loteSize = 100 } = body

    if (!mes) {
      return NextResponse.json({ error: 'Falta el parámetro mes' }, { status: 400 })
    }

    // --- ESTADO ---
    if (accion === 'estado') {
      const estado = await db.estadoExtraccion.findUnique({ where: { mes } })
      const conteo = await db.datoEntrenamiento.count({ where: { mes } })
      const conCodigos = await db.datoEntrenamiento.count({ where: { mes, codigosFetched: true } })
      return NextResponse.json({
        mes,
        estado: estado || null,
        registrosEnDB: conteo,
        conCodigos
      })
    }

    // --- EXTRAER EXÁMENES ---
    if (accion === 'examenes') {
      // Encuentra desde dónde continuar
      let estadoActual = await db.estadoExtraccion.findUnique({ where: { mes } })

      if (estadoActual?.completado) {
        return NextResponse.json({
          mensaje: 'Extracción de exámenes ya completada para ' + mes,
          estado: estadoActual,
          completado: true
        })
      }

      const offset = estadoActual?.registrosExtraidos || 0
      const token = await getToken()

      try {
        const { records, totalCount } = await extraerLoteExamenes(token, mes, offset, loteSize)

        if (records.length === 0) {
          // Marcar como completado
          await db.estadoExtraccion.upsert({
            where: { mes },
            update: { completado: true, totalRegistros: offset },
            create: { mes, completado: true, totalRegistros: offset, registrosExtraidos: offset, codigosFetched: 0 }
          })
          return NextResponse.json({
            mensaje: 'Extracción completada',
            totalExtraidos: offset,
            completado: true
          })
        }

        const periodo = getPeriodo(mes)

        // Guarda registros en SQLite (ignora duplicados)
        let guardados = 0
        for (const rec of records) {
          const f = rec.fieldData
          const informeNum = String(f['INFORME Nº'] || f['INFORME No'] || f['Informe Nº'] || '').trim()
          if (!informeNum) continue

          try {
            await db.datoEntrenamiento.upsert({
              where: { informeNumero: informeNum },
              update: {}, // No sobreescribe si ya existe
              create: {
                informeNumero: informeNum,
                procedencia: String(f['PROCEDENCIA'] || f['Procedencia'] || '').trim(),
                tipoMuestra: String(f['TIPO MUESTRA'] || f['tipo muestra'] || f['Tipo Muestra'] || '').trim() || null,
                subtipo: String(f['SUBTIPO EXAMEN'] || f['subtipo examen'] || f['Subtipo'] || '').trim() || null,
                numeroMuestras: parseInt(String(f['numero muestras'] || f['Numero Muestras'] || f['NUMERO MUESTRAS'] || '0')) || null,
                antecedentes: String(f['ANTECEDENTES'] || f['Antecedentes'] || f['antecedentes'] || '').trim() || null,
                periodo,
                mes,
                codigosFetched: false
              }
            })
            guardados++
          } catch (e) {
            // Registro duplicado, continúa
          }
        }

        const nuevosExtraidos = offset + records.length
        const esFinal = nuevosExtraidos >= totalCount

        await db.estadoExtraccion.upsert({
          where: { mes },
          update: {
            totalRegistros: totalCount,
            registrosExtraidos: nuevosExtraidos,
            completado: esFinal
          },
          create: {
            mes,
            totalRegistros: totalCount,
            registrosExtraidos: nuevosExtraidos,
            completado: esFinal,
            codigosFetched: 0
          }
        })

        return NextResponse.json({
          mes,
          loteExtraido: records.length,
          guardados,
          totalExtraidos: nuevosExtraidos,
          totalFileMaker: totalCount,
          progreso: Math.round((nuevosExtraidos / totalCount) * 100),
          completado: esFinal,
          siguienteOffset: esFinal ? null : nuevosExtraidos
        })

      } finally {
        await deleteToken(token)
      }
    }

    // --- OBTENER CÓDIGOS ---
    if (accion === 'codigos') {
      // Encuentra registros sin códigos
      const sinCodigos = await db.datoEntrenamiento.findMany({
        where: { mes, codigosFetched: false },
        take: loteSize,
        select: { id: true, informeNumero: true }
      })

      if (sinCodigos.length === 0) {
        return NextResponse.json({
          mensaje: 'Todos los códigos ya obtenidos para ' + mes,
          completado: true
        })
      }

      const token = await getToken()

      try {
        const informeNumeros = sinCodigos.map(r => r.informeNumero)
        const codigosMap = await obtenerCodigosLote(token, informeNumeros)

        // Actualiza registros con sus códigos
        let actualizados = 0
        for (const registro of sinCodigos) {
          const codigo = codigosMap[registro.informeNumero] || null
          await db.datoEntrenamiento.update({
            where: { id: registro.id },
            data: {
              codigosHistoricos: codigo,
              codigosFetched: true
            }
          })
          actualizados++
        }

        // Actualiza estado
        const totalConCodigos = await db.datoEntrenamiento.count({
          where: { mes, codigosFetched: true }
        })
        const totalRegistros = await db.datoEntrenamiento.count({ where: { mes } })

        await db.estadoExtraccion.upsert({
          where: { mes },
          update: { codigosFetched: totalConCodigos },
          create: {
            mes,
            totalRegistros,
            registrosExtraidos: totalRegistros,
            codigosFetched: totalConCodigos,
            completado: true
          }
        })

        const restantes = totalRegistros - totalConCodigos

        return NextResponse.json({
          mes,
          loteActualizado: actualizados,
          totalConCodigos,
          totalRegistros,
          restantes,
          progreso: Math.round((totalConCodigos / totalRegistros) * 100),
          completado: restantes === 0
        })

      } finally {
        await deleteToken(token)
      }
    }

    return NextResponse.json({ error: 'Acción no válida: ' + accion }, { status: 400 })

  } catch (error: any) {
    console.error('Error en extracción:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

// GET /api/training/extraer?mes=2026-02
// Devuelve estado de extracción para un mes
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const mes = searchParams.get('mes')

  if (!mes) {
    // Estado de todos los meses
    const estados = await db.estadoExtraccion.findMany()
    const conteos = await db.datoEntrenamiento.groupBy({
      by: ['mes'],
      _count: { id: true }
    })
    return NextResponse.json({ estados, conteos })
  }

  const estado = await db.estadoExtraccion.findUnique({ where: { mes } })
  const conteo = await db.datoEntrenamiento.count({ where: { mes } })
  const conCodigos = await db.datoEntrenamiento.count({ where: { mes, codigosFetched: true } })
  const sinCodigos = conteo - conCodigos

  return NextResponse.json({
    mes,
    estado,
    registrosEnDB: conteo,
    conCodigos,
    sinCodigos
  })
}
