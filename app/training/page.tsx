'use client'
// app/training/page.tsx
// Interfaz para el flujo completo de entrenamiento:
// 1. Extraer datos Feb + Mar (entrenamiento) y Abr (control)
// 2. Generar reglas por procedencia con Claude
// 3. Probar reglas con datos de Abril
// 4. Ver resultados y casos para revisión

import { useState, useEffect, useCallback } from 'react'

type EstadoMes = {
  mes: string
  label: string
  periodo: string
  estado?: {
    totalRegistros: number
    registrosExtraidos: number
    codigosFetched: number
    completado: boolean
  }
  registrosEnDB: number
  conCodigos: number
  sinCodigos: number
}

type EstadoReglas = {
  totalReglas: number
  reglas: Array<{
    id: number
    procedencia: string
    resumen: string
    muestrasAnalizadas: number
    version: number
    createdAt: string
  }>
}

type EstadoPrueba = {
  resumen: {
    totalEvaluados: number
    totalControl: number
    pendientes: number
    progresoGlobal: number
    promedioCoincidencia: number
    promedioConfianza: number
    paraRevision: number
    porcentajeRevision: number
  }
  histograma: Array<{ rango: string, cantidad: number }>
  porProcedencia: Array<{
    procedencia: string
    evaluados: number
    coincidenciaPromedio: number
    confianzaPromedio: number
  }>
}

const MESES: EstadoMes[] = [
  { mes: '2026-02', label: 'Febrero 2026', periodo: 'Entrenamiento', registrosEnDB: 0, conCodigos: 0, sinCodigos: 0 },
  { mes: '2026-03', label: 'Marzo 2026', periodo: 'Entrenamiento', registrosEnDB: 0, conCodigos: 0, sinCodigos: 0 },
  { mes: '2026-04', label: 'Abril 2026', periodo: 'Control', registrosEnDB: 0, conCodigos: 0, sinCodigos: 0 }
]

