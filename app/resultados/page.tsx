'use client'

import { useState, useEffect } from 'react'

export default function ResultadosPage() {
  const [resultados, setResultados] = useState<any[]>([])
  const [cargando, setCargando] = useState(true)

  useEffect(() => {
    fetch('/api/resultados')
      .then(r => r.json())
      .then(data => {
        setResultados(data.resultados || [])
        setCargando(false)
      })
  }, [])

  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-4xl mx-auto">

        <div className="flex items-center gap-4 mb-6">
          <a href="/" className="text-gray-400 hover:text-gray-600">← Volver</a>
          <h1 className="text-2xl font-bold text-gray-800">Resultados</h1>
        </div>

        {cargando && (
          <div className="text-center text-gray-400 py-12">Cargando...</div>
        )}

        {!cargando && resultados.length === 0 && (
          <div className="bg-white rounded-xl shadow-sm p-12 text-center">
            <p className="text-gray-400 text-lg">No hay resultados aún.</p>
            <a href="/experimento" className="text-blue-600 hover:underline mt-2 block">
              Crear el primer experimento →
            </a>
          </div>
        )}

        {!cargando && resultados.length > 0 && (
          <div className="space-y-4">
            {resultados.map((r: any) => {
              const codigosIA = JSON.parse(r.codigos_ia || '[]')
              return (
                <div key={r.id} className="bg-white rounded-xl shadow-sm p-6">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <span className="text-gray-400 text-sm">#{r.id}</span>
                      <h3 className="font-semibold text-gray-800">
                        Informe {r.informe_numero}
                      </h3>
                      <p className="text-gray-400 text-sm">
                        {new Date(r.fecha).toLocaleString('es-CL')}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-bold text-blue-600">
                        {r.coincidencia ?? '—'}%
                      </div>
                      <div className="text-gray-400 text-xs">coincidencia</div>
                    </div>
                  </div>

                  <div className="flex gap-2 flex-wrap mb-3">
                    {codigosIA.map((c: any, i: number) => (
                      <span key={i} className="bg-blue-50 text-blue-700 font-mono text-sm px-3 py-1 rounded-full">
                        {c.codigo}
                      </span>
                    ))}
                  </div>

                  {r.codigos_historicos && (
                    <p className="text-gray-500 text-sm">
                      <span className="font-medium">Histórico:</span> {r.codigos_historicos}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        )}

      </div>
    </main>
  )
}