-- CreateEnum
CREATE TYPE "Etat" AS ENUM ('Actif', 'Solde', 'EnLitige', 'Termine', 'Annule');

-- CreateTable
CREATE TABLE "Plan" (
    "contrat" VARCHAR(42) NOT NULL,
    "planId" BIGINT NOT NULL,
    "client" VARCHAR(42) NOT NULL,
    "marchand" VARCHAR(42) NOT NULL,
    "montantTotal" DECIMAL(78,0) NOT NULL,
    "montantVerse" DECIMAL(78,0) NOT NULL DEFAULT 0,
    "nbEcheances" INTEGER NOT NULL,
    "echeancesPayees" INTEGER NOT NULL DEFAULT 0,
    "dateLimite" DECIMAL(20,0) NOT NULL,
    "etat" "Etat" NOT NULL DEFAULT 'Actif',
    "hashDossier" VARCHAR(66) NOT NULL,
    "creeLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Plan_pkey" PRIMARY KEY ("contrat","planId")
);

-- CreateTable
CREATE TABLE "Echeance" (
    "contrat" VARCHAR(42) NOT NULL,
    "planId" BIGINT NOT NULL,
    "numero" INTEGER NOT NULL,
    "montant" DECIMAL(78,0) NOT NULL,
    "payeeLe" TIMESTAMP(3) NOT NULL,
    "transaction" VARCHAR(66) NOT NULL,

    CONSTRAINT "Echeance_pkey" PRIMARY KEY ("contrat","planId","numero")
);

-- CreateTable
CREATE TABLE "Evenement" (
    "transaction" VARCHAR(66) NOT NULL,
    "indexJournal" INTEGER NOT NULL,
    "contrat" VARCHAR(42) NOT NULL,
    "bloc" BIGINT NOT NULL,
    "nom" VARCHAR(40) NOT NULL,
    "planId" BIGINT NOT NULL,
    "donnees" JSONB NOT NULL,

    CONSTRAINT "Evenement_pkey" PRIMARY KEY ("transaction","indexJournal")
);

-- CreateTable
CREATE TABLE "IndexerState" (
    "contrat" VARCHAR(42) NOT NULL,
    "dernierBloc" BIGINT NOT NULL,
    "majLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IndexerState_pkey" PRIMARY KEY ("contrat")
);

-- CreateIndex
CREATE INDEX "Plan_client_idx" ON "Plan"("client");

-- CreateIndex
CREATE INDEX "Plan_marchand_idx" ON "Plan"("marchand");

-- CreateIndex
CREATE INDEX "Evenement_contrat_planId_idx" ON "Evenement"("contrat", "planId");

-- AddForeignKey
ALTER TABLE "Echeance" ADD CONSTRAINT "Echeance_contrat_planId_fkey" FOREIGN KEY ("contrat", "planId") REFERENCES "Plan"("contrat", "planId") ON DELETE CASCADE ON UPDATE CASCADE;
