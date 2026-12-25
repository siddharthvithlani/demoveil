<?php
declare(strict_types=1);
// Permanent record of every invitation. Rows in "passes" grant access and are deleted when
// access ends. The triggers copy each step here, so no code path can end an invitation
// without leaving a record, and records cannot be deleted or renamed.
if(!sql("SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='log_keep'")->fetchColumn()){
    $db->exec('BEGIN IMMEDIATE');
    $db->exec("CREATE TABLE IF NOT EXISTS invitations(id TEXT PRIMARY KEY, label TEXT, mode TEXT, project TEXT, created INTEGER, expires INTEGER, claimed INTEGER, approved INTEGER, seen INTEGER, ended INTEGER, reason TEXT);
    CREATE TABLE IF NOT EXISTS install(key TEXT);
    INSERT INTO install SELECT '".bin2hex(random_bytes(32))."' WHERE NOT EXISTS(SELECT 1 FROM install);
    INSERT OR IGNORE INTO invitations(id,label,mode,project,expires,claimed,seen) SELECT id,label,mode,project,expires,used,seen FROM passes;
    CREATE TRIGGER IF NOT EXISTS log_issue AFTER INSERT ON passes BEGIN
        INSERT INTO invitations(id,label,mode,project,created,expires) VALUES(NEW.id,NEW.label,NEW.mode,NEW.project,CAST(strftime('%s','now') AS INTEGER),NEW.expires);
    END;
    CREATE TRIGGER IF NOT EXISTS log_claim AFTER UPDATE OF used ON passes WHEN OLD.used IS NULL AND NEW.used IS NOT NULL BEGIN
        UPDATE invitations SET claimed=NEW.used WHERE id=NEW.id;
    END;
    CREATE TRIGGER IF NOT EXISTS log_approve AFTER UPDATE OF approved ON passes WHEN NOT OLD.approved AND NEW.approved BEGIN
        UPDATE invitations SET approved=CAST(strftime('%s','now') AS INTEGER) WHERE id=NEW.id;
    END;
    CREATE TRIGGER IF NOT EXISTS log_end BEFORE DELETE ON passes BEGIN
        UPDATE invitations SET seen=OLD.seen,
            ended=min(OLD.expires,CAST(strftime('%s','now') AS INTEGER)),
            reason=COALESCE(reason,CASE WHEN OLD.expires<=CAST(strftime('%s','now') AS INTEGER) THEN 'Expired' ELSE 'Closed' END) WHERE id=OLD.id;
    END;
    CREATE TRIGGER IF NOT EXISTS log_fixed BEFORE UPDATE OF id,label,mode,project,created ON invitations BEGIN SELECT RAISE(ABORT,'The invitation log is permanent'); END;
    CREATE TRIGGER IF NOT EXISTS log_keep BEFORE DELETE ON invitations BEGIN SELECT RAISE(ABORT,'The invitation log is permanent'); END;");
    $db->exec('COMMIT');
}
// Random, made on first use and stored only in this installation's database.
function installKey(): string { return (string)sql('SELECT key FROM install')->fetchColumn(); }
function endPass(string $id, string $reason): void {
    global $db;
    $db->exec('BEGIN IMMEDIATE');
    sql('UPDATE invitations SET reason=? WHERE id IN (SELECT id FROM passes WHERE id=?)',[$reason,$id]);
    sql('DELETE FROM passes WHERE id=?',[$id]);
    $db->exec('COMMIT');
}
function findInvitations(string $find, int $limit): array {
    $like='%'.addcslashes($find,'\\%_').'%';
    return sql("SELECT * FROM invitations WHERE id LIKE ? ESCAPE '\\' OR label LIKE ? ESCAPE '\\' ORDER BY rowid DESC LIMIT ".$limit,[$like,$like])->fetchAll(PDO::FETCH_ASSOC);
}
