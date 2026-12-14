-- Las citas anteriores conservan su información y quedan sin asignar.
ALTER TABLE "Cita" ADD COLUMN "idPodologo" INTEGER;
ALTER TABLE "Cita" ALTER COLUMN "duracion" SET DEFAULT 0;
ALTER TABLE "Cita" DROP CONSTRAINT IF EXISTS "Cita_duracion_check";
ALTER TABLE "Cita" ADD CONSTRAINT "Cita_duracion_check" CHECK ("duracion" = 0 OR "duracion" BETWEEN 5 AND 480);
ALTER TABLE "Cita" ADD CONSTRAINT "Cita_idPodologo_fkey"
  FOREIGN KEY ("idPodologo") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Cita_idPodologo_fecha_idx" ON "Cita"("idPodologo", "fecha");
