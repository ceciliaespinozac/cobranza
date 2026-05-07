import Anthropic from '@anthropic-ai/sdk'

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
})

export async function GET() {
  try {
    const mensaje = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 200,
      messages: [
        {
          role: 'user',
          content: 'Responde solo esto: "Conexión con Claude exitosa. Listo para codificar exámenes."',
        },
      ],
    })

    const respuesta = mensaje.content[0].type === 'text' 
      ? mensaje.content[0].text 
      : ''

    return Response.json({ ok: true, respuesta })

  } catch (error) {
    return Response.json({ ok: false, mensaje: String(error) }, { status: 500 })
  }
}