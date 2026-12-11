-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailJeton" VARCHAR(64),
ADD COLUMN     "emailJetonExpireLe" TIMESTAMP(3),
ADD COLUMN     "emailVerifie" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Notification" (
    "cle" VARCHAR(200) NOT NULL,
    "adresse" VARCHAR(42) NOT NULL,
    "essais" INTEGER NOT NULL DEFAULT 0,
    "envoyeeLe" TIMESTAMP(3),
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("cle")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_emailJeton_key" ON "User"("emailJeton");

