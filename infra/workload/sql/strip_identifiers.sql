-- Removes every identifier from Google Analytics' daily export once a day's
-- table is 13 months old (hosting_design.md 9.2). The rows stay, for the
-- long-term counts. Runs daily; tables already stripped are recorded in
-- `${export}._stripped_tables` so the job does not re-scan years of history.
--
-- What counts as an identifier, from the export's schema
-- (https://support.google.com/analytics/answer/7029846):
--   user_pseudo_id, user_id          the visitor
--   user_first_touch_timestamp       their first visit, to the microsecond
--   user_properties                  anything set about a visitor
--   device.advertising_id, .vendor_id
--   collected_traffic_source.gclid, .dclid, .srsltid    ad and shop clicks
--   event_bundle_sequence_id         ties together events sent as one batch
--   event_params: the session's id and number, and click ids; and the query
--   part of page addresses, which can carry any of them
DECLARE cutoff STRING DEFAULT FORMAT_DATE('%Y%m%d', DATE_SUB(CURRENT_DATE('UTC'), INTERVAL 13 MONTH));

CREATE TABLE IF NOT EXISTS `${export}._stripped_tables` (
  table_name STRING NOT NULL,
  stripped_at TIMESTAMP NOT NULL
);

FOR day IN (
  SELECT table_name
  FROM `${export}.INFORMATION_SCHEMA.TABLES`
  WHERE REGEXP_CONTAINS(table_name, r'^events_(intraday_|fresh_)?[0-9]{8}$')
    AND RIGHT(table_name, 8) < cutoff
    AND table_name NOT IN (SELECT table_name FROM `${export}._stripped_tables`)
  ORDER BY table_name
)
DO
  EXECUTE IMMEDIATE FORMAT("""
    UPDATE `${export}.%s`
    SET
      user_pseudo_id = NULL,
      user_id = NULL,
      user_first_touch_timestamp = NULL,
      user_properties = [],
      event_bundle_sequence_id = NULL,
      device.advertising_id = NULL,
      device.vendor_id = NULL,
      collected_traffic_source.gclid = NULL,
      collected_traffic_source.dclid = NULL,
      collected_traffic_source.srsltid = NULL,
      event_params = ARRAY(
        SELECT AS STRUCT
          p.key,
          STRUCT(
            IF(p.key IN ('page_location', 'page_referrer', 'link_url'),
              REGEXP_REPLACE(p.value.string_value, r'[?#].*$', ''),
              p.value.string_value) AS string_value,
            p.value.int_value AS int_value,
            p.value.float_value AS float_value,
            p.value.double_value AS double_value
          ) AS value
        FROM UNNEST(event_params) AS p WITH OFFSET AS position
        WHERE p.key NOT IN ('ga_session_id', 'ga_session_number', 'gclid', 'dclid', 'gbraid', 'wbraid', 'srsltid')
        ORDER BY position
      )
    WHERE user_pseudo_id IS NOT NULL
      OR user_id IS NOT NULL
      OR user_first_touch_timestamp IS NOT NULL
      OR event_bundle_sequence_id IS NOT NULL
      OR ARRAY_LENGTH(user_properties) > 0
      OR device.advertising_id IS NOT NULL
      OR device.vendor_id IS NOT NULL
      OR collected_traffic_source.gclid IS NOT NULL
      OR collected_traffic_source.dclid IS NOT NULL
      OR collected_traffic_source.srsltid IS NOT NULL
      OR EXISTS(
        SELECT 1
        FROM UNNEST(event_params) AS p
        WHERE p.key IN ('ga_session_id', 'ga_session_number', 'gclid', 'dclid', 'gbraid', 'wbraid', 'srsltid')
          OR (p.key IN ('page_location', 'page_referrer', 'link_url') AND REGEXP_CONTAINS(p.value.string_value, r'[?#]'))
      )
  """, day.table_name);

  INSERT INTO `${export}._stripped_tables` (table_name, stripped_at)
  VALUES (day.table_name, CURRENT_TIMESTAMP());
END FOR;

-- Analytics can also export a table of users, a row each. The README says not
-- to turn that on, because this job does not clean it; if someone does, fail
-- loudly, which emails the owner, rather than keep it quietly.
IF EXISTS (
  SELECT 1
  FROM `${export}.INFORMATION_SCHEMA.TABLES`
  WHERE REGEXP_CONTAINS(table_name, r'^(pseudonymous_)?users_[0-9]{8}$')
) THEN
  RAISE USING MESSAGE = 'The Analytics export holds user tables, which this job does not strip. Turn off the user-data export and delete them.';
END IF;
