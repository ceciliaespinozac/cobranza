import { getToken, deleteToken } from '@/lib/filemaker'
import { Agent, fetch as undiciFetch } from 'undici'

const agent = new Agent({ connect: { rejectUnauthorized: false } })
const HOST = process.env.FILEMAKER_HOST
const DATABASE = process.env.FILEMAKER_DATABASE

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const layout = searchParams.get('layout') || 'api_Informes'
  
  let token = ''
  try {
    token = await getToken()

    const response = await undiciFetch(
      `${HOST}/fmi/data/v1/databases/${DATABASE}/layouts/${encodeURIComponent(layout)}`,
      {
        headers: { 'Authorization': `Bearer ${token}` },
        dispatcher: agent,
      }
    )

    const data = await response.json() as any
    await deleteToken(token)

    // Extraer solo los nombres de los campos
    const fields = data.response?.fieldMetaData?.map((f: any) => ({
      nombre: f.name,
      tipo: f.result,
    })) ?? []

    return Response.json({ layout, total_campos: fields.length, fields })

  } catch (error) {
    if (token) await deleteToken(token)
    return Response.json({ ok: false, mensaje: String(error) }, { status: 500 })
  }
}