export default function TrainingPage() {
  const [paso, setPaso] = useState(1)
  const [meses, setMeses] = useState<EstadoMes[]>(MESES)
  const [extrayendo, setExtrayendo] = useState<string | null>(null)
  const [mensajeExtraccion, setMensajeExtraccion] = useState<string>('')
  const [reglas, setReglas] = useState<EstadoReglas | null>(null)
  const [analizando, setAnalizando] = useState(false)
  const [mensajeAnalisis, setMensajeAnalisis] = useState('')
  const [prueba, setPrueba] = useState<EstadoPrueba | null>(null)
  const [probando, setProbando] = useState(false)
  const [mensajePrueba, setMensajePrueba] = useState('')
  const [resultadosPrueba, setResultadosPrueba] = useState<any[]>([])
  const [soloRevision, setSoloRevision] = useState(false)
  const [log, setLog] = useState<string[]>([])

  const agregarLog = (msg: string) => {
    setLog(prev => [...prev.slice(-50), new Date().toLocaleTimeString() + ' — ' + msg])
  }

  // Carga estado inicial
  const cargarEstados = useCallback(async () => {
    const res = await fetch('/api/training/extraer')
    const data = await res.json()
    const mesesActualizados = MESES.map(m => {
      const est = data.estados?.find((e: any) => e.mes === m.mes)
      const cnt = data.conteos?.find((c: any) => c.mes === m.mes)
      return { ...m, estado: est, registrosEnDB: cnt?._count?.id || 0 }
    })
    setMeses(mesesActualizados)
  }, [])

  const cargarEstadoMes = async (mes: string) => {
    const res = await fetch('/api/training/extraer?mes=' + mes)
    const data = await res.json()
    setMeses(prev => prev.map(m => m.mes === mes
      ? { ...m, estado: data.estado, registrosEnDB: data.registrosEnDB, conCodigos: data.conCodigos, sinCodigos: data.sinCodigos }
      : m
    ))
  }

  const cargarReglas = async () => {
    const res = await fetch('/api/training/analizar')
    const data = await res.json()
    setReglas(data)
  }

  const cargarPrueba = async () => {
    const res = await fetch('/api/training/probar')
    const data = await res.json()
    setPrueba(data)
  }

  useEffect(() => {
    cargarEstados()
    cargarReglas()
    cargarPrueba()
  }, [cargarEstados])

  // Extrae exámenes de un mes (todos los lotes automáticamente)
  const extraerExamenes = async (mes: string) => {
    setExtrayendo(mes + '_examenes')
    setMensajeExtraccion('')
    agregarLog('Iniciando extracción de exámenes: ' + mes)
    let continuar = true
    let lotes = 0

    while (continuar) {
      const res = await fetch('/api/training/extraer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mes, accion: 'examenes', loteSize: 100 })
      })
      const data = await res.json()

      if (data.error) {
        agregarLog('ERROR: ' + data.error)
        break
      }

      lotes++
      const msg = 'Exámenes ' + mes + ': ' + (data.totalExtraidos || 0) + '/' + (data.totalFileMaker || '?') + ' (' + (data.progreso || 0) + '%)'
      setMensajeExtraccion(msg)
      agregarLog(msg)
      await cargarEstadoMes(mes)

      if (data.completado || data.mensaje?.includes('completada')) {
        agregarLog('Extracción de exámenes completada: ' + mes)
        continuar = false
      }

      // Pequeña pausa entre lotes
      await new Promise(r => setTimeout(r, 200))
    }

    setExtrayendo(null)
  }

  // Obtiene códigos para un mes
  const obtenerCodigos = async (mes: string) => {
    setExtrayendo(mes + '_codigos')
    agregarLog('Obteniendo códigos históricos: ' + mes)
    let continuar = true

    while (continuar) {
      const res = await fetch('/api/training/extraer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mes, accion: 'codigos', loteSize: 50 })
      })
      const data = await res.json()

      if (data.error) {
        agregarLog('ERROR códigos: ' + data.error)
        break
      }

      const msg = 'Códigos ' + mes + ': ' + (data.totalConCodigos || 0) + '/' + (data.totalRegistros || '?') + ' (' + (data.progreso || 0) + '%)'
      setMensajeExtraccion(msg)
      agregarLog(msg)
      await cargarEstadoMes(mes)

      if (data.completado || data.mensaje?.includes('obtenidos')) {
        agregarLog('Códigos completados: ' + mes)
        continuar = false
      }

      await new Promise(r => setTimeout(r, 300))
    }

    setExtrayendo(null)
  }

  // Genera reglas con Claude
  const generarReglas = async (regenerar = false) => {
    setAnalizando(true)
    setMensajeAnalisis('Analizando patrones con Claude...')
    agregarLog('Iniciando análisis de patrones')

    const res = await fetch('/api/training/analizar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ regenerar })
    })
    const data = await res.json()

    if (data.error) {
      setMensajeAnalisis('Error: ' + data.error)
      agregarLog('Error análisis: ' + data.error)
    } else {
      const msg = 'Generadas: ' + data.generadas + ' | Omitidas: ' + data.omitidas + ' | Errores: ' + data.errores
      setMensajeAnalisis(msg)
      agregarLog('Análisis completado. ' + msg)
      await cargarReglas()
    }

    setAnalizando(false)
  }

  // Prueba un lote de exámenes de Abril
  const probarLote = async () => {
    setProbando(true)

    const res = await fetch('/api/training/probar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ loteSize: 20, soloNuevos: true })
    })
    const data = await res.json()

    if (data.error) {
      setMensajePrueba('Error: ' + data.error)
      agregarLog('Error prueba: ' + data.error)
    } else {
      const msg = 'Procesados: ' + data.procesadosEnLote + ' | Coincidencia prom: ' + (data.estadisticasLote?.promedioCoincidencia || 0) + '%'
      setMensajePrueba(msg)
      agregarLog(msg)
      if (data.resultados) setResultadosPrueba(prev => [...prev, ...data.resultados])
      await cargarPrueba()
    }

    setProbando(false)
  }

  // Prueba todos los exámenes de Abril automáticamente
  const probarTodo = async () => {
    setProbando(true)
    agregarLog('Iniciando prueba masiva de Abril 2026')
    let continuar = true
    let totalProcesados = 0

    while (continuar) {
      const res = await fetch('/api/training/probar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ loteSize: 20, soloNuevos: true })
      })
      const data = await res.json()

      if (data.error || data.completado) {
        if (data.completado) agregarLog('Prueba completada: ' + totalProcesados + ' exámenes evaluados')
        else agregarLog('Error: ' + (data.error || 'desconocido'))
        continuar = false
        break
      }

      totalProcesados += data.procesadosEnLote || 0
      const msg = 'Evaluados: ' + data.totalEvaluados + '/' + data.totalControl + ' (' + data.progresoGlobal + '%)'
      setMensajePrueba(msg)
      agregarLog(msg)
      await cargarPrueba()

      if (data.procesadosEnLote === 0 || (data.totalEvaluados >= data.totalControl)) {
        continuar = false
      }

      await new Promise(r => setTimeout(r, 300))
    }

    setProbando(false)
  }

  const entrenCount = meses.filter(m => m.periodo === 'Entrenamiento').reduce((s, m) => s + m.registrosEnDB, 0)
  const controlCount = meses.find(m => m.mes === '2026-04')?.registrosEnDB || 0

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Sistema de Entrenamiento — Codificación FONASA</h1>
          <p className="text-gray-600 mt-1">
            Extrae datos históricos, genera reglas con IA y valida la precisión con datos de control
          </p>
        </div>

        {/* Pasos */}
        <div className="flex gap-2 mb-6">
          {[1, 2, 3, 4].map(p => (
            <button
              key={p}
              onClick={() => setPaso(p)}
              className={'px-4 py-2 rounded-lg font-medium text-sm ' +
                (paso === p ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 border border-gray-300 hover:bg-gray-50')}
            >
              {p === 1 ? '1. Extraer datos' : p === 2 ? '2. Generar reglas' : p === 3 ? '3. Probar en Abril' : '4. Resultados'}
            </button>
          ))}
        </div>

        {/* PASO 1: Extracción */}
        {paso === 1 && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <h2 className="font-semibold text-gray-800 mb-4">Extracción de datos desde FileMaker</h2>
              <p className="text-sm text-gray-600 mb-4">
                Extrae los exámenes de cada mes en dos pasos: primero los datos del examen, luego los códigos históricos.
              </p>
              <div className="space-y-4">
                {meses.map(m => (
                  <div key={m.mes} className="border border-gray-100 rounded-lg p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <span className="font-medium text-gray-800">{m.label}</span>
                        <span className={'ml-2 text-xs px-2 py-0.5 rounded-full ' +
                          (m.periodo === 'Entrenamiento' ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700')}>
                          {m.periodo}
                        </span>
                      </div>
                      <div className="text-sm text-gray-500">
                        {m.registrosEnDB > 0 ? (
                          <span>{m.registrosEnDB.toLocaleString()} exámenes · {m.conCodigos.toLocaleString()} con códigos</span>
                        ) : (
                          <span className="text-gray-400">Sin datos</span>
                        )}
                      </div>
                    </div>

                    {/* Barra de progreso */}
                    {m.estado && m.estado.totalRegistros > 0 && (
                      <div className="mb-3">
                        <div className="flex justify-between text-xs text-gray-500 mb-1">
                          <span>Exámenes: {m.estado.registrosExtraidos.toLocaleString()}/{m.estado.totalRegistros.toLocaleString()}</span>
                          <span>{Math.round((m.estado.registrosExtraidos / m.estado.totalRegistros) * 100)}%</span>
                        </div>
                        <div className="w-full bg-gray-100 rounded-full h-1.5">
                          <div
                            className="bg-blue-500 h-1.5 rounded-full"
                            style={{ width: Math.round((m.estado.registrosExtraidos / m.estado.totalRegistros) * 100) + '%' }}
                          />
                        </div>
                        {m.conCodigos > 0 && m.registrosEnDB > 0 && (
                          <div className="mt-1">
                            <div className="flex justify-between text-xs text-gray-500 mb-1">
                              <span>Códigos: {m.conCodigos.toLocaleString()}/{m.registrosEnDB.toLocaleString()}</span>
                              <span>{Math.round((m.conCodigos / m.registrosEnDB) * 100)}%</span>
                            </div>
                            <div className="w-full bg-gray-100 rounded-full h-1.5">
                              <div
                                className="bg-green-500 h-1.5 rounded-full"
                                style={{ width: Math.round((m.conCodigos / m.registrosEnDB) * 100) + '%' }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex gap-2">
                      <button
                        onClick={() => extraerExamenes(m.mes)}
                        disabled={!!extrayendo || m.estado?.completado}
                        className={'px-3 py-1.5 text-sm rounded-lg ' +
                          (m.estado?.completado
                            ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                            : 'bg-blue-50 text-blue-700 hover:bg-blue-100 disabled:opacity-50')}
                      >
                        {extrayendo === m.mes + '_examenes' ? '⏳ Extrayendo...' :
                          m.estado?.completado ? '✓ Exámenes OK' :
                          m.registrosEnDB > 0 ? '↻ Continuar' : '⬇ Extraer exámenes'}
                      </button>
                      <button
                        onClick={() => obtenerCodigos(m.mes)}
                        disabled={!!extrayendo || m.registrosEnDB === 0 || m.sinCodigos === 0}
                        className={'px-3 py-1.5 text-sm rounded-lg ' +
                          (m.sinCodigos === 0 && m.registrosEnDB > 0
                            ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                            : 'bg-green-50 text-green-700 hover:bg-green-100 disabled:opacity-50')}
                      >
                        {extrayendo === m.mes + '_codigos' ? '⏳ Obteniendo códigos...' :
                          m.sinCodigos === 0 && m.registrosEnDB > 0 ? '✓ Códigos OK' : '⬇ Obtener códigos'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              {mensajeExtraccion && (
                <div className="mt-3 text-sm text-blue-700 bg-blue-50 px-3 py-2 rounded-lg">{mensajeExtraccion}</div>
              )}
            </div>

            {/* Resumen */}
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-white rounded-xl border border-gray-200 p-4 text-center">
                <div className="text-2xl font-bold text-blue-600">{entrenCount.toLocaleString()}</div>
                <div className="text-sm text-gray-600">Exámenes de entrenamiento</div>
                <div className="text-xs text-gray-400">(Feb + Mar)</div>
              </div>
              <div className="bg-white rounded-xl border border-gray-200 p-4 text-center">
                <div className="text-2xl font-bold text-amber-600">{controlCount.toLocaleString()}</div>
                <div className="text-sm text-gray-600">Exámenes de control</div>
                <div className="text-xs text-gray-400">(Abril)</div>
              </div>
              <div className="bg-white rounded-xl border border-gray-200 p-4 text-center">
                <div className="text-2xl font-bold text-green-600">{reglas?.totalReglas || 0}</div>
                <div className="text-sm text-gray-600">Reglas generadas</div>
                <div className="text-xs text-gray-400">(por procedencia)</div>
              </div>
            </div>
          </div>
        )}

        {/* PASO 2: Generar reglas */}
        {paso === 2 && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <h2 className="font-semibold text-gray-800 mb-2">Generación de reglas por procedencia</h2>
              <p className="text-sm text-gray-600 mb-4">
                Claude analiza los {entrenCount.toLocaleString()} exámenes de entrenamiento y genera reglas explícitas
                de codificación para cada institución/procedencia.
              </p>
              <div className="flex gap-3 mb-4">
                <button
                  onClick={() => generarReglas(false)}
                  disabled={analizando || entrenCount === 0}
                  className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 text-sm font-medium"
                >
                  {analizando ? '⏳ Analizando...' : '✨ Generar reglas nuevas'}
                </button>
                <button
                  onClick={() => generarReglas(true)}
                  disabled={analizando || entrenCount === 0}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 disabled:opacity-50 text-sm"
                >
                  ↻ Regenerar todas
                </button>
              </div>
              {mensajeAnalisis && (
                <div className="text-sm text-purple-700 bg-purple-50 px-3 py-2 rounded-lg mb-4">{mensajeAnalisis}</div>
              )}
              {entrenCount === 0 && (
                <div className="text-sm text-amber-700 bg-amber-50 px-3 py-2 rounded-lg mb-4">
                  ⚠ Primero extrae los datos de Febrero y Marzo 2026 (Paso 1)
                </div>
              )}
            </div>

            {/* Lista de reglas generadas */}
            {reglas && reglas.reglas.length > 0 && (
              <div className="bg-white rounded-xl border border-gray-200 p-5">
                <h3 className="font-medium text-gray-800 mb-3">{reglas.totalReglas} reglas generadas</h3>
                <div className="space-y-3 max-h-96 overflow-y-auto">
                  {reglas.reglas.map(r => (
                    <div key={r.id} className="border border-gray-100 rounded-lg p-3">
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="font-medium text-sm text-gray-800">{r.procedencia}</div>
                          <div className="text-xs text-gray-500 mt-0.5">
                            {r.muestrasAnalizadas} ejemplos · v{r.version} · {new Date(r.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                      {r.resumen && (
                        <p className="text-xs text-gray-600 mt-2 leading-relaxed">{r.resumen}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* PASO 3: Probar */}
        {paso === 3 && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <h2 className="font-semibold text-gray-800 mb-2">Prueba con datos de Abril 2026</h2>
              <p className="text-sm text-gray-600 mb-4">
                Aplica las reglas generadas a los {controlCount.toLocaleString()} exámenes de Abril y compara
                con los códigos reales de FileMaker.
              </p>
              <div className="flex gap-3 mb-4">
                <button
                  onClick={probarLote}
                  disabled={probando || controlCount === 0 || !reglas?.totalReglas}
                  className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50 text-sm font-medium"
                >
                  {probando ? '⏳ Probando...' : '▶ Probar lote (20)'}
                </button>
                <button
                  onClick={probarTodo}
                  disabled={probando || controlCount === 0 || !reglas?.totalReglas}
                  className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50 text-sm font-medium"
                >
                  {probando ? '⏳ Procesando...' : '⚡ Probar TODO (automático)'}
                </button>
              </div>
              {mensajePrueba && (
                <div className="text-sm text-amber-700 bg-amber-50 px-3 py-2 rounded-lg">{mensajePrueba}</div>
              )}
              {(!reglas?.totalReglas) && (
                <div className="text-sm text-amber-700 bg-amber-50 px-3 py-2 rounded-lg mt-2">
                  ⚠ Primero genera las reglas (Paso 2)
                </div>
              )}

              {/* Progreso de prueba */}
              {prueba && prueba.resumen.totalControl > 0 && (
                <div className="mt-4 p-3 bg-gray-50 rounded-lg">
                  <div className="flex justify-between text-sm text-gray-600 mb-1">
                    <span>Progreso: {prueba.resumen.totalEvaluados.toLocaleString()} / {prueba.resumen.totalControl.toLocaleString()}</span>
                    <span>{prueba.resumen.progresoGlobal}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-amber-500 h-2 rounded-full"
                      style={{ width: prueba.resumen.progresoGlobal + '%' }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Resultados del lote actual */}
            {resultadosPrueba.length > 0 && (
              <div className="bg-white rounded-xl border border-gray-200 p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-medium text-gray-800">Últimos resultados ({resultadosPrueba.length})</h3>
                  <label className="flex items-center gap-2 text-sm text-gray-600">
                    <input type="checkbox" checked={soloRevision} onChange={e => setSoloRevision(e.target.checked)} />
                    Solo para revisión
                  </label>
                </div>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {resultadosPrueba
                    .filter(r => !soloRevision || r.requiereRevision)
                    .slice(-30)
                    .reverse()
                    .map((r, i) => (
                    <div key={i} className={'border rounded-lg p-3 ' + (r.requiereRevision ? 'border-red-200 bg-red-50' : 'border-gray-100')}>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-gray-700">#{r.informeNumero} — {r.procedencia}</span>
                        <div className="flex gap-2 text-xs">
                          <span className={'px-1.5 py-0.5 rounded ' +
                            (r.coincidencia >= 80 ? 'bg-green-100 text-green-700' :
                             r.coincidencia >= 50 ? 'bg-yellow-100 text-yellow-700' :
                             'bg-red-100 text-red-700')}>
                            {r.coincidencia}% coincidencia
                          </span>
                          {r.requiereRevision && <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700">⚠ Revisar</span>}
                        </div>
                      </div>
                      <div className="mt-1 text-xs text-gray-500">
                        <span className="text-gray-700">Sugerido:</span> {r.codigosSugeridos || '—'} &nbsp;|&nbsp;
                        <span className="text-gray-700">FileMaker:</span> {r.codigosHistoricos || '—'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* PASO 4: Resultados */}
        {paso === 4 && (
          <div className="space-y-4">
            {prueba ? (
              <>
                {/* KPIs */}
                <div className="grid grid-cols-4 gap-4">
                  <div className="bg-white rounded-xl border border-gray-200 p-4 text-center">
                    <div className="text-2xl font-bold text-gray-800">{prueba.resumen.totalEvaluados.toLocaleString()}</div>
                    <div className="text-sm text-gray-500">Exámenes evaluados</div>
                  </div>
                  <div className={'bg-white rounded-xl border p-4 text-center ' +
                    (prueba.resumen.promedioCoincidencia >= 80 ? 'border-green-200' : 'border-amber-200')}>
                    <div className={'text-2xl font-bold ' + (prueba.resumen.promedioCoincidencia >= 80 ? 'text-green-600' : 'text-amber-600')}>
                      {prueba.resumen.promedioCoincidencia}%
                    </div>
                    <div className="text-sm text-gray-500">Coincidencia promedio</div>
                  </div>
                  <div className="bg-white rounded-xl border border-gray-200 p-4 text-center">
                    <div className="text-2xl font-bold text-blue-600">{prueba.resumen.promedioConfianza}%</div>
                    <div className="text-sm text-gray-500">Confianza promedio</div>
                  </div>
                  <div className={'bg-white rounded-xl border p-4 text-center ' +
                    (prueba.resumen.porcentajeRevision > 30 ? 'border-red-200' : 'border-gray-200')}>
                    <div className={'text-2xl font-bold ' + (prueba.resumen.porcentajeRevision > 30 ? 'text-red-600' : 'text-gray-800')}>
                      {prueba.resumen.paraRevision.toLocaleString()}
                    </div>
                    <div className="text-sm text-gray-500">Para revisión ({prueba.resumen.porcentajeRevision}%)</div>
                  </div>
                </div>

                {/* Histograma */}
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <h3 className="font-medium text-gray-800 mb-4">Distribución de coincidencia</h3>
                  <div className="flex items-end gap-3 h-32">
                    {prueba.histograma.map(h => {
                      const maxVal = Math.max(...prueba.histograma.map(x => x.cantidad))
                      const height = maxVal > 0 ? (h.cantidad / maxVal) * 100 : 0
                      return (
                        <div key={h.rango} className="flex-1 flex flex-col items-center gap-1">
                          <div className="text-xs text-gray-500">{h.cantidad}</div>
                          <div
                            className={'w-full rounded-t ' +
                              (h.rango === '81-100%' ? 'bg-green-400' :
                               h.rango === '61-80%' ? 'bg-yellow-400' : 'bg-red-300')}
                            style={{ height: height + '%', minHeight: h.cantidad > 0 ? '4px' : '0' }}
                          />
                          <div className="text-xs text-gray-500">{h.rango}</div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Por procedencia */}
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <h3 className="font-medium text-gray-800 mb-3">Resultados por procedencia</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-100">
                          <th className="text-left py-2 px-3 text-gray-600 font-medium">Procedencia</th>
                          <th className="text-right py-2 px-3 text-gray-600 font-medium">Evaluados</th>
                          <th className="text-right py-2 px-3 text-gray-600 font-medium">Coincidencia</th>
                          <th className="text-right py-2 px-3 text-gray-600 font-medium">Confianza</th>
                        </tr>
                      </thead>
                      <tbody>
                        {prueba.porProcedencia.map(p => (
                          <tr key={p.procedencia} className="border-b border-gray-50 hover:bg-gray-50">
                            <td className="py-2 px-3 text-gray-800">{p.procedencia}</td>
                            <td className="py-2 px-3 text-right text-gray-600">{p.evaluados.toLocaleString()}</td>
                            <td className="py-2 px-3 text-right">
                              <span className={'font-medium ' +
                                (p.coincidenciaPromedio >= 80 ? 'text-green-600' :
                                 p.coincidenciaPromedio >= 60 ? 'text-yellow-600' : 'text-red-600')}>
                                {p.coincidenciaPromedio}%
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right text-gray-600">{p.confianzaPromedio}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            ) : (
              <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-500">
                No hay resultados de prueba aún. Completa los pasos 1-3 primero.
              </div>
            )}
          </div>
        )}

        {/* Log de actividad */}
        {log.length > 0 && (
          <div className="mt-6 bg-gray-900 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-gray-400 font-mono">Log de actividad</span>
              <button onClick={() => setLog([])} className="text-xs text-gray-500 hover:text-gray-300">Limpiar</button>
            </div>
            <div className="space-y-0.5 max-h-32 overflow-y-auto">
              {log.slice().reverse().map((l, i) => (
                <div key={i} className="text-xs text-green-400 font-mono">{l}</div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
