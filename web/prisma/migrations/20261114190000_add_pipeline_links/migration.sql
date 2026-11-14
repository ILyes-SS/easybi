-- AlterTable
ALTER TABLE "Dataset" ADD COLUMN     "layout" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "Dashboard" ADD COLUMN     "stepId" TEXT NOT NULL DEFAULT 'source';

-- AlterTable
ALTER TABLE "MlModel" ADD COLUMN     "stepId" TEXT NOT NULL DEFAULT 'source';

-- Written by hand: until now every dashboard and model read the data after
-- the last step of its dataset. Keep that by linking them to that step
-- (datasets without steps keep the default, the raw file).
UPDATE "Dashboard" SET "stepId" = "Dataset"."steps"->-1->>'id'
FROM "Dataset" WHERE "Dataset"."id" = "Dashboard"."datasetId" AND jsonb_array_length("Dataset"."steps") > 0;

UPDATE "MlModel" SET "stepId" = "Dataset"."steps"->-1->>'id'
FROM "Dataset" WHERE "Dataset"."id" = "MlModel"."datasetId" AND jsonb_array_length("Dataset"."steps") > 0;
