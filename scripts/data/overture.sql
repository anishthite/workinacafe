-- duckdb < scripts/data/overture.sql
-- Set the release to the latest one at https://docs.overturemaps.org/release/latest/
INSTALL httpfs; LOAD httpfs;
INSTALL spatial; LOAD spatial;
SET s3_region = 'us-west-2';

COPY (
  SELECT
    id,
    names.primary AS name,
    taxonomy.primary AS cat,
    confidence,
    operating_status AS status,
    websites,
    phones,
    addresses[1].freeform AS addr,
    st_x(geometry) AS lng,
    st_y(geometry) AS lat,
    list_transform(sources, source -> source.update_time) AS upd
  FROM read_parquet('s3://overturemaps-us-west-2/release/2026-12-16.0/theme=places/type=place/*', hive_partitioning = 1)
  WHERE bbox.xmin BETWEEN -122.517 AND -122.355
    AND bbox.ymin BETWEEN 37.703 AND 37.812
    AND (
      basic_category IN ('coffee_shop', 'cafe', 'tea_room')
      OR taxonomy.primary IN ('coffee_shop', 'cafe', 'coffee_roastery', 'internet_cafe', 'tea_room')
      OR list_contains(taxonomy.alternates, 'coffee_shop')
      OR list_contains(taxonomy.alternates, 'cafe')
    )
) TO '.data/overture.json' (ARRAY true);
