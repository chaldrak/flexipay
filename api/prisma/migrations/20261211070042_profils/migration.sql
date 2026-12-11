-- CreateTable
CREATE TABLE "User" (
    "adresse" VARCHAR(42) NOT NULL,
    "nomAffichage" VARCHAR(100),
    "email" VARCHAR(254),
    "notificationMail" BOOLEAN NOT NULL DEFAULT true,
    "notificationPush" BOOLEAN NOT NULL DEFAULT true,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifieLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("adresse")
);
