-- Lista de voos de referência e cidade dos aeroportos
ALTER TABLE "Airport" ADD COLUMN "city" TEXT;

CREATE TABLE "FlightRoute" (
    "flightNo" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FlightRoute_pkey" PRIMARY KEY ("flightNo"),
    CONSTRAINT "FlightRoute_category_chk" CHECK ("category" IN ('Nacional', 'Internacional'))
);
