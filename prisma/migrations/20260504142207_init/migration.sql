-- CreateTable
CREATE TABLE "MapeoCampo" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nombre" TEXT NOT NULL,
    "campo_fm" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "orden" INTEGER NOT NULL DEFAULT 0
);

-- CreateTable
CREATE TABLE "InstruccionProcedencia" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "procedencia" TEXT NOT NULL,
    "instruccion" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "Experimento" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "fecha" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modelo_ia" TEXT NOT NULL,
    "prompt_base" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "Resultado" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "experimento_id" INTEGER NOT NULL,
    "informe_numero" INTEGER NOT NULL,
    "texto_enviado" TEXT NOT NULL,
    "codigos_ia" TEXT NOT NULL,
    "codigos_historicos" TEXT NOT NULL,
    "coincidencia" REAL,
    "fecha" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Resultado_experimento_id_fkey" FOREIGN KEY ("experimento_id") REFERENCES "Experimento" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "InstruccionProcedencia_procedencia_key" ON "InstruccionProcedencia"("procedencia");
