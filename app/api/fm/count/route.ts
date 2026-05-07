import { getToken, deleteToken } from '@/lib/filemaker'
import { Agent, fetch as undiciFetch } from 'undici'

const agent = new Agent({ connect: { rejectUnauthorized: false } })
const HOST = process.env.FILEMAKER_HOST
const DATABASE = process.env.FILEMAKER_DATABASE

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const desde = searchParams.get('desde') || '04/02/2020'
  const hasta = searchParams.get('hasta') || '04/02/2020'
  const modo = searchParams.get('modo') || 'exacto'

  let token = ''
  try {
    token = await getToken()

    const query = modo === 'rango'
      ? [{ 'FECHA': `${desde}...${hasta}` }]
      : [{ 'FECHA': desde }]

    const response = await undiciFetch(
      `${HOST}/fmi/data/v1/databases/${DATABASE}/layouts/${encodeURIComponent('TEXTO*')}/_find`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query,
          limit: 5,
        }),
        dispatcher: agent,
      }
    )
    const data = await response.json() as any
    await deleteToken(token)

    const total = data.response?.dataInfo?.foundCount ?? 0
    const registros = data.response?.data?.map((r: any) => ({
      informe: r.fieldData['INFORME Nº'],
      fecha: r.fieldData['FECHA'],
    })) ?? []

    return Response.json({ ok: true, total, query, registros, messages: data.messages })

  } catch (error) {
    if (token) await deleteToken(token)
    return Response.json({ ok: false, mensaje: String(error) }, { status: 500 })
  }
}