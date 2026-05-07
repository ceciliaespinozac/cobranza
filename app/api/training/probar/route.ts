// app/api/training/probar/route.ts
// Prueba las reglas generadas con datos de Abril 2026 (datos de control)
// Codifica los exámenes usando las reglas por procedencia y compara con FileMaker

import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import Anthropic from '@anthropic-ai/sdk'

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

// Umbral de confianza para marcar como "requiere revisión"
const UMBRAL_CONFIANZA_MINIMA = 0.7

// Parsea códigos históricos al mismo formato que lib/experimentos.ts
function parsearCodigos(codigosStr: string | null): Array<{codigo: string, cantidad: number}> {
  if (!codigosStr) return []
  const codigos: Array<{codigo: string, cantidad: number}> = []
  const matches = codigosStr.match(/\d{7}/g) || []

  for (const codigo of matches) {
    // Busca cantidad asociada: "x N" o "x N" después del código
    const posicion = codigosStr.indexOf(codigo)
    const fragmentoPost = codigosStr.substring(posicion, posicion + 20)
    const cantMatch = fragmentoPost.match(/x\s*(\d+)/)
    const cantidad = cantMatch ? parseInt(cantMatch[1]) : 1

    // Evita duplicados (si el mismo código aparece en un grupo "(0801005 + 0801008) x 3")
    const existente = codigos.find(c => c.codigo === codigo)
    if (!existente) {
      codigos.push({ codigo, cantidad })
    }
  }
  return codigos
}

// Calcula coincidencia entre sugeridos e históricos
function calcularCoincidencia(
  sugeridos: Array<{codigo: string, cantidad: number}>,
  historicos: Array<{codigo: string, cantidad: number}>
): number {
  if (historicos.length === 0 && sugeridos.length === 0) return 1.0
  if (historicos.length === 0 || sugeridos.length === 0) return 0.0

  let coincidencias = 0
  for (const hist of historicos) {
    const sug = sugeridos.find(s => s.codigo === hist.codigo)
    if (sug) {
      if (sug.cantidad === hist.cantidad) {
        coincidencias += 1
      } else {
        coincidencias += 0.5 // Código correcto pero cantidad diferente
      }
    }
  }

  const total = Math.max(historicos.length, sugeridos.length)
  return coincidencias / total
}

