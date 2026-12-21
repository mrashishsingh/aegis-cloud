-- One opening credit per local test account. Only the migration script can issue it.
CREATE UNIQUE INDEX IF NOT EXISTS one_opening_credit ON aegis.audit_logs(user_id)
 WHERE event_type='opening_credit_5000';

CREATE OR REPLACE FUNCTION aegis.send_funds(u uuid,s uuid,dest text,amt bigint,rid uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE src uuid; dst uuid; receiver uuid; prior aegis.transactions%ROWTYPE; tid uuid;
BEGIN
 IF NOT aegis.session_valid(u,s) THEN RETURN 'expired'; END IF;
 IF amt IS NULL OR amt<1 OR amt>100000000 OR rid IS NULL THEN RETURN 'invalid'; END IF;
 SELECT id INTO STRICT src FROM aegis.wallets WHERE user_id=u;
 SELECT w.id,w.user_id INTO dst,receiver FROM aegis.wallets w JOIN aegis.users a ON a.id=w.user_id WHERE a.email=dest;
 IF dst IS NULL THEN RETURN 'missing'; END IF;
 IF src=dst THEN RETURN 'self'; END IF;
 -- Lock in the same order even when transfers run in opposite directions.
 PERFORM id FROM aegis.wallets WHERE id IN (src,dst) ORDER BY id FOR UPDATE;
 SELECT * INTO prior FROM aegis.transactions WHERE sender_id=src AND request_id=rid;
 IF FOUND THEN
   IF prior.recipient_id<>dst OR prior.amount_paise<>amt THEN RETURN 'conflict'; END IF;
   RETURN 'replayed';
 END IF;
 UPDATE aegis.wallets SET balance_paise=balance_paise-amt WHERE id=src AND balance_paise>=amt;
 IF NOT FOUND THEN RETURN 'insufficient'; END IF;
 UPDATE aegis.wallets SET balance_paise=balance_paise+amt WHERE id=dst;
 INSERT INTO aegis.transactions(sender_id,recipient_id,amount_paise,request_id)
 VALUES(src,dst,amt,rid) RETURNING id INTO tid;
 INSERT INTO aegis.ledger_entries(transaction_id,wallet_id,delta_paise) VALUES(tid,src,-amt),(tid,dst,amt);
 INSERT INTO aegis.audit_logs(user_id,event_type) VALUES(u,'sent:'||tid),(receiver,'received:'||tid);
 INSERT INTO aegis.notifications(user_id,message) VALUES(receiver,'Transfer received: '||tid);
 RETURN 'sent';
END $$;

CREATE OR REPLACE FUNCTION aegis.wallet_summary(u uuid,s uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF NOT aegis.session_valid(u,s) THEN RETURN NULL; END IF;
 SELECT jsonb_build_object('balance',w.balance_paise::text,'items',coalesce((
 SELECT jsonb_agg(jsonb_build_object('id',t.id,'date',t.created_at,'name',peer.full_name,
 'amount',l.delta_paise::text) ORDER BY t.created_at DESC)
 FROM aegis.ledger_entries l JOIN aegis.transactions t ON t.id=l.transaction_id
 JOIN aegis.wallets other ON other.id=CASE WHEN t.sender_id=w.id THEN t.recipient_id ELSE t.sender_id END
 JOIN aegis.users peer ON peer.id=other.user_id WHERE l.wallet_id=w.id
 ),'[]'::jsonb)) INTO result FROM aegis.wallets w WHERE w.user_id=u;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION aegis.send_funds(uuid,uuid,text,bigint,uuid),aegis.wallet_summary(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION aegis.send_funds(uuid,uuid,text,bigint,uuid),aegis.wallet_summary(uuid,uuid) TO aegis_app;
