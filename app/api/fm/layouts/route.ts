import { getToken, deleteToken } from '@/lib/filemaker'

const HOST = process.env.FILEMAKER_HOST
const DATABASE = process.env.FILEMAKER_DATABASE

export async function GET() {
  let token = ''
  try {
    token = await getToken()

    const response = await fetch(
      `${HOST}/fmi/data/v1/databases/${DATABASE}/layouts`,
      {
        headers: { 'Authorization': `Bearer ${token}` }
      }
    )

    const data = await response.json()
    await deleteToken(token)

    // Devolver la respuesta completa para diagnóstico
    return Response.json(data)

  } catch (error) {
    if (token) await deleteToken(token)
    return Response.json({ ok: false, mensaje: String(error) }, { status: 500 })
  }
}