// Codifica un examen usando las reglas de su procedencia
async function codificarConReglas(
  examen: any,
  reglas: any
): Promise<{ codigosSugeridos: string, confianza: number, razonamiento: string }> {

  const reglasTexto = JSON.stringify(reglas, null, 2)

  const prompt = 'Eres un codificador experto de exámenes de anatomía patológica con códigos FONASA.' +
    '\n\nUSA EXACTAMENTE ESTAS REGLAS para codificar el siguiente examen:' +
    '\n\nREGLAS PARA ' + examen.procedencia + ':' +
    '\n' + reglasTexto.substring(0, 3000) +
    '\n\nEXAMEN A CODIFICAR:' +
    '\n- Procedencia: ' + (examen.procedencia || 'no especificada') +
    '\n- Tipo de muestra: ' + (examen.tipoMuestra || 'no especificado') +
    '\n- Subtipo: ' + (examen.subtipo || 'no especificado') +
    '\n- N° de muestras/frascos: ' + (examen.numeroMuestras || 'no especificado') +
    '\n- Hipótesis diagnóstica: ' + (examen.antecedentes ? examen.antecedentes.substring(0, 300) : 'no especificada') +
    '\n\nCódigos FONASA válidos: 0801001, 0801002, 0801003, 0801004, 0801005, 0801006, 0801007, 0801008, 0801009, 0801010, 0801011' +
    '\n\nResponde en JSON con este formato exacto:' +
    '\n{' +
    '\n  "codigos": [{"codigo": "0801001", "cantidad": 1}, ...],' +
    '\n  "confianza": 0.95,' +
    '\n  "razonamiento": "Explicación breve de por qué estos códigos",' +
    '\n  "requiere_revision": false,' +
    '\n  "motivo_revision": null' +
    '\n}' +
    '\n\n"confianza" debe ser un número entre 0 y 1.' +
    '\nSi no estás seguro o el caso es atípico, pon "requiere_revision": true y explica en "motivo_revision".' +
    '\nResponde SOLO con el JSON.'

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 800,
    messages: [{ role: 'user', content: prompt }]
  })

  const contenido = response.content[0].type === 'text' ? response.content[0].text : '{}'

  let resultado: any = {}
  try {
    resultado = JSON.parse(contenido)
  } catch {
    const match = contenido.match(/\{[\s\S]*\}/)
    if (match) {
      try { resultado = JSON.parse(match[0]) } catch {}
    }
  }

  // Formatea los códigos como string
  const codigos = resultado.codigos || []
  let codigosStr = ''
  if (codigos.length === 1) {
    const c = codigos[0]
    codigosStr = c.cantidad > 1 ? '(' + c.codigo + ') x ' + c.cantidad : c.codigo
  } else if (codigos.length > 1) {
    const partes = codigos.map((c: any) => c.codigo)
    const cantBase = codigos[0]?.cantidad || 1
    const todasIgual = codigos.every((c: any) => c.cantidad === cantBase)
    if (todasIgual && cantBase > 1) {
      codigosStr = '(' + partes.join(' + ') + ') x ' + cantBase
    } else {
      codigosStr = partes.join(' + ')
    }
  }

  const confianza = typeof resultado.confianza === 'number'
    ? Math.min(1, Math.max(0, resultado.confianza))
    : 0.5

  return {
    codigosSugeridos: codigosStr,
    confianza,
    razonamiento: resultado.razonamiento || ''
  }
}

