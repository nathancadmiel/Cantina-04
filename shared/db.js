import pg from 'pg';

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 2000,
  statement_timeout: 6000
});
pool.on('error', err => console.error('Conexão ao PostgreSQL:', err.message));

export async function transacao(operacao) {
  const conn = await pool.connect();
  try {
    await conn.query('BEGIN');
    const resultado = await operacao(conn);
    await conn.query('COMMIT');
    return resultado;
  } catch (err) {
    await conn.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}
