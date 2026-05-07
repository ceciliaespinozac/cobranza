import { db } from '@/lib/db'

function parsearCodigosHistoricos(codigosHistoricos: string): {codigo: string, cantidad: number}[] {
  if (!codigosHistoricos.trim()) return []

  const resultado: {codigo: string, cantidad: number}[] = []

  // Buscar patrones como "(0801005 + 0801008) x 3" o "0801005 x 2" o "(0801005 + 0801008)"
  const bloques = codigosHistoricos.split(/(?<=\))\s*(?=\()|(?<!\))\s*\+\s*(?!\s*\d{7}\s*\))/g)

  for (const bloque of bloques) {
    // Extraer multiplicador global del bloque (ej: "x 3" al final)
    const multiplicadorMatch = bloque.match(/[xX]\s*(\d+)\s*$/)
    const multiplicador = multiplicadorMatch ? parseInt(multiplicadorMatch[1]) : 1

    // Extraer todos los códigos de 7 dígitos del bloque
    const codigos = bloque.match(/\d{7}/g) ?? []

    for (const codigo of codigos) {
      resultado.push({ codigo, cantidad: multiplicador })
    }
  }

  return resultado
}

export async function guardarResultado({
  experimentoId,
  informeNumero,
  textoEnviado,
  codigosIA,
  codigosHistoricos,
}: {
  experimentoId: number
  informeNumero: number
  textoEnviado: string
  codigosIA: any[]
  codigosHistoricos: string
}) {
  const historicos = parsearCodigosHistoricos(codigosHistoricos)

  // Comparar código Y cantidad
  let coincidencia = 0
  if (historicos.length > 0) {
    const aciertos = historicos.filter(h => {
      const propuesto = codigosIA.find((c: any) => c.codigo === h.codigo)
      return propuesto && Number(propuesto.cantidad) === h.cantidad
    }).length
    coincidencia = Math.round((aciertos / historicos.length) * 100)
  }

  return db.resultado.create({
    data: {
      experimento_id: experimentoId,
      informe_numero: informeNumero,
      texto_enviado: textoEnviado,
      codigos_ia: JSON.stringify(codigosIA),
      codigos_historicos: codigosHistoricos,
      coincidencia,
    },
  })
}

export async function crearExperimento(nombre: string, promptBase: string) {
  return db.experimento.create({
    data: {
      nombre,
      modelo_ia: 'claude-sonnet-4-6',
      prompt_base: promptBase,
    },
  })
}