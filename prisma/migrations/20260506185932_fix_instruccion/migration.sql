/*
  Warnings:

  - You are about to drop the column `fecha` on the `Experimento` table. All the data in the column will be lost.
  - You are about to drop the column `modelo_ia` on the `Experimento` table. All the data in the column will be lost.
  - You are about to drop the column `prompt_base` on the `Experimento` table. All the data in the column will be lost.
  - You are about to drop the column `activo` on the `MapeoCampo` table. All the data in the column will be lost.
  - You are about to drop the column `campo_fm` on the `MapeoCampo` table. All the data in the column will be lost.
  - You are about to drop the column `nombre` on the `MapeoCampo` table. All the data in the column will be lost.
  - You are about to drop the column `orden` on the `MapeoCampo` table. All the data in the column will be lost.
  - You are about to drop the column `codigos_historicos` on the `Resultado` table. All the data in the column will be lost.
  - You are about to drop the column `codigos_ia` on the `Resultado` table. All the data in the column will be lost.
  - You are about to drop the column `experimento_id` on the `Resultado` table. All the data in the column will be lost.
  - You are about to drop the column `fecha` on the `Resultado` table. All the data in the column will be lost.
  - You are about to drop the column `informe_numero` on the `Resultado` table. All the data in the column will be lost.
  - You are about to drop the column `texto_enviado` on the `Resultado` table. All the data in the column will be lost.
  - Added the required column `campoFM` to the `MapeoCampo` table without a default value. This is not possible if the table is not empty.
  - Added the required column `campoInterno` to the `MapeoCampo` table without a default value. This is not possible if the table is not empty.
  - Added the required column `layoutNombre` to the `MapeoCampo` table without a default value. This is not possible if the table is not empty.
  - Added the required column `experimentoId` to the `Resultado` table without a default value. This is not possible if the table is not empty.
  - Added the required column `informeNumero` to the `Resultado` table without a default value. This is not possible if the table is not empty.

*/
-- CreateTable
CREATE TABLE "DatoEntrenamiento" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "informeNumero" TEXT NOT NULL,
    "procedencia" TEXT NOT NULL,
    "tipoMuestra" TEXT,
    "subtipo" TEXT,
    "numeroMuestras" INTEGER,
    "antecedentes" TEXT,
    "codigosHistoricos" TEXT,
    "periodo" TEXT NOT NULL,
    "mes" TEXT NOT NULL,
    "codigosFetched" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ReglaGenerada" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "procedencia" TEXT NOT NULL,
    "reglas" TEXT NOT NULL,
    "resumen" TEXT,
    "muestrasAnalizadas" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ResultadoPrueba" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "informeNumero" TEXT NOT NULL,
    "procedencia" TEXT NOT NULL,
    "tipoMuestra" TEXT,
    "numeroMuestras" INTEGER,
    "antecedentes" TEXT,
    "codigosSugeridos" TEXT,
    "codigosHistoricos" TEXT,
    "coincidencia" REAL,
    "confianza" REAL,
    "requiereRevision" BOOLEAN NOT NULL DEFAULT false,
    "motivoRevision" TEXT,
    "razonamiento" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "EstadoExtraccion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "mes" TEXT NOT NULL,
    "totalRegistros" INTEGER NOT NULL DEFAULT 0,
    "registrosExtraidos" INTEGER NOT NULL DEFAULT 0,
    "codigosFetched" INTEGER NOT NULL DEFAULT 0,
    "completado" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" DATETIME NOT NULL
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Experimento" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_Experimento" ("descripcion", "id", "nombre") SELECT "descripcion", "id", "nombre" FROM "Experimento";
DROP TABLE "Experimento";
ALTER TABLE "new_Experimento" RENAME TO "Experimento";
CREATE TABLE "new_InstruccionProcedencia" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "procedencia" TEXT NOT NULL,
    "instruccion" TEXT NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_InstruccionProcedencia" ("id", "instruccion", "procedencia") SELECT "id", "instruccion", "procedencia" FROM "InstruccionProcedencia";
DROP TABLE "InstruccionProcedencia";
ALTER TABLE "new_InstruccionProcedencia" RENAME TO "InstruccionProcedencia";
CREATE UNIQUE INDEX "InstruccionProcedencia_procedencia_key" ON "InstruccionProcedencia"("procedencia");
CREATE TABLE "new_MapeoCampo" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "layoutNombre" TEXT NOT NULL,
    "campoFM" TEXT NOT NULL,
    "campoInterno" TEXT NOT NULL,
    "descripcion" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_MapeoCampo" ("id") SELECT "id" FROM "MapeoCampo";
DROP TABLE "MapeoCampo";
ALTER TABLE "new_MapeoCampo" RENAME TO "MapeoCampo";
CREATE TABLE "new_Resultado" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "informeNumero" TEXT NOT NULL,
    "procedencia" TEXT,
    "codigosSugeridos" TEXT,
    "codigosHistoricos" TEXT,
    "coincidencia" REAL,
    "razonamiento" TEXT,
    "experimentoId" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Resultado_experimentoId_fkey" FOREIGN KEY ("experimentoId") REFERENCES "Experimento" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Resultado" ("coincidencia", "id") SELECT "coincidencia", "id" FROM "Resultado";
DROP TABLE "Resultado";
ALTER TABLE "new_Resultado" RENAME TO "Resultado";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "DatoEntrenamiento_informeNumero_key" ON "DatoEntrenamiento"("informeNumero");

-- CreateIndex
CREATE UNIQUE INDEX "EstadoExtraccion_mes_key" ON "EstadoExtraccion"("mes");
