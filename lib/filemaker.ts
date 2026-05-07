import { Agent, fetch as undiciFetch } from 'undici'

const agent = new Agent({ connect: { rejectUnauthorized: false } })

const HOST = process.env.FILEMAKER_HOST
const DATABASE = process.env.FILEMAKER_DATABASE
const USERNAME = process.env.FILEMAKER_USERNAME
const PASSWORD = process.env.FILEMAKER_PASSWORD

export async function getToken(): Promise<string> {
  const credentials = Buffer.from(`${USERNAME}:${PASSWORD}`).toString('base64')
  const response = await undiciFetch(
    `${HOST}/fmi/data/v1/databases/${DATABASE}/sessions`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${credentials}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
      dispatcher: agent,
    }
  )
  const data = await response.json() as any
  if (!response.ok) {
    throw new Error(`Error FileMaker: ${data.messages?.[0]?.message}`)
  }
  return data.response.token
}

export async function deleteToken(token: string): Promise<void> {
  await undiciFetch(
    `${HOST}/fmi/data/v1/databases/${DATABASE}/sessions/${token}`,
    {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      dispatcher: agent,
    }
  )
}

export async function getLayouts(): Promise<any> {
  const token = await getToken()
  const response = await undiciFetch(
    `${HOST}/fmi/data/v1/databases/${DATABASE}/layouts`,
    {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      dispatcher: agent,
    }
  )
  const data = await response.json()
  await deleteToken(token)
  return data
}

export async function obtenerCodigosHistoricos(informeNumero: number): Promise<string> {
  let token = ''
  try {
    token = await getToken()
    const response = await undiciFetch(
      `${HOST}/fmi/data/v1/databases/${DATABASE}/layouts/${encodeURIComponent('Biopsias Ingresos Camilo')}/_find`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: [{ '_fk_Informe_Número': String(informeNumero) }]
        }),
        dispatcher: agent,
      }
    )
    const data = await response.json() as any
    await deleteToken(token)
    const registros = data.response?.data ?? []
    const codigos = registros
      .map((r: any) => r.fieldData['Códigos Prestación'])
      .filter((c: string) => c && c.trim() !== '')
    return codigos.join(' + ')
  } catch (error) {
    if (token) await deleteToken(token)
    return ''
  }
}

export async function obtenerCodigosFonasa(): Promise<{codigo: string, descripcion: string}[]> {
  const descripcionesFonasa: Record<string, string> = {
    '0801001': 'Citodiagnóstico corriente, exfoliativa (Papanicolau) (por cada placa)',
    '0801002': 'Citología no ginecológica (por cada placa o frasco) (máximo 6)',
    '0801003': 'Estudio histopatológico con microscopía electrónica (por cada grilla)',
    '0801004': 'Estudio histopatológico con técnicas de inmunohistoquímica o inmunofluorescencia (por cada anticuerpo)',
    '0801005': 'Biopsia e informe anatomopatológico de piezas pequeñas (por unidad)',
    '0801006': 'Biopsia e informe anatomopatológico de piezas medianas (por unidad)',
    '0801007': 'Biopsia e informe anatomopatológico de piezas grandes (por unidad)',
    '0801008': 'Técnica histoquímica especial (por unidad)',
    '0801009': 'Biopsia e informe anatomopatológico de piezas muy grandes (por unidad)',
    '0801010': 'Autopsia completa con informe (adulto)',
    '0801011': 'Autopsia completa con informe (pediátrica)',
  }

  let token = ''
  try {
    token = await getToken()
    const response = await undiciFetch(
      `${HOST}/fmi/data/v1/databases/${DATABASE}/layouts/${encodeURIComponent('códigos fonasa')}/records?_limit=100`,
      {
        headers: { 'Authorization': `Bearer ${token}` },
        dispatcher: agent,
      }
    )
    const data = await response.json() as any
    await deleteToken(token)
    return data.response?.data?.map((r: any) => ({
      codigo: r.fieldData['Código'],
      descripcion: descripcionesFonasa[r.fieldData['Código']] || r.fieldData['Descripción'] || '',
    })) ?? []
  } catch (error) {
    if (token) await deleteToken(token)
    return []
  }
}