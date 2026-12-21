ALTER TABLE aegis.users ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false;
ALTER TABLE aegis.wallets ADD COLUMN IF NOT EXISTS frozen boolean NOT NULL DEFAULT false;
GRANT SELECT(is_admin) ON aegis.users TO aegis_app;

-- send_funds locks both wallets before posting. A rejection rolls back the entire call.
CREATE OR REPLACE FUNCTION aegis.check_frozen() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF EXISTS (SELECT 1 FROM aegis.wallets WHERE id IN (NEW.sender_id,NEW.recipient_id) AND frozen)
 THEN RAISE EXCEPTION 'Transfer blocked' USING ERRCODE='AW001'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION aegis.check_frozen() FROM PUBLIC;
DROP TRIGGER IF EXISTS reject_frozen ON aegis.transactions;
CREATE TRIGGER reject_frozen BEFORE INSERT ON aegis.transactions FOR EACH ROW EXECUTE FUNCTION aegis.check_frozen();

CREATE OR REPLACE FUNCTION aegis.admin_report(u uuid,s uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM aegis.users WHERE id=u AND session_id=s AND is_admin) THEN RETURN NULL; END IF;
 RETURN jsonb_build_object(
 'users',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',a.id,'name',a.full_name,'email',a.email,'frozen',w.frozen,'balance',w.balance_paise::text) ORDER BY a.created_at DESC)
 FROM aegis.users a JOIN aegis.wallets w ON w.user_id=a.id WHERE NOT a.is_admin),'[]'::jsonb),
 'count',(SELECT count(*) FROM aegis.transactions),
 'transfers',COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.at DESC) FROM (
 SELECT x.id,x.created_at AS at,x.amount_paise::text AS amount,a.email AS sender,b.email AS recipient
 FROM aegis.transactions x JOIN aegis.wallets w ON w.id=x.sender_id JOIN aegis.users a ON a.id=w.user_id
 JOIN aegis.wallets v ON v.id=x.recipient_id JOIN aegis.users b ON b.id=v.user_id
 ORDER BY x.created_at DESC LIMIT 100) t),'[]'::jsonb),
 'events',COALESCE((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.at DESC) FROM (
 SELECT l.id,l.created_at AS at,l.event_type AS event,a.email AS actor FROM aegis.audit_logs l
 LEFT JOIN aegis.users a ON a.id=l.user_id ORDER BY l.created_at DESC LIMIT 100) e),'[]'::jsonb)
 );
END $$;

CREATE OR REPLACE FUNCTION aegis.set_freeze(u uuid,s uuid,target uuid,desired boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM aegis.users WHERE id=u AND session_id=s AND is_admin) THEN RETURN 'denied'; END IF;
 IF desired IS NULL OR NOT EXISTS(SELECT 1 FROM aegis.users WHERE id=target AND NOT is_admin) THEN RETURN 'invalid'; END IF;
 UPDATE aegis.wallets SET frozen=desired WHERE user_id=target AND frozen<>desired;
 IF FOUND THEN
   INSERT INTO aegis.audit_logs(user_id,event_type) VALUES(u,CASE WHEN desired THEN 'freeze:' ELSE 'unfreeze:' END||target);
   INSERT INTO aegis.notifications(user_id,message) VALUES(target,CASE WHEN desired THEN 'Transfers paused' ELSE 'Transfers enabled' END);
 END IF;
 RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION aegis.admin_report(uuid,uuid),aegis.set_freeze(uuid,uuid,uuid,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION aegis.admin_report(uuid,uuid),aegis.set_freeze(uuid,uuid,uuid,boolean) TO aegis_app;
