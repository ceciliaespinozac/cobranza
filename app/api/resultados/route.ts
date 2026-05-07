import { db } from '@/lib/db'

export async function GET() {
  const resultados = await db.resultado.findMany({
    orderBy: { fecha: 'desc' },
    take: 50,
  })
  return Response.json({ resultados })
}