// POST /api/training/probar
// Body: { loteSize?: number, procedencia?: string, soloNuevos?: boolean }
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { loteSize = 20, procedencia, soloNuevos = true } = body

    // Verifica que haya datos de control (Abril)
    const totalControl = await db.datoEntrenamiento.count({
      where: { periodo: 'control', codigosFetched: true }
    })

    if (totalControl === 0) {
      return NextResponse.json({
        error: 'No hay datos de control (Abril 2026). Primero extrae los datos del mes 2026-04.'
      }, { status: 400 })
    }

    // Verifica que haya reglas generadas
    const totalReglas = await db.reglaGenerada.count({ where: { activa: true } })

    if (totalReglas === 0) {
      return NextResponse.json({
        error: 'No hay reglas generadas. Primero ejecuta el análisis de datos de entrenamiento.'
      }, { status: 400 })
    }

    // Construye filtro para datos de control
    const filtro: any = {
      periodo: 'control',
      codigosFetched: true
    }
    if (procedencia) filtro.procedencia = procedencia

    // Si soloNuevos, excluye los que ya tienen resultado
    if (soloNuevos) {
      const yaEvaluados = await db.resultadoPrueba.findMany({
        select: { informeNumero: true }
      })
      const numerosEvaluados = yaEvaluados.map(r => r.informeNumero)
      if (numerosEvaluados.length > 0) {
        filtro.NOT = { informeNumero: { in: numerosEvaluados } }
      }
    }

    // Obtiene el lote a procesar
    const examenes = await db.datoEntrenamiento.findMany({
      where: filtro,
      take: loteSize,
      orderBy: { id: 'asc' }
    })

    if (examenes.length === 0) {
      const totalEvaluados = await db.resultadoPrueba.count()
      return NextResponse.json({
        mensaje: 'No hay exámenes pendientes de evaluar',
        totalEvaluados,
        completado: true
      })
    }

    // Precarga todas las reglas necesarias
    const procedenciasNecesarias = [...new Set(examenes.map(e => e.procedencia))]
    const reglasMap: Record<string, any> = {}

    for (const proc of procedenciasNecesarias) {
      const regla = await db.reglaGenerada.findFirst({
        where: { procedencia: proc, activa: true },
        orderBy: { version: 'desc' }
      })
      if (regla) {
        try {
          reglasMap[proc] = JSON.parse(regla.reglas)
        } catch {
          reglasMap[proc] = null
        }
      }
    }

    const resultados: any[] = []
    let procesados = 0
    let sinRegla = 0

    for (const examen of examenes) {
      const reglas = reglasMap[examen.procedencia]

      if (!reglas) {
        // Sin regla para esta procedencia
        await db.resultadoPrueba.upsert({
          where: { id: -1 }, // Fuerza create
          update: {},
          create: {
            informeNumero: examen.informeNumero,
            procedencia: examen.procedencia,
            tipoMuestra: examen.tipoMuestra,
            numeroMuestras: examen.numeroMuestras,
            antecedentes: examen.antecedentes,
            codigosSugeridos: null,
            codigosHistoricos: examen.codigosHistoricos,
            coincidencia: null,
            confianza: 0,
            requiereRevision: true,
            motivoRevision: 'Sin reglas para procedencia: ' + examen.procedencia,
            razonamiento: null
          }
        }).catch(async () => {
          // Si falla upsert, intenta create directo
          await db.resultadoPrueba.create({
            data: {
              informeNumero: examen.informeNumero,
              procedencia: examen.procedencia,
              tipoMuestra: examen.tipoMuestra,
              numeroMuestras: examen.numeroMuestras,
              antecedentes: examen.antecedentes,
              codigosSugeridos: null,
              codigosHistoricos: examen.codigosHistoricos,
              coincidencia: null,
              confianza: 0,
              requiereRevision: true,
              motivoRevision: 'Sin reglas para procedencia: ' + examen.procedencia,
              razonamiento: null
            }
          })
        })
        sinRegla++
        continue
      }

      try {
        const { codigosSugeridos, confianza, razonamiento } = await codificarConReglas(examen, reglas)

        // Calcula coincidencia
        const historicos = parsearCodigos(examen.codigosHistoricos)
        const sugeridos = parsearCodigos(codigosSugeridos)
        const coincidencia = calcularCoincidencia(sugeridos, historicos)

        // Determina si requiere revisión
        const requiereRevision = confianza < UMBRAL_CONFIANZA_MINIMA || coincidencia < 0.5

        let motivoRevision: string | null = null
        if (requiereRevision) {
          const motivos = []
          if (confianza < UMBRAL_CONFIANZA_MINIMA) {
            motivos.push('Baja confianza (' + Math.round(confianza * 100) + '%)')
          }
          if (coincidencia < 0.5) {
            motivos.push('Baja coincidencia con histórico (' + Math.round(coincidencia * 100) + '%)')
          }
          motivoRevision = motivos.join('; ')
        }

        await db.resultadoPrueba.create({
          data: {
            informeNumero: examen.informeNumero,
            procedencia: examen.procedencia,
            tipoMuestra: examen.tipoMuestra,
            numeroMuestras: examen.numeroMuestras,
            antecedentes: examen.antecedentes,
            codigosSugeridos,
            codigosHistoricos: examen.codigosHistoricos,
            coincidencia,
            confianza,
            requiereRevision,
            motivoRevision,
            razonamiento
          }
        })

        resultados.push({
          informeNumero: examen.informeNumero,
          procedencia: examen.procedencia,
          codigosSugeridos,
          codigosHistoricos: examen.codigosHistoricos,
          coincidencia: Math.round(coincidencia * 100),
          confianza: Math.round(confianza * 100),
          requiereRevision
        })

        procesados++

      } catch (err: any) {
        console.error('Error codificando ' + examen.informeNumero + ':', err)
      }
    }

    // Estadísticas del lote
    const totalEvaluados = await db.resultadoPrueba.count()
    const totalControl2 = await db.datoEntrenamiento.count({ where: { periodo: 'control' } })
    const promedioCoincidencia = resultados.length > 0
      ? resultados.reduce((s, r) => s + r.coincidencia, 0) / resultados.length
      : 0
    const paraRevision = resultados.filter(r => r.requiereRevision).length

    return NextResponse.json({
      mensaje: 'Lote procesado',
      procesadosEnLote: procesados,
      sinReglaEnLote: sinRegla,
      totalEvaluados,
      totalControl: totalControl2,
      progresoGlobal: Math.round((totalEvaluados / totalControl2) * 100),
      estadisticasLote: {
        promedioCoincidencia: Math.round(promedioCoincidencia),
        paraRevision,
        porcentajeRevision: resultados.length > 0 ? Math.round((paraRevision / resultados.length) * 100) : 0
      },
      resultados
    })

  } catch (error: any) {
    console.error('Error en prueba:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

// GET /api/training/probar
// Devuelve estadísticas y resultados de la prueba
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const procedencia = searchParams.get('procedencia')
  const soloRevision = searchParams.get('soloRevision') === 'true'
  const pagina = parseInt(searchParams.get('pagina') || '1')
  const porPagina = parseInt(searchParams.get('porPagina') || '50')

  const where: any = {}
  if (procedencia) where.procedencia = procedencia
  if (soloRevision) where.requiereRevision = true

  // Estadísticas globales
  const totalResultados = await db.resultadoPrueba.count()
  const paraRevision = await db.resultadoPrueba.count({ where: { requiereRevision: true } })
  const totalControl = await db.datoEntrenamiento.count({ where: { periodo: 'control' } })

  // Estadísticas por procedencia
  const porProcedencia = await db.resultadoPrueba.groupBy({
    by: ['procedencia'],
    _count: { id: true },
    _avg: { coincidencia: true, confianza: true }
  })

  // Resultados paginados
  const resultados = await db.resultadoPrueba.findMany({
    where,
    skip: (pagina - 1) * porPagina,
    take: porPagina,
    orderBy: { coincidencia: 'asc' }
  })

  // Histograma de coincidencia
  const rangos = [
    { label: '0-20%', min: 0, max: 0.2 },
    { label: '21-40%', min: 0.2, max: 0.4 },
    { label: '41-60%', min: 0.4, max: 0.6 },
    { label: '61-80%', min: 0.6, max: 0.8 },
    { label: '81-100%', min: 0.8, max: 1.01 }
  ]

  const histograma = await Promise.all(rangos.map(async rango => {
    const count = await db.resultadoPrueba.count({
      where: {
        coincidencia: { gte: rango.min, lt: rango.max }
      }
    })
    return { rango: rango.label, cantidad: count }
  }))

  // Promedio global de coincidencia
  const promedioData = await db.resultadoPrueba.aggregate({
    _avg: { coincidencia: true, confianza: true }
  })

  return NextResponse.json({
    resumen: {
      totalEvaluados: totalResultados,
      totalControl,
      pendientes: totalControl - totalResultados,
      progresoGlobal: totalControl > 0 ? Math.round((totalResultados / totalControl) * 100) : 0,
      promedioCoincidencia: Math.round((promedioData._avg.coincidencia || 0) * 100),
      promedioConfianza: Math.round((promedioData._avg.confianza || 0) * 100),
      paraRevision,
      porcentajeRevision: totalResultados > 0 ? Math.round((paraRevision / totalResultados) * 100) : 0
    },
    histograma,
    porProcedencia: porProcedencia.map(p => ({
      procedencia: p.procedencia,
      evaluados: p._count.id,
      coincidenciaPromedio: Math.round((p._avg.coincidencia || 0) * 100),
      confianzaPromedio: Math.round((p._avg.confianza || 0) * 100)
    })).sort((a, b) => b.evaluados - a.evaluados),
    resultados
  })
}
