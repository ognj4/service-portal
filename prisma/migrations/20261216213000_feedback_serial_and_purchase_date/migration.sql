-- Prijava problema: serijski broj sa pločice na mašini i kada je uređaj kupljen (slobodan tekst).
ALTER TABLE "Feedback" ADD COLUMN "purchaseDate" TEXT,
ADD COLUMN "serialNumber" TEXT;
