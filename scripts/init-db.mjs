import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

const env = Object.fromEntries(
  readFileSync(new URL("../.env", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line) => {
      const index = line.indexOf("=");
      return [line.slice(0, index), line.slice(index + 1)];
    }),
);

const sql = neon(env.DATABASE_URL);

await sql`
  CREATE TABLE IF NOT EXISTS dishes (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    ingredients JSONB NOT NULL DEFAULT '[]'::jsonb,
    previous_ingredients TEXT,
    instructions JSONB NOT NULL,
    minutes TEXT NOT NULL DEFAULT '',
    servings TEXT,
    base_servings INTEGER,
    notes TEXT NOT NULL DEFAULT '',
    semi_finished JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`;

await sql`
  CREATE INDEX IF NOT EXISTS dishes_created_at_idx
  ON dishes (created_at DESC)
`;

await sql`
  ALTER TABLE dishes
  ADD COLUMN IF NOT EXISTS semi_finished JSONB NOT NULL DEFAULT '[]'::jsonb
`;

await sql`
  CREATE TABLE IF NOT EXISTS holiday_trips (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    target_dish_count INTEGER,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (end_date >= start_date)
  )
`;

await sql`
  CREATE TABLE IF NOT EXISTS holiday_trip_dishes (
    trip_id TEXT NOT NULL REFERENCES holiday_trips(id) ON DELETE CASCADE,
    dish_id TEXT NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
    added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (trip_id, dish_id)
  )
`;

await sql`
  CREATE INDEX IF NOT EXISTS holiday_trips_start_date_idx
  ON holiday_trips (start_date)
`;

await sql`
  CREATE INDEX IF NOT EXISTS holiday_trip_dishes_dish_id_idx
  ON holiday_trip_dishes (dish_id)
`;

const dishes = await sql`SELECT COUNT(*)::int AS count FROM dishes`;
const trips = await sql`SELECT COUNT(*)::int AS count FROM holiday_trips`;
console.log("Neon ready. Dishes:", dishes[0].count, "Holiday trips:", trips[0].count);
