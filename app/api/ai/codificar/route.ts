import Anthropic from '@anthropic-ai/sdk'
import { getToken, deleteToken, obtenerCodigosHistoricos, obtenerCodigosFonasa } from '@/lib/filemaker'
import { Agent, fetch as undiciFetch } from 'undici'
import { crearExperimento, guardarResultado } from '@/lib/experimentos'
import { db } from '@/lib/db'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
const agent = new Agent({ connect: { rejectUnauthorized: false } })
const HOST = process.env.FILEMAKER_HOST
const DATABASE = process.env.FILEMAKER_DATABASE

async function obtenerExamen(informeNumero: number) {
  let token = ''
  try {
    token = await getToken()
    const response = await undiciFetch(
      `${HOST}/fmi/data/v1/databases/${DATABASE}/layouts/${encodeURIComponent('TEXTO*')}/_find`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: [{ 'INFORME Nº': String(informeNumero) }] }),
        dispatcher: agent,
      }
    )
    const data = await response.json() as any
    await deleteToken(token)
    return data.response?.data?.[0]?.fieldData ?? null
  } catch (error) {
    if (token) await deleteToken(token)
    throw error
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const informeNum = parseInt(searchParams.get('informe') || '1051000')
  const guardar = searchParams.get('guardar') === 'true'

  try {
    const [examen, codigosFonasa] = await Promise.all([
      obtenerExamen(informeNum),
      obtenerCodigosFonasa(),
    ])

    if (!examen) {
      return Response.json({ ok: false, mensaje: 'Examen no encontrado' })
    }

    const procedencia = (examen['PROCEDENCIA-1'] || examen['PROCEDENCIA'] || '').toUpperCase().trim()
    const instruccionEspecifica = procedencia
      ? await db.instruccionProcedencia.findFirst({ where: { procedencia: { equals: procedencia } } })
      : null

    const catalogoTexto = codigosFonasa.map(c => c.codigo + ': ' + c.descripcion).join('\n')
    const reglasEspecificas = instruccionEspecifica
      ? '\nREGLA ESPECIAL PARA PROCEDENCIA ' + procedencia + ': ' + instruccionEspecifica.instruccion
      : ''

    const reglas = [
      'REGLA 1: SIEMPRE usar 0801005 para biopsias, sin importar el tamano de la pieza. El tamano NO determina el codigo.',
      'REGLA 2: NUNCA usar 0801006 ni 0801007 a menos que haya una instruccion especial para la procedencia.',
      'REGLA 3: Codigo 0801008: 1 unidad por cada tecnica histoquimica especial REALIZADA.',
      'REGLA 4: Codigo 0801004: 1 unidad por cada anticuerpo de inmunohistoquimica REALIZADO.',
      'REGLA 5: NUNCA codificar procedimientos sugeridos o pendientes. Solo lo REALIZADO.',
      'REGLA 6: Codigo 0801005: 1 unidad por hasta 8 fragmentos.',
      'REGLA 7: Para vesiculas biliares (cuando la muestra menciona "vesicula" o "vesicula biliar"): cobrar SIEMPRE 0801005 x 2 + 0801008 x 2.',
    ].join('\n')

    const promptBase = 'Eres un experto en codificacion de examenes anatomopatologicos en Chile usando codigos FONASA. Propone los codigos correctos siguiendo estas reglas:\n\n' + reglas + reglasEspecificas + '\n\nSOLO puedes usar estos codigos FONASA:\n\n' + catalogoTexto + '\n\nResponde SOLO con JSON: {"codigos": [{"codigo": "0801005", "concepto": "descripcion", "cantidad": 1}], "razonamiento": "explicacion"}'

    const subtipo = examen['SUBTIPO EXAMEN'] || ''
    const muestra = examen['MUESTRA DE'] || ''
    const antecedentes = examen['ANTECEDENTES'] || ''
    const macro = examen['MACRO PATOLOGO'] || ''
    const texto = examen['TEXTO BIOPSIAS::TEXTO'] || ''
    const diagnostico = examen['DIAGNOSTICO'] || ''
    const numero = examen['INFORME Nº'] || ''

    const textoParaIA = [
      'INFORME: ' + numero,
      'PROCEDENCIA: ' + procedencia,
      'SUBTIPO: ' + subtipo,
      'MUESTRA: ' + muestra,
      'ANTECEDENTES: ' + antecedentes,
      'MACROSCOPIA: ' + macro,
      'TEXTO: ' + texto,
      'DIAGNOSTICO: ' + diagnostico,
    ].join('\n')

    const respuestaIA = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      messages: [{ role: 'user', content: promptBase + '\n\n' + textoParaIA }],
    })

    const textoRespuesta = respuestaIA.content[0].type === 'text' ? respuestaIA.content[0].text : ''
    const jsonMatch = textoRespuesta.match(/\{[\s\S]*\}/)
    const propuesta = jsonMatch ? JSON.parse(jsonMatch[0]) : { codigos: [], razonamiento: textoRespuesta }

    const codigosReales = await obtenerCodigosHistoricos(examen['INFORME Nº'])

    let resultadoGuardado = null
    if (guardar) {
      const exp = await crearExperimento('Experimento con reglas', promptBase)
      resultadoGuardado = await guardarResultado({
        experimentoId: exp.id,
        informeNumero: examen['INFORME Nº'],
        textoEnviado: textoParaIA,
        codigosIA: propuesta.codigos,
        codigosHistoricos: codigosReales,
      })
    }

    return Response.json({
      ok: true,
      informe_numero: examen['INFORME Nº'],
      procedencia,
      subtipo,
      muestra,
      codigos_actuales: codigosReales,
      propuesta_ia: propuesta,
      guardado: resultadoGuardado ? { id: resultadoGuardado.id, coincidencia: resultadoGuardado.coincidencia } : null,
    })

  } catch (error) {
    return Response.json({ ok: false, mensaje: String(error) }, { status: 500 })
  }
}
