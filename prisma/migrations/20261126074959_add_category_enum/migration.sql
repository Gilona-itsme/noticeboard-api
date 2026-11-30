-- CreateEnum
CREATE TYPE "Category" AS ENUM ('sale', 'service', 'job', 'other');

-- AlterTable: convert TEXT → enum while saving the available values.
-- Values that are not in the enum are translated into 'other' so that migration does not fall.
ALTER TABLE "Announcement"
  ALTER COLUMN "category" TYPE "Category"
  USING (
    CASE
      WHEN "category" IN ('sale', 'service', 'job', 'other') THEN "category"
      ELSE 'other'
    END
  )::"Category";