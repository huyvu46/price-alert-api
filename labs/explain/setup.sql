-- Tạo 1 triệu cảnh báo giả để tập đọc EXPLAIN.
-- Chỉ chạy trong database price_alert_lab, không đụng đến dữ liệu thật.
\set ON_ERROR_STOP on

DO $$
BEGIN
  IF current_database() <> 'price_alert_lab' THEN
    RAISE EXCEPTION 'Chỉ chạy trong price_alert_lab, đang ở %', current_database();
  END IF;
END $$;

DROP TABLE IF EXISTS alerts;

CREATE TABLE alerts (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL,
  symbol            text NOT NULL,
  threshold         numeric(20, 8) NOT NULL,
  direction         text NOT NULL,
  active            boolean NOT NULL,
  armed             boolean NOT NULL,
  last_triggered_at timestamptz
);

-- 90% là cảnh báo cũ đã báo xong (active = false), 10% còn theo dõi.
-- Giá hiện tại của mọi coin giả định là 100000.
SELECT setseed(0.42);
INSERT INTO alerts (user_id, symbol, threshold, direction, active, armed, last_triggered_at)
SELECT
  gen_random_uuid(),
  (ARRAY['BTCUSDT','ETHUSDT','BNBUSDT','SOLUSDT','XRPUSDT'])[1 + floor(r1 * 5)::int],
  -- Cảnh báo cũ: ngưỡng đã bị vượt qua. Còn theo dõi: ngưỡng chưa chạm tới.
  CASE WHEN (r2 < 0.5) = (r3 < 0.9) THEN 100000 - r4 * 30000
       ELSE 100000 + r4 * 30000 END,
  CASE WHEN r2 < 0.5 THEN 'ABOVE' ELSE 'BELOW' END,
  r3 >= 0.9,
  r3 >= 0.9,
  CASE WHEN r3 < 0.9 THEN now() - interval '1 day' END
FROM (
  SELECT random() r1, random() r2, random() r3, random() r4
  FROM generate_series(1, 1000000)
) t;

VACUUM ANALYZE alerts;

SELECT active, count(*) FROM alerts GROUP BY active ORDER BY active;
