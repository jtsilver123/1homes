-- Requests now come through our server, which checks Turnstile first.
-- Without this, anyone could call the database directly and skip that check.
revoke execute on function public.request_stay(date, date, int, text, text, text, text) from anon, authenticated;
grant execute on function public.request_stay(date, date, int, text, text, text, text) to service_role;
