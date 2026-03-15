import { AzureFunction, Context } from '@azure/functions'
import sql from 'mssql'

const config = {
  connectionString: process.env.SQL_CONNECTION_STRING,
  options: {
    encrypt: true,
    trustServerCertificate: false
  }
}

const deleteExpense: AzureFunction = async (context: Context) => {
  context.log('DeleteExpense called')
  const id = context.req.query.id as string
  if (!id) {
    context.res = { status: 400, body: { error: 'id query parameter is required' } }
    return
  }

  try {
    const pool = await sql.connect(config)
    await pool.request().input('id', sql.UniqueIdentifier, id).query(`
      DELETE FROM Expenses
      WHERE Id = @id
    `)

    context.res = {
      status: 204,
      body: null
    }
  } catch (error) {
    context.log.error('Error deleting expense', error)
    context.res = { status: 500, body: { error: 'Failed to delete expense' } }
  } finally {
    try {
      await sql.close()
    } catch {
      // ignore
    }
  }
}

export default deleteExpense
