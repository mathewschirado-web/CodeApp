import { AzureFunction, Context, HttpRequest } from '@azure/functions'
import sql from 'mssql'

export interface ApproveExpenseRequest {
  id: string
  approvedBy?: string
}

const config = {
  connectionString: process.env.SQL_CONNECTION_STRING,
  options: {
    encrypt: true,
    trustServerCertificate: false
  }
}

const approveExpense: AzureFunction = async (context: Context, req: HttpRequest) => {
  context.log('ApproveExpense called')

  if (!req.body) {
    context.res = { status: 400, body: { error: 'Request body is required' } }
    return
  }

  const role = (req.headers['x-user-role'] as string) || ''
  const userName = (req.headers['x-user-name'] as string) || ''

  if (role.toLowerCase() !== 'manager') {
    context.res = { status: 403, body: { error: 'Only managers can approve expenses' } }
    return
  }

  const { id } = req.body as ApproveExpenseRequest
  const approvedBy = userName || (req.body as ApproveExpenseRequest).approvedBy

  if (!id || !approvedBy) {
    context.res = { status: 400, body: { error: 'Missing id or approvedBy' } }
    return
  }

  try {
    const pool = await sql.connect(config)
    const result = await pool.request()
      .input('id', sql.UniqueIdentifier, id)
      .input('approvedBy', sql.NVarChar(100), approvedBy)
      .query(`
        UPDATE Expenses
        SET Status = 'Approved', ApprovedBy = @approvedBy, ApprovedAt = GETUTCDATE()
        WHERE Id = @id
        SELECT * FROM Expenses WHERE Id = @id
      `)

    context.res = {
      status: 200,
      body: result.recordset[0]
    }
  } catch (error) {
    context.log.error('Error approving expense', error)
    context.res = { status: 500, body: { error: 'Failed to approve expense' } }
  } finally {
    try {
      await sql.close()
    } catch {
      // ignore
    }
  }
}

export default approveExpense
