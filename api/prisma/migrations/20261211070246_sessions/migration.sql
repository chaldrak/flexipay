-- CreateTable
CREATE TABLE "Nonce" (
    "valeur" VARCHAR(96) NOT NULL,
    "expireLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Nonce_pkey" PRIMARY KEY ("valeur")
);

-- CreateTable
CREATE TABLE "Session" (
    "empreinte" VARCHAR(64) NOT NULL,
    "adresse" VARCHAR(42) NOT NULL,
    "expireLe" TIMESTAMP(3) NOT NULL,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("empreinte")
);

-- CreateIndex
CREATE INDEX "Session_adresse_idx" ON "Session"("adresse");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_adresse_fkey" FOREIGN KEY ("adresse") REFERENCES "User"("adresse") ON DELETE CASCADE ON UPDATE CASCADE;
