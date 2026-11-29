import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";

/** Disposable in-memory schema. Never connects to an application database. */
export async function minutesFixture() {
  const pg=new PGlite();
  await seedMinutesFixture(async text => { await pg.exec(text); });
  const sql=async(query: string,params: unknown[]=[]) => (await pg.query(query,params)).rows;
  return {pg,sql};
}

/** Only for a freshly created disposable database, never the application DB. */
export async function seedMinutesFixture(exec: (text: string) => Promise<void>) {
  await exec(`
    CREATE TABLE users(id varchar PRIMARY KEY,name varchar,role varchar,is_active boolean DEFAULT true,legislature_id integer);
    CREATE TABLE events(id integer PRIMARY KEY,event_number integer,event_date timestamp,event_time varchar,
      category varchar,status varchar,description text,location varchar,legislature_id integer);
    CREATE TABLE session_agendas(event_id integer PRIMARY KEY,status varchar,revision integer,sections jsonb,published_document_id integer);
    CREATE TABLE legislative_activities(id integer PRIMARY KEY,activity_number integer,activity_type varchar,description text);
    CREATE TABLE documents(id serial PRIMARY KEY,document_number integer,document_type varchar,description text,
      category varchar,document_date timestamp,author_type varchar,file_path varchar,file_name varchar,file_type varchar,
      status varchar,event_id integer,parent_document_id integer,exercicio varchar);
    CREATE TABLE event_attendance(id serial PRIMARY KEY,event_id integer,user_id varchar,status varchar,registered_at timestamptz);
    CREATE TABLE boards(id integer PRIMARY KEY,legislature_id integer,start_date date,end_date date);
    CREATE TABLE board_members(board_id integer,user_id varchar,role varchar);
    INSERT INTO users VALUES('admin-test','Administrador de teste','admin',true,1),('c1','Vereadora de teste','councilor',true,1);
    INSERT INTO events VALUES(901,19,'2030-11-30','19:00','Sessão Ordinária','Concluido','Conferência de teste','Plenário',1);
    INSERT INTO session_agendas VALUES(901,'concluida',4,'[{"id":"s","title":"Ordem do Dia","items":[{"id":"item","kind":"avulso","title":"Projeto de Lei de teste","appreciationType":"votacao"}]}]',45);
    INSERT INTO event_attendance(event_id,user_id,status,registered_at) VALUES(901,'c1','Presente','2030-11-30T19:01:00Z');
  `);
  for (const name of ["0020_session_councilor_panel","0021_session_report_versions","0022_session_attendance_management",
    "0023_session_attendance_quorums","0024_session_speakers","0025_session_voting_states","0026_electronic_voting","0028_session_minutes"]) {
    await exec(await readFile(`migrations/${name}.sql`,"utf8"));
  }
  await exec(`
    ALTER SEQUENCE session_minutes_versions_id_seq RESTART WITH 1001;
    INSERT INTO session_panel_runtime(event_id,updated_by,voting_states) VALUES(901,'admin-test',
      '{"__execution":{"status":"finished","startedAt":"2030-11-30T19:00:00Z","endedAt":"2030-11-30T20:00:00Z","suspendedSeconds":300}}');
    INSERT INTO session_attendance_quorums VALUES(901,1,'Regra informada','Fundamento informado','admin-test',now());
    INSERT INTO session_panel_control_events(event_id,actor_id,action,revision,details) VALUES
      (901,'admin-test','execution_finish',1,'{"reason":"Encerramento formal de teste"}');
  `);
}
