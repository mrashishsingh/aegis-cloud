-- Applied as aegis_migrator. The web process only executes these routines.
ALTER TABLE aegis.users ADD COLUMN IF NOT EXISTS session_id uuid;

CREATE OR REPLACE FUNCTION aegis.register_user(n text, e text, p text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE uid uuid;
BEGIN
  IF p IS NULL OR length(p)<12 OR octet_length(p)>72 THEN
    RAISE EXCEPTION 'Invalid password length';
  END IF;
  INSERT INTO aegis.users(full_name,email,password_hash)
    VALUES(n,e,aegis_crypto.crypt(p,aegis_crypto.gen_salt('bf',12)))
    ON CONFLICT (email) DO NOTHING RETURNING id INTO uid;
  IF uid IS NOT NULL THEN
    INSERT INTO aegis.wallets(user_id) VALUES(uid);
    INSERT INTO aegis.audit_logs(user_id,event_type) VALUES(uid,'registered');
  END IF;
  RETURN uid;
END $$;

CREATE OR REPLACE FUNCTION aegis.login_user(e text,p text)
RETURNS TABLE(uid uuid,sid uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u uuid; h text; s uuid;
BEGIN
  IF p IS NULL OR length(p)<12 OR octet_length(p)>72 THEN RETURN; END IF;
  SELECT id,password_hash INTO u,h FROM aegis.users WHERE email=e;
  IF u IS NULL THEN
    PERFORM aegis_crypto.crypt(p,aegis_crypto.gen_salt('bf',12));
    RETURN;
  END IF;
  IF aegis_crypto.crypt(p,h) IS DISTINCT FROM h THEN RETURN; END IF;
  s := gen_random_uuid();
  UPDATE aegis.users SET session_id=s WHERE id=u;
  INSERT INTO aegis.audit_logs(user_id,event_type) VALUES(u,'login');
  RETURN QUERY SELECT u,s;
END $$;

CREATE OR REPLACE FUNCTION aegis.session_valid(u uuid,s uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM aegis.users WHERE id=u AND session_id=s)
$$;

CREATE OR REPLACE FUNCTION aegis.logout_user(u uuid,s uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  UPDATE aegis.users SET session_id=NULL WHERE id=u AND session_id=s;
  IF FOUND THEN
    INSERT INTO aegis.audit_logs(user_id,event_type) VALUES(u,'logout');
  END IF;
END $$;

REVOKE ALL ON FUNCTION aegis.register_user(text,text,text), aegis.login_user(text,text),
 aegis.session_valid(uuid,uuid), aegis.logout_user(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION aegis.register_user(text,text,text), aegis.login_user(text,text),
 aegis.session_valid(uuid,uuid), aegis.logout_user(uuid,uuid) TO aegis_app;
