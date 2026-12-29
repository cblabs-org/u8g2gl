-- The same funnel, a row per step, for a chart with the steps along one axis.
-- share_of_page_loads is for that row alone. Over several rows, divide the
-- sums instead: SUM(events) / SUM(page_loads). A step a visitor can repeat,
-- such as a download, can pass 1.
SELECT
  day, version, source, medium, campaign, content,
  step.position,
  step.name AS step,
  step.events,
  page_loads,
  SAFE_DIVIDE(step.events, page_loads) AS share_of_page_loads
FROM `${usage}.funnel_daily`
CROSS JOIN UNNEST([
  STRUCT(1 AS position, 'Page loaded' AS name, page_loads AS events),
  STRUCT(2, 'First edit', first_edits),
  STRUCT(3, 'Project downloaded', downloads),
  STRUCT(4, 'Hand-off shown', handoffs_shown),
  STRUCT(5, 'Command copied', commands_copied),
  STRUCT(6, 'Create a free account clicked', join_beta_clicks)
]) AS step
