// app/api/training/analizar/route.ts
// Analiza los datos de entrenamiento con Claude y genera reglas por procedencia

import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import Anthropic from '@anthropic-ai/sdk'

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

// Cuántos ejemplos enviar a Claude por procedencia
const MAX_EJEMPLOS_POR_PROCEDENCIA = 80

// Análisis de una procedencia específica
async function analizarProcedencia(
  procedencia: string,
  datos: any[]
): Promise<{ reglas: any, resumen: string }> {

  // Formatea los datos de entrenamiento
  const ejemplosTexto = datos.slice(0, MAX_EJEMPLOS_POR_PROCEDENCIA).map((d, i) => {
    const partes = []
    partes.push('Ejemplo ' + (i + 1) + ':')
    partes.push('  Tipo muestra: ' + (d.tipoMuestra || 'no especificado'))
    partes.push('  Subtipo: ' + (d.subtipo || 'no especificado'))
    partes.push('  N° muestras/frascos: ' + (d.numeroMuestras || 'no especificado'))
    partes.push('  Hipótesis diagnóstica: ' + (d.antecedentes ? d.antecedentes.substring(0, 200) : 'no especificada'))
    partes.push('  Códigos asignados: ' + (d.codigosHistoricos || 'sin código'))
    return partes.join('\n')
  }).join('\n\n')

  // Estadísticas básicas de los datos
  const totalDatos = datos.length
  const conCodigos = datos.filter(d => d.codigosHistoricos).length

  // Frecuencia de códigos
  const frecCodigos: Record<string, number> = {}
  for (const d of datos) {
    if (!d.codigosHistoricos) continue
    const codigos = d.codigosHistoricos.match(/\d{7}/g) || []
    for (const c of codigos) {
      frecCodigos[c] = (frecCodigos[c] || 0) + 1
    }
  }
  const codigosOrdenados = Object.entries(frecCodigos)
    .sort((a, b) => b[1] - a[1])
    .map(([cod, cnt]) => cod + ' (' + cnt + ' veces)')
    .join(', ')

  const prompt = 'Eres un experto en codificación de exámenes de anatomía patológica con códigos FONASA en Chile.' +
    '\n\nAnaliza los siguientes ' + totalDatos + ' exámenes reales de la institución "' + procedencia + '"' +
    ' (de un total de ' + conCodigos + ' con códigos asignados) y genera REGLAS EXPLÍCITAS de codificación.' +
    '\n\nCódigos FONASA disponibles:' +
    '\n- 0801001: Biopsia - 1 frasco' +
    '\n- 0801002: Biopsia - 2 frascos' +
    '\n- 0801003: Biopsia - 3 frascos' +
    '\n- 0801004: Biopsia - 4 frascos' +
    '\n- 0801005: Biopsia - 5 o más frascos' +
    '\n- 0801006: Pieza quirúrgica pequeña' +
    '\n- 0801007: Pieza quirúrgica grande' +
    '\n- 0801008: Estudio especial (inmunohistoquímica, etc.)' +
    '\n- 0801009: Citología' +
    '\n- 0801010: Citología + biopsia' +
    '\n- 0801011: Autopsia' +
    '\n\nCódigos más frecuentes en esta institución: ' + codigosOrdenados +
    '\n\n--- DATOS DE ENTRENAMIENTO ---\n\n' + ejemplosTexto +
    '\n\n--- FIN DE DATOS ---' +
    '\n\nGenera reglas de codificación en formato JSON con esta estructura exacta:' +
    '\n{' +
    '\n  "reglas_generales": ["regla 1", "regla 2", ...],' +
    '\n  "reglas_por_tipo_muestra": {' +
    '\n    "nombre del tipo": {' +
    '\n      "codigo_default": "0801001",' +
    '\n      "cantidad_threshold": [' +
    '\n        {"hasta": 4, "codigo": "0801001"},' +
    '\n        {"desde": 5, "codigo": "0801005"}' +
    '\n      ],' +
    '\n      "notas": "observaciones específicas"' +
    '\n    }' +
    '\n  },' +
    '\n  "reglas_especiales": [' +
    '\n    {' +
    '\n      "condicion": "descripción de la condición",' +
    '\n      "codigo": "0801008",' +
    '\n      "cantidad": 1,' +
    '\n      "tambien_aplica": "0801001",' +
    '\n      "notas": "cuándo aplica"' +
    '\n    }' +
    '\n  ],' +
    '\n  "umbral_confianza": {' +
    '\n    "alto": "cuándo estar muy seguro",' +
    '\n    "bajo": "cuándo pedir revisión humana"' +
    '\n  }' +
    '\n}' +
    '\n\nResponde SOLO con el JSON, sin texto adicional antes ni después.'

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 4000,
    messages: [{ role: 'user', content: prompt }]
  })

  const contenido = response.content[0].type === 'text' ? response.content[0].text : ''

  // Extrae JSON de la respuesta
  let reglas: any = {}
  try {
    // Intenta parsear directamente
    reglas = JSON.parse(contenido)
  } catch {
    // Busca JSON en la respuesta
    const match = contenido.match(/\{[\s\S]*\}/)
    if (match) {
      try {
        reglas = JSON.parse(match[0])
      } catch {
        reglas = { error: 'No se pudo parsear', raw: contenido.substring(0, 500) }
      }
    }
  }

  // Genera resumen legible
  const resumenPrompt = 'Basándote en estas reglas de codificación para "' + procedencia + '":' +
    '\n' + JSON.stringify(reglas, null, 2).substring(0, 2000) +
    '\n\nEscribe un resumen en español de 3-5 oraciones que explique las reglas principales. ' +
    'Sé específico y usa términos médicos apropiados.'

  const resumenResponse = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 500,
    messages: [{ role: 'user', content: resumenPrompt }]
  })

  const resumen = resumenResponse.content[0].type === 'text'
    ? resumenResponse.content[0].text
    : 'Sin resumen disponible'

  return { reglas, resumen }
}

