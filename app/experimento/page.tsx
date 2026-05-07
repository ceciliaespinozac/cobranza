'use client'

import { useState } from 'react'

export default function ExperimentoPage() {
  const [informeNum, setInformeNum] = useState('1051000')
  const [cargando, setCargando] = useState(false)
  const [resultado, setResultado] = useState<any>(null)
  const [error, setError] = useState('')

  async function codificar() {
    setCargando(true)
    setError('')
    setResultado(null)

    try {
      const res = await fetch(`/api/ai/codificar?informe=${informeNum}&guardar=true`)
      const data = await res.json()
      if (!data.ok) throw new Error(data.mensaje)
      setResultado(data)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setCargando(false)
    }
  }

  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-4xl mx-auto">

        <div className="flex items-center gap-4 mb-6">
          <a href="/" className="text-gray-400 hover:text-gray-600">← Volver</a>
          <h1 className="text-2xl font-bold text-gray-800">Nuevo Experimento</h1>
        </div>

        {/* Formulario */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Número de informe
          </label>
          <div className="flex gap-3">
            <input
              type="number"
              value={informeNum}
              onChange={e => setInformeNum(e.target.value)}
              className="border border-gray-300 rounded-lg px-4 py-2 text-lg w-48 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              onClick={codificar}
              disabled={cargando}
              className="bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white px-6 py-2 rounded-lg font-medium"
            >
              {cargando ? 'Analizando...' : 'Codificar con IA'}
            </button>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6 text-red-700">
            {error}
          </div>
        )}

        {/* Resultado */}
        {resultado && (
          <div className="space-y-4">

            {/* Datos del examen */}
            <div className="bg-white rounded-xl shadow-sm p-6">
              <h2 className="font-semibold text-gray-700 mb-3">Examen #{resultado.informe_numero}</h2>
              <p className="text-gray-600"><span className="font-medium">Muestra:</span> {resultado.muestra}</p>
              <p className="text-gray-600 mt-1">
                <span className="font-medium">Códigos históricos:</span>{' '}
                {resultado.codigos_actuales || <span className="text-gray-400 italic">sin datos</span>}
              </p>
            </div>

            {/* Propuesta IA */}
            <div className="bg-white rounded-xl shadow-sm p-6">
              <h2 className="font-semibold text-gray-700 mb-4">Propuesta de la IA</h2>
              <div className="space-y-2 mb-4">
                {resultado.propuesta_ia?.codigos?.map((c: any, i: number) => (
                  <div key={i} className="flex items-center gap-3 bg-blue-50 rounded-lg p-3">
                    <span className="font-mono font-bold text-blue-700">{c.codigo}</span>
                    <span className="text-gray-700">{c.concepto}</span>
                    <span className="text-gray-400 text-sm ml-auto">x{c.cantidad}</span>
                  </div>
                ))}
              </div>
              <div className="bg-gray-50 rounded-lg p-4">
                <p className="text-sm text-gray-500 font-medium mb-1">Razonamiento:</p>
                <p className="text-gray-700 text-sm">{resultado.propuesta_ia?.razonamiento}</p>
              </div>
            </div>

            {/* Coincidencia */}
            {resultado.guardado && (
              <div className="bg-white rounded-xl shadow-sm p-6">
                <h2 className="font-semibold text-gray-700 mb-2">Resultado guardado</h2>
                <p className="text-gray-600">
                  ID: #{resultado.guardado.id} —{' '}
                  <span className="font-bold text-blue-600">
                    {resultado.guardado.coincidencia}% de coincidencia
                  </span>
                </p>
              </div>
            )}

          </div>
        )}
      </div>
    </main>
  )
}