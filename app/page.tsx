export default function Home() {
  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-4xl mx-auto">

        <div className="bg-white rounded-xl shadow-sm p-8 mb-6">
          <h1 className="text-3xl font-bold text-gray-800 mb-2">
            Citolab — Experimento de Codificación IA
          </h1>
          <p className="text-gray-500 text-lg">
            Exploración de codificación automática de exámenes anatomopatológicos
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-6">
          <a href="/experimento" className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl p-6 block">
            <div className="text-2xl mb-2">🧪</div>
            <div className="font-semibold text-lg">Nuevo Experimento</div>
            <div className="text-blue-100 text-sm mt-1">Codificar exámenes con IA</div>
          </a>
          <a href="/resultados" className="bg-white hover:bg-gray-50 border border-gray-200 rounded-xl p-6 block">
            <div className="text-2xl mb-2">📊</div>
            <div className="font-semibold text-lg text-gray-800">Ver Resultados</div>
            <div className="text-gray-400 text-sm mt-1">Comparar IA vs histórico</div>
          </a>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-8">
          <h2 className="text-xl font-semibold text-gray-700 mb-4">Estado del sistema</h2>
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <span className="text-green-500 font-bold">✓</span>
              <span className="text-gray-600">Conexión a FileMaker activa</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-green-500 font-bold">✓</span>
              <span className="text-gray-600">Claude (IA) conectado</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-green-500 font-bold">✓</span>
              <span className="text-gray-600">Base de datos local lista</span>
            </div>
          </div>
        </div>

      </div>
    </main>
  )
}