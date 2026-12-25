-- The demo's funnel: a row per day (UTC), version and campaign.
-- Counts of events, never of visitors: no event says who sent it, and a
-- reload counts as another opening (hosting_design.md 9.2).
SELECT
  DATE(hour) AS day,
  version,
  IFNULL(utm_source, '(none)') AS source,
  IFNULL(utm_medium, '(none)') AS medium,
  IFNULL(utm_campaign, '(none)') AS campaign,
  IFNULL(utm_content, '(none)') AS content,
  COUNTIF(event IN ('demo_opened', 'sample_opened') OR (event = 'project_opened' AND result = 'ok')) AS page_loads,
  COUNTIF(event = 'demo_opened') AS demos_opened,
  COUNTIF(event = 'sample_opened') AS samples_chosen,
  COUNTIF(event = 'project_opened' AND result = 'ok') AS zips_opened,
  COUNTIF(event = 'project_opened' AND result = 'refused') AS zips_refused,
  COUNTIF(event = 'first_edit') AS first_edits,
  COUNTIF(event = 'project_downloaded' AND result = 'ok') AS downloads,
  COUNTIF(event = 'project_downloaded' AND result = 'refused') AS downloads_refused,
  COUNTIF(event = 'handoff_shown') AS handoffs_shown,
  COUNTIF(event = 'command_copied') AS commands_copied,
  COUNTIF(event = 'join_beta_clicked') AS join_beta_clicks
FROM `${usage}.events`
GROUP BY day, version, source, medium, campaign, content
