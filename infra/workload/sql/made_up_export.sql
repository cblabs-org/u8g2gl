-- One made-up day of Google Analytics' export, with the columns
-- strip_identifiers.sql names, to check that job on dev (README.md, "Check it
-- on dev"). Every value that must go starts with ID, or is a number 99.
CREATE TABLE `${table}` AS
SELECT
  'page_view' AS event_name,
  'ID-pseudo' AS user_pseudo_id,
  'ID-user' AS user_id,
  99 AS user_first_touch_timestamp,
  99 AS event_bundle_sequence_id,
  [STRUCT('ID-property' AS key, STRUCT(
    'ID-value' AS string_value, CAST(NULL AS INT64) AS int_value, CAST(NULL AS FLOAT64) AS float_value,
    CAST(NULL AS FLOAT64) AS double_value, 99 AS set_timestamp_micros) AS value)] AS user_properties,
  STRUCT('desktop' AS category, 'ID-advertising' AS advertising_id, 'ID-vendor' AS vendor_id) AS device,
  STRUCT('github' AS manual_source, 'ID-gclid' AS gclid, 'ID-dclid' AS dclid, 'ID-srsltid' AS srsltid) AS collected_traffic_source,
  STRUCT('github' AS source) AS traffic_source,
  [
    STRUCT('page_title' AS key, STRUCT(
      'U8G2GL' AS string_value, CAST(NULL AS INT64) AS int_value, CAST(NULL AS FLOAT64) AS float_value,
      CAST(NULL AS FLOAT64) AS double_value) AS value),
    STRUCT('page_location', STRUCT('https://u8g2gl.com/page?gclid=ID-click', NULL, NULL, NULL)),
    STRUCT('ga_session_id', STRUCT(NULL, 99, NULL, NULL)),
    STRUCT('ga_session_number', STRUCT(NULL, 99, NULL, NULL))
  ] AS event_params