// POST /api/training/analizar
// Body: { procedencia?: string, regenerar?: boolean }
// Si procedencia es null/vacío, analiza todas las procedencias
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { procedencia, regenerar = false } = body

    // Verifica que haya datos de entrenamiento
    const totalDatos = await db.datoEntrenamiento.count({
      where: { periodo: 'entrenamiento', codigosFetched: true }
    })

    if (totalDatos === 0) {
      return NextResponse.json({
        error: 'No hay datos de entrenamiento. Primero extrae los datos de Febrero y Marzo 2026.'
      }, { status: 400 })
    }

    // Determina qué procedencias analizar
    let procedenciasAAnalizar: string[]

    if (procedencia) {
      procedenciasAAnalizar = [procedencia]
    } else {
      // Obtiene todas las procedencias con al menos 10 ejemplos con código
      const grupos = await db.datoEntrenamiento.groupBy({
        by: ['procedencia'],
        where: { periodo: 'entrenamiento', codigosFetched: true, NOT: { codigosHistoricos: null } },
        _count: { id: true },
        having: { id: { _count: { gte: 10 } } }
      })
      procedenciasAAnalizar = grupos.map(g => g.procedencia).filter(p => p)
    }

    if (procedenciasAAnalizar.length === 0) {
      return NextResponse.json({
        error: 'No hay procedencias con suficientes datos (mínimo 10 exámenes con códigos)'
      }, { status: 400 })
    }

    const resultados: any[] = []
    const errores: any[] = []

    for (const proc of procedenciasAAnalizar) {
      try {
        // Verifica si ya existe una regla activa (y no se pide regenerar)
        if (!regenerar) {
          const reglaExistente = await db.reglaGenerada.findFirst({
            where: { procedencia: proc, activa: true },
            orderBy: { createdAt: 'desc' }
          })
          if (reglaExistente) {
            resultados.push({
              procedencia: proc,
              accion: 'omitida',
              motivo: 'Ya tiene regla activa (usa regenerar: true para actualizar)'
            })
            continue
          }
        }

        // Obtiene datos de entrenamiento para esta procedencia
        const datos = await db.datoEntrenamiento.findMany({
          where: {
            procedencia: proc,
            periodo: 'entrenamiento',
            codigosFetched: true,
            NOT: { codigosHistoricos: null }
          },
          select: {
            tipoMuestra: true,
            subtipo: true,
            numeroMuestras: true,
            antecedentes: true,
            codigosHistoricos: true
          },
          orderBy: { id: 'asc' }
        })

        if (datos.length < 5) {
          resultados.push({
            procedencia: proc,
            accion: 'omitida',
            motivo: 'Menos de 5 ejemplos disponibles (' + datos.length + ')'
          })
          continue
        }

        console.log('Analizando procedencia: ' + proc + ' (' + datos.length + ' ejemplos)')

        // Si se regenera, desactiva reglas anteriores
        if (regenerar) {
          await db.reglaGenerada.updateMany({
            where: { procedencia: proc, activa: true },
            data: { activa: false }
          })
        }

        // Analiza con Claude
        const { reglas, resumen } = await analizarProcedencia(proc, datos)

        // Obtiene versión actual
        const ultimaRegla = await db.reglaGenerada.findFirst({
          where: { procedencia: proc },
          orderBy: { version: 'desc' }
        })
        const nuevaVersion = (ultimaRegla?.version || 0) + 1

        // Guarda la regla generada
        const reglaGuardada = await db.reglaGenerada.create({
          data: {
            procedencia: proc,
            reglas: JSON.stringify(reglas),
            resumen,
            muestrasAnalizadas: datos.length,
            version: nuevaVersion,
            activa: true
          }
        })

        resultados.push({
          procedencia: proc,
          accion: 'generada',
          version: nuevaVersion,
          muestrasAnalizadas: datos.length,
          reglaId: reglaGuardada.id,
          resumen: resumen.substring(0, 200) + '...'
        })

      } catch (err: any) {
        console.error('Error analizando ' + proc + ':', err)
        errores.push({ procedencia: proc, error: err.message })
      }
    }

    return NextResponse.json({
      mensaje: 'Análisis completado',
      totalProcedenciasAnalizadas: procedenciasAAnalizar.length,
      generadas: resultados.filter(r => r.accion === 'generada').length,
      omitidas: resultados.filter(r => r.accion === 'omitida').length,
      errores: errores.length,
      resultados,
      erroresDetalle: errores
    })

  } catch (error: any) {
    console.error('Error en análisis:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

// GET /api/training/analizar
// Devuelve las reglas generadas
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const procedencia = searchParams.get('procedencia')

  if (procedencia) {
    const reglas = await db.reglaGenerada.findMany({
      where: { procedencia, activa: true },
      orderBy: { createdAt: 'desc' }
    })
    return NextResponse.json({ procedencia, reglas })
  }

  // Lista todas las procedencias con reglas
  const reglas = await db.reglaGenerada.findMany({
    where: { activa: true },
    orderBy: [{ procedencia: 'asc' }, { version: 'desc' }],
    select: {
      id: true,
      procedencia: true,
      resumen: true,
      muestrasAnalizadas: true,
      version: true,
      createdAt: true
    }
  })

  return NextResponse.json({ totalReglas: reglas.length, reglas })
}
