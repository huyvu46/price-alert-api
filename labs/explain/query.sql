-- Câu truy vấn trong alert-matcher.service.ts, viết lại thành SELECT.
-- BTC vừa nhích từ 100000 lên 100050: những cảnh báo nào cần báo?
EXPLAIN (ANALYZE, BUFFERS)
SELECT id FROM alerts
WHERE symbol = 'BTCUSDT' AND active AND armed
  AND (
    (direction = 'ABOVE' AND threshold <= 100050)
    OR (direction = 'BELOW' AND threshold >= 100050)
  );
