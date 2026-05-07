import { getToken, deleteToken } from '@/lib/filemaker'
import { Agent, fetch as undiciFetch } from 'undici'

const agent = new Agent({ connect: { rejectUnauthorized: false } })
const HOST = process.env.FILEMAKER_HOST
const DATABASE = process.env.FILEMAKER_DATABASE

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const layout = searchParams.get('layout') || 'TEXTO*'
  const limit = searchParams.get('limit') || '3'

  let token = ''
  try {
    token = await getToken()

    const response = await undiciFetch(
      `${HOST}/fmi/data/v1/databases/${DATABASE}/layouts/${encodeURIComponent(layout)}/records?_limit=${limit}`,
      {
        headers: { 'Authorization': `Bearer ${token}` },
        dispatcher: agent,
      }
    )

    const data = await response.json() as any
    await deleteToken(token)

    const records = data.response?.data?.map((r: any) => r.fieldData) ?? []
    return Response.json({ total: records.length, records })

  } catch (error) {
    if (token) await deleteToken(token)
    return Response.json({ ok: false, mensaje: String(error) }, { status: 500 })
  }
}
