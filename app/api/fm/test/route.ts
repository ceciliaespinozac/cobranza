import { getToken, deleteToken } from '@/lib/filemaker'

export async function GET() {
  try {
    const token = await getToken()
    await deleteToken(token)
    
    return Response.json({ 
      ok: true, 
      mensaje: 'Conexión exitosa con FileMaker' 
    })
  } catch (error) {
    return Response.json({ 
      ok: false, 
      mensaje: String(error) 
    }, { status: 500 })
  }
}